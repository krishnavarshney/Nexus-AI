import JSZip from 'jszip';
import { type AgentSkill, type SkillsShEntry } from '../types';
import { parseSkillMarkdown } from '../data/agentFramework';

const MAX_ZIP_BYTES = 10 * 1024 * 1024; // 10 MB compressed zip guard
const MAX_MD_BYTES = 512 * 1024; // 512 KB per SKILL.md
const MAX_SKILLS_PER_ZIP = 25;

export type ParsedInstallableSkill = Omit<AgentSkill, 'id' | 'installedAt'>;

export async function searchSkillsShRegistry(
  query: string,
  limit = 18
): Promise<{ query: string; count: number; skills: SkillsShEntry[] }> {
  const params = new URLSearchParams({
    q: query.trim() || 'agent',
    limit: String(limit),
  });
  const res = await fetch(`/api/skills/search?${params.toString()}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Failed to search skills.sh (HTTP ${res.status}).`);
  }
  return {
    query: data.query || query,
    count: typeof data.count === 'number' ? data.count : Array.isArray(data.skills) ? data.skills.length : 0,
    skills: Array.isArray(data.skills) ? data.skills : [],
  };
}

export async function importSkillsFromGitHubApi(
  reference: string,
  options?: { skillId?: string; installs?: number }
): Promise<ParsedInstallableSkill[]> {
  const res = await fetch('/api/skills/import/github', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: reference.trim(),
      skillId: options?.skillId,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `GitHub skill import failed (HTTP ${res.status}).`);
  }
  const items: any[] = Array.isArray(data?.skills) ? data.skills : [];
  if (items.length === 0) {
    throw new Error('No installable SKILL.md files were returned.');
  }
  return items.map((item) =>
    parseSkillMarkdown(String(item.rawMarkdown || item.instructions || ''), {
      fallbackSlug: item.slug || item.name,
      source: item.source === 'skills.sh' ? 'skills.sh' : 'github',
      sourceRepo: item.sourceRepo,
      sourceUrl: item.sourceUrl,
      author: item.author,
      installs: options?.installs,
      bundledFiles: Array.isArray(item.bundledFiles) ? item.bundledFiles : undefined,
    })
  );
}

export async function importSkillFromDirectUrlApi(url: string): Promise<ParsedInstallableSkill[]> {
  const res = await fetch('/api/skills/import/url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: url.trim() }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Skill URL import failed (HTTP ${res.status}).`);
  }
  const items: any[] = Array.isArray(data?.skills)
    ? data.skills
    : data?.skill
      ? [data.skill]
      : [];
  if (items.length === 0) {
    throw new Error('No skill content returned from URL.');
  }
  return items.map((item) =>
    parseSkillMarkdown(String(item.rawMarkdown || item.instructions || ''), {
      fallbackSlug: item.slug || item.name,
      source: item.source || 'url',
      sourceRepo: item.sourceRepo,
      sourceUrl: item.sourceUrl || url.trim(),
      author: item.author,
      bundledFiles: Array.isArray(item.bundledFiles) ? item.bundledFiles : undefined,
    })
  );
}

function isSafeArchivePath(entryPath: string): boolean {
  if (!entryPath || entryPath.startsWith('/') || entryPath.includes('\\')) return false;
  const parts = entryPath.split('/');
  if (parts.some((p) => p === '..' || p === '.')) return false;
  if (parts.some((p) => p === '__MACOSX' || p.startsWith('._'))) return false;
  return true;
}

export async function importSkillsFromZipFile(file: File): Promise<ParsedInstallableSkill[]> {
  if (file.size > MAX_ZIP_BYTES) {
    throw new Error('ZIP archive exceeds maximum size of 10 MB.');
  }

  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);

  const validFiles: Array<{ path: string; entry: JSZip.JSZipObject }> = [];
  zip.forEach((relativePath, entry) => {
    if (entry.dir) return;
    if (!isSafeArchivePath(relativePath)) return;
    validFiles.push({ path: relativePath, entry });
  });

  if (validFiles.length === 0) {
    throw new Error('ZIP archive does not contain any readable files.');
  }

  // Prefer SKILL.md files anywhere in the archive
  let targetFiles = validFiles.filter(({ path }) => {
    const base = path.split('/').pop()?.toLowerCase() || '';
    return base === 'skill.md';
  });

  // Fallback: if no SKILL.md is present, allow top-level or standalone .md files
  if (targetFiles.length === 0) {
    targetFiles = validFiles.filter(({ path }) => path.toLowerCase().endsWith('.md'));
  }

  if (targetFiles.length === 0) {
    throw new Error('No SKILL.md or Markdown files found inside the ZIP archive.');
  }

  const allPaths = validFiles.map((f) => f.path);
  const limited = targetFiles.slice(0, MAX_SKILLS_PER_ZIP);
  const parsedSkills: ParsedInstallableSkill[] = [];

  for (const { path, entry } of limited) {
    const bytes = await entry.async('uint8array');
    if (bytes.byteLength > MAX_MD_BYTES) {
      continue;
    }
    const text = new TextDecoder('utf-8').decode(bytes);
    if (!text.trim()) continue;

    const segments = path.split('/');
    const fileName = segments[segments.length - 1] || '';
    const parentFolder = segments.length >= 2 ? segments[segments.length - 2] : file.name.replace(/\.zip$/i, '');
    const fallbackSlug =
      fileName.toLowerCase() === 'skill.md'
        ? parentFolder
        : fileName.replace(/\.md$/i, '');

    const dirPrefix = segments.length >= 2 ? `${segments.slice(0, -1).join('/')}/` : '';
    const bundledFiles = dirPrefix
      ? allPaths
          .filter((p) => p !== path && p.startsWith(dirPrefix))
          .map((p) => p.slice(dirPrefix.length))
          .slice(0, 30)
      : [];

    parsedSkills.push(
      parseSkillMarkdown(text, {
        fallbackSlug,
        source: 'zip',
        sourceRepo: file.name,
        bundledFiles: bundledFiles.length > 0 ? bundledFiles : undefined,
      })
    );
  }

  if (parsedSkills.length === 0) {
    throw new Error('Could not parse any valid skill definitions from the ZIP archive.');
  }

  return parsedSkills;
}

export async function importSkillFromMarkdownFile(file: File): Promise<ParsedInstallableSkill> {
  if (file.size > MAX_MD_BYTES) {
    throw new Error('Skill file exceeds maximum allowed size (512 KB).');
  }
  const text = await file.text();
  if (!text.trim()) {
    throw new Error('Uploaded skill file is empty.');
  }
  const fallbackSlug = file.name.replace(/\.(md|markdown|txt)$/i, '') || 'uploaded-skill';
  return parseSkillMarkdown(text, {
    fallbackSlug,
    source: 'file',
    sourceRepo: file.name,
  });
}
