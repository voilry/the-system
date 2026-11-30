/**
 * THE SYSTEM — the app store.
 *
 * The store owns IO and dispatch. The engine stays pure: every action is a
 * pure function over the world state.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { ProviderSettings } from '../ai/client';
import { planNextDay, type PlannerResult } from '../ai/planner';
import type { DebriefInput, Plan, Quest } from '../engine/types';
import type { Rng } from '../engine/economy';
import {
  acceptInterrupt,
  activatePlan,
  answerQuestion,
  closeDay,
  completeQuest,
  createWorld,
  declineInterrupt,
  declineQuest,
  evaluateSealedEvents,
  expireQuests,
  markMissedDays,
  partialQuest,
  pullGate,
  buyMarketItem,
  acceptQuest,
  startQuest,
  useTwoMinuteVersion,
  setMode,
  setPersona,
  updateProfile,
  updateSettings,
  type WorldState,
} from '../engine/world';
import { buildStarterPlan } from '../engine/starterPlan';
import { dateKey } from '../engine/timers';
import { collectHealthDigest, collectUsageDigest } from '../services/signals';
import { createMemoryFiles, type MemoryFile } from '../memory/files';
import {
  DEFAULT_PROVIDER,
  loadProviderSettings,
  loadWorld,
  saveProviderSettings,
  saveWorld,
} from './persistence';

export interface StoreValue {
  state: WorldState;
  memory: MemoryFile[];
  ready: boolean;
  provider: ProviderSettings;
  /** Set while a planning call is in flight. */
  planning: boolean;
  lastPlanResult?: PlannerResult;
  update: (updater: (state: WorldState) => WorldState) => void;
  setMemory: (updater: (files: MemoryFile[]) => MemoryFile[]) => void;
  setProvider: (settings: ProviderSettings) => void;
  actions: {
    acceptQuest: (questId: string) => void;
    startQuest: (questId: string) => void;
    completeQuest: (questId: string, rng?: Rng) => void;
    partialQuest: (questId: string) => void;
    declineQuest: (questId: string) => void;
    useTwoMinuteVersion: (questId: string) => void;
    acceptInterrupt: (interruptId: string) => void;
    declineInterrupt: (interruptId: string) => void;
    answerQuestion: (cardId: string, answer: string | string[] | number | Record<string, number>) => void;
    closeDay: (date: string, debrief: DebriefInput | undefined) => Promise<void>;
    pullGate: (rng?: Rng) => void;
    buyMarketItem: (itemId: string) => void;
    setMode: (mode: WorldState['profile']['mode']) => void;
    setPersona: (persona: WorldState['profile']['persona']) => void;
    updateSettings: (patch: Partial<WorldState['settings']>) => void;
    updateProfile: (patch: Partial<WorldState['profile']>) => void;
    activatePlan: (plan: Plan) => void;
    requestPlan: (date: string, daysMissed?: number) => Promise<void>;
    /** Make sure today has a plan. Falls back to the starter plan. */
    ensureTodayPlan: () => Promise<void>;
    /** Expire quests whose timer ran out. */
    expireOverdue: () => void;
  };
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [state, setState] = useState<WorldState>(() => createWorld());
  const [memory, setMemoryState] = useState<MemoryFile[]>(() => createMemoryFiles(Date.now()));
  const [provider, setProviderState] = useState<ProviderSettings>(DEFAULT_PROVIDER);
  const [ready, setReady] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [lastPlanResult, setLastPlanResult] = useState<PlannerResult | undefined>();
  const hydrated = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [bundle, providerSettings] = await Promise.all([loadWorld(), loadProviderSettings()]);
      if (cancelled) return;
      if (bundle) {
        setState(bundle.world);
        setMemoryState(bundle.memory);
      }
      setProviderState(providerSettings);
      hydrated.current = true;
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist on change, but only after hydration.
  useEffect(() => {
    if (!ready) return;
    const handle = setTimeout(() => {
      void saveWorld(state, memory);
    }, 400);
    return () => clearTimeout(handle);
  }, [state, memory, ready]);

  const update = useCallback((updater: (state: WorldState) => WorldState) => {
    setState((previous) => updater(previous));
  }, []);

  const setMemory = useCallback((updater: (files: MemoryFile[]) => MemoryFile[]) => {
    setMemoryState((previous) => updater(previous));
  }, []);

  const setProvider = useCallback((settings: ProviderSettings) => {
    setProviderState(settings);
    void saveProviderSettings(settings);
  }, []);

  const actions = useMemo<StoreValue['actions']>(() => {
    const now = () => Date.now();

    const requestPlan = async (date: string, daysMissed = 0) => {
      setPlanning(true);
      update((previous) => ({ ...previous, planning: true }));
      try {
        const result = await planNextDay({
          state,
          settings: provider,
          date,
          daysMissed,
          digest: state.history[state.history.length - 1],
          memory: { files: memory, notes: [] },
        });
        setLastPlanResult(result);
        if (result.plan) {
          update((previous) => activatePlan(previous, result.plan as Plan, now()));
        } else {
          update((previous) => ({ ...previous, planning: false, usingFallback: true }));
        }
      } catch {
        update((previous) => ({ ...previous, planning: false }));
      } finally {
        setPlanning(false);
      }
    };

    return {
      acceptQuest: (questId) => update((previous) => acceptQuest(previous, questId, now())),
      startQuest: (questId) => update((previous) => startQuest(previous, questId, now())),
      completeQuest: (questId, rng) => update((previous) => completeQuest(previous, questId, now(), rng)),
      partialQuest: (questId) => update((previous) => partialQuest(previous, questId, now())),
      declineQuest: (questId) => update((previous) => declineQuest(previous, questId, now())),
      useTwoMinuteVersion: (questId) => update((previous) => useTwoMinuteVersion(previous, questId, now())),
      acceptInterrupt: (interruptId) => update((previous) => acceptInterrupt(previous, interruptId, now())),
      declineInterrupt: (interruptId) => update((previous) => declineInterrupt(previous, interruptId, now())),
      answerQuestion: (cardId, answer) => update((previous) => answerQuestion(previous, cardId, answer, now())),
      closeDay: async (date, debrief) => {
        // The shared signals are read at the moment the day closes, and only
        // if the user turned them on.
        const usage = await collectUsageDigest(date, state.settings.sharedUsage);
        const health = await collectHealthDigest(state.settings.sharedHealth);
        update((previous) => closeDay(previous, date, debrief, now(), { usage, health }).state);
      },
      pullGate: (rng) => update((previous) => pullGate(previous, rng)),
      buyMarketItem: (itemId) => update((previous) => buyMarketItem(previous, itemId)),
      setMode: (mode) =>
        update((previous) => {
          const key = dateKey(new Date(now()));
          return setMode(previous, mode, key);
        }),
      setPersona: (persona) => update((previous) => setPersona(previous, persona)),
      updateSettings: (patch) => update((previous) => updateSettings(previous, patch)),
      updateProfile: (patch) => update((previous) => updateProfile(previous, patch)),
      activatePlan: (plan) => update((previous) => activatePlan(previous, plan, now())),
      requestPlan,
      ensureTodayPlan: async () => {
        const today = dateKey(new Date(now()));
        if (state.plans[today]) return;
        if (provider.apiKey) {
          await requestPlan(today);
          return;
        }
        // No provider configured: the starter plan keeps the day running.
        const starter = buildStarterPlan({
          date: today,
          goals: state.profile.goals,
          persona: state.profile.persona,
          mode: state.profile.mode,
        });
        update((previous) => activatePlan(previous, starter, now()));
      },
      expireOverdue: () => update((previous) => expireQuests(previous, now())),
    };
  }, [update, provider, state, memory]);

  const value = useMemo<StoreValue>(
    () => ({ state, memory, ready, provider, planning, lastPlanResult, update, setMemory, setProvider, actions }),
    [state, memory, ready, provider, planning, lastPlanResult, update, setMemory, setProvider, actions],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore must be used inside StoreProvider');
  return value;
}

/**
 * A hook that evaluates sealed events and expires quests on an interval.
 * The stage runs constantly, offline, without any model call.
 */
export function useDayTick(onEvent?: (state: WorldState) => void): void {
  const { update, state } = useStore();

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      update((previous) => {
        const expired = previous.questRuntimes;
        void expired;
        const next = evaluateSealedEvents(previous, {
          now,
          scrollMinutes: 0,
          completions: Object.values(previous.questRuntimes).filter(
            (runtime) => runtime.state === 'completed',
          ).length,
          streak: previous.economy.streak,
        });
        return next;
      });
      onEvent?.(state);
    };
    const handle = setInterval(tick, 30_000);
    return () => clearInterval(handle);
  }, [update, state, onEvent]);
}

export { markMissedDays };
