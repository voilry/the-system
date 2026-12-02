/**
 * THE SYSTEM — calibration.
 *
 * Source of truth: docs/plan.md 10.5 (prediction versus actual).
 *
 * "Every quest and day carries the AI's prediction. After close, the AI
 * scores itself. Over time this calibrates difficulty to the mode's target
 * and sharpens its model of the person."
 *
 * The digest already carries the prediction and the outcome of every quest.
 * This module turns those numbers into one line the planner can act on: the
 * model is told how far off it was, and in which direction.
 *
 * Pure: the digests go in, the verdict comes out.
 */

import { MODE_RULES } from './budgets';
import type { DayDigest, IntensityMode } from './types';

/**
 * How far the actual completion may sit from the target before the
 * difficulty is called wrong.
 *
 * A tenth of the target is a fifth of the day's quests. Below that, the
 * day was hard but it was not impossible, and calling it wrong would make
 * the planner chase noise.
 */
const DRIFT_LIMIT = 0.1;

/**
 * How many days the verdict is written from.
 *
 * The world keeps ninety days of history, and the verdict used to score all
 * of them. A user whose ability changed then carried a verdict written from
 * months ago: the average said the quests were too hard while the last
 * fortnight said the opposite, and the model had no way of telling which
 * one to trust.
 *
 * The verdict is about the current form, so it is written from the recent
 * days. The old evidence is still in the world; it is just not the news.
 */
export const CALIBRATION_WINDOW_DAYS = 14;

export interface Calibration {
  /** Mean predicted completion over the days that were scored. */
  predicted: number;
  /** Mean actual completion over the same days. */
  actual: number;
  /** The completion rate the mode is aiming at. */
  target: number;
  /** How many days were scored. */
  days: number;
  /** The verdict, in one line. */
  line: string;
}

/**
 * Score the model against the days that closed.
 *
 * A day with no quests is not scored: it says nothing about the difficulty
 * of the quests, only that the day was empty. Only the recent days are
 * scored: the verdict is about the current form.
 */
export function calibrate(
  digests: DayDigest[],
  mode: IntensityMode,
): Calibration | undefined {
  const scored = digests
    .filter((digest) => digest.quests.length > 0)
    .slice(-CALIBRATION_WINDOW_DAYS);
  if (scored.length === 0) return undefined;

  let predicted = 0;
  let actual = 0;
  let count = 0;
  for (const digest of scored) {
    for (const quest of digest.quests) {
      predicted += quest.predicted;
      actual += quest.actual;
      count += 1;
    }
  }
  if (count === 0) return undefined;

  const meanPredicted = predicted / count;
  const meanActual = actual / count;
  const target = MODE_RULES[mode].targetCompletion;

  return {
    predicted: round(meanPredicted),
    actual: round(meanActual),
    target,
    days: scored.length,
    line: verdict(meanPredicted, meanActual, target),
  };
}

/**
 * The verdict, in the System's language.
 *
 * The number first, the direction second, and the instruction last. The
 * model reads it and knows what to change.
 */
function verdict(predicted: number, actual: number, target: number): string {
  const drift = actual - predicted;
  const missed = actual < target - DRIFT_LIMIT;
  const easy = actual > target + DRIFT_LIMIT;

  const numbers =
    `You predicted ${percent(predicted)} and the user delivered ${percent(actual)}. ` +
    `The target in this mode is ${percent(target)}.`;

  if (missed && drift < 0) {
    return `${numbers}The quests are too hard. Make them smaller, shorter or fewer.`;
  }
  if (missed) {
    return `${numbers}The quests are too hard for the target, even though you predicted them well. Make them smaller, shorter or fewer.`;
  }
  if (easy && drift > 0) {
    return `${numbers}The quests are too easy. Make them harder.`;
  }
  if (easy) {
    return `${numbers}The quests are too easy for the target, even though you predicted them well. Make them harder.`;
  }
  if (drift <= -DRIFT_LIMIT) {
    return `${numbers}You overestimated the user. Trust the evidence and predict lower next time.`;
  }
  if (drift >= DRIFT_LIMIT) {
    return `${numbers}You underestimated the user. Trust the evidence and predict higher next time.`;
  }
  return `${numbers}The difficulty is right. Keep it.`;
}

/** A share of the quests, as a whole percent. */
function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/** Two decimals. Enough to see the drift, short enough to read. */
function round(value: number): number {
  return Math.round(value * 100) / 100;
}
