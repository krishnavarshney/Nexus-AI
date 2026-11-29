import dns from 'dns/promises';
import net from 'net';

export interface SkillsShSearchItem {
  id: string;
  source: string;
  skillId: string;
  name: string;
  installs: number;
}

export interface ImportedSkillPayload {
  slug: string;
  name: string;
  description: string;
  trigger: string;
  instructions: string;
  rawMarkdown: string;
  version: string;
  author?: string;
  tags?: string[];
  requires?: string[];
  source: 'skills.sh' | 'github' | 'url';
  sourceRepo?: string;
  sourceUrl?: string;
  bundledFiles?: string[];
}

const FETCH_TIMEOUT_MS = 12_000;
const MAX_SKILL_BYTES = 512 * 1024; // 512 KB per SKILL.md
const MAX_SKILLS_PER_REPO = 25;

const SAFE_SLUG_RE = /^[a-zA-Z0-9._-]+$/;

function isPrivateOrReservedIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrReservedIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
  if (normalized.startsWith('fe80') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // link-local
  }
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) return isPrivateOrReservedIPv4(mapped);
  }
  return false;
}

async function assertSafePublicHttpsUrl(rawUrl: string, allowedHosts?: Set<string>): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS URLs are permitted.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not permitted.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Local or internal hostnames are not permitted.');
  }

  if (allowedHosts && !allowedHosts.has(hostname)) {
    throw new Error(`Host "${hostname}" is not in the allowed skill registry hosts.`);
  }

  if (net.isIPv4(hostname)) {
    if (isPrivateOrReservedIPv4(hostname)) {
      throw new Error('Private or reserved IP addresses are not permitted.');
    }
    return parsed;
  }

  if (net.isIPv6(hostname.replace(/^\[|\]$/g, ''))) {
    if (isPrivateOrReservedIPv6(hostname.replace(/^\[|\]$/g, ''))) {
      throw new Error('Private or reserved IPv6 addresses are not permitted.');
    }
    return parsed;
  }

  // Resolve DNS to guard against private/loopback rebinding
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (records.length === 0) {
      throw new Error('Could not resolve hostname.');
    }
    for (const rec of records) {
      if (rec.family === 4 && isPrivateOrReservedIPv4(rec.address)) {
        throw new Error('Resolved address is private or restricted.');
      }
      if (rec.family === 6 && isPrivateOrReservedIPv6(rec.address)) {
        throw new Error('Resolved address is private or restricted.');
      }
    }
  } catch (err) {
    if (err instanceof Error && /private|restricted|resolve/i.test(err.message)) {
      throw err;
    }
    throw new Error(`Unable to verify destination host "${hostname}".`);
  }

  return parsed;
}

async function fetchTextSafe(
  rawUrl: string,
  options?: { allowedHosts?: Set<string>; headers?: Record<string, string>; maxRedirects?: number }
): Promise<{ text: string; status: number; finalUrl: string }> {
  const maxRedirects = options?.maxRedirects ?? 3;
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const verified = await assertSafePublicHttpsUrl(currentUrl, options?.allowedHosts);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const res = await fetch(verified.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Nexus-AI-Agent-Builder/1.0',
          Accept: 'text/plain, text/markdown, application/json, */*',
          ...(options?.headers || {}),
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          throw new Error(`Redirect response (${res.status}) missing Location header.`);
        }
        currentUrl = new URL(location, verified).toString();
        continue;
      }

      const contentLength = Number(res.headers.get('content-length') || '0');
      if (contentLength > MAX_SKILL_BYTES) {
        throw new Error('Remote file exceeds maximum allowed size (512 KB).');
      }

      const buffer = await res.arrayBuffer();
      if (buffer.byteLength > MAX_SKILL_BYTES) {
        throw new Error('Remote file exceeds maximum allowed size (512 KB).');
      }

      const text = new TextDecoder('utf-8').decode(buffer);
      return { text, status: res.status, finalUrl: verified.toString() };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Too many redirects while fetching skill.');
}

function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (process.env.GITHUB_TOKEN && process.env.GITHUB_TOKEN.trim()) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN.trim()}`;
  }
  return headers;
}

export function parseSkillFrontmatterServer(
  rawMarkdown: string,
  fallbackSlug: string
): {
  slug: string;
  name: string;
  description: string;
  trigger: string;
  instructions: string;
  version: string;
  author?: string;
  tags?: string[];
  requires?: string[];
} {
  const trimmed = rawMarkdown.replace(/^\uFEFF/, '').trim();
  let frontmatter: Record<string, string | string[]> = {};
  let body = trimmed;

  const fmMatch = trimmed.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (fmMatch) {
    const fmLines = fmMatch[1].split(/\r?\n/);
    let currentKey: string | null = null;
    let listValues: string[] | null = null;

    const flushKey = () => {
      if (currentKey && listValues) {
        frontmatter[currentKey] = listValues;
      }
      currentKey = null;
      listValues = null;
    };

    for (const line of fmLines) {
      const listItem = line.match(/^\s*-\s+(.+)$/);
      if (listItem && currentKey) {
        if (!listValues) listValues = [];
        listValues.push(listItem[1].trim().replace(/^["']|["']$/g, ''));
        continue;
      }
      const kv = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
      if (kv) {
        flushKey();
        const key = kv[1].toLowerCase();
        const val = kv[2].trim();
        if (!val || val === '>' || val === '|') {
          currentKey = key;
          if (!val) {
            listValues = [];
          } else {
            frontmatter[key] = '';
          }
        } else if (val.startsWith('[') && val.endsWith(']')) {
          frontmatter[key] = val
            .slice(1, -1)
            .split(',')
            .map((s) => s.trim().replace(/^["']|["']$/g, ''))
            .filter(Boolean);
        } else {
          frontmatter[key] = val.replace(/^["']|["']$/g, '');
        }
      } else if (currentKey && !listValues && /^\s+/.test(line)) {
        const prev = typeof frontmatter[currentKey] === 'string' ? (frontmatter[currentKey] as string) : '';
        frontmatter[currentKey] = prev ? `${prev} ${line.trim()}` : line.trim();
      }
    }
    flushKey();
    body = fmMatch[2].trim();
  }

  const getStr = (k: string): string => {
    const v = frontmatter[k];
    return typeof v === 'string' ? v.trim() : '';
  };
  const getArr = (k: string): string[] | undefined => {
    const v = frontmatter[k];
    if (Array.isArray(v) && v.length > 0) return v;
    if (typeof v === 'string' && v.trim()) {
      return v.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return undefined;
  };

  const headingMatch = body.match(/^#\s+(.+)$/m);
  const rawName = getStr('name') || headingMatch?.[1]?.trim() || fallbackSlug || 'imported-skill';
  const slug = rawName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'imported-skill';

  const displayName = rawName.includes('-') && !rawName.includes(' ')
    ? rawName
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
    : rawName;

  const description =
    getStr('description') ||
    body
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 15 && !l.startsWith('#') && !l.startsWith('```'))
      ?.slice(0, 220) ||
    'Imported agent skill instructions.';

  const trigger = getStr('trigger') || description.slice(0, 140);
  const version = getStr('version') || '1.0.0';
  const author = getStr('author') || undefined;

  return {
    slug,
    name: displayName,
    description,
    trigger,
    instructions: body || trimmed,
    version,
    author,
    tags: getArr('tags'),
    requires: getArr('requires'),
  };
}

// --- 1. LIVE skills.sh DISCOVERY ---

const SKILLS_SH_HOSTS = new Set(['skills.sh']);

export async function searchSkillsSh(query: string, limit = 18): Promise<{
  query: string;
  count: number;
  skills: SkillsShSearchItem[];
}> {
  const cleanQuery = query.trim().slice(0, 120) || 'agent';
  const safeLimit = Math.min(Math.max(1, Math.floor(limit || 18)), 30);
  const targetUrl = `https://skills.sh/api/search?q=${encodeURIComponent(cleanQuery)}&limit=${safeLimit}`;

  const { text, status } = await fetchTextSafe(targetUrl, {
    allowedHosts: SKILLS_SH_HOSTS,
    headers: { Accept: 'application/json' },
  });

  if (status < 200 || status >= 300) {
    throw new Error(`skills.sh search returned HTTP ${status}.`);
  }

  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Unexpected response from skills.sh registry.');
  }

  const rawList = Array.isArray(parsed?.skills) ? parsed.skills : [];
  const skills: SkillsShSearchItem[] = rawList
    .filter((item: any) => item && typeof item.name === 'string' && typeof item.source === 'string')
    .map((item: any) => ({
      id: String(item.id || `${item.source}/${item.skillId || item.name}`),
      source: String(item.source),
      skillId: String(item.skillId || item.name),
      name: String(item.name),
      installs: typeof item.installs === 'number' ? item.installs : 0,
    }));

  return {
    query: cleanQuery,
    count: skills.length,
    skills,
  };
}

// --- 2. GITHUB / skills.sh / CLI SKILL IMPORTER ---

const GITHUB_HOSTS = new Set(['github.com', 'raw.githubusercontent.com', 'api.github.com']);

interface ParsedGitHubTarget {
  owner: string;
  repo: string;
  branch?: string;
  subPath?: string;
  filePath?: string;
  requestedSkillId?: string;
  sourceType: 'skills.sh' | 'github';
}

export function parseGitHubOrCliReference(rawInput: string, explicitSkillId?: string): ParsedGitHubTarget {
  let input = rawInput.trim();
  if (!input) {
    throw new Error('Please enter a GitHub URL, owner/repo, or npx skills add command.');
  }

  let skillFlag = explicitSkillId?.trim() || undefined;
  let sourceType: 'skills.sh' | 'github' = 'github';

  // Support CLI snippets: `npx skills add owner/repo --skill my-skill` or `npx skills add https://github.com/...`
  if (/^(npx|pnpx|bunx)\s+skills\s+add\s+/i.test(input)) {
    const flagMatch = input.match(/(?:--skill|-s)\s+["']?([a-zA-Z0-9._/-]+)["']?/);
    if (flagMatch && !skillFlag) {
      skillFlag = flagMatch[1];
    }
    const stripped = input
      .replace(/^(npx|pnpx|bunx)\s+skills\s+add\s+/i, '')
      .replace(/(?:--skill|-s)\s+["']?[a-zA-Z0-9._/-]+["']?/g, '')
      .replace(/--[a-zA-Z0-9-]+(?:\s+[^\s]+)?/g, '')
      .trim();
    input = stripped.split(/\s+/)[0] || '';
    sourceType = 'skills.sh';
  }

  // Support skills.sh URL: https://skills.sh/owner/repo/skill-id
  if (/^https?:\/\/(www\.)?skills\.sh\//i.test(input)) {
    const parsed = new URL(input);
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length < 2) {
      throw new Error('skills.sh URL must include owner and repository (e.g., https://skills.sh/owner/repo/skill).');
    }
    const [owner, repo, ...rest] = parts;
    validateOwnerRepo(owner, repo);
    return {
      owner,
      repo: repo.replace(/\.git$/i, ''),
      requestedSkillId: skillFlag || (rest.length > 0 ? rest.join('/') : undefined),
      sourceType: 'skills.sh',
    };
  }

  // Support raw.githubusercontent.com URL
  if (/^https?:\/\/raw\.githubusercontent\.com\//i.test(input)) {
    const parsed = new URL(input);
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length < 4) {
      throw new Error('Invalid raw.githubusercontent.com URL.');
    }
    const [owner, repo, branch, ...pathParts] = parts;
    validateOwnerRepo(owner, repo);
    return {
      owner,
      repo,
      branch,
      filePath: pathParts.join('/'),
      requestedSkillId: skillFlag,
      sourceType,
    };
  }

  // Support github.com URL (repo, tree/branch/path, blob/branch/path/SKILL.md)
  if (/^https?:\/\/(www\.)?github\.com\//i.test(input)) {
    const parsed = new URL(input);
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length < 2) {
      throw new Error('GitHub URL must include owner and repository.');
    }
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, '');
    validateOwnerRepo(owner, repo);

    if (parts[2] === 'blob' && parts.length >= 5) {
      const branch = parts[3];
      const filePath = parts.slice(4).join('/');
      return { owner, repo, branch, filePath, requestedSkillId: skillFlag, sourceType };
    }

    if (parts[2] === 'tree' && parts.length >= 4) {
      const branch = parts[3];
      const subPath = parts.slice(4).join('/');
      return { owner, repo, branch, subPath: subPath || undefined, requestedSkillId: skillFlag, sourceType };
    }

    return { owner, repo, requestedSkillId: skillFlag, sourceType };
  }

  // Support shorthand: owner/repo or owner/repo/skill-id
  const shorthandParts = input.replace(/^\/+|\/+$/g, '').split('/');
  if (shorthandParts.length >= 2 && !input.includes('://')) {
    const owner = shorthandParts[0];
    const repo = shorthandParts[1].replace(/\.git$/i, '');
    validateOwnerRepo(owner, repo);
    const rest = shorthandParts.slice(2).join('/');
    return {
      owner,
      repo,
      requestedSkillId: skillFlag || (rest || undefined),
      sourceType: explicitSkillId ? 'skills.sh' : sourceType,
    };
  }

  throw new Error('Unsupported GitHub reference. Use https://github.com/owner/repo, owner/repo, or npx skills add owner/repo.');
}

function validateOwnerRepo(owner: string, repo: string): void {
  if (!SAFE_SLUG_RE.test(owner) || !SAFE_SLUG_RE.test(repo.replace(/\.git$/i, ''))) {
    throw new Error('Invalid GitHub owner or repository name.');
  }
}

async function fetchRawGitHubFile(owner: string, repo: string, branch: string, filePath: string): Promise<string | null> {
  const encodedPath = filePath
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${encodedPath}`;
  try {
    const { text, status } = await fetchTextSafe(rawUrl, { allowedHosts: GITHUB_HOSTS });
    if (status >= 200 && status < 300 && text.trim().length > 0) {
      return text;
    }
  } catch {
    // Try next candidate
  }
  return null;
}

async function resolveDefaultBranch(owner: string, repo: string): Promise<string> {
  try {
    const repoMetaUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const { text, status } = await fetchTextSafe(repoMetaUrl, {
      allowedHosts: GITHUB_HOSTS,
      headers: githubHeaders(),
    });
    if (status === 200) {
      const parsed = JSON.parse(text);
      if (typeof parsed?.default_branch === 'string' && parsed.default_branch.trim()) {
        return parsed.default_branch.trim();
      }
    }
  } catch {
    // Fallback below
  }
  return 'main';
}

async function listRepoSkillPaths(
  owner: string,
  repo: string,
  branch: string,
  subPath?: string
): Promise<{ skillFiles: string[]; allPaths: string[] }> {
  const treeUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`;
  const { text, status } = await fetchTextSafe(treeUrl, {
    allowedHosts: GITHUB_HOSTS,
    headers: githubHeaders(),
  });
  if (status !== 200) {
    return { skillFiles: [], allPaths: [] };
  }
  const parsed = JSON.parse(text);
  const tree: Array<{ path?: string; type?: string }> = Array.isArray(parsed?.tree) ? parsed.tree : [];
  const allPaths = tree.filter((item) => item.type === 'blob' && typeof item.path === 'string').map((item) => item.path as string);

  const normalizedSub = subPath ? subPath.replace(/^\/+|\/+$/g, '') : '';
  const skillFiles = allPaths.filter((p) => {
    if (normalizedSub && p !== normalizedSub && !p.startsWith(`${normalizedSub}/`)) {
      return false;
    }
    const base = p.split('/').pop() || '';
    return base.toLowerCase() === 'skill.md';
  });

  return { skillFiles, allPaths };
}

function findBundledFilesForSkillPath(skillFilePath: string, allPaths: string[]): string[] {
  const dir = skillFilePath.includes('/') ? skillFilePath.slice(0, skillFilePath.lastIndexOf('/')) : '';
  if (!dir) return [];
  return allPaths
    .filter((p) => p !== skillFilePath && p.startsWith(`${dir}/`))
    .map((p) => p.slice(dir.length + 1))
    .slice(0, 30);
}

export async function importSkillsFromGitHub(
  rawInput: string,
  explicitSkillId?: string
): Promise<ImportedSkillPayload[]> {
  const target = parseGitHubOrCliReference(rawInput, explicitSkillId);
  const { owner, repo, subPath, filePath, requestedSkillId, sourceType } = target;
  const repoSlug = `${owner}/${repo}`;

  // Case A: Direct file path specified (blob/raw URL)
  if (filePath) {
    const branchesToTry = target.branch ? [target.branch] : ['main', 'master'];
    for (const branch of branchesToTry) {
      const content = await fetchRawGitHubFile(owner, repo, branch, filePath);
      if (content) {
        const folderName = filePath.split('/').slice(-2, -1)[0] || repo;
        const parsed = parseSkillFrontmatterServer(content, requestedSkillId || folderName);
        return [
          {
            ...parsed,
            rawMarkdown: content,
            source: sourceType,
            sourceRepo: repoSlug,
            sourceUrl: `https://github.com/${owner}/${repo}/blob/${branch}/${filePath}`,
          },
        ];
      }
    }
    throw new Error(`Could not download "${filePath}" from ${repoSlug}. Check that the repository is public and the file exists.`);
  }

  // Case B: Specific skillId requested (e.g. from skills.sh search click) -> fast direct raw probe first!
  const branch = target.branch || (await resolveDefaultBranch(owner, repo));
  const candidateBranches = Array.from(new Set([branch, 'main', 'master']));

  if (requestedSkillId) {
    const cleanSkillId = requestedSkillId.replace(/^\/+|\/+$/g, '');
    const candidatePaths = [
      `skills/${cleanSkillId}/SKILL.md`,
      `.claude/skills/${cleanSkillId}/SKILL.md`,
      `.agents/skills/${cleanSkillId}/SKILL.md`,
      `.cursor/skills/${cleanSkillId}/SKILL.md`,
      `${cleanSkillId}/SKILL.md`,
      `src/skills/${cleanSkillId}/SKILL.md`,
      `SKILL.md`,
    ];

    for (const br of candidateBranches) {
      for (const candidate of candidatePaths) {
        const content = await fetchRawGitHubFile(owner, repo, br, candidate);
        if (content) {
          const parsed = parseSkillFrontmatterServer(content, cleanSkillId);
          return [
            {
              ...parsed,
              rawMarkdown: content,
              source: sourceType,
              sourceRepo: repoSlug,
              sourceUrl: `https://github.com/${owner}/${repo}/blob/${br}/${candidate}`,
            },
          ];
        }
      }
    }
  }

  // Case C: Scan repository tree for SKILL.md files
  let activeBranch = branch;
  let treeScan = await listRepoSkillPaths(owner, repo, activeBranch, subPath);
  if (treeScan.skillFiles.length === 0 && activeBranch !== 'master') {
    const fallbackScan = await listRepoSkillPaths(owner, repo, 'master', subPath);
    if (fallbackScan.skillFiles.length > 0) {
      activeBranch = 'master';
      treeScan = fallbackScan;
    }
  }

  let matchedFiles = treeScan.skillFiles;

  // If a specific skillId was asked and direct probe missed, filter scanned SKILL.md paths by slug/folder
  if (requestedSkillId && matchedFiles.length > 0) {
    const needle = requestedSkillId.toLowerCase();
    const narrowed = matchedFiles.filter((p) => p.toLowerCase().includes(needle));
    if (narrowed.length > 0) {
      matchedFiles = narrowed;
    }
  }

  // Final direct root fallback if GitHub API was rate-limited
  if (matchedFiles.length === 0) {
    const fallbackCandidates = subPath
      ? [`${subPath.replace(/^\/+|\/+$/g, '')}/SKILL.md`]
      : ['SKILL.md', 'skills/SKILL.md'];
    for (const br of candidateBranches) {
      for (const cand of fallbackCandidates) {
        const content = await fetchRawGitHubFile(owner, repo, br, cand);
        if (content) {
          const parsed = parseSkillFrontmatterServer(content, requestedSkillId || repo);
          return [
            {
              ...parsed,
              rawMarkdown: content,
              source: sourceType,
              sourceRepo: repoSlug,
              sourceUrl: `https://github.com/${owner}/${repo}/blob/${br}/${cand}`,
            },
          ];
        }
      }
    }
    throw new Error(
      `No SKILL.md files found in "${repoSlug}"${subPath ? ` under "${subPath}"` : ''}. Verify the repository is public and contains a SKILL.md file.`
    );
  }

  const limitedFiles = matchedFiles.slice(0, MAX_SKILLS_PER_REPO);
  const results: ImportedSkillPayload[] = [];

  await Promise.all(
    limitedFiles.map(async (pathItem) => {
      const content = await fetchRawGitHubFile(owner, repo, activeBranch, pathItem);
      if (!content) return;
      const folderName = pathItem.includes('/') ? pathItem.split('/').slice(-2, -1)[0] : repo;
      const parsed = parseSkillFrontmatterServer(content, folderName);
      const bundledFiles = findBundledFilesForSkillPath(pathItem, treeScan.allPaths);
      results.push({
        ...parsed,
        rawMarkdown: content,
        source: sourceType,
        sourceRepo: repoSlug,
        sourceUrl: `https://github.com/${owner}/${repo}/blob/${activeBranch}/${pathItem}`,
        bundledFiles: bundledFiles.length > 0 ? bundledFiles : undefined,
      });
    })
  );

  if (results.length === 0) {
    throw new Error(`Found SKILL.md paths in ${repoSlug}, but failed to download their contents.`);
  }

  // If a specific skillId was requested (e.g. from skills.sh or --skill), match by parsed frontmatter slug
  if (requestedSkillId && results.length > 1) {
    const normalizedReq = requestedSkillId
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const exactMatch = results.filter((r) => r.slug === normalizedReq);
    if (exactMatch.length > 0) {
      return exactMatch;
    }
    const partialMatch = results.filter(
      (r) => r.slug.includes(normalizedReq) || normalizedReq.includes(r.slug)
    );
    if (partialMatch.length > 0) {
      return partialMatch;
    }
  }

  // Stable sort by name
  results.sort((a, b) => a.name.localeCompare(b.name));
  return results;
}

// --- 3. DIRECT HTTPS SKILL.md URL IMPORTER (SSRF-GUARDED) ---

export async function importSkillFromDirectUrl(rawUrl: string): Promise<ImportedSkillPayload> {
  const cleaned = rawUrl.trim();
  // Automatically route GitHub & skills.sh URLs to the dedicated GitHub/skills.sh importer
  if (
    /^https?:\/\/(www\.)?(github\.com|raw\.githubusercontent\.com|skills\.sh)\//i.test(cleaned)
  ) {
    const imported = await importSkillsFromGitHub(cleaned);
    return imported[0];
  }

  const { text, status, finalUrl } = await fetchTextSafe(cleaned);
  if (status < 200 || status >= 300) {
    throw new Error(`Remote URL returned HTTP ${status}.`);
  }

  if (!text.trim()) {
    throw new Error('Remote skill file is empty.');
  }

  // Reject HTML error pages disguised as 200 responses
  const headSample = text.trim().slice(0, 200).toLowerCase();
  if (headSample.startsWith('<!doctype html') || headSample.startsWith('<html')) {
    throw new Error('URL returned an HTML webpage instead of a raw SKILL.md markdown file.');
  }

  const urlObj = new URL(finalUrl);
  const pathSegments = urlObj.pathname.split('/').filter(Boolean);
  const fallbackSlug =
    pathSegments[pathSegments.length - 1]?.replace(/\.md$/i, '') ||
    urlObj.hostname.replace(/\./g, '-');

  const parsed = parseSkillFrontmatterServer(text, fallbackSlug);
  return {
    ...parsed,
    rawMarkdown: text,
    source: 'url',
    sourceUrl: finalUrl,
  };
}
