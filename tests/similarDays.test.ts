/**
 * THE SYSTEM — similar past days.
 *
 * Source of truth: docs/plan.md 6.3 step 2 ("...retrieve the few most
 * relevant past notes and similar past days") and 17.6 ("Similar past days
 * as evidence, to sharpen prediction versus actual").
 *
 * The days that look like the day in question are the evidence the planner
 * writes tomorrow against. A day that shares nothing is not evidence.
 */

import { describe, expect, it } from 'vitest';

import { similarDayLines, similarDays } from '../src/engine/similarDays';
import type { DayDigest } from '../src/engine/types';

function day(overrides: Partial<DayDigest> = {}): DayDigest {
  return {
    date: '2026-01-01',
    dayType: 'normal',
    focus: 'A run before work.',
    focusNeed: 'physiological',
    daysMissed: 0,
    quests: [
      {
        questId: 'q1',
        title: 'Morning run',
        needTag: 'physiological',
        state: 'completed',
        predicted: 0.8,
        actual: 1,
        usedTwoMinute: false,
      },
    ],
    dungeons: [],
    rewards: { xp: 40, gold: 10, keys: 1 },
    penalties: { xp: 0, gold: 0, rankDrop: false },
    ...overrides,
  };
}

describe('similar days', () => {
  it('finds the days that look like the reference', () => {
    const history = [
      day({ date: '2026-01-01' }),
      day({ date: '2026-01-05', focus: 'Taxes and paperwork.', focusNeed: 'cognitive' }),
      day({ date: '2026-01-08' }),
    ];
    const similar = similarDays(history, day({ date: '2026-01-10' }));
    expect(similar.map((entry) => entry.date)).toEqual(['2026-01-08', '2026-01-01']);
  });

  it('leaves out the days that share nothing', () => {
    const history = [
      day({
        date: '2026-01-05',
        focus: 'Taxes and paperwork.',
        focusNeed: 'cognitive',
        quests: [],
      }),
    ];
    expect(similarDays(history, day({ date: '2026-01-10' }))).toHaveLength(0);
  });

  it('does not return the reference day itself', () => {
    const reference = day({ date: '2026-01-10' });
    expect(similarDays([reference], reference)).toHaveLength(0);
  });

  it('says what came of the day', () => {
    const history = [
      day({
        date: '2026-01-08',
        quests: [
          {
            questId: 'q1',
            title: 'Morning run',
            needTag: 'physiological',
            state: 'completed',
            predicted: 0.8,
            actual: 1,
            usedTwoMinute: false,
          },
          {
            questId: 'q2',
            title: 'Reading',
            needTag: 'esteem',
            state: 'declined',
            predicted: 0.5,
            actual: 0,
            usedTwoMinute: false,
          },
        ],
        debrief: { note: 'the knee was off', mood: 'flat' },
      }),
    ];
    const similar = similarDays(history, day({ date: '2026-01-10' }));
    expect(similar[0]?.done).toBe(1);
    expect(similar[0]?.dropped).toBe(1);

    const lines = similarDayLines(similar);
    expect(lines[0]).toContain('2026-01-08');
    expect(lines[0]).toContain('done 1, dropped 1');
    expect(lines[0]).toContain('mood flat');
    expect(lines[0]).toContain('the knee was off');
  });

  it('has nothing to say without a reference', () => {
    expect(similarDays([day()], undefined)).toHaveLength(0);
  });

  it('keeps the number of days it was asked for', () => {
    const history = [
      day({ date: '2026-01-01' }),
      day({ date: '2026-01-02' }),
      day({ date: '2026-01-03' }),
    ];
    expect(similarDays(history, day({ date: '2026-01-10' }), 2)).toHaveLength(2);
  });
});
