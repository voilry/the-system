/**
 * THE SYSTEM — the world state and the day loop.
 *
 * Source of truth: docs/plan.md 5 (the daily loop), 7 (the game layer),
 * 8 (modes), 10 (adaptation), 12 (memory), 14 (signals and states).
 *
 * Everything here is pure. The React layer owns IO and dispatch.
 */

import {
  DAY_RULES,
  INTERRUPT_RULES,
  MODE_RULES,
  PLAN_LIMITS,
  SAFETY_FLOOR,
  TAPER,
  TWO_MINUTE_TARGET_MINUTES,
} from './budgets';
import { buildDayDigest, dayLabel } from './digest';
import {
  applyQuestReward,
  closeDayStreak,
  createEconomy,
  missDayStreak,
  missedDayPenalty,
  questStakesPenalty,
  rollMultiplier,
  rollTier,
  type Rng,
} from './economy';
import { performPull, toCodexEntry, duplicateToShards, guaranteedPull, type GatePoolItem, type GatePullResult } from './gates';
import { mergeGatePool, setsFromPool, STARTER_GATE_POOL } from './gatePool';
import { purchase } from './market';
import { canTransitionDay, canTransitionDungeon, canTransitionQuest, transitionDay, transitionDungeon, transitionQuest } from './stateMachines';
import {
  addDays,
  clockToMinutes,
  computeExpiry,
  dateKey,
  dateRange,
  daysBetween,
  isQuietTime,
  weekKey,
} from './timers';
import type {
  CodexEntry,
  CodexSet,
  DayDigest,
  DayRuntime,
  DebriefInput,
  Dungeon,
  DungeonRuntime,
  EconomyState,
  IntensityMode,
  InterruptRuntime,
  MarketStockItem,
  PersonaId,
  Plan,
  Quest,
  QuestReward,
  QuestRuntime,
  QuestState,
  Rank,
  Signal,
  SignalType,
  StatEntry,
  TitleEntry,
  UserOverride,
  WeeklyReviewOutput,
  WorldPhase,
  DayType,
} from './types';

/* ------------------------------------------------------------------ *
 * Profile and settings
 * ------------------------------------------------------------------ */

export interface NeedArea {
  id: string;
  name: string;
  weight: number;
  confidence: number;
  evidence: string[];
}

export interface Profile {
  id: string;
  letter: string;
  goals: string[];
  baseline: string;
  schedule: string;
  failures: string;
  needsMap: NeedArea[];
  observations: string[];
  persona: PersonaId;
  mode: IntensityMode;
  /** Date key until which the mode cannot be lowered. */
  modeLockedUntil?: string;
  worldPhase: WorldPhase;
  /** True once the Awakening has been completed. */
  onboarded: boolean;
  createdAt: string;
}

export interface Settings {
  completeDayTime: string;
  wakeTime: string;
  planLengthDays: 1 | 2;
  autoRun: boolean;
  autoRunTime: string;
  sharedUsage: boolean;
  sharedHealth: boolean;
  haptics: boolean;
  sound: boolean;
  notifications: boolean;
  override?: UserOverride;
  /**
   * plan.md 22 open decision 1. Lean: generate at close, reveal at morning.
   */
  revealPlanAt: 'morning' | 'close';
}

export interface QuestionAnswer {
  cardId: string;
  answer: string | string[] | number | Record<string, number>;
  at: number;
}

export interface WorldState {
  profile: Profile;
  settings: Settings;
  economy: EconomyState;
  stats: StatEntry[];
  titles: TitleEntry[];
  codex: CodexEntry[];
  codexSets: CodexSet[];
  gatePool: GatePoolItem[];
  marketStock: Plan['marketStock'];
  plans: Record<string, Plan>;
  activePlanDate?: string;
  days: Record<string, DayRuntime>;
  questRuntimes: Record<string, QuestRuntime>;
  dungeonRuntimes: Record<string, DungeonRuntime>;
  interrupts: InterruptRuntime[];
  questionAnswers: QuestionAnswer[];
  /** Question cards the user skipped. A skipped card never comes back. */
  questionSkips: string[];
  /** Question cards waiting to be shown, by card id. */
  questionQueue: string[];
  /** A short xp boost bought in the market. */
  boost?: { multiplier: number; until: number };
  signals: Signal[];
  history: DayDigest[];
  /** The last plan that was closed, used for the scaled-down fallback. */
  lastPlan?: Plan;
  /** Set while a planning call is in flight. */
  planning: boolean;
  /** Set when the last planning call failed and the fallback is running. */
  usingFallback: boolean;
  /** The most recent Gate pull, used by the reveal moment. */
  lastPull?: GatePullResult;
  /** The missed days and what they cost, shown on the Return screen. */
  missedTally?: MissedTally;
  /** Date key of the last weekly review. */
  lastReviewAt?: string;
}

/** plan.md 5.5 — the facts of the gap, so the Return screen can state them. */
export interface MissedTally {
  dates: string[];
  xpLost: number;
  goldLost: number;
  rankDrop: boolean;
}

/* ------------------------------------------------------------------ *
 * Defaults
 * ------------------------------------------------------------------ */

export function defaultProfile(now: number): Profile {
  return {
    id: 'me',
    letter: '',
    goals: [],
    baseline: '',
    schedule: '',
    failures: '',
    needsMap: [],
    observations: [],
    persona: 'system',
    mode: 'standard',
    worldPhase: 'awakening',
    onboarded: false,
    createdAt: new Date(now).toISOString(),
  };
}

export function defaultSettings(): Settings {
  return {
    completeDayTime: DAY_RULES.defaultCloseTime,
    wakeTime: DAY_RULES.defaultWakeTime,
    planLengthDays: 1,
    autoRun: false,
    autoRunTime: '22:00',
    sharedUsage: false,
    sharedHealth: false,
    haptics: true,
    sound: false,
    notifications: true,
    revealPlanAt: 'morning',
  };
}

export function createWorld(now: number = Date.now()): WorldState {
  return {
    profile: defaultProfile(now),
    settings: defaultSettings(),
    economy: createEconomy(),
    stats: [],
    titles: [],
    codex: [],
    codexSets: setsFromPool(STARTER_GATE_POOL),
    gatePool: STARTER_GATE_POOL,
    marketStock: [],
    plans: {},
    days: {},
    questRuntimes: {},
    dungeonRuntimes: {},
    interrupts: [],
    questionAnswers: [],
    questionSkips: [],
    questionQueue: [],
    signals: [],
    history: [],
    planning: false,
    usingFallback: false,
  };
}

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

export function activePlan(state: WorldState): Plan | undefined {
  return state.activePlanDate ? state.plans[state.activePlanDate] : undefined;
}

export function planQuests(plan: Plan): Quest[] {
  return [...plan.dungeons.flatMap((dungeon) => dungeon.floors), ...plan.quests];
}

export function findQuest(plan: Plan | undefined, questId: string): Quest | undefined {
  if (!plan) return undefined;
  return planQuests(plan).find((quest) => quest.id === questId);
}

export function findDungeon(plan: Plan | undefined, dungeonId: string): Dungeon | undefined {
  return plan?.dungeons.find((dungeon) => dungeon.id === dungeonId);
}

function emit(state: WorldState, type: SignalType, reason: string, payload?: Record<string, unknown>): WorldState {
  const signal: Signal = { type, at: Date.now(), reason, ...(payload ? { payload } : {}) };
  return { ...state, signals: [...state.signals, signal] };
}

/* ------------------------------------------------------------------ *
 * Activating a plan
 * ------------------------------------------------------------------ */

/**
 * Put a validated plan on the stage. Quests start as `offered`, the day
 * starts as `active`, and the first dungeon is discovered.
 */
export function activatePlan(state: WorldState, plan: Plan, now: number): WorldState {
  const questRuntimes: Record<string, QuestRuntime> = {};
  for (const quest of planQuests(plan)) {
    questRuntimes[quest.id] = { questId: quest.id, state: 'offered', pausedMinutes: 0 };
  }

  const dungeonRuntimes: Record<string, DungeonRuntime> = {};
  for (const dungeon of plan.dungeons) {
    dungeonRuntimes[dungeon.id] = {
      dungeonId: dungeon.id,
      state: dungeon.id === plan.dungeons[0]?.id ? 'discovered' : 'locked',
      currentFloorIndex: 0,
    };
  }

  const day: DayRuntime = {
    date: plan.date,
    state: 'active',
    openedAt: now,
  };

  const interrupts: InterruptRuntime[] = plan.sealed
    .filter((event) => event.kind === 'interrupt')
    .map((event) => ({ id: event.id, questId: event.quest?.id ?? event.id, state: 'armed' }));

  const gatePool = mergeGatePool(
    state.gatePool.length > 0 ? state.gatePool : STARTER_GATE_POOL,
    plan.gatePool,
  );

  let next: WorldState = {
    ...state,
    plans: { ...state.plans, [plan.date]: { ...plan, state: 'active' } },
    activePlanDate: plan.date,
    days: { ...state.days, [plan.date]: day },
    questRuntimes,
    dungeonRuntimes,
    interrupts,
    gatePool,
    codexSets: setsFromPool(gatePool),
    marketStock: plan.marketStock.length > 0 ? plan.marketStock : state.marketStock,
    questionQueue: plan.questionCards.map((card) => card.id),
    questionSkips: [],
    usingFallback: false,
  };

  next = emit(next, 'schedule_trigger_fired', 'plan live', { date: plan.date });
  return next;
}

/* ------------------------------------------------------------------ *
 * Quest lifecycle
 * ------------------------------------------------------------------ */

/**
 * A floor beyond the current one is locked. The rule lives in the engine, so
 * the UI cannot offer a floor the dungeon has not opened yet.
 */
export function isFloorLocked(state: WorldState, quest: Quest | undefined): boolean {
  if (!quest || !quest.floorId) return false;
  const runtime = state.dungeonRuntimes[quest.floorId];
  if (!runtime) return true;
  if (runtime.state === 'cleared' || runtime.state === 'collapsed') return false;
  const dungeon = findDungeon(activePlan(state), quest.floorId);
  if (!dungeon) return false;
  const index = dungeon.floors.findIndex((floor) => floor.id === quest.id);
  if (index < 0) return false;
  return index > runtime.currentFloorIndex;
}

export function acceptQuest(state: WorldState, questId: string, now: number): WorldState {
  const runtime = state.questRuntimes[questId];
  if (!runtime) return state;
  // A locked floor cannot be accepted, whatever the screen offers.
  if (isFloorLocked(state, findQuest(activePlan(state), questId))) return state;
  const next = transitionQuest(runtime.state, 'accepted');
  if (!next.ok) return state;

  const quest = findQuest(activePlan(state), questId);
  const expiresAt = quest ? computeExpiry(quest, now) : undefined;

  let updated: WorldState = {
    ...state,
    questRuntimes: {
      ...state.questRuntimes,
      [questId]: { ...runtime, state: next.state, acceptedAt: now, ...(expiresAt ? { expiresAt } : {}) },
    },
  };
  updated = emit(updated, 'quest_accepted', 'quest accepted', { questId });
  return updated;
}

export function startQuest(state: WorldState, questId: string, now: number): WorldState {
  const runtime = state.questRuntimes[questId];
  if (!runtime) return state;
  if (runtime.state === 'accepted') {
    if (isFloorLocked(state, findQuest(activePlan(state), questId))) return state;
    const next = transitionQuest(runtime.state, 'in-progress');
    if (!next.ok) return state;
    const quest = findQuest(activePlan(state), questId);
    const expiresAt = quest && runtime.expiresAt ? runtime.expiresAt : quest ? computeExpiry(quest, now) : undefined;
    return {
      ...state,
      questRuntimes: {
        ...state.questRuntimes,
        [questId]: { ...runtime, state: next.state, startedAt: now, ...(expiresAt ? { expiresAt } : {}) },
      },
    };
  }
  return state;
}

/** Mark a quest complete. The visible roll lands here. */
export function completeQuest(
  state: WorldState,
  questId: string,
  now: number,
  rng: Rng = Math.random,
): WorldState {
  const runtime = state.questRuntimes[questId];
  if (!runtime) return state;
  const next = transitionQuest(runtime.state, 'completed');
  if (!next.ok) return state;

  const quest = findQuest(activePlan(state), questId);
  if (!quest) return state;

  const tier = rollTier(rng);
  const reward = applyQuestReward(state.economy, boostedReward(state, quest.reward, now), tier);

  let updated: WorldState = {
    ...state,
    economy: reward.economy,
    questRuntimes: {
      ...state.questRuntimes,
      [questId]: { ...runtime, state: next.state, completedAt: now, roll: tier },
    },
  };

  // The floor is cleared, and the dungeon moves on.
  updated = advanceDungeonForFloor(updated, quest);
  updated = emit(updated, 'quest_completed', 'quest complete', { questId, tier });

  // A hidden quest or interrupt that was revealed now becomes part of the day.
  return updated;
}

/**
 * A bought xp boost applies to the xp of a quest completed while it runs.
 * The boost never touches gold or keys and never stacks.
 */
export function boostedReward(state: WorldState, reward: QuestReward, now: number): QuestReward {
  const boost = state.boost;
  if (!boost || now >= boost.until || boost.multiplier <= 1) return reward;
  return {
    ...reward,
    xp: Math.round(reward.xp * Math.min(1.5, boost.multiplier)),
  };
}

/** Mark a quest partially done. A partial pays half the base reward. */
export function partialQuest(state: WorldState, questId: string, now: number): WorldState {
  const runtime = state.questRuntimes[questId];
  if (!runtime) return state;
  const next = transitionQuest(runtime.state, 'partial');
  if (!next.ok) return state;

  const quest = findQuest(activePlan(state), questId);
  if (!quest) return state;

  const reward = applyQuestReward(
    state.economy,
    {
      xp: Math.round(quest.reward.xp * 0.5),
      gold: Math.round(quest.reward.gold * 0.5),
      keys: quest.reward.keys,
    },
    'normal',
  );

  let updated: WorldState = {
    ...state,
    economy: reward.economy,
    questRuntimes: {
      ...state.questRuntimes,
      [questId]: { ...runtime, state: next.state, completedAt: now, roll: 'normal' },
    },
  };
  updated = advanceDungeonForFloor(updated, quest);
  updated = emit(updated, 'quest_completed', 'quest partial', { questId });
  return updated;
}

/** Decline a quest. Stakes apply according to the mode. */
export function declineQuest(state: WorldState, questId: string, now: number): WorldState {
  const runtime = state.questRuntimes[questId];
  if (!runtime) return state;
  const next = transitionQuest(runtime.state, 'declined');
  if (!next.ok) return state;

  const quest = findQuest(activePlan(state), questId);
  let economy = state.economy;
  if (quest?.stakes) {
    const penalty = questStakesPenalty(
      economy,
      quest.stakes,
      state.profile.mode,
      weekKey(new Date(now)),
    );
    economy = penalty.economy;
  }

  const updated: WorldState = {
    ...state,
    economy,
    questRuntimes: {
      ...state.questRuntimes,
      [questId]: { ...runtime, state: next.state },
    },
  };
  return emit(updated, 'quest_declined', 'quest declined', { questId });
}

/** Use the two-minute version of a quest. */
export function useTwoMinuteVersion(state: WorldState, questId: string, now: number): WorldState {
  const runtime = state.questRuntimes[questId];
  if (!runtime) return state;
  return {
    ...state,
    questRuntimes: {
      ...state.questRuntimes,
      [questId]: { ...runtime, usedTwoMinute: true, startedAt: now, state: 'in-progress' },
    },
  };
}

/** Reroll a quest. A rerolled quest keeps its reward intent but changes framing. */
export function rerollQuest(state: WorldState, questId: string, replacement: Quest): WorldState {
  const runtime = state.questRuntimes[questId];
  if (!runtime) return state;
  const next = transitionQuest(runtime.state, 'rerolled');
  if (!next.ok) return state;

  const plan = activePlan(state);
  if (!plan) return state;

  const dungeons = plan.dungeons.map((dungeon) => ({
    ...dungeon,
    floors: dungeon.floors.map((floor) => (floor.id === questId ? replacement : floor)),
  }));
  const quests = plan.quests.map((quest) => (quest.id === questId ? replacement : quest));

  const updatedPlan: Plan = { ...plan, dungeons, quests };
  return {
    ...state,
    plans: { ...state.plans, [updatedPlan.date]: updatedPlan },
    questRuntimes: {
      ...state.questRuntimes,
      [questId]: { ...runtime, state: next.state },
      [replacement.id]: { questId: replacement.id, state: 'offered', pausedMinutes: 0 },
    },
  };
}

/* ------------------------------------------------------------------ *
 * Dungeon progression
 * ------------------------------------------------------------------ */

function advanceDungeonForFloor(state: WorldState, quest: Quest): WorldState {
  const plan = activePlan(state);
  if (!plan || !quest.floorId) return state;
  const dungeon = findDungeon(plan, quest.floorId);
  if (!dungeon) return state;

  const runtime = state.dungeonRuntimes[dungeon.id];
  if (!runtime) return state;

  const clearedIndex = dungeon.floors.findIndex((floor) => floor.id === quest.id);
  if (clearedIndex < 0) return state;

  const nextIndex = clearedIndex + 1;
  const isBoss = clearedIndex === dungeon.floors.length - 1;

  let nextState = runtime.state;
  if (isBoss) {
    const transition = transitionDungeon(runtime.state, 'cleared');
    if (transition.ok) nextState = transition.state;
  } else {
    const transition = transitionDungeon(runtime.state, 'floor-cleared');
    if (transition.ok) nextState = transition.state;
  }

  const dungeonRuntimes = {
    ...state.dungeonRuntimes,
    [dungeon.id]: { ...runtime, state: nextState, currentFloorIndex: nextIndex },
  };

  return { ...state, dungeonRuntimes };
}

/** Open a dungeon so its floors can be entered. */
export function openDungeon(state: WorldState, dungeonId: string): WorldState {
  const runtime = state.dungeonRuntimes[dungeonId];
  if (!runtime) return state;
  if (!canTransitionDungeon(runtime.state, 'open')) return state;
  const transition = transitionDungeon(runtime.state, 'open');
  if (!transition.ok) return state;
  return {
    ...state,
    dungeonRuntimes: {
      ...state.dungeonRuntimes,
      [dungeonId]: { ...runtime, state: transition.state },
    },
  };
}

/** The current floor of a dungeon, if any. */
export function currentFloor(state: WorldState, dungeonId: string): Quest | undefined {
  const plan = activePlan(state);
  const dungeon = findDungeon(plan, dungeonId);
  const runtime = state.dungeonRuntimes[dungeonId];
  if (!dungeon || !runtime) return undefined;
  if (runtime.state === 'cleared' || runtime.state === 'collapsed') return undefined;
  return dungeon.floors[runtime.currentFloorIndex];
}

/* ------------------------------------------------------------------ *
 * Expiry
 * ------------------------------------------------------------------ */

/**
 * Expire every quest whose timer has run out. Called on app foreground and
 * on a timer tick.
 */
export function expireQuests(state: WorldState, now: number): WorldState {
  const plan = activePlan(state);
  if (!plan) return state;

  let economy = state.economy;
  const questRuntimes = { ...state.questRuntimes };
  let changed = false;

  for (const quest of planQuests(plan)) {
    const runtime = questRuntimes[quest.id];
    if (!runtime) continue;
    if (runtime.state === 'completed' || runtime.state === 'partial') continue;
    if (runtime.state === 'declined' || runtime.state === 'expired') continue;
    if (runtime.state === 'offered') continue;
    if (!runtime.expiresAt || now < runtime.expiresAt) continue;

    const transition = transitionQuest(runtime.state, 'expired');
    if (!transition.ok) continue;

    questRuntimes[quest.id] = { ...runtime, state: transition.state };
    changed = true;

    if (quest.stakes) {
      const penalty = questStakesPenalty(
        economy,
        quest.stakes,
        state.profile.mode,
        weekKey(new Date(now)),
      );
      economy = penalty.economy;
    }
  }

  if (!changed) return state;
  const updated = { ...state, economy, questRuntimes };
  return emit(updated, 'quest_expired', 'timer ran out', {});
}

/* ------------------------------------------------------------------ *
 * Sealed events, contingencies and interrupts
 * ------------------------------------------------------------------ */

export interface EventContext {
  now: number;
  /** Minutes of scrolling detected today, by the usage digest. */
  scrollMinutes: number;
  /** Total quests completed today. */
  completions: number;
  /** The user's current streak. */
  streak: number;
}

/**
 * Evaluate contingencies and reveal sealed content. Hidden quests are not
 * shown until they trigger.
 */
export function evaluateSealedEvents(state: WorldState, context: EventContext): WorldState {
  const plan = activePlan(state);
  if (!plan) return state;

  const now = context.now;
  const local = new Date(now);
  const currentMinutes = local.getHours() * 60 + local.getMinutes();
  const quiet = isQuietTime(local);

  let next = state;
  const questRuntimes = { ...state.questRuntimes };
  const interrupts = state.interrupts.map((interrupt) => ({ ...interrupt }));
  const questionAnswers = [...state.questionAnswers];
  const questionQueue = [...state.questionQueue];
  const revealed = new Set<string>();

  const conditionHolds = (condition: Plan['contingencies'][number]['condition']): boolean => {
    switch (condition.type) {
      case 'always':
        return true;
      case 'time-after':
        return currentMinutes >= clockToMinutes(condition.time);
      case 'time-before':
        return currentMinutes < clockToMinutes(condition.time);
      case 'all-quests-done-by': {
        const quests = planQuests(plan);
        const allDone = quests.every((quest) => {
          const runtime = questRuntimes[quest.id];
          return runtime && (runtime.state === 'completed' || runtime.state === 'partial');
        });
        return allDone && currentMinutes <= clockToMinutes(condition.time);
      }
      case 'quest-completed': {
        const runtime = questRuntimes[condition.questId];
        return runtime?.state === 'completed';
      }
      case 'scroll-minutes-after':
        return context.scrollMinutes >= condition.minutes && currentMinutes >= clockToMinutes(condition.after);
      case 'completion-count':
        return context.completions >= condition.count && currentMinutes <= clockToMinutes(condition.before);
      case 'streak-at-least':
        return context.streak >= condition.days;
      default:
        return false;
    }
  };

  const inWindow = (event: Plan['sealed'][number]): boolean => {
    const start = clockToMinutes(event.window.start);
    const end = clockToMinutes(event.window.end);
    if (start <= end) return currentMinutes >= start && currentMinutes <= end;
    return currentMinutes >= start || currentMinutes <= end;
  };

  // Contingency rules fire at most once per day.
  const firedRules = new Set<string>();
  for (const rule of plan.contingencies) {
    if (rule.fired) continue;
    if (!conditionHolds(rule.condition)) continue;

    const event = plan.sealed.find((entry) => entry.id === rule.effect.refId);
    // A rule that points at nothing never fires. It stays armed so a later
    // pass can still pick it up if the plan is amended.
    if (!event) continue;
    if (revealed.has(event.id)) continue;

    // The quest and the question are two independent payloads. A reveal rule
    // that points at an event carrying both must deliver both.
    let fired = false;

    if (rule.effect.type === 'fire-interrupt' || rule.effect.type === 'reveal') {
      if (event.quest) {
        questRuntimes[event.quest.id] = {
          questId: event.quest.id,
          state: 'offered',
          pausedMinutes: 0,
          sealed: true,
        };
        fired = true;
        const index = interrupts.findIndex((interrupt) => interrupt.id === event.id);
        const current = index >= 0 ? interrupts[index] : undefined;
        if (index >= 0 && current) interrupts[index] = { ...current, state: 'armed' };
      }
    }

    if (rule.effect.type === 'fire-question' || rule.effect.type === 'reveal') {
      if (event.question && !questionAnswers.some((answer) => answer.cardId === event.question?.id)) {
        // A card the user skipped is not asked again.
        if (!state.questionSkips.includes(event.question.id) && !questionQueue.includes(event.question.id)) {
          questionQueue.push(event.question.id);
        }
        fired = true;
      }
    }

    // The rule is only spent when it actually did something.
    if (fired) {
      firedRules.add(rule.id);
      revealed.add(event.id);
    }
  }

  // Sealed events with no rule fire on their own schedule inside the window.
  for (const event of plan.sealed) {
    if (revealed.has(event.id)) continue;
    if (!inWindow(event)) continue;
    if (quiet && event.kind === 'interrupt') continue;
    if (event.condition && !conditionHolds(event.condition)) continue;

    if (event.kind === 'interrupt' && event.quest) {
      const index = interrupts.findIndex((interrupt) => interrupt.id === event.id);
      if (index >= 0 && interrupts[index]?.state === 'armed') {
        interrupts[index] = { ...interrupts[index], state: 'shown', firedAt: now };
        questRuntimes[event.quest.id] = {
          questId: event.quest.id,
          state: 'offered',
          pausedMinutes: 0,
        };
        revealed.add(event.id);
      }
    }

    // A sealed question waits in the queue and is shown over Space.
    if (event.kind === 'question' && event.question) {
      const answered = questionAnswers.some((answer) => answer.cardId === event.question?.id);
      const skipped = state.questionSkips.includes(event.question.id);
      if (!answered && !skipped && !questionQueue.includes(event.question.id)) {
        questionQueue.push(event.question.id);
        revealed.add(event.id);
      }
    }
  }

  const updated: WorldState = {
    ...next,
    questRuntimes,
    interrupts,
    questionAnswers,
    questionQueue,
    plans: {
      ...next.plans,
      [plan.date]: {
        ...plan,
        contingencies: plan.contingencies.map((rule) =>
          firedRules.has(rule.id) ? { ...rule, fired: true } : rule,
        ),
      },
    },
  };
  return updated;
}

/** Accept an interrupt. The bonus draw may roll. */
export function acceptInterrupt(state: WorldState, interruptId: string, now: number, rng: Rng = Math.random): WorldState {
  const interrupt = state.interrupts.find((entry) => entry.id === interruptId);
  if (!interrupt || interrupt.state !== 'shown') return state;
  const plan = activePlan(state);
  const event = plan?.sealed.find((entry) => entry.id === interruptId);
  if (!event?.quest) return state;

  const accepted = acceptQuest(state, event.quest.id, now);
  const interrupts = accepted.interrupts.map((entry) =>
    entry.id === interruptId ? { ...entry, state: 'accepted' as const } : entry,
  );
  return { ...accepted, interrupts };
}

/** Decline an interrupt. The cooldown starts either way. */
export function declineInterrupt(state: WorldState, interruptId: string, now: number): WorldState {
  const interrupt = state.interrupts.find((entry) => entry.id === interruptId);
  if (!interrupt || interrupt.state !== 'shown') return state;
  const plan = activePlan(state);
  const event = plan?.sealed.find((entry) => entry.id === interruptId);

  let economy = state.economy;
  if (event?.quest?.stakes) {
    const penalty = questStakesPenalty(
      economy,
      event.quest.stakes,
      state.profile.mode,
      weekKey(new Date(now)),
    );
    economy = penalty.economy;
  }

  const cooldownMinutes = event?.cooldownMinutes ?? INTERRUPT_RULES.declineCooldownMinutes;
  const interrupts = state.interrupts.map((entry) =>
    entry.id === interruptId
      ? {
          ...entry,
          state: 'declined' as const,
          cooldownUntil: now + cooldownMinutes * 60_000,
        }
      : entry,
  );

  const questRuntimes = { ...state.questRuntimes };
  if (event?.quest) {
    const runtime = questRuntimes[event.quest.id];
    if (runtime) {
      const transition = transitionQuest(runtime.state, 'declined');
      if (transition.ok) {
        questRuntimes[event.quest.id] = { ...runtime, state: transition.state };
      }
    }
  }

  const updated: WorldState = { ...state, economy, interrupts, questRuntimes };
  return emit(updated, 'quest_declined', 'interrupt declined', { interruptId });
}

/** File an answer to a question card. */
export function answerQuestion(
  state: WorldState,
  cardId: string,
  answer: QuestionAnswer['answer'],
  now: number,
): WorldState {
  const updated: WorldState = {
    ...state,
    questionAnswers: [...state.questionAnswers, { cardId, answer, at: now }],
    questionQueue: state.questionQueue.filter((id) => id !== cardId),
  };
  return emit(updated, 'question_answered', 'question answered', { cardId });
}

/**
 * Dismiss a question card without answering it. The card leaves the queue
 * and nothing is filed: a skipped question is not an answer. The skip is
 * remembered so the card is not queued again later in the same day.
 */
export function skipQuestion(state: WorldState, cardId: string): WorldState {
  return {
    ...state,
    questionQueue: state.questionQueue.filter((id) => id !== cardId),
    questionSkips: state.questionSkips.includes(cardId)
      ? state.questionSkips
      : [...state.questionSkips, cardId],
  };
}

/* ------------------------------------------------------------------ *
 * Complete Day and the return flow
 * ------------------------------------------------------------------ */

export interface CloseDayResult {
  state: WorldState;
  digest: DayDigest;
  tally: { done: number; total: number };
}

/**
 * Close the day. Unfinished quests expire at close, their base reward is
 * not paid, and their stakes apply according to the mode. The day is sealed
 * and a digest is produced for the planner.
 */
export function closeDay(
  state: WorldState,
  date: string,
  debrief: DebriefInput | undefined,
  now: number,
  options: { usage?: DayDigest['usage']; health?: DayDigest['health']; daysMissed?: number } = {},
): CloseDayResult {
  const plan = state.plans[date];
  const day = state.days[date];
  if (!plan || !day) return { state, digest: emptyDigest(date), tally: { done: 0, total: 0 } };

  const transition = transitionDay(day.state, 'closed');
  if (!transition.ok) return { state, digest: emptyDigest(date), tally: { done: 0, total: 0 } };

  const quests = planQuests(plan);
  const runtimes = state.questRuntimes;
  let economy = state.economy;

  // The label is read before the expiry transitions, so a quest the user
  // never touched does not count as activity.
  const label = dayLabel(Object.values(runtimes), day);

  // Unfinished quests expire at close. Base reward is not paid. Stakes apply.
  const questRuntimes = { ...runtimes };
  const xpBeforeClose = economy.xp;
  const goldBeforeClose = economy.gold;
  let rankDrop = false;
  for (const quest of quests) {
    const runtime = questRuntimes[quest.id];
    if (!runtime) continue;
    if (runtime.state === 'completed' || runtime.state === 'partial') continue;
    if (runtime.state === 'declined' || runtime.state === 'expired') continue;

    const questTransition = transitionQuest(runtime.state, 'expired');
    if (questTransition.ok) {
      questRuntimes[quest.id] = { ...runtime, state: questTransition.state };
    }
    if (quest.stakes) {
      const penalty = questStakesPenalty(
        economy,
        quest.stakes,
        state.profile.mode,
        weekKey(new Date(now)),
      );
      economy = penalty.economy;
      rankDrop = rankDrop || penalty.rankDrop;
    }
  }

  const done = quests.filter((quest) => {
    const runtime = questRuntimes[quest.id];
    return runtime?.state === 'completed' || runtime?.state === 'partial';
  }).length;

  // Showing up beats missing. A day closed with zero quests done still counts.
  economy = closeDayStreak(economy);

  const days: Record<string, DayRuntime> = {
    ...state.days,
    [date]: { ...day, state: transition.state, closedAt: now },
  };

  // The digest is what the planner reads, so it has to carry the real numbers.
  // Rewards are what the completed quests actually paid, penalties are what
  // the close actually took.
  const rewards = dayRewards(quests, questRuntimes);
  const penalties = {
    xp: Math.max(0, xpBeforeClose - economy.xp),
    gold: Math.max(0, goldBeforeClose - economy.gold),
    rankDrop,
  };

  const digest = buildDayDigest({
    plan,
    day,
    quests: Object.values(questRuntimes),
    dungeons: Object.values(state.dungeonRuntimes),
    ...(debrief ? { debrief } : {}),
    ...(options.usage ? { usage: options.usage } : {}),
    ...(options.health ? { health: options.health } : {}),
    daysMissed: options.daysMissed ?? 0,
    rewards,
    penalties,
    ...(label ? { label } : {}),
  });

  const updated: WorldState = {
    ...state,
    economy,
    days,
    questRuntimes,
    plans: { ...state.plans, [date]: { ...plan, state: 'closed' } },
    history: [...state.history, digest],
    lastPlan: plan,
    activePlanDate: undefined,
    // The gap has been reconciled by closing this day. The Return screen
    // must not keep asking for the same cost.
    missedTally: undefined,
  };

  const withSignal = emit(updated, 'day_closed', 'day closed', { date, done, total: quests.length });
  return { state: withSignal, digest, tally: { done, total: quests.length } };
}

/**
 * What the day's quests actually paid. The roll multiplier and the half
 * payment for a partial quest are the same numbers the engine paid, so the
 * digest and the ceremony always agree.
 */
export function dayRewards(
  quests: Quest[],
  runtimes: Record<string, QuestRuntime>,
): { xp: number; gold: number; keys: number } {
  let xp = 0;
  let gold = 0;
  let keys = 0;
  for (const quest of quests) {
    const runtime = runtimes[quest.id];
    if (!runtime) continue;
    if (runtime.state === 'completed' || runtime.state === 'partial') {
      const partial = runtime.state === 'partial';
      const multiplier = partial ? 0.5 : rollMultiplier(runtime.roll ?? 'normal');
      xp += Math.round(quest.reward.xp * multiplier);
      gold += Math.round(quest.reward.gold * multiplier);
      keys += quest.reward.keys;
    }
  }
  return { xp, gold, keys };
}

function emptyDigest(date: string): DayDigest {
  return {
    date,
    dayType: 'normal',
    focus: '',
    daysMissed: 0,
    quests: [],
    dungeons: [],
    rewards: { xp: 0, gold: 0, keys: 0 },
    penalties: { xp: 0, gold: 0, rankDrop: false },
  };
}

/**
 * plan.md 5.5 — code marks the unopened days as missed and applies the
 * fixed penalty for each. The AI is not involved.
 */
export interface MissedDayResult {
  state: WorldState;
  missed: string[];
  xpLost: number;
  goldLost: number;
  rankDrop: boolean;
}

export function markMissedDays(state: WorldState, today: string, now: number): MissedDayResult {
  const openedDates = Object.values(state.days)
    .filter((day) => day.openedAt !== undefined)
    .map((day) => day.date)
    .sort();

  const lastOpened = openedDates.length > 0 ? openedDates[openedDates.length - 1] : undefined;
  if (!lastOpened) return { state, missed: [], xpLost: 0, goldLost: 0, rankDrop: false };

  const candidates = dateRange(addDays(lastOpened, 1), addDays(today, -1)).filter(
    (date) => !state.days[date] || state.days[date]?.state === 'planned',
  );

  if (candidates.length === 0) return { state, missed: [], xpLost: 0, goldLost: 0, rankDrop: false };

  const days = { ...state.days };
  let economy = state.economy;
  let xpLost = 0;
  let goldLost = 0;
  let rankDrop = false;

  for (const date of candidates) {
    const existing = state.days[date];
    const transition = existing ? transitionDay(existing.state, 'missed') : { ok: true as const, state: 'missed' as const };
    if (!transition.ok) continue;
    days[date] = { date, state: transition.state };

    const penalty = missedDayPenalty(economy, state.profile.mode, weekKey(new Date(now)));
    economy = penalty.economy;
    xpLost += penalty.xpLost;
    goldLost += penalty.goldLost;
    rankDrop = rankDrop || penalty.rankDrop;
  }

  economy = missDayStreak(economy);

  return {
    state: {
      ...state,
      economy,
      days,
      missedTally: { dates: candidates, xpLost, goldLost, rankDrop },
    },
    missed: candidates,
    xpLost,
    goldLost,
    rankDrop,
  };
}

/**
 * Apply a weekly review (plan.md 10.6). The model rewrites the patterns and
 * the needs map; code owns the limits and writes the result down.
 */
export function applyWeeklyReview(
  state: WorldState,
  output: WeeklyReviewOutput,
  today: string,
): WorldState {
  let next = state;

  if (output.needsMap && output.needsMap.length > 0) {
    next = {
      ...next,
      profile: { ...next.profile, needsMap: output.needsMap.slice(0, PLAN_LIMITS.maxStats) },
    };
  }

  if (output.stats && output.stats.length > 0) {
    const stats = [...next.stats];
    for (const stat of output.stats) {
      const entry: StatEntry = {
        id: stat.id,
        name: stat.name,
        value: stat.value,
        evidence: stat.evidence,
        delta: stat.delta ?? 0,
        history: stat.history && stat.history.length > 0 ? stat.history : [stat.value],
      };
      const index = stats.findIndex((existing) => existing.id === stat.id);
      if (index >= 0) stats[index] = entry;
      else stats.push(entry);
    }
    next = { ...next, stats: stats.slice(0, PLAN_LIMITS.maxStats) };
  }

  if (output.titles && output.titles.length > 0) {
    const titles = [...next.titles];
    for (const title of output.titles) {
      if (titles.some((existing) => existing.id === title.id)) continue;
      titles.push({ ...title, earnedAt: today });
    }
    next = { ...next, titles };
  }

  if (output.sets && output.sets.length > 0) {
    const sets = [...next.codexSets];
    for (const set of output.sets) {
      const index = sets.findIndex((existing) => existing.id === set.id);
      if (index >= 0) sets[index] = set;
      else sets.push(set);
    }
    next = { ...next, codexSets: sets };
  }

  return { ...next, lastReviewAt: today };
}

/* ------------------------------------------------------------------ *
 * Economy actions exposed to the UI
 * ------------------------------------------------------------------ */

export interface MarketPurchaseResult {
  ok: boolean;
  state: WorldState;
  error?: string;
}

/**
 * Market items code can honour. An item the code cannot deliver is never
 * sold, so no currency is ever spent on nothing.
 */
export function marketItemSupported(item: MarketStockItem): boolean {
  switch (item.type) {
    case 'streak-shield':
      return true;
    case 'quest-reroll':
      return item.effect?.type === 'reroll-quest';
    case 'rest-day-pass':
      return item.effect?.type === 'rest-day';
    case 'xp-boost':
      return item.effect?.type === 'xp-boost';
    case 'cooldown-lift':
      return item.effect?.type === 'lift-cooldown';
    case 'shard-exchange':
      return true;
    case 'access-unlock':
    default:
      // Chain unlocks need a chain in the world, and there is none yet.
      return false;
  }
}

export function buyMarketItem(state: WorldState, itemId: string, now: number = Date.now()): MarketPurchaseResult {
  const item = state.marketStock.find((entry) => entry.id === itemId);
  if (!item) return { ok: false, state, error: 'That item is no longer on the shelf.' };

  if (!marketItemSupported(item)) {
    return { ok: false, state, error: 'That item cannot be delivered yet.' };
  }

  // The shard exchange buys a pick, so the pool has to hold something first.
  if (item.type === 'shard-exchange' && state.gatePool.length === 0) {
    return { ok: false, state, error: 'The Gate has nothing to give yet.' };
  }

  const result = purchase(state.economy, item);
  if (!result.ok) return { ok: false, state, error: result.error };

  return { ok: true, state: applyMarketPurchase({ ...state, economy: result.economy }, item, now) };
}

/** Apply a bought item to the world. The currency is already spent. */
function applyMarketPurchase(state: WorldState, item: MarketStockItem, now: number): WorldState {
  let next = state;

  switch (item.type) {
    case 'streak-shield': {
      next = {
        ...next,
        economy: { ...next.economy, streakShields: next.economy.streakShields + 1 },
      };
      break;
    }

    case 'quest-reroll': {
      const questId = item.effect?.type === 'reroll-quest' ? item.effect.questId : undefined;
      if (!questId) break;
      const quest = findQuest(activePlan(next), questId);
      if (!quest) break;
      const { stakes: _stakes, isBoss: _isBoss, ...base } = quest;
      const replacement: Quest = {
        ...base,
        id: `${quest.id}-rerolled`,
        title: quest.twoMinute.title,
        objective: quest.twoMinute.objective,
        target: quest.twoMinute.target,
        timer: {
          ...quest.timer,
          minutes: Math.min(quest.timer.minutes, TWO_MINUTE_TARGET_MINUTES),
        },
        reward: {
          xp: Math.max(1, Math.round(quest.reward.xp * 0.25)),
          gold: Math.max(1, Math.round(quest.reward.gold * 0.25)),
          keys: quest.reward.keys,
        },
      };
      next = rerollQuest(next, questId, replacement);
      break;
    }

    case 'rest-day-pass': {
      const date = item.effect?.type === 'rest-day' ? item.effect.date : undefined;
      if (!date) break;
      next = makeRestDay(next, date);
      break;
    }

    case 'xp-boost': {
      if (item.effect?.type !== 'xp-boost') break;
      next = {
        ...next,
        boost: {
          multiplier: Math.min(1.5, Math.max(1, item.effect.multiplier)),
          until: now + item.effect.minutes * 60_000,
        },
      };
      break;
    }

    case 'cooldown-lift': {
      if (item.effect?.type !== 'lift-cooldown') break;
      next = {
        ...next,
        interrupts: next.interrupts.map((interrupt) =>
          interrupt.cooldownUntil && interrupt.cooldownUntil > now
            ? { ...interrupt, cooldownUntil: now }
            : interrupt,
        ),
      };
      break;
    }

    case 'shard-exchange': {
      const pull = guaranteedPull(next.gatePool);
      if (pull) next = grantGateItem(next, pull);
      break;
    }

    default:
      break;
  }

  return next;
}

/**
 * A rest day: the unfinished quests are withdrawn and the day is marked as a
 * rest day, so no stakes apply at close.
 */
function makeRestDay(state: WorldState, date: string): WorldState {
  const plan = state.plans[date];
  if (!plan) return state;

  const settled = new Set(
    Object.values(state.questRuntimes)
      .filter((runtime) => runtime.state === 'completed' || runtime.state === 'partial')
      .map((runtime) => runtime.questId),
  );

  const dungeons = plan.dungeons.map((dungeon) => ({
    ...dungeon,
    floors: dungeon.floors.filter((floor) => settled.has(floor.id)),
  }));
  const quests = plan.quests.filter((quest) => settled.has(quest.id));

  const questRuntimes = { ...state.questRuntimes };
  for (const quest of planQuests(plan)) {
    if (settled.has(quest.id)) continue;
    const runtime = questRuntimes[quest.id];
    if (!runtime) continue;
    questRuntimes[quest.id] = { ...runtime, state: 'declined' };
  }

  return {
    ...state,
    plans: { ...state.plans, [date]: { ...plan, dungeons, quests, dayType: 'rest' } },
    questRuntimes,
  };
}

/** Open a Gate. Keys come only from completed quests. */
export function pullGate(state: WorldState, rng: Rng = Math.random): WorldState {
  if (state.economy.keys < 1) return state;
  const result = performPull(state.gatePool, state.economy.pityCount, rng);
  if (!result) return state;

  const economy: EconomyState = {
    ...state.economy,
    keys: state.economy.keys - 1,
    pityCount: result.pityCount,
  };

  return grantGateItem({ ...state, economy }, result);
}

/** Put a won item in the codex, or turn it into shards when it repeats. */
function grantGateItem(state: WorldState, result: GatePullResult): WorldState {
  const existing = state.codex.find((entry) => entry.id === result.item.id);
  if (existing) {
    const shards = duplicateToShards(result.rarity);
    return {
      ...state,
      economy: { ...state.economy, shards: state.economy.shards + shards },
      lastPull: { ...result, duplicate: true, shardsGained: shards },
    };
  }

  const entry = toCodexEntry(result.item, new Date().toISOString());
  return {
    ...state,
    codex: [...state.codex, entry],
    lastPull: { ...result, duplicate: false },
  };
}

/* ------------------------------------------------------------------ *
 * Profile, settings and mode
 * ------------------------------------------------------------------ */

export function setMode(state: WorldState, mode: IntensityMode, today: string): WorldState {
  const rules = MODE_RULES[state.profile.mode];
  const isLowering =
    state.profile.mode === 'no-mercy' && mode !== 'no-mercy' ||
    state.profile.mode === 'hard' && mode === 'standard';
  if (isLowering && state.profile.modeLockedUntil && today < state.profile.modeLockedUntil) {
    return state;
  }
  void rules;
  // Going up is always instant. Locking in applies when a hard mode is picked.
  const lockedUntil =
    mode === 'standard' ? undefined : addDays(today, 7);
  return {
    ...state,
    profile: { ...state.profile, mode, ...(lockedUntil ? { modeLockedUntil: lockedUntil } : {}) },
  };
}

export function setPersona(state: WorldState, persona: PersonaId): WorldState {
  return { ...state, profile: { ...state.profile, persona } };
}

export function updateSettings(state: WorldState, patch: Partial<Settings>): WorldState {
  return { ...state, settings: { ...state.settings, ...patch } };
}

export function updateProfile(state: WorldState, patch: Partial<Profile>): WorldState {
  return { ...state, profile: { ...state.profile, ...patch } };
}

/** plan.md 10.7 — world phases across the taper. */
export function worldPhaseFor(daysSinceStart: number): WorldPhase {
  if (daysSinceStart < TAPER.calibrationDays) return 'awakening';
  if (daysSinceStart < TAPER.growthDays) return 'calibration';
  if (daysSinceStart < TAPER.plateauDays) return 'growth';
  if (daysSinceStart < TAPER.plateauDays + 30) return 'plateau';
  return 'maintenance';
}

/** The number of consecutive full days without a rest, recovery or catch-up day. */
export function consecutiveNonRestDays(state: WorldState): number {
  const dates = Object.keys(state.days).sort().reverse();
  let count = 0;
  for (const date of dates) {
    const plan = state.plans[date];
    if (!plan) continue;
    if (plan.dayType === 'rest' || plan.dayType === 'recovery' || plan.dayType === 'catch-up') {
      break;
    }
    count += 1;
  }
  return count;
}

/** Plan.md 7.5 restraint — a stat must declare the evidence that moves it. */
export function upsertStat(state: WorldState, stat: StatEntry): WorldState {
  const exists = state.stats.some((entry) => entry.id === stat.id);
  const stats = exists
    ? state.stats.map((entry) => (entry.id === stat.id ? { ...entry, ...stat } : entry))
    : [...state.stats, stat];
  if (stats.length > PLAN_LIMITS.maxStats) return state;
  return { ...state, stats };
}

export function addTitle(state: WorldState, title: TitleEntry): WorldState {
  if (state.titles.some((entry) => entry.id === title.id)) return state;
  return { ...state, titles: [...state.titles, title] };
}

/* ------------------------------------------------------------------ *
 * Time helpers used by the UI
 * ------------------------------------------------------------------ */

export function todayKey(now: number = Date.now()): string {
  return dateKey(new Date(now));
}

export function daysMissedSince(state: WorldState, today: string): number {
  const dates = Object.keys(state.days).filter((date) => state.days[date]?.state === 'missed');
  const last = dates.sort().pop();
  if (!last) return 0;
  return Math.max(0, daysBetween(last, today));
}

export function todayPlan(state: WorldState, now: number = Date.now()): Plan | undefined {
  const key = dateKey(new Date(now));
  return state.plans[key] ?? activePlan(state);
}

export function rankOf(state: WorldState): Rank {
  return state.economy.rank;
}
