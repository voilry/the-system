/**
 * THE SYSTEM — calibration.
 *
 * Source of truth: docs/plan.md 10.5 (prediction versus actual).
 *
 * "Every quest and day carries the AI's prediction. After close, the AI
 * scores itself. Over time this calibrates difficulty to the mode's target."
 */

import { describe, expect, it } from 'vitest';

import { calibrate, CALIBRATION_WINDOW_DAYS } from '../src/engine/calibration';
import type { DayDigest } from '../src/engine/types';

function digest(
  date: string,
  quests: Array<{ predicted: number; actual: number }>,
): DayDigest {
  return {
    date,
    dayType: 'normal',
    focus: 'focus',
    focusNeed: 'physiological',
    daysMissed: 0,
    quests: quests.map((quest, index) => ({
      questId: `q${index}`,
      title: `Quest ${index}`,
      needTag: 'physiological',
      state: quest.actual === 1 ? ('completed' as const) : ('declined' as const),
      predicted: quest.predicted,
      actual: quest.actual,
    })),
    dungeons: [],
    rewards: { xp: 0, gold: 0, keys: 0 },
    penalties: { xp: 0, gold: 0, rankDrop: false },
  };
}

describe('the calibration', () => {
  it('says nothing when there is nothing to score', () => {
    expect(calibrate([], 'hard')).toBeUndefined();
    // A day with no quests says nothing about the difficulty of the quests.
    expect(calibrate([digest('2026-01-01', [])], 'hard')).toBeUndefined();
  });

  it('scores the model against the days that closed', () => {
    const result = calibrate(
      [digest('2026-01-01', [{ predicted: 0.8, actual: 0.5 }])],
      'hard',
    );
    expect(result?.predicted).toBe(0.8);
    expect(result?.actual).toBe(0.5);
    expect(result?.target).toBe(0.6);
    expect(result?.days).toBe(1);
  });

  it('calls the quests too hard when the user missed the target', () => {
    const result = calibrate(
      [digest('2026-01-01', [{ predicted: 0.8, actual: 0.2 }])],
      'hard',
    );
    expect(result?.line).toContain('too hard');
    expect(result?.line).toContain('80%');
    expect(result?.line).toContain('20%');
  });

  it('calls the quests too easy when the user beat the target', () => {
    const result = calibrate(
      [digest('2026-01-01', [{ predicted: 0.4, actual: 0.9 }])],
      'hard',
    );
    expect(result?.line).toContain('too easy');
  });

  it('says the difficulty is right when it is', () => {
    const result = calibrate(
      [digest('2026-01-01', [{ predicted: 0.6, actual: 0.6 }])],
      'hard',
    );
    expect(result?.line).toContain('difficulty is right');
  });

  it('tells the model when it overestimated the user', () => {
    // The day landed on target, but the model said it would not. The next
    // prediction has to come down.
    const result = calibrate(
      [digest('2026-01-01', [{ predicted: 0.9, actual: 0.62 }])],
      'hard',
    );
    expect(result?.line).toContain('overestimated');
    expect(result?.line).not.toContain('too hard');
  });

  it('averages over every quest of every day', () => {
    const result = calibrate(
      [
        digest('2026-01-01', [{ predicted: 1, actual: 1 }]),
        digest('2026-01-02', [{ predicted: 0, actual: 0 }]),
      ],
      'standard',
    );
    expect(result?.predicted).toBe(0.5);
    expect(result?.actual).toBe(0.5);
    expect(result?.days).toBe(2);
  });

  it('is written from the recent days, not from all of them', () => {
    // The user was failing a month ago and is holding the target now. The
    // verdict is about the current form: the old days are history, not news.
    const old: DayDigest[] = [];
    for (let day = 1; day <= 20; day += 1) {
      old.push(digest(`2025-12-${String(day).padStart(2, '0')}`, [{ predicted: 0.8, actual: 0 }]));
    }
    const recent: DayDigest[] = [];
    for (let day = 1; day <= CALIBRATION_WINDOW_DAYS; day += 1) {
      recent.push(digest(`2026-01-${String(day).padStart(2, '0')}`, [{ predicted: 0.6, actual: 0.6 }]));
    }
    const result = calibrate([...old, ...recent], 'hard');
    // The old days are not counted at all: the window holds the last
    // fourteen days, and those are the ones the user is living now.
    expect(result?.actual).toBe(0.6);
    expect(result?.predicted).toBe(0.6);
    expect(result?.days).toBe(CALIBRATION_WINDOW_DAYS);
    expect(result?.line).toContain('difficulty is right');
  });

  it('keeps scoring a day that is older than the window', () => {
    // The window is the last fourteen days of history. A day inside it is
    // scored even when the history around it is older.
    const days: DayDigest[] = [];
    for (let day = 1; day <= 20; day += 1) {
      days.push(digest(`2025-12-${String(day).padStart(2, '0')}`, [{ predicted: 0.8, actual: 0 }]));
    }
    const result = calibrate(days, 'standard');
    expect(result?.days).toBe(CALIBRATION_WINDOW_DAYS);
    expect(result?.actual).toBe(0);
    expect(result?.line).toContain('too hard');
  });
});
