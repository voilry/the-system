/**
 * THE SYSTEM — the world's rules about itself.
 *
 * Source of truth: docs/plan.md 5 (the day loop), 7 (the game layer), 8
 * (the modes and the economy), 14 (the states code owns).
 *
 * The engine is pure, so a world can be asked whether it is still a world.
 * These tests hold two things: that a sound world is reported sound, and
 * that a broken world is reported broken — with the rule that was broken.
 *
 * The second half is the important half. A check that never fails is not a
 * check, so every rule is broken on purpose and the rule that catches it
 * is named.
 */

import { describe, expect, it } from 'vitest';

import { DAY_BUDGET_LIMITS } from '../src/engine/budgets';
import {
  isClock,
  isDateKey,
  isWorldConsistent,
  repairWorld,
  worldViolations,
} from '../src/engine/invariants';
import { activatePlan, closeDay, createWorld, type WorldState } from '../src/engine/world';
import { richPlan, validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();

function live(): WorldState {
  return activatePlan(createWorld(NOW), richPlan(), NOW);
}

/** The rules a broken world breaks. */
function rules(state: WorldState): string[] {
  return worldViolations(state).map((violation) => violation.rule);
}

describe('the dates and the clocks', () => {
  it('knows a date key', () => {
    expect(isDateKey('2026-01-01')).toBe(true);
    expect(isDateKey('2026-1-1')).toBe(false);
    expect(isDateKey('2026-02-30')).toBe(false);
    expect(isDateKey('2026-13-01')).toBe(false);
    expect(isDateKey(20260101)).toBe(false);
    expect(isDateKey(undefined)).toBe(false);
  });

  it('knows a clock time', () => {
    expect(isClock('08:30')).toBe(true);
    expect(isClock('24:00')).toBe(false);
    expect(isClock('8:30')).toBe(false);
    expect(isClock('08:60')).toBe(false);
  });
});

describe('a world that is sound', () => {
  it('says so', () => {
    expect(worldViolations(createWorld(NOW))).toEqual([]);
    expect(isWorldConsistent(createWorld(NOW))).toBe(true);
  });

  it('says so after the day goes live', () => {
    expect(worldViolations(live())).toEqual([]);
  });

  it('says so after the day is closed', () => {
    const state = closeDay(live(), '2026-01-01', undefined, NOW + 8 * 3_600_000).state;
    expect(worldViolations(state)).toEqual([]);
  });
});

describe('the rules', () => {
  it('catches a purse that went negative', () => {
    const state = live();
    state.economy.gold = -5;
    expect(rules(state)).toContain('purse');
  });

  it('catches a level that does not match the xp', () => {
    const state = live();
    state.economy.xp = 500;
    expect(rules(state)).toContain('purse');
  });

  it('catches a rank above what the level earns', () => {
    const state = live();
    state.economy.rank = 'S';
    expect(rules(state)).toContain('purse');
  });

  it('catches a day that is not keyed by a date', () => {
    const state = live();
    (state.days as Record<string, unknown>)['not-a-date'] = state.days['2026-01-01'];
    expect(rules(state)).toContain('day');
  });

  it('catches a closed day with no closing time', () => {
    const state = live();
    state.days['2026-01-01'] = { ...state.days['2026-01-01']!, state: 'closed' };
    expect(rules(state)).toContain('day');
  });

  it('catches two days open at once', () => {
    const state = live();
    state.days['2026-01-02'] = { date: '2026-01-02', state: 'active', openedAt: NOW };
    expect(rules(state)).toContain('day');
  });

  it('catches a quest record that is keyed wrongly', () => {
    const state = live();
    state.questRuntimes['wrong'] = { ...state.questRuntimes['f1']!, questId: 'f1' };
    expect(rules(state)).toContain('quest');
  });

  it('catches a quest of a closed day that is still running', () => {
    const state = closeDay(live(), '2026-01-01', undefined, NOW + 3_600_000).state;
    state.questRuntimes['f1'] = { ...state.questRuntimes['f1']!, state: 'in-progress' };
    expect(rules(state)).toContain('quest');
  });

  it('catches a dungeon in an unknown state', () => {
    const state = live();
    (state.dungeonRuntimes['d1'] as { state: string }).state = 'elsewhere';
    expect(rules(state)).toContain('dungeon');
  });

  it('catches a plan whose date is not its key', () => {
    const state = live();
    state.plans['2026-01-01'] = { ...state.plans['2026-01-01']!, date: '2026-01-09' };
    expect(rules(state)).toContain('plan');
  });

  it('catches a live day that points at nothing', () => {
    const state = live();
    state.activePlanDate = '2026-01-05';
    expect(rules(state)).toContain('plan');
  });

  it('catches two interrupts with one id', () => {
    const state = live();
    state.interrupts = [...state.interrupts, { ...state.interrupts[0]! }];
    expect(rules(state)).toContain('interrupt');
  });

  it('catches a card that is queued twice', () => {
    const state = live();
    state.questionQueue = [...state.questionQueue, state.questionQueue[0]!];
    expect(rules(state)).toContain('question');
  });

  it('catches a card that was answered and skipped', () => {
    const state = live();
    state.questionAnswers = [{ cardId: 'c-focus', answer: 'morning', at: NOW }];
    state.questionSkips = ['c-focus'];
    expect(rules(state)).toContain('question');
  });

  it('catches a day that spent more than its budget', () => {
    const state = live();
    state.budget = {
      date: '2026-01-01',
      used: { ...state.budget!.used, interrupts: DAY_BUDGET_LIMITS.interrupts + 1 },
    };
    expect(rules(state)).toContain('budget');
  });

  it('catches two entries with one id', () => {
    const state = live();
    state.codex = [
      { id: 'x', setId: 's', name: 'A', description: '', rarity: 'common', glyph: 'seal' },
      { id: 'x', setId: 's', name: 'A', description: '', rarity: 'common', glyph: 'seal' },
    ];
    expect(rules(state)).toContain('codex');
  });

  it('catches two digests for one day', () => {
    const state = live();
    const digest = {
      date: '2026-01-01',
      dayType: 'normal',
      focus: 'A day',
      focusNeed: 'physiological',
      daysMissed: 0,
      label: 'a day',
      quests: [],
      dungeons: [],
      rewards: { xp: 0, gold: 0, keys: 0 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
      predictions: { dayCompletion: 0.5 },
      actuals: { dayCompletion: 0.5 },
      needs: [],
    };
    state.history = [digest, digest] as unknown as WorldState['history'];
    expect(rules(state)).toContain('history');
  });

  it('catches a user in a mode that does not exist', () => {
    const state = live();
    (state.profile as { mode: string }).mode = 'merciless';
    expect(rules(state)).toContain('profile');
  });

  it('catches a morning that is not a time', () => {
    const state = live();
    (state.settings as { wakeTime: string }).wakeTime = 'eight';
    expect(rules(state)).toContain('settings');
  });

  it('catches an override that is not one of the four', () => {
    const state = live();
    (state.settings as { override: string }).override = 'bored';
    expect(rules(state)).toContain('override');
  });

  it('catches a boost that is not a boost', () => {
    const state = live();
    state.boost = { multiplier: 4, until: NOW + 1000 };
    expect(rules(state)).toContain('boost');
  });
});

describe('the repair', () => {
  it('puts a negative purse back to zero', () => {
    const state = live();
    state.economy.gold = -40;
    state.economy.xp = -10;
    const repaired = repairWorld(state, NOW);
    expect(repaired.economy.gold).toBe(0);
    expect(repaired.economy.xp).toBe(0);
    expect(repaired.economy.level).toBe(1);
    expect(worldViolations(repaired)).toEqual([]);
  });

  it('recomputes what the xp pool says', () => {
    const state = live();
    state.economy.xp = 1200;
    state.economy.level = 99;
    state.economy.bankedXp = 0;
    const repaired = repairWorld(state, NOW);
    expect(repaired.economy.level).toBeGreaterThan(1);
    expect(repaired.economy.bankedXp).toBeGreaterThan(0);
    expect(worldViolations(repaired)).toEqual([]);
  });

  it('takes a duplicated card out of the queue', () => {
    const state = live();
    state.questionQueue = [...state.questionQueue, state.questionQueue[0]!];
    const repaired = repairWorld(state, NOW);
    expect(repaired.questionQueue).toHaveLength(new Set(repaired.questionQueue).size);
    expect(worldViolations(repaired)).toEqual([]);
  });

  it('takes a skipped card out of the queue', () => {
    const state = live();
    state.questionSkips = ['c-focus'];
    const repaired = repairWorld(state, NOW);
    expect(repaired.questionQueue).not.toContain('c-focus');
    expect(worldViolations(repaired)).toEqual([]);
  });

  it('re-keys a record that was keyed wrongly', () => {
    const state = live();
    state.questRuntimes['wrong'] = { questId: 'f1', state: 'offered', pausedMinutes: 0 };
    const repaired = repairWorld(state, NOW);
    expect(repaired.questRuntimes['wrong']).toBeUndefined();
    expect(repaired.questRuntimes['f1']).toBeDefined();
  });

  it('keeps the user work', () => {
    const state = live();
    state.economy.gold = 500;
    state.economy.xp = 300;
    state.plans['2026-01-02'] = validPlan({ id: 'tomorrow', date: '2026-01-02' });
    const repaired = repairWorld(state, NOW);
    expect(repaired.economy.gold).toBe(500);
    expect(repaired.economy.xp).toBe(300);
    expect(repaired.plans['2026-01-02']).toBeDefined();
    expect(repaired.days['2026-01-01']).toBeDefined();
  });

  it('clamps the ledger to the limits of the day', () => {
    const state = live();
    state.budget = {
      date: '2026-01-01',
      used: { nudges: 99, interrupts: 99, questions: 99, midDayWakes: 99 },
    };
    const repaired = repairWorld(state, NOW);
    expect(repaired.budget?.used.nudges).toBe(DAY_BUDGET_LIMITS.nudges);
    expect(repaired.budget?.used.questions).toBe(DAY_BUDGET_LIMITS.questions);
  });

  it('trims the records to their limits', () => {
    const state = live();
    state.signals = Array.from({ length: 500 }, (_, index) => ({
      id: `s${index}`,
      type: 'app_opened' as const,
      at: NOW,
      reason: 'a reason',
    }));
    const repaired = repairWorld(state, NOW);
    expect(repaired.signals.length).toBeLessThanOrEqual(400);
  });

  it('leaves a sound world alone', () => {
    const state = live();
    const repaired = repairWorld(state, NOW);
    expect(worldViolations(repaired)).toEqual([]);
    expect(repaired.questRuntimes).toEqual(state.questRuntimes);
    expect(repaired.questionQueue).toEqual(state.questionQueue);
  });
});
