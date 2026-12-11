/**
 * THE SYSTEM — the awakening distillation.
 *
 * Source of truth: docs/plan.md 10.1 ("The AI distills it into the profile
 * and archives the original"), 10.3 ("What it writes down"), 10.4 (the needs
 * map) and 7.5 ("Every stat must declare what real evidence moves it").
 *
 * The model writes the words. Code owns the limits.
 */

import { describe, expect, it } from 'vitest';

import { PLAN_LIMITS } from '../src/engine/budgets';
import { applyAwakening, createWorld } from '../src/engine/world';
import type { AwakeningOutput } from '../src/engine/types';

const NOW = new Date(2026, 0, 1, 9, 0).getTime();

function output(overrides: Partial<AwakeningOutput> = {}): AwakeningOutput {
  return {
    profile: {
      goals: ['Run a 5k'],
      baseline: 'Has not run in two years.',
      constraints: ['Works until six.'],
      works: ['Evening walks.'],
      fails: ['Early mornings.'],
      avoid: ['Anything before seven.'],
      observations: ['Responds better to afternoon sessions.'],
    },
    needsMap: [
      {
        id: 'physiological',
        name: 'Body',
        weight: 0.8,
        confidence: 0.3,
        evidence: ['wants to run again'],
      },
    ],
    stats: [
      { id: 'runs', name: 'Runs', value: 0, evidence: 'finished runs' },
    ],
    titles: [{ id: 't1', name: 'Newcomer', description: 'The first day.' }],
    handoff: 'Start with the body. The mornings are the problem.',
    ...overrides,
  };
}

describe('the awakening distillation', () => {
  it('writes the profile down', () => {
    const state = applyAwakening(createWorld(NOW), output(), NOW);
    const reading = state.profile.reading;
    expect(reading?.constraints).toContain('Works until six.');
    expect(reading?.works).toContain('Evening walks.');
    expect(reading?.fails).toContain('Early mornings.');
    expect(reading?.avoid).toContain('Anything before seven.');
    expect(reading?.observations).toContain('Responds better to afternoon sessions.');
  });

  it('keeps the goals the user typed', () => {
    const before = createWorld(NOW);
    before.profile.goals = ['Run a 5k'];
    const state = applyAwakening(before, output(), NOW);
    expect(state.profile.goals).toContain('Run a 5k');
  });

  it('keeps the model out of the user\'s own goals', () => {
    // The model reads goals out of the letter. Those are its lines, and they
    // live in the reading: the user's own list holds what the user wrote.
    const state = applyAwakening(createWorld(NOW), output(), NOW);
    expect(state.profile.goals).toEqual([]);
    expect(state.profile.reading?.goals).toContain('Run a 5k');
  });

  it('never empties a field the user filled in', () => {
    const before = createWorld(NOW);
    before.profile.baseline = 'The user wrote this.';
    const state = applyAwakening(before, output({ profile: { baseline: '  ' } }), NOW);
    expect(state.profile.baseline).toBe('The user wrote this.');
  });

  it('never replaces the baseline the user wrote', () => {
    // The model's baseline is its reading of the letter. The user's own
    // words are not replaced by them.
    const before = createWorld(NOW);
    before.profile.baseline = 'The user wrote this.';
    const state = applyAwakening(before, output(), NOW);
    expect(state.profile.baseline).toBe('The user wrote this.');
    expect(state.profile.reading?.baseline).toBe('Has not run in two years.');
  });

  it('keeps the constraints the reading already had', () => {
    const before = createWorld(NOW);
    before.profile.reading = {
      letter: '',
      goals: [],
      baseline: '',
      schedule: '',
      constraints: ['Knee. No jumping.'],
      works: [],
      fails: [],
      avoid: [],
      observations: [],
    };
    const state = applyAwakening(before, output({ profile: { constraints: [] } }), NOW);
    expect(state.profile.reading?.constraints).toEqual(['Knee. No jumping.']);
  });

  it('writes the needs map', () => {
    const state = applyAwakening(createWorld(NOW), output(), NOW);
    expect(state.profile.needsMap).toHaveLength(1);
    expect(state.profile.needsMap[0]?.name).toBe('Body');
    expect(state.profile.needsMap[0]?.confidence).toBe(0.3);
  });

  it('keeps the needs map inside its bounds', () => {
    const areas = Array.from({ length: PLAN_LIMITS.maxStats + 5 }, (_, index) => ({
      id: `n${index}`,
      name: `Area ${index}`,
      weight: 5,
      confidence: -3,
      evidence: ['because'],
    }));
    const state = applyAwakening(createWorld(NOW), output({ needsMap: areas }), NOW);
    expect(state.profile.needsMap).toHaveLength(PLAN_LIMITS.maxStats);
    expect(state.profile.needsMap[0]?.weight).toBe(1);
    expect(state.profile.needsMap[0]?.confidence).toBe(0);
  });

  it('writes the first stats', () => {
    const state = applyAwakening(createWorld(NOW), output(), NOW);
    expect(state.stats).toHaveLength(1);
    expect(state.stats[0]?.evidence).toBe('finished runs');
  });

  it('does not invent a wall of lore', () => {
    // plan.md 7.5 — "Start with about 3 stats... Left alone, the AI would
    // invent 15 stats and a wall of lore." The Awakening is the one
    // distillation that starts the world, so the number is code's.
    const stats = Array.from({ length: 12 }, (_, index) => ({
      id: `s${index}`,
      name: `Stat ${index}`,
      value: index,
      evidence: 'because',
    }));
    const state = applyAwakening(createWorld(NOW), output({ stats }), NOW);
    expect(state.stats).toHaveLength(PLAN_LIMITS.initialStats);
  });

  it('still moves a stat it already knows', () => {
    // The cap is on new stats. A stat the world already holds may move.
    const before = createWorld(NOW);
    before.stats = [
      { id: 'runs', name: 'Runs', value: 3, evidence: 'finished runs', delta: 1, history: [0, 1, 3] },
    ];
    const stats = Array.from({ length: 6 }, (_, index) => ({
      id: index === 0 ? 'runs' : `s${index}`,
      name: index === 0 ? 'Runs' : `Stat ${index}`,
      value: index === 0 ? 9 : index,
      evidence: 'because',
    }));
    const state = applyAwakening(before, output({ stats }), NOW);
    expect(state.stats.find((stat) => stat.id === 'runs')?.value).toBe(9);
    expect(state.stats).toHaveLength(PLAN_LIMITS.initialStats);
  });

  it('drops a stat that names no evidence', () => {
    const state = applyAwakening(
      createWorld(NOW),
      output({ stats: [{ id: 'mood', name: 'Mood', value: 5, evidence: '  ' }] }),
      NOW,
    );
    expect(state.stats).toHaveLength(0);
  });

  it('keeps the history of a stat it already knows', () => {
    const before = createWorld(NOW);
    before.stats = [
      { id: 'runs', name: 'Runs', value: 3, evidence: 'finished runs', delta: 1, history: [0, 1, 3] },
    ];
    const state = applyAwakening(before, output(), NOW);
    expect(state.stats[0]?.history).toEqual([0, 1, 3]);
  });

  it('writes the first titles', () => {
    const state = applyAwakening(createWorld(NOW), output(), NOW);
    expect(state.titles).toHaveLength(1);
    expect(state.titles[0]?.earnedAt).toBe('2026-01-01');
  });

  it('marks the letter as read', () => {
    const state = applyAwakening(createWorld(NOW), output(), NOW);
    expect(state.profile.distilledAt).toBe(NOW);
  });

  it('keeps the original letter', () => {
    const before = createWorld(NOW);
    before.profile.letter = 'I want to run again.';
    const state = applyAwakening(before, output(), NOW);
    expect(state.profile.letter).toBe('I want to run again.');
  });

  it('changes nothing when the model says nothing', () => {
    const before = createWorld(NOW);
    const state = applyAwakening(before, {}, NOW);
    expect(state.stats).toHaveLength(0);
    expect(state.profile.needsMap).toHaveLength(0);
  });
});
