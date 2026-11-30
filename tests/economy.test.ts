import { describe, expect, it } from 'vitest';

import {
  applyPenalty,
  applyQuestReward,
  bankedXpFor,
  closeDayStreak,
  createEconomy,
  levelForXp,
  missedDayPenalty,
  mulberry32,
  questStakesPenalty,
  rankForLevel,
  rollTier,
} from '../src/engine/economy';

describe('level and rank', () => {
  it('starts at level one, rank E', () => {
    expect(levelForXp(0)).toBe(1);
    expect(rankForLevel(1)).toBe('E');
  });

  it('levels up as xp accumulates', () => {
    expect(levelForXp(120)).toBe(2);
    expect(levelForXp(120 + 162)).toBe(3);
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
});

describe('streak', () => {
  it('survives a day closed with nothing done', () => {
    const economy = createEconomy();
    expect(closeDayStreak(economy).streak).toBe(1);
  });
});
