import { describe, expect, it } from 'vitest';

import { buildDayDigest, dayLabel } from '../src/engine/digest';
import {
  addDaysKey,
  clockToMinutes,
  computeExpiry,
  dateKey,
  dateRange,
  daysBetween,
  effectiveElapsedMinutes,
  isQuietTime,
  minutesToClock,
  weekKey,
} from '../src/engine/timers';
import { validPlan } from './fixtures';

describe('clock helpers', () => {
  it('converts between clock strings and minutes', () => {
    expect(clockToMinutes('22:00')).toBe(1320);
    expect(minutesToClock(1320)).toBe('22:00');
  });

  it('knows the local date key', () => {
    expect(dateKey(new Date(2026, 0, 5, 12))).toBe('2026-01-05');
  });

  it('builds an ISO week key', () => {
    expect(weekKey(new Date(2026, 0, 1))).toMatch(/^\d{4}-W\d{2}$/);
  });

  it('counts days between keys', () => {
    expect(daysBetween('2026-01-01', '2026-01-04')).toBe(3);
  });

  it('shifts a date key by whole days', () => {
    expect(addDaysKey('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDaysKey('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDaysKey('2026-01-01', 0)).toBe('2026-01-01');
  });

  it('shifts across a leap day', () => {
    expect(addDaysKey('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('builds an inclusive date range', () => {
    expect(dateRange('2026-01-01', '2026-01-03')).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);
  });
});

describe('quiet hours', () => {
  it('treats the night as quiet', () => {
    expect(isQuietTime(new Date(2026, 0, 1, 23, 30))).toBe(true);
    expect(isQuietTime(new Date(2026, 0, 1, 3, 0))).toBe(true);
  });

  it('treats the day as awake', () => {
    expect(isQuietTime(new Date(2026, 0, 1, 13, 0))).toBe(false);
  });

  it('excludes quiet time from elapsed minutes', () => {
    const start = new Date(2026, 0, 1, 23, 0).getTime();
    const end = new Date(2026, 0, 2, 0, 0).getTime();
    expect(effectiveElapsedMinutes(start, end)).toBe(0);
  });

  it('counts awake time', () => {
    const start = new Date(2026, 0, 1, 12, 0).getTime();
    const end = new Date(2026, 0, 1, 13, 0).getTime();
    expect(effectiveElapsedMinutes(start, end)).toBe(60);
  });
});

describe('expiry', () => {
  it('expires a finish-by quest at its deadline', () => {
    const plan = validPlan();
    const quest = plan.dungeons[0]!.floors[1]!;
    const now = new Date(2026, 0, 1, 12, 0).getTime();
    const expiry = computeExpiry(quest, now);
    expect(new Date(expiry).getHours()).toBe(21);
    expect(new Date(expiry).getDate()).toBe(1);
  });

  it('expires a start-within quest after its window', () => {
    const plan = validPlan();
    const quest = plan.dungeons[0]!.floors[0]!;
    const now = new Date(2026, 0, 1, 12, 0).getTime();
    const expiry = computeExpiry(quest, now);
    expect(expiry - now).toBe(60 * 60_000);
  });
});

describe('the digest', () => {
  it('records prediction against actual', () => {
    const plan = validPlan();
    const digest = buildDayDigest({
      plan,
      day: { date: plan.date, state: 'closed' },
      quests: [
        { questId: 'f1', state: 'completed', pausedMinutes: 0 },
        { questId: 'f2', state: 'expired', pausedMinutes: 0 },
      ],
      dungeons: [],
      daysMissed: 2,
      rewards: { xp: 40, gold: 20, keys: 1 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
    });
    expect(digest.daysMissed).toBe(2);
    expect(digest.quests[0]?.actual).toBe(1);
    expect(digest.quests[0]?.predicted).toBe(0.8);
    expect(digest.quests[1]?.actual).toBe(0);
  });

  it('labels a day with no activity', () => {
    const label = dayLabel([{ questId: 'f1', state: 'offered', pausedMinutes: 0 }], {
      date: '2026-01-01',
      state: 'active',
      openedAt: 1,
    });
    expect(label).toBe('opened, no activity');
  });

  it('does not label a day with activity', () => {
    const label = dayLabel([{ questId: 'f1', state: 'completed', pausedMinutes: 0 }], {
      date: '2026-01-01',
      state: 'active',
      openedAt: 1,
    });
    expect(label).toBeUndefined();
  });
});
