import { describe, expect, it } from 'vitest';

import { buildStarterPlan } from '../src/engine/starterPlan';
import type { Rank } from '../src/engine/types';
import { scaleDownPlan, validatePlan } from '../src/engine/validator';
import { validPlan } from './fixtures';

describe('starter plans', () => {
  it('passes the validator in every mode', () => {
    for (const mode of ['standard', 'hard', 'no-mercy'] as const) {
      const plan = buildStarterPlan({
        date: '2026-01-01',
        goals: ['run further', 'study more'],
        persona: 'system',
        mode,
      });
      const result = validatePlan(plan, { mode });
      expect(result.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
      expect(result.ok).toBe(true);
    }
  });

  it('says that it is a fallback, so the day can say what it is', () => {
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'system',
      mode: 'standard',
    });
    expect(plan.fallback).toBe(true);
  });

  it('leaves a plan the model wrote unmarked', () => {
    expect(validPlan().fallback).toBeUndefined();
  });

  it('uses the persona voice in the reply lines', () => {
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'cute',
      mode: 'standard',
    });
    expect(plan.replyLines['starter-f1']?.onTime).toContain('Logged');
    expect(plan.replyLines['starter-f1']?.onTime).not.toBe(
      buildStarterPlan({ date: '2026-01-01', goals: [], persona: 'system', mode: 'standard' }).replyLines[
        'starter-f1'
      ]?.onTime,
    );
  });

  it('puts a boss floor last', () => {
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'system',
      mode: 'standard',
    });
    const floors = plan.dungeons[0]!.floors;
    expect(floors[floors.length - 1]?.isBoss).toBe(true);
  });

  it('is ranked where the user stands', () => {
    // The letter beside the dungeon's name is on the screen, so it is a claim
    // about the user. A new user gets an E-rank dungeon, and the letter says
    // so.
    const starter = (rank?: Rank) =>
      buildStarterPlan({ date: '2026-01-01', goals: [], persona: 'system', mode: 'standard', ...(rank ? { rank } : {}) });
    expect(starter().dungeons[0]!.rank).toBe('E');
    expect(starter('C').dungeons[0]!.rank).toBe('C');
    expect(starter('S').dungeons[0]!.rank).toBe('S');
  });

  it('passes the rank rule with the rank it was given', () => {
    // The starter dungeon may be one rank above the user's own. A user at E
    // walks a D-rank dungeon; the starter plan at C would be two ranks up.
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'system',
      mode: 'standard',
      rank: 'C',
    });
    const result = validatePlan(plan, { mode: 'standard', userRank: 'C' });
    expect(result.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
  });

  it('keeps a lighter version of the last plan marked as a fallback', () => {
    const lighter = scaleDownPlan(validPlan(), 'standard');
    expect(lighter.fallback).toBe(true);
    expect(lighter.state).toBe('validated');
  });

  /* ---------------- the override ---------------- */

  it('gives a lighter day when the user set an override', () => {
    // The starter plan is the day the app runs when no model is there, so
    // it has to honour the override too.
    const plain = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'system',
      mode: 'standard',
    });
    const sick = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'system',
      mode: 'standard',
      override: 'sick',
    });
    const minutes = (plan: typeof plain) =>
      plan.dungeons.flatMap((dungeon) => dungeon.floors).reduce((sum, floor) => sum + floor.timer.minutes, 0) +
      plan.quests.reduce((sum, quest) => sum + quest.timer.minutes, 0);
    expect(minutes(sick)).toBeLessThan(minutes(plain));
    // A light day is a short one: two floors and nothing outside them.
    expect(sick.dungeons[0]!.floors).toHaveLength(2);
    expect(sick.quests).toHaveLength(0);
  });

  it('keeps the light day inside the effort cap of the override', () => {
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'system',
      mode: 'standard',
      override: 'sick',
    });
    const result = validatePlan(plan, { mode: 'standard', override: 'sick' });
    expect(result.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('asks nothing when the override holds the questions back', () => {
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'system',
      mode: 'standard',
      override: 'sick',
    });
    expect(plan.questionCards).toHaveLength(0);
  });

  it('promises no stake on a day where the stake is voided', () => {
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'system',
      mode: 'standard',
      override: 'sick',
    });
    for (const floor of plan.dungeons[0]!.floors) {
      expect(floor.stakes).toBeUndefined();
    }
  });

  it('names a quest of the day in the reroll it sells', () => {
    // A light day has fewer quests, so the reroll has to name one that
    // exists.
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'system',
      mode: 'standard',
      override: 'sick',
    });
    const reroll = plan.marketStock.find((item) => item.type === 'quest-reroll');
    const questId = reroll?.effect?.type === 'reroll-quest' ? reroll.effect.questId : undefined;
    const ids = plan.dungeons.flatMap((dungeon) => dungeon.floors.map((floor) => floor.id));
    expect(questId).toBeDefined();
    expect(ids).toContain(questId);
  });

  it('keeps the target inside the timer', () => {
    // A target of twenty minutes cannot sit inside a twelve minute timer.
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'system',
      mode: 'standard',
      override: 'sick',
    });
    for (const floor of plan.dungeons[0]!.floors) {
      if (floor.target.unit.toLowerCase().includes('minute')) {
        expect(floor.target.value).toBeLessThanOrEqual(floor.timer.minutes);
      }
    }
  });

  it('keeps the fallback inside the rules it has to pass', () => {
    // A timer that shrinks under a target it used to hold is a quest the
    // validator refuses, and a fallback that fails the validator is no
    // fallback at all: the day would fall through to the starter plan on the
    // one night the model was unreachable.
    const plan = validPlan();
    const floor = plan.dungeons[0]!.floors[0]!;
    floor.target = { value: 30, unit: 'minutes' };
    floor.timer = { kind: 'start-within', minutes: 40 };
    const lighter = scaleDownPlan(plan, 'standard');
    const result = validatePlan(lighter, { mode: 'standard' });
    expect(result.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('trims the fallback to the effort cap of the override', () => {
    const plan = validPlan();
    const lighter = scaleDownPlan(plan, 'standard', 'sick');
    const minutes = lighter.dungeons
      .flatMap((dungeon) => dungeon.floors)
      .reduce((sum, floor) => sum + floor.timer.minutes, 0);
    expect(minutes).toBeLessThanOrEqual(60);
    const result = validatePlan(lighter, { mode: 'standard', override: 'sick' });
    expect(result.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
  });
});
