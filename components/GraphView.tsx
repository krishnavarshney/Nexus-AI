import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  BrainCircuit,
  Bot,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Check,
  ExternalLink,
  FileText,
  GitFork,
  Lightbulb,
  Link2,
  LocateFixed,
  Maximize2,
  MessageSquare,
  Minus,
  Network,
  Pin,
  Plus,
  Search,
  Sparkles,
  User,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
  ArrowUpRight,
  Layers,
} from 'lucide-react';
import { type Conversation, type Message, type ModelOutput, Role } from '../types';

type MindNodeKind =
  | 'brain'
  | 'cluster'
  | 'user'
  | 'model'
  | 'insight'
  | 'code'
  | 'tool'
  | 'source'
  | 'document'
  | 'memory'
  | 'entity';

type LayoutMode = 'mindmap' | 'tree';
type MapFilter = 'all' | 'insights' | 'context';
type WingSide = 'center' | 'left' | 'right';

interface MindNode {
  id: string;
  kind: MindNodeKind;
  title: string;
  subtitle?: string;
  badge?: string;
  preview: string;
  fullContent: string;
  parentId: string | null;
  branchColorIdx: number; // 0..5 -> maps to palette
  timestamp?: number;
  latencyMs?: number;
  wordCount?: number;
  turnNumber?: number;
  versionBadge?: string;
  url?: string;
  modelId?: string;
  toolInput?: string;
  codeLanguage?: string;
  isDashed?: boolean;
  defaultCollapsed?: boolean;
}

interface PositionedMindNode extends MindNode {
  x: number; // top-left x
  y: number; // top-left y
  width: number;
  height: number;
  side: WingSide;
  depth: number;
  childrenIds: string[];
  totalDescendants: number;
}

interface MindEdge {
  id: string;
  from: string;
  to: string;
  branchColorIdx: number;
  dashed?: boolean;
}

export interface GraphViewProps {
  conversation: Conversation;
  onBackToChat?: () => void;
  onAskFollowUp?: (prompt: string) => void;
}

// 6 cohesive semantic branch hues (mapped to HSL tuples for clean light + dark legibility)
const BRANCH_PALETTE = [
  { name: 'Blue', hsl: '217 91% 60%', hex: '#3b82f6' },
  { name: 'Violet', hsl: '262 83% 62%', hex: '#8b5cf6' },
  { name: 'Emerald', hsl: '152 69% 42%', hex: '#10b981' },
  { name: 'Amber', hsl: '35 92% 52%', hex: '#f59e0b' },
  { name: 'Rose', hsl: '346 84% 60%', hex: '#f43f5e' },
  { name: 'Teal', hsl: '174 72% 42%', hex: '#14b8a6' },
];

const BRAIN_W = 286;
const BRAIN_H = 114;
const PRIMARY_W = 252;
const PRIMARY_H = 104;
const LEAF_W = 224;
const LEAF_H = 78;

function getNodeDimensions(kind: MindNodeKind): { width: number; height: number } {
  switch (kind) {
    case 'brain':
      return { width: BRAIN_W, height: BRAIN_H };
    case 'user':
    case 'model':
      return { width: PRIMARY_W, height: PRIMARY_H };
    case 'cluster':
      return { width: 214, height: 68 };
    default:
      return { width: LEAF_W, height: LEAF_H };
  }
}

function stripThinkingTags(text: string): string {
  return text.replace(/\[OLLAMA_THINKING\][\s\S]*?\[\/OLLAMA_THINKING\]/g, '').trim();
}

function formatModelDisplayName(modelId: string): string {
  if (modelId === 'gemini-4-hydrogen') return 'Gemini 4 Flash';
  if (modelId === 'gemini-3.1-flash-lite') return 'Gemini 3.1 Flash Lite';
  const cleaned = modelId.replace(/^(openrouter|openai|anthropic|google)\//i, '');
  return cleaned
    .split(/[-_/]/)
    .filter(Boolean)
    .map((part) => (/^\d/.test(part) ? part : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(' ');
}

function formatTime(ts?: number): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatLatency(ms?: number): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function summarizePromptTitle(prompt: string, turnNum: number): string {
  const firstLine = prompt
    .replace(/[#>*`]/g, '')
    .split(/\n+/)
    .map((l) => l.trim())
    .find(Boolean);
  if (!firstLine) return `Turn ${turnNum}`;
  const clean = firstLine.replace(/\s+/g, ' ').trim();
  if (clean.length <= 42) return clean;
  return `${clean.slice(0, 40).trimEnd()}…`;
}

interface ExtractedInsight {
  title: string;
  body: string;
}

interface ExtractedCodeBlock {
  language: string;
  code: string;
}

/**
 * Extracts structured, informational knowledge nodes (headings, bold takeaways, key bullets)
 * from a model's markdown response so the Superbrain Mind Map surfaces real insights.
 */
function extractMarkdownInsights(markdown: string): {
  insights: ExtractedInsight[];
  codeBlocks: ExtractedCodeBlock[];
} {
  const codeBlocks: ExtractedCodeBlock[] = [];
  const withoutCode = markdown.replace(/```([\w+-]*)\n([\s\S]*?)```/g, (_, lang: string, code: string) => {
    const trimmed = code.trim();
    if (trimmed.length >= 16 && codeBlocks.length < 2) {
      codeBlocks.push({
        language: (lang || 'code').toLowerCase(),
        code: trimmed,
      });
    }
    return '\n';
  });

  const insights: ExtractedInsight[] = [];
  const seen = new Set<string>();

  const pushInsight = (rawTitle: string, rawBody: string) => {
    const title = rawTitle
      .replace(/[*_`[\]#]/g, '')
      .replace(/[:\-–—]\s*$/, '')
      .replace(/^\d+\.\s*/, '')
      .trim();
    if (!title || title.length < 3 || title.length > 72) return;
    const key = title.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const body = rawBody.trim() || title;
    insights.push({ title, body });
  };

  // 1. Extract Markdown headings + their section body
  const lines = withoutCode.split('\n');
  for (let i = 0; i < lines.length && insights.length < 4; i++) {
    const headingMatch = lines[i].match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      const headingText = headingMatch[1].trim();
      const sectionLines: string[] = [];
      for (let j = i + 1; j < lines.length; j++) {
        if (/^#{1,4}\s+/.test(lines[j])) break;
        if (lines[j].trim()) sectionLines.push(lines[j]);
        if (sectionLines.length >= 6) break;
      }
      pushInsight(headingText, sectionLines.join('\n') || headingText);
    }
  }

  // 2. If fewer than 3 headings, extract bold bullet points like "- **Key Concept**: explanation"
  if (insights.length < 3) {
    const boldBulletRegex = /^\s*(?:[-*•]|\d+\.)\s+\*\*([^*]{3,60})\*\*[:\-–—]?\s*(.*)$/gm;
    let match: RegExpExecArray | null;
    while ((match = boldBulletRegex.exec(withoutCode)) !== null && insights.length < 4) {
      pushInsight(match[1], match[2] ? `**${match[1]}**: ${match[2]}` : match[1]);
    }
  }

  // 3. Fallback: extract first few substantive bullet items if still empty
  if (insights.length === 0) {
    const plainBulletRegex = /^\s*(?:[-*•]|\d+\.)\s+(.{14,180})$/gm;
    let match: RegExpExecArray | null;
    while ((match = plainBulletRegex.exec(withoutCode)) !== null && insights.length < 3) {
      const cleanLine = match[1].replace(/[*_`]/g, '').trim();
      const shortTitle = cleanLine.length > 44 ? `${cleanLine.slice(0, 42).trimEnd()}…` : cleanLine;
      pushInsight(shortTitle, cleanLine);
    }
  }

  return { insights, codeBlocks };
}

function getMessageText(message: Message): string {
  if (message.role === Role.User) {
    const idx = message.activeVersionIndex ?? Math.max(0, message.content.length - 1);
    return (message.content[idx] || message.content[0] || '').trim();
  }
  const output = (Object.values(message.modelOutputs || {}) as (ModelOutput | undefined)[]).find(
    (o): o is ModelOutput => Boolean(o && o.responses?.[o.activeResponseIndex])
  );
  if (!output) return '';
  return stripThinkingTags(output.responses[output.activeResponseIndex].content.join('\n'));
}

/**
 * Builds the Superbrain Mind Map tree from the active conversation.
 */
function buildSuperbrainMindMap(
  conversation: Conversation,
  filter: MapFilter
): {
  nodes: MindNode[];
  edges: MindEdge[];
  stats: {
    turns: number;
    insights: number;
    tools: number;
    sources: number;
    contextItems: number;
    totalWords: number;
    models: string[];
  };
} {
  const nodes: MindNode[] = [];
  const edges: MindEdge[] = [];

  const readyDocs = (conversation.ragDocuments || []).filter((d) => d.status === 'ready');
  const pinnedMemories = (conversation.memories || []).filter((m) => m.type === 'pinned');
  const autoMemories = (conversation.memories || []).filter((m) => m.type !== 'pinned');
  const allMemories = [...pinnedMemories, ...autoMemories];
  const entities = conversation.entities || [];

  let turns = 0;
  let insightCount = 0;
  let toolCount = 0;
  let sourceCount = 0;
  let totalWords = 0;
  const modelsUsed = new Set<string>();

  const rootId = `brain_${conversation.id}`;

  // Pre-scan stats
  conversation.messages.forEach((msg) => {
    if (msg.role === Role.User) {
      turns += 1;
      totalWords += countWords(getMessageText(msg));
    } else if (msg.role === Role.Model) {
      Object.entries(msg.modelOutputs || {}).forEach(([modelId, out]) => {
        if (!out || !out.responses?.length) return;
        modelsUsed.add(formatModelDisplayName(modelId));
        const active = out.responses[Math.min(out.activeResponseIndex ?? 0, out.responses.length - 1)];
        if (active) {
          totalWords += countWords(stripThinkingTags(active.content.join('\n')));
        }
      });
    }
  });

  // Collect turn pairs (User + following Model responses) as radiating primary Superbrain branches
  interface TurnBundle {
    turnNumber: number;
    userMsg: Message;
    modelMsg?: Message;
  }
  const bundles: TurnBundle[] = [];
  for (let i = 0; i < conversation.messages.length; i++) {
    const msg = conversation.messages[i];
    if (msg.role === Role.User) {
      const next = conversation.messages[i + 1];
      if (next && next.role === Role.Model) {
        bundles.push({ turnNumber: bundles.length + 1, userMsg: msg, modelMsg: next });
        i += 1;
      } else {
        bundles.push({ turnNumber: bundles.length + 1, userMsg: msg });
      }
    } else if (msg.role === Role.Model && bundles.length === 0) {
      // Standalone model message fallback
      bundles.push({
        turnNumber: 1,
        userMsg: {
          id: `synthetic_${msg.id}`,
          role: Role.User,
          content: ['Session Start'],
          timestamp: msg.timestamp,
        },
        modelMsg: msg,
      });
    }
  }

  let nextBranchIdx = 0;

  if (filter === 'all' || filter === 'insights') {
    bundles.forEach((bundle) => {
      const colorIdx = nextBranchIdx % BRANCH_PALETTE.length;
      nextBranchIdx += 1;

      const activeUserIdx =
        bundle.userMsg.activeVersionIndex ?? Math.max(0, bundle.userMsg.content.length - 1);
      const userText = (bundle.userMsg.content[activeUserIdx] || bundle.userMsg.content[0] || '').trim();
      const userNodeId = `turn_${bundle.userMsg.id}`;

      nodes.push({
        id: userNodeId,
        kind: 'user',
        title: summarizePromptTitle(userText, bundle.turnNumber),
        subtitle: `Prompt #${bundle.turnNumber}${bundle.userMsg.timestamp ? ` · ${formatTime(bundle.userMsg.timestamp)}` : ''}`,
        badge: `T${bundle.turnNumber}`,
        preview:
          userText ||
          (bundle.userMsg.attachment?.name ? `Attachment: ${bundle.userMsg.attachment.name}` : 'User prompt'),
        fullContent: userText || '(No text content)',
        parentId: rootId,
        branchColorIdx: colorIdx,
        timestamp: bundle.userMsg.timestamp,
        wordCount: countWords(userText),
        turnNumber: bundle.turnNumber,
        versionBadge:
          bundle.userMsg.content.length > 1
            ? `v${activeUserIdx + 1}/${bundle.userMsg.content.length}`
            : undefined,
      });
      edges.push({
        id: `${rootId}->${userNodeId}`,
        from: rootId,
        to: userNodeId,
        branchColorIdx: colorIdx,
      });

      if (bundle.modelMsg) {
        const outputEntries = Object.entries(bundle.modelMsg.modelOutputs || {}).filter(
          ([, out]) => out && out.responses && out.responses.length > 0
        ) as Array<[string, ModelOutput]>;

        outputEntries.forEach(([modelId, output]) => {
          const activeIdx = Math.min(output.activeResponseIndex ?? 0, output.responses.length - 1);
          const resp = output.responses[Math.max(0, activeIdx)];
          if (!resp) return;

          const cleanText = stripThinkingTags(resp.content.join('\n'));
          const modelNodeId = `model_${bundle.modelMsg!.id}_${modelId}`;
          const toolSteps = (resp.agenticTrace?.steps || []).filter((s) => s.type === 'tool');
          const sources = resp.sources || [];
          const { insights, codeBlocks } = extractMarkdownInsights(cleanText);

          const metaBits: string[] = [];
          const lat = formatLatency(resp.metadata?.timeTakenMs);
          if (lat) metaBits.push(lat);
          if (insights.length > 0) metaBits.push(`${insights.length} key point${insights.length === 1 ? '' : 's'}`);
          if (toolSteps.length > 0) metaBits.push(`${toolSteps.length} tool${toolSteps.length === 1 ? '' : 's'}`);
          if (sources.length > 0) metaBits.push(`${sources.length} source${sources.length === 1 ? '' : 's'}`);

          nodes.push({
            id: modelNodeId,
            kind: 'model',
            title: formatModelDisplayName(modelId),
            subtitle: metaBits.join(' · ') || (resp.status === 'generating' ? 'Thinking…' : 'AI Synthesis'),
            badge: 'AI',
            preview: cleanText || (resp.status === 'generating' ? 'Generating response…' : 'No response text'),
            fullContent: cleanText || '(Empty response)',
            parentId: userNodeId,
            branchColorIdx: colorIdx,
            timestamp: bundle.modelMsg!.timestamp,
            latencyMs: resp.metadata?.timeTakenMs,
            wordCount: countWords(cleanText),
            turnNumber: bundle.turnNumber,
            versionBadge:
              output.responses.length > 1 ? `v${activeIdx + 1}/${output.responses.length}` : undefined,
            modelId,
          });
          edges.push({
            id: `${userNodeId}->${modelNodeId}`,
            from: userNodeId,
            to: modelNodeId,
            branchColorIdx: colorIdx,
          });

          // Extracted Key Concept / Insight leaf nodes
          insights.forEach((ins, idx) => {
            insightCount += 1;
            const insId = `insight_${modelNodeId}_${idx}`;
            nodes.push({
              id: insId,
              kind: 'insight',
              title: ins.title,
              subtitle: 'Key Concept',
              preview: ins.body.replace(/[*_`#]/g, ''),
              fullContent: `### ${ins.title}\n\n${ins.body}`,
              parentId: modelNodeId,
              branchColorIdx: colorIdx,
              turnNumber: bundle.turnNumber,
              wordCount: countWords(ins.body),
            });
            edges.push({
              id: `${modelNodeId}->${insId}`,
              from: modelNodeId,
              to: insId,
              branchColorIdx: colorIdx,
            });
          });

          // Extracted Code Artifact leaf nodes
          codeBlocks.forEach((blk, idx) => {
            const codeId = `code_${modelNodeId}_${idx}`;
            const firstCodeLine = blk.code.split('\n')[0] || 'Code snippet';
            nodes.push({
              id: codeId,
              kind: 'code',
              title: `${blk.language.toUpperCase()} Snippet`,
              subtitle: `${blk.code.split('\n').length} lines`,
              preview: firstCodeLine,
              fullContent: `\`\`\`${blk.language}\n${blk.code}\n\`\`\``,
              codeLanguage: blk.language,
              parentId: modelNodeId,
              branchColorIdx: colorIdx,
              turnNumber: bundle.turnNumber,
              isDashed: true,
            });
            edges.push({
              id: `${modelNodeId}->${codeId}`,
              from: modelNodeId,
              to: codeId,
              branchColorIdx: colorIdx,
              dashed: true,
            });
          });

          // MCP Tool Calls
          toolSteps.slice(0, 4).forEach((step, idx) => {
            toolCount += 1;
            const toolId = `tool_${modelNodeId}_${idx}`;
            const shortTool = step.toolName?.split('/').pop()?.trim() || step.toolName || 'MCP Tool';
            const matchingObs = (resp.agenticTrace?.steps || []).find(
              (obs) => obs.type === 'observation' && obs.toolName === step.toolName
            );
            nodes.push({
              id: toolId,
              kind: 'tool',
              title: shortTool,
              subtitle: 'MCP Tool Call',
              preview: matchingObs?.observation || step.thought || 'Executed tool call',
              fullContent: matchingObs?.observation || step.output || step.thought || '',
              toolInput: step.toolInput,
              parentId: modelNodeId,
              branchColorIdx: colorIdx,
              turnNumber: bundle.turnNumber,
              isDashed: true,
            });
            edges.push({
              id: `${modelNodeId}->${toolId}`,
              from: modelNodeId,
              to: toolId,
              branchColorIdx: colorIdx,
              dashed: true,
            });
          });

          // Web Sources / Citations
          sources.slice(0, 3).forEach((src, idx) => {
            sourceCount += 1;
            const sourceId = `source_${modelNodeId}_${idx}`;
            let host = src.url;
            try {
              host = new URL(src.url).hostname.replace(/^www\./, '');
            } catch {
              // keep raw
            }
            nodes.push({
              id: sourceId,
              kind: 'source',
              title: src.title || host,
              subtitle: host,
              preview: src.url,
              fullContent: `**Source**: [${src.title || host}](${src.url})\n\nURL: ${src.url}`,
              url: src.url,
              parentId: modelNodeId,
              branchColorIdx: colorIdx,
              turnNumber: bundle.turnNumber,
              isDashed: true,
            });
            edges.push({
              id: `${modelNodeId}->${sourceId}`,
              from: modelNodeId,
              to: sourceId,
              branchColorIdx: colorIdx,
              dashed: true,
            });
          });
        });
      }
    });
  }

  // Context & Superbrain Knowledge Clusters (Memories, Documents, Entities)
  let contextItems = 0;
  if (filter === 'all' || filter === 'context') {
    if (allMemories.length > 0) {
      const memColor = 3; // Amber
      const clusterId = `cluster_memories_${conversation.id}`;
      nodes.push({
        id: clusterId,
        kind: 'cluster',
        title: 'Long-Term Memory',
        subtitle: `${allMemories.length} stored fact${allMemories.length === 1 ? '' : 's'}`,
        badge: `${allMemories.length}`,
        preview: allMemories[0]?.content || 'Conversation memories',
        fullContent: allMemories.map((m) => `- ${m.content}`).join('\n'),
        parentId: rootId,
        branchColorIdx: memColor,
        isDashed: true,
      });
      edges.push({ id: `${rootId}->${clusterId}`, from: rootId, to: clusterId, branchColorIdx: memColor, dashed: true });

      allMemories.slice(0, 6).forEach((mem) => {
        contextItems += 1;
        const mId = `memory_${mem.id}`;
        nodes.push({
          id: mId,
          kind: 'memory',
          title: mem.type === 'pinned' ? 'Pinned Memory' : 'Workspace Memory',
          subtitle: mem.type === 'pinned' ? 'Always Active' : 'Auto-captured',
          preview: mem.content,
          fullContent: mem.content,
          parentId: clusterId,
          branchColorIdx: memColor,
          isDashed: true,
        });
        edges.push({ id: `${clusterId}->${mId}`, from: clusterId, to: mId, branchColorIdx: memColor, dashed: true });
      });
    }

    if (readyDocs.length > 0) {
      const docColor = 5; // Teal
      const clusterId = `cluster_docs_${conversation.id}`;
      nodes.push({
        id: clusterId,
        kind: 'cluster',
        title: 'Knowledge Docs',
        subtitle: `${readyDocs.length} indexed file${readyDocs.length === 1 ? '' : 's'}`,
        badge: `${readyDocs.length}`,
        preview: readyDocs.map((d) => d.name).join(', '),
        fullContent: readyDocs
          .map((d) => `- **${d.name}** (${Math.max(1, Math.round(d.size / 1024))} KB)`)
          .join('\n'),
        parentId: rootId,
        branchColorIdx: docColor,
        isDashed: true,
      });
      edges.push({ id: `${rootId}->${clusterId}`, from: rootId, to: clusterId, branchColorIdx: docColor, dashed: true });

      readyDocs.slice(0, 6).forEach((doc) => {
        contextItems += 1;
        const dId = `doc_${doc.id}`;
        const kb = Math.max(1, Math.round(doc.size / 1024));
        const snippet = doc.content ? doc.content.trim().slice(0, 140) : 'Indexed RAG knowledge source';
        nodes.push({
          id: dId,
          kind: 'document',
          title: doc.name,
          subtitle: `${kb} KB · ${doc.type || 'Document'}`,
          preview: snippet,
          fullContent: doc.content
            ? doc.content.slice(0, 2400)
            : `Indexed document: **${doc.name}** (${kb} KB).`,
          parentId: clusterId,
          branchColorIdx: docColor,
          wordCount: doc.content ? countWords(doc.content) : undefined,
          isDashed: true,
        });
        edges.push({ id: `${clusterId}->${dId}`, from: clusterId, to: dId, branchColorIdx: docColor, dashed: true });
      });
    }

    if (entities.length > 0) {
      const entColor = 1; // Violet
      const clusterId = `cluster_entities_${conversation.id}`;
      nodes.push({
        id: clusterId,
        kind: 'cluster',
        title: 'Key Entities',
        subtitle: `${entities.length} concept${entities.length === 1 ? '' : 's'} tracked`,
        badge: `${entities.length}`,
        preview: entities.slice(0, 5).join(' · '),
        fullContent: entities.map((e) => `- ${e}`).join('\n'),
        parentId: rootId,
        branchColorIdx: entColor,
        isDashed: true,
      });
      edges.push({ id: `${rootId}->${clusterId}`, from: rootId, to: clusterId, branchColorIdx: entColor, dashed: true });

      entities.slice(0, 8).forEach((ent, idx) => {
        contextItems += 1;
        const eId = `entity_${idx}_${ent}`;
        nodes.push({
          id: eId,
          kind: 'entity',
          title: ent,
          subtitle: 'Tracked Concept',
          preview: `Referenced across conversation`,
          fullContent: `**${ent}** is a tracked concept in this conversation's Superbrain memory.`,
          parentId: clusterId,
          branchColorIdx: entColor,
          isDashed: true,
        });
        edges.push({ id: `${clusterId}->${eId}`, from: clusterId, to: eId, branchColorIdx: entColor, dashed: true });
      });
    }
  }

  // Build Root Superbrain Hub Node (prepended at index 0)
  const summaryMetrics = [
    `${turns} turn${turns === 1 ? '' : 's'}`,
    insightCount > 0 ? `${insightCount} concept${insightCount === 1 ? '' : 's'}` : null,
    toolCount > 0 ? `${toolCount} tool${toolCount === 1 ? '' : 's'}` : null,
    sourceCount > 0 ? `${sourceCount} source${sourceCount === 1 ? '' : 's'}` : null,
    contextItems > 0 ? `${contextItems} context` : null,
  ].filter(Boolean);

  const rootSummaryMd = [
    conversation.longTermSummary || `Interactive Superbrain map of **${conversation.title || 'this conversation'}**.`,
    '',
    '### Intelligence Snapshot',
    `- **Turns**: ${turns}`,
    `- **Extracted Concepts**: ${insightCount}`,
    `- **Word Volume**: ~${totalWords.toLocaleString()} words`,
    modelsUsed.size > 0 ? `- **Models**: ${Array.from(modelsUsed).join(', ')}` : null,
    toolCount > 0 ? `- **MCP Tools Invoked**: ${toolCount}` : null,
    sourceCount > 0 ? `- **Web Citations**: ${sourceCount}` : null,
  ]
    .filter((line) => line !== null)
    .join('\n');

  const rootNode: MindNode = {
    id: rootId,
    kind: 'brain',
    title: conversation.title || 'Conversation Superbrain',
    subtitle: 'SUPERBRAIN CORE',
    badge: `${nodes.length} nodes`,
    preview: summaryMetrics.join(' · ') || 'Active Knowledge Map',
    fullContent: rootSummaryMd,
    parentId: null,
    branchColorIdx: 0,
    timestamp: conversation.lastActivity,
    wordCount: totalWords,
  };

  return {
    nodes: [rootNode, ...nodes],
    edges,
    stats: {
      turns,
      insights: insightCount,
      tools: toolCount,
      sources: sourceCount,
      contextItems,
      totalWords,
      models: Array.from(modelsUsed),
    },
  };
}

/**
 * Computes clean non-overlapping coordinates for either:
 * - 'mindmap': Balanced Bilateral Radial Mind Map (Central Superbrain Hub with Left + Right wings)
 * - 'tree': Clean Left-to-Right Chronological Flow Tree
 */
function computeMindMapLayout(
  rawNodes: MindNode[],
  rawEdges: MindEdge[],
  collapsedIds: Set<string>,
  mode: LayoutMode
): {
  nodes: PositionedMindNode[];
  edges: MindEdge[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
} {
  if (rawNodes.length === 0) {
    return { nodes: [], edges: [], bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 } };
  }

  const allById = new Map<string, MindNode>();
  const allChildrenMap = new Map<string, string[]>();
  rawNodes.forEach((n) => {
    allById.set(n.id, n);
    allChildrenMap.set(n.id, []);
  });
  rawEdges.forEach((e) => {
    const list = allChildrenMap.get(e.from);
    if (list) list.push(e.to);
  });

  // Count total descendants (including collapsed) for badge counts
  const descCount = new Map<string, number>();
  const countDesc = (id: string): number => {
    const kids = allChildrenMap.get(id) || [];
    let total = kids.length;
    for (const k of kids) total += countDesc(k);
    descCount.set(id, total);
    return total;
  };
  const root = rawNodes[0];
  countDesc(root.id);

  // Visible children map respecting collapsedIds
  const visibleChildren = (id: string): string[] => {
    if (collapsedIds.has(id)) return [];
    return allChildrenMap.get(id) || [];
  };

  const H_GAP = 86;
  const V_GAP = 22;

  // Compute vertical span required by each visible subtree
  const subtreeHeight = new Map<string, number>();
  const measureHeight = (id: string): number => {
    const node = allById.get(id);
    if (!node) return 0;
    const { height } = getNodeDimensions(node.kind);
    const kids = visibleChildren(id);
    if (kids.length === 0) {
      subtreeHeight.set(id, height);
      return height;
    }
    const kidsTotal =
      kids.reduce((sum, kid) => sum + measureHeight(kid), 0) + V_GAP * (kids.length - 1);
    const total = Math.max(height, kidsTotal);
    subtreeHeight.set(id, total);
    return total;
  };
  measureHeight(root.id);

  const positioned = new Map<string, PositionedMindNode>();
  const visibleEdges: MindEdge[] = [];

  const placeSubtree = (
    id: string,
    centerX: number,
    centerY: number,
    side: WingSide,
    depth: number
  ) => {
    const node = allById.get(id);
    if (!node) return;
    const { width, height } = getNodeDimensions(node.kind);
    const allKids = allChildrenMap.get(id) || [];
    const visKids = visibleChildren(id);

    positioned.set(id, {
      ...node,
      x: centerX - width / 2,
      y: centerY - height / 2,
      width,
      height,
      side,
      depth,
      childrenIds: allKids,
      totalDescendants: descCount.get(id) || 0,
    });

    if (visKids.length === 0) return;

    const totalKidsH =
      visKids.reduce((sum, kid) => sum + (subtreeHeight.get(kid) || LEAF_H), 0) +
      V_GAP * (visKids.length - 1);

    let cursorY = centerY - totalKidsH / 2;

    visKids.forEach((kidId) => {
      const kidNode = allById.get(kidId);
      if (!kidNode) return;
      const kidDims = getNodeDimensions(kidNode.kind);
      const kidSpan = subtreeHeight.get(kidId) || kidDims.height;
      const kidCenterY = cursorY + kidSpan / 2;
      const dir = side === 'left' ? -1 : 1;
      const kidCenterX = centerX + dir * (width / 2 + H_GAP + kidDims.width / 2);

      const matchingEdge = rawEdges.find((e) => e.from === id && e.to === kidId);
      if (matchingEdge) visibleEdges.push(matchingEdge);

      placeSubtree(kidId, kidCenterX, kidCenterY, side, depth + 1);
      cursorY += kidSpan + V_GAP;
    });
  };

  // Place Root at (0, 0)
  const rootDims = getNodeDimensions(root.kind);
  const rootAllKids = allChildrenMap.get(root.id) || [];
  const rootVisKids = visibleChildren(root.id);

  positioned.set(root.id, {
    ...root,
    x: -rootDims.width / 2,
    y: -rootDims.height / 2,
    width: rootDims.width,
    height: rootDims.height,
    side: 'center',
    depth: 0,
    childrenIds: rootAllKids,
    totalDescendants: descCount.get(root.id) || 0,
  });

  if (mode === 'mindmap' && rootVisKids.length > 1) {
    // Balance branches across Right and Left wings by subtree height (context clusters gently prefer left wing)
    const rightKids: string[] = [];
    const leftKids: string[] = [];
    let rightH = 0;
    let leftH = 0;

    rootVisKids.forEach((kidId, idx) => {
      const kid = allById.get(kidId);
      const h = subtreeHeight.get(kidId) || PRIMARY_H;
      if (kid?.kind === 'cluster') {
        leftKids.push(kidId);
        leftH += h + V_GAP;
      } else if (idx === 0 || rightH <= leftH) {
        rightKids.push(kidId);
        rightH += h + V_GAP;
      } else {
        leftKids.push(kidId);
        leftH += h + V_GAP;
      }
    });

    const placeWing = (wingKids: string[], side: 'left' | 'right') => {
      if (wingKids.length === 0) return;
      const WING_GAP = 32;
      const totalH =
        wingKids.reduce((sum, kid) => sum + (subtreeHeight.get(kid) || PRIMARY_H), 0) +
        WING_GAP * (wingKids.length - 1);
      let cursorY = -totalH / 2;
      const dir = side === 'left' ? -1 : 1;

      wingKids.forEach((kidId) => {
        const kidNode = allById.get(kidId);
        if (!kidNode) return;
        const kidDims = getNodeDimensions(kidNode.kind);
        const span = subtreeHeight.get(kidId) || kidDims.height;
        const cy = cursorY + span / 2;
        const cx = dir * (rootDims.width / 2 + H_GAP + 22 + kidDims.width / 2);

        const edge = rawEdges.find((e) => e.from === root.id && e.to === kidId);
        if (edge) visibleEdges.push(edge);

        placeSubtree(kidId, cx, cy, side, 1);
        cursorY += span + WING_GAP;
      });
    };

    placeWing(rightKids, 'right');
    placeWing(leftKids, 'left');
  } else {
    // Chronological Flow Tree (all branches expand rightwards)
    if (rootVisKids.length > 0) {
      const WING_GAP = 28;
      const totalH =
        rootVisKids.reduce((sum, kid) => sum + (subtreeHeight.get(kid) || PRIMARY_H), 0) +
        WING_GAP * (rootVisKids.length - 1);
      let cursorY = -totalH / 2;

      rootVisKids.forEach((kidId) => {
        const kidNode = allById.get(kidId);
        if (!kidNode) return;
        const kidDims = getNodeDimensions(kidNode.kind);
        const span = subtreeHeight.get(kidId) || kidDims.height;
        const cy = cursorY + span / 2;
        const cx = rootDims.width / 2 + H_GAP + 14 + kidDims.width / 2;

        const edge = rawEdges.find((e) => e.from === root.id && e.to === kidId);
        if (edge) visibleEdges.push(edge);

        placeSubtree(kidId, cx, cy, 'right', 1);
        cursorY += span + WING_GAP;
      });
    }
  }

  const placedList = Array.from(positioned.values());
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  placedList.forEach((n) => {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  });

  if (!Number.isFinite(minX)) {
    minX = -200;
    minY = -200;
    maxX = 200;
    maxY = 200;
  }

  return {
    nodes: placedList,
    edges: visibleEdges,
    bounds: { minX, minY, maxX, maxY },
  };
}

function getKindMeta(kind: MindNodeKind): {
  label: string;
  icon: React.ReactNode;
} {
  switch (kind) {
    case 'brain':
      return { label: 'Superbrain Core', icon: <BrainCircuit className="w-4 h-4" /> };
    case 'cluster':
      return { label: 'Knowledge Cluster', icon: <Layers className="w-3.5 h-3.5" /> };
    case 'user':
      return { label: 'Prompt Branch', icon: <User className="w-3.5 h-3.5" /> };
    case 'model':
      return { label: 'AI Synthesis', icon: <Bot className="w-3.5 h-3.5" /> };
    case 'insight':
      return { label: 'Key Concept', icon: <Lightbulb className="w-3.5 h-3.5" /> };
    case 'code':
      return { label: 'Code Artifact', icon: <Code2 className="w-3.5 h-3.5" /> };
    case 'tool':
      return { label: 'MCP Tool', icon: <Wrench className="w-3.5 h-3.5" /> };
    case 'source':
      return { label: 'Web Source', icon: <Link2 className="w-3.5 h-3.5" /> };
    case 'document':
      return { label: 'Document', icon: <FileText className="w-3.5 h-3.5" /> };
    case 'memory':
      return { label: 'Memory', icon: <Pin className="w-3.5 h-3.5" /> };
    case 'entity':
      return { label: 'Concept Entity', icon: <Sparkles className="w-3.5 h-3.5" /> };
  }
}

interface NodeInspectorProps {
  node: PositionedMindNode;
  nodesById: Map<string, PositionedMindNode>;
  conversation: Conversation;
  isCollapsed: boolean;
  onToggleCollapse: (id: string) => void;
  onSelectNode: (id: string) => void;
  onCenterNode: (node: PositionedMindNode) => void;
  onAskFollowUp?: (prompt: string) => void;
  onClose: () => void;
}

const NodeInspector: React.FC<NodeInspectorProps> = ({
  node,
  nodesById,
  conversation,
  isCollapsed,
  onToggleCollapse,
  onSelectNode,
  onCenterNode,
  onAskFollowUp,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const meta = getKindMeta(node.kind);
  const branchColor = BRANCH_PALETTE[node.branchColorIdx % BRANCH_PALETTE.length];
  const parentNode = node.parentId ? nodesById.get(node.parentId) || null : null;
  const visibleChildNodes = node.childrenIds
    .map((id) => nodesById.get(id))
    .filter((n): n is PositionedMindNode => Boolean(n));

  const relatedMessages = useMemo(() => {
    if (node.kind !== 'entity' && node.kind !== 'insight') return [];
    const term = node.title.toLowerCase();
    if (term.length < 3) return [];
    return conversation.messages
      .filter((m) => getMessageText(m).toLowerCase().includes(term))
      .slice(0, 4);
  }, [node, conversation.messages]);

  const handleCopy = () => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(node.fullContent || node.preview);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDeepDive = () => {
    if (!onAskFollowUp) return;
    const prompt =
      node.kind === 'brain'
        ? `Synthesize the key insights, open questions, and next steps from our conversation "${node.title}".`
        : `Let's deep-dive into "${node.title}" from our conversation. Expand on the key takeaways, trade-offs, and actionable next steps.`;
    onAskFollowUp(prompt);
  };

  return (
    <div className="h-full flex flex-col bg-background min-h-0">
      <header className="px-4 py-3 border-b border-border flex items-center justify-between gap-3 shrink-0 bg-muted/25">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
            style={{
              backgroundColor: `hsl(${branchColor.hsl} / 0.14)`,
              borderColor: `hsl(${branchColor.hsl} / 0.35)`,
              color: `hsl(${branchColor.hsl})`,
            }}
          >
            {meta.icon}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className="text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: `hsl(${branchColor.hsl})` }}
              >
                {meta.label}
              </span>
              {node.versionBadge && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                  {node.versionBadge}
                </span>
              )}
            </div>
            <h3 className="text-sm font-semibold text-foreground truncate">{node.title}</h3>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </header>

      {/* Quick Action Bar */}
      <div className="px-4 py-2.5 border-b border-border/70 flex flex-wrap items-center gap-1.5 shrink-0 bg-background">
        <button
          type="button"
          onClick={() => onCenterNode(node)}
          className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-border bg-muted/40 hover:bg-muted text-xs font-medium text-foreground inline-flex items-center gap-1.5 transition-colors"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          Center
        </button>
        {node.childrenIds.length > 0 && (
          <button
            type="button"
            onClick={() => onToggleCollapse(node.id)}
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-border bg-muted/40 hover:bg-muted text-xs font-medium text-foreground inline-flex items-center gap-1.5 transition-colors"
          >
            {isCollapsed ? <Plus className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
            {isCollapsed ? `Expand (${node.totalDescendants})` : 'Collapse'}
          </button>
        )}
        <button
          type="button"
          onClick={handleCopy}
          className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-border bg-muted/40 hover:bg-muted text-xs font-medium text-foreground inline-flex items-center gap-1.5 transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
        {onAskFollowUp && (
          <button
            type="button"
            onClick={handleDeepDive}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-medium inline-flex items-center gap-1.5 transition-colors ml-auto"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Deep-dive
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto scroll-pane overscroll-contain p-4 space-y-4 pb-safe">
        {/* Metadata Strip */}
        {(node.timestamp || node.latencyMs || node.wordCount || node.subtitle) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground font-mono tabular-nums pb-3 border-b border-border/70">
            {node.timestamp ? (
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {new Date(node.timestamp).toLocaleTimeString()}
              </span>
            ) : null}
            {node.latencyMs ? <span>Latency: {formatLatency(node.latencyMs)}</span> : null}
            {node.wordCount ? <span>~{node.wordCount} words</span> : null}
            {node.turnNumber ? <span>Turn #{node.turnNumber}</span> : null}
          </div>
        )}

        {/* Branch Hierarchy Navigation */}
        {(parentNode || visibleChildNodes.length > 0) && (
          <div className="space-y-2.5 pb-3 border-b border-border/70">
            {parentNode && (
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Parent Branch
                </div>
                <button
                  type="button"
                  onClick={() => onSelectNode(parentNode.id)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] text-xs px-2.5 py-1.5 rounded-lg border border-border bg-muted/40 hover:bg-muted text-foreground transition-colors max-w-full"
                >
                  <span className="truncate">{parentNode.title}</span>
                </button>
              </div>
            )}
            {visibleChildNodes.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Sub-branches ({visibleChildNodes.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {visibleChildNodes.map((child) => (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => onSelectNode(child.id)}
                      className="inline-flex items-center gap-1 min-h-[34px] text-xs px-2.5 py-1 rounded-lg border border-border bg-muted/40 hover:bg-muted text-foreground transition-colors max-w-[210px]"
                    >
                      <span className="truncate">{child.title}</span>
                      <ChevronRight className="w-3 h-3 shrink-0 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MCP Tool Input */}
        {node.toolInput && (
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              Tool Arguments
            </div>
            <pre className="text-xs font-mono bg-muted/50 border border-border rounded-xl p-3 overflow-x-auto whitespace-pre-wrap break-words text-foreground">
              {node.toolInput}
            </pre>
          </div>
        )}

        {/* External Source Link */}
        {node.url && (
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              Reference Link
            </div>
            <a
              href={node.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-xs text-primary hover:underline break-all bg-primary/5 border border-primary/20 rounded-xl px-3 py-2.5 w-full"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate flex-1">{node.url}</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </a>
          </div>
        )}

        {/* Main Content */}
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
            {node.kind === 'tool' ? 'Tool Output' : node.kind === 'brain' ? 'Superbrain Overview' : 'Content'}
          </div>
          <div className="prose-custom text-sm text-foreground bg-muted/25 border border-border/70 rounded-xl p-3.5 overflow-x-auto">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{node.fullContent}</ReactMarkdown>
          </div>
        </div>

        {/* Cross-Referenced Mentions */}
        {relatedMessages.length > 0 && (
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              Mentioned Across Conversation ({relatedMessages.length})
            </div>
            <div className="space-y-2">
              {relatedMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="p-2.5 rounded-xl border border-border/70 bg-muted/25 text-xs text-muted-foreground"
                >
                  <div className="font-semibold text-foreground mb-0.5 capitalize">{msg.role}</div>
                  <p className="line-clamp-3">{getMessageText(msg)}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const GraphView: React.FC<GraphViewProps> = ({
  conversation,
  onBackToChat,
  onAskFollowUp,
}) => {
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('mindmap');
  const [filter, setFilter] = useState<MapFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, scale: 0.9 });
  const [isDragging, setIsDragging] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ x: number; y: number; viewX: number; viewY: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const didPanRef = useRef(false);

  // Build Superbrain Mind Map dataset
  const { nodes: rawNodes, edges: rawEdges, stats } = useMemo(
    () => buildSuperbrainMindMap(conversation, filter),
    [conversation, filter]
  );

  // Compute balanced Mind Map or Flow Tree coordinates
  const { nodes, edges, bounds } = useMemo(
    () => computeMindMapLayout(rawNodes, rawEdges, collapsedIds, layoutMode),
    [rawNodes, rawEdges, collapsedIds, layoutMode]
  );

  const nodesById = useMemo(() => {
    const map = new Map<string, PositionedMindNode>();
    nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [nodes]);

  // Search matching nodes
  const matchingNodeIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return new Set<string>();
    const matches = new Set<string>();
    nodes.forEach((n) => {
      if (
        n.title.toLowerCase().includes(q) ||
        n.preview.toLowerCase().includes(q) ||
        (n.subtitle && n.subtitle.toLowerCase().includes(q))
      ) {
        matches.add(n.id);
      }
    });
    return matches;
  }, [nodes, searchQuery]);

  // Fit entire Superbrain cleanly inside viewport
  const fitToView = useCallback(() => {
    const el = canvasRef.current;
    if (!el || nodes.length === 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const padding = rect.width < 640 ? 40 : 72;
    const graphW = Math.max(300, bounds.maxX - bounds.minX);
    const graphH = Math.max(220, bounds.maxY - bounds.minY);
    const scaleX = (rect.width - padding * 2) / graphW;
    const scaleY = (rect.height - padding * 2) / graphH;
    const scale = Math.max(0.32, Math.min(1.05, Math.min(scaleX, scaleY)));

    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;

    setView({
      x: rect.width / 2 - centerX * scale,
      y: rect.height / 2 - centerY * scale,
      scale,
    });
  }, [bounds, nodes.length]);

  const centerOnNode = useCallback((target: PositionedMindNode) => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const targetScale = Math.max(0.85, Math.min(1.1, view.scale));
    const cx = target.x + target.width / 2;
    const cy = target.y + target.height / 2;
    setView({
      x: rect.width / 2 - cx * targetScale,
      y: rect.height / 2 - cy * targetScale,
      scale: targetScale,
    });
  }, [view.scale]);

  // Fit on initial load, conversation change, or layout switch
  useEffect(() => {
    const raf = requestAnimationFrame(() => fitToView());
    return () => cancelAnimationFrame(raf);
  }, [conversation.id, layoutMode, filter, fitToView]);

  // Reset collapsed state when switching conversations
  useEffect(() => {
    setCollapsedIds(new Set());
    setSelectedNodeId(null);
    setSearchQuery('');
  }, [conversation.id]);

  // Mouse wheel zoom toward cursor
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const zoomFactor = e.deltaY < 0 ? 1.12 : 0.89;
      setView((prev) => {
        const nextScale = Math.max(0.25, Math.min(2.0, prev.scale * zoomFactor));
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: cursorX - (cursorX - prev.x) * ratio,
          y: cursorY - (cursorY - prev.y) * ratio,
        };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Mouse pan handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button[data-mind-node], button[data-node-toggle]')) return;
    setIsDragging(true);
    didPanRef.current = false;
    dragStartRef.current = { x: e.clientX, y: e.clientY, viewX: view.x, viewY: view.y };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!isDragging || !start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) didPanRef.current = true;
    const nextX = start.viewX + dx;
    const nextY = start.viewY + dy;
    setView((prev) => ({
      ...prev,
      x: nextX,
      y: nextY,
    }));
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  // Touch pan & two-finger pinch-to-zoom for mobile
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 1) {
      if ((e.target as HTMLElement).closest('button[data-mind-node], button[data-node-toggle]')) return;
      const t = e.touches[0];
      didPanRef.current = false;
      dragStartRef.current = { x: t.clientX, y: t.clientY, viewX: view.x, viewY: view.y };
      pinchStartRef.current = null;
    } else if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = { dist: Math.hypot(dx, dy), scale: view.scale };
      dragStartRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 1) {
      const start = dragStartRef.current;
      if (!start) return;
      const t = e.touches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) didPanRef.current = true;
      const nextX = start.viewX + dx;
      const nextY = start.viewY + dy;
      setView((prev) => ({
        ...prev,
        x: nextX,
        y: nextY,
      }));
    } else if (e.touches.length === 2) {
      const pinch = pinchStartRef.current;
      if (!pinch || pinch.dist <= 10) return;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const nextScale = Math.max(0.25, Math.min(2.0, pinch.scale * (dist / pinch.dist)));
      setView((prev) => ({ ...prev, scale: nextScale }));
    }
  };

  const handleTouchEnd = () => {
    dragStartRef.current = null;
    pinchStartRef.current = null;
  };

  const handleZoomBy = (factor: number) => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    setView((prev) => {
      const nextScale = Math.max(0.25, Math.min(2.0, prev.scale * factor));
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  };

  const toggleCollapseNode = useCallback((id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleToggleAllBranches = () => {
    if (collapsedIds.size > 0) {
      setCollapsedIds(new Set());
    } else {
      // Collapse all depth-1 turn/cluster branches for an instant high-level executive mind map view
      const toCollapse = new Set<string>();
      nodes.forEach((n) => {
        if (n.depth === 1 && n.childrenIds.length > 0) {
          toCollapse.add(n.id);
        }
      });
      setCollapsedIds(toCollapse);
    }
  };

  // Neural path highlighting (from Central Brain -> focused node -> its visible children)
  const focusId = hoveredNodeId || selectedNodeId;
  const { highlightedNodes, highlightedEdges } = useMemo(() => {
    if (!focusId) {
      return { highlightedNodes: null as Set<string> | null, highlightedEdges: null as Set<string> | null };
    }
    const hNodes = new Set<string>([focusId]);
    const hEdges = new Set<string>();

    let curr = nodesById.get(focusId);
    while (curr && curr.parentId) {
      hNodes.add(curr.parentId);
      hEdges.add(`${curr.parentId}->${curr.id}`);
      curr = nodesById.get(curr.parentId);
    }

    const focused = nodesById.get(focusId);
    focused?.childrenIds.forEach((cid) => {
      if (nodesById.has(cid)) {
        hNodes.add(cid);
        hEdges.add(`${focusId}->${cid}`);
      }
    });

    return { highlightedNodes: hNodes, highlightedEdges: hEdges };
  }, [focusId, nodesById]);

  const selectedNode = selectedNodeId ? nodesById.get(selectedNodeId) || null : null;

  const handleJumpToSearchMatch = () => {
    if (matchingNodeIds.size === 0) return;
    const firstId = Array.from(matchingNodeIds)[0];
    const target = nodesById.get(firstId);
    if (target) {
      setSelectedNodeId(target.id);
      centerOnNode(target);
    }
  };

  // Empty state
  if (
    conversation.messages.length === 0 &&
    (conversation.ragDocuments?.length || 0) === 0 &&
    (conversation.memories?.length || 0) === 0
  ) {
    return (
      <div className="flex-1 min-h-0 h-full w-full flex flex-col items-center justify-center p-6 text-center bg-background">
        <div className="w-16 h-16 rounded-2xl border border-border bg-muted/40 flex items-center justify-center mb-4">
          <BrainCircuit className="w-8 h-8 text-primary" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">Superbrain Mind Map Ready</h2>
        <p className="mt-1.5 text-sm text-muted-foreground max-w-md">
          Start chatting to grow a living mind map of your prompts, extracted concepts, code snippets, MCP tool traces, web citations, and memories.
        </p>
        {onBackToChat && (
          <button
            type="button"
            onClick={onBackToChat}
            className="mt-5 min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            <MessageSquare className="w-4 h-4" />
            Start Conversation
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 h-full w-full flex flex-col bg-background overflow-hidden">
      {/* Top Superbrain Toolbar */}
      <div className="px-3 sm:px-5 py-2 border-b border-border bg-background flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <BrainCircuit className="w-4 h-4 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground truncate max-w-[160px] sm:max-w-[260px]">
                {conversation.title || 'Superbrain Map'}
              </h2>
              <span className="hidden md:inline text-[11px] font-mono tabular-nums text-muted-foreground">
                · {nodes.length} nodes · {stats.insights} concepts
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Instant Node Search */}
          <div className="relative hidden sm:block">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleJumpToSearchMatch();
              }}
              placeholder="Search mind map…"
              aria-label="Search mind map nodes"
              className="h-9 w-40 lg:w-48 pl-8 pr-7 rounded-lg border border-border bg-muted/40 focus:bg-background focus:border-primary focus:outline-none text-xs text-foreground placeholder:text-muted-foreground transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear mind map search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Control */}
          <div
            role="group"
            aria-label="Filter mind map branches"
            className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'insights', label: 'Topics' },
                { id: 'context', label: 'Context' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`min-h-[34px] sm:min-h-[30px] px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  filter === opt.id
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Layout Mode Toggle: Superbrain Mind Map vs Chronological Flow */}
          <div
            role="group"
            aria-label="Mind map layout mode"
            className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5"
          >
            <button
              type="button"
              onClick={() => setLayoutMode('mindmap')}
              title="Superbrain Radial Mind Map"
              className={`min-h-[34px] sm:min-h-[30px] px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                layoutMode === 'mindmap'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Mind Map</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('tree')}
              title="Chronological Flow Tree"
              className={`min-h-[34px] sm:min-h-[30px] px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                layoutMode === 'tree'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <GitFork className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Flow</span>
            </button>
          </div>

          {/* Collapse / Expand All */}
          <button
            type="button"
            onClick={handleToggleAllBranches}
            title={collapsedIds.size > 0 ? 'Expand all branches' : 'Focus high-level branches'}
            className="min-h-[36px] sm:min-h-[32px] px-2.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium text-foreground inline-flex items-center gap-1.5 transition-colors"
          >
            {collapsedIds.size > 0 ? <Plus className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
            <span className="hidden lg:inline">{collapsedIds.size > 0 ? 'Expand All' : 'Overview'}</span>
          </button>

          {onBackToChat && (
            <button
              type="button"
              onClick={onBackToChat}
              className="min-h-[36px] sm:min-h-[32px] px-3 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Chat</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Interactive Mind Map Canvas + Inspector */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <div
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          onClick={() => {
            if (!didPanRef.current) setSelectedNodeId(null);
          }}
          className={`flex-1 min-h-0 relative overflow-hidden select-none touch-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          style={{
            backgroundImage:
              'radial-gradient(circle, hsl(var(--border) / 0.85) 1px, transparent 1px)',
            backgroundSize: `${Math.max(16, 24 * view.scale)}px ${Math.max(16, 24 * view.scale)}px`,
            backgroundPosition: `${view.x}px ${view.y}px`,
          }}
        >
          {/* Transformed Mind Map World */}
          <div
            className="absolute inset-0 origin-top-left will-change-transform"
            style={{
              transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
            }}
          >
            {/* Organic Curved Bézier Branch Connectors */}
            <svg
              className="overflow-visible pointer-events-none absolute top-0 left-0"
              width="1"
              height="1"
            >
              {edges.map((edge) => {
                const from = nodesById.get(edge.from);
                const to = nodesById.get(edge.to);
                if (!from || !to) return null;

                const isLeft = to.side === 'left';
                const startX =
                  from.kind === 'brain'
                    ? isLeft
                      ? from.x
                      : from.x + from.width
                    : isLeft
                      ? from.x
                      : from.x + from.width;
                const startY = from.y + from.height / 2;
                const endX = isLeft ? to.x + to.width : to.x;
                const endY = to.y + to.height / 2;

                const deltaX = Math.abs(endX - startX);
                const curveOffset = Math.max(42, deltaX * 0.52);
                const c1x = isLeft ? startX - curveOffset : startX + curveOffset;
                const c2x = isLeft ? endX + curveOffset : endX - curveOffset;
                const d = `M ${startX} ${startY} C ${c1x} ${startY}, ${c2x} ${endY}, ${endX} ${endY}`;

                const palette = BRANCH_PALETTE[edge.branchColorIdx % BRANCH_PALETTE.length];
                const isPathHighlighted = !highlightedEdges || highlightedEdges.has(edge.id);
                const strokeWidth =
                  from.kind === 'brain'
                    ? isPathHighlighted
                      ? 3
                      : 2.2
                    : isPathHighlighted
                      ? 2.2
                      : 1.6;

                return (
                  <g key={edge.id}>
                    <path
                      d={d}
                      fill="none"
                      stroke={`hsl(${palette.hsl})`}
                      strokeWidth={strokeWidth}
                      strokeOpacity={isPathHighlighted ? 0.85 : 0.16}
                      strokeDasharray={edge.dashed ? '5 4' : undefined}
                      strokeLinecap="round"
                      className="transition-opacity duration-150"
                    />
                    {/* Crisp terminal anchor dot */}
                    <circle
                      cx={endX}
                      cy={endY}
                      r={isPathHighlighted ? 3.5 : 2.5}
                      fill={`hsl(${palette.hsl})`}
                      fillOpacity={isPathHighlighted ? 0.95 : 0.22}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Interactive Superbrain Nodes */}
            {nodes.map((node) => {
              const meta = getKindMeta(node.kind);
              const palette = BRANCH_PALETTE[node.branchColorIdx % BRANCH_PALETTE.length];
              const isSelected = selectedNodeId === node.id;
              const isSearchMatch = matchingNodeIds.has(node.id);
              const isDimmed =
                (highlightedNodes && !highlightedNodes.has(node.id)) ||
                (searchQuery.trim().length > 0 && !isSearchMatch && !isSelected);
              const isCollapsed = collapsedIds.has(node.id);
              const hasChildren = node.childrenIds.length > 0;
              const isBrain = node.kind === 'brain';
              const isCluster = node.kind === 'cluster';

              return (
                <div
                  key={node.id}
                  style={{
                    left: `${node.x}px`,
                    top: `${node.y}px`,
                    width: `${node.width}px`,
                    height: `${node.height}px`,
                  }}
                  className={`absolute transition-opacity duration-150 ${
                    isDimmed ? 'opacity-25' : 'opacity-100'
                  }`}
                >
                  <button
                    type="button"
                    data-mind-node="true"
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId((prev) => (prev === node.id ? null : prev))}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedNodeId(node.id);
                    }}
                    className={`w-full h-full text-left rounded-2xl border transition-all duration-150 flex flex-col justify-between overflow-hidden focus-visible:outline-none ${
                      isBrain
                        ? 'p-3.5 bg-card shadow-lg'
                        : isCluster
                          ? 'px-3.5 py-2.5 bg-card/95 shadow-sm'
                          : 'p-3 bg-card/95 shadow-sm hover:shadow-md'
                    }`}
                    style={{
                      borderColor: isSelected || isSearchMatch
                        ? `hsl(${palette.hsl})`
                        : isBrain
                          ? `hsl(${palette.hsl} / 0.55)`
                          : `hsl(${palette.hsl} / 0.30)`,
                      boxShadow: isSelected
                        ? `0 0 0 3px hsl(${palette.hsl} / 0.24), 0 10px 24px -8px hsl(${palette.hsl} / 0.25)`
                        : isSearchMatch
                          ? `0 0 0 3px hsl(35 92% 52% / 0.35)`
                          : isBrain
                            ? `0 0 0 4px hsl(${palette.hsl} / 0.08), 0 12px 28px -10px rgba(0,0,0,0.22)`
                            : undefined,
                    }}
                  >
                    {/* Subtle Branch Accent Strip on side facing the Brain */}
                    {!isBrain && (
                      <span
                        aria-hidden="true"
                        className={`absolute top-2.5 bottom-2.5 w-[3px] rounded-full ${
                          node.side === 'left' ? 'right-1.5' : 'left-1.5'
                        }`}
                        style={{ backgroundColor: `hsl(${palette.hsl})` }}
                      />
                    )}

                    <div className={`flex items-center gap-2 min-w-0 ${!isBrain ? (node.side === 'left' ? 'pr-2' : 'pl-2') : ''}`}>
                      <div
                        className={`${
                          isBrain ? 'w-8 h-8 rounded-xl' : 'w-6 h-6 rounded-lg'
                        } flex items-center justify-center shrink-0`}
                        style={{
                          backgroundColor: `hsl(${palette.hsl} / 0.14)`,
                          color: `hsl(${palette.hsl})`,
                        }}
                      >
                        {meta.icon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`${
                              isBrain ? 'text-[13.5px]' : 'text-xs'
                            } font-semibold text-foreground truncate`}
                          >
                            {node.title}
                          </span>
                          {node.badge && (
                            <span
                              className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md shrink-0 tabular-nums"
                              style={{
                                backgroundColor: `hsl(${palette.hsl} / 0.14)`,
                                color: `hsl(${palette.hsl})`,
                              }}
                            >
                              {node.badge}
                            </span>
                          )}
                        </div>
                        {node.subtitle && (
                          <div className="text-[10.5px] text-muted-foreground truncate font-mono tabular-nums">
                            {node.subtitle}
                          </div>
                        )}
                      </div>
                    </div>

                    {!isCluster && (
                      <p
                        className={`text-[11.5px] leading-snug text-muted-foreground ${
                          isBrain ? 'line-clamp-2 mt-1.5' : node.height >= 96 ? 'line-clamp-2 mt-1.5' : 'line-clamp-1 mt-1'
                        } ${!isBrain ? (node.side === 'left' ? 'pr-2' : 'pl-2') : ''}`}
                      >
                        {node.preview}
                      </p>
                    )}
                  </button>

                  {/* Interactive Expand / Collapse Branch Handle */}
                  {hasChildren && !isBrain && (
                    <button
                      type="button"
                      data-node-toggle="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCollapseNode(node.id);
                      }}
                      title={isCollapsed ? `Expand ${node.totalDescendants} nodes` : 'Collapse branch'}
                      aria-label={isCollapsed ? `Expand branch ${node.title}` : `Collapse branch ${node.title}`}
                      className={`absolute top-1/2 -translate-y-1/2 min-w-[24px] h-6 px-1.5 rounded-full border text-[10px] font-mono font-semibold flex items-center justify-center shadow-sm transition-transform hover:scale-110 active:scale-95 bg-background text-foreground z-10 ${
                        node.side === 'left' ? '-left-3' : '-right-3'
                      }`}
                      style={{
                        borderColor: `hsl(${palette.hsl} / 0.65)`,
                        color: isCollapsed ? `hsl(${palette.hsl})` : undefined,
                      }}
                    >
                      {isCollapsed ? `+${node.totalDescendants}` : '−'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Top-Left Compact Intelligence Legend */}
          <div className="hidden lg:flex absolute top-3 left-3 items-center gap-3 px-3 py-1.5 rounded-xl bg-background/90 backdrop-blur-md border border-border text-[11px] text-muted-foreground shadow-xs pointer-events-none">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <BrainCircuit className="w-3.5 h-3.5 text-primary" />
              Superbrain
            </span>
            <span className="opacity-40">·</span>
            <span>{stats.turns} Turns</span>
            <span>{stats.insights} Concepts</span>
            {stats.tools > 0 && <span>{stats.tools} Tools</span>}
            {stats.sources > 0 && <span>{stats.sources} Sources</span>}
            <span className="opacity-40">·</span>
            <span>Click any node to inspect</span>
          </div>

          {/* Search Match Indicator */}
          {searchQuery.trim() && (
            <div className="absolute top-3 right-3 px-3 py-1.5 rounded-xl bg-background/95 backdrop-blur-md border border-border text-xs text-foreground shadow-sm flex items-center gap-2">
              <span className="font-mono tabular-nums">
                {matchingNodeIds.size} match{matchingNodeIds.size === 1 ? '' : 'es'}
              </span>
              {matchingNodeIds.size > 0 && (
                <button
                  type="button"
                  onClick={handleJumpToSearchMatch}
                  className="text-primary font-medium hover:underline"
                >
                  Focus
                </button>
              )}
            </div>
          )}

          {/* Bottom-Left Touch-Friendly Zoom & Fit Dock */}
          <div className="absolute bottom-4 left-4 pb-safe flex items-center gap-1 p-1 rounded-xl bg-background/95 backdrop-blur-md border border-border shadow-md z-10">
            <button
              type="button"
              onClick={() => handleZoomBy(0.84)}
              aria-label="Zoom out"
              className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="px-1.5 text-xs font-mono tabular-nums text-muted-foreground min-w-[44px] text-center">
              {Math.round(view.scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => handleZoomBy(1.18)}
              aria-label="Zoom in"
              className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <div className="w-px h-5 bg-border mx-0.5" aria-hidden="true" />
            <button
              type="button"
              onClick={fitToView}
              aria-label="Fit mind map to view"
              title="Fit to view"
              className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const brain = nodes[0];
                if (brain) centerOnNode(brain);
              }}
              aria-label="Center on Superbrain core"
              title="Center on core"
              className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <LocateFixed className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Desktop Side Inspector Drawer */}
        {selectedNode && (
          <aside className="hidden md:flex flex-col w-[360px] lg:w-[400px] border-l border-border shrink-0 h-full min-h-0 overflow-hidden bg-background">
            <NodeInspector
              node={selectedNode}
              nodesById={nodesById}
              conversation={conversation}
              isCollapsed={collapsedIds.has(selectedNode.id)}
              onToggleCollapse={toggleCollapseNode}
              onSelectNode={(id) => {
                setSelectedNodeId(id);
                const n = nodesById.get(id);
                if (n) centerOnNode(n);
              }}
              onCenterNode={centerOnNode}
              onAskFollowUp={onAskFollowUp}
              onClose={() => setSelectedNodeId(null)}
            />
          </aside>
        )}

        {/* Mobile Bottom Sheet Inspector */}
        {selectedNode && (
          <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/50 backdrop-blur-[2px]">
            <div
              className="flex-1"
              onClick={() => setSelectedNodeId(null)}
              aria-hidden="true"
            />
            <div className="h-[74dvh] max-h-[74dvh] bg-background border-t border-border rounded-t-2xl shadow-2xl flex flex-col overflow-hidden">
              <div className="flex justify-center pt-2 pb-1 shrink-0">
                <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                <NodeInspector
                  node={selectedNode}
                  nodesById={nodesById}
                  conversation={conversation}
                  isCollapsed={collapsedIds.has(selectedNode.id)}
                  onToggleCollapse={toggleCollapseNode}
                  onSelectNode={(id) => {
                    setSelectedNodeId(id);
                    const n = nodesById.get(id);
                    if (n) centerOnNode(n);
                  }}
                  onCenterNode={centerOnNode}
                  onAskFollowUp={onAskFollowUp}
                  onClose={() => setSelectedNodeId(null)}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
