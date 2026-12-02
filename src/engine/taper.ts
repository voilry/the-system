/**
 * THE SYSTEM — the taper.
 *
 * Source of truth: docs/plan.md 9.6 (the taper) and 10.7 (world phases).
 *
 * "The user should end up hooked on progress, not on the game layer. The
 * gamey layers (rolls, frequent loot) fade in frequency as a habit
 * solidifies. Identity, insight and real-world results grow in weight."
 *
 * The world moves through five phases. The phase is code-owned and it is
 * what makes the game layer recede: the odds of a bonus or a critical roll
 * fall with the phase, so the visible roll stops being the point.
 *
 * Pure: the phase goes in, the numbers come out.
 */

import { ROLL_ODDS, TAPER } from './budgets';
import { daysBetween } from './timers';
import type { WorldPhase } from './types';

/**
 * The phase for a number of days since the world began.
 *
 * The phases are the ones the plan names, in order, with the day counts
 * that separate them.
 */
export function phaseForDays(daysSinceStart: number): WorldPhase {
  if (daysSinceStart < TAPER.calibrationDays) return 'awakening';
  if (daysSinceStart < TAPER.growthDays) return 'calibration';
  if (daysSinceStart < TAPER.plateauDays) return 'growth';
  if (daysSinceStart < TAPER.plateauDays + 30) return 'plateau';
  return 'maintenance';
}

/**
 * How often the game layer speaks, in this phase.
 *
 * 1 is the baseline: the game layer is at full strength. Later phases fade
 * it. The number is never above 1 — the early phases do not make the
 * game louder than it already is.
 */
export function gameLayerFrequency(phase: WorldPhase): number {
  return Math.min(1, TAPER.gameLayerFrequency[phase]);
}

/**
 * The roll odds in this phase.
 *
 * The multiplier scales the odds of the tiers above normal. The normal roll
 * takes the rest. The critical stays the rarest at every phase.
 */
export function rollOddsFor(phase: WorldPhase): {
  normal: number;
  bonus: number;
  critical: number;
} {
  const frequency = gameLayerFrequency(phase);
  const bonus = ROLL_ODDS.bonus * frequency;
  const critical = ROLL_ODDS.critical * frequency;
  return {
    normal: Math.max(0, 1 - bonus - critical),
    bonus,
    critical,
  };
}

/**
 * The days since the world began.
 *
 * The first day the user opened is the start. Days that never opened do not
 * count towards the taper: the taper is about the habit, not about the
 * calendar.
 */
export function daysSinceStart(dayKeys: string[], today: string): number {
  const dates = dayKeys.filter(Boolean).sort();
  const first = dates[0];
  if (!first) return 0;
  return Math.max(0, daysBetween(first, today));
}

/**
 * One line about the phase, for the prompt and for the screen.
 *
 * The model reads it: the shape of the day changes as the habit settles.
 */
export function phaseNote(phase: WorldPhase): string {
  switch (phase) {
    case 'awakening':
      return 'The world is waking. The habit is not built yet: keep the days small and the wins visible.';
    case 'calibration':
      return 'The world is calibrating. The System is still learning what the user can carry.';
    case 'growth':
      return 'The world is growing. The habit is forming: the day can carry more than it could.';
    case 'plateau':
      return 'The world has plateaued. The habit holds: favour identity, insight and real results over the game layer.';
    case 'maintenance':
      return 'The world is in maintenance. The game layer has receded: the day is about the life, not the loot.';
    default:
      return 'The world is growing.';
  }
}
