/**
 * THE SYSTEM — the shapes the review and the awakening hand back.
 *
 * Source of truth: docs/plan.md 10.1, 10.6, 13 and 17.
 *
 * "Code owns the limits. The model owns the wording." The answers used to be
 * cast to a type and trusted, so a stat with a string value went straight
 * into the world. A rejected answer is a failed call, not a broken world.
 */

import { describe, expect, it } from 'vitest';

import { PLAN_LIMITS } from '../src/engine/budgets';
import { mergeCodexSets, STARTER_GATE_POOL } from '../src/engine/gatePool';
import { AwakeningSchema, WeeklyReviewSchema } from '../src/engine/reviewSchema';
import { activatePlan, applyWeeklyReview, createWorld } from '../src/engine/world';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 9, 0).getTime();

describe('the weekly review shape', () => {
  it('accepts a well formed review', () => {
    const result = WeeklyReviewSchema.safeParse({
      summary: 'a quiet week',
      patterns: ['mornings are the reliable ones'],
      needsMap: [
        {
          id: 'belonging',
          name: 'Belonging',
          weight: 0.7,
          confidence: 0.2,
          evidence: ['two calls made'],
        },
      ],
      stats: [{ id: 'runs', name: 'Runs', value: 3, evidence: 'finished runs' }],
      titles: [{ id: 't1', name: 'Dawn Runner', description: 'Ran before six.' }],
      class: { id: 'c1', name: 'Builder', description: 'Ships every week.' },
      handoff: 'push the mornings',
    });
    expect(result.success).toBe(true);
  });

  it('rejects a stat whose value is not a number', () => {
    const result = WeeklyReviewSchema.safeParse({
      stats: [{ id: 'runs', name: 'Runs', value: 'three', evidence: 'finished runs' }],
    });
    expect(result.success).toBe(false);
  });

  it('rejects a title with no name', () => {
    const result = WeeklyReviewSchema.safeParse({
      titles: [{ id: 't1', name: '', description: 'Ran before six.' }],
    });
    expect(result.success).toBe(false);
  });

  it('rejects a stat with no evidence', () => {
    // plan.md 7.5 — every stat must declare what real evidence moves it.
    const result = WeeklyReviewSchema.safeParse({
      stats: [{ id: 'runs', name: 'Runs', value: 3, evidence: '' }],
    });
    expect(result.success).toBe(false);
  });

  it('rejects a set that is not between six and twelve entries', () => {
    const tooSmall = WeeklyReviewSchema.safeParse({
      sets: [{ id: 's1', name: 'Set', size: 2 }],
    });
    expect(tooSmall.success).toBe(false);
    const tooBig = WeeklyReviewSchema.safeParse({
      sets: [{ id: 's1', name: 'Set', size: 40 }],
    });
    expect(tooBig.success).toBe(false);
  });

  it('rejects more stats than the world holds', () => {
    const stats = Array.from({ length: PLAN_LIMITS.maxStats + 1 }, (_, index) => ({
      id: `s${index}`,
      name: `Stat ${index}`,
      value: index,
      evidence: 'because',
    }));
    expect(WeeklyReviewSchema.safeParse({ stats }).success).toBe(false);
  });

  it('rejects a needs area with a weight outside the range', () => {
    const result = WeeklyReviewSchema.safeParse({
      needsMap: [
        { id: 'n1', name: 'Area', weight: 5, confidence: 0.2, evidence: ['because'] },
      ],
    });
    expect(result.success).toBe(false);
  });

  it('rejects a review that carries nothing', () => {
    // Every field is optional, so an empty answer used to pass: the week was
    // spent and the world learned nothing.
    expect(WeeklyReviewSchema.safeParse({}).success).toBe(false);
    expect(WeeklyReviewSchema.safeParse({ summary: '   ' }).success).toBe(false);
    expect(WeeklyReviewSchema.safeParse({ stats: [], titles: [] }).success).toBe(false);
    // An answer the model wrote with a field the app does not know is still
    // an empty answer.
    expect(WeeklyReviewSchema.safeParse({ nonsense: true }).success).toBe(false);
  });
});

describe('the awakening shape', () => {
  it('accepts a well formed distillation', () => {
    const result = AwakeningSchema.safeParse({
      profile: {
        goals: ['Run a 5k'],
        baseline: 'Has not run in two years.',
        constraints: ['Works until six.'],
        works: [],
        fails: [],
        avoid: [],
        observations: [],
      },
      needsMap: [
        { id: 'body', name: 'Body', weight: 0.8, confidence: 0.3, evidence: ['wants to run'] },
      ],
      stats: [{ id: 'runs', name: 'Runs', value: 0, evidence: 'finished runs' }],
      titles: [{ id: 't1', name: 'Newcomer', description: 'The first day.' }],
      handoff: 'Start with the body.',
    });
    expect(result.success).toBe(true);
  });

  it('rejects a profile field that is not a list', () => {
    const result = AwakeningSchema.safeParse({
      profile: { goals: 'run a 5k' },
    });
    expect(result.success).toBe(false);
  });

  it('rejects a title with no name', () => {
    const result = AwakeningSchema.safeParse({
      titles: [{ id: 't1', name: '  ', description: 'The first day.' }],
    });
    expect(result.success).toBe(false);
  });
});

describe('the codex sets', () => {
  it('keep a set the weekly review awarded', () => {
    // The pool changes every night. A set the review awarded must survive.
    const state = applyWeeklyReview(
      createWorld(NOW),
      {
        sets: [
          {
            id: 'hall',
            name: 'The Hall of Hours',
            theme: 'relics of the days you kept',
            size: 6,
            completionReward: 'A title.',
          },
        ],
      },
      '2026-01-01',
    );
    const plan = validPlan();
    const next = activatePlan(state, plan, NOW);
    const hall = next.codexSets.find((set) => set.id === 'hall');
    expect(hall?.name).toBe('The Hall of Hours');
  });

  it('grow with the pool', () => {
    const merged = mergeCodexSets(
      [
        {
          id: 'hall',
          name: 'The Hall of Hours',
          theme: 'relics',
          size: 6,
          completionReward: 'A title.',
        },
      ],
      STARTER_GATE_POOL,
    );
    const hall = merged.find((set) => set.id === 'hall');
    expect(hall?.name).toBe('The Hall of Hours');
    expect(hall?.size).toBe(6);
    // The vault set is new to the merge and is added.
    expect(merged.some((set) => set.id === 'vault')).toBe(true);
  });
});
