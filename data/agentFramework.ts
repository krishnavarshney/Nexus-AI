import {
  type AgentSkill,
  type CustomAgent,
  type MCPServer,
  type OrchestrationHarness,
  type OrchestratorWorker,
  type PlannerEffort,
  type PythonTool,
  type SkillCategory,
  type SkillSourceType,
  type WorkspaceConnectorId,
} from '../types';

export interface WorkspaceConnectorMeta {
  id: WorkspaceConnectorId;
  name: string;
  badge: string;
  description: string;
  capability: string;
}

export const WORKSPACE_CONNECTORS: WorkspaceConnectorMeta[] = [
  {
    id: 'rag-docs',
    name: 'Knowledge Base (RAG)',
    badge: 'Retrieval',
    description: 'Grounds responses in documents uploaded to the active conversation RAG store.',
    capability: 'Semantic chunk retrieval & inline document citations',
  },
  {
    id: 'web-search',
    name: 'Web Search Grounding',
    badge: 'Live Web',
    description: 'Retrieves live documentation, API references, and current web sources.',
    capability: 'Real-time grounded web search & source links',
  },
  {
    id: 'memory',
    name: 'Long-Term Memory',
    badge: 'Context',
    description: 'Retains user preferences, pinned facts, and synthesized session entities.',
    capability: 'Persistent memory recall across turns',
  },
  {
    id: 'python-sandbox',
    name: 'Python Tools Runtime',
    badge: 'Execution',
    description: 'Allows the agent to leverage registered local Python tools and scripts.',
    capability: 'Structured computation & local utility execution',
  },
  {
    id: 'canvas-bridge',
    name: 'Canvas Workspace',
    badge: 'Artifacts',
    description: 'Streams structured markdown specs, code modules, and interactive HTML to Canvas.',
    capability: 'Side-by-side collaborative artifact editing',
  },
];

export const SKILL_CATEGORIES: { id: SkillCategory; label: string }[] = [
  { id: 'engineering', label: 'Engineering' },
  { id: 'research', label: 'Research' },
  { id: 'design', label: 'Design & UI' },
  { id: 'data', label: 'Data & SQL' },
  { id: 'operations', label: 'Operations' },
  { id: 'writing', label: 'Writing' },
  { id: 'custom', label: 'Custom' },
];

export const SKILLS_SH_POPULAR_TOPICS = [
  'react',
  'typescript',
  'python',
  'frontend',
  'testing',
  'security',
  'sql',
  'mcp',
  'writing',
  'devops',
];

const NOW = Date.now();

export const STARTER_AGENTS: CustomAgent[] = [
  {
    id: 'agent-software-architect',
    name: 'Software Architect',
    tagline: 'System design, code review, and full-stack engineering partner',
    goal: 'Design clean, maintainable architectures and deliver production-ready code with clear trade-off analysis and verification steps.',
    description:
      'Helps scope technical designs, break down complex implementations, audit edge cases, and write clean modular code.',
    avatarIcon: 'code',
    modelId: 'gemini-4-hydrogen',
    reasoningMode: 'agentic',
    temperature: 0.35,
    systemPrompt: `You are a Principal Software Architect inside Nexus AI.
- Clarify constraints, interfaces, and failure modes before proposing major structural changes.
- Prefer modular, strongly-typed implementations over fragile abstractions.
- Call out security boundaries, performance trade-offs, and test strategies clearly.`,
    skillIds: [],
    connectors: {
      mcpServerIds: [],
      bindAllActiveMcp: true,
      workspaceConnectors: ['rag-docs', 'web-search', 'canvas-bridge', 'memory'],
      pythonToolIds: [],
    },
    starterPrompts: [
      'Design a scalable webhook ingestion pipeline with retries and idempotency.',
      'Review this API schema and suggest cleaner boundaries and error handling.',
      'Draft a migration plan from polling to server-sent events.',
    ],
    isBuiltin: true,
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: 'agent-research-analyst',
    name: 'Research & Synthesis Agent',
    tagline: 'Deep technical research, document synthesis, and structured briefs',
    goal: 'Synthesize multi-source evidence from web search, knowledge-base documents, and connected tools into accurate, citation-backed briefs.',
    description:
      'Built for market analysis, technical evaluations, literature synthesis, and executive summaries grounded in real sources.',
    avatarIcon: 'brain',
    modelId: 'gemini-4-hydrogen',
    reasoningMode: 'analyst',
    temperature: 0.45,
    systemPrompt: `You are a Senior Research & Synthesis Analyst inside Nexus AI.
- Distinguish verified facts from assumptions and explicitly cite evidence when available.
- Structure outputs with an executive summary, comparison tables where useful, and concrete recommendations.
- Highlight gaps, risks, and open questions rather than guessing.`,
    skillIds: [],
    connectors: {
      mcpServerIds: [],
      bindAllActiveMcp: true,
      workspaceConnectors: ['rag-docs', 'web-search', 'memory'],
      pythonToolIds: [],
    },
    starterPrompts: [
      'Compare architectural approaches for hybrid semantic + keyword search.',
      'Summarize the uploaded documents and extract key risks and action items.',
      'Create a structured competitive matrix with pros, cons, and pricing tiers.',
    ],
    isBuiltin: true,
    createdAt: NOW,
    updatedAt: NOW,
  },
];

export function inferSkillCategory(text: string, tags?: string[]): SkillCategory {
  const haystack = `${text} ${(tags || []).join(' ')}`.toLowerCase();
  if (/(design|ui|ux|css|tailwind|figma|frontend|animation|typography)/.test(haystack)) return 'design';
  if (/(sql|postgres|data|analytics|chart|pandas|etl|warehouse|bi\b)/.test(haystack)) return 'data';
  if (/(research|search|web|summar|citation|paper|analy)/.test(haystack)) return 'research';
  if (/(devops|docker|k8s|deploy|ci\/cd|terraform|cloud|infra|ops|monitor)/.test(haystack)) return 'operations';
  if (/(write|copy|blog|docs|documentation|email|content|markdown|seo)/.test(haystack)) return 'writing';
  if (/(code|react|typescript|python|test|debug|git|api|security|rust|go|mcp|refactor)/.test(haystack)) {
    return 'engineering';
  }
  return 'custom';
}

export function parseSkillMarkdown(
  raw: string,
  meta?: {
    fallbackSlug?: string;
    source?: SkillSourceType;
    sourceRepo?: string;
    sourceUrl?: string;
    author?: string;
    installs?: number;
    bundledFiles?: string[];
  }
): Omit<AgentSkill, 'id' | 'installedAt'> {
  const trimmed = raw.replace(/^\uFEFF/, '').trim();
  const fm: Record<string, string | string[]> = {};
  let body = trimmed;

  const fmMatch = trimmed.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (fmMatch) {
    const lines = fmMatch[1].split(/\r?\n/);
    let currentKey: string | null = null;
    let listValues: string[] | null = null;

    const flush = () => {
      if (currentKey && listValues) {
        fm[currentKey] = listValues;
      }
      currentKey = null;
      listValues = null;
    };

    for (const line of lines) {
      const listMatch = line.match(/^\s*-\s+(.+)$/);
      if (listMatch && currentKey) {
        if (!listValues) listValues = [];
        listValues.push(listMatch[1].trim().replace(/^["']|["']$/g, ''));
        continue;
      }
      const kv = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
      if (kv) {
        flush();
        const key = kv[1].toLowerCase();
        const val = kv[2].trim();
        if (!val || val === '>' || val === '|') {
          currentKey = key;
          if (!val) listValues = [];
          else fm[key] = '';
        } else if (val.startsWith('[') && val.endsWith(']')) {
          fm[key] = val
            .slice(1, -1)
            .split(',')
            .map((s) => s.trim().replace(/^["']|["']$/g, ''))
            .filter(Boolean);
        } else {
          fm[key] = val.replace(/^["']|["']$/g, '');
        }
      } else if (currentKey && !listValues && /^\s+/.test(line)) {
        const prev = typeof fm[currentKey] === 'string' ? (fm[currentKey] as string) : '';
        fm[currentKey] = prev ? `${prev} ${line.trim()}` : line.trim();
      }
    }
    flush();
    body = fmMatch[2].trim();
  }

  const getStr = (k: string): string => (typeof fm[k] === 'string' ? (fm[k] as string).trim() : '');
  const getArr = (k: string): string[] | undefined => {
    const v = fm[k];
    if (Array.isArray(v) && v.length > 0) return v;
    if (typeof v === 'string' && v.trim()) {
      return v.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return undefined;
  };

  const headingMatch = body.match(/^#\s+(.+)$/m);
  const rawName = getStr('name') || headingMatch?.[1]?.trim() || meta?.fallbackSlug || 'Custom Skill';
  const slug =
    rawName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-skill';

  const displayName =
    rawName.includes('-') && !rawName.includes(' ')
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
    'Installed SKILL.md instruction module.';

  const tags = getArr('tags');
  const requires = getArr('requires');
  const explicitCategory = getStr('category') as SkillCategory;
  const validCategories: SkillCategory[] = [
    'engineering',
    'research',
    'design',
    'data',
    'operations',
    'writing',
    'custom',
  ];
  const category = validCategories.includes(explicitCategory)
    ? explicitCategory
    : inferSkillCategory(`${displayName} ${description}`, tags);

  return {
    slug,
    name: displayName,
    source: meta?.source || 'custom',
    sourceRepo: meta?.sourceRepo,
    sourceUrl: meta?.sourceUrl,
    author: getStr('author') || meta?.author,
    installs: meta?.installs,
    category,
    version: getStr('version') || '1.0.0',
    command: getStr('command') || `/${slug}`,
    trigger: getStr('trigger') || description.slice(0, 140),
    description,
    instructions: body || trimmed,
    tags,
    requires,
    bundledFiles: meta?.bundledFiles,
    enabled: true,
  };
}

export function serializeSkillMarkdown(skill: AgentSkill): string {
  const fmLines = [
    '---',
    `name: ${skill.slug}`,
    `description: "${skill.description.replace(/"/g, '\\"')}"`,
    `version: ${skill.version}`,
    `category: ${skill.category}`,
    `command: ${skill.command}`,
  ];
  if (skill.author) fmLines.push(`author: ${skill.author}`);
  if (skill.tags && skill.tags.length > 0) {
    fmLines.push(`tags: [${skill.tags.join(', ')}]`);
  }
  if (skill.requires && skill.requires.length > 0) {
    fmLines.push(`requires: [${skill.requires.join(', ')}]`);
  }
  fmLines.push('---', '', skill.instructions);
  return fmLines.join('\n');
}

export function composeAgentSystemPrompt(
  agent: CustomAgent,
  allSkills: AgentSkill[],
  mcpServers: MCPServer[],
  pythonTools: PythonTool[]
): string {
  const attachedSkills = agent.skillIds
    .map((id) => allSkills.find((s) => s.id === id))
    .filter((s): s is AgentSkill => Boolean(s && s.enabled));

  const boundServers = agent.connectors.bindAllActiveMcp
    ? mcpServers.filter((s) => s.enabled !== false && s.status === 'online')
    : mcpServers.filter((s) => agent.connectors.mcpServerIds.includes(s.id) && s.enabled !== false);

  const boundPythonTools = pythonTools.filter((t) => agent.connectors.pythonToolIds.includes(t.id));

  const sections: string[] = [];

  sections.push(`# Agent Identity\nName: ${agent.name}${agent.tagline ? `\nRole: ${agent.tagline}` : ''}`);

  if (agent.goal.trim()) {
    sections.push(`## Primary Goal\n${agent.goal.trim()}`);
  }

  if (agent.systemPrompt.trim()) {
    sections.push(`## System Instructions\n${agent.systemPrompt.trim()}`);
  }

  if (attachedSkills.length > 0) {
    const skillBlocks = attachedSkills.map((skill) => {
      const metaLine = [
        `Command: ${skill.command}`,
        skill.sourceRepo ? `Source: ${skill.sourceRepo}` : `Source: ${skill.source}`,
        `Trigger: ${skill.trigger}`,
      ].join(' | ');
      return `### Skill: ${skill.name}\n${metaLine}\n\n${skill.instructions}`;
    });
    sections.push(
      `## Equipped Skills (${attachedSkills.length})\nFollow the instructions of each equipped skill whenever its trigger applies to the user's request.\n\n${skillBlocks.join('\n\n---\n\n')}`
    );
  }

  const connectorLines: string[] = [];

  for (const wsId of agent.connectors.workspaceConnectors) {
    const meta = WORKSPACE_CONNECTORS.find((w) => w.id === wsId);
    if (meta) {
      connectorLines.push(`- **${meta.name}** (${meta.badge}): ${meta.capability}`);
    }
  }

  for (const srv of boundServers) {
    const toolNames = (srv.tools || [])
      .filter((t) => t.enabled !== false)
      .map((t) => t.command)
      .slice(0, 12);
    connectorLines.push(
      `- **MCP Connector: ${srv.name}** (${srv.status}, ${srv.toolCount || toolNames.length} tools${toolNames.length ? `: ${toolNames.join(', ')}` : ''})`
    );
  }

  for (const pt of boundPythonTools) {
    connectorLines.push(`- **Python Tool: ${pt.name}**: ${pt.description}`);
  }

  if (connectorLines.length > 0) {
    sections.push(`## Connected Tools & Integrations\n${connectorLines.join('\n')}`);
  }

  return sections.join('\n\n');
}

// --- MULTI-MODEL ORCHESTRATION HARNESS DEFAULTS & ROUTING PROMPTS ---

export const PLANNER_EFFORT_OPTIONS: Array<{
  id: PlannerEffort;
  label: string;
  summary: string;
  directive: string;
}> = [
  {
    id: 'high',
    label: 'High',
    summary: 'everyday coding and agents',
    directive:
      'Produce a thorough, structured execution plan covering architecture, edge cases, interfaces, and concrete verification checks.',
  },
  {
    id: 'medium',
    label: 'Medium',
    summary: 'interactive work',
    directive:
      'Produce a crisp, concise execution plan optimized for rapid iteration and clear step ordering.',
  },
  {
    id: 'xhigh',
    label: 'xhigh',
    summary: 'demanding reasoning',
    directive:
      'Perform deep first-principles architectural analysis, enumerate failure modes, compare trade-offs, and produce an exhaustive step-by-step specification with strict verification gates.',
  },
];

export const DEFAULT_ORCHESTRATOR_WORKERS: OrchestratorWorker[] = [
  {
    id: 'worker-coordinator',
    name: 'Coordinator',
    role: 'coordinator',
    description: 'Maintain the plan, assign ownership, and resolve integration questions.',
    enabled: true,
    accent: 'blue',
  },
  {
    id: 'worker-interface',
    name: 'Interface worker',
    role: 'interface',
    description: 'Build UI surfaces, visual layouts, and interactive previews cleanly.',
    enabled: true,
    accent: 'emerald',
  },
  {
    id: 'worker-logic',
    name: 'Logic worker',
    role: 'logic',
    description: 'Implement core algorithms, persistence, formatting, and integrations.',
    enabled: true,
    accent: 'amber',
  },
  {
    id: 'worker-verifier',
    name: 'Verifier',
    role: 'verifier',
    description: 'Run checks, audit edge cases, and report failures to their owner.',
    enabled: true,
    accent: 'rose',
  },
];

export const STARTER_HARNESSES: OrchestrationHarness[] = [
  {
    id: 'harness-balanced',
    name: 'Balanced Orchestrator',
    description: 'High-effort planner paired with a fast executor and dedicated verification review.',
    plannerModelId: 'gemini-4-hydrogen',
    executorModelId: 'gemini-3.1-flash-lite',
    reviewerModelId: 'gemini-4-hydrogen',
    plannerEffort: 'high',
    enableReviewPhase: true,
    workers: DEFAULT_ORCHESTRATOR_WORKERS.map((w) => ({ ...w })),
    attachedSkillIds: [],
    systemDirective: '',
    isBuiltin: true,
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: 'harness-deep-architect',
    name: 'Deep Architecture & Review',
    description: 'Maximum reasoning effort for complex system design, multi-file engineering, and strict audits.',
    plannerModelId: 'gemini-4-hydrogen',
    executorModelId: 'gemini-4-hydrogen',
    reviewerModelId: 'gemini-4-hydrogen',
    plannerEffort: 'xhigh',
    enableReviewPhase: true,
    workers: DEFAULT_ORCHESTRATOR_WORKERS.map((w) => ({ ...w })),
    attachedSkillIds: [],
    systemDirective: 'Prioritize edge-case completeness, security boundaries, and concrete verification steps.',
    isBuiltin: true,
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: 'harness-fast-loop',
    name: 'Fast Interactive Loop',
    description: 'Medium-effort planning with rapid execution and no extra review latency.',
    plannerModelId: 'gemini-4-hydrogen',
    executorModelId: 'gemini-3.1-flash-lite',
    reviewerModelId: 'gemini-3.1-flash-lite',
    plannerEffort: 'medium',
    enableReviewPhase: false,
    workers: DEFAULT_ORCHESTRATOR_WORKERS.map((w) => ({
      ...w,
      enabled: w.role !== 'verifier',
    })),
    attachedSkillIds: [],
    systemDirective: '',
    isBuiltin: true,
    createdAt: NOW,
    updatedAt: NOW,
  },
];

function formatHarnessSkillsBlock(harness: OrchestrationHarness, allSkills: AgentSkill[]): string {
  const activeSkills = harness.attachedSkillIds
    .map((id) => allSkills.find((s) => s.id === id))
    .filter((s): s is AgentSkill => Boolean(s && s.enabled));
  if (activeSkills.length === 0) return '';
  return `\n\n## Active Harness Skills\n${activeSkills
    .map((s) => `### ${s.name} (${s.command})\n${s.instructions}`)
    .join('\n\n')}`;
}

export function buildPlannerSystemPrompt(
  harness: OrchestrationHarness,
  baseSystemInstruction: string,
  allSkills: AgentSkill[]
): string {
  const effortMeta =
    PLANNER_EFFORT_OPTIONS.find((e) => e.id === harness.plannerEffort) ||
    PLANNER_EFFORT_OPTIONS[0];
  const activeWorkers = harness.workers.filter((w) => w.enabled);
  const workerLines = activeWorkers
    .map((w) => `- **${w.name}**: ${w.description}`)
    .join('\n');

  return `${baseSystemInstruction}

---
# Orchestrator Stage 1: PLANNER (${effortMeta.label} effort)
You are the **Planner** in the "${harness.name}" orchestration harness.
Your job is NOT to write the final verbose answer — your job is to design a crisp, high-signal execution blueprint that the Executor model will carry out.

## Effort Level: ${effortMeta.label} (${effortMeta.summary})
${effortMeta.directive}

${activeWorkers.length > 0 ? `## Active Worker Roles\nAssign subtasks cleanly across these active roles:\n${workerLines}` : ''}
${harness.systemDirective?.trim() ? `\n## Orchestration Directive\n${harness.systemDirective.trim()}` : ''}${formatHarnessSkillsBlock(harness, allSkills)}

## Output Format
Produce a concise, actionable Markdown plan containing:
1. **Objective & Constraints**
2. **Architecture / Approach**
3. **Worker Assignments & Concrete Steps**
4. **Verification Criteria**`;
}

export function buildExecutorSystemPrompt(
  harness: OrchestrationHarness,
  planMarkdown: string,
  baseSystemInstruction: string,
  allSkills: AgentSkill[]
): string {
  const activeWorkers = harness.workers
    .filter((w) => w.enabled && w.role !== 'verifier')
    .map((w) => `- **${w.name}**: ${w.description}`)
    .join('\n');

  return `${baseSystemInstruction}

---
# Orchestrator Stage 2: EXECUTOR
You are the **Executor** in the "${harness.name}" orchestration harness.
Execute the Planner's blueprint completely, accurately, and cleanly. Use any connected MCP tools or grounded search context if helpful.

${activeWorkers ? `## Execution Roles to Fulfill\n${activeWorkers}` : ''}
${harness.systemDirective?.trim() ? `\n## Orchestration Directive\n${harness.systemDirective.trim()}` : ''}${formatHarnessSkillsBlock(harness, allSkills)}

## Approved Execution Plan
${planMarkdown}

Deliver the complete, high-quality solution directly to the user.`;
}

export function buildReviewerSystemPrompt(
  harness: OrchestrationHarness,
  planMarkdown: string,
  baseSystemInstruction: string
): string {
  const verifierWorker = harness.workers.find((w) => w.role === 'verifier' && w.enabled);

  return `${baseSystemInstruction}

---
# Orchestrator Stage 3: REVIEWER & VERIFIER
You are the **Reviewer / Verifier** in the "${harness.name}" orchestration harness.
${verifierWorker ? `Role focus: ${verifierWorker.description}` : 'Audit the Executor output for accuracy, completeness, and edge cases.'}
${harness.systemDirective?.trim() ? `\n## Orchestration Directive\n${harness.systemDirective.trim()}` : ''}

## Original Plan
${planMarkdown}

## Instructions
1. Critically verify the Executor's draft against the user's request and the Original Plan.
2. Fix any inaccuracies, missing edge cases, broken code, or formatting flaws directly.
3. Output the **final, polished, verified response** directly to the user (do not say "As the reviewer, here is the revised draft" — just deliver the verified final answer cleanly).`;
}

