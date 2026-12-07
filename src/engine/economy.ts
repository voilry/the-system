/**
 * THE SYSTEM — economy.
 *
 * Source of truth: docs/plan.md 9 (rewards and economy), 8 (real losses),
 * 7.5 (stats, ranks, classes and titles), 13 (the economy is frozen).
 *
 * Pure functions. The caller supplies the random source so behaviour is
 * deterministic under test.
 */

import {
  DODGE_STAKE_STEP,
  LEVEL_COST_CAP_LEVEL,
  LEVEL_CURVE_TOTALS,
  MAX_LEVEL_COST,
  MODE_RULES,
  QUEST_STAKE_WEEKLY_CAP,
  RANK_THRESHOLDS,
  ROLL_MULTIPLIER,
  ROLL_ODDS,
  STAKE_CEILINGS,
  TWO_MINUTE_REWARD_FACTOR,
  xpForLevel,
} from './budgets';
import type { EconomyState, IntensityMode, QuestReward, Rank, RollTier } from './types';

/* ------------------------------------------------------------------ *
 * Random source
 * ------------------------------------------------------------------ */

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ *
 * Level and rank
 * ------------------------------------------------------------------ */

/** Total XP needed to reach a level. */
export function xpAtLevel(level: number): number {
  if (level <= LEVEL_COST_CAP_LEVEL) return LEVEL_CURVE_TOTALS[level - 1] ?? 0;
  // Past the cap every level costs the same, so the totals go in a line.
  const base = LEVEL_CURVE_TOTALS[LEVEL_COST_CAP_LEVEL - 1] ?? 0;
  return base + (level - LEVEL_COST_CAP_LEVEL) * MAX_LEVEL_COST;
}

/** The level implied by a pool of XP. */
export function levelForXp(xp: number): number {
  if (!Number.isFinite(xp) || xp <= 0) return 1;
  const capBase = LEVEL_CURVE_TOTALS[LEVEL_COST_CAP_LEVEL - 1] ?? 0;
  if (xp >= capBase) {
    // Past the cap the levels are a straight line: one ceiling per level.
    return LEVEL_COST_CAP_LEVEL + Math.floor((xp - capBase) / MAX_LEVEL_COST);
  }
  // Below the cap the totals are a table, and the level is the last row the
  // XP reaches. The search is a binary one, so a large pool of XP costs the
  // same as a small one.
  let low = 0;
  let high = LEVEL_CURVE_TOTALS.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if ((LEVEL_CURVE_TOTALS[mid] ?? 0) <= xp) low = mid;
    else high = mid - 1;
  }
  return low + 1;
}

/** Rank is code-owned and follows the level. */
export function rankForLevel(level: number): Rank {
  let rank: Rank = 'E';
  for (const threshold of RANK_THRESHOLDS) {
    if (level >= threshold.level) rank = threshold.rank;
  }
  return rank;
}

export function rankIndex(rank: Rank): number {
  return RANK_THRESHOLDS.findIndex((entry) => entry.rank === rank);
}

export function rankAtIndex(index: number): Rank {
  const clamped = Math.max(0, Math.min(RANK_THRESHOLDS.length - 1, index));
  return RANK_THRESHOLDS[clamped]?.rank ?? 'E';
}

/** XP progress inside the current level, 0..1. */
export function levelProgress(xp: number): { level: number; into: number; needed: number } {
  const level = levelForXp(xp);
  const into = xp - xpAtLevel(level);
  const needed = xpForLevel(level);
  return { level, into, needed: needed === 0 ? 1 : needed };
}

/**
 * The penalty ceiling (plan.md 8): a user is never cut below the XP floor
 * of their current level, so climbing out always stays possible.
 */
export function xpFloorForLevel(level: number): number {
  return xpAtLevel(level);
}

/** The part of the XP pool that may be cut. */
export function bankedXpFor(xp: number): number {
  return Math.max(0, xp - xpFloorForLevel(levelForXp(xp)));
}

/* ------------------------------------------------------------------ *
 * Rolls
 * ------------------------------------------------------------------ */

/**
 * The odds of the three tiers.
 *
 * The taper changes them: the odds of a bonus or a critical fall as the
 * habit solidifies, so the visible roll stops being the point.
 */
export interface RollOdds {
  normal: number;
  bonus: number;
  critical: number;
}

/** A completed quest triggers a visible roll: normal, bonus or critical. */
export function rollTier(rng: Rng = Math.random, odds: RollOdds = ROLL_ODDS): RollTier {
  const roll = rng();
  if (roll < odds.critical) return 'critical';
  if (roll < odds.critical + odds.bonus) return 'bonus';
  return 'normal';
}

export function rollMultiplier(tier: RollTier): number {
  return ROLL_MULTIPLIER[tier];
}

/* ------------------------------------------------------------------ *
 * Rewards
 * ------------------------------------------------------------------ */

export interface RewardResult {
  economy: EconomyState;
  xpGained: number;
  goldGained: number;
  keysGained: number;
  levelsGained: number;
  ranksGained: Rank[];
}

export function createEconomy(): EconomyState {
  return {
    xp: 0,
    gold: 0,
    keys: 0,
    shards: 0,
    level: 1,
    rank: 'E',
    streak: 0,
    bankedXp: 0,
    bankedGold: 0,
    weekKey: '',
    weekXpLost: 0,
    weekGoldLost: 0,
    pityCount: 0,
    streakShields: 0,
  };
}

/** Apply a quest reward, including the visible roll multiplier. */
export function applyQuestReward(
  economy: EconomyState,
  reward: QuestReward,
  tier: RollTier = 'normal',
): RewardResult {
  const multiplier = rollMultiplier(tier);
  const xpGained = Math.round(reward.xp * multiplier);
  const goldGained = Math.round(reward.gold * multiplier);
  const keysGained = reward.keys;

  const xp = economy.xp + xpGained;
  const level = levelForXp(xp);
  // The rank is earned by levelling up. A rank that a penalty dropped is
  // only given back when the user levels up again: plan.md 8 says a missed
  // day in No Mercy can drop a rank step, and a consequence the next quest
  // undoes is not a consequence.
  const levelledUp = level > economy.level;
  const rank = levelledUp ? rankForLevel(level) : economy.rank;
  const levelsGained = Math.max(0, level - economy.level);
  const ranksGained: Rank[] = [];

  let currentRank = economy.rank;
  while (rankIndex(rank) > rankIndex(currentRank)) {
    currentRank = rankAtIndex(rankIndex(currentRank) + 1);
    ranksGained.push(currentRank);
  }

  return {
    economy: {
      ...economy,
      xp,
      gold: economy.gold + goldGained,
      keys: economy.keys + keysGained,
      level,
      rank,
      bankedXp: bankedXpFor(xp),
      bankedGold: economy.gold + goldGained,
    },
    xpGained,
    goldGained,
    keysGained,
    levelsGained,
    ranksGained,
  };
}

/**
 * What the two-minute version of a quest is worth.
 *
 * The market says it in plain words: the reroll swaps a quest for its
 * two-minute version "at a quarter of the reward". The fallback in the
 * quest window is the same swap, so it is worth the same thing — otherwise
 * two minutes of work would pay for the whole quest.
 *
 * A reward of nothing stays nothing: the smaller version does not invent a
 * payout the quest never carried.
 */
export function smallerQuestReward(reward: QuestReward): QuestReward {
  return {
    xp: reward.xp > 0 ? Math.max(1, Math.round(reward.xp * TWO_MINUTE_REWARD_FACTOR)) : 0,
    gold: reward.gold > 0 ? Math.max(1, Math.round(reward.gold * TWO_MINUTE_REWARD_FACTOR)) : 0,
    keys: reward.keys,
  };
}

/* ------------------------------------------------------------------ *
 * Penalties (plan.md 8 — real losses, capped)
 * ------------------------------------------------------------------ */

export interface PenaltyResult {
  economy: EconomyState;
  xpLost: number;
  goldLost: number;
  rankDrop: boolean;
  /** True when a streak shield absorbed the loss. */
  absorbed: boolean;
}

export interface PenaltyInput {
  /** Absolute XP to lose. */
  xp: number;
  /** Absolute gold to lose. */
  gold: number;
  /** Whether this penalty may drop a rank step. */
  rankStep?: boolean;
  /** Week key used for the weekly cap. */
  weekKey: string;
  /** Fraction of banked totals that may be lost in the whole week. */
  weeklyCutCap: number;
}

/**
 * Losses are percentage-based with a cap per day and a cap per week
 * (plan.md 8). The weekly cap is a fraction of the banked totals, measured
 * against what is banked now plus what has already been cut this week, so a
 * loss never shrinks the room the next loss has.
 *
 * The loss itself knows nothing about shields: a shield absorbs a *missed
 * day*, and that rule belongs to the missed day.
 */
export function applyPenalty(economy: EconomyState, input: PenaltyInput): PenaltyResult {
  let next = { ...economy };

  // A new week starts with a clean sheet. The counters of the old week do
  // not follow the user into the new one.
  //
  // The week only moves forward. A loss that is priced late — a missed day
  // from last week — is charged against the room that is left now and never
  // opens it.
  if (input.weekKey > economy.weekKey) {
    next = { ...next, weekKey: input.weekKey, weekXpLost: 0, weekGoldLost: 0 };
  }

  // The weekly cap is a fraction of the banked totals as they stand plus
  // what the week has already taken, so the room left does not shrink as
  // the loss is applied.
  const xpRoom = Math.max(
    0,
    Math.floor((next.bankedXp + next.weekXpLost) * input.weeklyCutCap) - next.weekXpLost,
  );
  const goldRoom = Math.max(
    0,
    Math.floor((next.bankedGold + next.weekGoldLost) * input.weeklyCutCap) - next.weekGoldLost,
  );

  let xpLost = Math.min(input.xp, xpRoom);
  let goldLost = Math.min(input.gold, goldRoom);

  // Never cut below the level floor.
  const floor = xpFloorForLevel(next.level);
  xpLost = Math.min(xpLost, Math.max(0, next.xp - floor));
  // Gold has no floor, but the user never goes into debt. A loss takes what
  // is there and stops.
  goldLost = Math.min(goldLost, Math.max(0, next.gold));

  const xp = next.xp - xpLost;
  const gold = next.gold - goldLost;
  const level = levelForXp(xp);
  // The rank follows the level down, and it never sits above what the level
  // earns. A rank that an earlier penalty dropped stays dropped: the drop
  // is given back by levelling up, not by the next missed day.
  const earned = rankForLevel(level);
  let rank = rankIndex(economy.rank) > rankIndex(earned) ? earned : economy.rank;
  let rankDrop = false;

  if (input.rankStep && rankIndex(rank) > 0) {
    // One step down from where the rank is now. The mode says a missed day
    // can drop a rank step, and every missed day drops one.
    rank = rankAtIndex(rankIndex(rank) - 1);
    rankDrop = true;
  }

  return {
    economy: {
      ...next,
      xp,
      gold,
      level,
      rank,
      bankedXp: bankedXpFor(xp),
      bankedGold: gold,
      weekXpLost: next.weekXpLost + xpLost,
      weekGoldLost: next.weekGoldLost + goldLost,
    },
    xpLost,
    goldLost,
    rankDrop,
    absorbed: false,
  };
}

/**
 * plan.md 8 — a missed day forfeits that day's earnings and resets the
 * streak. Hard and No Mercy also cut banked totals, capped per week.
 *
 * A streak shield absorbs the missed day: the cost and the streak survive,
 * and the day is still gone. The rule lives here and not in the caller,
 * because the caller is the place where it can be forgotten — and a shield
 * the user paid for has to do something.
 */
export function missedDayPenalty(
  economy: EconomyState,
  mode: IntensityMode,
  weekKey: string,
): PenaltyResult {
  if (economy.streakShields > 0) {
    return {
      economy: { ...economy, streakShields: economy.streakShields - 1 },
      xpLost: 0,
      goldLost: 0,
      rankDrop: false,
      absorbed: true,
    };
  }
  const rules = MODE_RULES[mode];
  const cutFraction = rules.missedDayBankCut;
  const targetXp = Math.floor(economy.bankedXp * cutFraction);
  const targetGold = Math.floor(economy.bankedGold * cutFraction);
  return applyPenalty(economy, {
    xp: targetXp,
    gold: targetGold,
    rankStep: rules.rankCanDrop,
    weekKey,
    weeklyCutCap: rules.weeklyCutCap,
  });
}

/**
 * plan.md 8 — the stake of a quest as the mode sees it.
 *
 * Standard notes a dodge and takes half of what was written down. Hard calls
 * it out and takes the whole thing. No Mercy takes the whole thing too, and
 * raises it with every dodge, because the quest comes back at a higher price.
 *
 * The screen shows this number before the choice is made and the engine
 * charges this number when the quest is dodged or expires, so the two can
 * never disagree about what was at stake.
 */
export function questStakesFor(
  stakes: { xp: number; gold: number; keys: number; rankStep?: boolean },
  mode: IntensityMode,
  declines = 0,
): { xp: number; gold: number; keys: number; rankStep?: boolean } {
  const rules = MODE_RULES[mode];
  const raised = rules.raisesStakes ? raisedQuestStakes(stakes, declines, mode) : stakes;
  const share = rules.raisesStakes ? 1 : 0.5;
  return {
    ...raised,
    xp: Math.round(raised.xp * share),
    gold: Math.round(raised.gold * share),
    keys: raised.keys,
  };
}

/**
 * Quest-level stakes applied when a quest is declined or expires.
 *
 * `declines` is how many times the quest was already put down. The modes
 * that raise their stakes raise them by that count, so a quest that comes
 * back is not the same bet as the first time.
 */
export function questStakesPenalty(
  economy: EconomyState,
  stakes: { xp: number; gold: number; keys: number; rankStep?: boolean },
  mode: IntensityMode,
  weekKey: string,
  declines = 0,
): PenaltyResult {
  const rules = MODE_RULES[mode];
  const scaled = questStakesFor(stakes, mode, declines);
  const result = applyPenalty(economy, {
    xp: scaled.xp,
    gold: scaled.gold,
    rankStep: rules.rankCanDrop && stakes.rankStep === true,
    weekKey,
    weeklyCutCap: QUEST_STAKE_WEEKLY_CAP,
  });
  const keys = Math.min(economy.keys, scaled.keys);
  return {
    ...result,
    economy: { ...result.economy, keys: economy.keys - keys },
  };
}

/**
 * plan.md 7.2 — the consequence of a collapsed dungeon.
 *
 * A dungeon that was not cleared in time either reopens smaller or costs the
 * user a rank step, depending on the mode. The reopen is the planner's job:
 * the digest says the dungeon collapsed and the next plan is written from
 * that. The rank slip is code, because the mode owns it.
 */
export function collapsedDungeonPenalty(
  economy: EconomyState,
  mode: IntensityMode,
  weekKey: string,
): PenaltyResult {
  const rules = MODE_RULES[mode];
  if (!rules.rankCanDrop) {
    return { economy, xpLost: 0, goldLost: 0, rankDrop: false, absorbed: false };
  }
  return applyPenalty(economy, {
    xp: 0,
    gold: 0,
    rankStep: true,
    weekKey,
    weeklyCutCap: QUEST_STAKE_WEEKLY_CAP,
  });
}

/**
 * plan.md 8 — the stakes rise with every dodge.
 *
 * The quest that comes back is not the same bet as the first time: the
 * System raises the stake each time the user puts it down. The ceiling is
 * the mode's own stake ceiling, so the rise never breaks the plan's caps.
 */
export function raisedQuestStakes(
  stakes: { xp: number; gold: number; keys: number; rankStep?: boolean },
  declines: number,
  mode: IntensityMode,
): { xp: number; gold: number; keys: number; rankStep?: boolean } {
  if (declines <= 0) return stakes;
  const factor = 1 + DODGE_STAKE_STEP * declines;
  const ceiling = STAKE_CEILINGS[mode];
  return {
    ...stakes,
    xp: Math.min(ceiling.xp, Math.round(stakes.xp * factor)),
    gold: Math.min(ceiling.gold, Math.round(stakes.gold * factor)),
    keys: Math.min(ceiling.keys, stakes.keys),
  };
}

/* ------------------------------------------------------------------ *
 * Streak (plan.md 5.5 — showing up beats missing)
 * ------------------------------------------------------------------ */

/** A day closed with zero quests done still counts as showing up. */
export function closeDayStreak(economy: EconomyState): EconomyState {
  return { ...economy, streak: economy.streak + 1 };
}

/** Only days that were never opened and closed count as missed. */
export function missDayStreak(economy: EconomyState): EconomyState {
  return { ...economy, streak: 0 };
}
