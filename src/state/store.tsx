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
import { AppState } from 'react-native';

import type { ProviderSettings } from '../domain/settings';
import { AIError, providerReady } from '../ai/client';
import { planNextDay, runWeeklyReview, type PlannerResult } from '../ai/planner';
import type { DebriefInput, Plan, Rank } from '../engine/types';
import type { Rng } from '../engine/economy';
import { rankIndex } from '../engine/economy';
import { DAY_BUDGET_LIMITS, type LiveBudget } from '../engine/budgets';
import { runAwakening } from '../ai/awakening';
import { memoryTools } from '../memory/tools';
import { reviewMemory } from '../memory/review';
import {
  acceptInterrupt,
  activatePlan,
  amendPlan,
  applyAwakening,
  applySignalGrants,
  applyWeeklyReview,
  budgetUsed,
  closeDay,
  completeQuest,
  createWorld,
  dayBudgetLeft,
  declineInterrupt,
  declineQuest,
  expireQuests,
  modeChangeAllowed,
  noteSignal,
  noteUsage,
  partialQuest,
  pullGate,
  buyMarketItem,
  acceptQuest,
  classChangeGate,
  classIdOf,
  skipQuestion,
  spendDayBudget,
  startQuest,
  useTwoMinuteVersion,
  setMode,
  setPersona,
  updateProfile,
  rewriteLetter,
  forgetProfileLine,
  profileGoals,
  updateSettings,
  usageFactsFrom,
  type MarketPurchaseResult,
  type ModeChangeResult,
  type ProfileLineKind,
  type WorldState,
} from '../engine/world';
import { buildStarterPlan } from '../engine/starterPlan';
import { countNoun } from '../engine/copy';
import { plansForWindow, replaceWaitingPlan, stagePlans } from '../engine/planBook';
import { answerLabel } from '../engine/questions';
import { dateKey, daysBetween } from '../engine/timers';
import { recordTokenSpend } from '../engine/tokens';
import { staleOpenDate, planWaits } from '../domain/selectors';
import { answerVerb, dayCanClose, overrideVerb } from '../domain/verbs';
import { canRequestPlan, canRequestReplan, planWindow } from '../domain/planning';
import { providerAfterWrite } from '../domain/settings';
import { profileRecord } from '../domain/profile';
import { worldIsPresent, type WorldReadStatus } from '../domain/hydration';
import { hasHealthPermissions, isUsageAccessGranted } from '../native';
import { journalAnswer, journalCodex, journalDay, journalLore, journalPlan, journalProfile, journalReview, journalTitles, journalWorld } from '../memory/journal';
import { setHapticsEnabled } from '../services/haptics';
import { notifyPlanReady } from '../services/notifications';
import { collectHealthDigest, collectUsageDigest } from '../services/signals';
import { createMemoryFiles, type MemoryFile } from '../memory/files';
import {
  DEFAULT_PROVIDER,
  loadProviderSettings,
  loadWorld,
  saveProviderSettings,
  saveWorld,
} from './persistence';
import { PlanQueue } from './planQueue';

/**
 * What a finished quest did to the rank.
 *
 * design.md 9 — "Boss cleared, rare or better reveal, rank up | Heavy
 * impact, then success". A rank up is a bigger event than the completion
 * that caused it, and the screen has to be able to tell them apart.
 */
export interface QuestOutcome {
  /** The rank the user is on now. */
  rank: Rank;
  /** True when the rank moved. */
  rankUp: boolean;
  /**
   * True when the clock ran out and the quest expired instead of finishing.
   *
   * The engine decides, and the screen has to know the difference: a quest
   * that expired is not a quest that was completed.
   */
  expired?: boolean;
}

export interface StoreValue {
  state: WorldState;
  memory: MemoryFile[];
  /**
   * Why the read of the world ended the way it did.
   *
   * The app opens on the world that is on the device, and this says how the
   * read went: the world was read, there was nothing to read, the save was
   * broken, the device would not answer, or the read did not come back in
   * time. The last two mean the app is running on a world that is not the
   * user's, and `ready` stays false until one is read.
   */
  loadStatus: WorldReadStatus;
  /**
   * The world is the app's to work with.
   *
   * True when the world in memory is the user's world: it was read, or
   * there was nothing to read, or the file was broken and the app started
   * fresh. False when the device would not answer: the app is running on
   * nothing, and the day machinery waits.
   */
  ready: boolean;
  provider: ProviderSettings;
  /**
   * True when the provider settings have been read.
   *
   * They live in the keystore, which is slower than the ordinary store and
   * is not needed to open the app. The Settings screen waits for this before
   * it lets the user save: a save pressed over the defaults would write an
   * empty key over a real one.
   */
  providerRead: boolean;
  /** Set while a planning call is in flight. */
  planning: boolean;
  /**
   * True when the device refused the last write.
   *
   * The app keeps running when the write fails, so the failure has to be
   * said somewhere the user looks. Nothing is being written down, and the
   * work of the session would be lost.
   */
  saveFailed: boolean;
  lastPlanResult?: PlannerResult;
  update: (updater: (state: WorldState) => WorldState) => void;
  /**
   * Set the provider settings.
   *
   * The answer says whether the device took the write. A key that was not
   * saved is not a key, and the user has to hear it from the screen that
   * asked for it.
   */
  setProvider: (settings: ProviderSettings) => Promise<boolean>;
  actions: {
    /**
     * Accept a quest.
     *
     * The answer says whether the quest was taken on. A floor the engine
     * keeps locked and a quest whose deadline has passed are both refused,
     * and the screen must not answer a tap that changed nothing.
     */
    acceptQuest: (questId: string) => boolean;
    startQuest: (questId: string) => void;
    /**
     * Finish a quest. The action answers with what happened to the rank, so
     * the screen can tell a rank up from an ordinary completion — the two
     * are felt differently (design.md 9).
     *
     * The answer is computed from the live world, not from the state the
     * screen closed over: a render can be a step behind, and a rank up that
     * is not seen is a rank up that is not felt.
     */
    completeQuest: (questId: string, rng?: Rng) => QuestOutcome | undefined;
    partialQuest: (questId: string) => QuestOutcome | undefined;
    /**
     * Put a quest down.
     *
     * The answer says whether the quest was put down. A dodge that the
     * engine refused is not a dodge, and the screen must not show the cost
     * of one that did not happen.
     */
    declineQuest: (questId: string) => boolean;
    useTwoMinuteVersion: (questId: string) => void;
    acceptInterrupt: (interruptId: string) => void;
    declineInterrupt: (interruptId: string) => void;
    answerQuestion: (cardId: string, answer: string | string[] | number | Record<string, number>) => void;
    skipQuestion: (cardId: string) => void;
    /**
     * Close the day.
     *
     * The answer says whether the day closed. A day that was already closed
     * — the worker closed it, or the tap landed twice — is not closed twice,
     * and the screen must not run a ceremony for it.
     */
    closeDay: (date: string, debrief: DebriefInput | undefined) => Promise<boolean>;
    pullGate: (rng?: Rng) => boolean;
    buyMarketItem: (itemId: string) => MarketPurchaseResult;
    /**
     * Change the mode.
     *
     * plan.md 8: a hard mode locks for seven days. The action says whether
     * the change was taken, so the screen can tell the user instead of
     * closing on a tap that did nothing.
     */
    setMode: (mode: WorldState['profile']['mode']) => ModeChangeResult;
    setPersona: (persona: WorldState['profile']['persona']) => void;
    /** plan.md 14.2 — the user overrides the rules of the day. */
    setOverride: (override: WorldState['settings']['override']) => void;
    updateSettings: (patch: Partial<WorldState['settings']>) => void;
    updateProfile: (patch: Partial<WorldState['profile']>) => void;
    /** plan.md 10.1 — the user rewrites the letter. It is read again. */
    rewriteLetter: (letter: string) => void;
    /** The user corrects one of the System's lines about them. */
    forgetProfileLine: (kind: ProfileLineKind, index: number) => void;
    requestPlan: (date: string, daysMissed?: number) => Promise<void>;
    /** Make sure today has a plan. Falls back to the starter plan. */
    ensureTodayPlan: () => Promise<void>;
    /** plan.md 6.4 — a mid-day wake. The day is rewritten. */
    requestReplan: (date: string, reason: string) => Promise<void>;
    /**
     * plan.md 10.1 — "The AI distills it into the profile and archives the
     * original." One call, after the Awakening.
     */
    runAwakening: () => Promise<void>;
    /** Expire quests whose timer ran out. */
    expireOverdue: () => void;
    /**
     * Read the world back from the device.
     *
     * The app opens on the world that is on the device. When the device does
     * not answer, the app says so and offers the one thing that can be done
     * about it: ask again. The answer says whether the world came back, so
     * the screen can keep the line up when it did not.
     */
    reloadWorld: () => Promise<boolean>;
    /**
     * Read the system permissions and turn on the signals the user agreed
     * to share.
     *
     * The permissions are granted outside the app, in the system settings.
     * The app only learns about them when it comes back to the foreground.
     * A signal the user turned off here stays off.
     */
    syncSignals: () => Promise<void>;
    /**
     * Read the shared usage digest.
     *
     * plan.md 7.3 and 14.1: the System catches the user scrolling, and code
     * compresses the usage into a digest before anything else sees it. The
     * read happens when the app comes back to the foreground, so nothing is
     * collected in the background.
     */
    syncUsage: () => Promise<void>;
  };
}

const StoreContext = createContext<StoreValue | null>(null);

/**
 * The store's clock.
 *
 * Every write the store makes is stamped with the same clock, so a day is
 * closed, a budget is spent and a plan is written against one time and not
 * two. The clock is the phone's, and it is read at the moment of the write.
 */
const now = (): number => Date.now();

export function StoreProvider({
  children,
  onWorldReady,
}: {
  children: React.ReactNode;
  /**
   * Called when the world has been read, or when the read gave up.
   *
   * The app is held on the splash screen until this fires, so the first
   * thing the user sees is the world that is on the device and not an empty
   * one that is about to be replaced.
   */
  onWorldReady?: () => void;
}): React.ReactElement {
  const [state, setState] = useState<WorldState>(() => createWorld());
  const [memory, setMemoryState] = useState<MemoryFile[]>(() => createMemoryFiles(Date.now()));
  const [provider, setProviderState] = useState<ProviderSettings>(DEFAULT_PROVIDER);
  const [ready, setReady] = useState(false);
  const [loadStatus, setLoadStatus] = useState<WorldReadStatus>('loading');
  const [providerRead, setProviderRead] = useState(false);
  const [planning, setPlanning] = useState(false);
  // True when the device refused the last write. The app keeps running, but
  // the day is not being written down, and the user has to be told.
  const [saveFailed, setSaveFailed] = useState(false);
  // How many model calls are in flight. A flag would be cleared by whichever
  // call finished first, and the app would stop showing the planning state
  // while another call was still running.
  const planningCountRef = useRef(0);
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
  // The callback the layout waits for. It is read through a ref so a new
  // function on every render cannot restart the read.
  const onWorldReadyRef = useRef(onWorldReady);
  onWorldReadyRef.current = onWorldReady;
  // The planning calls. One at a time, and one per day: a request for a day
  // that is already being written joins that call instead of queueing a
  // second one. The queue is the rule, and it lives outside the view so a
  // test can hold it.
  const planQueueRef = useRef(new PlanQueue());
  // The in-flight mid-day rewrites. They are queued, so a wake that arrives
  // while another one is running waits its turn instead of being swallowed.
  const replanRef = useRef<Promise<void> | null>(null);
  // The awakening distillation runs once. The flag keeps two callers from
  // starting two calls.
  const awakeningRef = useRef(false);
  // The weekly review runs once at a time.
  const reviewingRef = useRef(false);
  // The permission read runs once at a time. The Space and the Settings
  // screen both listen for the foreground, and they ask the same question.
  const syncRef = useRef<Promise<void> | null>(null);
  // The usage read runs once at a time, for the same reason.
  const usageRef = useRef<Promise<void> | null>(null);

  // The mirrors are advanced inside `update`, `setMemory` and `setProvider`
  // and during hydration, so no effect needs to copy the rendered values
  // back. Copying them here would undo an update that landed between the
  // render and the effect.

  /**
   * The two reads are apart.
   *
   * The world is the user's history and the app cannot open without it: a
   * screen that renders against an empty world shows "Nothing scheduled." and
   * a Core in its resting shape, and then the real world arrives and the
   * screen changes under the user's eyes. An action taken in that window —
   * a pull from the Gate — is made against the empty world and is thrown
   * away when the real one lands.
   *
   * The provider settings live in the keystore, which is slower than the
   * ordinary store and is not needed to open the app. They are read beside
   * the world and arrive when they arrive.
   */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const providerLoad = loadProviderSettings().then((providerSettings) => {
        if (cancelled) return;
        providerRef.current = providerSettings;
        setProviderState(providerSettings);
        setProviderRead(true);
      });

      const result = await loadWorld();
      if (cancelled) return;
      if (result.bundle) {
        // The mirrors are advanced with the rendered values, so an action
        // fired before the first effect runs still sees the loaded world.
        stateRef.current = result.bundle.world;
        memoryRef.current = result.bundle.memory;
        setState(result.bundle.world);
        setMemoryState(result.bundle.memory);
      }
      setLoadStatus(result.status);
      // The day machinery runs only when the world in memory is the user's.
      // A device that would not answer leaves the app on nothing, and the
      // machinery waits for the Space to ask the device again.
      hydrated.current = worldIsPresent(result.status);
      setReady(hydrated.current);
      // The app is let go: the splash screen goes and the real world is on
      // the screen behind it.
      onWorldReadyRef.current?.();
      void providerLoad;
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist on change, but only after the world has been read.
  //
  // A world the app could not read is not written over: the file on the
  // device may be perfectly good — the device did not answer, or the answer
  // did not come back in time — and a fresh world written over it would cost
  // the user their history. The save only runs when `ready`, and `ready`
  // means the world in memory is the user's.
  useEffect(() => {
    if (!ready) return;
    const handle = setTimeout(() => {
      void saveWorld(state, memory).then((ok) => {
        // The device refused the write. The app keeps running, but nothing
        // is being written down, and the user has to be told.
        setSaveFailed(!ok);
      });
    }, 400);
    return () => clearTimeout(handle);
  }, [state, memory, ready]);

  /**
   * Write the world down when the app goes to the background.
   *
   * The save above is debounced, and a debounced save is a promise the app
   * does not always keep: the timer is still waiting when the user swipes
   * the app away, and Android can kill the process before it fires. The
   * last change of the session — a cleared quest, a closed day — is then
   * gone, and the world comes back a day behind.
   *
   * The mirrors are read, not the render: the flush writes the newest world,
   * not the one this effect was set up with.
   */
  useEffect(() => {
    if (!ready) return undefined;
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') return;
      // The same rule as the save above: a world the app could not read is
      // not written over. The effect only exists while the world is present.
      void saveWorld(stateRef.current, memoryRef.current).then((ok) => {
        setSaveFailed(!ok);
      });
    });
    return () => subscription.remove();
  }, [ready]);

  /**
   * Apply an updater to the world.
   *
   * The updater runs against the synchronous mirror, not against the last
   * rendered state, and the mirror is advanced before the render. Two calls
   * in one tick therefore compose, and a caller can read the result of its
   * own action without waiting for a render.
   *
   * A write before the world has been read is refused. The world that is in
   * memory is then the empty one, and the write would be thrown away when
   * the real world lands — or worse, it would be written over the user's
   * history. Nothing may be written until the read has ended.
   */
  const update = useCallback((updater: (state: WorldState) => WorldState) => {
    if (!hydrated.current) return;
    const next = updater(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, []);

  /**
   * Put a world that has already been computed.
   *
   * The answer says whether the world was written. An action that returns
   * "done" has to be able to say no: a quest that was not accepted is not
   * accepted, and a day that was not closed is not closed.
   */
  const commit = useCallback((next: WorldState): boolean => {
    if (!hydrated.current) return false;
    stateRef.current = next;
    setState(next);
    return true;
  }, []);

  /**
   * The planning state is a count, not a flag. Two calls can be in flight —
   * the nightly plan and a mid-day rewrite — and the state stays true until
   * the last one finishes.
   *
   * The flag belongs to the app and not to the world: "a call is in flight"
   * is true only while this process is alive, and the world is the user's
   * history. It used to be written into the world as well, which meant a
   * planning call rewrote the user's saved file twice to say that the app
   * was busy, and the migration had to reset the flag every time the world
   * was read.
   */
  const beginPlanning = useCallback(() => {
    planningCountRef.current += 1;
    setPlanning(true);
  }, []);

  const endPlanning = useCallback(() => {
    planningCountRef.current = Math.max(0, planningCountRef.current - 1);
    if (planningCountRef.current > 0) return;
    setPlanning(false);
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

  /**
   * The live day, seen through the tool contract.
   *
   * plan.md 14.4: the gated tier spends against the day's budgets. The tool
   * layer and the stage share one ledger, so a gated call can never approve
   * something the engine would refuse. The store owns the write-back, so the
   * engine stays pure.
   */
  const liveBudget = useCallback(
    (): LiveBudget => ({
      spent: () => budgetUsed(stateRef.current),
      limits: () => DAY_BUDGET_LIMITS,
      spend: (kind) => {
        if (dayBudgetLeft(stateRef.current, kind) <= 0) return false;
        update((previous) => spendDayBudget(previous, kind, 1, now()));
        return true;
      },
      cooldownUntil: (id) =>
        stateRef.current.interrupts.find((entry) => entry.id === id)?.cooldownUntil,
    }),
    [update],
  );

  /**
   * Set the provider settings.
   *
   * The settings in memory must be the settings on the device. A device that
   * refused the write keeps the old ones, so the app puts the old ones back:
   * an app that keeps talking to an endpoint that will not be there after a
   * restart is worse than an app that says the write failed.
   */
  const setProvider = useCallback(async (settings: ProviderSettings): Promise<boolean> => {
    const previous = providerRef.current;
    providerRef.current = settings;
    setProviderState(settings);
    const ok = await saveProviderSettings(settings);
    const kept = providerAfterWrite(previous, settings, ok);
    providerRef.current = kept;
    setProviderState(kept);
    return ok;
  }, []);

  // The haptic setting is global: the components are decoupled from the
  // store, so the preference is mirrored into the haptic service.
  useEffect(() => {
    setHapticsEnabled(state.settings.haptics);
  }, [state.settings.haptics]);

  // The world writes down what it saw, so the planner reads it back.
  //
  // The plan's own reason goes into the decision log and the day's signals
  // go into the event log (plan.md 6.3 step 8, 12.3 and 14.1).
  useEffect(() => {
    if (!ready) return;
    const latest = state.history[state.history.length - 1];
    if (!latest) return;
    // The mark lives in the world. A counter would stop working the moment
    // the history reached its limit, and a restart would write the last day
    // down twice.
    if (state.journaledThrough === latest.date) return;
    const decision = state.plans[latest.date]?.decision;
    const signals = state.signals.filter(
      (signal) => dateKey(new Date(signal.at)) === latest.date,
    );
    update((previous) => ({ ...previous, journaledThrough: latest.date }));
    setMemory((files) => journalDay(files, latest, { decision, signals }));
  }, [state.history, state.plans, state.signals, state.journaledThrough, ready, update]);

  // The memory mirrors the live world: the schedule the user keeps and the
  // quests that are on the stage (plan.md 12.2).
  useEffect(() => {
    if (!ready) return;
    const plan = state.activePlanDate ? state.plans[state.activePlanDate] : undefined;
    setMemory((files) =>
      journalWorld(files, {
        settings: state.settings,
        mode: state.profile.mode,
        // The tool layer runs against the live day, so a gated call spends
        // the same ledger the engine spends.
        live: liveBudget(),
        ...(plan ? { plan } : {}),
      }),
    );
  }, [ready, state.settings, state.profile.mode, state.activePlanDate, state.plans, liveBudget]);

  // plan.md 6.3 step 5 and 12.3 — the profile, the stats and the needs map
  // are written down.
  //
  // The world owns the truth about the user. The files are where that truth
  // lives between the runs, and the map advertises them to the planner every
  // night. An empty page under a description is a lie the planner reads.
  useEffect(() => {
    if (!ready) return;
    setMemory((files) => journalProfile(files, profileRecord(state.profile), state.stats));
  }, [ready, state.profile, state.stats]);

  // plan.md 12.3 — the world bible holds the sets the System invented.
  //
  // The collection and the sets travel together in one file, so the file is
  // written whenever either of them changes. A set that arrived with a plan
  // is on the page before the user has won anything from it: the name, the
  // theme, the size and what it pays are the rules the next night must not
  // contradict.
  useEffect(() => {
    if (!ready) return;
    setMemory((files) => journalCodex(files, state.codex, state.codexSets, Date.now()));
  }, [ready, state.codex, state.codexSets]);

  // plan.md 12.2 — the classes and titles the user has earned belong in the
  // world bible.
  //
  // The world's own list is the truth, and this is the only writer of it: a
  // title can come from the Awakening, from a weekly review or from a set
  // the user finished, and the file says the same thing in every case.
  useEffect(() => {
    if (!ready) return;
    setMemory((files) =>
      journalTitles(
        files,
        state.titles.map((title) => ({ name: title.name, description: title.description })),
        state.profile.class
          ? { name: state.profile.class.name, description: state.profile.class.description }
          : undefined,
      ),
    );
  }, [ready, state.titles, state.profile.class]);

  // plan.md 12.3 and 13 — the lore is what the System invented: the relics
  // in the Gate, with the hint that says what each one is earned by.
  useEffect(() => {
    if (!ready) return;
    setMemory((files) => journalLore(files, state.gatePool));
  }, [ready, state.gatePool]);

  // The weekly review (plan.md 10.6). A longer model session that rewrites
  // the patterns and the needs map.
  useEffect(() => {
    if (!ready) return;
    if (!providerReady(providerRef.current)) return;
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
        // plan.md 14.1 — the review coming due is a signal, with a reason
        // for the run.
        update((previous) =>
          noteSignal(previous, 'weekly_review_due', `${countNoun(daysSinceReview, 'day')} since the last review`, Date.now()),
        );
        const result = await runWeeklyReview({
          state: stateRef.current,
          settings: providerRef.current,
          daysSinceReview,
          // The review compacts memory, so it reads the memory — but only
          // the files it needs, and only as much of them as the week can
          // carry. The whole brain went out before, raw archive included.
          memory: reviewMemory(memoryRef.current),
          // The clock, so the token budget knows which day it is spending.
          now: now(),
        });
        // plan.md 14.3 — the token budget. What the review cost is
        // written down, exactly as the night's spend is.
        if (result.spent && result.spent.totalTokens > 0) {
          update((previous) => recordTokenSpend(previous, result.spent!, new Date(now())));
        }
        if (result.ok && result.output) {
          const output = result.output;
          // plan.md 14.4 — a class change is a gated act. The gate is asked
          // before the review is applied, so a refusal is a signal the app
          // records and the user can see in the event log.
          const gate = output.class
            ? classChangeGate(stateRef.current, classIdOf(output.class), today)
            : undefined;
          update((previous) =>
            applyWeeklyReview(previous, output, today, result.dates),
          );
          if (output.class && gate && !gate.ok) {
            update((previous) =>
              noteSignal(previous, 'class_change_refused', gate.reason ?? 'The class change was refused', Date.now()),
            );
          }
          // The review rewrites the patterns and notes to self. The titles
          // and the class it awarded are the world's own list now, and the
          // mirror effect writes them down.
          setMemory((files) => journalReview(files, output));
          return;
        }
        // The review ran. The model answered, even if the answer did not fit
        // the shape, so the week is spent and the next review is a week
        // away.
        //
        // A call that never reached the model is not a review: the review
        // stays due, and the app tries again the next time it opens. One
        // dropped connection must not cost the user a week of review.
        if (result.reached) {
          update((previous) => ({ ...previous, lastReviewAt: today }));
        }
      } catch {
        // The call threw before it could answer. The review stays due.
      } finally {
        reviewingRef.current = false;
      }
    })();
  }, [state.history, state.lastReviewAt, ready, update]);

  const actions = useMemo<StoreValue['actions']>(() => {
    /**
     * plan.md 6.4 — a mid-day wake.
     *
     * The day is rewritten when something changes: the user is ill, the
     * schedule moved, or the plan itself asked for it. It is rare, it is
     * budgeted, and if the model cannot do it the day simply stays as it
     * is.
     */
    const requestReplan = async (date: string, reason: string): Promise<void> => {
      // Without a model there is no rewrite. The day stays as it is.
      if (!providerReady(providerRef.current)) return;
      // The budget is the point: mid-day wakes are the exception. The wake
      // belongs to the day that is running. The rule is asked in one place,
      // so the store and the engine cannot disagree about what is left.
      if (!canRequestReplan(stateRef.current, date, now()).ok) return;
      // The rewrites are queued. A wake that arrives while another one is
      // running waits its turn instead of being swallowed: a swallowed wake
      // would leave the day shaped for a situation the user has already left.
      const run = async (): Promise<void> => {
        // The budget is checked again here: the previous rewrite may have
        // spent it while this one was waiting its turn.
        if (!canRequestReplan(stateRef.current, date, now()).ok) return;
        // The day has not opened yet? Then the rewrite is the whole day: the
        // day is still waiting in the book, and nothing has been started.
        const waiting =
          stateRef.current.plans[date]?.state === 'validated' &&
          date === dateKey(new Date(now()));
        beginPlanning();
        try {
          const result = await planNextDay({
            state: stateRef.current,
            settings: providerRef.current,
            date,
            dates: [date],
            daysMissed: 0,
            rewrite: true,
            ...(waiting ? { rewriteWholeDay: true } : {}),
            // The override belongs to the day it was set on, and the day
            // being rewritten is the day the user is living.
            ...(date === dateKey(new Date(now()))
              ? { override: stateRef.current.settings.override }
              : {}),
            // The reason travels with the call. The model cannot see why the
            // day is being rewritten, so a rewrite without it is a rewrite
            // the model has to guess at.
            ...(reason.trim().length > 0 ? { rewriteReason: reason.trim() } : {}),
            memory: { files: memoryRef.current },
            // The clock, so the token budget knows which day it is spending.
            now: now(),
          });
          if (!result.plan) return;
          update((previous) => {
            if (waiting && previous.plans[date]?.state === 'validated') {
              // The day is still waiting in the book. The rewrite replaces
              // the plan, and the wake is spent so the day cannot be
              // rewritten for ever.
              const spent = spendDayBudget(previous, 'midDayWakes', 1, now());
              return {
                ...spent,
                midDayWakes: previous.midDayWakes + 1,
                plans: replaceWaitingPlan(previous.plans, result.plan as Plan),
              };
            }
            // The engine namespaces the rewrite by the same date, so its
            // quests cannot collide with the ones the day already holds.
            return amendPlan(previous, result.plan as Plan, now());
          });
          // plan.md 12.3 — a run ends with a handoff. The rewrite was a
          // run, so it leaves one too.
          setMemory((files) => journalPlan(files, result.plan as Plan));
        } catch {
          // The day stays as it is. Nothing is lost.
        } finally {
          endPlanning();
        }
      };

      const previous = replanRef.current ?? Promise.resolve();
      const next = previous.then(run, run);
      replanRef.current = next;
      try {
        await next;
      } finally {
        if (replanRef.current === next) replanRef.current = null;
      }
    };

    /**
     * Ask the model for a plan. One call at a time: a second caller waits
     * for the first and shares its result.
     *
     * plan.md 6.2 — the call covers one or two days, according to the user's
     * plan length. The extra day is written down and waits for its date.
     *
     * The days the model did not write are filled in by the starter plan, so
     * a two-day request always leaves two days in the book. The model wrote
     * one day and the world goes dark for a night; the code does not.
     */
    const requestPlan = async (date: string, daysMissed = 0): Promise<void> => {
      /**
       * The call itself. The guards are checked here, after the wait, so
       * they see the world as it is when the call actually starts.
       */
      const run = async (): Promise<void> => {
        // The guards, in one place: a day that already has a plan, a day
        // that is gone, and an earlier day that is still open.
        if (!canRequestPlan(stateRef.current, date, now()).ok) return;

        beginPlanning();
        try {
          // The world as it is right now, not as it was when this action
          // list was built.
          const current = stateRef.current;
          const dates = planWindow(current, date);
          // The override belongs to the day it was set on. It lasts until
          // that day closes, so it shapes the day the user is living and not
          // the one that comes after it.
          const override = date === dateKey(new Date(now())) ? current.settings.override : undefined;
          const result = await planNextDay({
            state: current,
            settings: providerRef.current,
            date,
            dates,
            daysMissed,
            digest: current.history[current.history.length - 1],
            memory: { files: memoryRef.current },
            // The clock, so the token budget knows which day it is spending.
            now: now(),
            // The override belongs to the day it was set on. It lasts until
            // that day closes, so it shapes the day the user is living and
            // not the day after it.
            ...(override ? { override } : {}),
            ...(current.planNotes && current.planNotes.length > 0 ? { notes: current.planNotes } : {}),
          });
          setLastPlanResult(result);

          // plan.md 14.3 — the token budget. What the call cost is written
          // down, so the night, the month and the Settings screen read the
          // same number and the next night knows what it has left.
          if (result.spent && result.spent.totalTokens > 0) {
            update((previous) => recordTokenSpend(previous, result.spent!, new Date(now())));
          }

          // A cancelled call is not a failed plan. The day is left exactly as
          // it is: no starter plan, no fallback, nothing written over what
          // the user already has.
          if (result.cancelled) return;

          // The model wrote some of the days and not all of them. The days
          // it did not write are filled in by the starter plan, so the book
          // holds every day the request asked for. The background worker
          // fills the gaps the same way.
          const plans = plansForWindow(
            result.plans ?? (result.plan ? [result.plan] : []),
            dates,
            {
              goals: profileGoals(current.profile),
              persona: current.profile.persona,
              mode: current.profile.mode,
              // The starter dungeon is ranked where the user stands.
              rank: current.economy.rank,
            },
            // The override belongs to the day it was set on. It lasts until
            // that day closes, so it shapes the day the user is living and
            // not the day after it.
            override ? { date, value: override } : undefined,
            // The day the model did not write says why it was not written.
            // The planner is the one that knows which of the three failures
            // it was, so it says so and the day carries it.
            result.reason,
          );

          // The plan for the day that was asked for is the one that goes
          // live; the days after it wait for their date. The order of the
          // answer does not decide the order of the book.
          const ordered = [...plans].sort((a, b) => a.date.localeCompare(b.date));
          const first = ordered.find((plan) => plan.date === date) ?? ordered[0];
          const rest = ordered.filter((plan) => plan !== first);

          // Whether the day took the plan. A day that already had one is
          // not planned twice and is not handed off twice.
          let landed = false;
          update((previous) => {
            // A plan that already landed for the day is never overwritten.
            if (previous.plans[date]) return previous;
            landed = true;
            // The notes the validator raised are written into the world: the
            // next plan is written with them, and so is the one the
            // background worker writes.
            const notes = result.notes ?? [];
            // A plan for a later day waits for its date. The day opens when
            // it arrives: opening it the night before would make the day
            // look lived in before the user has touched it, and the
            // missed-day count would be wrong.
            //
            // The plan for today waits too when the reveal is held for the
            // morning: the day opens when the user is there for it.
            if (planWaits(previous, date, now())) {
              return {
                ...previous,
                planNotes: notes,
                plans: stagePlans(previous.plans, [first as Plan, ...rest]),
              };
            }
            // The engine gives the day ids that no other day in the book
            // uses, so two days can sit side by side without sharing one
            // quest-runtime table.
            const activated = activatePlan(previous, first as Plan, now());
            // The days after the first are written down and wait for their
            // date. They are not active yet.
            return {
              ...activated,
              planNotes: notes,
              plans: stagePlans(activated.plans, rest),
            };
          });

          // plan.md 12.3 — a run ends with a handoff, so the next run starts
          // from what this one decided instead of from the whole history.
          // The line is written for every day that landed, and only when the
          // day actually took it: a day that already had a plan is not
          // planned twice and is not handed off twice. A two-day answer
          // hands off both days, so the day that waits in the book is not a
          // day the next run knows nothing about.
          for (const day of dates) {
            const plan = stateRef.current.plans[day];
            if (landed && plan) setMemory((files) => journalPlan(files, plan));
          }

          // The plan is written but held for the morning. The user gets one
          // quiet nudge so the morning is not a blank surprise. The nudge is
          // a convenience: a device that will not post it says nothing.
          if (current.settings.revealPlanAt === 'morning' && result.plan) {
            void notifyPlanReady(result.plan.focus).catch(() => undefined);
          }
        } catch (error) {
          // A cancelled call is not a failed plan either. The day stays as
          // it is.
          if (error instanceof AIError && error.cancelled) return;
          // The provider threw. The starter plan keeps the day running.
          const current = stateRef.current;
          const dates = planWindow(current, date);
          // The starter plan honours the override as well: the day the user
          // is living is lighter when they said it would be.
          const override = date === dateKey(new Date(now())) ? current.settings.override : undefined;
          const starters = dates.map((day) =>
            buildStarterPlan({
              date: day,
              goals: profileGoals(current.profile),
              persona: current.profile.persona,
              mode: current.profile.mode,
              rank: current.economy.rank,
              // The provider threw. The day says what happened.
              fallbackReason: 'unreachable',
              // The override belongs to the day it was set on: the day after
              // it is a normal day, even when the model is not there to
              // write one.
              ...(override && day === date ? { override } : {}),
            }),
          );
          const [first, ...rest] = starters;
          let landed = false;
          update((previous) => {
            if (previous.plans[date]) return previous;
            landed = true;
            // The starter plan waits too: a day that is held for the
            // morning is held for every plan, the model's or the starter's.
            if (planWaits(previous, date, now())) {
              return {
                ...previous,
                plans: stagePlans(previous.plans, [first as Plan, ...rest]),
              };
            }
            // The starter plan is activated first, and the days after it are
            // staged from the activated book — not from the old one. Staging
            // from the old book would drop the day that was just activated.
            const activated = activatePlan(previous, first as Plan, now());
            return {
              ...activated,
              plans: stagePlans(activated.plans, rest),
            };
          });
          // The starter day is a run too, and the next run has to know that
          // the day was a fallback and not the model's own plan. Every day
          // of the window is handed off, the starter ones included.
          for (const day of dates) {
            const plan = stateRef.current.plans[day];
            if (landed && plan) setMemory((files) => journalPlan(files, plan));
          }
        } finally {
          endPlanning();
        }
      };

      // The calls are serialised, not merged. A request that arrives while
      // another one is running waits its turn instead of being swallowed:
      // the day the user is about to live must never be left without a plan
      // because another call happened to be in flight. When the wait is over
      // the guards run again, so a request for a day the first call already
      // wrote costs nothing.
      //
      // A request for the day that is already being written joins that call
      // instead of queueing a second one. The tick asks for today's plan
      // every thirty seconds: with a model that is slow to answer, a queue
      // would grow faster than it drains and the app would call the model
      // forever without ever writing a day.
      try {
        await planQueueRef.current.run(date, run);
      } catch {
        // The call has its own fallback: the starter plan runs the day. A
        // request never rejects, so a caller that fires it and forgets the
        // result cannot leave an unhandled rejection behind.
      }
    };

    return {
      acceptQuest: (questId) => {
        // The answer is computed from the live world, not from a setState
        // updater: React may run an updater later, or twice, so a value
        // captured from one is not dependable.
        const current = stateRef.current;
        const next = acceptQuest(current, questId, now());
        if (next === current) return false;
        return commit(next);
      },
      startQuest: (questId) => update((previous) => startQuest(previous, questId, now())),
      completeQuest: (questId, rng) => {
        // The result is computed from the live world, not from a setState
        // updater: React may run an updater later, or twice, so a value
        // captured from one is not dependable.
        const current = stateRef.current;
        const next = completeQuest(current, questId, now(), rng);
        if (next === current) return undefined;
        if (!commit(next)) return undefined;
        return {
          rank: next.economy.rank,
          // A rank up is a rank higher, not any change: a rank that dropped
          // is a loss, and a loss is never felt as a success.
          rankUp: rankIndex(next.economy.rank) > rankIndex(current.economy.rank),
          expired: next.questRuntimes[questId]?.state === 'expired',
        };
      },
      partialQuest: (questId) => {
        const current = stateRef.current;
        const next = partialQuest(current, questId, now());
        if (next === current) return undefined;
        if (!commit(next)) return undefined;
        return {
          rank: next.economy.rank,
          rankUp: rankIndex(next.economy.rank) > rankIndex(current.economy.rank),
          expired: next.questRuntimes[questId]?.state === 'expired',
        };
      },
      declineQuest: (questId) => {
        const current = stateRef.current;
        const next = declineQuest(current, questId, now());
        if (next === current) return false;
        return commit(next);
      },
      useTwoMinuteVersion: (questId) => update((previous) => useTwoMinuteVersion(previous, questId, now())),
      acceptInterrupt: (interruptId) => update((previous) => acceptInterrupt(previous, interruptId, now())),
      declineInterrupt: (interruptId) => update((previous) => declineInterrupt(previous, interruptId, now())),
      answerQuestion: (cardId, answer) => {
        // The engine refuses a second answer to the same card: the world
        // keeps one answer, and the card that was asked is not asked again.
        // The memory is filed from the world, so a refused answer is not
        // filed either — the planner reads the memory, and a second line
        // there says the user answered twice.
        const verb = answerVerb(stateRef.current, cardId, answer, now());
        if (!commit(verb.state)) return;
        const card = verb.card;
        if (!verb.fresh || !card || verb.filed === undefined) return;
        // plan.md 7.4 — the answer is filed to the right memory location, so
        // the next plan reads what the user said. The card's hidden reason
        // says where it belongs.
        const label = answerLabel(card, verb.filed);
        setMemory((files) => journalAnswer(files, card, label, now()));
      },
      skipQuestion: (cardId) => update((previous) => skipQuestion(previous, cardId)),
      closeDay: async (date, debrief) => {
        // The day has to be there and open before the device is read. A close
        // that cannot happen must not collect anything: the signals belong to
        // a day that is closing, and a day that is already closed has had its
        // signals read on the day it closed.
        const current = stateRef.current;
        if (!dayCanClose(current, date)) return false;
        // The shared signals are read at the moment the day closes, and only
        // if the user turned them on. The settings are the live ones: an
        // opt-out that was just tapped must not collect anything.
        const settings = current.settings;
        const daysMissed = current.missedTally?.dates.length ?? 0;
        const usage = await collectUsageDigest(date, settings.sharedUsage);
        const health = await collectHealthDigest(date, settings.sharedHealth);
        // The close is computed against the live world, after the device has
        // answered: anything that landed while the digests were being read
        // is part of the day that is closing.
        let next = closeDay(stateRef.current, date, debrief, now(), { usage, health, daysMissed }).state;
        // The day is closed, or the engine refused the close. The answer is
        // what the screen tells the user: a ceremony for a day that was not
        // closed is a ceremony for nothing.
        const closed = next.days[date]?.state === 'closed';
        // plan.md 14.1 — the shared signals are events with a reason for
        // the run. The health digest was read; the day knows it.
        if (health) {
          next = noteSignal(next, 'health_data_synced', 'the health summary was read', now());
        }
        // The user's own words are a message to the System.
        const note = debrief?.note?.trim();
        if (note) {
          next = noteSignal(next, 'user_message', 'the user wrote a note', now());
        }
        if (!commit(next)) return false;
        return closed;
      },
      pullGate: (rng) => {
        // The result is computed from the live world, not from a setState
        // updater: React may run an updater later, or twice, so a value
        // captured from one is not dependable.
        const current = stateRef.current;
        const next = pullGate(current, now(), rng);
        if (next === current) return false;
        if (!commit(next)) return false;
        // plan.md 9.4 and 10.3 — what the user won is written down. The
        // codex is the user's collection and it belongs in the memory the
        // next plan reads, not only in the state the app keeps. The mirror
        // effect above writes the file when the collection changes.
        return true;
      },
      buyMarketItem: (itemId) => {
        const current = stateRef.current;
        const result = buyMarketItem(current, itemId, now());
        if (result.state !== current && !commit(result.state)) {
          // The world was not written. The answer says so: a purchase that
          // was not made is not a purchase.
          return { ok: false, state: current, error: 'The market is closed until the app has read its save.' };
        }
        // The shard exchange wins an item from the Gate, so the collection
        // grew. It is written down like any other win, by the same mirror.
        return result;
      },
      setMode: (mode) => {
        const current = stateRef.current;
        const key = dateKey(new Date(now()));
        const check = modeChangeAllowed(current, mode, key);
        if (!check.allowed) {
          return {
            ok: false,
            state: current,
            until: check.until,
            error: check.until
              ? `The mode is locked until ${check.until}. Going up is always instant.`
              : 'The mode is locked for seven days.',
          };
        }
        const next = setMode(current, mode, key);
        if (next !== current && !commit(next)) {
          return { ok: false, state: current, error: 'The mode was not changed.' };
        }
        return { ok: true, state: next };
      },
      setPersona: (persona) => update((previous) => setPersona(previous, persona)),
      setOverride: (override) => {
        const today = dateKey(new Date(now()));
        // The rule is one rule, and it is asked in one place: the override is
        // set and the day bends, whether or not a model is there to write it.
        //
        // The bend used to run only when there was no model, which left the
        // day heavy whenever the model was configured but the rewrite did not
        // land: a refused wake budget, a failed call or an answer that did
        // not fit. A rewrite has no fallback (plan.md 6.3b), so the user was
        // answered with a full day after saying they could not do it.
        const verb = overrideVerb(
          stateRef.current,
          override,
          today,
          now(),
          providerReady(providerRef.current),
        );
        if (!commit(verb.state)) return;
        if (!verb.rewrite) return;
        // plan.md 6.4 — the user reporting illness, travel or a schedule
        // change is a valid reason for a mid-day wake. The System rewrites
        // the rest of the day around it. This is the model's wake and the
        // day's budget is the model's.
        void requestReplan(today, `override: ${override}`);
      },
      /**
       * plan.md 6.4 — a mid-day wake.
       *
       * The day is rewritten when something changes: the user is ill, the
       * schedule moved, or the plan itself asked for it. It is rare, it is
       * budgeted, and if the model cannot do it the day simply stays as it
       * is.
       */
      requestReplan,
      /**
       * plan.md 10.1 — the letter is distilled into the profile.
       *
       * One call. The model reads the letter and the answers and writes
       * down what it learned; code owns the limits. A failed distillation
       * changes nothing: the raw profile is already usable.
       */
      runAwakening: async () => {
        const current = stateRef.current;
        // Without a model there is no distillation.
        if (!providerReady(providerRef.current)) return;
        // The Awakening has to have happened first.
        if (!current.profile.onboarded) return;
        // One distillation per letter. A rewritten letter clears the mark
        // and the letter is read again.
        if (current.profile.distilledAt) return;
        if (awakeningRef.current) return;
        awakeningRef.current = true;
        try {
          const result = await runAwakening({
            state: current,
            settings: providerRef.current,
            // The clock, so the token budget knows which day it is spending.
            now: now(),
          });
          // plan.md 14.3 — the token budget. The distillation is a call like
          // any other, and it is written down like any other.
          if (result.spent && result.spent.totalTokens > 0) {
            update((previous) => recordTokenSpend(previous, result.spent!, new Date(now())));
          }
          if (!result.ok || !result.output) return;
          const output = result.output;
          update((previous) => applyAwakening(previous, output, now()));
          // The handoff note goes into notes to self, so the next run starts
          // with context. The titles the awakening earned are the world's
          // own list now, and the mirror effect writes them down.
          setMemory((files) => {
            const tools = memoryTools(files, liveBudget());
            if (output.handoff) {
              tools.writeNote('scratch/notes-to-self.md', `- awakening: ${output.handoff}`);
            }
            return tools.state.files;
          });
        } catch {
          // The profile stays as the user wrote it.
        } finally {
          awakeningRef.current = false;
        }
      },
      updateSettings: (patch) => update((previous) => updateSettings(previous, patch)),
      updateProfile: (patch) => update((previous) => updateProfile(previous, patch)),
      /**
       * plan.md 10.1 — "The user can rewrite it every few months, since
       * people change."
       *
       * The user's own words are the letter. The reading belongs to the
       * letter it was made from, so a new letter is read again as soon as
       * there is a model to read it with.
       */
      rewriteLetter: (letter: string) => update((previous) => rewriteLetter(previous, letter)),
      /**
       * The user corrects the System's picture of them.
       *
       * The line goes and the rest of the reading stays. The letter is not
       * read again for this: a correction is not a change, and the reading
       * the user corrected is the reading the app keeps.
       */
      forgetProfileLine: (kind: ProfileLineKind, index: number) =>
        update((previous) => forgetProfileLine(previous, kind, index)),
      requestPlan,
      ensureTodayPlan: async () => {
        try {
          const today = dateKey(new Date(now()));
          const current = stateRef.current;
          // The Awakening comes first. There is no day before the user has
          // said who they are, and the day would be built from a profile that
          // does not exist yet.
          if (!current.profile.onboarded) return;
          const existing = current.plans[today];
          if (existing) {
            // A plan written ahead of time waits for its day. When the day
            // comes, it goes live: the quests are offered and the day opens.
            //
            // But not while an earlier day is still open. Two live days at
            // once would share one quest-runtime table, and the work of the
            // first day would be lost. The return flow closes it first.
            if (existing.state !== 'validated') return;
            if (staleOpenDate(current, now())) return;
            // The plan waits for the user's wake time when the reveal is
            // held for morning. The day opens when the user is there for it.
            if (planWaits(current, today, now())) return;
            update((previous) => activatePlan(previous, existing, now()));
            return;
          }
          if (providerReady(providerRef.current)) {
            await requestPlan(today);
            return;
          }
          // No provider configured: the starter plan keeps the day running.
          const starter = buildStarterPlan({
            date: today,
            goals: profileGoals(current.profile),
            persona: current.profile.persona,
            mode: current.profile.mode,
            rank: current.economy.rank,
            ...(current.settings.override ? { override: current.settings.override } : {}),
          });
          if (planWaits(current, today, now())) {
            update((previous) => ({ ...previous, plans: stagePlans(previous.plans, [starter]) }));
            return;
          }
          update((previous) => activatePlan(previous, starter, now()));
        } catch {
          // The day keeps whatever plan it already has. The request never
          // rejects, so a caller that fires it without watching cannot leave
          // an unhandled rejection behind.
        }
      },
      expireOverdue: () => update((previous) => expireQuests(previous, now())),
      /**
       * Read the world back from the device.
       *
       * The app opens on the world that is on the device. When the device
       * does not answer, the app says so and the Space offers to ask again.
       * The answer says whether the world came back: a second failure keeps
       * the line up, and a success puts the user's day back on the screen.
       */
      reloadWorld: async () => {
        const result = await loadWorld();
        if (!result.bundle) {
          // The device did not answer again. The line stays up and the app
          // keeps waiting; the status keeps saying why.
          setLoadStatus(result.status);
          return false;
        }
        stateRef.current = result.bundle.world;
        memoryRef.current = result.bundle.memory;
        setState(result.bundle.world);
        setMemoryState(result.bundle.memory);
        setLoadStatus(result.status);
        // The world came back, so the day machinery may run and the world
        // may be written down.
        hydrated.current = true;
        setReady(true);
        return true;
      },
      /**
       * Read the system permissions.
       *
       * The permissions live in the system settings, outside the app. The
       * app only learns about them when it comes back to the foreground,
       * which is why the check runs there and not right after the settings
       * screen opens.
       */
      syncSignals: () => {
        // One read at a time. The Space and the Settings screen both listen
        // for the foreground, and they ask the same question.
        if (syncRef.current) return syncRef.current;
        const promise = (async () => {
          try {
            const [usage, health] = await Promise.all([
              isUsageAccessGranted(),
              hasHealthPermissions(),
            ]);
            update((previous) =>
              // The consent follows the device in both directions: a
              // permission revoked outside the app is not a consent the app
              // still holds, and a grant that comes back turns the signal on
              // again.
              applySignalGrants(previous, { usage, health }),
            );
          } catch {
            // A device that cannot answer has no permission to report. The
            // read never rejects, so a caller that fires it and forgets the
            // result cannot leave an unhandled rejection behind.
          }
        })();
        syncRef.current = promise;
        // The cleanup runs whether the read worked or not, and the rejection
        // is handled on both paths: a failed permission check is not an
        // unhandled rejection.
        void promise.then(
          () => {
            if (syncRef.current === promise) syncRef.current = null;
          },
          () => {
            if (syncRef.current === promise) syncRef.current = null;
          },
        );
        return promise;
      },
      /**
       * Read the shared usage digest.
       *
       * The digest is a summary: minutes in social apps and the longest
       * stretch without use. The facts go into the world so the sealed
       * conditions and the day's signals read the same numbers.
       */
      syncUsage: () => {
        // One read at a time. The Space and the Settings screen both listen
        // for the foreground, and they ask the same question.
        if (usageRef.current) return usageRef.current;
        const promise = (async () => {
          try {
            const current = stateRef.current;
            // A signal the user did not share is never read.
            if (!current.settings.sharedUsage) return;
            const today = dateKey(new Date(now()));
            const usage = await collectUsageDigest(today, true);
            if (!usage) return;
            // The facts are stamped with the day they belong to, so a stale
            // reading can never answer a condition about a later day.
            const facts = usageFactsFrom(usage, now(), today);
            if (!facts) return;
            update((previous) => noteUsage(previous, facts, now()));
          } catch {
            // A device that cannot read the usage has no minutes to report.
            // The read never rejects.
          }
        })();
        usageRef.current = promise;
        void promise.then(
          () => {
            if (usageRef.current === promise) usageRef.current = null;
          },
          () => {
            if (usageRef.current === promise) usageRef.current = null;
          },
        );
        return promise;
      },
    };
  }, [update, beginPlanning, endPlanning]);

  // plan.md 10.1 — "The AI distills it into the profile and archives the
  // original." The distillation runs as soon as there is a model to read the
  // letter with. A rewritten letter clears the mark, and the letter is read
  // again.
  useEffect(() => {
    if (!ready) return;
    if (!providerReady(provider)) return;
    if (!state.profile.onboarded) return;
    if (state.profile.distilledAt) return;
    void actions.runAwakening();
  }, [ready, provider, state.profile.onboarded, state.profile.distilledAt, actions]);

  const value = useMemo<StoreValue>(
    () => ({ state, memory, ready, loadStatus, providerRead, provider, planning, saveFailed, lastPlanResult, update, setProvider, actions }),
    [state, memory, ready, loadStatus, providerRead, provider, planning, saveFailed, lastPlanResult, update, setProvider, actions],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore must be used inside StoreProvider');
  return value;
}
