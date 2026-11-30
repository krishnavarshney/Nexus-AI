import { useState, useEffect, useCallback, useMemo } from 'react';
import { type AgentSkill, type CustomAgent, type OrchestrationHarness } from '../types';
import { STARTER_AGENTS, STARTER_HARNESSES, parseSkillMarkdown } from '../data/agentFramework';
import { useToast } from '../contexts/AppContexts';

const SKILLS_STORAGE_KEY = 'nexus_agent_skills_v2';
const AGENTS_STORAGE_KEY = 'nexus_custom_agents_v2';
const ACTIVE_AGENT_STORAGE_KEY = 'nexus_active_agent_id_v2';
const HARNESSES_STORAGE_KEY = 'nexus_orchestration_harnesses_v1';
const ACTIVE_HARNESS_STORAGE_KEY = 'nexus_active_orchestrator_id_v1';

const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function loadStoredSkills(): AgentSkill[] {
  try {
    const raw = localStorage.getItem(SKILLS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s: any) => s && typeof s.id === 'string' && typeof s.name === 'string');
  } catch {
    return [];
  }
}

function loadStoredAgents(): CustomAgent[] {
  try {
    const raw = localStorage.getItem(AGENTS_STORAGE_KEY);
    if (!raw) return STARTER_AGENTS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return STARTER_AGENTS;
    return parsed.map((a: any) => ({
      ...a,
      goal: typeof a.goal === 'string' ? a.goal : a.description || '',
    }));
  } catch {
    return STARTER_AGENTS;
  }
}

function loadStoredHarnesses(): OrchestrationHarness[] {
  try {
    const raw = localStorage.getItem(HARNESSES_STORAGE_KEY);
    if (!raw) return STARTER_HARNESSES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return STARTER_HARNESSES;
    return parsed.filter((h: any) => h && typeof h.id === 'string' && typeof h.name === 'string');
  } catch {
    return STARTER_HARNESSES;
  }
}

export const useAgents = () => {
  const { showToast } = useToast();

  const [skills, setSkills] = useState<AgentSkill[]>(loadStoredSkills);
  const [agents, setAgents] = useState<CustomAgent[]>(loadStoredAgents);
  const [activeAgentId, setActiveAgentId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_AGENT_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  });

  const [harnesses, setHarnesses] = useState<OrchestrationHarness[]>(loadStoredHarnesses);
  const [activeOrchestratorId, setActiveOrchestratorId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_HARNESS_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SKILLS_STORAGE_KEY, JSON.stringify(skills));
    } catch (err) {
      console.error('Failed to persist skills:', err);
    }
  }, [skills]);

  useEffect(() => {
    try {
      localStorage.setItem(AGENTS_STORAGE_KEY, JSON.stringify(agents));
    } catch (err) {
      console.error('Failed to persist agents:', err);
    }
  }, [agents]);

  useEffect(() => {
    try {
      if (activeAgentId) localStorage.setItem(ACTIVE_AGENT_STORAGE_KEY, activeAgentId);
      else localStorage.removeItem(ACTIVE_AGENT_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, [activeAgentId]);

  useEffect(() => {
    try {
      localStorage.setItem(HARNESSES_STORAGE_KEY, JSON.stringify(harnesses));
    } catch (err) {
      console.error('Failed to persist orchestration harnesses:', err);
    }
  }, [harnesses]);

  useEffect(() => {
    try {
      if (activeOrchestratorId) localStorage.setItem(ACTIVE_HARNESS_STORAGE_KEY, activeOrchestratorId);
      else localStorage.removeItem(ACTIVE_HARNESS_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, [activeOrchestratorId]);

  const activeOrchestrator = useMemo(
    () => harnesses.find((h) => h.id === activeOrchestratorId) || null,
    [harnesses, activeOrchestratorId]
  );

  // --- SKILLS ---
  const installSkills = useCallback(
    (
      incoming: Array<Omit<AgentSkill, 'id' | 'installedAt'>>,
      options?: { equipToAgentId?: string | null; silent?: boolean }
    ): AgentSkill[] => {
      if (incoming.length === 0) return [];

      const now = Date.now();
      const installedRecords: AgentSkill[] = [];

      setSkills((prev) => {
        const next = [...prev];
        for (const item of incoming) {
          const existingIdx = next.findIndex(
            (s) =>
              s.slug === item.slug &&
              (s.sourceRepo || '') === (item.sourceRepo || '')
          );
          if (existingIdx !== -1) {
            const updated: AgentSkill = {
              ...next[existingIdx],
              ...item,
              id: next[existingIdx].id,
              installedAt: now,
              enabled: true,
            };
            next[existingIdx] = updated;
            installedRecords.push(updated);
          } else {
            const created: AgentSkill = {
              ...item,
              id: makeId('skill'),
              installedAt: now,
            };
            next.unshift(created);
            installedRecords.push(created);
          }
        }
        return next;
      });

      if (options?.equipToAgentId && installedRecords.length > 0) {
        const targetId = options.equipToAgentId;
        const newIds = installedRecords.map((s) => s.id);
        setAgents((prev) =>
          prev.map((a) => {
            if (a.id !== targetId) return a;
            const merged = Array.from(new Set([...a.skillIds, ...newIds]));
            return { ...a, skillIds: merged, updatedAt: Date.now() };
          })
        );
      }

      if (!options?.silent) {
        const label =
          installedRecords.length === 1
            ? `Installed skill "${installedRecords[0].name}"`
            : `Installed ${installedRecords.length} skills`;
        showToast({ message: label, type: 'success' });
      }

      return installedRecords;
    },
    [showToast]
  );

  const createSkill = useCallback(
    (skill: Omit<AgentSkill, 'id' | 'installedAt'>, equipToAgentId?: string | null): AgentSkill => {
      const [created] = installSkills([skill], { equipToAgentId });
      return created;
    },
    [installSkills]
  );

  const importSkillMarkdown = useCallback(
    (rawMarkdown: string, equipToAgentId?: string | null): AgentSkill => {
      const parsed = parseSkillMarkdown(rawMarkdown, { source: 'file' });
      const [created] = installSkills([parsed], { equipToAgentId });
      return created;
    },
    [installSkills]
  );

  const updateSkill = useCallback(
    (id: string, updates: Partial<AgentSkill>) => {
      setSkills((prev) => prev.map((s) => (s.id === id ? { ...s, ...updates } : s)));
      showToast({ message: 'Skill updated.', type: 'success' });
    },
    [showToast]
  );

  const toggleSkillEnabled = useCallback((id: string) => {
    setSkills((prev) => prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));
  }, []);

  const deleteSkill = useCallback(
    (id: string) => {
      setSkills((prev) => prev.filter((s) => s.id !== id));
      setAgents((prev) =>
        prev.map((a) => ({
          ...a,
          skillIds: a.skillIds.filter((sid) => sid !== id),
        }))
      );
      setHarnesses((prev) =>
        prev.map((h) => ({
          ...h,
          attachedSkillIds: h.attachedSkillIds.filter((sid) => sid !== id),
        }))
      );
      showToast({ message: 'Skill removed.', type: 'info' });
    },
    [showToast]
  );

  // --- AGENTS ---
  const createAgent = useCallback(
    (draft: Omit<CustomAgent, 'id' | 'createdAt' | 'updatedAt'>): CustomAgent => {
      const now = Date.now();
      const created: CustomAgent = {
        ...draft,
        id: makeId('agent'),
        isBuiltin: false,
        createdAt: now,
        updatedAt: now,
      };
      setAgents((prev) => [created, ...prev]);
      showToast({ message: `Created agent "${created.name}".`, type: 'success' });
      return created;
    },
    [showToast]
  );

  const updateAgent = useCallback((id: string, updates: Partial<CustomAgent>) => {
    setAgents((prev) =>
      prev.map((a) => (a.id === id ? { ...a, ...updates, updatedAt: Date.now() } : a))
    );
  }, []);

  const duplicateAgent = useCallback(
    (id: string): CustomAgent | null => {
      const source = agents.find((a) => a.id === id);
      if (!source) return null;
      const now = Date.now();
      const copy: CustomAgent = {
        ...JSON.parse(JSON.stringify(source)),
        id: makeId('agent'),
        name: `${source.name} (Copy)`,
        isBuiltin: false,
        createdAt: now,
        updatedAt: now,
      };
      setAgents((prev) => [copy, ...prev]);
      showToast({ message: `Duplicated "${source.name}".`, type: 'success' });
      return copy;
    },
    [agents, showToast]
  );

  const deleteAgent = useCallback(
    (id: string) => {
      setAgents((prev) => prev.filter((a) => a.id !== id));
      if (activeAgentId === id) setActiveAgentId(null);
      showToast({ message: 'Agent deleted.', type: 'info' });
    },
    [activeAgentId, showToast]
  );

  // --- ORCHESTRATION HARNESSES ---
  const createHarness = useCallback(
    (draft: Omit<OrchestrationHarness, 'id' | 'createdAt' | 'updatedAt'>): OrchestrationHarness => {
      const now = Date.now();
      const created: OrchestrationHarness = {
        ...draft,
        id: makeId('harness'),
        isBuiltin: false,
        createdAt: now,
        updatedAt: now,
      };
      setHarnesses((prev) => [created, ...prev]);
      showToast({ message: `Created orchestration harness "${created.name}".`, type: 'success' });
      return created;
    },
    [showToast]
  );

  const updateHarness = useCallback((id: string, updates: Partial<OrchestrationHarness>) => {
    setHarnesses((prev) =>
      prev.map((h) => (h.id === id ? { ...h, ...updates, updatedAt: Date.now() } : h))
    );
  }, []);

  const duplicateHarness = useCallback(
    (id: string): OrchestrationHarness | null => {
      const source = harnesses.find((h) => h.id === id);
      if (!source) return null;
      const now = Date.now();
      const copy: OrchestrationHarness = {
        ...JSON.parse(JSON.stringify(source)),
        id: makeId('harness'),
        name: `${source.name} (Copy)`,
        isBuiltin: false,
        createdAt: now,
        updatedAt: now,
      };
      setHarnesses((prev) => [copy, ...prev]);
      showToast({ message: `Duplicated "${source.name}".`, type: 'success' });
      return copy;
    },
    [harnesses, showToast]
  );

  const deleteHarness = useCallback(
    (id: string) => {
      setHarnesses((prev) => prev.filter((h) => h.id !== id));
      if (activeOrchestratorId === id) setActiveOrchestratorId(null);
      showToast({ message: 'Orchestration harness deleted.', type: 'info' });
    },
    [activeOrchestratorId, showToast]
  );

  return {
    skills,
    agents,
    activeAgentId,
    setActiveAgentId,
    harnesses,
    activeOrchestratorId,
    activeOrchestrator,
    setActiveOrchestratorId,
    installSkills,
    createSkill,
    importSkillMarkdown,
    updateSkill,
    toggleSkillEnabled,
    deleteSkill,
    createAgent,
    updateAgent,
    duplicateAgent,
    deleteAgent,
    createHarness,
    updateHarness,
    duplicateHarness,
    deleteHarness,
  };
};
