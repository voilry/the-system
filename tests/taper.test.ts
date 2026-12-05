/**
 * THE SYSTEM — the taper.
 *
 * Source of truth: docs/plan.md 9.6 (the taper) and 10.7 (world phases).
 *
 * "The gamey layers (rolls, frequent loot) fade in frequency as a habit
 * solidifies." The phase decides how often the roll speaks, and the phase
 * moves when a day closes.
 */

import { describe, expect, it } from 'vitest';

import { ROLL_ODDS } from '../src/engine/budgets';
import { mulberry32, rollTier } from '../src/engine/economy';
import {
  daysSinceStart,
  gameLayerFrequency,
  phaseForDays,
  phaseNote,
  rollOddsFor,
} from '../src/engine/taper';
import {
  acceptQuest,
  activatePlan,
  closeDay,
  completeQuest,
  createWorld,
  startQuest,
} from '../src/engine/world';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();

describe('the phases', () => {
  it('move in order', () => {
    expect(phaseForDays(0)).toBe('awakening');
    expect(phaseForDays(7)).toBe('calibration');
    expect(phaseForDays(21)).toBe('growth');
    expect(phaseForDays(45)).toBe('plateau');
    expect(phaseForDays(80)).toBe('maintenance');
  });

  it('count the days the world has been alive', () => {
    expect(daysSinceStart(['2026-01-01'], '2026-01-01')).toBe(0);
    expect(daysSinceStart(['2026-01-01'], '2026-01-11')).toBe(10);
    // No days yet.
    expect(daysSinceStart([], '2026-01-11')).toBe(0);
  });

  it('say something in every phase', () => {
    for (const phase of ['awakening', 'calibration', 'growth', 'plateau', 'maintenance'] as const) {
      expect(phaseNote(phase).length).toBeGreaterThan(10);
    }
  });
});

describe('the game layer', () => {
  it('is at full strength in the early phases', () => {
    expect(gameLayerFrequency('awakening')).toBe(1);
    expect(gameLayerFrequency('calibration')).toBe(1);
  });

  it('fades as the habit solidifies', () => {
    expect(gameLayerFrequency('growth')).toBeLessThan(1);
    expect(gameLayerFrequency('plateau')).toBeLessThan(gameLayerFrequency('growth'));
    expect(gameLayerFrequency('maintenance')).toBeLessThan(gameLayerFrequency('plateau'));
  });

  it('makes the bonus and the critical rarer', () => {
    const early = rollOddsFor('calibration');
    const late = rollOddsFor('maintenance');
    expect(late.bonus).toBeLessThan(early.bonus);
    expect(late.critical).toBeLessThan(early.critical);
    // The normal roll takes the rest, and the critical stays the rarest.
    expect(late.normal).toBeGreaterThan(early.normal);
    expect(late.critical).toBeLessThan(late.bonus);
    expect(early.bonus + early.critical + early.normal).toBeCloseTo(1);
  });

  it('keeps the full odds at the baseline', () => {
    expect(rollOddsFor('calibration').bonus).toBeCloseTo(ROLL_ODDS.bonus);
    expect(rollOddsFor('calibration').critical).toBeCloseTo(ROLL_ODDS.critical);
  });
});

describe('the roll in the world', () => {
  it('lands rarer in maintenance than in calibration', () => {
    const rng = mulberry32(11);
    let early = 0;
    let late = 0;
    for (let i = 0; i < 1000; i += 1) {
      if (rollTier(rng, rollOddsFor('calibration')) !== 'normal') early += 1;
      if (rollTier(rng, rollOddsFor('maintenance')) !== 'normal') late += 1;
    }
    expect(late).toBeLessThan(early);
  });

  it('moves the phase when a day closes', () => {
    // The world wakes in the awakening phase.
    let state = createWorld(NOW);
    expect(state.profile.worldPhase).toBe('awakening');

    // A day closes. Seven days of history moves the world to calibration.
    for (let day = 1; day <= 8; day += 1) {
      const date = `2026-01-${String(day).padStart(2, '0')}`;
      const plan = { ...validPlan(), date };
      const at = new Date(`${date}T07:00:00`).getTime();
      state = activatePlan(state, plan, at);
      state = closeDay(state, date, undefined, at + 60_000).state;
    }
    expect(state.profile.worldPhase).toBe('calibration');
  });

  it('pays a quest with the roll of the phase it was completed in', () => {
    const plan = validPlan();
    let state = activatePlan(createWorld(NOW), plan, NOW);
    state = { ...state, profile: { ...state.profile, worldPhase: 'maintenance' } };
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    state = completeQuest(state, 'f1', NOW + 1000, () => 0.5);
    // 0.5 is far above the maintenance critical odds, so the roll is normal.
    expect(state.questRuntimes.f1?.roll).toBe('normal');
  });
});
