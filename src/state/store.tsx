/**
 * THE SYSTEM — the app store.
 *
 * The store owns IO and dispatch. The engine stays pure: every action is a
 * pure function over the world state.
 *
 * Two rules keep the store honest:
 *
 * 1. The actions never close over a render. They read the live world, the
 *    live memory and the live provider settings through refs, so an action
 *    always acts on what the user can see right now, not on what was true
 *    when the action list was built.
 * 2. An expensive action runs once. A planning call is serialised behind a
 *    single in-flight promise, so two taps never buy two model calls.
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
import { planNextDay, runWeeklyReview, type PlannerResult } from '../ai/planner';
import type { DebriefInput, Plan, Quest, WeeklyReviewOutput } from '../engine/types';
import type { Rng } from '../engine/economy';
import {
  acceptInterrupt,
  activatePlan,
  answerQuestion,
  applyWeeklyReview,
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
  skipQuestion,
  startQuest,
  useTwoMinuteVersion,
  setMode,
  setPersona,
  updateProfile,
  updateSettings,
  type MarketPurchaseResult,
  type WorldState,
} from '../engine/world';
import { buildStarterPlan } from '../engine/starterPlan';
import { dateKey, daysBetween } from '../engine/timers';
import { journalDay, journalReview } from '../memory/journal';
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
    skipQuestion: (cardId: string) => void;
    closeDay: (date: string, debrief: DebriefInput | undefined) => Promise<void>;
    pullGate: (rng?: Rng) => boolean;
    buyMarketItem: (itemId: string) => MarketPurchaseResult;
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

  // The live values. The actions read these, never a render's closure.
  //
  // The world mirror is updated synchronously inside `update`, so two actions
  // in the same tick build on each other and an action always sees the
  // newest world rather than the last rendered one.
  const stateRef = useRef(state);
  const memoryRef = useRef(memory);
  const providerRef = useRef(provider);
  // The single in-flight planning call.
  const planRequestRef = useRef<Promise<void> | null>(null);
  // How many digests are already written down.
  const journaledRef = useRef(0);
  // The weekly review runs once at a time.
  const reviewingRef = useRef(false);

  // The mirrors are advanced inside `update`, `setMemory` and `setProvider`
  // and during hydration, so no effect needs to copy the rendered values
  // back. Copying them here would undo an update that landed between the
  // render and the effect.

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [bundle, providerSettings] = await Promise.all([loadWorld(), loadProviderSettings()]);
      if (cancelled) return;
      if (bundle) {
        // The mirrors are advanced with the rendered values, so an action
        // fired before the first effect runs still sees the loaded world.
        stateRef.current = bundle.world;
        memoryRef.current = bundle.memory;
        setState(bundle.world);
        setMemoryState(bundle.memory);
      }
      providerRef.current = providerSettings;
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

  /**
   * Apply an updater to the world.
   *
   * The updater runs against the synchronous mirror, not against the last
   * rendered state, and the mirror is advanced before the render. Two calls
   * in one tick therefore compose, and a caller can read the result of its
   * own action without waiting for a render.
   */
  const update = useCallback((updater: (state: WorldState) => WorldState) => {
    const next = updater(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, []);

  /**
   * Apply an updater to the memory files. The mirror is advanced
   * synchronously so a planning call that follows in the same tick reads the
   * notes that were just written.
   */
  const setMemory = useCallback((updater: (files: MemoryFile[]) => MemoryFile[]) => {
    const next = updater(memoryRef.current);
    memoryRef.current = next;
    setMemoryState(next);
  }, []);

  const setProvider = useCallback((settings: ProviderSettings) => {
    providerRef.current = settings;
    setProviderState(settings);
    void saveProviderSettings(settings);
  }, []);

  // The world writes down what it saw, so the planner reads it back.
  useEffect(() => {
    if (!ready) return;
    const latest = state.history[state.history.length - 1];
    if (!latest) return;
    if (journaledRef.current >= state.history.length) return;
    journaledRef.current = state.history.length;
    setMemory((files) => journalDay(files, latest));
  }, [state.history, ready]);

  // The weekly review (plan.md 10.6). A longer model session that rewrites
  // the patterns and the needs map.
  useEffect(() => {
    if (!ready) return;
    if (!providerRef.current.apiKey) return;
    if (reviewingRef.current) return;
    if (state.history.length < 7) return;

    const today = dateKey(new Date());
    const daysSinceReview = state.lastReviewAt
      ? daysBetween(state.lastReviewAt, today)
      : state.history.length;
    if (daysSinceReview < 7) return;

    reviewingRef.current = true;
    void (async () => {
      try {
        const result = await runWeeklyReview({
          state: stateRef.current,
          settings: providerRef.current,
          daysSinceReview,
        });
        if (result.ok && result.output) {
          const output = result.output as unknown as WeeklyReviewOutput;
          update((previous) => applyWeeklyReview(previous, output, today));
          setMemory((files) => journalReview(files, output));
          return;
        }
        update((previous) => ({ ...previous, lastReviewAt: today }));
      } catch {
        update((previous) => ({ ...previous, lastReviewAt: today }));
      } finally {
        reviewingRef.current = false;
      }
    })();
  }, [state.history, state.lastReviewAt, ready, update]);

  const actions = useMemo<StoreValue['actions']>(() => {
    const now = () => Date.now();

    /**
     * Ask the model for a plan. One call at a time: a second caller waits
     * for the first and shares its result.
     */
    const requestPlan = async (date: string, daysMissed = 0): Promise<void> => {
      // A plan for that day already exists. One model call per day.
      if (stateRef.current.plans[date]) return;

      const inFlight = planRequestRef.current;
      if (inFlight) {
        await inFlight;
        return;
      }

      const run = (async () => {
        setPlanning(true);
        update((previous) => ({ ...previous, planning: true }));
        try {
          // The world as it is right now, not as it was when this action
          // list was built.
          const current = stateRef.current;
          const result = await planNextDay({
            state: current,
            settings: providerRef.current,
            date,
            daysMissed,
            digest: current.history[current.history.length - 1],
            memory: { files: memoryRef.current, notes: [] },
          });
          setLastPlanResult(result);

          let plan = result.plan;
          if (!plan) {
            // The model is unreachable. The world never goes dark: the
            // starter plan runs the day.
            plan = buildStarterPlan({
              date,
              goals: current.profile.goals,
              persona: current.profile.persona,
              mode: current.profile.mode,
            });
          }

          update((previous) => {
            // A plan that already landed for the day is never overwritten.
            if (previous.plans[date]) return { ...previous, planning: false };
            const activated = activatePlan(previous, plan as Plan, now());
            return { ...activated, usingFallback: !result.plan };
          });
        } catch {
          // The provider threw. The starter plan keeps the day running.
          const current = stateRef.current;
          const starter = buildStarterPlan({
            date,
            goals: current.profile.goals,
            persona: current.profile.persona,
            mode: current.profile.mode,
          });
          update((previous) =>
            previous.plans[date]
              ? { ...previous, planning: false }
              : { ...activatePlan(previous, starter, now()), planning: false, usingFallback: true },
          );
        } finally {
          setPlanning(false);
        }
      })();

      planRequestRef.current = run;
      try {
        await run;
      } finally {
        if (planRequestRef.current === run) planRequestRef.current = null;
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
      skipQuestion: (cardId) => update((previous) => skipQuestion(previous, cardId)),
      closeDay: async (date, debrief) => {
        // The shared signals are read at the moment the day closes, and only
        // if the user turned them on. The settings are the live ones: an
        // opt-out that was just tapped must not collect anything.
        const current = stateRef.current;
        const settings = current.settings;
        const daysMissed = current.missedTally?.dates.length ?? 0;
        const usage = await collectUsageDigest(date, settings.sharedUsage);
        const health = await collectHealthDigest(settings.sharedHealth);
        update((previous) => closeDay(previous, date, debrief, now(), { usage, health, daysMissed }).state);
      },
      pullGate: (rng) => {
        // The result is computed from the live world, not from a setState
        // updater: React may run an updater later, or twice, so a value
        // captured from one is not dependable.
        const current = stateRef.current;
        const next = pullGate(current, rng);
        if (next === current) return false;
        update(() => next);
        return true;
      },
      buyMarketItem: (itemId) => {
        const current = stateRef.current;
        const result = buyMarketItem(current, itemId, now());
        if (result.state !== current) update(() => result.state);
        return result;
      },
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
        if (stateRef.current.plans[today]) return;
        if (providerRef.current.apiKey) {
          await requestPlan(today);
          return;
        }
        // No provider configured: the starter plan keeps the day running.
        const current = stateRef.current;
        const starter = buildStarterPlan({
          date: today,
          goals: current.profile.goals,
          persona: current.profile.persona,
          mode: current.profile.mode,
        });
        update((previous) => activatePlan(previous, starter, now()));
      },
      expireOverdue: () => update((previous) => expireQuests(previous, now())),
    };
  }, [update]);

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

export { markMissedDays };
