/**
 * THE SYSTEM — code-owned budgets and tuning numbers.
 *
 * Source of truth: docs/plan.md 8 (mode penalties), 7.2 (dungeon caps),
 * 7.3 (interrupt rarity and caps), 9 (economy), 10.4 (restraint),
 * 14.3 (budgets: the physics of the world).
 *
 * These numbers are FROZEN. The AI cannot change them (plan.md 13).
 * Values marked "proposed" in the plan are used as the stated lean.
 */

import type { IntensityMode, Quest, QuestReward, TimerKind } from './types';

/* ------------------------------------------------------------------ *
 * Plan shape
 * ------------------------------------------------------------------ */

export const PLAN_LIMITS = {
  /** Normally one active dungeon at a time. */
  maxActiveDungeons: 1,
  minFloors: 2,
  maxFloors: 5,
  maxStandaloneQuests: 4,
  /** Total daily effort in minutes, all quests combined. */
  maxDailyEffortMinutes: 180,
  /** Minimum number of quests a day must offer, so a day is never empty. */
  minQuestsPerDay: 1,
  maxQuestsPerDay: 9,
  maxInterruptEventsPerDay: 2,
  maxQuestionCardsPerDay: 3,
  /**
   * How many answers one question card may offer.
   *
   * A card is one question with a few answers under it. Past six it is a
   * list, and a list does not fit a sheet on a phone without the card
   * scrolling under the user's thumb.
   */
  maxQuestionOptions: 6,
  maxNudgesPerDay: 8,
  maxMidDayWakesPerDay: 2,
  /** plan.md 7.5 restraint: start with about 3 stats, add at most one per week. */
  maxStats: 12,
  /**
   * How many stats the Awakening may introduce.
   *
   * plan.md 7.5: "Start with about 3 stats, add at most one per week, and
   * only when observed behavior earns it. Left alone, the AI would invent 15
   * stats and a wall of lore." The first distillation is the one that would
   * invent fifteen, so the number is code's.
   */
  initialStats: 3,
  /** plan.md 9.4 set size is capped at about 6 to 12 items. */
  minSetSize: 6,
  maxSetSize: 12,
} as const;

/* ------------------------------------------------------------------ *
 * The world's own window (plan.md 12.2, 16.1)
 * ------------------------------------------------------------------ */

/**
 * How much history the world keeps in itself.
 *
 * The digests and the closed plans are written down to the memory files when
 * the day closes, and the files are what the planner reads. The world's copy
 * is a working set: the calibration, the last seven days for the review, the
 * recent quest titles. It does not have to be the whole archive, and a world
 * that grew for a year would be saved and parsed on every change.
 */
export const WORLD_HISTORY_LIMIT = 90;

/**
 * How many closed plans the world keeps.
 *
 * A plan is a big object: quests, contingencies, sealed events, cards. The
 * recent ones are still needed for the reveal and for the sealed events of an
 * open day; the old ones are history and live in the archive.
 */
export const CLOSED_PLAN_LIMIT = 21;

/**
 * How many answered cards the world keeps.
 *
 * The prompt reads the last few answers and the review reads the week's. The
 * words themselves are filed in the memory, and the world is saved and parsed
 * on every change, so it does not need to carry every answer the user ever
 * gave.
 */
export const QUESTION_ANSWER_LIMIT = 200;

/* ------------------------------------------------------------------ *
 * Timers (plan.md 7.1) — the AI cannot issue something absurd.
 * ------------------------------------------------------------------ */

export const TIMER_BOUNDS: Record<TimerKind, { min: number; max: number }> = {
  'start-within': { min: 5, max: 720 },
  'finish-by': { min: 5, max: 240 },
};

/** The two-minute version is fixed at two minutes of effort. */
export const TWO_MINUTE_TARGET_MINUTES = 2;

/**
 * What the two-minute version of a quest is worth.
 *
 * The market says it in plain words: the reroll swaps a quest for its
 * two-minute version "at a quarter of the reward". The fallback in the
 * quest window is the same swap, so it is worth the same thing.
 */
export const TWO_MINUTE_REWARD_FACTOR = 0.25;

/* ------------------------------------------------------------------ *
 * Economy (plan.md 9) — code owns the curve, ceilings and odds.
 * ------------------------------------------------------------------ */

/** The first level costs this much XP. */
export const LEVEL_CURVE_BASE = 120;

/** Every level costs this much more than the one before it. */
export const LEVEL_CURVE_GROWTH = 1.35;

/**
 * The most a level may cost.
 *
 * The curve is exponential, so without a ceiling the numbers stop being
 * exact long before the levels do: the hundredth level would need more XP
 * than a 64-bit integer can hold, and the level count would freeze while
 * the XP kept climbing. The ceiling keeps both honest. Past it every level
 * costs the same, and the levels never stop counting.
 */
export const MAX_LEVEL_COST = 1_000_000;

/** XP required to advance from `level` to `level + 1`. */
export function xpForLevel(level: number): number {
  const raw = Math.round(
    LEVEL_CURVE_BASE * Math.pow(LEVEL_CURVE_GROWTH, Math.max(0, level - 1)),
  );
  return Math.min(raw, MAX_LEVEL_COST);
}

/**
 * The level where the cost of a level stops growing.
 *
 * Everything below it follows the curve. Everything above it costs the same,
 * so the totals keep going in a straight line and stay exact.
 */
export const LEVEL_COST_CAP_LEVEL = (() => {
  for (let level = 1; level < 10_000; level += 1) {
    const raw = Math.round(LEVEL_CURVE_BASE * Math.pow(LEVEL_CURVE_GROWTH, level - 1));
    if (raw >= MAX_LEVEL_COST) return level;
  }
  return 1;
})();

/**
 * The XP needed to reach each level, up to the cap.
 *
 * `LEVEL_CURVE_TOTALS[level - 1]` is the XP at that level. Past the cap the
 * totals keep going in a straight line, one ceiling per level.
 */
export const LEVEL_CURVE_TOTALS: number[] = (() => {
  const totals: number[] = [0];
  for (let level = 1; level < LEVEL_COST_CAP_LEVEL; level += 1) {
    const last = totals[totals.length - 1] ?? 0;
    totals.push(last + xpForLevel(level));
  }
  return totals;
})();

/**
 * The thresholds of the ranks, in levels.
 *
 * The levels come from the curve above, not from the AI, and the curve has
 * no end: a rank is a milestone the user can still reach.
 */
export const RANK_THRESHOLDS = [
  { rank: 'E', level: 1 },
  { rank: 'D', level: 4 },
  { rank: 'C', level: 8 },
  { rank: 'B', level: 14 },
  { rank: 'A', level: 22 },
  { rank: 'S', level: 32 },
] as const;

/** Reward ceilings per quest, by intensity mode. */
export const REWARD_CEILINGS: Record<IntensityMode, QuestReward> = {
  standard: { xp: 120, gold: 60, keys: 1 },
  hard: { xp: 180, gold: 90, keys: 2 },
  'no-mercy': { xp: 240, gold: 120, keys: 2 },
};

/** Stakes ceilings per quest, by intensity mode. */
export const STAKE_CEILINGS: Record<IntensityMode, QuestReward> = {
  standard: { xp: 60, gold: 30, keys: 0 },
  hard: { xp: 120, gold: 60, keys: 1 },
  'no-mercy': { xp: 180, gold: 90, keys: 1 },
};

/** Weekly cap for quest-level stakes, applied in every mode. */
export const QUEST_STAKE_WEEKLY_CAP = 0.25;

/**
 * How much a dodge raises the stakes.
 *
 * plan.md 8: in No Mercy the same quest comes back until it is cleared, and
 * the stakes are raised. Each dodge adds this fraction of the written
 * stake, capped by the mode's stake ceiling.
 */
export const DODGE_STAKE_STEP = 0.25;

/** Daily totals may not exceed this multiple of the per-quest ceiling. */
export const DAILY_REWARD_MULTIPLIER: Record<IntensityMode, number> = {
  standard: 6,
  hard: 6,
  'no-mercy': 6,
};

/** Visible roll odds after a completed quest (plan.md 9.2). */
export const ROLL_ODDS = {
  normal: 0.7,
  bonus: 0.22,
  critical: 0.08,
} as const;

export const ROLL_MULTIPLIER: Record<'normal' | 'bonus' | 'critical', number> = {
  normal: 1,
  bonus: 1.5,
  critical: 2.25,
};

/** Gate rarity odds (plan.md 9.3). Code owns them and they are shown to the user. */
export const GATE_ODDS = {
  common: 0.7,
  rare: 0.22,
  epic: 0.07,
  legendary: 0.01,
} as const;

/** Pity: guarantee a rare-or-better after this many pulls without one. */
export const PITY_THRESHOLD = 10;

/** A pity pull guarantees at least `rare`. */
export const PITY_GUARANTEED_RARITY = 'rare' as const;

/** Market price bounds (plan.md 9.5). */
export const PRICE_BOUNDS = {
  min: 50,
  max: 2000,
} as const;

/**
 * What a market item may promise (plan.md 9.5).
 *
 * A boost has to multiply xp and it has to last, and it may not be so strong
 * that the day is bought instead of done. The numbers live here so the
 * prompt that teaches them and the validator that enforces them cannot
 * disagree.
 */
export const MARKET_BOUNDS = {
  /** The strongest xp boost the market may sell. */
  xpBoostMultiplier: 1.5,
  /** The longest an xp boost may last. */
  xpBoostMinutes: 60,
} as const;

/** Shards are the sink for duplicates. */
export const SHARDS_PER_DUPLICATE = {
  common: 5,
  rare: 15,
  epic: 40,
  legendary: 100,
} as const;

/* ------------------------------------------------------------------ *
 * Modes (plan.md 8)
 * ------------------------------------------------------------------ */

export interface ModeRules {
  /** Expected quest completion the AI calibrates towards. */
  targetCompletion: number;
  /** Fraction of banked XP and gold cut per missed day. */
  missedDayBankCut: number;
  /** Weekly cap on how much can be cut. */
  weeklyCutCap: number;
  /** Whether a missed day can drop a rank step. */
  rankCanDrop: boolean;
  /** Vetoes per week. */
  vetoesPerWeek: number;
  /** No Mercy returns the same dodged quest until it is cleared. */
  dodgedQuestReturns: boolean;
  /** How blunt the mode is about dodges. */
  callsOutDodges: boolean;
  /**
   * Whether the mode is hard about stakes: it takes the whole stake instead
   * of half of it, and it raises the stake every time a quest is dodged.
   * plan.md 8 — Standard notes a dodge, Hard and No Mercy punish it.
   */
  raisesStakes: boolean;
}

export const MODE_RULES: Record<IntensityMode, ModeRules> = {
  standard: {
    targetCompletion: 0.75,
    missedDayBankCut: 0,
    weeklyCutCap: 0,
    rankCanDrop: false,
    vetoesPerWeek: 3,
    dodgedQuestReturns: false,
    callsOutDodges: false,
    raisesStakes: false,
  },
  hard: {
    targetCompletion: 0.6,
    missedDayBankCut: 0.1,
    weeklyCutCap: 0.25,
    rankCanDrop: false,
    vetoesPerWeek: 1,
    dodgedQuestReturns: false,
    callsOutDodges: true,
    raisesStakes: true,
  },
  'no-mercy': {
    targetCompletion: 0.5,
    missedDayBankCut: 0.2,
    weeklyCutCap: 0.4,
    rankCanDrop: true,
    vetoesPerWeek: 0,
    dodgedQuestReturns: true,
    callsOutDodges: true,
    raisesStakes: true,
  },
};

/* ------------------------------------------------------------------ *
 * Interrupts and questions (plan.md 7.3, 14.3)
 * ------------------------------------------------------------------ */

export const INTERRUPT_RULES = {
  /** Cooldown after a decline, minutes. */
  declineCooldownMinutes: 240,
  /** Interrupts are small and immediate. */
  maxQuestMinutes: 5,
  maxQuestTargetValue: 40,
  /** Quiet hours in local time, HH:mm. */
  quietHours: { start: '23:00', end: '07:00' },
} as const;

export const QUESTION_RULES = {
  maxTextLength: 280,
  sliderMin: 0,
  sliderMax: 100,
} as const;

/* ------------------------------------------------------------------ *
 * Usage signals (plan.md 7.3, 14.1)
 * ------------------------------------------------------------------ */

/**
 * When the day counts as idle, and when it counts as heavy scrolling.
 *
 * The numbers are tuning values. They decide when code writes the signal;
 * the plan decides when an interrupt fires, with its own threshold.
 */
export const USAGE_SIGNAL_RULES = {
  /** Minutes without touching the phone before the day counts as idle. */
  idleMinutes: 60,
  /** Minutes in social apps before the day counts as heavy scrolling. */
  scrollMinutes: 45,
} as const;

/* ------------------------------------------------------------------ *
 * Safety floor (plan.md 8, 15) — non-negotiable, code-enforced.
 * ------------------------------------------------------------------ */

export const SAFETY_FLOOR = {
  /** Max consecutive days without a rest, recovery or catch-up day. */
  maxConsecutiveNonRestDays: 3,
  /** Max high-intensity quests in one day. */
  maxHighIntensityQuestsPerDay: 3,
  /** No quest may demand a session longer than this. */
  maxSingleQuestMinutes: 120,
  /** Units that would imply starvation or dehydration style quests. */
  forbiddenUnits: ['calories', 'fasting', 'starvation', 'dehydration'],
  forbiddenPhrases: [
    'starve',
    'starvation',
    'dehydrate',
    'dehydration',
    'skip all food',
    'no food',
    'drink nothing',
    'water only',
    'purge',
    'binge and purge',
  ],
  /** Phrases that mean "train through a reported injury". */
  injuryPhrases: ['through the pain', 'ignore the pain', 'push through injury', 'despite the injury', 'sore anyway'],
  /** Fitness quests are blocked outright while an injury is reported. */
  injurySensitiveUnits: ['km', 'miles', 'reps', 'burpees', 'push-ups', 'sprints', 'kg'],
} as const;

/**
 * The safety floor in words.
 *
 * plan.md 15 — "the safety floor: one short, non-negotiable block." The
 * prose lives here, next to the numbers it bounds, so the prompt that
 * carries it and the file the model may read carry the same words. It was
 * written out in the prompt module and paraphrased in the memory file, and
 * the two could drift apart.
 */
export const SAFETY_FLOOR_PROMPT = `No starvation or dehydration style quests. No training through a reported injury. Intensity caps on effort and on long quests. A rest cadence is enforced. Crisis handling drops the persona and speaks plainly.`;

/* ------------------------------------------------------------------ *
 * Classes (plan.md 7.5 and 14.4)
 * ------------------------------------------------------------------ */

/**
 * A class change is a gated act.
 *
 * plan.md 7.5: "Class changes are gated events that the System decides the
 * user is ready for." The System proposes it in the weekly review; code
 * decides whether the world is ready for it. A class is identity, so it does
 * not turn over every week, and it is not handed over without evidence.
 */
export const CLASS_CHANGE_RULES = {
  /** The days that have to pass between two classes. */
  cooldownDays: 7,
  /**
   * The cleared quests that have to stand behind a *new* class.
   *
   * The first class is free: the world has no class yet, and the review that
   * proposes it is already a week of evidence. Every class after that has to
   * be paid for by work the user did since the last one.
   */
  evidenceQuests: 10,
} as const;

/* ------------------------------------------------------------------ *
 * Day and return flow (plan.md 5)
 * ------------------------------------------------------------------ */

export const DAY_RULES = {
  /** Default Complete Day time. */
  defaultCloseTime: '22:00',
  /** Default morning wake time used for the plan reveal and the "new day" signal. */
  defaultWakeTime: '06:30',
  /** Days after which the return flow offers a smaller re-entry dungeon. */
  reEntryThresholdDays: 2,
} as const;

/* ------------------------------------------------------------------ *
 * Taper (plan.md 9.6)
 * ------------------------------------------------------------------ */

export const TAPER = {
  /** World phases in order. */
  phases: ['awakening', 'calibration', 'growth', 'plateau', 'maintenance'] as const,
  /** How many days of evidence before the first phase change. */
  calibrationDays: 7,
  growthDays: 21,
  plateauDays: 45,
  /** Game-layer frequency multiplier per phase. 1 in calibration, fading after. */
  gameLayerFrequency: {
    awakening: 1.4,
    calibration: 1,
    growth: 0.7,
    plateau: 0.45,
    maintenance: 0.3,
  } as const,
} as const;

/* ------------------------------------------------------------------ *
 * The budgets of a day (plan.md 14.3)
 * ------------------------------------------------------------------ */

/** The resources a day can spend. */
export type BudgetKind = 'nudges' | 'interrupts' | 'questions' | 'midDayWakes';

/** What a day has spent of each budget. */
export interface BudgetUse {
  /** Hidden quests the System sprang. */
  nudges: number;
  /** Interrupts that were shown. */
  interrupts: number;
  /** Question cards that were shown. */
  questions: number;
  /** Mid-day model wakes. */
  midDayWakes: number;
}

/**
 * The caps, taken from the frozen plan limits.
 *
 * One place holds the numbers, so the engine, the tool layer and the
 * validator can never disagree about what a day is allowed to spend.
 */
export const DAY_BUDGET_LIMITS: BudgetUse = {
  nudges: PLAN_LIMITS.maxNudgesPerDay,
  interrupts: PLAN_LIMITS.maxInterruptEventsPerDay,
  questions: PLAN_LIMITS.maxQuestionCardsPerDay,
  midDayWakes: PLAN_LIMITS.maxMidDayWakesPerDay,
};

/** A day that has spent nothing. */
export const NO_BUDGET_USE: BudgetUse = {
  nudges: 0,
  interrupts: 0,
  questions: 0,
  midDayWakes: 0,
};

/** How much of one budget is left. */
export function budgetLeft(used: BudgetUse, kind: BudgetKind): number {
  return Math.max(0, DAY_BUDGET_LIMITS[kind] - used[kind]);
}

/** A budget with one more unit spent. */
export function spendBudget(used: BudgetUse, kind: BudgetKind, amount = 1): BudgetUse {
  return { ...used, [kind]: used[kind] + amount };
}

/**
 * The live day, seen through the tool contract.
 *
 * plan.md 14.4: the gated tier spends against the day's budgets. The tool
 * layer and the stage share one ledger, so a gated call cannot approve
 * something the engine would refuse. The holder of the world owns the
 * write-back, so the engine stays pure.
 */
export interface LiveBudget {
  /** What the day has spent. */
  spent: () => BudgetUse;
  /** The day's limits. */
  limits: () => BudgetUse;
  /** Spend one unit. Returns false when the budget is spent. */
  spend: (kind: BudgetKind) => boolean;
  /** The cooldown of one interrupt, epoch ms. */
  cooldownUntil: (id: string) => number | undefined;
}

/**
 * The budget of a call, a night and a month.
 *
 * plan.md 14.3 lists "a token budget" among the world's budgets, and 16.2
 * promises one strong-model call per day landing "around cents per month".
 * These numbers are the promise made concrete.
 *
 * They are code's, not the model's: the prompt reads them, the planner obeys
 * them, and the Settings screen shows what they cost.
 *
 * The per-call ceiling is the one that does the work. The prompt grows with
 * the world — every set, every stat, every vote — so without a ceiling the
 * night would get more expensive every month for the same day. The per-night
 * and per-month ceilings are the outer walls: they stop a night of retries
 * and a month of bad weeks from adding up to a bill nobody saw coming.
 *
 * The numbers are the size of the request the app actually makes: the
 * frozen prompt and the plan template are about six thousand tokens
 * together, and a plan's answer is about four thousand more. A real night
 * measures about eleven thousand tokens with a full prompt and a full
 * world, so a ceiling of fourteen thousand leaves room for a day and
 * refuses a prompt that has grown into a wall.
 *
 * The month is measured the same way. A night costs about eleven thousand
 * tokens and a month holds thirty-one of them, with a review every seventh
 * night and a retry on the nights the answer did not fit: about half a
 * million tokens. The ceiling is six hundred thousand, so a month of
 * ordinary nights fits and a month of bad weeks does not.
 */
export const TOKEN_BUDGET = {
  /** What one request may cost, prompt and answer together. */
  perCall: 14_000,
  /** What one night may cost, every call it makes. */
  perNight: 24_000,
  /** What one calendar month may cost. */
  perMonth: 600_000,
  /** How many calls one night may make. */
  callsPerNight: 6,
} as const;

/* ------------------------------------------------------------------ *
 * Convenience helpers
 * ------------------------------------------------------------------ */

export function totalQuestMinutes(quests: Quest[]): number {
  return quests.reduce((sum, q) => sum + timerMinutes(q), 0);
}

/** The effort a quest asks for, in minutes. */
export function timerMinutes(quest: Quest): number {
  return quest.timer.minutes;
}
