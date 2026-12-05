import { describe, expect, it } from 'vitest';

import {
  applyPenalty,
  applyQuestReward,
  bankedXpFor,
  closeDayStreak,
  createEconomy,
  levelForXp,
  levelProgress,
  missedDayPenalty,
  mulberry32,
  questStakesPenalty,
  rankForLevel,
  rollTier,
  xpAtLevel,
} from '../src/engine/economy';
import {
  LEVEL_COST_CAP_LEVEL,
  LEVEL_CURVE_TOTALS,
  MAX_LEVEL_COST,
  xpForLevel,
} from '../src/engine/budgets';
import { purchase } from '../src/engine/market';

describe('level and rank', () => {
  it('starts at level one, rank E', () => {
    expect(levelForXp(0)).toBe(1);
    expect(rankForLevel(1)).toBe('E');
  });

  it('levels up as xp accumulates', () => {
    expect(levelForXp(120)).toBe(2);
    expect(levelForXp(120 + 162)).toBe(3);
  });

  it('keeps counting levels long past the old hundred-level cap', () => {
    // The curve used to be a table of a hundred entries. Past it the level
    // froze at 101 and the progress line read "900 of 120 xp".
    const xp = xpAtLevel(150);
    expect(levelForXp(xp)).toBe(150);
    expect(levelForXp(xp + 1)).toBe(150);
    expect(levelForXp(xpAtLevel(150) + xpForLevel(150))).toBe(151);
  });

  it('keeps the level floor rising with the level', () => {
    // The floor is what a penalty may not cut through. A floor that stops
    // rising lets a penalty take the XP the level was earned with.
    expect(xpAtLevel(120)).toBeGreaterThan(xpAtLevel(101));
    expect(xpAtLevel(101)).toBeGreaterThan(xpAtLevel(100));
  });

  it('reports progress that fits inside the level', () => {
    for (const level of [1, 2, 31, 32, 60, 150]) {
      const base = xpAtLevel(level);
      const progress = levelProgress(base + 1);
      expect(progress.level).toBe(level);
      expect(progress.into).toBe(1);
      expect(progress.into).toBeLessThan(progress.needed);
      expect(progress.needed).toBe(xpForLevel(level));
    }
  });

  it('caps the cost of a level so the totals stay exact', () => {
    expect(xpForLevel(LEVEL_COST_CAP_LEVEL)).toBe(MAX_LEVEL_COST);
    expect(xpForLevel(LEVEL_COST_CAP_LEVEL + 50)).toBe(MAX_LEVEL_COST);
    expect(LEVEL_CURVE_TOTALS[0]).toBe(0);
    expect(LEVEL_CURVE_TOTALS[1]).toBe(xpForLevel(1));
  });

  it('round-trips the level of a level of xp', () => {
    for (const level of [1, 5, 20, LEVEL_COST_CAP_LEVEL, LEVEL_COST_CAP_LEVEL + 3, 200]) {
      expect(levelForXp(xpAtLevel(level))).toBe(level);
    }
  });

  it('raises the rank with the level', () => {
    expect(rankForLevel(4)).toBe('D');
    expect(rankForLevel(8)).toBe('C');
    expect(rankForLevel(22)).toBe('A');
  });

  it('never lets a penalty cut below the level floor', () => {
    const economy = { ...createEconomy(), xp: 500, level: 2, rank: 'E' as const };
    const floor = bankedXpFor(economy.xp);
    expect(floor).toBeGreaterThan(0);
    const result = applyPenalty(economy, { xp: 100000, gold: 0, weekKey: '2026-W01', weeklyCutCap: 1 });
    expect(result.economy.xp).toBeGreaterThanOrEqual(120);
  });

  it('keeps a dropped rank dropped until the user levels up', () => {
    // plan.md 8 — in No Mercy a missed day can drop a rank step. A
    // consequence that the next quest undoes is not a consequence, so the
    // rank is earned by levelling up and is given back by levelling up.
    const xp = 3000;
    const economy = {
      ...createEconomy(),
      xp,
      level: levelForXp(xp),
      rank: 'C' as const,
      bankedXp: xp,
    };
    const dropped = applyPenalty(economy, {
      xp: 0,
      gold: 0,
      rankStep: true,
      weekKey: '2026-W01',
      weeklyCutCap: 0.25,
    });
    expect(dropped.economy.rank).toBe('D');
    expect(dropped.rankDrop).toBe(true);

    // The next quest does not give the rank back.
    const afterQuest = applyQuestReward(dropped.economy, { xp: 10, gold: 1, keys: 0 });
    expect(afterQuest.economy.rank).toBe('D');
    expect(afterQuest.ranksGained).toEqual([]);

    // Levelling up does.
    const levelled = applyQuestReward(dropped.economy, { xp: 100000, gold: 1, keys: 0 });
    expect(levelled.economy.level).toBeGreaterThan(dropped.economy.level);
    expect(levelled.economy.rank).toBe(rankForLevel(levelled.economy.level));
  });

  it('drops the rank again for every missed day', () => {
    // The mode says a missed day can drop one rank step. Two missed days
    // are two steps: the second one must not give the first one back.
    const xp = 3000;
    const economy = {
      ...createEconomy(),
      xp,
      level: levelForXp(xp),
      rank: 'C' as const,
      bankedXp: xp,
    };
    const first = applyPenalty(economy, {
      xp: 0,
      gold: 0,
      rankStep: true,
      weekKey: '2026-W01',
      weeklyCutCap: 0.25,
    });
    expect(first.economy.rank).toBe('D');

    const second = applyPenalty(first.economy, {
      xp: 0,
      gold: 0,
      rankStep: true,
      weekKey: '2026-W01',
      weeklyCutCap: 0.25,
    });
    expect(second.economy.rank).toBe('E');
    expect(second.rankDrop).toBe(true);
  });

  it('never drops the rank below the lowest one', () => {
    const economy = { ...createEconomy(), xp: 0, level: 1, rank: 'E' as const };
    const result = applyPenalty(economy, {
      xp: 0,
      gold: 0,
      rankStep: true,
      weekKey: '2026-W01',
      weeklyCutCap: 0.25,
    });
    expect(result.economy.rank).toBe('E');
    expect(result.rankDrop).toBe(false);
  });
});

describe('rolls', () => {
  it('always returns a tier', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 100; i += 1) {
      expect(['normal', 'bonus', 'critical']).toContain(rollTier(rng));
    }
  });

  it('never rolls critical more often than the odds allow', () => {
    const rng = mulberry32(42);
    let critical = 0;
    for (let i = 0; i < 1000; i += 1) {
      if (rollTier(rng) === 'critical') critical += 1;
    }
    expect(critical).toBeLessThan(150);
  });
});

describe('rewards', () => {
  it('pays the base reward on a normal roll', () => {
    const economy = createEconomy();
    const result = applyQuestReward(economy, { xp: 40, gold: 20, keys: 1 }, 'normal');
    expect(result.xpGained).toBe(40);
    expect(result.goldGained).toBe(20);
    expect(result.keysGained).toBe(1);
  });

  it('pays more on a critical roll', () => {
    const economy = createEconomy();
    const result = applyQuestReward(economy, { xp: 40, gold: 20, keys: 1 }, 'critical');
    expect(result.xpGained).toBe(90);
    expect(result.goldGained).toBe(45);
  });

  it('raises the level when enough xp is earned', () => {
    const economy = createEconomy();
    const result = applyQuestReward(economy, { xp: 500, gold: 0, keys: 0 }, 'normal');
    expect(result.economy.level).toBeGreaterThan(1);
  });
});

describe('penalties', () => {
  it('does not cut banked totals in standard mode', () => {
    const economy = { ...createEconomy(), xp: 1000, gold: 500, bankedXp: 880, bankedGold: 500 };
    const result = missedDayPenalty(economy, 'standard', '2026-W01');
    expect(result.xpLost).toBe(0);
    expect(result.goldLost).toBe(0);
  });

  it('cuts roughly ten percent in hard mode', () => {
    const economy = { ...createEconomy(), xp: 1000, gold: 500, bankedXp: 880, bankedGold: 500 };
    const result = missedDayPenalty(economy, 'hard', '2026-W01');
    expect(result.xpLost).toBeGreaterThan(0);
    expect(result.xpLost).toBeLessThanOrEqual(Math.floor(880 * 0.25));
  });

  it('cuts roughly twenty percent in no mercy mode', () => {
    const economy = { ...createEconomy(), xp: 1000, gold: 500, bankedXp: 880, bankedGold: 500 };
    const result = missedDayPenalty(economy, 'no-mercy', '2026-W01');
    expect(result.xpLost).toBeGreaterThan(0);
    expect(result.xpLost).toBeLessThanOrEqual(Math.floor(880 * 0.4));
  });

  it('honours the weekly cap', () => {
    const economy = { ...createEconomy(), xp: 1000, gold: 500, bankedXp: 880, bankedGold: 500 };
    const first = missedDayPenalty(economy, 'no-mercy', '2026-W01');
    const second = missedDayPenalty(first.economy, 'no-mercy', '2026-W01');
    const total = first.xpLost + second.xpLost;
    expect(total).toBeLessThanOrEqual(Math.floor(880 * 0.4));
  });

  it('absorbs the loss with a streak shield', () => {
    const economy = { ...createEconomy(), xp: 1000, gold: 500, bankedXp: 880, bankedGold: 500, streakShields: 1 };
    const result = missedDayPenalty(economy, 'hard', '2026-W01');
    expect(result.absorbed).toBe(true);
    expect(result.xpLost).toBe(0);
    expect(result.economy.streakShields).toBe(0);
  });

  it('raises stakes in hard mode', () => {
    const economy = { ...createEconomy(), xp: 1000, gold: 500, bankedXp: 880, bankedGold: 500 };
    const stakes = { xp: 100, gold: 50, keys: 0 };
    const standard = questStakesPenalty(economy, stakes, 'standard', '2026-W01');
    const hard = questStakesPenalty(economy, stakes, 'hard', '2026-W01');
    expect(hard.xpLost).toBeGreaterThan(standard.xpLost);
    expect(hard.goldLost).toBeGreaterThan(standard.goldLost);
  });

  it('starts the week with a clean sheet', () => {
    // Last week's losses do not follow the user into the new week.
    const economy = { ...createEconomy(), xp: 1000, gold: 500, bankedXp: 880, bankedGold: 500 };
    const first = missedDayPenalty(economy, 'no-mercy', '2026-W01');
    expect(first.economy.weekXpLost).toBeGreaterThan(0);
    expect(first.economy.weekKey).toBe('2026-W01');

    const second = missedDayPenalty(first.economy, 'no-mercy', '2026-W02');
    expect(second.economy.weekXpLost).toBe(second.xpLost);
    expect(second.economy.weekGoldLost).toBe(second.goldLost);
    // The new week's room is the whole cap again.
    expect(second.xpLost).toBeLessThanOrEqual(Math.floor(880 * 0.4));
  });

  it('never lets a penalty take the gold below zero', () => {
    // The banked gold is higher than the gold in hand — the coin was spent
    // in the market. The loss takes what is there and stops.
    const economy = { ...createEconomy(), xp: 1000, gold: 100, bankedXp: 880, bankedGold: 1000 };
    const result = missedDayPenalty(economy, 'no-mercy', '2026-W01');
    expect(result.economy.gold).toBeGreaterThanOrEqual(0);
    expect(result.goldLost).toBeLessThanOrEqual(100);
  });

  it('keeps the week where it is when a loss is priced late', () => {
    // A missed day from last week, priced when the app opens today. The
    // week the user is in does not move back, and the room it has left is
    // not opened by the late loss.
    const economy = {
      ...createEconomy(),
      xp: 1000,
      gold: 500,
      bankedXp: 880,
      bankedGold: 500,
      weekKey: '2026-W02',
      weekXpLost: 200,
    };
    const result = missedDayPenalty(economy, 'hard', '2026-W01');
    expect(result.economy.weekKey).toBe('2026-W02');
    expect(result.economy.weekXpLost).toBeGreaterThan(200);
    expect(result.economy.weekXpLost).toBe(200 + result.xpLost);
  });
});

describe('the market', () => {
  it('takes the banked gold with the gold', () => {
    const economy = { ...createEconomy(), gold: 500, bankedGold: 500 };
    const result = purchase(economy, {
      id: 'm1',
      name: 'A quiet evening',
      description: 'Nothing happens, on purpose.',
      type: 'streak-shield',
      currency: 'gold',
      price: 200,
    });
    expect(result.ok).toBe(true);
    expect(result.economy.gold).toBe(300);
    // A coin spent in the market is not there to be cut by a missed day.
    expect(result.economy.bankedGold).toBe(300);
  });

  it('refuses a purchase the user cannot afford', () => {
    const economy = { ...createEconomy(), gold: 100, bankedGold: 100 };
    const result = purchase(economy, {
      id: 'm1',
      name: 'A quiet evening',
      description: 'Nothing happens, on purpose.',
      type: 'streak-shield',
      currency: 'gold',
      price: 200,
    });
    expect(result.ok).toBe(false);
    expect(result.economy.gold).toBe(100);
  });
});

describe('streak', () => {
  it('survives a day closed with nothing done', () => {
    const economy = createEconomy();
    expect(closeDayStreak(economy).streak).toBe(1);
  });
});
