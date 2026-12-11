/**
 * THE SYSTEM — the world state and the day loop.
 *
 * Source of truth: docs/plan.md 5 (the daily loop), 7 (the game layer),
 * 8 (modes), 10 (adaptation), 12 (memory), 14 (signals and states).
 *
 * Everything here is pure. The React layer owns IO and dispatch.
 */

import {
  budgetLeft,
  CLASS_CHANGE_RULES,
  CLOSED_PLAN_LIMIT,
  DAY_BUDGET_LIMITS,
  DAY_RULES,
  INTERRUPT_RULES,
  MODE_RULES,
  NO_BUDGET_USE,
  PLAN_LIMITS,
  QUESTION_ANSWER_LIMIT,
  QUESTION_RULES,
  TWO_MINUTE_TARGET_MINUTES,
  USAGE_SIGNAL_RULES,
  WORLD_HISTORY_LIMIT,
  spendBudget,
  totalQuestMinutes,
  type BudgetKind,
  type BudgetUse,
} from './budgets';
import { buildDayDigest, dayLabel } from './digest';
import { countNoun } from './copy';
import { daysSinceStart, phaseForDays, rollOddsFor } from './taper';
import {
  applyQuestReward,
  closeDayStreak,
  collapsedDungeonPenalty,
  createEconomy,
  missDayStreak,
  missedDayPenalty,
  questStakesPenalty,
  rollMultiplier,
  rollTier,
  smallerQuestReward,
  type Rng,
} from './economy';
import { performPull, toCodexEntry, duplicateToShards, guaranteedPull, poolHasRareOrBetter, activeSetPool, completedSets, type GatePoolItem, type GatePullResult } from './gates';
import { mergeCodexSets, mergeCodexSet, mergeGatePool, setsFromPool, STARTER_GATE_POOL } from './gatePool';
import { effortCapMinutes, overrideRules } from './overrides';
import { bookIds, boundedId, uniquePlanIds } from './planIds';
import { scaleDownPlan } from './validator';
import { purchase } from './market';
import {
  canTransitionQuest,
  isQuestDone,
  isQuestFailed,
  transitionDay,
  transitionDungeon,
  transitionPlan,
  transitionQuest,
} from './stateMachines';
import {
  addDays,
  addDaysKey,
  clockToMinutes,
  computeExpiry,
  computeTimerExpiry,
  dateKey,
  dateRange,
  isQuietTime,
  minutesOfDay,
  pastDeadline,
  weekKey,
  weekKeyOf,
} from './timers';
import { effectCanActOn, MODE_LOCK_DAYS } from './types';
import type {
  AwakeningOutput,
  ClassEntry,
  CodexEntry,
  CodexSet,
  DayDigest,
  DayRuntime,
  DebriefInput,
  Dungeon,
  DungeonRuntime,
  DungeonState,
  EconomyState,
  IntensityMode,
  InterruptRuntime,
  MarketStockItem,
  PersonaId,
  Plan,
  Quest,
  QuestReward,
  QuestRuntime,
  SealedEvent,
  Signal,
  SignalType,
  StatEntry,
  TitleEntry,
  TokenLedger,
  UsageDigest,
  UserOverride,
  WeeklyReviewOutput,
  WorldPhase,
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

/**
 * What the model read out of the letter.
 *
 * plan.md 10.1 — "The user can rewrite it every few months, since people
 * change." A reading of a letter the user has replaced is a reading of
 * something that is no longer true, so the lines the model wrote are kept
 * apart from the user's own words and carry the letter they were made from.
 *
 * The reading is the System's picture of the user. The user's own words are
 * on the profile itself. The two are never written over each other.
 */
export interface ProfileReading {
  /** The letter the reading was made from. */
  letter: string;
  goals: string[];
  baseline: string;
  schedule: string;
  constraints: string[];
  works: string[];
  fails: string[];
  avoid: string[];
  observations: string[];
}

/** The parts of the System's picture of the user. */
export type ProfileLineKind =
  | 'goals'
  | 'baseline'
  | 'schedule'
  | 'constraints'
  | 'works'
  | 'fails'
  | 'avoid'
  | 'observations';

export interface Profile {
  id: string;
  letter: string;
  /**
   * The goals the user wrote.
   *
   * The model reads the goals out of the letter and adds its own to the
   * list the planner reads. The two are kept apart: the user's own are here,
   * the model's are in the reading, and the list the planner reads is the
   * two together.
   */
  goals: string[];
  /**
   * What the model read out of the letter.
   *
   * The reading belongs to one letter. When the user writes a new one, the
   * reading is made again and the old lines go with it.
   */
  reading?: ProfileReading;
  /** Where the user starts, in their own words. */
  baseline: string;
  /** When the day can happen, in their own words. */
  schedule: string;
  /** What has failed before, in their own words. */
  failures: string;
  /**
   * plan.md 10.3 — "A profile on the user, written slowly and used
   * constantly: goals, constraints, patterns, what works, what fails, what
   * to avoid."
   *
   * The constraints, the works, the fails, the avoid list and the
   * observations are the model's lines, and they live in the reading.
   */
  needsMap: NeedArea[];
  persona: PersonaId;
  mode: IntensityMode;
  /**
   * The class the user holds.
   *
   * plan.md 7.5: a class is earned through behavior patterns, not given.
   * The weekly review may award one.
   */
  class?: ClassEntry;
  /** Date key until which the mode cannot be lowered. */
  modeLockedUntil?: string;
  worldPhase: WorldPhase;
  /** True once the Awakening has been completed. */
  onboarded: boolean;
  /**
   * plan.md 10.1 — "The AI distills it into the profile and archives the
   * original." Set when the letter has been distilled. A rewritten letter
   * clears it, and the letter is distilled again.
   */
  distilledAt?: number;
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
  /**
   * Set when the user turned a signal off on purpose.
   *
   * The system permission and the app's consent are two different things.
   * Granting Usage Access in the system settings and agreeing to share it
   * in the app are two acts. Once the user has said no here, the app never
   * turns the signal back on by itself, even when the system permission is
   * still granted.
   */
  usageOptOut?: boolean;
  healthOptOut?: boolean;
  haptics: boolean;
  /**
   * design.md 9: sound is optional and off by default in v1. The preference
   * is kept so a later version can honour it, but the app ships silent and
   * there is no sound toggle on the Settings screen.
   */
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
  /**
   * What the validator warned about in the last plan.
   *
   * A warning does not block the day, so without this the code's opinion of
   * the last plan would never reach the model. The notes live in the world
   * because the background worker plans the next day too, and it reads the
   * world and nothing else.
   */
  planNotes?: string[];
  /** Mid-day AI wakes used today. plan.md 14.3: they are rare. */
  midDayWakes: number;
  /** The wake triggers that already fired today. */
  wakeTriggersFired: string[];
  /** The most recent Gate pull, used by the reveal moment. */
  lastPull?: GatePullResult;
  /** The missed days and what they cost, shown on the Return screen. */
  missedTally?: MissedTally;
  /** Date key of the last weekly review. */
  lastReviewAt?: string;
  /**
   * The date key of the last digest that was written down to the memory.
   *
   * The mark lives in the world, not in a counter, so a restart does not
   * write the same day twice and a day that closes while the app is dead is
   * still written down once.
   */
  journaledThrough?: string;
  /** What the live day has spent of its budgets. */
  budget?: DayBudget;
  /**
   * What the shared usage digest said, the last time it was read.
   *
   * plan.md 7.3 and 14.1: the System catches the user scrolling, and the
   * code compresses the usage into a digest before anything else sees it.
   * The facts live in the world so the day loop and the sealed conditions
   * read the same numbers.
   */
  usage?: UsageFacts;
  /**
   * The unlocks that were earned and have not been shown yet.
   *
   * plan.md 20 lists the title-unlock window as a screen of its own. A class
   * is earned the same way a title is, and it opens the same window. The
   * unlock waits here until the user has seen it, so the moment plays once
   * and never twice.
   *
   * It is a queue and not a single slot because a night can earn more than
   * one: a weekly review may award four titles at once, and a finished set
   * grants one on top of them. One slot held all but the first of them, and
   * an unlock that arrived while another was waiting was dropped on the
   * floor. Every unlock earns its moment, one after the other.
   */
  pendingUnlocks?: UnlockEntry[];
  /**
   * What the model calls have cost.
   *
   * plan.md 14.3 — the token budget. The ledger is the world's own record of
   * the spend, so the night, the month and the Settings screen all read the
   * same numbers, and a restart does not hand the user a fresh budget.
   */
  tokens?: TokenLedger;
}

/**
 * A title or a class waiting for its window.
 *
 * The window shows the name and what it means. Nothing else.
 */
export interface UnlockEntry {
  kind: 'title' | 'class';
  id: string;
  name: string;
  description: string;
}

/**
 * Put an unlock on the queue.
 *
 * The queue is the app's promise that an earned unlock gets its moment. An
 * unlock that is already waiting is not queued twice: the window plays once
 * and never twice.
 *
 * Whether the unlock was earned at all is the caller's business — the title
 * list and the class are the record of that, and the callers read them
 * before they queue anything.
 */
export function queueUnlock(state: WorldState, entry: UnlockEntry): WorldState {
  const waiting = state.pendingUnlocks ?? [];
  if (waiting.some((unlock) => unlock.kind === entry.kind && unlock.id === entry.id)) return state;
  return { ...state, pendingUnlocks: [...waiting, entry] };
}

/**
 * The facts code takes from the usage digest.
 *
 * plan.md 16.4: summaries only, and only when the user shared the signal.
 * No app list ever crosses into the app.
 */
export interface UsageFacts {
  /** Minutes in social apps today. The proxy for scrolling. */
  scrollMinutes: number;
  /** The longest stretch today without touching the phone. */
  idleMinutes: number;
  /** When the digest was read. */
  at: number;
  /**
   * The local calendar day the facts belong to.
   *
   * The minutes are "today's" minutes. Yesterday's number must never
   * answer a condition about today, so the day is part of the facts.
   */
  date: string;
}

/** plan.md 5.5 — the facts of the gap, so the Return screen can state them. */
export interface MissedTally {
  dates: string[];
  xpLost: number;
  goldLost: number;
  rankDrop: boolean;
  /** How many of the missed days a streak shield absorbed. */
  shielded: number;
}

/**
 * plan.md 14.3 — what the day has spent of its budgets.
 *
 * The plan is checked when it is written, but the day also spends things
 * while it runs: an interrupt the System fires, a question card it asks, a
 * hidden quest it springs, a rewrite it asks for. The ledger is what the
 * day has actually spent, and it is the last word: a budget that is spent
 * stays spent, whatever the plan asked for.
 */
export interface DayBudget {
  /** The date the ledger belongs to. */
  date: string;
  /** What the day has spent. */
  used: BudgetUse;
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
    persona: 'system',
    mode: 'standard',
    worldPhase: 'awakening',
    onboarded: false,
    createdAt: new Date(now).toISOString(),
  };
}

/**
 * The System's picture of the user, or an empty one.
 *
 * A profile that has never been read has no picture yet, and the callers
 * that read it should not have to ask whether there is one.
 */
export function profileReading(profile: Profile): ProfileReading {
  return (
    profile.reading ?? {
      letter: '',
      goals: [],
      baseline: '',
      schedule: '',
      constraints: [],
      works: [],
      fails: [],
      avoid: [],
      observations: [],
    }
  );
}

/**
 * Is the reading of a letter the user has replaced?
 *
 * plan.md 10.1 — "The user can rewrite it every few months, since people
 * change." A reading made from the old letter is a picture of the person the
 * user used to be, and the app says so rather than pretending it is current.
 */
export function readingIsStale(profile: Profile): boolean {
  if (!profile.reading) return false;
  return profile.reading.letter !== profile.letter;
}

/**
 * The goals the planner reads: the user's own and the ones the model read.
 *
 * The user's goals come first. The model's are added after, and a goal both
 * wrote is one goal.
 */
export function profileGoals(profile: Profile): string[] {
  return [...new Set([...profile.goals, ...profileReading(profile).goals])];
}

/**
 * Where the user starts, as the planner reads it.
 *
 * The user's own words are the baseline. The model's reading of the letter
 * fills in what the user left empty, and nothing more: a baseline the user
 * wrote is never replaced by one the model inferred.
 */
export function profileBaseline(profile: Profile): string {
  const own = profile.baseline.trim();
  if (own.length > 0) return profile.baseline;
  return profileReading(profile).baseline;
}

/**
 * When the day can happen, as the planner reads it.
 *
 * The same rule as the baseline: the user's own words win.
 */
export function profileSchedule(profile: Profile): string {
  const own = profile.schedule.trim();
  if (own.length > 0) return profile.schedule;
  return profileReading(profile).schedule;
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
    midDayWakes: 0,
    wakeTriggersFired: [],
    budget: undefined,
  };
}

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

export function activePlan(state: WorldState): Plan | undefined {
  return state.activePlanDate ? state.plans[state.activePlanDate] : undefined;
}

/**
 * What the live day has spent of its budgets.
 *
 * A day with no ledger has spent nothing. The ledger belongs to one day:
 * a new day starts with a full set of budgets.
 */
export function budgetUsed(state: WorldState): BudgetUse {
  return state.budget?.used ?? NO_BUDGET_USE;
}

/** How much of one budget the day has left. */
export function dayBudgetLeft(state: WorldState, kind: BudgetKind): number {
  return budgetLeft(budgetUsed(state), kind);
}

/**
 * The question cards the user actually saw today.
 *
 * A card that is still waiting in the queue has not been seen yet, so it is
 * not counted here: it is counted as pending instead. The answers of earlier
 * days are left out, because the day they belong to is over.
 */
export function shownQuestions(state: WorldState, date: string): number {
  const openedAt = state.days[date]?.openedAt ?? 0;
  const answered = state.questionAnswers.filter((answer) => answer.at >= openedAt).length;
  return answered + state.questionSkips.length;
}

/**
 * Spend one unit of a budget.
 *
 * A budget that is spent stays spent: the call returns the world unchanged
 * when there is nothing left, so the caller can refuse the action.
 *
 * The ledger belongs to the live day. When there is no live day, the clock
 * the caller passes says which day the spend is for.
 */
export function spendDayBudget(
  state: WorldState,
  kind: BudgetKind,
  amount = 1,
  now: number = Date.now(),
): WorldState {
  const used = budgetUsed(state);
  if (budgetLeft(used, kind) <= 0) return state;
  const date = state.activePlanDate ?? dateKey(new Date(now));
  return {
    ...state,
    budget: { date, used: spendBudget(used, kind, amount) },
  };
}

export function planQuests(plan: Plan): Quest[] {
  return [...plan.dungeons.flatMap((dungeon) => dungeon.floors), ...plan.quests];
}

/**
 * The quests carried by sealed events. They stay invisible until the event
 * fires, but they are real quests once they do: they can be accepted, run,
 * completed and paid like any other.
 */
export function sealedQuests(plan: Plan): Quest[] {
  return plan.sealed
    .map((event) => event.quest)
    .filter((quest): quest is Quest => Boolean(quest));
}

/**
 * Every quest the day actually held: the plan's own quests and the sealed
 * quests that were revealed. A sealed quest nobody ever saw is not part of
 * the day, so it is not in the tally and it carries no stakes.
 *
 * The ids are unique. A sealed quest that shares an id with a quest of the
 * day is the same quest in two places, and the day would count it twice.
 */
export function dayQuests(state: WorldState, plan: Plan): Quest[] {
  const revealed = sealedQuests(plan).filter((quest) => state.questRuntimes[quest.id]);
  const seen = new Set<string>();
  return [...planQuests(plan), ...revealed].filter((quest) => {
    if (seen.has(quest.id)) return false;
    seen.add(quest.id);
    return true;
  });
}

export function findQuest(plan: Plan | undefined, questId: string): Quest | undefined {
  if (!plan) return undefined;
  const own = planQuests(plan).find((quest) => quest.id === questId);
  if (own) return own;
  // A sealed quest is a quest like any other once it has been revealed.
  return sealedQuests(plan).find((quest) => quest.id === questId);
}

export function findDungeon(plan: Plan | undefined, dungeonId: string): Dungeon | undefined {
  return plan?.dungeons.find((dungeon) => dungeon.id === dungeonId);
}

/**
 * The signal log is a log, not an archive.
 *
 * plan.md 14.1: the signals are the reason a run happened. They are written
 * down to the event log when the day closes, and the event log keeps the
 * last two hundred lines. The world's own copy grew for every quest, every
 * app open and every shared signal, forever, and it was persisted with the
 * world on every change.
 *
 * The cap keeps the recent signals and never drops a signal from a day that
 * is still open: that day has not been written down yet.
 */
export const SIGNAL_LOG_LIMIT = 400;

/** The dates of the days that have not closed yet. */
function openDayKeys(state: WorldState): Set<string> {
  const open = new Set<string>();
  for (const day of Object.values(state.days)) {
    if (day.state === 'planned' || day.state === 'active') open.add(day.date);
  }
  return open;
}

/** Trim the signal log to its limit, keeping the open days whole. */
export function trimSignals(state: WorldState, signals: Signal[]): Signal[] {
  if (signals.length <= SIGNAL_LOG_LIMIT) return signals;
  const open = openDayKeys(state);
  const kept = signals.filter((signal) => open.has(dateKey(new Date(signal.at))));
  const closed = signals.filter((signal) => !open.has(dateKey(new Date(signal.at))));
  const room = Math.max(0, SIGNAL_LOG_LIMIT - kept.length);
  return [...kept, ...closed.slice(-room)].sort((a, b) => a.at - b.at);
}

/**
 * Record an event of the day.
 *
 * The clock is the caller's. The engine does not read the phone's clock: an
 * event belongs to the day it happened in, and the caller is the one that
 * knows which day that is.
 */
function emit(
  state: WorldState,
  type: SignalType,
  reason: string,
  now: number,
  payload?: Record<string, unknown>,
): WorldState {
  const signal: Signal = { type, at: now, reason, ...(payload ? { payload } : {}) };
  const signals = trimSignals(state, [...state.signals, signal]);
  return { ...state, signals };
}

/**
 * Record a signal that came from outside the quest loop.
 *
 * plan.md 14.1: every signal arrives as an event with a reason for the run.
 * The app opening, a shared signal being read and the weekly review coming
 * due are all signals, and they are recorded the same way the quest signals
 * are.
 */
export function noteSignal(
  state: WorldState,
  type: SignalType,
  reason: string,
  now: number,
  payload?: Record<string, unknown>,
): WorldState {
  const signal: Signal = { type, at: now, reason, ...(payload ? { payload } : {}) };
  const signals = trimSignals(state, [...state.signals, signal]);
  return { ...state, signals };
}

/**
 * Take the facts out of a usage digest.
 *
 * The digest is a summary: minutes in social apps and the longest stretch
 * without use. Nothing else crosses the bridge.
 *
 * The facts belong to one calendar day. The day is part of them, so a
 * stale read from yesterday can never answer a condition about today.
 */
export function usageFactsFrom(
  usage: UsageDigest | undefined,
  now: number,
  date: string = dateKey(new Date(now)),
): UsageFacts | undefined {
  if (!usage || !usage.granted) return undefined;
  return {
    scrollMinutes: Math.max(0, Math.round(usage.socialMinutes)),
    idleMinutes: Math.max(0, Math.round(usage.longestIdleMinutes)),
    at: now,
    date,
  };
}

/**
 * The facts, when they belong to the day being run.
 *
 * The conditions ask about today. Yesterday's minutes are not today's
 * minutes, so a day that changed drops them.
 */
export function usageFactsFor(state: WorldState, date: string): UsageFacts | undefined {
  const facts = state.usage;
  if (!facts || facts.date !== date) return undefined;
  return facts;
}

/**
 * Record what the usage digest said.
 *
 * plan.md 14.1: `idle_detected` and `scroll_threshold_hit` are computed by
 * code from the usage, never by the model. The thresholds are tuning
 * numbers, and the signal is written once per crossing, not once per read:
 * the user is not told every five minutes that they are still scrolling.
 */
export function noteUsage(state: WorldState, facts: UsageFacts, now: number): WorldState {
  // The previous reading only counts when it is from the same day. A new
  // day starts with no history, so the first reading of the day can cross
  // the line on its own.
  const previous = state.usage?.date === facts.date ? state.usage : undefined;
  let next: WorldState = { ...state, usage: facts };

  // A crossing, not a level. The first read of the day counts as a crossing
  // when the number is already over the line: the day started that way.
  const crossed = (limit: number, value: number, before: number | undefined): boolean =>
    value >= limit && (before === undefined || before < limit);

  if (crossed(USAGE_SIGNAL_RULES.scrollMinutes, facts.scrollMinutes, previous?.scrollMinutes)) {
    next = noteSignal(
      next,
      'scroll_threshold_hit',
      `${countNoun(facts.scrollMinutes, 'minute')} of scrolling today`,
      now,
      { minutes: facts.scrollMinutes },
    );
  }
  if (crossed(USAGE_SIGNAL_RULES.idleMinutes, facts.idleMinutes, previous?.idleMinutes)) {
    next = noteSignal(
      next,
      'idle_detected',
      `${countNoun(facts.idleMinutes, 'minute')} without use`,
      now,
      { minutes: facts.idleMinutes },
    );
  }
  return next;
}

/* ------------------------------------------------------------------ *
 * Activating a plan
 * ------------------------------------------------------------------ */

/**
 * The shelf of the day.
 *
 * A new plan brings a new stock, and the stock that was on the shelf is
 * replaced by it. What was already bought stays bought: the sold mark is
 * carried over by id, so a rewrite of the day cannot put an item the user
 * has paid for back on the shelf.
 */
export function mergeShelf(previous: MarketStockItem[], incoming: MarketStockItem[]): MarketStockItem[] {
  const sold = new Set(previous.filter((item) => item.sold).map((item) => item.id));
  return incoming.map((item) => (sold.has(item.id) ? { ...item, sold: true } : item));
}

/**
 * Put a validated plan on the stage. Quests start as `offered`, the day
 * starts as `active`, and the first dungeon is discovered.
 *
 * Two days can sit in the plan book side by side, and the model is free to
 * write the same quest id in both. The world keeps one runtime table, so a
 * day that goes on the stage takes its ids with it.
 */
export function activatePlan(state: WorldState, rawPlan: Plan, now: number): WorldState {
  const plan = uniquePlanIds(rawPlan, bookIds(state.plans, rawPlan.date));

  /**
   * A day goes live once.
   *
   * plan.md 5.3: `planned → active → closed`. A day that is already live
   * must not be opened a second time: going live again would hand the day
   * a fresh set of runtimes and throw away the work the user has already
   * done. A day that is closed stays closed — one day, one close, one
   * digest.
   */
  const existingDay = state.days[plan.date];
  if (existingDay && existingDay.state !== 'planned') return state;

  /**
   * The plan's own state machine.
   *
   * plan.md 14.2: the plan moves `validated → active → amended → closed`.
   * The table in `stateMachines.ts` is that rule, and the engine runs it
   * instead of writing the new state by hand: a plan that is already closed
   * does not go back on the stage, and a plan that was never validated does
   * not skip the step.
   */
  const transition = transitionPlan(plan.state, 'active');
  if (!transition.ok) return state;

  const own = planQuests(plan);
  const ownIds = new Set(own.map((quest) => quest.id));

  // The runtimes of the day being activated start fresh. The runtimes of
  // another day that is still open are kept: a staged second day can go
  // live while the first day was never closed, and the work the user did in
  // that day must not disappear. Settled runtimes are dropped — the digest
  // already holds them.
  const questRuntimes: Record<string, QuestRuntime> = {};
  for (const [id, runtime] of Object.entries(state.questRuntimes)) {
    if (ownIds.has(id)) continue;
    if (runtime.state === 'accepted' || runtime.state === 'in-progress') {
      questRuntimes[id] = runtime;
    }
  }
  for (const quest of own) {
    questRuntimes[quest.id] = { questId: quest.id, state: 'offered', pausedMinutes: 0 };
  }

  const ownDungeonIds = new Set(plan.dungeons.map((dungeon) => dungeon.id));
  const dungeonRuntimes: Record<string, DungeonRuntime> = {};
  for (const [id, runtime] of Object.entries(state.dungeonRuntimes)) {
    if (ownDungeonIds.has(id)) continue;
    if (
      runtime.state === 'discovered' ||
      runtime.state === 'open' ||
      runtime.state === 'entered' ||
      runtime.state === 'floor-cleared' ||
      runtime.state === 'boss'
    ) {
      dungeonRuntimes[id] = runtime;
    }
  }
  for (const dungeon of plan.dungeons) {
    dungeonRuntimes[dungeon.id] = {
      dungeonId: dungeon.id,
      // A dungeon that waits for an entry condition starts shut. The dungeon
      // without one is open from the first moment.
      state:
        dungeon.id === plan.dungeons[0]?.id && !dungeon.entryCondition ? 'discovered' : 'locked',
      currentFloorIndex: 0,
    };
  }

  /**
   * The day goes live through the day's own table.
   *
   * plan.md 5.3: `planned → active`. The day is created here, so it starts
   * as a planned day and is moved on by the same rule every other day move
   * is.
   */
  const dayTransition = transitionDay('planned', 'active');
  if (!dayTransition.ok) return state;

  const day: DayRuntime = {
    date: plan.date,
    state: dayTransition.state,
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
    // The stored plan is merged under the new one, so a mark the code put on
    // the plan — the reveal that has already played — survives the day
    // going live.
    plans: {
      ...state.plans,
      [plan.date]: { ...state.plans[plan.date], ...plan, state: transition.state },
    },
    activePlanDate: plan.date,
    days: { ...state.days, [plan.date]: day },
    questRuntimes,
    dungeonRuntimes,
    interrupts,
    gatePool,
    codexSets: mergeCodexSets(state.codexSets, gatePool),
    marketStock:
      plan.marketStock.length > 0
        ? mergeShelf(state.marketStock, plan.marketStock)
        : state.marketStock,
    questionQueue: plan.questionCards.map((card) => card.id),
    questionSkips: [],
    // plan.md 10.7 — the phase is current the moment the day goes live.
    profile: { ...state.profile, worldPhase: phaseOf(state, plan.date) },
    // A new day starts with a fresh mid-day wake budget.
    midDayWakes: 0,
    wakeTriggersFired: [],
    // A new day starts with a fresh set of budgets. The plan's own question
    // cards are on the stage from the first moment, so they are spent from
    // the first moment too.
    budget: {
      date: plan.date,
      used: { ...NO_BUDGET_USE, questions: plan.questionCards.length },
    },
  };

  next = emit(next, 'schedule_trigger_fired', 'plan live', now, { date: plan.date });
  return next;
}

/* ------------------------------------------------------------------ *
 * Quest lifecycle
 * ------------------------------------------------------------------ */

/**
 * A floor beyond the current one is locked. The rule lives in the engine, so
 * the UI cannot offer a floor the dungeon has not opened yet.
 *
 * A floor that was already cleared is never locked: the work is done and the
 * screen has to show it as done, not as a closed door. A broken dungeon stays
 * closed — the floors under it cannot be entered.
 */
export function isFloorLocked(state: WorldState, quest: Quest | undefined, now: number = Date.now()): boolean {
  if (!quest || !quest.floorId) return false;
  const questRuntime = state.questRuntimes[quest.id];
  if (questRuntime && isQuestDone(questRuntime.state)) {
    return false;
  }
  const runtime = state.dungeonRuntimes[quest.floorId];
  if (!runtime) return true;
  if (runtime.state === 'cleared') return false;
  // The dungeon collapsed: the floors under it are closed for good.
  if (runtime.state === 'collapsed') return true;
  const dungeon = findDungeon(activePlan(state), quest.floorId);
  if (!dungeon) return false;
  const index = dungeon.floors.findIndex((floor) => floor.id === quest.id);
  if (index < 0) return false;
  // The work was taken on before the dungeon shut. The user keeps it.
  if (
    questRuntime &&
    (questRuntime.state === 'accepted' || questRuntime.state === 'in-progress')
  ) {
    return false;
  }
  // The door into the dungeon. The first floor waits for the dungeon to open:
  // the window it belongs to, and the entry condition it waits for. The
  // floors under it are held by the dungeon order, not by the door.
  if (index === 0 && !dungeonOpen(state, dungeon, now)) return true;
  return index > runtime.currentFloorIndex;
}

/**
 * The dungeon this floor belongs to collapsed.
 *
 * The screen asks the engine why a floor is closed: a floor under a
 * collapsed dungeon is closed for a different reason than one under a floor
 * that was never cleared.
 */
export function dungeonBroken(state: WorldState, quest: Quest | undefined): boolean {
  if (!quest?.floorId) return false;
  return state.dungeonRuntimes[quest.floorId]?.state === 'collapsed';
}

export function acceptQuest(state: WorldState, questId: string, now: number): WorldState {
  const runtime = state.questRuntimes[questId];
  if (!runtime) return state;
  // A locked floor cannot be accepted, whatever the screen offers.
  if (isFloorLocked(state, findQuest(activePlan(state), questId), now)) return state;
  const next = transitionQuest(runtime.state, 'accepted');
  if (!next.ok) return state;

  const plan = activePlan(state);
  const quest = findQuest(plan, questId);
  // The deadline belongs to the quest's day: a quest accepted after its
  // deadline is over, and its timer does not run into the next day.
  const expiresAt = quest ? computeExpiry(quest, now, undefined, plan?.date) : undefined;

  // A quest that is already over cannot be taken on. The user never had the
  // time for it, so it costs them nothing either.
  if (expiresAt !== undefined && expiresAt <= now) {
    const expired = transitionQuest(runtime.state, 'expired');
    if (!expired.ok) return state;
    const gone: WorldState = {
      ...state,
      questRuntimes: {
        ...state.questRuntimes,
        [questId]: { ...runtime, state: expired.state, expiresAt },
      },
    };
    return emit(gone, 'quest_expired', 'the deadline had passed', now, { questId });
  }

  let updated: WorldState = {
    ...state,
    questRuntimes: {
      ...state.questRuntimes,
      [questId]: {
        ...runtime,
        state: next.state,
        acceptedAt: now,
        ...(expiresAt ? { expiresAt } : {}),
        ...(quest ? { timerKind: quest.timer.kind } : {}),
      },
    },
  };
  // Taking a floor enters the dungeon: the dungeon's own state moves with it.
  updated = enterDungeonForFloor(updated, quest);
  updated = emit(updated, 'quest_accepted', 'quest accepted', now, { questId });
  return updated;
}

export function startQuest(state: WorldState, questId: string, now: number): WorldState {
  const runtime = state.questRuntimes[questId];
  if (!runtime) return state;
  if (runtime.state === 'accepted') {
    if (isFloorLocked(state, findQuest(activePlan(state), questId), now)) return state;
    // A quest whose clock ran out cannot be started. It expired instead.
    if (pastDeadline(runtime, now)) return expireQuest(state, questId, now);
    const next = transitionQuest(runtime.state, 'in-progress');
    if (!next.ok) return state;
    const plan = activePlan(state);
    const quest = findQuest(plan, questId);
    const expiresAt =
      quest && runtime.expiresAt
        ? runtime.expiresAt
        : quest
          ? computeExpiry(quest, now, undefined, plan?.date)
          : undefined;
    const started: WorldState = {
      ...state,
      questRuntimes: {
        ...state.questRuntimes,
        [questId]: {
          ...runtime,
          state: next.state,
          startedAt: now,
          ...(expiresAt ? { expiresAt } : {}),
          ...(quest ? { timerKind: runtime.timerKind ?? quest.timer.kind } : {}),
        },
      },
    };
    return enterDungeonForFloor(started, quest);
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
  // The clock decides. A quest whose time ran out is not completed: it
  // expired (plan.md 7.1). The expiry is the engine's and not the tick's,
  // so the answer does not depend on when the app happened to notice.
  if (pastDeadline(runtime, now)) return expireQuest(state, questId, now);
  const next = transitionQuest(runtime.state, 'completed');
  if (!next.ok) return state;

  const quest = findQuest(activePlan(state), questId);
  if (!quest) return state;

  // plan.md 9.6 — the taper. The game layer fades as the habit solidifies,
  // so the roll gets rarer in the later phases.
  const tier = rollTier(rng, rollOddsFor(state.profile.worldPhase));
  // The two-minute version is worth a quarter of the quest it stands in for:
  // the market says so in as many words, and the fallback is the same swap.
  const written = runtime.usedTwoMinute ? smallerQuestReward(quest.reward) : quest.reward;
  const reward = applyQuestReward(state.economy, boostedReward(state, written, now), tier);

  let updated: WorldState = {
    ...state,
    economy: reward.economy,
    questRuntimes: {
      ...state.questRuntimes,
      [questId]: {
        ...runtime,
        state: next.state,
        completedAt: now,
        roll: tier,
        // What the purse received, after the roll and the boost. The screen
        // shows this, not the written reward.
        paid: { xp: reward.xpGained, gold: reward.goldGained, keys: reward.keysGained },
      },
    },
  };

  // The floor is cleared, and the dungeon moves on.
  updated = advanceDungeonForFloor(updated, quest, true);
  updated = emit(updated, 'quest_completed', 'quest complete', now, { questId, tier });

  return updated;
}

/**
 * A bought xp boost applies to the xp of a quest completed while it runs.
 * The boost never touches gold or keys. The multiplier never stacks: a
 * second boost does not make the xp twice as high, it makes the boost last
 * longer.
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
  // The clock decides here too: half of a quest whose time ran out is not
  // half of a quest, it is a quest that ran out of time.
  if (pastDeadline(runtime, now)) return expireQuest(state, questId, now);
  const next = transitionQuest(runtime.state, 'partial');
  if (!next.ok) return state;

  const quest = findQuest(activePlan(state), questId);
  if (!quest) return state;

  // The two-minute version is worth a quarter of the quest, and a partial is
  // worth half of what the run was worth.
  const base = runtime.usedTwoMinute ? smallerQuestReward(quest.reward) : quest.reward;

  // A bought xp boost applies to a partial exactly as it applies to a
  // complete one: the market says "multiplies xp by 1.5 for 60 minutes", and
  // a quest that is half done inside that window is still xp the boost
  // touches. The boost was paid for.
  const reward = applyQuestReward(
    state.economy,
    boostedReward(
      state,
      {
        xp: Math.round(base.xp * 0.5),
        gold: Math.round(base.gold * 0.5),
        keys: base.keys,
      },
      now,
    ),
    'normal',
  );

  let updated: WorldState = {
    ...state,
    economy: reward.economy,
    questRuntimes: {
      ...state.questRuntimes,
      [questId]: {
        ...runtime,
        state: next.state,
        completedAt: now,
        roll: 'normal',
        // What the purse received: half of xp and gold, the full key.
        paid: { xp: reward.xpGained, gold: reward.goldGained, keys: reward.keysGained },
      },
    },
  };
  updated = advanceDungeonForFloor(updated, quest, false);
  updated = emit(updated, 'quest_completed', 'quest partial', now, { questId });
  return updated;
}

/** Decline a quest. Stakes apply according to the mode. */
export function declineQuest(state: WorldState, questId: string, now: number): WorldState {
  const runtime = state.questRuntimes[questId];
  if (!runtime) return state;
  const next = transitionQuest(runtime.state, 'declined');
  if (!next.ok) return state;

  const quest = findQuest(activePlan(state), questId);
  const mode = state.profile.mode;
  const rules = MODE_RULES[mode];
  // plan.md 8 — No Mercy hands the quest back. The dodge is not the end of
  // the bet: the quest returns and the stakes rise with every dodge.
  const returns = rules.dodgedQuestReturns;
  const declines = (runtime.declines ?? 0) + 1;

  let economy = state.economy;
  let paidStakes: QuestReward | undefined;
  // An override voids the stakes. Declining is not a failure today. The
  // two-minute version carries none either: it is the way into the work,
  // not a bet on it.
  if (
    quest?.stakes &&
    !runtime.usedTwoMinute &&
    !overrideRules(state.settings.override).voidStakes
  ) {
    // plan.md 8 — Hard calls a dodge out and raises the stake; No Mercy
    // raises it too and hands the quest back. The number the quest is
    // offered at is the number the dodge costs.
    const penalty = questStakesPenalty(
      economy,
      quest.stakes,
      mode,
      weekKey(new Date(now)),
      declines - 1,
    );
    // The purse before the penalty, so the keys that were actually taken
    // can be counted.
    const before = economy;
    economy = penalty.economy;
    // What was actually taken, not what the stake said. The weekly cap and
    // the purse decide the real number, and the screen shows this one.
    paidStakes = {
      xp: penalty.xpLost,
      gold: penalty.goldLost,
      keys: Math.max(0, before.keys - penalty.economy.keys),
    };
  }

  // plan.md 7.2 — a dungeon that is broken mid-day collapses there and then.
  // The quest that comes back is a different matter: the dungeon waits.
  const dungeonRuntimes = returns
    ? state.dungeonRuntimes
    : collapseDungeon(state.dungeonRuntimes, quest?.floorId, now);

  const updated: WorldState = {
    ...state,
    economy,
    dungeonRuntimes,
    questRuntimes: {
      ...state.questRuntimes,
      [questId]: {
        ...runtime,
        // The quest that comes back is offered again. The state machine never
        // sees an illegal state: the dodge is validated, and the mode says
        // the quest stays on the table.
        state: returns ? 'offered' : next.state,
        declines,
        ...(paidStakes ? { paidStakes } : {}),
      },
    },
  };
  return emit(updated, 'quest_declined', 'quest declined', now, { questId, declines });
}

/**
 * Collapse one dungeon.
 *
 * plan.md 7.2: the floors under a broken dungeon are closed. The transition
 * table decides whether the state can move; a dungeon that was never
 * entered cannot collapse from 'locked'.
 */
function collapseDungeon(
  runtimes: Record<string, DungeonRuntime>,
  floorId: string | undefined,
  now: number,
): Record<string, DungeonRuntime> {
  if (!floorId) return runtimes;
  const runtime = runtimes[floorId];
  if (!runtime) return runtimes;
  if (runtime.state === 'collapsed' || runtime.state === 'cleared' || runtime.state === 'locked') {
    return runtimes;
  }
  let state: DungeonState = runtime.state;
  if (state === 'discovered') {
    const opened = transitionDungeon(state, 'open');
    if (opened.ok) state = opened.state;
  }
  const transition = transitionDungeon(state, 'collapsed');
  if (!transition.ok) return runtimes;
  return {
    ...runtimes,
    [floorId]: { ...runtime, state: transition.state, collapsedAt: now },
  };
}

/**
 * Use the two-minute version of a quest.
 *
 * The two-minute version is a smaller quest with its own clock: two minutes,
 * not the hour the plan asked for. It goes through the same door as every
 * other quest — accepted, then running — so the state machine still holds.
 *
 * The clock is its own: a window of two awake minutes, so the night still
 * does not count. The run says so, and the screen reads the run's clock
 * rather than the clock the plan wrote.
 */
export function useTwoMinuteVersion(state: WorldState, questId: string, now: number): WorldState {
  const runtime = state.questRuntimes[questId];
  if (!runtime) return state;

  // A locked floor cannot be taken on, whatever door the user comes in by.
  if (isFloorLocked(state, findQuest(activePlan(state), questId), now)) return state;

  // A quest whose clock ran out is over. The smaller version is a way into
  // the work, not a way around the deadline.
  if (pastDeadline(runtime, now)) return state;

  // The fallback is offered before the work starts and after it was taken
  // on: a quest that was accepted and not started can still be made the
  // smaller one. A quest that is already running cannot.
  if (runtime.state === 'offered') {
    const accepted = transitionQuest(runtime.state, 'accepted');
    if (!accepted.ok) return state;
  } else if (runtime.state !== 'accepted') {
    return state;
  }
  const running = transitionQuest('accepted', 'in-progress');
  if (!running.ok) return state;

  const quest = findQuest(activePlan(state), questId);
  // The smaller quest runs on its own clock, so the expiry is worked out
  // from the timer rather than from the quest the plan wrote.
  const expiresAt = computeTimerExpiry(
    { kind: 'start-within', minutes: TWO_MINUTE_TARGET_MINUTES },
    now,
  );
  const smallerState: WorldState = {
    ...state,
    questRuntimes: {
      ...state.questRuntimes,
      [questId]: {
        ...runtime,
        state: running.state,
        usedTwoMinute: true,
        acceptedAt: runtime.acceptedAt ?? now,
        startedAt: now,
        expiresAt,
        timerKind: 'start-within',
      },
    },
  };
  // The smaller quest still enters the dungeon: the dungeon moved when the
  // work was taken on, not when the full version was.
  return enterDungeonForFloor(smallerState, quest);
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

/**
 * Is a moment inside a window?
 *
 * The window is the part of the day the content belongs to. A window that
 * wraps past midnight is a night window: it opens in the evening and shuts
 * in the morning. A window with a broken clock never opens.
 */
export function windowOpen(window: { start: string; end: string }, now: number): boolean {
  const start = clockToMinutes(window.start);
  const end = clockToMinutes(window.end);
  if (Number.isNaN(start) || Number.isNaN(end)) return false;
  const current = minutesOfDay(now);
  if (start <= end) return current >= start && current <= end;
  return current >= start || current <= end;
}

/**
 * plan.md 7.2 — a dungeon waits for its entry condition.
 *
 * The condition is one the engine can evaluate, so the dungeon opens when it
 * holds and stays shut when it does not. A dungeon with no condition is open
 * from the start.
 */
export function dungeonEntryHolds(state: WorldState, dungeon: Dungeon, now: number): boolean {
  const condition = dungeon.entryCondition;
  if (!condition) return true;
  const plan = activePlan(state);
  if (!plan) return false;
  const facts = usageFactsFor(state, plan.date);
  return conditionHolds(condition, plan, state.questRuntimes, minutesOfDay(now), {
    scrollMinutes: facts?.scrollMinutes ?? 0,
    idleMinutes: facts?.idleMinutes ?? 0,
    completions: Object.values(state.questRuntimes).filter(
      (runtime) => runtime.state === 'completed',
    ).length,
    streak: state.economy.streak,
  });
}

/**
 * Is the dungeon open right now?
 *
 * Two things gate the door: the window the dungeon belongs to, and the entry
 * condition it waits for. Both are written by the plan and read by code, so
 * the screen and the engine cannot disagree about whether the dungeon is
 * there.
 */
export function dungeonOpen(state: WorldState, dungeon: Dungeon, now: number): boolean {
  if (!windowOpen(dungeon.window, now)) return false;
  return dungeonEntryHolds(state, dungeon, now);
}

/**
 * Open the dungeon whose moment has come.
 *
 * A dungeon with an entry condition starts locked and opens when the
 * condition holds. The state machine moves it from 'locked' to 'discovered',
 * which is the same door a dungeon without a condition walks through on its
 * first floor. The window is not part of this: a window opens and shuts
 * again, and the dungeon does not.
 */
export function openDungeons(state: WorldState, now: number): WorldState {
  const plan = activePlan(state);
  if (!plan) return state;
  // One dungeon a day. The others are closed for good.
  const dungeon = plan.dungeons[0];
  if (!dungeon || !dungeon.entryCondition) return state;
  const runtime = state.dungeonRuntimes[dungeon.id];
  if (!runtime || runtime.state !== 'locked') return state;
  if (!dungeonEntryHolds(state, dungeon, now)) return state;
  const transition = transitionDungeon('locked', 'discovered');
  if (!transition.ok) return state;
  return {
    ...state,
    dungeonRuntimes: {
      ...state.dungeonRuntimes,
      [dungeon.id]: { ...runtime, state: transition.state },
    },
  };
}

/**
 * plan.md 7.2 — the dungeon opens when the user enters it.
 *
 * The dungeon has its own states and they only mean something if they run:
 * discovered, open, entered, floor-cleared, boss, cleared. Taking a floor
 * is what moves the dungeon on, so the state is advanced here and not left
 * at 'discovered' for the whole day.
 */
function enterDungeonForFloor(state: WorldState, quest: Quest | undefined): WorldState {
  if (!quest?.floorId) return state;
  const dungeon = findDungeon(activePlan(state), quest.floorId);
  if (!dungeon) return state;
  const runtime = state.dungeonRuntimes[dungeon.id];
  if (!runtime) return state;

  const isBoss = bossFloorId(dungeon) === quest.id;
  let nextState = runtime.state;

  if (nextState === 'discovered') {
    const opened = transitionDungeon(nextState, 'open');
    if (opened.ok) nextState = opened.state;
  }
  if (nextState === 'open') {
    const entered = transitionDungeon(nextState, 'entered');
    if (entered.ok) nextState = entered.state;
  } else if (nextState === 'floor-cleared') {
    const entered = transitionDungeon(nextState, isBoss ? 'boss' : 'entered');
    if (entered.ok) nextState = entered.state;
  }

  if (nextState === runtime.state) return state;
  return {
    ...state,
    dungeonRuntimes: {
      ...state.dungeonRuntimes,
      [dungeon.id]: { ...runtime, state: nextState },
    },
  };
}

/**
 * The floor that ends the dungeon: the flagged boss floor, or the last one.
 *
 * Exported because the screens ask the engine what the boss is, instead of
 * guessing. A plan that flags no boss still has one — the last floor — and
 * the moment that clears it has to be the same moment everywhere.
 */
export function bossFloorId(dungeon: Dungeon): string | undefined {
  const flagged = dungeon.floors.find((floor) => floor.isBoss === true);
  return (flagged ?? dungeon.floors[dungeon.floors.length - 1])?.id;
}

/**
 * Why the dungeon is shut.
 *
 * 'window' means the dungeon is not open at this hour. 'condition' means the
 * moment it waits for has not come. The screen asks, so the reason on the
 * screen and the reason in the engine cannot drift apart.
 */
export function dungeonWaitReason(
  state: WorldState,
  dungeon: Dungeon,
  now: number,
): 'window' | 'condition' | undefined {
  if (dungeonOpen(state, dungeon, now)) return undefined;
  if (dungeon.entryCondition && !dungeonEntryHolds(state, dungeon, now)) return 'condition';
  return 'window';
}

/**
 * plan.md 7.2 — a cleared dungeon pays the dungeon's own reward.
 *
 * The floor rewards are paid one by one. The dungeon's reward is paid when the
 * dungeon is done, and it is a flat bonus: no roll on it, and no bought boost
 * on it, because the plan wrote the number and the number is the number.
 */
function payDungeonReward(state: WorldState, dungeon: Dungeon): WorldState {
  const reward = applyQuestReward(state.economy, dungeon.reward, 'normal');
  return { ...state, economy: reward.economy };
}

function advanceDungeonForFloor(state: WorldState, quest: Quest, cleared: boolean): WorldState {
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
    const transition = transitionDungeon(nextState, 'cleared');
    if (transition.ok) nextState = transition.state;
  } else {
    // The dungeon's own states run: a cleared floor moves the dungeon on,
    // whatever it was doing before.
    if (nextState === 'discovered') {
      const opened = transitionDungeon(nextState, 'open');
      if (opened.ok) nextState = opened.state;
    }
    if (nextState === 'open') {
      const entered = transitionDungeon(nextState, 'entered');
      if (entered.ok) nextState = entered.state;
    }
    const transition = transitionDungeon(nextState, 'floor-cleared');
    if (transition.ok) nextState = transition.state;
  }

  const dungeonRuntimes = {
    ...state.dungeonRuntimes,
    [dungeon.id]: { ...runtime, state: nextState, currentFloorIndex: nextIndex },
  };

  let updated: WorldState = { ...state, dungeonRuntimes };
  // The dungeon's reward is paid for a dungeon that was walked, not for a dungeon
  // that was half walked.
  if (cleared && nextState === 'cleared' && runtime.state !== 'cleared') {
    updated = payDungeonReward(updated, dungeon);
  }
  return updated;
}

/**
 * plan.md 7.2 — a dungeon that is not cleared in time collapses.
 *
 * The dungeon does not stay open after the day is over. A dungeon the user
 * never entered collapses too: it was on the table and it was not cleared.
 * The digest says so, and the planner reads it.
 */
function collapseDungeons(
  runtimes: Record<string, DungeonRuntime>,
  now: number,
): { runtimes: Record<string, DungeonRuntime>; collapsed: string[] } {
  const next: Record<string, DungeonRuntime> = {};
  const collapsed: string[] = [];

  for (const [id, runtime] of Object.entries(runtimes)) {
    let state = runtime.state;
    const finished =
      state === 'locked' || state === 'cleared' || state === 'collapsed' || state === 'abandoned';
    if (!finished) {
      if (state === 'discovered') {
        const opened = transitionDungeon(state, 'open');
        if (opened.ok) state = opened.state;
      }
      const transition = transitionDungeon(state, 'collapsed');
      if (transition.ok) {
        state = transition.state;
        collapsed.push(id);
      }
    }
    next[id] = state === runtime.state ? runtime : { ...runtime, state, collapsedAt: now };
  }

  return { runtimes: next, collapsed };
}

/* ------------------------------------------------------------------ *
 * Expiry
 * ------------------------------------------------------------------ */

/**
 * Expire one quest: the clock ran out and the quest is over.
 *
 * plan.md 7.1 — a quest that runs out of time enters the expired state.
 * The stakes are paid, unless an override voids them or the run was the
 * two-minute version, which is a fallback and not a bet.
 */
/**
 * Expire a quest whose timer has run out.
 *
 * An interrupt that brought the quest is the same moment: the System asked
 * for something and the time for it is gone, so the interrupt is over too.
 * The takeover kept offering the choice after the clock had run out, and a
 * choice that cannot be taken is a door that does not open.
 */
export function expireQuest(state: WorldState, questId: string, now: number): WorldState {
  const runtime = state.questRuntimes[questId];
  if (!runtime) return state;
  if (isQuestDone(runtime.state)) return state;
  if (isQuestFailed(runtime.state)) return state;
  const next = transitionQuest(runtime.state, 'expired');
  if (!next.ok) return state;

  const quest = findQuest(activePlan(state), questId);
  const economy = expiryPenalty(state, state.economy, quest, runtime, now);
  const updated: WorldState = {
    ...state,
    economy,
    questRuntimes: {
      ...state.questRuntimes,
      [questId]: { ...runtime, state: next.state },
    },
    interrupts: closeInterruptFor(state.interrupts, questId),
  };
  return emit(updated, 'quest_expired', 'timer ran out', now, { questId });
}

/**
 * The interrupt that brought a quest, marked as over.
 *
 * The interrupt and its quest are one moment. When the quest is over, the
 * interrupt is over too — whether the user took it or not. The takeover
 * kept offering the choice after the clock had run out, and a choice that
 * cannot be taken is a door that does not open.
 */
function closeInterruptFor(
  interrupts: InterruptRuntime[],
  questId: string,
): InterruptRuntime[] {
  return interrupts.map((interrupt) =>
    interrupt.questId === questId &&
      (interrupt.state === 'shown' || interrupt.state === 'accepted')
      ? { ...interrupt, state: 'expired' }
      : interrupt,
  );
}

/**
 * What a quest that ran out of time costs.
 *
 * The rule is the same everywhere a quest can end: an override voids the
 * stakes, and the two-minute version is not a bet at all.
 */
function expiryPenalty(
  state: WorldState,
  economy: EconomyState,
  quest: Quest | undefined,
  runtime: QuestRuntime,
  now: number,
): EconomyState {
  if (!quest?.stakes) return economy;
  if (runtime.usedTwoMinute) return economy;
  if (overrideRules(state.settings.override).voidStakes) return economy;
  return questStakesPenalty(
    economy,
    quest.stakes,
    state.profile.mode,
    weekKey(new Date(now)),
  ).economy;
}

/**
 * Expire every quest whose timer has run out. Called on app foreground and
 * on a timer tick.
 */
export function expireQuests(state: WorldState, now: number): WorldState {
  const plan = activePlan(state);
  if (!plan) return state;

  let economy = state.economy;
  const questRuntimes = { ...state.questRuntimes };
  // The quests that ran out. An interrupt that brought one of them is over
  // as well: the takeover kept offering the choice after the clock had run
  // out, and a choice that cannot be taken is a door that does not open.
  const expired: string[] = [];
  let changed = false;

  for (const quest of dayQuests(state, plan)) {
    const runtime = questRuntimes[quest.id];
    if (!runtime) continue;
    if (isQuestDone(runtime.state)) continue;
    if (isQuestFailed(runtime.state)) continue;
    if (runtime.state === 'offered') continue;
    if (!runtime.expiresAt || now < runtime.expiresAt) continue;

    const transition = transitionQuest(runtime.state, 'expired');
    if (!transition.ok) continue;

    questRuntimes[quest.id] = { ...runtime, state: transition.state };
    expired.push(quest.id);
    changed = true;
    economy = expiryPenalty(state, economy, quest, runtime, now);
  }

  if (!changed) return state;
  const updated = {
    ...state,
    economy,
    questRuntimes,
    interrupts: expired.reduce(closeInterruptFor, state.interrupts),
  };
  return emit(updated, 'quest_expired', 'timer ran out', now);
}

/* ------------------------------------------------------------------ *
 * Sealed events, contingencies and interrupts
 * ------------------------------------------------------------------ */

export interface EventContext {
  now: number;
  /** Minutes of scrolling detected today, by the usage digest. */
  scrollMinutes: number;
  /** The longest stretch today without touching the phone. */
  idleMinutes: number;
  /** Total quests completed today. */
  completions: number;
  /** The user's current streak. */
  streak: number;
}

/**
 * Evaluate one plan condition.
 *
 * The same conditions drive the contingency rules and the wake triggers, so
 * they are evaluated in one place. Code owns this: the AI writes the
 * condition, the phone decides whether it holds.
 */
export function conditionHolds(
  condition: Plan['contingencies'][number]['condition'],
  plan: Plan,
  questRuntimes: Record<string, QuestRuntime>,
  currentMinutes: number,
  context: {
    scrollMinutes: number;
    idleMinutes: number;
    completions: number;
    streak: number;
  },
): boolean {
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
        return runtime ? isQuestDone(runtime.state) : false;
      });
      return allDone && currentMinutes <= clockToMinutes(condition.time);
    }
    case 'quest-completed': {
      const runtime = questRuntimes[condition.questId];
      return runtime?.state === 'completed';
    }
    case 'scroll-minutes-after':
      // The number is the real one from the usage digest, not the
      // threshold the plan asked for.
      return (
        context.scrollMinutes >= condition.minutes &&
        currentMinutes >= clockToMinutes(condition.after)
      );
    case 'idle-minutes-after':
      return (
        context.idleMinutes >= condition.minutes &&
        currentMinutes >= clockToMinutes(condition.after)
      );
    case 'completion-count':
      return context.completions >= condition.count && currentMinutes <= clockToMinutes(condition.before);
    case 'streak-at-least':
      return context.streak >= condition.days;
    default:
      return false;
  }
}

/**
 * Evaluate contingencies and reveal sealed content. Hidden quests are not
 * shown until they trigger.
 */
export function evaluateSealedEvents(state: WorldState, context: EventContext): WorldState {
  const plan = activePlan(state);
  if (!plan) return state;

  const now = context.now;
  /**
   * The sealed content belongs to the day it was written for.
   *
   * A day that was never closed stays open, and the world keeps asking the
   * user to close it. Its interrupts do not cut into the next day: the
   * System caught the user scrolling today, and a quest from a day that is
   * over is a quest nobody asked for.
   */
  if (plan.date !== dateKey(new Date(now))) return state;

  const local = new Date(now);
  const currentMinutes = local.getHours() * 60 + local.getMinutes();
  const quiet = isQuietTime(local);
  // plan.md 14.2: the System respects the user's override.
  const override = overrideRules(state.settings.override);

  /**
   * plan.md 7.3 — the cooldown after a decline.
   *
   * The System does not ask again while the user is still saying no. The
   * number was written on the interrupt that was declined, and nothing read
   * it: the cooldown was a note in the world that the engine never looked
   * at, so the System kept speaking the moment the user said no.
   */
  const coolingDown = state.interrupts.some(
    (entry) => entry.cooldownUntil !== undefined && entry.cooldownUntil > now,
  );

  /**
   * An interrupt may fire only if the night allows it and the override does
   * not forbid it.
   *
   * plan.md 7.3: code enforces the quiet hours, and it enforces them on every
   * path. A sealed event that fires on its own schedule checked them; a
   * contingency rule that fires the same interrupt did not, so a rule like
   * "if everything is done, speak" could cut into the night. The check lives
   * here, where both paths read it.
   */
  const interruptsAllowed = (): boolean => {
    if (quiet) return false;
    if (override.suppressInterrupts) return false;
    if (coolingDown) return false;
    if (override.interruptNotBefore !== undefined && currentMinutes < override.interruptNotBefore) {
      return false;
    }
    return true;
  };

  /** A sealed bonus quest may only be revealed if the override allows it. */
  const hiddenQuestsAllowed = (): boolean => !override.suppressHiddenQuests;

  /** A question card may only be asked if the override allows it. */
  const questionsAllowed = (): boolean => !override.suppressQuestions;

  let next = state;
  const questRuntimes = { ...state.questRuntimes };
  const interrupts = state.interrupts.map((interrupt) => ({ ...interrupt }));
  const questionAnswers = [...state.questionAnswers];
  const questionQueue = [...state.questionQueue];
  const revealed = new Set<string>();
  // Something changed. A tick that changes nothing must hand back the same
  // world, or every tick would write the whole state to the disk.
  let changed = false;

  /**
   * What the day has spent of its budgets (plan.md 14.3).
   *
   * The ledger belongs to the live day. A ledger from another day is a
   * leftover, and the new day starts with a full set of budgets.
   */
  const budget = state.budget?.date === plan.date ? { ...state.budget.used } : { ...NO_BUDGET_USE };
  let spent = false;
  const spend = (kind: BudgetKind): boolean => {
    if (budgetLeft(budget, kind) <= 0) return false;
    budget[kind] += 1;
    spent = true;
    return true;
  };

  const conditionHoldsNow = (
    condition: Plan['contingencies'][number]['condition'],
  ): boolean => conditionHolds(condition, plan, questRuntimes, currentMinutes, context);

  const inWindow = (event: Plan['sealed'][number]): boolean => windowOpen(event.window, now);

  /**
   * Put the quest of an event on the stage.
   *
   * The quest is delivered once. A quest that is already on the stage has
   * been delivered, and the work the user has already done on it is never
   * thrown away.
   */
  const deliverQuest = (questId: string): boolean => {
    if (questRuntimes[questId]) return false;
    questRuntimes[questId] = {
      questId,
      state: 'offered',
      pausedMinutes: 0,
      sealed: true,
    };
    changed = true;
    return true;
  };

  /**
   * The sealed content that fired, so the day is written down as it was.
   *
   * plan.md 7.3: "Context makes it eerie in a good way. 'You have been idle
   * for 47 minutes' lands harder than any generic reminder, and the memory
   * is what makes it possible." The memory can only hold the context if the
   * moment the System spoke is written down with it.
   */
  const firedEvents: Array<{ id: string; kind: string; condition: string; reason: string }> = [];
  const noteFired = (event: Plan['sealed'][number], reason: string): void => {
    firedEvents.push({
      id: event.id,
      kind: event.kind,
      condition: event.condition?.type ?? 'window',
      reason,
    });
  };

  // Contingency rules fire at most once per day.
  const firedRules = new Set<string>();
  for (const rule of plan.contingencies) {
    if (rule.fired) continue;
    if (!conditionHoldsNow(rule.condition)) continue;

    const event = plan.sealed.find((entry) => entry.id === rule.effect.refId);
    // A rule that points at nothing never fires. It stays armed so a later
    // pass can still pick it up if the plan is amended.
    if (!event) continue;
    // The effect and the content have to fit. The validator says the same
    // before the plan is written down, so the engine and the night never
    // disagree about what a rule can do.
    if (!effectCanActOn(rule.effect.type, event)) continue;
    if (revealed.has(event.id)) continue;

    // The quest and the question are two independent payloads. A reveal rule
    // that points at an event carrying both must deliver both.
    let fired = false;

    /**
     * The System speaks now, at the moment the condition held.
     *
     * The interrupt is spoken by a record the world keeps, and a record that
     * has already spoken does not speak twice. A rule that points at an
     * event the world does not know cannot speak at all, and the day does
     * not pay for a word nobody hears.
     */
    if (rule.effect.type === 'fire-interrupt') {
      if (event.kind === 'interrupt' && event.quest && interruptsAllowed()) {
        const index = interrupts.findIndex((interrupt) => interrupt.id === event.id);
        const current = index >= 0 ? interrupts[index] : undefined;
        // An armed interrupt has not spoken yet. One that has spoken, was
        // declined or ran out has already been charged against the day, and
        // the rule does not get to speak for it a second time.
        if (current && current.state === 'armed' && spend('interrupts')) {
          interrupts[index] = { ...current, state: 'shown', firedAt: now };
          changed = true;
          deliverQuest(event.quest.id);
          fired = true;
          noteFired(event, 'the System spoke');
        }
      }
    }

    /**
     * The content appears on the stage.
     *
     * A hidden quest joins the day and costs the day a nudge. An interrupt
     * that is revealed early puts its quest on the stage and leaves the
     * interrupt armed for its own window: the System has not spoken yet, so
     * the day's interrupt budget is not spent on it. The two budgets count
     * two different things, and neither is charged twice for one event.
     */
    if (rule.effect.type === 'reveal') {
      if (event.quest && (event.kind === 'hidden-quest' || event.kind === 'interrupt') && hiddenQuestsAllowed()) {
        // A quest that is already on the stage has been delivered. The
        // event is looked at again on every tick, and the day must not pay
        // for the same quest twice.
        if (!questRuntimes[event.quest.id] && spend('nudges')) {
          deliverQuest(event.quest.id);
          fired = true;
          noteFired(event, 'a sealed quest appeared');
        }
      }
    }

    if (rule.effect.type === 'fire-question' || rule.effect.type === 'reveal') {
      if (event.question && questionsAllowed() && !questionAnswers.some((answer) => answer.cardId === event.question?.id)) {
        // A card the user skipped is not asked again.
        if (!state.questionSkips.includes(event.question.id) && !questionQueue.includes(event.question.id)) {
          // The card is only asked while the day has the budget for it.
          if (spend('questions')) {
            questionQueue.push(event.question.id);
            changed = true;
            fired = true;
            noteFired(event, 'a card was put in front of the user');
          }
        }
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
    if (event.condition && !conditionHoldsNow(event.condition)) continue;

    if (event.kind === 'interrupt' && event.quest) {
      // The check is nested, not an early exit: an event may carry a
      // question as well, and the question has its own rule.
      if (interruptsAllowed()) {
        const index = interrupts.findIndex((interrupt) => interrupt.id === event.id);
        // An interrupt that has already spoken does not speak twice, and the
        // day is not charged for it again.
        if (index >= 0 && interrupts[index]?.state === 'armed' && spend('interrupts')) {
          interrupts[index] = { ...interrupts[index], state: 'shown', firedAt: now };
          changed = true;
          // A quest that is already on the stage keeps its place: the work
          // the user has done on it is never thrown away.
          deliverQuest(event.quest.id);
          revealed.add(event.id);
          noteFired(event, 'the System spoke');
        }
      }
    }

    // A hidden quest joins the day when its window opens. It is not an
    // interrupt: nothing is said, the quest simply appears.
    if (event.kind === 'hidden-quest' && event.quest) {
      // A quest that is already on the stage has spent its budget. The
      // event is looked at again on every tick, and the day must not pay
      // for the same quest twice.
      const known = Boolean(questRuntimes[event.quest.id]);
      if (!known && hiddenQuestsAllowed() && spend('nudges')) {
        deliverQuest(event.quest.id);
        revealed.add(event.id);
        noteFired(event, 'a sealed quest appeared');
      }
    }

    // A sealed question waits in the queue and is shown over Space.
    if (event.kind === 'question' && event.question) {
      if (questionsAllowed()) {
        const answered = questionAnswers.some((answer) => answer.cardId === event.question?.id);
        const skipped = state.questionSkips.includes(event.question.id);
        if (!answered && !skipped && !questionQueue.includes(event.question.id) && spend('questions')) {
          questionQueue.push(event.question.id);
          changed = true;
          revealed.add(event.id);
          noteFired(event, 'a card was put in front of the user');
        }
      }
    }
  }

  // Nothing happened. The same world goes back, so a tick that changes
  // nothing does not write a new world, and the app does not save on every
  // tick.
  if (!changed && !spent && firedRules.size === 0) return state;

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
  // The ledger only moves when the day spends something. A tick that changes
  // nothing must not write a new world, or the app would save on every tick.
  if (spent) {
    updated.budget = { date: plan.date, used: budget };
  }
  // The sealed content that fired is written down with the day, so the next
  // night reads what the day actually looked like.
  let result = updated;
  for (const event of firedEvents) {
    result = emit(result, 'sealed_event_fired', event.reason, now, {
      eventId: event.id,
      kind: event.kind,
      condition: event.condition,
    });
  }
  return result;
}

/**
 * The Plan reveal has played for this plan.
 *
 * design.md 15.7: the reveal plays once, when the plan goes live. The mark
 * lives on the plan, so a tick, a return to the Space or a restart cannot
 * put the user back in front of it, and so the mark survives the day being
 * opened.
 *
 * The book is keyed by date, so the date is the handle.
 */
export function markPlanRevealShown(state: WorldState, date: string, now: number): WorldState {
  const plan = state.plans[date];
  if (!plan || plan.revealShownAt !== undefined) return state;
  return {
    ...state,
    plans: { ...state.plans, [date]: { ...plan, revealShownAt: now } },
  };
}

/**
 * plan.md 6.4 — a mid-day wake.
 *
 * The plan may declare the rare conditions under which the System is allowed
 * to call the model again while the day is running. Code evaluates the
 * condition and the budget; the AI only writes the condition.
 */
export function wakeTriggerFiring(
  state: WorldState,
  context: EventContext,
): Plan['wakeTriggers'][number] | undefined {
  const plan = activePlan(state);
  if (!plan) return undefined;
  if (state.midDayWakes >= PLAN_LIMITS.maxMidDayWakesPerDay) return undefined;
  // The ledger is the last word on the budget.
  if (dayBudgetLeft(state, 'midDayWakes') <= 0) return undefined;

  const local = new Date(context.now);
  const currentMinutes = local.getHours() * 60 + local.getMinutes();
  return plan.wakeTriggers.find((trigger) => {
    if (state.wakeTriggersFired.includes(trigger.id)) return false;
    if (!trigger.condition) return false;
    return conditionHolds(trigger.condition, plan, state.questRuntimes, currentMinutes, context);
  });
}

/**
 * The sealed content of an amended day.
 *
 * The day keeps the sealed events it already has: a fired interrupt never
 * fires twice, and a question the user already answered stays answered. The
 * rewrite may add new ones, but only while the day's budget allows — the
 * budgets are frozen and code-owned (plan.md 13).
 *
 * A new sealed event is skipped when its quest is one the day already runs.
 * The runtime table is keyed by quest id, so two live quests cannot share
 * one.
 *
 * `questionRoom` is how many question cards the day may still take. It is
 * what the day has left after the cards the user has already seen and the
 * ones still waiting in the queue, so a rewrite can never push the day over
 * the cap.
 */
function mergeSealedForDay(
  current: Plan,
  next: Plan,
  liveIds: ReadonlySet<string> = new Set(),
  questionRoom: number = PLAN_LIMITS.maxQuestionCardsPerDay,
): SealedEvent[] {
  const known = new Set(current.sealed.map((event) => event.id));
  const merged: SealedEvent[] = [];

  // The rewrite's own question cards take part in the day's question budget.
  let interrupts = 0;
  let questions = 0;

  const take = (event: SealedEvent): boolean => {
    if (event.kind === 'interrupt') {
      if (interrupts >= PLAN_LIMITS.maxInterruptEventsPerDay) return false;
      interrupts += 1;
      return true;
    }
    if (event.kind === 'question' && event.question) {
      if (questions >= questionRoom) return false;
      questions += 1;
      return true;
    }
    return true;
  };

  for (const event of current.sealed) {
    if (take(event)) merged.push(event);
  }
  for (const event of next.sealed) {
    if (known.has(event.id)) continue;
    if (event.quest && liveIds.has(event.quest.id)) continue;
    if (take(event)) merged.push(event);
  }
  return merged;
}

/**
 * Rewrite the rest of the day.
 *
 * The quests that are live or settled stay exactly where they are. The ones
 * that were never taken up come off the table, and the new plan takes their
 * place. The plan becomes `amended` (plan.md 14.2): the day is still the
 * same day, with new content.
 *
 * `spendWake` says who asked for the rewrite. A rewrite the model wrote is a
 * mid-day AI wake (plan.md 6.4) and it costs the day one of its wakes. A
 * rewrite the engine made on its own — the code scaling the day down around
 * an override — is not the model speaking, so it costs nothing: the budget
 * is on the wakes, not on the day changing shape.
 */
export function amendPlan(
  state: WorldState,
  next: Plan,
  now: number,
  options: { spendWake?: boolean } = {},
): WorldState {
  const current = activePlan(state);
  if (!current) return state;

  // The plan's own state machine: a live day is amended, and a plan that is
  // not live cannot be.
  const transition = transitionPlan(current.state, 'amended');
  if (!transition.ok) return state;

  /**
   * The rewrite is a spend of the day's own budget.
   *
   * plan.md 14.3: the day may not push itself over the cap, whoever asks
   * for the rewrite. The screen asks for one and the engine decides: a
   * third wake in one day is not a wake, it is the day talking to itself.
   */
  const spendWake = options.spendWake ?? true;
  const wakes = Math.max(budgetUsed(state).midDayWakes, state.midDayWakes);
  if (spendWake && wakes >= DAY_BUDGET_LIMITS.midDayWakes) return state;

  /**
   * The rewrite gets ids that no other day in the book uses.
   *
   * The world keeps one runtime table, so an id is a key in a table the
   * whole book shares. The model writes "q1" the way it always does, and a
   * rewrite that brought "q1" would land on the quest of another day — the
   * closed day before it, or the day waiting in the book for tomorrow — and
   * the two days would share one record of what the user did.
   *
   * The day being rewritten is left out on purpose: an id that matches one
   * of its own live quests means the same quest, and the rewrite's version
   * of it is dropped below.
   */
  const rewritten = uniquePlanIds(next, bookIds(state.plans, current.date));

  const questRuntimes = { ...state.questRuntimes };
  const carried: Quest[] = [];

  for (const quest of planQuests(current)) {
    const runtime = questRuntimes[quest.id];
    if (!runtime) continue;
    if (runtime.state === 'offered') {
      // Taken off the table. No stakes: the System rewrote the day.
      questRuntimes[quest.id] = { ...runtime, state: 'expired' };
      continue;
    }
    // The quest is live or settled. It stays, and it keeps its place in the
    // plan so the tally and the digest stay honest.
    carried.push({ ...quest, floorId: undefined });
  }

  const carriedIds = new Set(carried.map((quest) => quest.id));

  // A revealed sealed quest is live too. Its id must not be taken by the
  // rewrite: the runtime table is keyed by quest id, so a second quest with
  // the same id would overwrite the work already done on the first one.
  const liveIds = new Set(carriedIds);
  for (const quest of sealedQuests(current)) {
    if (questRuntimes[quest.id]) liveIds.add(quest.id);
  }

  const dungeons = rewritten.dungeons.map((dungeon) => ({
    ...dungeon,
    floors: dungeon.floors.filter((floor) => !liveIds.has(floor.id)),
  }));
  const incoming = planQuests({ ...rewritten, dungeons, quests: rewritten.quests }).filter(
    (quest) => !liveIds.has(quest.id),
  );

  // The sealed content of an amended day.
  //
  // The day keeps what it already has: a fired interrupt never fires twice
  // and a question the user already answered stays answered. The rewrite may
  // add new sealed content, but only while the day's budget allows.
  //
  // The question cards the day already put in front of the user are spent.
  // A card still waiting in the queue is kept: the user is going to see it,
  // and the rewrite is not allowed to take it away.
  //
  // The queue holds two kinds of card: the day's own cards and the sealed
  // ones. The rewrite used to keep only the sealed ones, so the card the
  // Space was about to ask was silently taken away by a rewrite that had
  // nothing to do with it.
  const shown = shownQuestions(state, current.date);
  const keptOwnCards = current.questionCards.filter((card) =>
    state.questionQueue.includes(card.id),
  );
  const keptQueue = state.questionQueue.filter(
    (id) =>
      keptOwnCards.some((card) => card.id === id) ||
      current.sealed.some((event) => event.question?.id === id),
  );
  /**
   * The cards the rewrite brought.
   *
   * A card the user already skipped is never asked again, and a card that
   * was answered is not asked again either. The rewrite may bring the same
   * card the day already had — the model was asked to rewrite the day, not
   * to invent a new one — and a skipped card must stay skipped. A card that
   * is already waiting keeps the one the day promised.
   */
  const answeredCards = new Set(state.questionAnswers.map((answer) => answer.cardId));
  const freshCards = rewritten.questionCards.filter(
    (card) =>
      !state.questionSkips.includes(card.id) &&
      !answeredCards.has(card.id) &&
      !keptQueue.includes(card.id),
  );
  const room = Math.max(0, DAY_BUDGET_LIMITS.questions - shown - keptQueue.length);
  const cards = freshCards.slice(0, room);

  const merged = mergeSealedForDay(current, rewritten, liveIds, room - cards.length);

  for (const quest of incoming) {
    questRuntimes[quest.id] = { questId: quest.id, state: 'offered', pausedMinutes: 0 };
  }

  const dungeonRuntimes = { ...state.dungeonRuntimes };
  for (const dungeon of dungeons) {
    dungeonRuntimes[dungeon.id] = {
      dungeonId: dungeon.id,
      state: 'discovered',
      currentFloorIndex: 0,
    };
  }

  const interrupts: InterruptRuntime[] = merged
    .filter((event) => event.kind === 'interrupt')
    .map((event) => {
      // An interrupt the day already knows keeps its state. A declined
      // interrupt never fires a second time.
      const prior = state.interrupts.find((entry) => entry.id === event.id);
      return prior
        ? { ...prior, questId: event.quest?.id ?? prior.questId }
        : { id: event.id, questId: event.quest?.id ?? event.id, state: 'armed' };
    });

  const amended: Plan = {
    ...rewritten,
    date: current.date,
    dungeons,
    quests: [...carried, ...rewritten.quests.filter((quest) => !liveIds.has(quest.id))],
    state: transition.state,
    // The sealed content of the day stands: what already fired stays fired,
    // and the rewrite may only add to it while the budget allows.
    sealed: merged,
    // The cards the rewrite brought, within the day's question budget, and
    // the cards the day was already going to ask. A card that is still
    // waiting has to stay in the plan too, or the question screen opens on
    // a card nobody can read.
    questionCards: [...keptOwnCards, ...cards],
    // The old rules are spent. The new plan brings its own.
    contingencies: rewritten.contingencies,
    // The day says when it changed.
    amendedAt: now,
  };

  const gatePool = mergeGatePool(
    state.gatePool.length > 0 ? state.gatePool : STARTER_GATE_POOL,
    rewritten.gatePool,
  );

  const updated: WorldState = {
    ...state,
    plans: { ...state.plans, [current.date]: amended },
    questRuntimes,
    dungeonRuntimes,
    interrupts,
    // A card that was already waiting stays waiting.
    questionQueue: [...keptQueue, ...cards.map((card) => card.id)],
    gatePool,
    codexSets: mergeCodexSets(state.codexSets, gatePool),
    marketStock:
      rewritten.marketStock.length > 0
        ? mergeShelf(state.marketStock, rewritten.marketStock)
        : state.marketStock,
    midDayWakes: spendWake ? wakes + 1 : state.midDayWakes,
    // The rewrite itself is a spend: the day asked the model to speak again.
    budget: {
      date: current.date,
      used: {
        ...budgetUsed(state),
        questions: shown + keptQueue.length + cards.length,
        midDayWakes: spendWake ? wakes + 1 : budgetUsed(state).midDayWakes,
      },
    },
  };
  return emit(updated, 'day_amended', 'the day was rewritten', now, { date: current.date });
}

/**
 * The user overrides the rules of the day.
 *
 * plan.md 14.2 — the user overrides the rules of the day and the System has
 * to respect them, with or without a model behind it. The rules that hold
 * back the stakes, the interrupts and the questions are code, and they are
 * already in force; the shape of the day is code too, so the day is scaled
 * down here when there is no model to rewrite it.
 *
 * plan.md 6.3b — when the model cannot be reached, code runs a scaled-down
 * version of the day so the world never goes dark. A user who says they are
 * sick and is answered with a full day has not been answered.
 *
 * This is the floor, not the whole answer: it runs whether or not a model is
 * there, and a model that answers may write a better day on top of it. The
 * day bends the moment the user says so, and the model's rewrite is a
 * refinement rather than the only way the day could bend.
 *
 * The floor is not an AI wake (plan.md 6.4 — "mid-day AI wakes"), so it does
 * not cost the day one of its wakes. The budget is on the model speaking,
 * not on the day changing shape.
 *
 * A day that is waiting in the book is replaced by the lighter one. A day
 * that is live keeps what the user has already started and has the rest of
 * its quests replaced by the lighter versions.
 *
 * The day is only ever made lighter. A day that already fits under the cap
 * is left alone, so changing the override from one to another does not
 * shrink the day twice: the scale-down is not a dial, it is a ceiling.
 */
export function lightenDay(
  state: WorldState,
  date: string,
  override: UserOverride,
  now: number,
): WorldState {
  const plan = state.plans[date];
  if (!plan) return state;
  // The day has to bend, but not to nothing: the scale-down keeps what fits
  // under the cap and drops the rest.
  const cap = effortCapMinutes(override);
  const minutes = totalQuestMinutes([...planQuests(plan), ...sealedQuests(plan)]);
  if (minutes <= cap) return state;
  const lighter = scaleDownPlan(plan, state.profile.mode, override);
  if (state.activePlanDate === date) {
    return amendPlan(state, lighter, now, { spendWake: false });
  }
  if (plan.state === 'validated') {
    const unique = uniquePlanIds(lighter, bookIds(state.plans, date));
    return { ...state, plans: { ...state.plans, [date]: { ...unique, state: 'validated' } } };
  }
  return state;
}

/**
 * The user set an override, and the day answers.
 *
 * The override is set and the day bends, in one step and in one place. The
 * day bends whatever else is true: a model may write a better day on top of
 * this one, and a model that never answers leaves the user with the lighter
 * day rather than with the day they said they could not do.
 *
 * The override lasts until the day it was set on closes, so the date is the
 * one the word belongs to.
 */
export function applyOverride(
  state: WorldState,
  override: UserOverride | undefined,
  date: string,
  now: number,
): WorldState {
  const withOverride = setOverride(state, override, now);
  if (!override) return withOverride;
  return lightenDay(withOverride, date, override, now);
}

/** Accept an interrupt. The bonus quest joins the day and can be cleared. */
export function acceptInterrupt(state: WorldState, interruptId: string, now: number): WorldState {
  const interrupt = state.interrupts.find((entry) => entry.id === interruptId);
  if (!interrupt || interrupt.state !== 'shown') return state;
  const plan = activePlan(state);
  const event = plan?.sealed.find((entry) => entry.id === interruptId);
  if (!event?.quest) return state;

  const accepted = acceptQuest(state, event.quest.id, now);
  // An interrupt whose quest is already over is an interrupt that is over.
  const over = accepted.questRuntimes[event.quest.id]?.state === 'expired';
  const interrupts = accepted.interrupts.map((entry) =>
    entry.id === interruptId
      ? { ...entry, state: over ? ('expired' as const) : ('accepted' as const) }
      : entry,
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
  return emit(updated, 'quest_declined', 'interrupt declined', now, { interruptId });
}

/**
 * File an answer to a question card.
 *
 * plan.md 7.4 — the answer is stored and it feeds the plan. The free text is
 * capped: an answer is a sentence the user wrote, not a document, and the
 * file it is written into has a budget of its own. A long answer that does
 * not fit the file would be filed nowhere and the user would never know.
 *
 * A card is answered once. A card that is opened twice — the user backs out
 * of the sheet and comes back to it — must not write two answers into the
 * plan, because the planner reads the answers as a record of what the user
 * said, and a repeated answer is a thing the user said once.
 */
export function answerQuestion(
  state: WorldState,
  cardId: string,
  answer: QuestionAnswer['answer'],
  now: number,
): WorldState {
  // The card leaves the queue either way: the question is asked, and the
  // answer that counts has been given.
  const queue = state.questionQueue.filter((id) => id !== cardId);
  const alreadyAnswered = state.questionAnswers.some((entry) => entry.cardId === cardId);
  if (alreadyAnswered) {
    return { ...state, questionQueue: queue };
  }
  const filed: QuestionAnswer['answer'] =
    typeof answer === 'string' ? answer.trim().slice(0, QUESTION_RULES.maxTextLength) : answer;
  const updated: WorldState = {
    ...state,
    /**
     * The world's own copy of the answers is a working set.
     *
     * The prompt reads the last few, the review reads the week's, and the
     * memory file keeps the words. The world is saved and parsed on every
     * change, so it does not need to carry every answer the user ever gave.
     */
    questionAnswers: [...state.questionAnswers, { cardId, answer: filed, at: now }].slice(
      -QUESTION_ANSWER_LIMIT,
    ),
    questionQueue: queue,
  };
  return emit(updated, 'question_answered', 'question answered', now, { cardId });
}

/**
 * Dismiss a question card without answering it. The card leaves the queue
 * and nothing is filed: a skipped question is not an answer. The skip is
 * remembered so the card is not queued again later in the same day.
 *
 * A card that was already answered is not skipped: the answer stands, and a
 * card that is both answered and skipped is a card the memory would file
 * twice.
 */
export function skipQuestion(state: WorldState, cardId: string): WorldState {
  const queue = state.questionQueue.filter((id) => id !== cardId);
  const alreadyAnswered = state.questionAnswers.some((entry) => entry.cardId === cardId);
  if (alreadyAnswered) return { ...state, questionQueue: queue };
  return {
    ...state,
    questionQueue: queue,
    questionSkips: state.questionSkips.includes(cardId)
      ? state.questionSkips
      : [...state.questionSkips, cardId],
  };
}

/* ------------------------------------------------------------------ *
 * Complete Day and the return flow
 * ------------------------------------------------------------------ */

/**
 * Keep the plan book small.
 *
 * A plan is a big object and the world is saved on every change. The plans
 * that are still alive stay — the book, the day that is open, the plan being
 * revealed — and the old finished ones go: they are history, and the history
 * lives in the memory files.
 *
 * A plan the weekly review has read is finished too, so it is trimmed with
 * the closed ones.
 */
export function trimClosedPlans(plans: Record<string, Plan>): Record<string, Plan> {
  const closed = Object.keys(plans)
    .filter((date) => plans[date]?.state === 'closed' || plans[date]?.state === 'reviewed')
    .sort();
  if (closed.length <= CLOSED_PLAN_LIMIT) return plans;
  const drop = new Set(closed.slice(0, closed.length - CLOSED_PLAN_LIMIT));
  const kept: Record<string, Plan> = {};
  for (const [date, plan] of Object.entries(plans)) {
    if (!drop.has(date)) kept[date] = plan;
  }
  return kept;
}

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

  /**
   * A day is closed once.
   *
   * The close writes the day's digest, and the digest is the record the
   * planner and the review read. A second close would write a second
   * digest for the same day, and the day would be counted twice in the
   * calibration and in the review.
   */
  if (day.state === 'closed') {
    return { state, digest: emptyDigest(date), tally: { done: 0, total: 0 } };
  }

  const transition = transitionDay(day.state, 'closed');
  if (!transition.ok) return { state, digest: emptyDigest(date), tally: { done: 0, total: 0 } };

  // The plan's own state machine runs beside the day's: a plan that is not
  // live cannot be closed, and a closed plan stays closed.
  const planTransition = transitionPlan(plan.state, 'closed');
  if (!planTransition.ok) return { state, digest: emptyDigest(date), tally: { done: 0, total: 0 } };

  const quests = dayQuests(state, plan);
  const runtimes = state.questRuntimes;
  let economy = state.economy;

  // The label is read before the expiry transitions, so a quest the user
  // never touched does not count as activity.
  //
  // It is read from this day's quests only. The world holds the runtimes of
  // every day that is still open, and a quest that was left running on
  // another day would have made this day look as if the user had done
  // something in it.
  const dayQuestIds = new Set(quests.map((quest) => quest.id));
  const label = dayLabel(
    Object.values(runtimes).filter((runtime) => dayQuestIds.has(runtime.questId)),
    day,
  );

  // Unfinished quests expire at close. Base reward is not paid. Stakes apply.
  const questRuntimes = { ...runtimes };
  const xpBeforeClose = economy.xp;
  const goldBeforeClose = economy.gold;
  let rankDrop = false;
  for (const quest of quests) {
    const runtime = questRuntimes[quest.id];
    if (!runtime) continue;
    if (isQuestDone(runtime.state)) continue;
    if (isQuestFailed(runtime.state)) continue;

    // A quest that was dodged and came back already paid for the attempt:
    // the stake was taken at the dodge, not again at the close.
    const dodgedAndWaiting = (runtime.declines ?? 0) > 0 && runtime.state === 'offered';
    // A floor the System kept locked was never handed to the user. It
    // expires without a stake: the System does not charge for a door it
    // kept closed.
    const neverOpened = isFloorLocked(state, quest, now);

    const questTransition = transitionQuest(runtime.state, 'expired');
    if (questTransition.ok) {
      questRuntimes[quest.id] = { ...runtime, state: questTransition.state };
    }
    if (
      quest.stakes &&
      !dodgedAndWaiting &&
      !neverOpened &&
      !runtime.usedTwoMinute &&
      !overrideRules(state.settings.override).voidStakes
    ) {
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

  // plan.md 7.2 — a dungeon that was not cleared in time collapses. The
  // mode decides what the collapse costs: in No Mercy the rank slips, in
  // the other modes the dungeon simply reopens smaller, and the planner reads
  // that from the digest.
  const collapse = collapseDungeons(state.dungeonRuntimes, now);
  if (collapse.collapsed.length > 0) {
    const penalty = collapsedDungeonPenalty(
      economy,
      state.profile.mode,
      weekKey(new Date(now)),
    );
    economy = penalty.economy;
    rankDrop = rankDrop || penalty.rankDrop;
  }

  const done = quests.filter((quest) => {
    const runtime = questRuntimes[quest.id];
    return runtime ? isQuestDone(runtime.state) : false;
  }).length;

  // Showing up beats missing. A day closed with zero quests done still counts.
  //
  // The streak follows the days, not the order of the calls. A day that was
  // missed after this one breaks the streak, and closing this day cannot
  // give it back — the app marks the missed days when it opens, and the
  // close comes later.
  const streakBroken = Object.values(state.days).some(
    (day) => day.date > date && day.state === 'missed' && !day.shielded,
  );
  economy = streakBroken ? economy : closeDayStreak(economy);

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
    // Only the quests the day held. A quest that a rewrite took off the
    // table is not in the day's list, so it does not belong in the digest.
    quests: quests
      .map((quest) => questRuntimes[quest.id])
      .filter((runtime): runtime is QuestRuntime => Boolean(runtime)),
    dungeons: Object.values(collapse.runtimes),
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
    // plan.md 7.2 — the dungeon that was not cleared collapses with the day.
    dungeonRuntimes: collapse.runtimes,
    plans: trimClosedPlans({ ...state.plans, [date]: { ...plan, state: planTransition.state } }),
    history: [...state.history, digest].slice(-WORLD_HISTORY_LIMIT),
    // The day is sealed. An interrupt that never fired belongs to the day it
    // was written for, and a day that never fires it is a day it does not
    // belong to any more: the sealed event expires with the day.
    interrupts: state.interrupts.map((interrupt) =>
      interrupt.state === 'armed' || interrupt.state === 'shown'
        ? { ...interrupt, state: 'expired' }
        : interrupt,
    ),
    lastPlan: plan,
    activePlanDate: undefined,
    /**
     * The shelf belongs to the day.
     *
     * The market restocks with the next plan, so the stock of the day that
     * has just closed goes with it. A shelf that stayed on after the close
     * sold yesterday's wares: a pass for the day the user just lived took
     * the coins and rested nothing.
     */
    marketStock: [],
    // plan.md 10.7 — the world phase moves with the habit, and the habit
    // moves when a day closes.
    profile: {
      ...state.profile,
      worldPhase: phaseForDays(daysSinceStart(Object.keys(days), date)),
    },
    // The gap has been reconciled by closing this day. The Return screen
    // must not keep asking for the same cost.
    missedTally: undefined,
    // An override covers the day it was set on. The next day is a new day
    // with the usual rules, unless the user sets it again.
    settings: { ...state.settings, override: undefined },
    // The day is sealed. Its budgets are spent and its ledger is done.
    budget: undefined,
  };

  const withSignal = emit(updated, 'day_closed', 'day closed', now, { date, done, total: quests.length });
  return { state: withSignal, digest, tally: { done, total: quests.length } };
}

/**
 * What a quest paid.
 *
 * The purse is the record: what the engine wrote down when the quest
 * closed, after the roll and after a bought boost. A record written before
 * the purse kept one is reconstructed from the reward the run was worth,
 * the roll that landed and the half payment of a partial — the same numbers
 * the engine would have paid.
 *
 * One function, so the quest window and the day's tally cannot print two
 * different numbers for the same quest.
 *
 * A bought xp boost is not reconstructed. The record is the answer whenever
 * there is one, and a boost that was running when an old day closed has
 * nothing left to say about it.
 */
export function questPayout(
  quest: Quest,
  runtime: QuestRuntime,
): { xp: number; gold: number; keys: number } {
  if (runtime.paid) return runtime.paid;
  // The two-minute version was worth a quarter of the quest it stood in
  // for, so the reconstruction starts from what that run was worth.
  const written = runtime.usedTwoMinute ? smallerQuestReward(quest.reward) : quest.reward;
  const partial = runtime.state === 'partial';
  const multiplier = partial ? 0.5 : rollMultiplier(runtime.roll ?? 'normal');
  return {
    xp: Math.round(written.xp * multiplier),
    gold: Math.round(written.gold * multiplier),
    keys: written.keys,
  };
}

/**
 * What the day's quests actually paid. The roll multiplier and the half
 * payment for a partial quest are the same numbers the engine paid, so the
 * digest and the ceremony always agree.
 *
 * The purse is the record. A bought xp boost changes the xp a quest pays,
 * and the ceremony and the digest show what the purse received — not the
 * written reward times the roll, which is what the purse would have paid
 * without the boost.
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
    if (!isQuestDone(runtime.state)) continue;
    const paid = questPayout(quest, runtime);
    xp += paid.xp;
    gold += paid.gold;
    keys += paid.keys;
  }
  return { xp, gold, keys };
}

function emptyDigest(date: string): DayDigest {
  return {
    date,
    dayType: 'normal',
    focus: '',
    focusNeed: 'unstated',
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
  /** How many of the missed days a streak shield absorbed. */
  shielded: number;
}

export function markMissedDays(state: WorldState, today: string): MissedDayResult {
  const openedDates = Object.values(state.days)
    .filter((day) => day.openedAt !== undefined)
    .map((day) => day.date)
    .sort();

  const lastOpened = openedDates.length > 0 ? openedDates[openedDates.length - 1] : undefined;
  if (!lastOpened) {
    return { state, missed: [], xpLost: 0, goldLost: 0, rankDrop: false, shielded: 0 };
  }

  const candidates = dateRange(addDays(lastOpened, 1), addDays(today, -1)).filter(
    (date) => !state.days[date] || state.days[date]?.state === 'planned',
  );

  if (candidates.length === 0) {
    return { state, missed: [], xpLost: 0, goldLost: 0, rankDrop: false, shielded: 0 };
  }

  const days = { ...state.days };
  let economy = state.economy;
  let xpLost = 0;
  let goldLost = 0;
  let rankDrop = false;
  let shielded = 0;

  for (const date of candidates) {
    const existing = state.days[date];
    const transition = existing ? transitionDay(existing.state, 'missed') : { ok: true as const, state: 'missed' as const };
    if (!transition.ok) continue;

    // plan.md 9.3 and 9.5 — a streak shield absorbs one missed day. The day
    // is still gone, but the cost and the streak survive. A shield the user
    // paid for has to do something.
    //
    // The rule is the engine's: the penalty answers whether it was absorbed,
    // and the world only keeps the count.
    //
    // The loss belongs to the week the day was missed, so the weekly cap of
    // that week is the one that holds it.
    const penalty = missedDayPenalty(economy, state.profile.mode, weekKeyOf(date));
    economy = penalty.economy;
    days[date] = {
      date,
      state: transition.state,
      ...(penalty.absorbed ? { shielded: true } : {}),
    };
    if (penalty.absorbed) {
      shielded += 1;
      continue;
    }
    xpLost += penalty.xpLost;
    goldLost += penalty.goldLost;
    rankDrop = rankDrop || penalty.rankDrop;
  }

  // The streak only breaks when a missed day was not shielded.
  if (shielded < candidates.length) economy = missDayStreak(economy);

  return {
    state: {
      ...state,
      economy,
      days,
      missedTally: { dates: candidates, xpLost, goldLost, rankDrop, shielded },
      // plan.md 10.7 — the phase moves with the habit, and a gap in the
      // habit is still time the world has been alive.
      profile: {
        ...state.profile,
        worldPhase: phaseForDays(daysSinceStart(Object.keys(days), today)),
      },
    },
    missed: candidates,
    xpLost,
    goldLost,
    rankDrop,
    shielded,
  };
}

/**
 * Did the distillation learn anything?
 *
 * The mark that says the letter has been distilled is the app's promise that
 * the letter will not be read again until the user rewrites it. A call that
 * answered with nothing has read the letter and learned nothing, and the
 * promise must not be kept: the mark is left off, so the distillation can run
 * again when the model is able to answer.
 */
function awakeningLearnedSomething(output: AwakeningOutput): boolean {
  const profile = output.profile;
  if (profile) {
    const lines = [
      ...(profile.goals ?? []),
      ...(profile.constraints ?? []),
      ...(profile.works ?? []),
      ...(profile.fails ?? []),
      ...(profile.avoid ?? []),
      ...(profile.observations ?? []),
    ];
    if (lines.some((line) => line.trim().length > 0)) return true;
    if ((profile.baseline ?? '').trim().length > 0) return true;
    if ((profile.schedule ?? '').trim().length > 0) return true;
  }
  if ((output.needsMap?.length ?? 0) > 0) return true;
  if ((output.stats?.length ?? 0) > 0) return true;
  if ((output.titles?.length ?? 0) > 0) return true;
  if ((output.sets?.length ?? 0) > 0) return true;
  if ((output.handoff ?? '').trim().length > 0) return true;
  return false;
}

/**
 * Apply the Awakening distillation (plan.md 10.1).
 *
 * The model reads the letter and writes down what it learned: the profile,
 * the needs map, the first stats and the first titles. Code owns the limits
 * and never trusts the numbers: a stat has to name the evidence that moves
 * it, and a needs area has to carry its evidence.
 */
export function applyAwakening(
  state: WorldState,
  output: AwakeningOutput,
  now: number,
): WorldState {
  let next = state;

  /**
   * A letter that has been rewritten is a new reading.
   *
   * plan.md 10.1 — "The user can rewrite it every few months, since people
   * change." The lines the model read out of the old letter are a reading of
   * a letter the user has replaced: they go, and the user's own words stay.
   * A reading of the same letter is added to what is already there.
   */
  const previous = next.profile.reading;
  const rewritten = previous !== undefined && previous.letter !== next.profile.letter;

  /** The lines the model wrote, cleaned and emptied of blanks. */
  const modelLines = (added: string[] | undefined): string[] =>
    (added ?? []).map((line) => line.trim()).filter(Boolean);

  /**
   * The user's own words are the source. The model may add to them, never
   * replace them with nothing.
   */
  const mergeLines = (existing: string[], added: string[] | undefined): string[] => {
    const lines = modelLines(added);
    if (lines.length === 0) return existing;
    return [...new Set([...existing, ...lines])];
  };

  /**
   * The lines the model wrote about the current letter.
   *
   * A letter that has been rewritten is a new reading, so the lines of the
   * old one do not go into it. A reading of the same letter is added to.
   */
  const kept = (lines: string[] | undefined): string[] =>
    rewritten ? [] : (lines ?? []);

  if (output.profile) {
    const distilled = output.profile;

    /**
     * The reading is the System's picture, and it is written whole.
     *
     * The user's own words are never in it: the goals, the baseline and the
     * schedule on the profile are the user's, and the model's version of
     * each is kept here so the record sheet can show it and the planner can
     * read it.
     */
    const reading: ProfileReading = {
      letter: next.profile.letter,
      goals: mergeLines(kept(previous?.goals), distilled.goals),
      baseline: distilled.baseline?.trim() ?? '',
      schedule: distilled.schedule?.trim() ?? '',
      constraints: mergeLines(kept(previous?.constraints), distilled.constraints),
      works: mergeLines(kept(previous?.works), distilled.works),
      fails: mergeLines(kept(previous?.fails), distilled.fails),
      avoid: mergeLines(kept(previous?.avoid), distilled.avoid),
      observations: mergeLines(kept(previous?.observations), distilled.observations),
    };

    next = { ...next, profile: { ...next.profile, reading } };
  } else if (rewritten) {
    // The model answered without a profile. The old reading still belongs to
    // the old letter, so it goes.
    next = {
      ...next,
      profile: {
        ...next.profile,
        reading: {
          letter: next.profile.letter,
          goals: [],
          baseline: '',
          schedule: '',
          constraints: [],
          works: [],
          fails: [],
          avoid: [],
          observations: [],
        },
      },
    };
  }

  // plan.md 10.4 — the needs map is a lens, not a rulebook. Confidence
  // starts low and the area names belong to the model.
  if (output.needsMap && output.needsMap.length > 0) {
    const areas = output.needsMap
      .filter((area) => area.name.trim().length > 0)
      .map((area) => ({
        id: area.id.trim() || area.name.trim().toLowerCase().replace(/\s+/g, '-'),
        name: area.name.trim(),
        weight: clamp(area.weight, 0, 1),
        confidence: clamp(area.confidence, 0, 1),
        evidence: area.evidence.filter((line) => line.trim().length > 0),
      }))
      .slice(0, PLAN_LIMITS.maxStats);
    if (areas.length > 0) {
      next = { ...next, profile: { ...next.profile, needsMap: areas } };
    }
  }

  // plan.md 7.5 — every stat declares what real evidence moves it. A stat
  // with no evidence is a number the System never measured.
  if (output.stats && output.stats.length > 0) {
    const stats = [...next.stats];
    for (const stat of output.stats) {
      if (stat.name.trim().length === 0) continue;
      if (stat.evidence.trim().length === 0) continue;
      const entry: StatEntry = {
        id: stat.id.trim() || stat.name.trim().toLowerCase().replace(/\s+/g, '-'),
        name: stat.name.trim(),
        value: stat.value,
        evidence: stat.evidence.trim(),
        delta: 0,
        history: [stat.value],
      };
      const index = stats.findIndex((existing) => existing.id === entry.id);
      const existing = index >= 0 ? stats[index] : undefined;
      if (existing) {
        // The stat already exists. Its history is earned and is kept.
        stats[index] = {
          ...entry,
          delta: existing.delta,
          history: existing.history.length > 0 ? existing.history : [entry.value],
        };
        continue;
      }
      /**
       * plan.md 7.5 — "Start with about 3 stats... Left alone, the AI would
       * invent 15 stats and a wall of lore."
       *
       * The Awakening is the one distillation that starts the world, so it
       * is the one that would invent fifteen. Code holds the line: the
       * first stats are three, and every stat after that is earned a week
       * at a time by the review.
       */
      if (stats.length >= PLAN_LIMITS.initialStats) continue;
      stats.push(entry);
    }
    next = { ...next, stats: stats.slice(0, PLAN_LIMITS.maxStats) };
  }

  if (output.titles && output.titles.length > 0) {
    const titles = [...next.titles];
    for (const title of output.titles) {
      if (title.name.trim().length === 0) continue;
      if (titles.some((existing) => existing.id === title.id)) continue;
      const entry: TitleEntry = {
        id: title.id.trim() || title.name.trim().toLowerCase().replace(/\s+/g, '-'),
        name: title.name.trim(),
        description: title.description.trim(),
        earnedAt: dateKey(new Date(now)),
      };
      titles.push(entry);
      // Every new title waits for its window, like every other unlock. The
      // window is a queue: a distillation that earned four titles plays four
      // moments, not one.
      next = queueUnlock(next, { kind: 'title', ...entry });
    }
    next = { ...next, titles };
  }

  if (output.sets && output.sets.length > 0) {
    const sets = [...next.codexSets];
    for (const set of output.sets) {
      const index = sets.findIndex((existing) => existing.id === set.id);
      if (index < 0) {
        // A set the AI named is its own: the name and the theme are authored.
        sets.push({ ...set, authored: true });
        continue;
      }
      const existing = sets[index];
      if (!existing) continue;
      sets[index] = mergeCodexSet(existing, set);
    }
    next = { ...next, codexSets: sets };
  }

  // The distillation happened. The original letter stays archived in the
  // profile so it can be re-read.
  //
  // A call that learned nothing does not get the mark: the letter is read
  // again the next time the app is ready, and the user is not left with a
  // profile the model never wrote.
  if (!awakeningLearnedSomething(output)) return next;

  return {
    ...next,
    profile: { ...next.profile, distilledAt: now },
  };
}

/**
 * The quests the user cleared since a day.
 *
 * A cleared quest is one that was completed or partly done. The count is
 * the evidence behind a class change: the world does not swap the user's
 * identity because a model wrote a sentence.
 */
export function clearedQuestsSince(state: WorldState, since: string): number {
  let count = 0;
  for (const day of state.history) {
    if (day.date <= since) continue;
    for (const quest of day.quests) {
      if (isQuestDone(quest.state)) count += 1;
    }
  }
  return count;
}

/**
 * The id a class proposal carries.
 *
 * A proposal may leave the id out and name the class instead. The id is
 * derived the same way everywhere, so the gate and the world cannot disagree
 * about which class is being asked for.
 */
export function classIdOf(proposal: { id?: string; name?: string }): string {
  const id = proposal.id?.trim() ?? '';
  if (id.length > 0) return id;
  return (proposal.name ?? '').trim().toLowerCase().replace(/\s+/g, '-');
}

/**
 * Is the world ready for a new class?
 *
 * plan.md 7.5: "Class changes are gated events that the System decides the
 * user is ready for." The System proposes it in the weekly review; code
 * decides whether the world is ready for it. A class is identity, so it does
 * not turn over every week, and it is not handed over without evidence.
 *
 * The first class is free: the world has none yet, and the review that
 * proposes it has already read a week of days. Every class after that waits
 * out the cooldown and is paid for by work the user did since the last one.
 */
export function classChangeGate(
  state: WorldState,
  nextClassId: string,
  today: string,
): { ok: boolean; reason?: string } {
  const current = state.profile.class;
  if (!current) return { ok: true };
  if (current.id === nextClassId) {
    return { ok: false, reason: 'The user already holds this class.' };
  }
  const openOn = addDaysKey(current.earnedAt, CLASS_CHANGE_RULES.cooldownDays);
  if (today < openOn) {
    return { ok: false, reason: `A new class opens on ${openOn}.` };
  }
  const cleared = clearedQuestsSince(state, current.earnedAt);
  if (cleared < CLASS_CHANGE_RULES.evidenceQuests) {
    return {
      ok: false,
      reason: `A new class needs ${CLASS_CHANGE_RULES.evidenceQuests} cleared quests since the last one. There are ${cleared}.`,
    };
  }
  return { ok: true };
}

/**
 * Apply a weekly review (plan.md 10.6). The model rewrites the patterns and
 * the needs map; code owns the limits and writes the result down.
 */
export function applyWeeklyReview(
  state: WorldState,
  output: WeeklyReviewOutput,
  today: string,
  reviewedDates?: string[],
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
    /**
     * plan.md 7.5 — restraint: start with about three stats and add at most
     * one per week, and only when the behavior earns it.
     *
     * The review may move every stat it names, but it may only introduce
     * one. Left alone, a model that returns six new stats gets six, and the
     * restraint the plan asks for is only a sentence in a prompt.
     */
    let added = 0;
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
      if (index >= 0) {
        stats[index] = entry;
        continue;
      }
      if (added >= 1) continue;
      stats.push(entry);
      added += 1;
    }
    next = { ...next, stats: stats.slice(0, PLAN_LIMITS.maxStats) };
  }

  if (output.titles && output.titles.length > 0) {
    const titles = [...next.titles];
    for (const title of output.titles) {
      if (title.name.trim().length === 0) continue;
      const id = title.id.trim() || title.name.trim().toLowerCase().replace(/\s+/g, '-');
      if (titles.some((existing) => existing.id === id)) continue;
      const entry: TitleEntry = {
        id,
        name: title.name.trim(),
        description: title.description.trim(),
        earnedAt: today,
      };
      titles.push(entry);
      // Every new title waits for its window. plan.md 20: the title unlock
      // is a screen of its own, and a review that earned four titles plays
      // four moments.
      next = queueUnlock(next, { kind: 'title', ...entry });
    }
    next = { ...next, titles };
  }

  // plan.md 7.5 — a class is earned through behavior patterns, not given.
  // The review is the one thing that may award one.
  if (output.class && output.class.name.trim().length > 0) {
    const id = classIdOf(output.class);
    const name = output.class.name.trim();
    const description = output.class.description.trim();
    const current = next.profile.class;
    if (!current) {
      // The first class. The review has already read a week of days, so
      // there is nothing left to wait for.
      const entry: ClassEntry = { id, name, description, earnedAt: today };
      next = { ...next, profile: { ...next.profile, class: entry } };
      next = queueUnlock(next, { kind: 'class', ...entry });
    } else if (current.id === id) {
      // The same class again is not a new class. The description may come
      // back sharper; the day it was earned does not move, because a model
      // repeating itself must not restart the clock on the gate.
      next = {
        ...next,
        profile: { ...next.profile, class: { ...current, name, description } },
      };
    } else {
      // plan.md 14.4 — a class change is a gated act. The gate is code's: a
      // class that turns over too often is not identity, and one that is not
      // paid for with work is a decoration.
      const gate = classChangeGate(next, id, today);
      if (gate.ok) {
        const entry: ClassEntry = { id, name, description, earnedAt: today };
        next = { ...next, profile: { ...next.profile, class: entry } };
        next = queueUnlock(next, { kind: 'class', ...entry });
      }
    }
  }

  if (output.sets && output.sets.length > 0) {
    const sets = [...next.codexSets];
    for (const set of output.sets) {
      const index = sets.findIndex((existing) => existing.id === set.id);
      if (index < 0) {
        // A set the AI named is its own: the name and the theme are authored.
        sets.push({ ...set, authored: true });
        continue;
      }
      const existing = sets[index];
      if (!existing) continue;
      sets[index] = mergeCodexSet(existing, set);
    }
    next = { ...next, codexSets: sets };
  }

  /**
   * plan.md 14.2 — the plan moves to `reviewed`.
   *
   * The weekly review read the days it covers, and a plan that has been
   * read is not waiting for anything. The move goes through the plan's own
   * table, so a plan that is not closed is not marked.
   */
  if (reviewedDates && reviewedDates.length > 0) {
    const plans = { ...next.plans };
    for (const date of reviewedDates) {
      const plan = plans[date];
      if (!plan) continue;
      const transition = transitionPlan(plan.state, 'reviewed');
      if (!transition.ok) continue;
      plans[date] = { ...plan, state: transition.state };
    }
    next = { ...next, plans: trimClosedPlans(plans) };
  }

  return { ...next, lastReviewAt: today };
}

/**
 * The unlock has been shown.
 *
 * The window closes and the unlock waits in the list, where it belongs. The
 * next unlock in the queue takes its place: a night that earned two titles
 * plays two moments, one after the other.
 */
export function clearShownUnlock(state: WorldState): WorldState {
  const waiting = state.pendingUnlocks ?? [];
  if (waiting.length === 0) return state;
  const { pendingUnlocks: _pendingUnlocks, ...rest } = state;
  const remaining = waiting.slice(1);
  // An empty queue is no queue: the field is left off, so the world that is
  // saved holds nothing where nothing waits.
  return (remaining.length > 0 ? { ...rest, pendingUnlocks: remaining } : rest) as WorldState;
}

/** Keep a number inside its range. The model does not get to leave it. */
function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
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
 * The answer to a mode change.
 *
 * plan.md 8: a hard mode locks for seven days. The user has to be told
 * when a change was refused, so the screen can say it instead of closing
 * on a tap that did nothing.
 */
export interface ModeChangeResult {
  ok: boolean;
  state: WorldState;
  error?: string;
  /** The day the lock runs out, when the change was refused. */
  until?: string;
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
      // Dungeon unlocks need a dungeon in the world, and there is none yet.
      return false;
  }
}

/**
 * Can this item be delivered right now?
 *
 * plan.md 9.5 — the market sells effects the code can honour, and code sets
 * the effects and the limits. The check runs *before* the coins are spent:
 * a purchase that delivers nothing is a purchase that steals.
 *
 * The reasons are written the way the user reads them, because the market
 * shows the refusal as a line.
 */
export function marketPurchaseReady(
  state: WorldState,
  item: MarketStockItem,
  now: number = Date.now(),
): { ok: boolean; error?: string } {
  switch (item.type) {
    case 'streak-shield':
      // A shield is a number in the purse. There is nothing to be ready for.
      return { ok: true };

    case 'quest-reroll': {
      const questId = item.effect?.type === 'reroll-quest' ? item.effect.questId : undefined;
      if (!questId) return { ok: false, error: 'That reroll has no quest to reroll.' };
      const quest = findQuest(activePlan(state), questId);
      if (!quest) return { ok: false, error: 'That quest is not on the stage any more.' };
      const runtime = state.questRuntimes[questId];
      if (!runtime) return { ok: false, error: 'That quest has not been offered yet.' };
      if (!canTransitionQuest(runtime.state, 'rerolled')) {
        return { ok: false, error: 'That quest cannot be rerolled now.' };
      }
      return { ok: true };
    }

    case 'rest-day-pass': {
      const date = item.effect?.type === 'rest-day' ? item.effect.date : undefined;
      if (!date) return { ok: false, error: 'That pass has no day to rest.' };
      if (!state.plans[date]) return { ok: false, error: 'That day is not in the book.' };
      // A pass for a day that is already over rests nothing. The coins would
      // be taken for a day the user has already lived.
      const day = state.days[date];
      if (day && day.state === 'closed') return { ok: false, error: 'That day is already over.' };
      return { ok: true };
    }

    case 'xp-boost': {
      // A boost that multiplies nothing, or that lasts no time at all, is a
      // purchase that steals: the code clamps the multiplier to one and the
      // clock to an expired one, and the coins are gone. The shelf does not
      // sell it.
      if (item.effect?.type !== 'xp-boost') {
        return { ok: false, error: 'That boost is not a boost.' };
      }
      if (item.effect.multiplier <= 1 || item.effect.minutes <= 0) {
        return { ok: false, error: 'That boost would not do anything.' };
      }
      return { ok: true };
    }

    case 'cooldown-lift': {
      // A lift that has nothing to lift hands over nothing. The item stays
      // on the shelf — it is worth buying once something is cooling down.
      const lifting = state.interrupts.some(
        (interrupt) => interrupt.cooldownUntil !== undefined && interrupt.cooldownUntil > now,
      );
      if (!lifting) return { ok: false, error: 'Nothing is cooling down right now.' };
      return { ok: true };
    }

    case 'shard-exchange':
      // The exchange promises a rare-or-better collectible the user does not
      // hold yet. A pool with nothing rare in it cannot keep that promise,
      // and a pool whose rare entries are all already won cannot either:
      // the pick would come back as shards and the shards would be spent for
      // the same thing twice.
      if (!poolHasRareOrBetter(activeSetPool(state.gatePool, state.codex, state.codexSets), ownedItemIds(state))) {
        return { ok: false, error: 'The Gate has nothing new to give yet.' };
      }
      return { ok: true };

    case 'access-unlock':
    default:
      return { ok: false, error: 'That item cannot be delivered yet.' };
  }
}

export function buyMarketItem(state: WorldState, itemId: string, now: number = Date.now()): MarketPurchaseResult {
  const item = state.marketStock.find((entry) => entry.id === itemId);
  if (!item) return { ok: false, state, error: 'That item is no longer on the shelf.' };

  if (!marketItemSupported(item)) {
    return { ok: false, state, error: 'That item cannot be delivered yet.' };
  }

  // An item that has been bought is gone. The shelf does not sell the same
  // thing twice, and the coins are never taken for the same thing twice.
  if (item.sold) {
    return { ok: false, state, error: 'That one has already been bought.' };
  }

  // The coins are only spent when there is something to hand over. A reroll
  // for a quest that is gone, a pass for a day that is not in the book, or a
  // lift for a cooldown that does not exist, is refused before the purchase
  // and not after it.
  const ready = marketPurchaseReady(state, item, now);
  if (!ready.ok) return { ok: false, state, error: ready.error };

  const result = purchase(state.economy, item);
  if (!result.ok) return { ok: false, state, error: result.error };

  const bought: MarketStockItem = { ...item, sold: true };
  const shelf: MarketStockItem[] = state.marketStock.map((entry) =>
    entry.id === itemId ? bought : entry,
  );

  return {
    ok: true,
    state: applyMarketPurchase({ ...state, economy: result.economy, marketStock: shelf }, item, now),
  };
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
        id: boundedId(quest.id, '-rerolled'),
        title: quest.twoMinute.title,
        objective: quest.twoMinute.objective,
        target: quest.twoMinute.target,
        timer: {
          ...quest.timer,
          minutes: Math.min(quest.timer.minutes, TWO_MINUTE_TARGET_MINUTES),
        },
        reward: smallerQuestReward(quest.reward),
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
      const running = next.boost && next.boost.until > now ? next.boost : undefined;
      const multiplier = Math.min(1.5, Math.max(1, item.effect.multiplier));
      next = {
        ...next,
        boost: {
          // A second boost adds its minutes to the running one instead of
          // replacing it. The coins are not taken for a boost the user
          // cannot feel: the first one had an hour left and now it has two.
          multiplier: Math.max(running?.multiplier ?? 1, multiplier),
          until: Math.max(running?.until ?? now, now) + item.effect.minutes * 60_000,
        },
      };
      break;
    }

    case 'cooldown-lift': {
      if (item.effect?.type !== 'lift-cooldown') break;
      const lift = item.effect.minutes * 60_000;
      next = {
        ...next,
        interrupts: next.interrupts.map((interrupt) =>
          interrupt.cooldownUntil && interrupt.cooldownUntil > now
            ? {
                ...interrupt,
                // The cooldown is lifted by the minutes the item says, not
                // cleared outright. The name of the effect is the promise.
                cooldownUntil: Math.max(now, interrupt.cooldownUntil - lift),
              }
            : interrupt,
        ),
      };
      break;
    }

    case 'shard-exchange': {
      const pull = guaranteedPull(
        activeSetPool(next.gatePool, next.codex, next.codexSets),
        Math.random,
        ownedItemIds(next),
      );
      if (pull) next = grantGateItem(next, pull, now);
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
      .filter((runtime) => isQuestDone(runtime.state))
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
    // A quest that is already finished — expired, rerolled — stays as it is.
    // The state machine does not let a finished quest become a dodge, and a
    // rest day does not need it to: the quest is already over.
    const transition = transitionQuest(runtime.state, 'declined');
    if (!transition.ok) continue;
    questRuntimes[quest.id] = { ...runtime, state: transition.state };
  }

  return {
    ...state,
    plans: { ...state.plans, [date]: { ...plan, dungeons, quests, dayType: 'rest' } },
    questRuntimes,
  };
}

/**
 * The ids the user already won.
 *
 * The collection is the truth about what the user holds, and the market asks
 * this question before it takes the money: a pick the user already has is
 * not a pick.
 */
export function ownedItemIds(state: WorldState): string[] {
  return state.codex.map((entry) => entry.id);
}

/**
 * Open the Gate.
 *
 * The time is passed in, like everywhere else in the engine: the moment an
 * item was won is written into the codex, and a wall clock read inside the
 * engine would make that untestable.
 */
export function pullGate(state: WorldState, now: number, rng: Rng = Math.random): WorldState {
  if (state.economy.keys < 1) return state;
  // plan.md 9.4 — the Gate shows one set at a time. A new set opens when the
  // last one is finished.
  const pool = activeSetPool(state.gatePool, state.codex, state.codexSets);
  const result = performPull(pool, state.economy.pityCount, rng);
  if (!result) return state;

  const economy: EconomyState = {
    ...state.economy,
    keys: state.economy.keys - 1,
    pityCount: result.pityCount,
  };

  return grantGateItem({ ...state, economy }, result, now);
}

/** Put a won item in the codex, or turn it into shards when it repeats. */
function grantGateItem(state: WorldState, result: GatePullResult, now: number): WorldState {
  const existing = state.codex.find((entry) => entry.id === result.item.id);
  if (existing) {
    const shards = duplicateToShards(result.rarity);
    return {
      ...state,
      economy: { ...state.economy, shards: state.economy.shards + shards },
      lastPull: { ...result, duplicate: true, shardsGained: shards },
    };
  }

  const entry = toCodexEntry(result.item, new Date(now).toISOString());
  const won: WorldState = {
    ...state,
    codex: [...state.codex, entry],
    lastPull: { ...result, duplicate: false },
  };
  return grantSetCompletions(won, now);
}

/**
 * plan.md 9.4 — "Completion rewards. Finishing a set grants a title, a
 * rank-up trial or a new quest dungeon."
 *
 * The title is the reward code can deliver without asking anyone: the set's
 * name is already known, and the line the review wrote for it is the line
 * the title carries. The title waits for its window like every other unlock,
 * so the moment plays once.
 */
function grantSetCompletions(state: WorldState, now: number): WorldState {
  let next = state;
  for (const setId of completedSets(state.codex, state.gatePool, state.codexSets)) {
    const set = state.codexSets.find((entry) => entry.id === setId);
    if (!set) continue;
    const id = `set:${setId}:keeper`;
    // The list that is being built, not the one this pass started with: two
    // sets finished in the same pull must not grant the same title twice.
    if (next.titles.some((title) => title.id === id)) continue;
    const entry: TitleEntry = {
      id,
      name: keeperName(set.name),
      earnedAt: dateKey(new Date(now)),
      // The line the review wrote for the set is the line the title says.
      // A set that came without one gets the plain fact.
      description:
        set.completionReward.trim() || `Every entry of ${set.name} is yours. The set is complete.`,
    };
    next = { ...next, titles: [...next.titles, entry] };
    next = queueUnlock(next, { kind: 'title', ...entry });
  }
  return next;
}

/**
 * The name a finished set gives the user.
 *
 * The title is code's, so it is the same every time: the keeper of the set
 * the user just finished.
 */
function keeperName(setName: string): string {
  const name = setName.trim().replace(/^The\s+/, '');
  return name.length > 0 ? `Keeper of the ${name}` : 'Keeper';
}

/* ------------------------------------------------------------------ *
 * Profile, settings and mode
 * ------------------------------------------------------------------ */

/**
 * plan.md 8 — the lock-in.
 *
 * Once the user picks Hard or No Mercy they cannot drop down for seven
 * days. Going up is always instant.
 */
export function modeChangeAllowed(
  state: WorldState,
  mode: IntensityMode,
  today: string,
): { allowed: boolean; until?: string } {
  const current = state.profile.mode;
  if (current === mode) return { allowed: true };
  const lowering =
    (current === 'no-mercy' && mode !== 'no-mercy') ||
    (current === 'hard' && mode === 'standard');
  if (!lowering) return { allowed: true };
  const until = state.profile.modeLockedUntil;
  if (!until || today >= until) return { allowed: true };
  return { allowed: false, until };
}

export function setMode(state: WorldState, mode: IntensityMode, today: string): WorldState {
  // Going up is always instant. Locking in applies when a hard mode is picked.
  const lockedUntil =
    mode === 'standard' ? undefined : addDays(today, MODE_LOCK_DAYS);
  if (!modeChangeAllowed(state, mode, today).allowed) return state;
  return {
    ...state,
    profile: {
      ...state.profile,
      mode,
      // The lock follows the mode. A switch back to Standard clears it.
      modeLockedUntil: lockedUntil,
    },
  };
}

export function setPersona(state: WorldState, persona: PersonaId): WorldState {
  return { ...state, profile: { ...state.profile, persona } };
}

/**
 * plan.md 14.2 — the user overrides the rules of the day.
 *
 * The override is set by the user and lasts until the day closes. While it is
 * on, the engine voids the stakes, holds back the interrupts and the
 * questions, and the planner writes a lighter day.
 */
export function setOverride(
  state: WorldState,
  override: UserOverride | undefined,
  now: number,
): WorldState {
  const rules = overrideRules(override);
  const next: WorldState = {
    ...state,
    settings: { ...state.settings, override },
  };
  // Questions that are already waiting are dropped when the System is told
  // to hold its tongue. They are not lost: the rule that queued them stays
  // armed, so they can still arrive once the override is lifted.
  const questionQueue = rules.suppressQuestions ? [] : state.questionQueue;
  return emit(
    { ...next, questionQueue },
    'user_override_set',
    override ? `override: ${override}` : 'override cleared',
    now,
    override ? { override } : undefined,
  );
}

export function updateSettings(state: WorldState, patch: Partial<Settings>): WorldState {
  const settings = { ...state.settings, ...patch };
  // plan.md 16.4 — the summaries are only kept while the user shares the
  // signal. Turning the signal off takes the numbers the app already read
  // with it, so nothing the user stopped sharing is left behind to be used
  // by a sealed condition or by the plan.
  const dropsUsage = patch.sharedUsage === false && Boolean(state.usage);
  if (dropsUsage) {
    const next: WorldState = { ...state, settings };
    delete next.usage;
    return next;
  }
  return { ...state, settings };
}

/**
 * The consent follows the device.
 *
 * plan.md 16.4 — the summaries are only kept while the user shares the
 * signal. A permission that has been revoked outside the app is not a
 * consent the app still holds: the app reads nothing, the planner must not
 * be told the signal is shared, and the numbers the app already read go
 * with it.
 *
 * A signal the user turned off on purpose is never turned back on by the
 * app — that is what the opt-out flag is for. A grant that comes back
 * turns the signal on again, because this runs on every foreground.
 */
export function applySignalGrants(
  state: WorldState,
  grants: { usage: boolean; health: boolean },
): WorldState {
  const settings = { ...state.settings };
  let changed = false;

  if (grants.usage) {
    if (!settings.usageOptOut && !settings.sharedUsage) {
      settings.sharedUsage = true;
      changed = true;
    }
  } else if (settings.sharedUsage) {
    settings.sharedUsage = false;
    changed = true;
  }
  if (grants.health) {
    if (!settings.healthOptOut && !settings.sharedHealth) {
      settings.sharedHealth = true;
      changed = true;
    }
  } else if (settings.sharedHealth) {
    settings.sharedHealth = false;
    changed = true;
  }

  if (!changed) return state;
  const next: WorldState = { ...state, settings };
  // The numbers the app already read go with the consent.
  if (!settings.sharedUsage && state.usage) delete next.usage;
  return next;
}

/**
 * The profile is edited in place, but not the mode.
 *
 * plan.md 8: the mode has a lock-in. It is changed through `setMode`, which
 * enforces the lock, and never through a profile patch — otherwise any
 * screen that edits the profile could quietly drop the mode.
 */
export function updateProfile(state: WorldState, patch: Partial<Profile>): WorldState {
  const next: Profile = { ...state.profile, ...patch };
  next.mode = state.profile.mode;
  next.modeLockedUntil = state.profile.modeLockedUntil;
  /**
   * The goals the user writes are the user's own.
   *
   * The list is replaced whole, and it is the user's list: the model's
   * reading of the goals is in the reading and is not touched by a list the
   * user typed.
   */
  if (patch.goals) next.goals = [...patch.goals];
  /**
   * A new letter is read again.
   *
   * plan.md 10.1 — "The user can rewrite it every few months, since people
   * change." The mark that says the letter has been distilled is taken off
   * here, so the reading is made again and the picture belongs to the letter
   * the user wrote now.
   */
  if (patch.letter !== undefined && patch.letter !== state.profile.letter) {
    next.distilledAt = undefined;
  }
  return { ...state, profile: next };
}

/**
 * The user rewrites the letter.
 *
 * plan.md 10.1 — the letter can be rewritten every few months. The user's own
 * words stay; the reading belongs to the letter it was made from, so it is
 * marked as belonging to an earlier letter and the model reads the new one
 * again as soon as it can.
 */
export function rewriteLetter(state: WorldState, letter: string): WorldState {
  return updateProfile(state, { letter, distilledAt: undefined });
}

/**
 * The user removes one of the System's lines.
 *
 * The System's picture of the user is the app's record, and a record the
 * user cannot correct is a record they cannot trust. The line goes, the rest
 * of the reading stays, and the line is not read again: the distillation is
 * not run because of a removal, so the letter is not read twice.
 */
export function forgetProfileLine(
  state: WorldState,
  kind: ProfileLineKind,
  index: number,
): WorldState {
  const reading = state.profile.reading;
  if (!reading) return state;
  if (!Number.isInteger(index) || index < 0) return state;

  if (kind === 'baseline' || kind === 'schedule') {
    const value = reading[kind];
    if (index !== 0 || value.trim().length === 0) return state;
    return {
      ...state,
      profile: { ...state.profile, reading: { ...reading, [kind]: '' } },
    };
  }

  const lines = reading[kind];
  if (!lines || index >= lines.length) return state;
  const next = lines.filter((_, position) => position !== index);
  return {
    ...state,
    profile: { ...state.profile, reading: { ...reading, [kind]: next } },
  };
}

/**
 * The phase the world is in, given the days it has been alive.
 *
 * The phase moves when a day closes, not when the app is opened, so the
 * taper follows the habit and not the calendar.
 */
export function phaseOf(state: WorldState, today: string): WorldPhase {
  return phaseForDays(daysSinceStart(Object.keys(state.days), today));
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

/* ------------------------------------------------------------------ *
 * Time helpers used by the UI
 * ------------------------------------------------------------------ */

export function todayKey(now: number = Date.now()): string {
  return dateKey(new Date(now));
}
