import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  type AgentSkill,
  type CustomAgent,
  type MCPServer,
  type ModelDefinition,
  type OrchestrationHarness,
  type PythonTool,
  type ReasoningMode,
  type SkillCategory,
  type SkillsShEntry,
  type WorkspaceConnectorId,
} from '../types';
import { motion } from 'framer-motion';
import { Globe, ExternalLink, SlidersHorizontal, Layers, Bot, Sparkles, Plug, LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { OrchestratorStudio } from './OrchestratorStudio';
import { DeleteButton, AnimatedCounter } from './ui/rare';
import {
  WORKSPACE_CONNECTORS,
  SKILL_CATEGORIES,
  SKILLS_SH_POPULAR_TOPICS,
  composeAgentSystemPrompt,
  serializeSkillMarkdown,
} from '../data/agentFramework';
import {
  searchSkillsShRegistry,
  importSkillsFromGitHubApi,
  importSkillFromDirectUrlApi,
  importSkillsFromZipFile,
  importSkillFromMarkdownFile,
  type ParsedInstallableSkill,
} from '../services/skillsService';
import {
  BotIcon,
  BrainCircuitIcon,
  CodeIcon,
  SparklesIcon,
  WrenchIcon,
  ZapIcon,
  PlusIcon,
  CopyIcon,
  CheckIcon,
  SearchIcon,
  PlugZapIcon,
  RefreshCwIcon,
  UploadIcon,
  DownloadIcon,
  PlayIcon,
  FileTextIcon,
  XIcon,
  ChevronRightIcon,
  GitHubIcon,
  FolderIcon,
  SpinnerIcon,
} from './Icons';
import { useToast } from '../contexts/AppContexts';

interface AgentBuilderViewProps {
  agents: CustomAgent[];
  skills: AgentSkill[];
  activeAgentId: string | null;
  harnesses: OrchestrationHarness[];
  activeOrchestratorId: string | null;
  allModels: ModelDefinition[];
  mcpServers: MCPServer[];
  testingServerIds: Set<string>;
  pythonTools: PythonTool[];
  onCreateAgent: (draft: Omit<CustomAgent, 'id' | 'createdAt' | 'updatedAt'>) => CustomAgent;
  onUpdateAgent: (id: string, updates: Partial<CustomAgent>) => void;
  onDuplicateAgent: (id: string) => CustomAgent | null;
  onDeleteAgent: (id: string) => void;
  onLaunchAgent: (agent: CustomAgent, initialPrompt?: string) => void;
  onInvokeSkill: (skill: AgentSkill, customPrompt?: string) => void;
  onInstallSkills: (
    incoming: ParsedInstallableSkill[],
    options?: { equipToAgentId?: string | null; silent?: boolean }
  ) => AgentSkill[];
  onToggleSkill: (id: string) => void;
  onCreateSkill: (skill: Omit<AgentSkill, 'id' | 'installedAt'>, equipToAgentId?: string | null) => AgentSkill;
  onUpdateSkill: (id: string, updates: Partial<AgentSkill>) => void;
  onDeleteSkill: (id: string) => void;
  onImportSkillMarkdown: (raw: string, equipToAgentId?: string | null) => AgentSkill;
  onCreateHarness: (
    draft: Omit<OrchestrationHarness, 'id' | 'createdAt' | 'updatedAt'>
  ) => OrchestrationHarness;
  onUpdateHarness: (id: string, updates: Partial<OrchestrationHarness>) => void;
  onDuplicateHarness: (id: string) => OrchestrationHarness | null;
  onDeleteHarness: (id: string) => void;
  onActivateOrchestratorInChat: (harnessId: string | null, launchToChat?: boolean) => void;
  onAddMcpServer: (name: string, url: string, authHeader?: string) => Promise<void>;
  onTestMcpServer: (serverId: string) => Promise<void>;
  onAuthorizeMcpServer?: (serverId: string) => Promise<void>;
  onDisconnectMcpOAuth?: (serverId: string) => Promise<void>;
  authenticatingServerIds?: Set<string>;
  pendingMcpAuthUrls?: Record<string, string>;
  onToggleMcpServer: (serverId: string) => void;
  onDeleteMcpServer: (serverId: string) => void;
  onOpenMcpSettings: () => void;
}

type StudioTab = 'orchestrator' | 'agents' | 'skills' | 'connectors';
type InstallerTab = 'skills-sh' | 'github' | 'upload' | 'create';

const AVATAR_ICONS: Array<{ id: CustomAgent['avatarIcon']; label: string }> = [
  { id: 'bot', label: 'Agent' },
  { id: 'brain', label: 'Research' },
  { id: 'code', label: 'Code' },
  { id: 'sparkles', label: 'Creative' },
  { id: 'wrench', label: 'Tools' },
  { id: 'zap', label: 'Automation' },
];

const renderAvatarIcon = (icon: CustomAgent['avatarIcon'], className = 'w-4 h-4') => {
  switch (icon) {
    case 'brain':
      return <BrainCircuitIcon className={className} />;
    case 'code':
      return <CodeIcon className={className} />;
    case 'sparkles':
      return <SparklesIcon className={className} />;
    case 'wrench':
      return <WrenchIcon className={className} />;
    case 'zap':
      return <ZapIcon className={className} />;
    default:
      return <BotIcon className={className} />;
  }
};

const isSafeExternalUrl = (url?: string): boolean => {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

const formatInstalls = (count?: number): string => {
  if (!count || count <= 0) return '';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return String(count);
};

export const AgentBuilderView: React.FC<AgentBuilderViewProps> = ({
  agents,
  skills,
  activeAgentId,
  harnesses,
  activeOrchestratorId,
  allModels,
  mcpServers,
  testingServerIds,
  pythonTools,
  onCreateAgent,
  onUpdateAgent,
  onDuplicateAgent,
  onDeleteAgent,
  onLaunchAgent,
  onInvokeSkill,
  onInstallSkills,
  onToggleSkill,
  onCreateSkill,
  onUpdateSkill,
  onDeleteSkill,
  onImportSkillMarkdown,
  onCreateHarness,
  onUpdateHarness,
  onDuplicateHarness,
  onDeleteHarness,
  onActivateOrchestratorInChat,
  onAddMcpServer,
  onTestMcpServer,
  onAuthorizeMcpServer,
  onDisconnectMcpOAuth,
  authenticatingServerIds,
  pendingMcpAuthUrls,
  onToggleMcpServer,
  onDeleteMcpServer,
  onOpenMcpSettings,
}) => {
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<StudioTab>('orchestrator');
  const [selectedAgentId, setSelectedAgentId] = useState<string>(
    activeAgentId || agents[0]?.id || ''
  );

  // Create Agent Modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftTagline, setDraftTagline] = useState('');
  const [draftGoal, setDraftGoal] = useState('');
  const [draftIcon, setDraftIcon] = useState<CustomAgent['avatarIcon']>('bot');
  const [draftModelId, setDraftModelId] = useState<string>(allModels[0]?.id || 'gemini-4-hydrogen');
  const [draftReasoning, setDraftReasoning] = useState<ReasoningMode>('agentic');
  const [draftSystemPrompt, setDraftSystemPrompt] = useState('');
  const [draftSkillIds, setDraftSkillIds] = useState<string[]>([]);
  const [draftWorkspaceConnectors, setDraftWorkspaceConnectors] = useState<WorkspaceConnectorId[]>([
    'rag-docs',
    'web-search',
    'memory',
  ]);
  const [draftMcpIds, setDraftMcpIds] = useState<string[]>([]);
  const [draftBindAllMcp, setDraftBindAllMcp] = useState(true);
  const [draftPythonIds, setDraftPythonIds] = useState<string[]>([]);

  // Agent Studio sub-state
  const [showCompiledPrompt, setShowCompiledPrompt] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [newStarterPrompt, setNewStarterPrompt] = useState('');

  // Skills Hub & Installer state
  const [installerTab, setInstallerTab] = useState<InstallerTab>('skills-sh');
  const [autoEquipInstalled, setAutoEquipInstalled] = useState(true);

  // skills.sh search state
  const [registryQuery, setRegistryQuery] = useState('react');
  const [registryResults, setRegistryResults] = useState<SkillsShEntry[]>([]);
  const [isSearchingRegistry, setIsSearchingRegistry] = useState(false);
  const [registryError, setRegistryError] = useState<string | null>(null);
  const [installingRegistryId, setInstallingRegistryId] = useState<string | null>(null);
  const hasAutoLoadedRegistryRef = useRef(false);

  // GitHub URL / CLI import state
  const [githubInput, setGithubInput] = useState('');
  const [isImportingGithub, setIsImportingGithub] = useState(false);
  const [githubPreviewSkills, setGithubPreviewSkills] = useState<ParsedInstallableSkill[]>([]);
  const [githubError, setGithubError] = useState<string | null>(null);

  // Upload ZIP / SKILL.md / Direct URL / Paste state
  const [directUrlInput, setDirectUrlInput] = useState('');
  const [isImportingUrl, setIsImportingUrl] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isProcessingUpload, setIsProcessingUpload] = useState(false);
  const [pasteMarkdown, setPasteMarkdown] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Create custom skill state
  const [customSkillName, setCustomSkillName] = useState('');
  const [customSkillCategory, setCustomSkillCategory] = useState<SkillCategory>('engineering');
  const [customSkillDescription, setCustomSkillDescription] = useState('');
  const [customSkillTrigger, setCustomSkillTrigger] = useState('');
  const [customSkillInstructions, setCustomSkillInstructions] = useState('');

  // Installed skills library state
  const [skillLibraryQuery, setSkillLibraryQuery] = useState('');
  const [skillCategoryFilter, setSkillCategoryFilter] = useState<SkillCategory | 'all'>('all');
  const [inspectingSkill, setInspectingSkill] = useState<AgentSkill | null>(null);
  const [editSkillInstructions, setEditSkillInstructions] = useState('');
  const [editSkillDescription, setEditSkillDescription] = useState('');

  // Connectors tab state
  const [newServerName, setNewServerName] = useState('');
  const [newServerUrl, setNewServerUrl] = useState('');
  const [newServerAuth, setNewServerAuth] = useState('');
  const [isAddingServer, setIsAddingServer] = useState(false);

  const selectedAgent = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) || agents[0] || null,
    [agents, selectedAgentId]
  );

  useEffect(() => {
    if (!selectedAgent && agents[0]) {
      setSelectedAgentId(agents[0].id);
    }
  }, [agents, selectedAgent]);

  const compiledPrompt = useMemo(() => {
    if (!selectedAgent) return '';
    return composeAgentSystemPrompt(selectedAgent, skills, mcpServers, pythonTools);
  }, [selectedAgent, skills, mcpServers, pythonTools]);

  const installedSlugSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of skills) {
      set.add(s.slug.toLowerCase());
      if (s.sourceRepo) set.add(`${s.sourceRepo.toLowerCase()}/${s.slug.toLowerCase()}`);
    }
    return set;
  }, [skills]);

  const filteredInstalledSkills = useMemo(() => {
    const q = skillLibraryQuery.trim().toLowerCase();
    return skills.filter((s) => {
      if (skillCategoryFilter !== 'all' && s.category !== skillCategoryFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        (s.sourceRepo || '').toLowerCase().includes(q) ||
        (s.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [skills, skillLibraryQuery, skillCategoryFilter]);

  const runRegistrySearch = useCallback(async (queryText: string) => {
    setIsSearchingRegistry(true);
    setRegistryError(null);
    try {
      const res = await searchSkillsShRegistry(queryText, 18);
      setRegistryResults(res.skills);
    } catch (err) {
      setRegistryError(err instanceof Error ? err.message : 'Unable to reach skills.sh registry.');
    } finally {
      setIsSearchingRegistry(false);
    }
  }, []);

  // Auto-load live skills.sh results when user first opens the Skills tab
  useEffect(() => {
    if (activeTab === 'skills' && installerTab === 'skills-sh' && !hasAutoLoadedRegistryRef.current) {
      hasAutoLoadedRegistryRef.current = true;
      void runRegistrySearch(registryQuery);
    }
  }, [activeTab, installerTab, registryQuery, runRegistrySearch]);

  const equipTargetId = autoEquipInstalled && selectedAgent ? selectedAgent.id : null;

  const handleInstallFromRegistry = async (entry: SkillsShEntry) => {
    setInstallingRegistryId(entry.id);
    try {
      // skills.sh sources are typically "owner/repo" on GitHub; handle domain-style gracefully
      const isGithubRepo = /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(entry.source);
      const ref = isGithubRepo ? entry.source : `https://skills.sh/${entry.id}`;
      const parsed = await importSkillsFromGitHubApi(ref, {
        skillId: entry.skillId,
        installs: entry.installs,
      });
      onInstallSkills(parsed, { equipToAgentId: equipTargetId });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : `Failed to install ${entry.name}.`,
        type: 'error',
      });
    } finally {
      setInstallingRegistryId(null);
    }
  };

  const handleScanGithub = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!githubInput.trim()) return;
    setIsImportingGithub(true);
    setGithubError(null);
    setGithubPreviewSkills([]);
    try {
      const discovered = await importSkillsFromGitHubApi(githubInput.trim());
      if (discovered.length === 1) {
        onInstallSkills(discovered, { equipToAgentId: equipTargetId });
        setGithubInput('');
      } else {
        setGithubPreviewSkills(discovered);
      }
    } catch (err) {
      setGithubError(err instanceof Error ? err.message : 'Failed to inspect GitHub repository.');
    } finally {
      setIsImportingGithub(false);
    }
  };

  const handleInstallSinglePreview = (skill: ParsedInstallableSkill) => {
    onInstallSkills([skill], { equipToAgentId: equipTargetId });
  };

  const handleInstallAllPreview = () => {
    if (githubPreviewSkills.length === 0) return;
    onInstallSkills(githubPreviewSkills, { equipToAgentId: equipTargetId });
    setGithubPreviewSkills([]);
    setGithubInput('');
  };

  const handleImportDirectUrl = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!directUrlInput.trim()) return;
    setIsImportingUrl(true);
    try {
      const discovered = await importSkillFromDirectUrlApi(directUrlInput.trim());
      onInstallSkills(discovered, { equipToAgentId: equipTargetId });
      setDirectUrlInput('');
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Could not import skill from URL.',
        type: 'error',
      });
    } finally {
      setIsImportingUrl(false);
    }
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setIsProcessingUpload(true);
    try {
      const allParsed: ParsedInstallableSkill[] = [];
      for (const file of Array.from(fileList)) {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.zip')) {
          const fromZip = await importSkillsFromZipFile(file);
          allParsed.push(...fromZip);
        } else if (lower.endsWith('.md') || lower.endsWith('.markdown') || lower.endsWith('.txt')) {
          const single = await importSkillFromMarkdownFile(file);
          allParsed.push(single);
        } else {
          showToast({
            message: `Skipped unsupported file "${file.name}". Upload .zip or .md (SKILL.md) files.`,
            type: 'warning',
          });
        }
      }
      if (allParsed.length > 0) {
        onInstallSkills(allParsed, { equipToAgentId: equipTargetId });
      }
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Failed to process uploaded file.',
        type: 'error',
      });
    } finally {
      setIsProcessingUpload(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCreateCustomSkillSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customSkillName.trim();
    const cleanInstructions = customSkillInstructions.trim();
    if (!cleanName || !cleanInstructions) {
      showToast({ message: 'Skill name and instructions are required.', type: 'error' });
      return;
    }
    const slug =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'custom-skill';

    onCreateSkill(
      {
        slug,
        name: cleanName,
        source: 'custom',
        category: customSkillCategory,
        version: '1.0.0',
        command: `/${slug}`,
        trigger: customSkillTrigger.trim() || `When the user requests ${cleanName.toLowerCase()}`,
        description: customSkillDescription.trim() || `Custom skill instructions for ${cleanName}.`,
        instructions: cleanInstructions,
        enabled: true,
      },
      equipTargetId
    );
    setCustomSkillName('');
    setCustomSkillDescription('');
    setCustomSkillTrigger('');
    setCustomSkillInstructions('');
  };

  const openCreateAgentModal = () => {
    setDraftName('');
    setDraftTagline('');
    setDraftGoal('');
    setDraftIcon('bot');
    setDraftModelId(allModels[0]?.id || 'gemini-4-hydrogen');
    setDraftReasoning('agentic');
    setDraftSystemPrompt(
      'You are a focused, high-precision specialist agent. Follow your goal, apply equipped skills rigorously, and use connected tools whenever they improve accuracy.'
    );
    setDraftSkillIds(skills.filter((s) => s.enabled).slice(0, 3).map((s) => s.id));
    setDraftWorkspaceConnectors(['rag-docs', 'web-search', 'memory']);
    setDraftMcpIds([]);
    setDraftBindAllMcp(true);
    setDraftPythonIds([]);
    setIsCreateModalOpen(true);
  };

  const handleConfirmCreateAgent = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim();
    if (!cleanName) {
      showToast({ message: 'Please give your agent a name.', type: 'error' });
      return;
    }
    const created = onCreateAgent({
      name: cleanName,
      tagline: draftTagline.trim() || 'Custom autonomous workflow agent',
      goal:
        draftGoal.trim() ||
        `Deliver reliable, verified results for ${cleanName} tasks using attached skills and connectors.`,
      description: draftTagline.trim() || draftGoal.trim() || 'Custom configured agent.',
      avatarIcon: draftIcon,
      modelId: draftModelId,
      reasoningMode: draftReasoning,
      temperature: 0.4,
      systemPrompt:
        draftSystemPrompt.trim() ||
        `You are ${cleanName}. Focus strictly on the user's goal and follow all equipped skills.`,
      skillIds: draftSkillIds,
      connectors: {
        mcpServerIds: draftMcpIds,
        bindAllActiveMcp: draftBindAllMcp,
        workspaceConnectors: draftWorkspaceConnectors,
        pythonToolIds: draftPythonIds,
      },
      starterPrompts: [],
    });
    setSelectedAgentId(created.id);
    setIsCreateModalOpen(false);
    setActiveTab('agents');
  };

  const toggleAgentSkill = (skillId: string) => {
    if (!selectedAgent) return;
    const exists = selectedAgent.skillIds.includes(skillId);
    const next = exists
      ? selectedAgent.skillIds.filter((id) => id !== skillId)
      : [...selectedAgent.skillIds, skillId];
    onUpdateAgent(selectedAgent.id, { skillIds: next });
  };

  const toggleAgentWorkspaceConnector = (wsId: WorkspaceConnectorId) => {
    if (!selectedAgent) return;
    const current = selectedAgent.connectors.workspaceConnectors;
    const next = current.includes(wsId) ? current.filter((id) => id !== wsId) : [...current, wsId];
    onUpdateAgent(selectedAgent.id, {
      connectors: { ...selectedAgent.connectors, workspaceConnectors: next },
    });
  };

  const toggleAgentMcpServer = (serverId: string) => {
    if (!selectedAgent) return;
    const current = selectedAgent.connectors.mcpServerIds;
    const next = current.includes(serverId)
      ? current.filter((id) => id !== serverId)
      : [...current, serverId];
    onUpdateAgent(selectedAgent.id, {
      connectors: { ...selectedAgent.connectors, bindAllActiveMcp: false, mcpServerIds: next },
    });
  };

  const toggleAgentPythonTool = (toolId: string) => {
    if (!selectedAgent) return;
    const current = selectedAgent.connectors.pythonToolIds;
    const next = current.includes(toolId)
      ? current.filter((id) => id !== toolId)
      : [...current, toolId];
    onUpdateAgent(selectedAgent.id, {
      connectors: { ...selectedAgent.connectors, pythonToolIds: next },
    });
  };

  const handleAddStarterPrompt = () => {
    if (!selectedAgent || !newStarterPrompt.trim()) return;
    onUpdateAgent(selectedAgent.id, {
      starterPrompts: [...selectedAgent.starterPrompts, newStarterPrompt.trim()],
    });
    setNewStarterPrompt('');
  };

  const handleRemoveStarterPrompt = (idx: number) => {
    if (!selectedAgent) return;
    onUpdateAgent(selectedAgent.id, {
      starterPrompts: selectedAgent.starterPrompts.filter((_, i) => i !== idx),
    });
  };

  const handleCopyCompiledPrompt = () => {
    if (!compiledPrompt) return;
    navigator.clipboard?.writeText(compiledPrompt).catch(() => {});
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
  };

  const handleExportSkillMd = (skill: AgentSkill) => {
    const content = serializeSkillMarkdown(skill);
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${skill.slug}-SKILL.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleAddServerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newServerName.trim() || !newServerUrl.trim()) return;
    setIsAddingServer(true);
    try {
      await onAddMcpServer(newServerName.trim(), newServerUrl.trim(), newServerAuth.trim() || undefined);
      setNewServerName('');
      setNewServerUrl('');
      setNewServerAuth('');
    } finally {
      setIsAddingServer(false);
    }
  };

  const onlineMcpCount = mcpServers.filter((s) => s.status === 'online' && s.enabled !== false).length;

  return (
    <div className="h-full w-full flex flex-col min-h-0 bg-background text-foreground overflow-hidden">
      {/* Top Studio Header — Mobile-First Adaptive */}
      <div className="shrink-0 border-b border-border bg-card/50 backdrop-blur-sm px-3.5 sm:px-6 py-3 sm:py-3.5">
        <div className="max-w-7xl mx-auto flex flex-col gap-3">
          {/* Row 1: Identity + Primary CTA (always visible, never clipped) */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-foreground text-background flex items-center justify-center shrink-0 shadow-xs">
                <Layers className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-lg font-semibold tracking-tight truncate leading-tight">
                  Agents & Orchestration
                </h1>
                <p className="hidden sm:block text-xs text-muted-foreground truncate mt-0.5">
                  Model-routed orchestration harnesses, custom agents, installable skills, and live connectors
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openCreateAgentModal}
              className="min-h-[38px] sm:min-h-[40px] px-3 sm:px-3.5 rounded-xl bg-foreground text-background hover:opacity-90 active:scale-[0.98] text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 shrink-0 transition-all shadow-xs"
            >
              <PlusIcon className="w-4 h-4" />
              <span className="sm:hidden">New Agent</span>
              <span className="hidden sm:inline">Create Agent</span>
            </button>
          </div>

          {/* Row 2: Full-width 4-column segmented control on mobile, sleek inline pill bar on sm+ */}
          <div className="flex items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Agents & Orchestration sections"
              className="grid grid-cols-4 sm:inline-flex w-full sm:w-auto items-center rounded-xl border border-border bg-muted/60 p-1 gap-0.5 sm:gap-1"
            >
              {(
                [
                  {
                    id: 'orchestrator',
                    label: 'Orchestrator',
                    shortLabel: 'Orchestrate',
                    count: harnesses.length,
                    icon: Layers,
                  },
                  {
                    id: 'agents',
                    label: 'Agents',
                    shortLabel: 'Agents',
                    count: agents.length,
                    icon: Bot,
                  },
                  {
                    id: 'skills',
                    label: 'Skills',
                    shortLabel: 'Skills',
                    count: skills.length,
                    icon: Sparkles,
                  },
                  {
                    id: 'connectors',
                    label: 'Connectors',
                    shortLabel: 'Connect',
                    count: mcpServers.length + WORKSPACE_CONNECTORS.length,
                    icon: Plug,
                  },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                const IconComponent = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative min-h-[48px] sm:min-h-[36px] px-1.5 sm:px-3.5 py-1.5 sm:py-0 rounded-lg text-[11px] sm:text-sm font-medium transition-colors flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 whitespace-nowrap select-none ${
                      isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="studio-active-tab"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        className="absolute inset-0 rounded-lg bg-background shadow-sm border border-border/70"
                      />
                    )}
                    <span className="relative z-10 flex items-center justify-center">
                      <IconComponent className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                      {tab.id === 'orchestrator' && activeOrchestratorId && (
                        <span
                          className="sm:hidden absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-background"
                          title="Active in Chat"
                        />
                      )}
                    </span>
                    <span className="relative z-10 sm:hidden leading-none tracking-tight">
                      {tab.shortLabel}
                    </span>
                    <span className="relative z-10 hidden sm:inline">{tab.label}</span>
                    {tab.id === 'orchestrator' && activeOrchestratorId && (
                      <span
                        className="relative z-10 hidden sm:inline-block w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                        title="Active in Chat"
                      />
                    )}
                    <span
                      className={`relative z-10 hidden sm:inline-flex items-center justify-center text-[11px] px-1.5 py-0.5 rounded-md tabular-nums ${
                        isActive ? 'bg-muted text-foreground' : 'bg-background/60 text-muted-foreground'
                      }`}
                    >
                      <AnimatedCounter value={tab.count} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {/* ================= TAB 0: ORCHESTRATOR HARNESS STUDIO ================= */}
        {activeTab === 'orchestrator' && (
          <OrchestratorStudio
            harnesses={harnesses}
            activeOrchestratorId={activeOrchestratorId}
            allModels={allModels}
            skills={skills}
            onCreateHarness={onCreateHarness}
            onUpdateHarness={onUpdateHarness}
            onDuplicateHarness={onDuplicateHarness}
            onDeleteHarness={onDeleteHarness}
            onActivateInChat={onActivateOrchestratorInChat}
            onNavigateToSkills={() => setActiveTab('skills')}
          />
        )}
        {/* ================= TAB 1: AGENTS STUDIO ================= */}
        {activeTab === 'agents' && (
          <div className="h-full max-w-7xl mx-auto flex flex-col lg:flex-row min-h-0">
            {/* Desktop Left Agent Directory Rail (lg+) */}
            <aside className="hidden lg:flex lg:w-72 shrink-0 border-r border-border bg-card/20 flex-col min-h-0">
              <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1.5">
                  <span>Your Agents</span>
                  <span className="px-1.5 py-0.5 rounded bg-muted text-foreground text-[10px] font-mono">
                    <AnimatedCounter value={agents.length} />
                  </span>
                </span>
                <button
                  type="button"
                  onClick={openCreateAgentModal}
                  className="min-h-[32px] px-2.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium inline-flex items-center gap-1"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                  New
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto scroll-pane p-2.5 space-y-1.5">
                {agents.map((agent) => {
                  const isSelected = selectedAgent?.id === agent.id;
                  const equippedCount = agent.skillIds.filter((id) =>
                    skills.some((s) => s.id === id && s.enabled)
                  ).length;
                  const connectorCount =
                    agent.connectors.workspaceConnectors.length +
                    (agent.connectors.bindAllActiveMcp
                      ? onlineMcpCount
                      : agent.connectors.mcpServerIds.length) +
                    agent.connectors.pythonToolIds.length;
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => setSelectedAgentId(agent.id)}
                      className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 min-h-[56px] ${
                        isSelected
                          ? 'bg-card border-foreground/25 shadow-sm'
                          : 'bg-transparent border-transparent hover:bg-muted/50'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                          isSelected
                            ? 'bg-foreground text-background border-foreground'
                            : 'bg-muted text-foreground border-border'
                        }`}
                      >
                        {renderAvatarIcon(agent.avatarIcon, 'w-4 h-4')}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold truncate">{agent.name}</span>
                          {activeAgentId === agent.id && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                          {agent.goal || agent.tagline}
                        </p>
                        <div className="flex items-center gap-2 mt-1.5 text-[11px] text-muted-foreground">
                          <span>{equippedCount} skill{equippedCount === 1 ? '' : 's'}</span>
                          <span>·</span>
                          <span>{connectorCount} connector{connectorCount === 1 ? '' : 's'}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Main Agent Configuration Workspace (single unified vertical scroll on mobile) */}
            <main className="flex-1 min-h-0 overflow-y-auto scroll-pane p-3.5 sm:p-6">
              {/* Mobile / Tablet Horizontal Snap-Scroll Agent Switcher Strip (< lg) */}
              {agents.length > 0 && (
                <div className="lg:hidden mb-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1.5">
                      <span>Your Agents</span>
                      <span className="px-1.5 py-0.5 rounded bg-muted text-foreground font-mono text-[10px]">
                        <AnimatedCounter value={agents.length} />
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={openCreateAgentModal}
                      className="min-h-[34px] px-3 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium inline-flex items-center gap-1 shadow-2xs"
                    >
                      <PlusIcon className="w-3.5 h-3.5" />
                      New
                    </button>
                  </div>

                  <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory -mx-3.5 px-3.5 pb-1">
                    {agents.map((agent) => {
                      const isSelected = selectedAgent?.id === agent.id;
                      const equippedCount = agent.skillIds.filter((id) =>
                        skills.some((s) => s.id === id && s.enabled)
                      ).length;
                      const connectorCount =
                        agent.connectors.workspaceConnectors.length +
                        (agent.connectors.bindAllActiveMcp
                          ? onlineMcpCount
                          : agent.connectors.mcpServerIds.length) +
                        agent.connectors.pythonToolIds.length;
                      return (
                        <button
                          key={agent.id}
                          type="button"
                          onClick={() => setSelectedAgentId(agent.id)}
                          className={`snap-start shrink-0 w-[235px] sm:w-[260px] text-left p-3 rounded-2xl border transition-all flex items-start gap-2.5 ${
                            isSelected
                              ? 'bg-card border-foreground/30 shadow-sm ring-1 ring-foreground/10'
                              : 'bg-card/60 border-border/70 hover:bg-muted/50'
                          }`}
                        >
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                              isSelected
                                ? 'bg-foreground text-background border-foreground'
                                : 'bg-muted text-foreground border-border'
                            }`}
                          >
                            {renderAvatarIcon(agent.avatarIcon, 'w-4 h-4')}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-semibold truncate">{agent.name}</span>
                              {activeAgentId === agent.id && (
                                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Active in Chat" />
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                              {agent.tagline || agent.goal}
                            </p>
                            <div className="flex items-center gap-1.5 mt-1.5 text-[10px] text-muted-foreground">
                              <span>{equippedCount} skill{equippedCount === 1 ? '' : 's'}</span>
                              <span>·</span>
                              <span>{connectorCount} conn</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {!selectedAgent ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-8">
                  <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center mb-4">
                    <BotIcon className="w-6 h-6 text-muted-foreground" />
                  </div>
                  <h2 className="text-lg font-semibold">No agent selected</h2>
                  <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                    Create a custom agent by defining its goal, system prompt, installed skills, and tool connectors.
                  </p>
                  <button
                    type="button"
                    onClick={openCreateAgentModal}
                    className="mt-5 min-h-[44px] px-4 rounded-xl bg-foreground text-background text-sm font-medium inline-flex items-center gap-2"
                  >
                    <PlusIcon className="w-4 h-4" />
                    Create Your First Agent
                  </button>
                </div>
              ) : (
                <div className="max-w-4xl mx-auto space-y-4 sm:space-y-5 pb-10">
                  {/* Agent Identity & Launch Bar */}
                  <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4 shadow-2xs">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3.5">
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-foreground text-background flex items-center justify-center shrink-0 shadow-xs">
                          {renderAvatarIcon(selectedAgent.avatarIcon, 'w-5 h-5')}
                        </div>
                        <div className="flex-1 min-w-0 space-y-1">
                          <input
                            type="text"
                            value={selectedAgent.name}
                            onChange={(e) => onUpdateAgent(selectedAgent.id, { name: e.target.value })}
                            placeholder="Agent name"
                            className="w-full bg-transparent text-base sm:text-lg font-semibold tracking-tight focus:outline-none border-b border-transparent focus:border-border pb-0.5"
                          />
                          <textarea
                            rows={2}
                            value={selectedAgent.tagline}
                            onChange={(e) => onUpdateAgent(selectedAgent.id, { tagline: e.target.value })}
                            placeholder="Short role or specialty tagline..."
                            className="w-full bg-transparent text-xs sm:text-sm text-muted-foreground leading-snug focus:outline-none border-b border-transparent focus:border-border resize-none"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => onLaunchAgent(selectedAgent)}
                          className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[40px] px-4 rounded-xl bg-foreground text-background hover:opacity-90 active:scale-[0.99] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-xs"
                        >
                          <PlayIcon className="w-3.5 h-3.5" />
                          <span>Launch Agent</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const copy = onDuplicateAgent(selectedAgent.id);
                            if (copy) setSelectedAgentId(copy.id);
                          }}
                          className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 sm:px-3 rounded-xl border border-border bg-background hover:bg-muted text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
                          title="Duplicate agent"
                          aria-label="Duplicate agent"
                        >
                          <CopyIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          <span className="hidden sm:inline">Duplicate</span>
                        </button>
                        {agents.length > 1 && (
                          <DeleteButton
                            variant="icon"
                            size="md"
                            ariaLabel={`Delete ${selectedAgent.name}`}
                            onConfirm={() => onDeleteAgent(selectedAgent.id)}
                            className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] border border-border bg-background rounded-xl"
                          />
                        )}
                      </div>
                    </div>

                    {/* Avatar + Runtime Parameters */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-border/60">
                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground mb-1.5">
                          Model
                        </label>
                        <select
                          value={selectedAgent.modelId}
                          onChange={(e) => onUpdateAgent(selectedAgent.id, { modelId: e.target.value })}
                          className="w-full min-h-[40px] px-2.5 rounded-lg border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                        >
                          {allModels.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.provider})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground mb-1.5">
                          Reasoning Mode
                        </label>
                        <select
                          value={selectedAgent.reasoningMode}
                          onChange={(e) =>
                            onUpdateAgent(selectedAgent.id, {
                              reasoningMode: e.target.value as ReasoningMode,
                            })
                          }
                          className="w-full min-h-[40px] px-2.5 rounded-lg border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                        >
                          <option value="agentic">Agentic (Multi-step & Tools)</option>
                          <option value="direct">Direct (Fast Response)</option>
                          <option value="analyst">Analyst (Data & Charts)</option>
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-[11px] font-medium text-muted-foreground">
                            Temperature
                          </label>
                          <span className="text-xs font-mono text-foreground">
                            {selectedAgent.temperature.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1.2}
                          step={0.05}
                          value={selectedAgent.temperature}
                          onChange={(e) =>
                            onUpdateAgent(selectedAgent.id, { temperature: parseFloat(e.target.value) })
                          }
                          className="w-full accent-foreground mt-2"
                        />
                      </div>
                    </div>

                    {/* Icon Picker */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      <span className="text-[11px] text-muted-foreground mr-1">Icon:</span>
                      {AVATAR_ICONS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onUpdateAgent(selectedAgent.id, { avatarIcon: item.id })}
                          className={`min-h-[32px] px-2.5 rounded-lg border text-xs inline-flex items-center gap-1.5 transition-colors ${
                            selectedAgent.avatarIcon === item.id
                              ? 'border-foreground bg-foreground text-background'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {renderAvatarIcon(item.id, 'w-3.5 h-3.5')}
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* 1. GOAL DEFINITION */}
                  <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold">Goal & Success Criteria</h2>
                        <p className="text-xs text-muted-foreground">
                          Define the primary mission and outcome this agent optimizes for.
                        </p>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={selectedAgent.goal}
                      onChange={(e) => onUpdateAgent(selectedAgent.id, { goal: e.target.value })}
                      placeholder="e.g., Audit pull requests for correctness and security risks, proposing minimal verified fixes..."
                      className="w-full rounded-xl border border-border bg-background p-3 text-sm leading-relaxed focus:outline-none focus:ring-1 focus:ring-foreground/30 resize-y"
                    />
                  </section>

                  {/* 2. SYSTEM PROMPT + COMPILED PREVIEW */}
                  <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold">System Prompt</h2>
                        <p className="text-xs text-muted-foreground">
                          Core persona, guardrails, formatting conventions, and decision rules.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowCompiledPrompt((v) => !v)}
                        className="min-h-[34px] px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        {showCompiledPrompt ? 'Hide Compiled Prompt' : 'Preview Compiled Prompt'}
                      </button>
                    </div>

                    <textarea
                      rows={6}
                      value={selectedAgent.systemPrompt}
                      onChange={(e) => onUpdateAgent(selectedAgent.id, { systemPrompt: e.target.value })}
                      placeholder="Write base instructions for this agent..."
                      className="w-full rounded-xl border border-border bg-background p-3 text-sm font-mono leading-relaxed focus:outline-none focus:ring-1 focus:ring-foreground/30 resize-y"
                    />

                    {showCompiledPrompt && (
                      <div className="rounded-xl border border-border bg-muted/40 p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            Compiled Runtime Prompt ({compiledPrompt.length.toLocaleString()} chars)
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyCompiledPrompt}
                            className="min-h-[30px] px-2.5 rounded-md border border-border bg-background hover:bg-muted text-xs inline-flex items-center gap-1"
                          >
                            {copiedPrompt ? <CheckIcon className="w-3.5 h-3.5" /> : <CopyIcon className="w-3.5 h-3.5" />}
                            {copiedPrompt ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <pre className="text-xs font-mono whitespace-pre-wrap text-muted-foreground max-h-64 overflow-y-auto scroll-pane leading-relaxed">
                          {compiledPrompt}
                        </pre>
                      </div>
                    )}
                  </section>

                  {/* 3. EQUIPPED SKILLS */}
                  <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold">
                          Equipped Skills ({selectedAgent.skillIds.filter((id) => skills.some((s) => s.id === id)).length})
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Attach installed `SKILL.md` modules from skills.sh, GitHub, ZIP archives, or custom definitions.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('skills')}
                        className="min-h-[36px] px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <PlusIcon className="w-3.5 h-3.5" />
                        Install / Browse Skills
                      </button>
                    </div>

                    {skills.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border bg-muted/20 p-5 text-center space-y-2">
                        <p className="text-sm font-medium text-foreground">No skills installed yet</p>
                        <p className="text-xs text-muted-foreground max-w-md mx-auto">
                          Search skills.sh, paste a GitHub repository URL, upload a `.zip` skill folder, or upload a `SKILL.md` file to equip modular capabilities.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveTab('skills')}
                          className="mt-2 min-h-[40px] px-4 rounded-lg bg-foreground text-background text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <SearchIcon className="w-3.5 h-3.5" />
                          Open Skills Installer
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {skills.map((skill) => {
                          const isEquipped = selectedAgent.skillIds.includes(skill.id);
                          return (
                            <button
                              key={skill.id}
                              type="button"
                              onClick={() => toggleAgentSkill(skill.id)}
                              className={`text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 min-h-[56px] ${
                                isEquipped
                                  ? 'border-foreground bg-foreground/[0.04]'
                                  : 'border-border bg-background hover:bg-muted/40'
                              }`}
                            >
                              <div
                                className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                  isEquipped
                                    ? 'bg-foreground border-foreground text-background'
                                    : 'border-muted-foreground/40'
                                }`}
                              >
                                {isEquipped && <CheckIcon className="w-3 h-3" />}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-xs sm:text-sm font-medium truncate">
                                    {skill.name}
                                  </span>
                                  <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                                    {skill.source}
                                  </span>
                                </div>
                                <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                                  {skill.description}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* 4. TOOLS & CONNECTORS */}
                  <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold">Tools & Connectors</h2>
                        <p className="text-xs text-muted-foreground">
                          Bind workspace capabilities, live MCP server connectors, and local Python tools.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('connectors')}
                        className="min-h-[36px] px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <PlugZapIcon className="w-3.5 h-3.5" />
                        Manage Connectors
                      </button>
                    </div>

                    {/* Workspace Capabilities */}
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Workspace Connectors
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {WORKSPACE_CONNECTORS.map((ws) => {
                          const enabled = selectedAgent.connectors.workspaceConnectors.includes(ws.id);
                          return (
                            <button
                              key={ws.id}
                              type="button"
                              onClick={() => toggleAgentWorkspaceConnector(ws.id)}
                              className={`text-left p-3 rounded-xl border transition-colors min-h-[56px] ${
                                enabled
                                  ? 'border-foreground bg-foreground/[0.04]'
                                  : 'border-border bg-background hover:bg-muted/40'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold">{ws.name}</span>
                                <span
                                  className={`w-2 h-2 rounded-full ${
                                    enabled ? 'bg-emerald-500' : 'bg-muted-foreground/30'
                                  }`}
                                />
                              </div>
                              <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
                                {ws.description}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Live MCP Server Connectors */}
                    <div className="space-y-2 pt-2 border-t border-border/60">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          MCP Server Connectors ({mcpServers.length})
                        </h3>
                        <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedAgent.connectors.bindAllActiveMcp)}
                            onChange={(e) =>
                              onUpdateAgent(selectedAgent.id, {
                                connectors: {
                                  ...selectedAgent.connectors,
                                  bindAllActiveMcp: e.target.checked,
                                },
                              })
                            }
                            className="rounded border-border accent-foreground"
                          />
                          <span>Auto-bind all active MCP servers</span>
                        </label>
                      </div>

                      {mcpServers.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-border p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-muted/20">
                          <span className="text-xs text-muted-foreground">
                            No MCP servers configured yet. Add a Streamable HTTP or SSE MCP server to give this agent external tools.
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveTab('connectors')}
                            className="min-h-[36px] px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium shrink-0"
                          >
                            + Add MCP Server
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {mcpServers.map((srv) => {
                            const isBound =
                              selectedAgent.connectors.bindAllActiveMcp
                                ? srv.enabled !== false
                                : selectedAgent.connectors.mcpServerIds.includes(srv.id);
                            return (
                              <button
                                key={srv.id}
                                type="button"
                                onClick={() => toggleAgentMcpServer(srv.id)}
                                className={`text-left p-3 rounded-xl border transition-colors flex items-center justify-between gap-2 min-h-[52px] ${
                                  isBound
                                    ? 'border-foreground bg-foreground/[0.04]'
                                    : 'border-border bg-background hover:bg-muted/40'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`w-2 h-2 rounded-full shrink-0 ${
                                        srv.status === 'online'
                                          ? 'bg-emerald-500'
                                          : srv.status === 'offline'
                                            ? 'bg-red-500'
                                            : 'bg-amber-500'
                                      }`}
                                    />
                                    <span className="text-xs font-semibold truncate">{srv.name}</span>
                                  </div>
                                  <span className="text-[11px] text-muted-foreground block truncate mt-0.5">
                                    {srv.toolCount || srv.tools?.length || 0} tools · {srv.url}
                                  </span>
                                </div>
                                <div
                                  className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                    isBound
                                      ? 'bg-foreground border-foreground text-background'
                                      : 'border-muted-foreground/40'
                                  }`}
                                >
                                  {isBound && <CheckIcon className="w-3 h-3" />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Local Python Tools */}
                    {pythonTools.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-border/60">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Local Python Tools ({pythonTools.length})
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {pythonTools.map((pt) => {
                            const isBound = selectedAgent.connectors.pythonToolIds.includes(pt.id);
                            return (
                              <button
                                key={pt.id}
                                type="button"
                                onClick={() => toggleAgentPythonTool(pt.id)}
                                className={`text-left p-3 rounded-xl border transition-colors flex items-center justify-between gap-2 min-h-[48px] ${
                                  isBound
                                    ? 'border-foreground bg-foreground/[0.04]'
                                    : 'border-border bg-background hover:bg-muted/40'
                                }`}
                              >
                                <div className="min-w-0">
                                  <span className="text-xs font-semibold block truncate">{pt.name}</span>
                                  <span className="text-[11px] text-muted-foreground block truncate">
                                    {pt.description}
                                  </span>
                                </div>
                                <div
                                  className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                    isBound
                                      ? 'bg-foreground border-foreground text-background'
                                      : 'border-muted-foreground/40'
                                  }`}
                                >
                                  {isBound && <CheckIcon className="w-3 h-3" />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </section>

                  {/* 5. STARTER PROMPTS */}
                  <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3">
                    <div>
                      <h2 className="text-sm font-semibold">Starter Prompts</h2>
                      <p className="text-xs text-muted-foreground">
                        Quick-launch test prompts to run this agent immediately in chat.
                      </p>
                    </div>

                    <div className="space-y-2">
                      {selectedAgent.starterPrompts.map((promptText, idx) => (
                        <div
                          key={`${idx}-${promptText.slice(0, 12)}`}
                          className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2"
                        >
                          <button
                            type="button"
                            onClick={() => onLaunchAgent(selectedAgent, promptText)}
                            className="flex-1 text-left text-xs sm:text-sm text-foreground hover:underline flex items-center gap-2 min-h-[32px]"
                          >
                            <PlayIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                            <span>{promptText}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveStarterPrompt(idx)}
                            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-md text-muted-foreground hover:text-red-500 hover:bg-muted"
                            title="Remove prompt"
                          >
                            <XIcon className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newStarterPrompt}
                        onChange={(e) => setNewStarterPrompt(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddStarterPrompt();
                          }
                        }}
                        placeholder="Add a starter prompt..."
                        className="flex-1 min-h-[40px] px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                      />
                      <button
                        type="button"
                        onClick={handleAddStarterPrompt}
                        disabled={!newStarterPrompt.trim()}
                        className="min-h-[40px] px-3.5 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40 text-xs font-medium"
                      >
                        Add
                      </button>
                    </div>
                  </section>
                </div>
              )}
            </main>
          </div>
        )}

        {/* ================= TAB 2: SKILLS HUB & MULTI-SOURCE INSTALLER ================= */}
        {activeTab === 'skills' && (
          <div className="h-full overflow-y-auto scroll-pane p-4 sm:p-6">
            <div className="max-w-6xl mx-auto space-y-6 pb-10">
              {/* Multi-Source Installer Card */}
              <section className="rounded-2xl border border-border bg-card overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold">Install Skills</h2>
                    <p className="text-xs text-muted-foreground">
                      Discover from skills.sh, import from GitHub repositories, upload `.zip` folders or `SKILL.md` files, or author your own.
                    </p>
                  </div>

                  {selectedAgent && (
                    <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={autoEquipInstalled}
                        onChange={(e) => setAutoEquipInstalled(e.target.checked)}
                        className="rounded border-border accent-foreground"
                      />
                      <span>
                        Auto-equip to <strong className="text-foreground">{selectedAgent.name}</strong>
                      </span>
                    </label>
                  )}
                </div>

                {/* Installer Source Tabs — 2x2 grid on mobile, inline underline tabs on sm+ */}
                <div className="p-3 sm:px-5 sm:pt-3 sm:pb-0 border-b border-border/60 grid grid-cols-2 sm:flex sm:items-center gap-1.5 sm:gap-1">
                  {(
                    [
                      { id: 'skills-sh', label: 'Find on skills.sh', shortLabel: 'skills.sh', icon: <SearchIcon className="w-3.5 h-3.5 shrink-0" /> },
                      { id: 'github', label: 'GitHub URL / CLI', shortLabel: 'GitHub / CLI', icon: <GitHubIcon className="w-3.5 h-3.5 shrink-0" /> },
                      { id: 'upload', label: 'Upload ZIP / SKILL.md / URL', shortLabel: 'Upload / URL', icon: <UploadIcon className="w-3.5 h-3.5 shrink-0" /> },
                      { id: 'create', label: 'Create Custom', shortLabel: 'Create New', icon: <PlusIcon className="w-3.5 h-3.5 shrink-0" /> },
                    ] as const
                  ).map((t) => {
                    const active = installerTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setInstallerTab(t.id)}
                        className={`min-h-[40px] px-3 sm:px-3.5 rounded-xl sm:rounded-none text-xs sm:text-sm font-medium inline-flex items-center justify-center sm:justify-start gap-1.5 border sm:border-0 sm:border-b-2 transition-colors whitespace-nowrap ${
                          active
                            ? 'border-foreground bg-foreground text-background sm:bg-transparent sm:text-foreground sm:border-foreground'
                            : 'border-border bg-background sm:bg-transparent sm:border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {t.icon}
                        <span className="sm:hidden">{t.shortLabel}</span>
                        <span className="hidden sm:inline">{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="p-4 sm:p-5">
                  {/* SOURCE 1: skills.sh Live Search */}
                  {installerTab === 'skills-sh' && (
                    <div className="space-y-4">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void runRegistrySearch(registryQuery);
                        }}
                        className="flex flex-col sm:flex-row gap-2"
                      >
                        <div className="relative flex-1">
                          <SearchIcon className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={registryQuery}
                            onChange={(e) => setRegistryQuery(e.target.value)}
                            placeholder="Search skills.sh registry (e.g., react, python, frontend, sql, security)..."
                            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={isSearchingRegistry}
                          className="min-h-[42px] px-4 rounded-xl bg-foreground text-background hover:opacity-90 disabled:opacity-50 text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0"
                        >
                          {isSearchingRegistry ? (
                            <SpinnerIcon className="w-4 h-4 animate-spin" />
                          ) : (
                            <SearchIcon className="w-4 h-4" />
                          )}
                          <span>Search skills.sh</span>
                        </button>
                      </form>

                      {/* Topic quick filters */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] text-muted-foreground mr-1">Popular:</span>
                        {SKILLS_SH_POPULAR_TOPICS.map((topic) => (
                          <button
                            key={topic}
                            type="button"
                            onClick={() => {
                              setRegistryQuery(topic);
                              void runRegistrySearch(topic);
                            }}
                            className={`min-h-[30px] px-2.5 rounded-lg border text-xs transition-colors ${
                              registryQuery.trim().toLowerCase() === topic
                                ? 'border-foreground bg-foreground text-background'
                                : 'border-border bg-background text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {topic}
                          </button>
                        ))}
                      </div>

                      {registryError && (
                        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
                          {registryError}
                        </div>
                      )}

                      {isSearchingRegistry && registryResults.length === 0 ? (
                        <div className="py-10 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                          <SpinnerIcon className="w-4 h-4 animate-spin" />
                          <span>Querying skills.sh registry...</span>
                        </div>
                      ) : registryResults.length === 0 ? (
                        <div className="py-8 text-center text-sm text-muted-foreground">
                          No skills matched "{registryQuery}". Try another keyword or paste a GitHub repository URL.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                          {registryResults.map((entry) => {
                            const isInstalled =
                              installedSlugSet.has(entry.skillId.toLowerCase()) ||
                              installedSlugSet.has(`${entry.source.toLowerCase()}/${entry.skillId.toLowerCase()}`);
                            const isBusy = installingRegistryId === entry.id;
                            return (
                              <div
                                key={entry.id}
                                className="rounded-xl border border-border bg-background p-3.5 flex flex-col justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-start justify-between gap-2">
                                    <h3 className="text-sm font-semibold truncate">{entry.name}</h3>
                                    {entry.installs > 0 && (
                                      <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                                        {formatInstalls(entry.installs)} installs
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs font-mono text-muted-foreground truncate mt-1">
                                    {entry.source}
                                  </p>
                                  <div className="mt-2 text-[11px] font-mono text-muted-foreground/80 bg-muted/50 px-2 py-1 rounded truncate">
                                    npx skills add {entry.source} --skill {entry.skillId}
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/50">
                                  <a
                                    href={`https://skills.sh/${encodeURI(entry.id)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                                  >
                                    <span>skills.sh</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleInstallFromRegistry(entry)}
                                    className={`min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                                      isInstalled
                                        ? 'border border-border bg-muted text-foreground hover:bg-muted/80'
                                        : 'bg-foreground text-background hover:opacity-90'
                                    }`}
                                  >
                                    {isBusy ? (
                                      <>
                                        <SpinnerIcon className="w-3.5 h-3.5 animate-spin" />
                                        Installing...
                                      </>
                                    ) : isInstalled ? (
                                      <>
                                        <RefreshCwIcon className="w-3 h-3" />
                                        Reinstall
                                      </>
                                    ) : (
                                      <>
                                        <DownloadIcon className="w-3.5 h-3.5" />
                                        Install
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* SOURCE 2: GitHub Repository / Tree / Blob / CLI */}
                  {installerTab === 'github' && (
                    <div className="space-y-4">
                      <form onSubmit={handleScanGithub} className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <GitHubIcon className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={githubInput}
                            onChange={(e) => setGithubInput(e.target.value)}
                            placeholder="https://github.com/owner/repo, owner/repo, or npx skills add owner/repo"
                            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={isImportingGithub || !githubInput.trim()}
                          className="min-h-[42px] px-4 rounded-xl bg-foreground text-background hover:opacity-90 disabled:opacity-50 text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0"
                        >
                          {isImportingGithub ? (
                            <SpinnerIcon className="w-4 h-4 animate-spin" />
                          ) : (
                            <DownloadIcon className="w-4 h-4" />
                          )}
                          <span>Fetch Skills</span>
                        </button>
                      </form>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>Supported formats:</span>
                        <code className="px-1.5 py-0.5 rounded bg-muted">https://github.com/owner/repo</code>
                        <code className="px-1.5 py-0.5 rounded bg-muted">.../tree/main/skills/my-skill</code>
                        <code className="px-1.5 py-0.5 rounded bg-muted">.../blob/main/SKILL.md</code>
                        <code className="px-1.5 py-0.5 rounded bg-muted">npx skills add owner/repo</code>
                      </div>

                      {githubError && (
                        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
                          {githubError}
                        </div>
                      )}

                      {githubPreviewSkills.length > 0 && (
                        <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold">
                              Found {githubPreviewSkills.length} skills in repository
                            </span>
                            <button
                              type="button"
                              onClick={handleInstallAllPreview}
                              className="min-h-[36px] px-3.5 rounded-lg bg-foreground text-background text-xs font-medium inline-flex items-center gap-1.5"
                            >
                              <DownloadIcon className="w-3.5 h-3.5" />
                              Install All ({githubPreviewSkills.length})
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto scroll-pane">
                            {githubPreviewSkills.map((sk) => (
                              <div
                                key={`${sk.slug}-${sk.sourceUrl}`}
                                className="rounded-xl border border-border bg-background p-3 flex items-start justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="text-sm font-medium truncate">{sk.name}</div>
                                  <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                                    {sk.description}
                                  </p>
                                  {sk.bundledFiles && sk.bundledFiles.length > 0 && (
                                    <span className="inline-block mt-1 text-[11px] text-muted-foreground">
                                      +{sk.bundledFiles.length} companion file{sk.bundledFiles.length === 1 ? '' : 's'}
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleInstallSinglePreview(sk)}
                                  className="min-h-[34px] px-3 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium shrink-0"
                                >
                                  Install
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* SOURCE 3: Upload ZIP folder / SKILL.md file / Direct HTTPS URL / Paste */}
                  {installerTab === 'upload' && (
                    <div className="space-y-4">
                      {/* Dropzone for .zip and .md */}
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(true);
                        }}
                        onDragLeave={() => setIsDraggingFile(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(false);
                          void handleFilesSelected(e.dataTransfer.files);
                        }}
                        onClick={() => fileInputRef.current?.click()}
                        className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center cursor-pointer transition-colors ${
                          isDraggingFile
                            ? 'border-foreground bg-foreground/[0.04]'
                            : 'border-border bg-background hover:bg-muted/30'
                        }`}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          accept=".zip,.md,.markdown,.txt"
                          onChange={(e) => void handleFilesSelected(e.target.files)}
                          className="hidden"
                        />
                        <div className="w-11 h-11 rounded-xl bg-muted mx-auto flex items-center justify-center mb-3">
                          {isProcessingUpload ? (
                            <SpinnerIcon className="w-5 h-5 animate-spin" />
                          ) : (
                            <FolderIcon className="w-5 h-5 text-foreground" />
                          )}
                        </div>
                        <p className="text-sm font-semibold">
                          {isProcessingUpload
                            ? 'Extracting & parsing skill package...'
                            : 'Drop a .zip skill folder or SKILL.md file here'}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                          Supports single or multi-skill `.zip` archives (automatically locates nested `SKILL.md` files and companion references) and standalone `.md` files.
                        </p>
                        <span className="inline-flex mt-3 min-h-[36px] px-3.5 items-center rounded-lg border border-border bg-card text-xs font-medium">
                          Browse Files (.zip, .md)
                        </span>
                      </div>

                      {/* Direct Raw HTTPS URL */}
                      <div className="pt-2 border-t border-border/60 space-y-2">
                        <label className="block text-xs font-semibold text-foreground">
                          Or install from any direct HTTPS SKILL.md URL
                        </label>
                        <form onSubmit={handleImportDirectUrl} className="flex flex-col sm:flex-row gap-2">
                          <div className="relative flex-1">
                            <Globe className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="url"
                              value={directUrlInput}
                              onChange={(e) => setDirectUrlInput(e.target.value)}
                              placeholder="https://raw.githubusercontent.com/.../SKILL.md or https://example.com/SKILL.md"
                              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={isImportingUrl || !directUrlInput.trim()}
                            className="min-h-[40px] px-4 rounded-xl border border-border bg-background hover:bg-muted disabled:opacity-50 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
                          >
                            {isImportingUrl ? (
                              <SpinnerIcon className="w-4 h-4 animate-spin" />
                            ) : (
                              <DownloadIcon className="w-4 h-4" />
                            )}
                            <span>Import URL</span>
                          </button>
                        </form>
                      </div>

                      {/* Raw SKILL.md Paste Toggle */}
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setShowPasteBox((v) => !v)}
                          className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                        >
                          <ChevronRightIcon
                            className={`w-3.5 h-3.5 transition-transform ${showPasteBox ? 'rotate-90' : ''}`}
                          />
                          <span>Paste raw SKILL.md markdown</span>
                        </button>
                        {showPasteBox && (
                          <div className="mt-2.5 space-y-2">
                            <textarea
                              rows={6}
                              value={pasteMarkdown}
                              onChange={(e) => setPasteMarkdown(e.target.value)}
                              placeholder={`---\nname: my-skill\ndescription: Explain when this skill triggers\n---\n\n# Instructions\n1. Step one...`}
                              className="w-full rounded-xl border border-border bg-background p-3 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-foreground/30"
                            />
                            <button
                              type="button"
                              disabled={!pasteMarkdown.trim()}
                              onClick={() => {
                                onImportSkillMarkdown(pasteMarkdown, equipTargetId);
                                setPasteMarkdown('');
                                setShowPasteBox(false);
                              }}
                              className="min-h-[38px] px-4 rounded-lg bg-foreground text-background disabled:opacity-40 text-xs font-medium"
                            >
                              Install Pasted SKILL.md
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* SOURCE 4: Create Custom Skill */}
                  {installerTab === 'create' && (
                    <form onSubmit={handleCreateCustomSkillSubmit} className="space-y-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-muted-foreground mb-1">
                            Skill Name
                          </label>
                          <input
                            type="text"
                            value={customSkillName}
                            onChange={(e) => setCustomSkillName(e.target.value)}
                            placeholder="e.g., API Contract Reviewer"
                            className="w-full min-h-[40px] px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-muted-foreground mb-1">
                            Category
                          </label>
                          <select
                            value={customSkillCategory}
                            onChange={(e) => setCustomSkillCategory(e.target.value as SkillCategory)}
                            className="w-full min-h-[40px] px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                          >
                            {SKILL_CATEGORIES.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-muted-foreground mb-1">
                            Description
                          </label>
                          <input
                            type="text"
                            value={customSkillDescription}
                            onChange={(e) => setCustomSkillDescription(e.target.value)}
                            placeholder="What this skill enables the agent to do..."
                            className="w-full min-h-[40px] px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-muted-foreground mb-1">
                            Trigger Condition
                          </label>
                          <input
                            type="text"
                            value={customSkillTrigger}
                            onChange={(e) => setCustomSkillTrigger(e.target.value)}
                            placeholder="When should the agent activate this skill?"
                            className="w-full min-h-[40px] px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-muted-foreground mb-1">
                          SKILL.md Instructions (Markdown)
                        </label>
                        <textarea
                          rows={6}
                          value={customSkillInstructions}
                          onChange={(e) => setCustomSkillInstructions(e.target.value)}
                          placeholder="# Workflow&#10;1. Inspect the input schema...&#10;2. Flag breaking changes..."
                          className="w-full rounded-xl border border-border bg-background p-3 text-xs sm:text-sm font-mono focus:outline-none focus:ring-1 focus:ring-foreground/30"
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          className="min-h-[40px] px-4 rounded-lg bg-foreground text-background text-xs sm:text-sm font-medium inline-flex items-center gap-1.5"
                        >
                          <PlusIcon className="w-4 h-4" />
                          Save Skill
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </section>

              {/* Installed Skills Library */}
              <section className="space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold">
                      Installed Skills ({skills.length})
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Manage installed skill packages, inspect `SKILL.md` instructions, or equip them to your agents.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 sm:w-60">
                      <SearchIcon className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={skillLibraryQuery}
                        onChange={(e) => setSkillLibraryQuery(e.target.value)}
                        placeholder="Filter installed..."
                        className="w-full min-h-[38px] pl-8 pr-3 rounded-lg border border-border bg-card text-xs sm:text-sm focus:outline-none"
                      />
                    </div>
                    <select
                      value={skillCategoryFilter}
                      onChange={(e) => setSkillCategoryFilter(e.target.value as SkillCategory | 'all')}
                      className="min-h-[38px] px-2.5 rounded-lg border border-border bg-card text-xs focus:outline-none"
                    >
                      <option value="all">All categories</option>
                      {SKILL_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {filteredInstalledSkills.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border bg-card/30 p-8 text-center">
                    <FileTextIcon className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                    <p className="text-sm font-medium">
                      {skills.length === 0 ? 'Your skills library is empty' : 'No installed skills match your filter'}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {skills.length === 0
                        ? 'Install skills above using skills.sh, GitHub, a ZIP folder, or a SKILL.md upload.'
                        : 'Clear your search query or category filter to view all installed skills.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredInstalledSkills.map((skill) => {
                      const isEquipped = selectedAgent?.skillIds.includes(skill.id) ?? false;
                      return (
                        <div
                          key={skill.id}
                          className={`rounded-2xl border bg-card p-4 flex flex-col justify-between gap-3 transition-opacity ${
                            skill.enabled ? 'border-border' : 'border-border/60 opacity-65'
                          }`}
                        >
                          <div className="space-y-2 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="text-sm font-semibold truncate">{skill.name}</h3>
                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                  <span className="text-[11px] font-mono text-muted-foreground">
                                    {skill.command}
                                  </span>
                                  <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                                    {skill.source}
                                  </span>
                                  {skill.bundledFiles && skill.bundledFiles.length > 0 && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                                      +{skill.bundledFiles.length} files
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => onToggleSkill(skill.id)}
                                className={`min-h-[28px] px-2 rounded-md text-[11px] font-medium border shrink-0 ${
                                  skill.enabled
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                    : 'border-border bg-muted text-muted-foreground'
                                }`}
                              >
                                {skill.enabled ? 'On' : 'Off'}
                              </button>
                            </div>

                            <p className="text-xs text-muted-foreground line-clamp-3 leading-relaxed">
                              {skill.description}
                            </p>

                            {skill.sourceRepo && (
                              <div className="text-[11px] font-mono text-muted-foreground truncate flex items-center gap-1.5">
                                {isSafeExternalUrl(skill.sourceUrl) ? (
                                  <a
                                    href={skill.sourceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-foreground inline-flex items-center gap-1 truncate"
                                  >
                                    <span className="truncate">{skill.sourceRepo}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                ) : (
                                  <span className="truncate">{skill.sourceRepo}</span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="pt-2.5 border-t border-border/60 flex items-center justify-between gap-1.5 flex-wrap">
                            <div className="flex items-center gap-1.5">
                              {selectedAgent && (
                                <button
                                  type="button"
                                  onClick={() => toggleAgentSkill(skill.id)}
                                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium border transition-colors ${
                                    isEquipped
                                      ? 'border-foreground bg-foreground text-background'
                                      : 'border-border bg-background hover:bg-muted'
                                  }`}
                                >
                                  {isEquipped ? 'Equipped' : 'Equip'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onInvokeSkill(skill)}
                                className="min-h-[32px] px-2.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium inline-flex items-center gap-1"
                              >
                                <PlayIcon className="w-3 h-3" />
                                Run
                              </button>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setInspectingSkill(skill);
                                  setEditSkillDescription(skill.description);
                                  setEditSkillInstructions(skill.instructions);
                                }}
                                className="min-h-[32px] px-2 rounded-lg border border-border bg-background hover:bg-muted text-xs"
                                title="Inspect / Edit SKILL.md"
                              >
                                Inspect
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExportSkillMd(skill)}
                                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground"
                                title="Download SKILL.md"
                              >
                                <DownloadIcon className="w-3.5 h-3.5" />
                              </button>
                              <DeleteButton
                                variant="icon"
                                size="sm"
                                ariaLabel={`Remove ${skill.name}`}
                                onConfirm={() => onDeleteSkill(skill.id)}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* ================= TAB 3: CONNECTORS ================= */}
        {activeTab === 'connectors' && (
          <div className="h-full overflow-y-auto scroll-pane p-4 sm:p-6">
            <div className="max-w-5xl mx-auto space-y-6 pb-10">
              {/* Add Live MCP Server Connector */}
              <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold">Add MCP Server Connector</h2>
                    <p className="text-xs text-muted-foreground">
                      Connect Streamable HTTP or SSE Model Context Protocol servers to expose live external tools to your agents.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenMcpSettings}
                    className="min-h-[34px] px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium"
                  >
                    Connection Settings
                  </button>
                </div>

                <form onSubmit={handleAddServerSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    value={newServerName}
                    onChange={(e) => setNewServerName(e.target.value)}
                    placeholder="Connector name (e.g., Linear, GitHub MCP)"
                    className="md:col-span-3 min-h-[42px] px-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                  />
                  <input
                    type="url"
                    value={newServerUrl}
                    onChange={(e) => setNewServerUrl(e.target.value)}
                    placeholder="https://mcp.example.com/sse"
                    className="md:col-span-4 min-h-[42px] px-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                  />
                  <input
                    type="password"
                    value={newServerAuth}
                    onChange={(e) => setNewServerAuth(e.target.value)}
                    placeholder="Auth header (optional, e.g. Bearer ...)"
                    className="md:col-span-3 min-h-[42px] px-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                  />
                  <button
                    type="submit"
                    disabled={isAddingServer || !newServerName.trim() || !newServerUrl.trim()}
                    className="md:col-span-2 min-h-[42px] px-4 rounded-xl bg-foreground text-background hover:opacity-90 disabled:opacity-50 text-sm font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    {isAddingServer ? (
                      <SpinnerIcon className="w-4 h-4 animate-spin" />
                    ) : (
                      <PlusIcon className="w-4 h-4" />
                    )}
                    <span>Connect</span>
                  </button>
                </form>
              </section>

              {/* Connected MCP Servers List */}
              <section className="space-y-3">
                <h2 className="text-sm font-semibold">
                  Configured MCP Connectors ({mcpServers.length})
                </h2>

                {mcpServers.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border bg-card/30 p-7 text-center text-xs sm:text-sm text-muted-foreground">
                    No MCP servers connected yet. Add an MCP endpoint above to discover and bind real external tools.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {mcpServers.map((srv) => {
                      const isTesting = testingServerIds.has(srv.id);
                      const isAuthenticating = authenticatingServerIds?.has(srv.id) ?? false;
                      const pendingAuthUrl = pendingMcpAuthUrls?.[srv.id];
                      const needsOAuthSignIn =
                        srv.url !== 'builtin://nexus-mcp' &&
                        (srv.status === 'auth_required' ||
                          (srv.status === 'offline' &&
                            typeof srv.error === 'string' &&
                            /sign\s*in|401|unauthori[sz]ed|oauth|authenticate/i.test(srv.error)));
                      const isBoundToSelected =
                        selectedAgent &&
                        (selectedAgent.connectors.bindAllActiveMcp
                          ? srv.enabled !== false
                          : selectedAgent.connectors.mcpServerIds.includes(srv.id));
                      return (
                        <div
                          key={srv.id}
                          className="rounded-2xl border border-border bg-card p-4 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                    srv.status === 'online'
                                      ? 'bg-emerald-500'
                                      : needsOAuthSignIn
                                        ? 'bg-amber-500'
                                        : srv.status === 'offline'
                                          ? 'bg-red-500'
                                          : 'bg-amber-500'
                                  }`}
                                />
                                <h3 className="text-sm font-semibold">{srv.name}</h3>
                                <span className="text-[11px] px-2 py-0.5 rounded bg-muted text-muted-foreground">
                                  {needsOAuthSignIn ? 'sign-in required' : srv.status}
                                </span>
                                {srv.status === 'online' && srv.oauth?.authorized && (
                                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                    <ShieldCheck className="w-3 h-3" />
                                    OAuth
                                  </span>
                                )}
                                <span className="text-[11px] font-mono text-muted-foreground">
                                  {srv.toolCount || srv.tools?.length || 0} tools
                                </span>
                              </div>
                              <p className="text-xs font-mono text-muted-foreground truncate mt-1">
                                {srv.url}
                              </p>
                              {srv.error && (
                                <p className={`text-xs mt-1 ${needsOAuthSignIn ? 'text-amber-700 dark:text-amber-300' : 'text-red-500'}`}>
                                  {srv.error}
                                </p>
                              )}
                              {needsOAuthSignIn && onAuthorizeMcpServer && (
                                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isAuthenticating || isTesting}
                                    onClick={() => void onAuthorizeMcpServer(srv.id)}
                                    className="min-h-[40px] px-3.5 rounded-xl bg-foreground text-background hover:opacity-90 disabled:opacity-60 text-xs font-semibold inline-flex items-center gap-1.5"
                                  >
                                    {isAuthenticating ? (
                                      <RefreshCwIcon className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <LogIn className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isAuthenticating ? 'Waiting for sign-in...' : 'Sign in to Connect'}</span>
                                  </button>
                                  {isAuthenticating && pendingAuthUrl && (
                                    <a
                                      href={pendingAuthUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="min-h-[40px] px-3 rounded-xl border border-border bg-background hover:bg-muted text-xs font-medium inline-flex items-center gap-1.5"
                                    >
                                      <span>Open Sign-In Page</span>
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                              {selectedAgent && (
                                <button
                                  type="button"
                                  onClick={() => toggleAgentMcpServer(srv.id)}
                                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border ${
                                    isBoundToSelected
                                      ? 'border-foreground bg-foreground text-background'
                                      : 'border-border bg-background hover:bg-muted'
                                  }`}
                                >
                                  {isBoundToSelected ? `Bound to ${selectedAgent.name}` : 'Bind to Agent'}
                                </button>
                              )}
                              {srv.oauth?.authorized && onDisconnectMcpOAuth && (
                                <button
                                  type="button"
                                  onClick={() => void onDisconnectMcpOAuth(srv.id)}
                                  className="min-h-[34px] px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium inline-flex items-center gap-1.5"
                                >
                                  <LogOut className="w-3.5 h-3.5" />
                                  Sign out
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isTesting}
                                onClick={() => void onTestMcpServer(srv.id)}
                                className="min-h-[34px] px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium inline-flex items-center gap-1.5"
                              >
                                <RefreshCwIcon className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
                                Sync
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleMcpServer(srv.id)}
                                className="min-h-[34px] px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium"
                              >
                                {srv.enabled === false ? 'Enable' : 'Disable'}
                              </button>
                              <DeleteButton
                                variant="icon"
                                size="sm"
                                ariaLabel={`Delete ${srv.name}`}
                                onConfirm={() => onDeleteMcpServer(srv.id)}
                              />
                            </div>
                          </div>

                          {srv.tools && srv.tools.length > 0 && (
                            <div className="pt-2 border-t border-border/60 flex flex-wrap gap-1.5">
                              {srv.tools.slice(0, 14).map((t) => (
                                <span
                                  key={t.id}
                                  className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-muted text-foreground/80"
                                  title={t.description}
                                >
                                  {t.command}
                                </span>
                              ))}
                              {srv.tools.length > 14 && (
                                <span className="text-[11px] text-muted-foreground px-1.5 py-0.5">
                                  +{srv.tools.length - 14} more
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Built-in Workspace Capabilities */}
              <section className="space-y-3">
                <h2 className="text-sm font-semibold">Workspace Capabilities</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {WORKSPACE_CONNECTORS.map((ws) => (
                    <div key={ws.id} className="rounded-2xl border border-border bg-card p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">{ws.name}</h3>
                        <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-muted text-muted-foreground">
                          {ws.badge}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{ws.description}</p>
                      <p className="text-[11px] text-foreground/75 pt-1">{ws.capability}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}
      </div>

      {/* ================= CREATE AGENT MODAL (Adaptive Bottom Sheet on Mobile) ================= */}
      {isCreateModalOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setIsCreateModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[92dvh] sm:max-h-[90dvh] rounded-t-3xl sm:rounded-2xl border-t sm:border border-border bg-card shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile drag indicator */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
              <span className="w-10 h-1 rounded-full bg-muted-foreground/30" />
            </div>
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-border flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-semibold">Create New Agent</h2>
                <p className="text-xs text-muted-foreground truncate">
                  Define your agent's goal, system instructions, skills, and connectors.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-muted flex items-center justify-center shrink-0"
                aria-label="Close modal"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmCreateAgent}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 min-h-0 overflow-y-auto scroll-pane p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Agent Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="e.g., Release QA Engineer"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Role / Tagline
                  </label>
                  <input
                    type="text"
                    value={draftTagline}
                    onChange={(e) => setDraftTagline(e.target.value)}
                    placeholder="e.g., Automated regression testing & triage"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Goal & Success Criteria
                </label>
                <textarea
                  rows={2}
                  value={draftGoal}
                  onChange={(e) => setDraftGoal(e.target.value)}
                  placeholder="What specific objective should this agent accomplish?"
                  className="w-full rounded-xl border border-border bg-background p-3 text-sm focus:outline-none focus:ring-1 focus:ring-foreground/30"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Model
                  </label>
                  <select
                    value={draftModelId}
                    onChange={(e) => setDraftModelId(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-border bg-background text-sm"
                  >
                    {allModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.provider})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Reasoning Mode
                  </label>
                  <select
                    value={draftReasoning}
                    onChange={(e) => setDraftReasoning(e.target.value as ReasoningMode)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-border bg-background text-sm"
                  >
                    <option value="agentic">Agentic (Multi-step & Tools)</option>
                    <option value="direct">Direct</option>
                    <option value="analyst">Analyst</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  System Prompt
                </label>
                <textarea
                  rows={4}
                  value={draftSystemPrompt}
                  onChange={(e) => setDraftSystemPrompt(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background p-3 text-xs sm:text-sm font-mono focus:outline-none focus:ring-1 focus:ring-foreground/30"
                />
              </div>

              {/* Select Installed Skills */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold">Attach Skills ({draftSkillIds.length})</label>
                  {skills.length === 0 && (
                    <span className="text-[11px] text-muted-foreground">
                      Install skills in the Skills tab anytime
                    </span>
                  )}
                </div>
                {skills.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto scroll-pane">
                    {skills.map((s) => {
                      const checked = draftSkillIds.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            setDraftSkillIds((prev) =>
                              prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                            )
                          }
                          className={`text-left px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                            checked ? 'border-foreground bg-foreground/[0.05]' : 'border-border bg-background'
                          }`}
                        >
                          <span className="truncate font-medium">{s.name}</span>
                          {checked && <CheckIcon className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Select Workspace & MCP Connectors */}
              <div className="space-y-2">
                <label className="text-xs font-semibold block">Connectors & Tools</label>
                <div className="flex flex-wrap gap-1.5">
                  {WORKSPACE_CONNECTORS.map((ws) => {
                    const active = draftWorkspaceConnectors.includes(ws.id);
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() =>
                          setDraftWorkspaceConnectors((prev) =>
                            prev.includes(ws.id) ? prev.filter((id) => id !== ws.id) : [...prev, ws.id]
                          )
                        }
                        className={`min-h-[34px] px-3 rounded-lg border text-xs font-medium ${
                          active
                            ? 'border-foreground bg-foreground text-background'
                            : 'border-border bg-background text-muted-foreground'
                        }`}
                      >
                        {ws.name}
                      </button>
                    );
                  })}
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-muted-foreground pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftBindAllMcp}
                    onChange={(e) => setDraftBindAllMcp(e.target.checked)}
                    className="rounded border-border accent-foreground"
                  />
                  <span>Bind all active MCP connectors ({onlineMcpCount} online)</span>
                </label>

                {!draftBindAllMcp && mcpServers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {mcpServers.map((srv) => {
                      const active = draftMcpIds.includes(srv.id);
                      return (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() =>
                            setDraftMcpIds((prev) =>
                              prev.includes(srv.id) ? prev.filter((id) => id !== srv.id) : [...prev, srv.id]
                            )
                          }
                          className={`min-h-[32px] px-2.5 rounded-lg border text-xs ${
                            active
                              ? 'border-foreground bg-foreground text-background'
                              : 'border-border bg-background text-muted-foreground'
                          }`}
                        >
                          MCP: {srv.name}
                        </button>
                      );
                    })}
                  </div>
                )}

                {pythonTools.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {pythonTools.map((pt) => {
                      const active = draftPythonIds.includes(pt.id);
                      return (
                        <button
                          key={pt.id}
                          type="button"
                          onClick={() =>
                            setDraftPythonIds((prev) =>
                              prev.includes(pt.id) ? prev.filter((id) => id !== pt.id) : [...prev, pt.id]
                            )
                          }
                          className={`min-h-[32px] px-2.5 rounded-lg border text-xs ${
                            active
                              ? 'border-foreground bg-foreground text-background'
                              : 'border-border bg-background text-muted-foreground'
                          }`}
                        >
                          Python: {pt.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              </div>
              <div className="shrink-0 px-4 sm:px-5 py-3.5 border-t border-border bg-card flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border border-border bg-background hover:bg-muted text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[40px] px-5 rounded-xl bg-foreground text-background hover:opacity-90 text-sm font-semibold"
                >
                  Create Agent
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= SKILL INSPECTOR / EDITOR MODAL (Adaptive Bottom Sheet on Mobile) ================= */}
      {inspectingSkill && (
        <div
          className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setInspectingSkill(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[92dvh] sm:max-h-[88dvh] rounded-t-3xl sm:rounded-2xl border-t sm:border border-border bg-card shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
              <span className="w-10 h-1 rounded-full bg-muted-foreground/30" />
            </div>
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-border flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-semibold truncate">{inspectingSkill.name}</h2>
                <p className="text-xs font-mono text-muted-foreground truncate">
                  {inspectingSkill.command} · {inspectingSkill.source}
                  {inspectingSkill.sourceRepo ? ` · ${inspectingSkill.sourceRepo}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectingSkill(null)}
                className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-muted flex items-center justify-center shrink-0"
                aria-label="Close skill inspector"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto scroll-pane p-4 sm:p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={editSkillDescription}
                  onChange={(e) => setEditSkillDescription(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-border bg-background text-sm"
                />
              </div>

              {inspectingSkill.bundledFiles && inspectingSkill.bundledFiles.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Bundled Package Files ({inspectingSkill.bundledFiles.length})
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {inspectingSkill.bundledFiles.map((f) => (
                      <span key={f} className="text-[11px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground">
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  SKILL.md Instructions
                </label>
                <textarea
                  rows={12}
                  value={editSkillInstructions}
                  onChange={(e) => setEditSkillInstructions(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background p-3 text-xs font-mono leading-relaxed"
                />
              </div>
            </div>

            <div className="shrink-0 px-4 sm:px-5 py-3.5 border-t border-border bg-card flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleExportSkillMd(inspectingSkill)}
                className="min-h-[40px] px-3 rounded-xl border border-border bg-background hover:bg-muted text-xs font-medium inline-flex items-center gap-1.5"
              >
                <DownloadIcon className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setInspectingSkill(null)}
                  className="min-h-[40px] px-3.5 rounded-xl border border-border bg-background hover:bg-muted text-xs font-medium"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSkill(inspectingSkill.id, {
                      description: editSkillDescription.trim() || inspectingSkill.description,
                      instructions: editSkillInstructions,
                    });
                    setInspectingSkill(null);
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-foreground text-background text-xs font-semibold"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
