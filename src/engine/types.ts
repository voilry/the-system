/**
 * THE SYSTEM — engine types.
 *
 * Source of truth: docs/plan.md sections 6 (the plan), 7 (the game layer),
 * 13 (frozen versus free) and 14.2 (states owned by code).
 *
 * Everything here is plain, serialisable TypeScript so the engine stays pure
 * and testable. Runtime state lives in src/state.
 */

/* ------------------------------------------------------------------ *
 * States (plan.md 14.2) — owned by code, read by the AI.
 *
 * Two rows of that table are not fields of their own. The user's state
 * (active, idle, scrolling, in-quest, resting, sleeping, away) is carried
 * by the signals and the conditions of §14.1 — the phone reads the minutes
 * and the idle stretch, and the rules fire on them — and the System's own
 * mode (planning, executing, intervening, reviewing, dormant) is carried
 * by the facts it is made of: the plan being written, the day being live,
 * an interrupt waiting, a review due. A state that nothing reads is not a
 * state; it is a word.
 * ------------------------------------------------------------------ */

/**
 * The lists the world and the prompt both read.
 *
 * plan.md 14.2 — the states, the day types, the overrides and the phases are
 * one set of words each, and they are written down once. The type is derived
 * from the list, so a word added to the list is a word the type has, and the
 * prompt that reads the list cannot fall behind the code that enforces it.
 */
export const DAY_TYPES = ['normal', 'boss-day', 'recovery', 'rest', 'catch-up'] as const;
export const USER_OVERRIDES = ['sick', 'travel', 'exams', 'leave-me-alone'] as const;
export const WORLD_PHASES = ['awakening', 'calibration', 'growth', 'plateau', 'maintenance'] as const;
export const INTENSITY_MODES = ['standard', 'hard', 'no-mercy'] as const;

/**
 * The rarity tiers (plan.md 9.3).
 *
 * The tiers are a rule of the Gate, not a choice of colour: the engine rolls
 * them, the codex files them and the world counts them. The colours that draw
 * them live in the theme, and the theme reads the list from here — so a tier
 * the engine gains is a tier the theme has to draw, and the compiler says so.
 *
 * The type used to come from the theme's colour map, which meant the game's
 * vocabulary was typed by the presentation layer.
 */
export const RARITIES = ['common', 'rare', 'epic', 'legendary'] as const;

/**
 * The states, one list each.
 *
 * plan.md 14.2 — code owns the states and the AI reads them. The lists are
 * values here, so the transition tables have to cover every one of them and
 * the readers that check a state have one list to read.
 */
export const DAY_STATES = ['planned', 'active', 'closed', 'missed'] as const;
export const QUEST_STATES = [
  'offered',
  'accepted',
  'in-progress',
  'completed',
  'partial',
  'declined',
  'expired',
  'rerolled',
] as const;
export const DUNGEON_STATES = [
  'locked',
  'discovered',
  'open',
  'entered',
  'floor-cleared',
  'boss',
  'cleared',
  'collapsed',
  'abandoned',
] as const;
export const PLAN_STATES = ['drafting', 'validated', 'active', 'amended', 'closed', 'reviewed'] as const;

export type DayState = (typeof DAY_STATES)[number];
export type QuestState = (typeof QUEST_STATES)[number];
export type DungeonState = (typeof DUNGEON_STATES)[number];
export type PlanState = (typeof PLAN_STATES)[number];
export type DayType = (typeof DAY_TYPES)[number];
export type UserOverride = (typeof USER_OVERRIDES)[number];
export type WorldPhase = (typeof WORLD_PHASES)[number];
export type Rarity = (typeof RARITIES)[number];

/* ------------------------------------------------------------------ *
 * User-controlled choices
 * ------------------------------------------------------------------ */

export type IntensityMode = (typeof INTENSITY_MODES)[number];
export const PERSONA_IDS = ['system', 'sarcastic', 'cute'] as const;
export type PersonaId = (typeof PERSONA_IDS)[number];
export type Rank = 'E' | 'D' | 'C' | 'B' | 'A' | 'S';

/**
 * Why a day is a fallback.
 *
 * The three reasons are the three ways a night fails. The day carries the
 * reason so the screen can say what happened: "the model could not be
 * reached" and "the budget was spent" are different facts, and a user who
 * knows which one it was can do something about it.
 */
export const FALLBACK_REASONS = ['unreachable', 'invalid', 'budget'] as const;
export type FallbackReason = (typeof FALLBACK_REASONS)[number];

/** plan.md 8 — once Hard or No Mercy is picked it cannot be dropped for 7 days. */
export const MODE_LOCK_DAYS = 7;

export interface PersonaGuide {
  id: PersonaId;
  name: string;
  voice: string;
  rules: string[];
  examples: string[];
}

/* ------------------------------------------------------------------ *
 * Quest anatomy (plan.md 7.1)
 * ------------------------------------------------------------------ */

export type VerificationMethod = 'self-report' | 'usage-data' | 'health-connect';
export type TimerKind = 'start-within' | 'finish-by';

export interface QuestTarget {
  /** Concrete magnitude, e.g. 20. */
  value: number;
  /** Unit of measure, e.g. "squats", "minutes", "km". */
  unit: string;
}

export interface QuestTimer {
  kind: TimerKind;
  /** Duration in minutes. Bounds are enforced by the validator. */
  minutes: number;
  /** For "finish-by": the local clock time, "HH:mm", the quest must be finished by. */
  deadline?: string;
}

export interface QuestReward {
  xp: number;
  gold: number;
  keys: number;
}

/** Stakes are what is lost if the quest is dodged or expires. */
export interface QuestStakes {
  xp: number;
  gold: number;
  keys: number;
  /** No Mercy may drop a rank step. */
  rankStep?: boolean;
}

export interface Quest {
  id: string;
  title: string;
  objective: string;
  target: QuestTarget;
  timer: QuestTimer;
  reward: QuestReward;
  stakes?: QuestStakes;
  cue: string;
  twoMinute: {
    title: string;
    objective: string;
    target: QuestTarget;
  };
  identityVote: string;
  needTag: string;
  verification: VerificationMethod;
  /** AI's own estimate of completion, 0..1. Scored after close. */
  predictedCompletion: number;
  /** Set when the quest is a floor of a dungeon. */
  floorId?: string;
  /** Marks the boss floor of a dungeon. It must be the last floor. */
  isBoss?: boolean;
}

export interface Dungeon {
  id: string;
  name: string;
  rank: Rank;
  theme: string;
  /**
   * plan.md 7.2 — the dungeon waits for its entry condition.
   *
   * The condition is one the engine can evaluate. The dungeon stays locked
   * until it holds.
   */
  entryCondition?: ContingencyCondition;
  /** Paid when the dungeon is cleared. The floor rewards are paid one by one. */
  reward: QuestReward;
  /** 2 to 5 floors. The last is the boss floor. */
  floors: Quest[];
  /** HH:mm strings. The window in which the dungeon can be entered. */
  window: { start: string; end: string };
}

/* ------------------------------------------------------------------ *
 * Sealed content (plan.md 6.1, 6.5, 7.3)
 * ------------------------------------------------------------------ */

export type SealedKind = 'hidden-quest' | 'interrupt' | 'question';

export interface SealedEvent {
  id: string;
  kind: SealedKind;
  /** HH:mm window in which code rolls the exact moment. */
  window: { start: string; end: string };
  /** Condition that unlocks the event. Omitted means "just the window". */
  condition?: ContingencyCondition;
  quest?: Quest;
  question?: QuestionCard;
  /** Minutes of cooldown after a decline. */
  cooldownMinutes?: number;
  /**
   * The System's line when the event fires.
   *
   * The plan writes it. When it does not, code derives one from the
   * condition, so the line always carries a fact and never a placeholder.
   */
  systemLine?: string;
}

export type ContingencyCondition =
  | { type: 'all-quests-done-by'; time: string }
  | { type: 'quest-completed'; questId: string }
  | { type: 'scroll-minutes-after'; minutes: number; after: string }
  | { type: 'idle-minutes-after'; minutes: number; after: string }
  | { type: 'completion-count'; count: number; before: string }
  | { type: 'time-after'; time: string }
  | { type: 'time-before'; time: string }
  | { type: 'streak-at-least'; days: number }
  | { type: 'always' };

/**
 * What a contingency rule does when its condition holds.
 *
 * The three the engine runs: reveal a sealed event, make the System speak
 * now, or put a card in front of the user. plan.md 6.1 names the first two
 * as the examples. A shape the engine cannot carry is a rule that never
 * fires.
 */
export type ContingencyEffect =
  | { type: 'reveal'; refId: string }
  | { type: 'fire-interrupt'; refId: string }
  | { type: 'fire-question'; refId: string };

/**
 * Can this effect act on this sealed event?
 *
 * The engine runs a contingency rule against the sealed content, and the
 * validator checks the same contract before the plan is written down. The
 * two read the same rule here, so a rule cannot be accepted by one and
 * dropped by the other: a rule that makes the System speak at a card, or
 * that puts a card in front of the user at a hidden quest, never fires.
 */
export function effectCanActOn(
  type: ContingencyEffect['type'],
  event: SealedEvent,
): boolean {
  switch (type) {
    case 'fire-interrupt':
      // The System speaks about a quest, and only an interrupt carries one.
      return event.kind === 'interrupt' && event.quest !== undefined;
    case 'fire-question':
      return event.question !== undefined;
    case 'reveal':
      // The content appears: a quest joins the day, or a card is put in
      // front of the user.
      return event.quest !== undefined || event.question !== undefined;
    default:
      return false;
  }
}

export interface ContingencyRule {
  id: string;
  condition: ContingencyCondition;
  effect: ContingencyEffect;
  /** A rule fires at most once per day. */
  fired?: boolean;
}

/* ------------------------------------------------------------------ *
 * Question cards (plan.md 7.4)
 * ------------------------------------------------------------------ */

export type QuestionType = 'single-choice' | 'multi-select' | 'slider' | 'ranking' | 'short-text';

export interface QuestionOption {
  id: string;
  label: string;
}

export interface QuestionCard {
  id: string;
  type: QuestionType;
  prompt: string;
  options?: QuestionOption[];
  /** Slider bounds. */
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** Hidden learning reason, e.g. "learning: evening energy". */
  reason: string;
}

/* ------------------------------------------------------------------ *
 * Reply lines (plan.md 7.6)
 * ------------------------------------------------------------------ */

export interface ReplyLineSet {
  onTime: string;
  late: string;
  partial: string;
  streak: string;
  personalBest: string;
  dodged: string;
}

export type ReplyLines = Record<string, ReplyLineSet>;

/* ------------------------------------------------------------------ *
 * Plan (plan.md 6.1)
 * ------------------------------------------------------------------ */

/**
 * A Gate loot item. The AI fills the pool with items themed to the user's
 * world (plan.md 9.3); code owns the odds, the pity counter and the caps.
 */
export interface GatePoolItem {
  id: string;
  name: string;
  description: string;
  rarity: Rarity;
  glyph: string;
  /** The cryptic hint shown while the entry is still locked. */
  hint?: string;
}

export interface MarketStockItem {
  id: string;
  name: string;
  type: MarketItemType;
  /** Price in gold unless `currency` says otherwise. */
  price: number;
  currency: 'gold' | 'keys' | 'shards';
  description: string;
  /** Fixed effect payload, bounded by code. */
  effect?: MarketEffect;
  /**
   * Set by code when the item has been bought.
   *
   * The shelf is a shelf, not a catalogue: an item that has been bought is
   * gone, and the coins are never taken for the same thing twice. The model
   * never writes this — the plan schema strips it, the way it strips every
   * other code-owned mark.
   */
  sold?: boolean;
}

export type MarketItemType =
  | 'streak-shield'
  | 'quest-reroll'
  | 'rest-day-pass'
  | 'xp-boost'
  | 'cooldown-lift'
  | 'access-unlock'
  | 'shard-exchange';

export type MarketEffect =
  | { type: 'shield-missed-day' }
  | { type: 'reroll-quest'; questId: string }
  | { type: 'rest-day'; date: string }
  | { type: 'xp-boost'; multiplier: number; minutes: number }
  | { type: 'lift-cooldown'; minutes: number }
  | { type: 'unlock-dungeon'; dungeonId: string };

export interface WakeTrigger {
  id: string;
  reason: 'illness' | 'travel' | 'schedule-change' | 'user-replan-request' | 'plan-authored';
  condition?: ContingencyCondition;
}

export interface Plan {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  dayType: DayType;
  focus: string;
  focusNeed: string;
  dungeons: Dungeon[];
  /** Quests that do not belong to a dungeon. */
  quests: Quest[];
  sealed: SealedEvent[];
  contingencies: ContingencyRule[];
  questionCards: QuestionCard[];
  replyLines: ReplyLines;
  gateTheme: string;
  /** Loot the AI offers in the Gate. Code owns the odds and the pity counter. */
  gatePool: GatePoolItem[];
  marketStock: MarketStockItem[];
  wakeTriggers: WakeTrigger[];
  predictions: { dayCompletion: number };
  /**
   * plan.md 6.3 step 8 — "a short note on why it planned what it planned".
   * The decision log in `ops/decisions-log.md` is written from this.
   */
  decision?: string;
  /**
   * plan.md 18 — "Model unreachable: pre-generated fallback content keeps
   * the day running." A starter plan or a scaled-down plan carries this, so
   * the day can say what it is instead of pretending.
   */
  fallback?: boolean;
  /**
   * Why the day is a fallback.
   *
   * The three reasons are the three ways a night fails: the model could not
   * be reached, the answer did not fit the day, or the budget would not pay
   * for the call. plan.md 14.3 — "When a budget is spent, tool calls fail
   * with a clear message and the AI adapts" — so the day says which one it
   * was, in words, and not a generic apology.
   */
  fallbackReason?: FallbackReason;
  /**
   * plan.md 6.4 — a mid-day wake rewrites the rest of the day. The plan
   * carries the moment it was rewritten, so the day can say that it changed.
   */
  amendedAt?: number;
  /**
   * Set when the Plan reveal has played for this plan.
   *
   * The reveal belongs to the plan, not to the day: the same plan is shown
   * at the close of the night before and in the morning, and the mark has to
   * survive the day being opened, because opening the day replaces the day
   * record. It plays once: a tick that changes the world, a return to the
   * Space or a restart must not put the user back in front of it.
   */
  revealShownAt?: number;
  /** Plan lifecycle state, owned by code. */
  state: PlanState;
}

/* ------------------------------------------------------------------ *
 * Plan validation result
 * ------------------------------------------------------------------ */

export interface ValidationIssue {
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ValidationResult {
  ok: boolean;
  plan?: Plan;
  issues: ValidationIssue[];
}

/* ------------------------------------------------------------------ *
 * Runtime state
 * ------------------------------------------------------------------ */

export interface QuestRuntime {
  questId: string;
  state: QuestState;
  acceptedAt?: number;
  startedAt?: number;
  completedAt?: number;
  /** Epoch ms when the timer expires. */
  expiresAt?: number;
  /**
   * The kind of clock this run is on.
   *
   * The two-minute version runs on its own window, so the run may sit on a
   * different clock than the quest it came from. The screen reads this, so
   * the countdown and the ring follow the clock the run is really on.
   */
  timerKind?: TimerKind;
  /** Minutes of timer already consumed, for quiet-hours pausing. */
  pausedMinutes: number;
  roll?: RollTier;
  /** Two-minute version was used. */
  usedTwoMinute?: boolean;
  /** Set when the quest came from sealed content. */
  sealed?: boolean;
  /**
   * How many times the user dodged this quest today.
   *
   * plan.md 8: in No Mercy the same quest comes back until it is cleared.
   * The count is what raises the stakes and what tells the System that the
   * dodge was a choice.
   */
  declines?: number;
  /**
   * What the last dodge actually cost.
   *
   * The engine knows the exact numbers — the mode's multiplier, the weekly
   * cap and what was in the purse. The screen shows this, never a guess.
   */
  paidStakes?: QuestReward;
  /**
   * What the quest actually paid.
   *
   * The written reward is not the paid one: the visible roll multiplies it
   * and a bought boost multiplies the xp again. The celebration shows this
   * number, because it is the one the purse received.
   */
  paid?: QuestReward;
}

export interface DungeonRuntime {
  dungeonId: string;
  state: DungeonState;
  currentFloorIndex: number;
  collapsedAt?: number;
}

export type RollTier = 'normal' | 'bonus' | 'critical';

export interface DayRuntime {
  date: string;
  state: DayState;
  openedAt?: number;
  closedAt?: number;
  /** Set when the day was opened but produced no activity at all. */
  openedNoActivity?: boolean;
  /**
   * Set when a streak shield absorbed this missed day.
   *
   * The shield keeps the streak alive, so the day that was missed still
   * counts as broken for a close that happens later.
   */
  shielded?: boolean;
}

export interface EconomyState {
  xp: number;
  gold: number;
  keys: number;
  shards: number;
  level: number;
  rank: Rank;
  streak: number;
  /** Banked XP that Hard and No Mercy can cut. */
  bankedXp: number;
  bankedGold: number;
  /** Weekly penalty tracking, ISO week key. */
  weekKey: string;
  weekXpLost: number;
  weekGoldLost: number;
  /** Pity counter for Gate pulls. */
  pityCount: number;
  /** Streak shields owned. */
  streakShields: number;
}

export interface StatEntry {
  id: string;
  name: string;
  value: number;
  /** What real evidence moves this stat. */
  evidence: string;
  delta: number;
  history: number[];
}

export interface TitleEntry {
  id: string;
  name: string;
  earnedAt: string;
  description: string;
}

/**
 * A class.
 *
 * plan.md 7.5: "Classes are earned through behavior patterns, not given."
 * The weekly review may award one; code keeps the last one and writes it
 * down.
 */
export interface ClassEntry {
  id: string;
  name: string;
  description: string;
  earnedAt: string;
}

export interface CodexEntry {
  id: string;
  setId: string;
  name: string;
  description: string;
  rarity: Rarity;
  glyph: string;
  earnedAt?: string;
  hidden?: boolean;
}

export interface CodexSet {
  id: string;
  name: string;
  theme: string;
  /** How many entries this set holds. Code caps the size. */
  size: number;
  completionReward: string;
  /**
   * The AI named this set, so the name is not up for renaming.
   *
   * plan.md 12.3: the world bible holds the sets "to prevent renaming,
   * forgetting and contradiction". A set the pool implies gets a name made
   * of its id; a set the review authored keeps the name it was given.
   */
  authored?: boolean;
}

/** The states an interrupt moves through (plan.md 7.3). */
export const INTERRUPT_STATES = ['armed', 'shown', 'accepted', 'declined', 'expired'] as const;
export type InterruptState = (typeof INTERRUPT_STATES)[number];

export interface InterruptRuntime {
  id: string;
  questId: string;
  state: InterruptState;
  firedAt?: number;
  cooldownUntil?: number;
}

export interface DebriefInput {
  mood?: string;
  note?: string;
  /** Things the user did off-plan. */
  offPlan?: string[];
}

/* ------------------------------------------------------------------ *
 * Signals and digests (plan.md 14.1, 16.4)
 * ------------------------------------------------------------------ */

export type SignalType =
  | 'quest_accepted'
  | 'quest_completed'
  | 'quest_declined'
  | 'quest_expired'
  | 'idle_detected'
  | 'scroll_threshold_hit'
  | 'schedule_trigger_fired'
  | 'day_closed'
  | 'weekly_review_due'
  | 'app_opened'
  | 'health_data_synced'
  | 'user_message'
  | 'question_answered'
  | 'user_override_set'
  | 'day_amended'
  | 'class_change_refused'
  | 'sealed_event_fired';

export interface Signal {
  type: SignalType;
  at: number;
  reason: string;
  payload?: Record<string, unknown>;
}

export interface UsageDigest {
  /** Only present when the user granted Usage Access and shared the signal. */
  granted: boolean;
  windowStart: string;
  windowEnd: string;
  /** App category -> minutes. Never a raw app list. */
  categories: Record<string, number>;
  socialMinutes: number;
  totalMinutes: number;
  longestIdleMinutes: number;
}

export interface HealthDigest {
  granted: boolean;
  steps?: number;
  sleepMinutes?: number;
  workouts?: number;
}

/** The needs map (plan.md 10.4). A lens, not a rulebook. */
export interface ReviewNeedsArea {
  id: string;
  name: string;
  weight: number;
  confidence: number;
  evidence: string[];
}

/** What the weekly review hands back (plan.md 10.6). */
export interface WeeklyReviewOutput {
  summary?: string;
  patterns?: string[];
  needsMap?: ReviewNeedsArea[];
  stats?: Array<{
    id: string;
    name: string;
    value: number;
    evidence: string;
    delta?: number;
    history?: number[];
  }>;
  titles?: Array<{ id: string; name: string; description: string }>;
  sets?: CodexSet[];
  class?: { id: string; name: string; description: string };
  handoff?: string;
}

/**
 * What the Awakening hands back (plan.md 10.1).
 *
 * The letter is free text and carries what no form can. The model distills
 * it into the profile, the needs map and the first stats. Code owns the
 * limits; the model owns the wording.
 */
export interface AwakeningOutput {
  profile?: {
    goals?: string[];
    baseline?: string;
    schedule?: string;
    constraints?: string[];
    works?: string[];
    fails?: string[];
    avoid?: string[];
    observations?: string[];
  };
  needsMap?: ReviewNeedsArea[];
  stats?: Array<{
    id: string;
    name: string;
    value: number;
    evidence: string;
  }>;
  titles?: Array<{ id: string; name: string; description: string }>;
  sets?: CodexSet[];
  handoff?: string;
}

/** A day digest. What the planner reads. */
export interface DayDigest {
  date: string;
  dayType: DayType;
  focus: string;
  /**
   * plan.md 10.4 — the need the day leaned into.
   *
   * The weekly review checks the balance of the needs, and it can only do
   * that if the days it reviews say which need they served.
   */
  focusNeed: string;
  daysMissed: number;
  quests: Array<{
    questId: string;
    title: string;
    /**
     * The area of life the quest serves. The digest carries it so the
     * review can see whether the week leaned into one need and neglected
     * the rest.
     */
    needTag: string;
    /**
     * plan.md 11 — every action is a vote for who the user is becoming.
     *
     * The plan writes the vote for every quest. The digest keeps it, so the
     * day that was lived is the record of the votes that were cast.
     */
    identityVote?: string;
    state: QuestState;
    predicted: number;
    actual: number;
    startedAt?: number;
    completedAt?: number;
    usedTwoMinute?: boolean;
    roll?: RollTier;
  }>;
  dungeons: Array<{
    dungeonId: string;
    name: string;
    /** The theme of the dungeon. It is what the anti-repetition compares. */
    theme?: string;
    state: DungeonState;
    floorsCleared: number;
    floorsTotal: number;
  }>;
  debrief?: DebriefInput;
  usage?: UsageDigest;
  health?: HealthDigest;
  rewards: { xp: number; gold: number; keys: number };
  penalties: { xp: number; gold: number; rankDrop: boolean };
  label?: string;
}

/**
 * What the model calls have cost.
 *
 * plan.md 14.3 — "a token budget" among the world's budgets, and 16.2 — the
 * promise that a night lands "around cents per month". The ledger is what
 * makes the promise a number instead of a hope.
 *
 * It lives in the world so it survives a restart: a budget that forgets what
 * it spent when the app is closed is not a budget.
 */
export interface TokenLedger {
  /** The day the day counters belong to, "YYYY-MM-DD". */
  date: string;
  /** The month the month counter belongs to, "YYYY-MM". */
  month: string;
  /** The tokens spent today, by every call. */
  dayTokens: number;
  /** The tokens spent this month, by every call. */
  monthTokens: number;
  /** The calls made today. */
  calls: number;
}

/**
 * What one session of calls cost.
 *
 * A night may make more than one call: a validation error is worth one more
 * try. The spend is the sum of the calls, so the ledger counts what was
 * really spent and not what one call cost.
 */
export interface TokenSpend {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  /** How many calls the spend was made of. */
  calls: number;
}
