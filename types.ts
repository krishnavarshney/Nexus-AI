import type { ReactNode, ReactElement } from 'react';

export enum Role {
  User = 'user',
  Model = 'model',
}

export interface PromptContext {
  systemInstruction: string;
  longTermSummary?: string;
  pinnedMemories?: string[];
  shortTermHistory: Message[];
  /** Knowledge-base passages sent with this request; `citation` is the [n] the model cites. */
  retrievedDocuments?: { name: string; content: string; citation?: number; page?: number; docId?: string }[];
  /** How the passages were chosen: whole files, best matches, or spread for an overview. */
  retrievalMode?: 'full' | 'ranked' | 'overview' | 'none';
  usedTools?: { name: string; description: string }[];
  finalUserPrompt: string;
}

export interface AgentStep {
  id?: string;
  type: 'plan' | 'tool' | 'observation' | 'synthesis' | 'final' | 'knowledge_retrieval' | 'brainstorming' | 'goal_formulation' | 'selection_review' | string;
  thought: string;
  toolName?: string;
  toolInput?: string;
  observation?: string;
  finalAnswer?: string;
  output?: string;
  dependsOn?: string[];
  status?: 'running' | 'completed' | 'error';
  durationMs?: number;
  timestamp?: number;
}

export interface AgenticTrace {
  steps: AgentStep[];
}

export interface ResponseVersion {
  content: string[];
  status?: 'generating' | 'complete' | 'error';
  liveStatus?: string;
  sources?: {
    title: string;
    url: string;
  }[];
  metadata?: {
    timeTakenMs: number;
    modelId: ModelId;
    promptTokenCount?: number;
    completionTokenCount?: number;
  };
  generationMetadata?: {
    useWebSearch: boolean;
  };
  promptContext?: PromptContext;
  agenticTrace?: AgenticTrace;
  followUpSuggestions?: string[];
}


export interface ModelOutput {
  responses: ResponseVersion[];
  activeResponseIndex: number;
}

export interface Message {
  id: string;
  role: Role;
  content: string[]; // For user role
  activeVersionIndex?: number; // For tracking user message versions
  timestamp?: number;
  attachment?: {
    type: 'image' | 'file';
    url: string;
    name?: string;
    size?: number;
  };
  // For model role
  modelOutputs?: Partial<Record<ModelId, ModelOutput>>;
  // For visual diffing
  previousModelOutputs?: Partial<Record<ModelId, ModelOutput>>;
}


export type MemoryType = 'pinned' | 'short-term' | 'long-term';

export interface MemoryItem {
  id: string;
  content: string;
  type: MemoryType;
  timestamp: number;
}

export type CanvasBlockType = 'paragraph' | 'heading1' | 'heading2' | 'heading3' | 'code' | 'task';

export interface CanvasBlock {
  id: string;
  type: CanvasBlockType;
  content: string;
  meta?: {
    checked?: boolean; // for tasks
    lang?: string; // for code
  };
}

export interface CanvasState {
  blocks: CanvasBlock[];
}

export type RAGStatus = 'uploading' | 'processing' | 'ready' | 'error';

export interface RAGDocument {
  id: string;
  name: string;
  size: number;
  type: string;
  status: RAGStatus;
  uploadDate?: number;
  content?: string;
  /** Why extraction failed, shown on the document card when status is 'error'. */
  error?: string;
}

export interface ModelConfig {
  temperature: number;
  topP: number;
  topK: number;
  systemInstruction: string;
  fewShotExamples?: { id: string; user: string; model: string }[];
}

export interface PythonTool {
  id: string;
  name: string;
  description: string;
  code: string;
}

export interface Folder {
  id: string;
  name: string;
  isOpen: boolean;
}

export interface Conversation {
  id:string;
  title: string;
  messages: Message[];
  lastActivity: number;
  canvasState?: CanvasState;
  memories?: MemoryItem[];
  longTermSummary?: string;
  /** Number of leading messages already folded into longTermSummary by the context-window roller. */
  summaryCoveredCount?: number;
  entities?: string[];
  ragDocuments?: RAGDocument[];
  modelConfig?: ModelConfig;
  folderId?: string | null;
  pinned?: boolean;
  reasoningMode?: ReasoningMode;
  useRAG?: boolean;
}

export type ViewMode = 'chat' | 'agents' | 'canvas' | 'graph' | 'memory' | 'rag' | 'settings' | 'tools' | 'prompt-engineering' | 'automation';
export type SettingsTab = 'appearance' | 'chat' | 'connections' | 'data' | 'about' | 'reasoning';

export type Theme = 
  | 'auto'
  | 'nexus' 
  | 'solaris' 
  | 'nordic-dark'
  | 'nordic-light'
  | 'forest-dark'
  | 'forest-light'
  | 'retro-dark'
  | 'retro-light'
  | 'cyberpunk-dark'
  | 'cyberpunk-light'
  | 'solar-flare-dark'
  | 'solar-flare-light';

export type ModelId = string;

export interface ModelDefinition {
    id: ModelId;
    name: string;
    provider: string;
    description: string;
    icon: ReactElement<{ className?: string }>;
    tags?: string[];
    contextLength?: number;
    createdAt?: number;
    isNew?: boolean;
    source?: 'live' | 'builtin' | 'custom' | 'local';
}

export interface DiscoveredModelPayload {
    id: ModelId;
    name: string;
    provider: string;
    originalProvider?: string;
    description: string;
    tags?: string[];
    contextLength?: number;
    createdAt?: number;
    isNew?: boolean;
    source: 'live' | 'builtin';
}

export interface ModelDiscoveryResponse {
    updatedAt: number;
    sources: {
        google: 'live' | 'fallback';
        openrouter: 'live' | 'fallback';
        openai?: 'live' | 'skipped';
        anthropic?: 'live' | 'skipped';
    };
    models: DiscoveredModelPayload[];
}

export type ReasoningMode = 'direct' | 'agentic' | 'analyst';

export type TypingSpeed = 'slow' | 'normal' | 'fast';

export type AnimationStyle = 'fade' | 'scale' | 'none';

export type FontSize = 'sm' | 'base' | 'lg';

export type UIFont = 'sans' | 'serif' | 'mono';

export type ModelIconStyle = 'glow' | 'plain';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
  icon?: ReactNode;
  actionLabel?: string;
  onClick?: () => void;
}

export interface Command {
    id: string;
    label: string;
    action?: () => void;
    icon: ReactElement<{ className?: string }>;
    subtitle?: string;
    section: string;
    children?: Command[];
    breadcrumbs?: string[];
    // For dynamic sub-menus like "New Chat in Folder..."
    getChildren?: () => Command[];
}

export interface AgentCommand {
  id: string;
  command: string;
  description: string;
  agent: {
    name: string;
    icon: ReactNode;
  };
}

export interface ApiKeys {
  gemini?: string;
  openAI?: string;
  anthropic?: string;
  ollamaUrl?: string;
  tavilyApiKey?: string;
  braveApiKey?: string;
  serperApiKey?: string;
  pistonApiKey?: string;
  openRouter?: string;
}

export type MCPTransportType = 'mcp-http' | 'registry' | 'builtin';

export interface MCPTool {
  id: string;
  command: string;
  description: string;
  serverId?: string;
  serverName: string;
  serverUrl: string;
  inputSchema?: Record<string, any>;
  enabled?: boolean;
  transport?: MCPTransportType;
}

export interface MCPOAuthState {
  grantId?: string;
  authorized?: boolean;
  expiresAt?: number;
  authorizationServer?: string;
  resourceName?: string;
  supportsDynamicRegistration?: boolean;
}

export interface MCPServer {
  id: string;
  name: string;
  url: string;
  status: 'online' | 'offline' | 'untested' | 'auth_required';
  enabled?: boolean;
  transport?: MCPTransportType;
  authHeader?: string;
  oauth?: MCPOAuthState;
  toolCount?: number;
  tools?: MCPTool[];
  lastSyncedAt?: number;
  error?: string;
}

export interface OpenRouterModelFromApi {
  id: string;
  name: string;
  description: string;
  pricing: {
    prompt: string;
    completion: string;
    request: string;
    image: string;
  };
  context_length: number;
  architecture: {
    modality: string;
    tokenizer: string;
    instruct_type: string | null;
  };
  top_provider: {
    max_completion_tokens: number | null;
    is_moderated: boolean;
  };
  per_request_limits: {
    prompt_tokens: string;
    completion_tokens: string;
  } | null;
}

// --- NEW ADVANCED AUTOMATION TYPES ---

export type AutomationNodeType = 
    | 'trigger_document_upload'
    | 'action_summarize'
    | 'action_extract_entities'
    | 'action_add_to_canvas';

export interface AutomationNode {
  id: string;
  type: AutomationNodeType;
  position: { x: number; y: number };
  data: Record<string, any>; // For storing node-specific configuration
}

export interface AutomationEdge {
  id: string;
  source: string; // source node id
  target: string; // target node id
}

export interface AutomationStepResult {
  nodeId: string;
  type: AutomationNodeType;
  ok: boolean;
  /** Short preview of the step's output, or the error message. */
  detail: string;
}

export interface AutomationRun {
  startedAt: number;
  finishedAt: number;
  status: 'success' | 'error';
  /** What triggered the run, e.g. the uploaded document's name. */
  input: string;
  steps: AutomationStepResult[];
}

export interface AutomationWorkflow {
  id: string;
  name: string;
  nodes: AutomationNode[];
  edges: AutomationEdge[];
  /** Defaults to true when absent (workflows saved before this field existed). */
  enabled?: boolean;
  lastRun?: AutomationRun;
}

export interface Tone {
    id: string;
    name: string;
    description: string;
    systemInstruction: string;
    icon?: ReactNode;
    isCustom?: boolean;
    iconColor?: string; // e.g., 'text-blue-500'
    hoverBgColor?: string; // e.g., 'hover:bg-blue-500/10'
}

// --- AGENT BUILDER, SKILLS & CONNECTORS ---

export type SkillCategory =
  | 'engineering'
  | 'research'
  | 'design'
  | 'data'
  | 'operations'
  | 'writing'
  | 'custom';

export type SkillSourceType = 'skills.sh' | 'github' | 'zip' | 'file' | 'url' | 'custom';

export interface AgentSkill {
  id: string;
  slug: string;
  name: string;
  source: SkillSourceType;
  sourceRepo?: string;
  sourceUrl?: string;
  author?: string;
  installs?: number;
  category: SkillCategory;
  version: string;
  command: string;
  trigger: string;
  description: string;
  instructions: string;
  tags?: string[];
  requires?: string[];
  bundledFiles?: string[];
  enabled: boolean;
  installedAt: number;
}

export interface SkillsShEntry {
  id: string;
  source: string;
  skillId: string;
  name: string;
  installs: number;
}

export type WorkspaceConnectorId =
  | 'web-search'
  | 'rag-docs'
  | 'memory'
  | 'python-sandbox'
  | 'canvas-bridge';

export interface AgentConnectorsConfig {
  mcpServerIds: string[];
  bindAllActiveMcp?: boolean;
  workspaceConnectors: WorkspaceConnectorId[];
  pythonToolIds: string[];
}

export interface CustomAgent {
  id: string;
  name: string;
  tagline: string;
  goal: string;
  description: string;
  avatarIcon: 'brain' | 'bot' | 'sparkles' | 'wrench' | 'code' | 'zap';
  modelId: ModelId;
  reasoningMode: ReasoningMode;
  temperature: number;
  systemPrompt: string;
  skillIds: string[];
  connectors: AgentConnectorsConfig;
  starterPrompts: string[];
  isBuiltin?: boolean;
  createdAt: number;
  updatedAt: number;
}

// --- MULTI-MODEL ORCHESTRATION HARNESS ---

export type PlannerEffort = 'medium' | 'high' | 'xhigh';

export type OrchestratorWorkerRole = 'coordinator' | 'interface' | 'logic' | 'verifier';

export interface OrchestratorWorker {
  id: string;
  name: string;
  role: OrchestratorWorkerRole;
  description: string;
  enabled: boolean;
  accent: 'blue' | 'emerald' | 'amber' | 'rose';
  modelOverride?: ModelId;
}

export interface OrchestrationHarness {
  id: string;
  name: string;
  description: string;
  plannerModelId: ModelId;
  executorModelId: ModelId;
  reviewerModelId: ModelId;
  plannerEffort: PlannerEffort;
  enableReviewPhase: boolean;
  workers: OrchestratorWorker[];
  attachedSkillIds: string[];
  systemDirective?: string;
  isBuiltin?: boolean;
  createdAt: number;
  updatedAt: number;
}