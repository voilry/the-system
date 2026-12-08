/**
 * THE SYSTEM — the numbers.
 *
 * Source of truth: docs/design.md 15.3 (the target as the hero numeral),
 * 15.5 (the tally and the rewards), 15.6 (the cost of missed days),
 * 15.8 (the pity counter and the odds), 15.9 (the Codex), 16.4 (numbers over
 * adjectives) and 16.9 (currency and units in glyphs and lowercase).
 *
 * Every number the user reads is held by the world. The screens read it and
 * write it with a noun that agrees with it. This file holds the rules that
 * make that true: what a quest paid, what the unit of a target says, what
 * the streak line says and what the memory writes down.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { targetUnit } from '../src/engine/copy';
import { amountLine, unitWord } from '../src/domain/currency';
import { spaceView, lastOpenDate } from '../src/domain/selectors';
import { journalPlan } from '../src/memory/journal';
import { createMemoryFiles } from '../src/memory/files';
import type { QuestRuntime } from '../src/engine/types';
import { activatePlan, createWorld, dayRewards, questPayout } from '../src/engine/world';
import { looseQuest, quest, validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 9, 0).getTime();

function runtime(overrides: Partial<QuestRuntime> = {}): QuestRuntime {
  return {
    questId: 'q1',
    state: 'completed',
    pausedMinutes: 0,
    ...overrides,
  };
}

describe('what a quest paid', () => {
  it('is the number the purse kept', () => {
    // The record is the truth: the roll and a bought boost are already in
    // it. The screen shows the record and never the written reward.
    const paid = { xp: 90, gold: 30, keys: 1 };
    expect(questPayout(quest(), runtime({ paid }))).toEqual(paid);
  });

  it('is half of the reward when the quest was half done', () => {
    expect(questPayout(quest(), runtime({ state: 'partial' }))).toEqual({
      xp: 20,
      gold: 10,
      keys: 1,
    });
  });

  it('is a quarter of the reward for the two-minute version', () => {
    // The two-minute version was worth a quarter of the quest it stood in
    // for, so the reconstruction starts from what that run was worth.
    expect(questPayout(quest(), runtime({ usedTwoMinute: true }))).toEqual({
      xp: 10,
      gold: 5,
      keys: 1,
    });
  });

  it('is the reward times the roll that landed', () => {
    expect(questPayout(quest(), runtime({ roll: 'critical' }))).toEqual({
      xp: 90,
      gold: 45,
      keys: 1,
    });
    expect(questPayout(quest(), runtime({ roll: 'bonus' }))).toEqual({
      xp: 60,
      gold: 30,
      keys: 1,
    });
  });

  it('is the same number the day tally counts', () => {
    // The ceremony and the digest read the same purse. One function holds
    // the number, so the two screens cannot print two of them.
    const plan = validPlan();
    const state = activatePlan(createWorld(NOW), plan, NOW);
    const runtimes: Record<string, QuestRuntime> = {
      ...state.questRuntimes,
      f1: { ...state.questRuntimes.f1!, state: 'completed', roll: 'bonus' },
      f2: { ...state.questRuntimes.f2!, state: 'partial' },
    };
    const quests = [...plan.dungeons.flatMap((dungeon) => dungeon.floors)];
    const expected = quests.reduce(
      (sum, one) => {
        const paid = questPayout(one, runtimes[one.id] as QuestRuntime);
        return { xp: sum.xp + paid.xp, gold: sum.gold + paid.gold, keys: sum.keys + paid.keys };
      },
      { xp: 0, gold: 0, keys: 0 },
    );
    expect(dayRewards(quests, runtimes)).toEqual(expected);
  });

  it('counts nothing for a quest that was never run', () => {
    const quests = [quest()];
    expect(dayRewards(quests, {})).toEqual({ xp: 0, gold: 0, keys: 0 });
  });
});

describe('the unit of a target', () => {
  it('agrees with the number', () => {
    // design.md 15.3 — the target is the hero numeral: "20 squats" with 20
    // in display-xl. One squat is "1 squat".
    expect(targetUnit(1, 'squats')).toBe('squat');
    expect(targetUnit(20, 'squats')).toBe('squats');
    expect(targetUnit(1, 'squat')).toBe('squat');
    expect(targetUnit(20, 'squat')).toBe('squats');
  });

  it('leaves a unit the app does not know alone', () => {
    // A wrong guess about a word is worse than a word the user has read
    // before.
    expect(targetUnit(1, 'sips of coffee')).toBe('sips of coffee');
    expect(targetUnit(20, 'sips of coffee')).toBe('sips of coffee');
    expect(targetUnit(3, 'km')).toBe('km');
    expect(targetUnit(1, 'kg')).toBe('kg');
  });

  it('keeps a unit that is not a word as it was written', () => {
    expect(targetUnit(5, '%')).toBe('%');
    expect(targetUnit(5, '')).toBe('');
  });
});

describe('the streak the Space says', () => {
  it('counts the days in a row', () => {
    // The Space's own long-press says "3 days in a row". The quiet extra
    // under the line said "3 in a row", so the app had two names for one
    // fact.
    const state = activatePlan(createWorld(NOW), validPlan(), NOW);
    const withStreak = { ...state, economy: { ...state.economy, streak: 3 } };
    expect(spaceView(withStreak, NOW).caption).toBe('3 days in a row');
  });

  it('says nothing when there is no streak', () => {
    const state = activatePlan(createWorld(NOW), validPlan(), NOW);
    expect(spaceView(state, NOW).caption).toBeUndefined();
  });
});

describe('the currency the app writes', () => {
  it('agrees with its number', () => {
    expect(unitWord(1, 'key')).toBe('key');
    expect(unitWord(2, 'key')).toBe('keys');
    expect(amountLine(1, 'key')).toBe('1 key');
    expect(amountLine(40, 'gold')).toBe('40 gold');
  });
});

describe('the handoff the planner reads', () => {
  it('counts the quests with a noun that agrees', () => {
    // The line used to write its own plural: "planned 1 quests". The scan
    // could not see it, because the number came after the noun.
    const files = createMemoryFiles(NOW);
    const plan = validPlan({
      dungeons: [],
      quests: [looseQuest({ id: 'q9' })],
    });
    const written = journalPlan(files, plan);
    const notes = written.find((file) => file.path === 'scratch/notes-to-self.md');
    expect(notes?.body).toContain('planned 1 quest');
    expect(notes?.body).not.toContain('planned 1 quests');
  });
});

describe('the day the Return screen offers to close', () => {
  it('is the day that is open, and there may be none', () => {
    // A user who closed their last day and was then away comes back to a
    // screen with nothing to close. The screen must not offer a ceremony
    // for a day that was never opened.
    const closed = {
      ...createWorld(NOW),
      days: {
        '2025-12-31': { date: '2025-12-31', state: 'closed' as const, openedAt: NOW - 100, closedAt: NOW - 50 },
      },
    };
    expect(lastOpenDate(closed)).toBeUndefined();

    const open = activatePlan(createWorld(NOW), validPlan({ date: '2026-01-01' }), NOW);
    expect(lastOpenDate(open)).toBe('2026-01-01');
  });
});

/* ------------------------------------------------------------------ *
 * The screens, read on every run.
 * ------------------------------------------------------------------ */

function source(file: string): string {
  return readFileSync(join(__dirname, '..', file), 'utf8');
}

describe("the screens that write the numbers", () => {
  it('names the collection the Vault counts', () => {
    // The Vault row used to say "3 collected": a bare number with no noun,
    // and it read like a set tally, which design.md 15.9 forbids.
    const vault = source('app/vault.tsx');
    expect(vault).toContain("countNoun(state.codex.length, 'relic')");
    expect(vault).not.toMatch(/\$\{\s*state\.codex\.length\s*\}/);
  });

  it('writes the key numeral with a noun that agrees', () => {
    // The ceremony used to say "1 keys".
    const ceremony = source('app/complete-day.tsx');
    expect(ceremony).toContain("unitWord(keysCount, 'key')");
    expect(ceremony).not.toContain('unit="keys"');
  });

  it('reads the payout from the engine', () => {
    // The quest window used to keep its own copy of the half payment, and
    // the copy ignored the roll.
    const quest = source('app/quest.tsx');
    expect(quest).toContain('questPayout(quest, runtime)');
    expect(quest).not.toMatch(/Math\.round\(written\./);
  });

  it('shows a cost only when there is one', () => {
    // The Return screen used to show "0 xp lost" when a shield held the
    // loss.
    const back = source('app/return.tsx');
    expect(back).toContain('cost.xp > 0');
    expect(back).toContain('cost.gold > 0');
  });

  it('gives the market price its unit back', () => {
    // The price in the buy sheet was a figure and a glyph, and the glyph
    // says nothing to a screen reader.
    const market = source('app/market.tsx');
    expect(market).toContain('amountLine(buying.price, currencyWord(buying.currency))');
  });

  it('puts the unit of a target back into its number', () => {
    const today = source('app/today.tsx');
    const quest = source('app/quest.tsx');
    expect(today).toContain('targetUnit(target.value, target.unit)');
    expect(quest).toContain('targetUnit(target.value, target.unit)');
  });

  it('gives a number and its unit one voice', () => {
    // design.md 17 — a screen reader reads the number and its unit apart
    // unless they are one element. The glyph carries the unit for the eye
    // and carries nothing for the ear.
    const surfaces = source('src/components/Surfaces.tsx');
    expect(surfaces).toContain('accessibilityLabel={unit ? `${value} ${unit}` : undefined}');
  });

  it('offers to close only a day that is open', () => {
    // The Return screen used to decide from the missed days, and offered a
    // ceremony for a day that was never opened.
    const back = source('app/return.tsx');
    expect(back).toContain('const canClose = closingDate !== undefined;');
    expect(back).toContain("label={canClose ? 'Close' : 'Next day'}");
    expect(back).not.toContain("'One day closes.'");
  });
});
