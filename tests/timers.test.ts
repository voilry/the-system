import { describe, expect, it } from 'vitest';

import { buildDayDigest, dayLabel } from '../src/engine/digest';
import {
  addDaysKey,
  clockToMinutes,
  computeExpiry,
  dateKey,
  dateRange,
  dateWindow,
  daysBetween,
  effectiveElapsedMinutes,
  formatDayKey,
  formatTimeOfDay,
  isQuietTime,
  minutesToClock,
  nextDayKey,
  nextWakeDateKey,
  questProgress,
  questTimerLabel,
  quietOverlapMs,
  remainingMinutes,
  remainingSeconds,
  weekKey,
} from '../src/engine/timers';
import { quest, validPlan } from './fixtures';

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

  it('builds the window one planning call covers', () => {
    expect(dateWindow('2026-01-01', 1)).toEqual(['2026-01-01']);
    expect(dateWindow('2026-01-01', 2)).toEqual(['2026-01-01', '2026-01-02']);
    // The plan is one or two days, never zero and never three.
    expect(dateWindow('2026-01-01', 0)).toEqual(['2026-01-01']);
    expect(dateWindow('2026-01-01', 7)).toEqual(['2026-01-01', '2026-01-02']);
    expect(dateWindow('2026-12-31', 2)).toEqual(['2026-12-31', '2027-01-01']);
  });

  it('says a date the way a person would', () => {
    const now = new Date(2026, 0, 5);
    expect(formatDayKey('2026-01-05', now)).toBe('Jan 5');
    expect(formatDayKey('2026-12-31', now)).toBe('Dec 31');
    // A date from another year keeps the year.
    expect(formatDayKey('2025-12-31', now)).toBe('Dec 31, 2025');
    // A broken key is shown as it came in, never as "Invalid Date".
    expect(formatDayKey('nonsense', now)).toBe('nonsense');
  });

  it('shifts across a leap day', () => {
    expect(addDaysKey('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('names the next day the user can live', () => {
    // A day closed today gives tomorrow.
    expect(nextDayKey('2026-01-01', '2026-01-01')).toBe('2026-01-02');
    // A day closed in the past — the user was away — gives today. The
    // missed days do not come back.
    expect(nextDayKey('2026-01-01', '2026-01-05')).toBe('2026-01-05');
    expect(nextDayKey('2026-01-04', '2026-01-05')).toBe('2026-01-05');
  });

  it('says the wall clock of the day', () => {
    expect(formatTimeOfDay(new Date(2026, 0, 5, 9, 5).getTime())).toBe('09:05');
    expect(formatTimeOfDay(new Date(2026, 0, 5, 21, 0).getTime())).toBe('21:00');
    expect(formatTimeOfDay(new Date(2026, 0, 5, 0, 0).getTime())).toBe('00:00');
  });

  it('names the timer the way the quest means it', () => {
    const start = quest({ timer: { kind: 'start-within', minutes: 45 } });
    const finish = quest({ timer: { kind: 'finish-by', minutes: 45, deadline: '21:00' } });
    // A finish-by quest is about a clock time, not a length.
    expect(questTimerLabel(start)).toBe('45 min');
    expect(questTimerLabel(finish)).toBe('By 21:00');
  });

  it('fills the ring between the acceptance and the deadline', () => {
    const finish = quest({ timer: { kind: 'finish-by', minutes: 45, deadline: '21:00' } });
    const accepted = new Date(2026, 0, 1, 20, 0).getTime();
    const runtime = {
      questId: finish.id,
      state: 'in-progress' as const,
      pausedMinutes: 0,
      acceptedAt: accepted,
      expiresAt: accepted + 60 * 60_000,
    };
    expect(questProgress(runtime, finish, accepted)).toBe(0);
    expect(questProgress(runtime, finish, accepted + 30 * 60_000)).toBeCloseTo(0.5);
    expect(questProgress(runtime, finish, accepted + 60 * 60_000)).toBe(1);
    // A quest with no timer never fills the ring.
    expect(
      questProgress({ questId: finish.id, state: 'accepted', pausedMinutes: 0 }, finish, accepted),
    ).toBe(0);
  });

  it('builds an inclusive date range', () => {
    expect(dateRange('2026-01-01', '2026-01-03')).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);
  });

  it('names the morning the next notice is about', () => {
    // Before the wake time the next notice is this morning's.
    expect(nextWakeDateKey(new Date(2026, 0, 5, 6, 0), '07:00')).toBe('2026-01-05');
    // After it, the next notice is tomorrow's.
    expect(nextWakeDateKey(new Date(2026, 0, 5, 7, 0), '07:00')).toBe('2026-01-06');
    expect(nextWakeDateKey(new Date(2026, 0, 5, 22, 0), '07:00')).toBe('2026-01-06');
    // The month turns over with the date.
    expect(nextWakeDateKey(new Date(2026, 0, 31, 22, 0), '07:00')).toBe('2026-02-01');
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

  it('measures the night exactly, not to the hour', () => {
    // The night begins at 23:00 and ends at 07:00. A span that starts at
    // 22:30 crosses into it, and the half hour that belongs to the night
    // does not count as awake time.
    const start = new Date(2026, 0, 1, 22, 30).getTime();
    const end = new Date(2026, 0, 1, 23, 30).getTime();
    expect(effectiveElapsedMinutes(start, end)).toBe(30);
    expect(quietOverlapMs(start, end)).toBe(30 * 60_000);
  });

  it('finds the quiet time inside a span that starts during the night', () => {
    // The span starts at half past midnight and ends at half past eight.
    // The night ends at 07:00, so an hour and a half of it is awake.
    const start = new Date(2026, 0, 1, 0, 30).getTime();
    const end = new Date(2026, 0, 1, 8, 30).getTime();
    expect(effectiveElapsedMinutes(start, end)).toBe(90);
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

  it('does not shorten a window that starts inside the night', () => {
    // A quest accepted at half past midnight still gets its full hour. The
    // night is not time the user can spend, so the window waits for the
    // morning. The old arithmetic started the hour at 07:30 and the quest
    // ran half an hour late.
    const start = quest({ timer: { kind: 'start-within', minutes: 60 } });
    const now = new Date(2026, 0, 1, 0, 30).getTime();
    const expiry = computeExpiry(start, now);
    expect(new Date(expiry).getHours()).toBe(8);
    expect(new Date(expiry).getMinutes()).toBe(0);
  });

  it('counts the awake time that is left, not the wall time', () => {
    // A quest accepted as the night begins still has its full hour at three
    // in the morning, not five. The night is not time the user can spend.
    const start = quest({ timer: { kind: 'start-within', minutes: 60 } });
    const accepted = new Date(2026, 0, 1, 23, 0).getTime();
    const expiry = computeExpiry(start, accepted);
    // The hour starts at 07:00, when the day starts.
    expect(new Date(expiry).getHours()).toBe(8);
    const runtime = {
      questId: start.id,
      state: 'in-progress' as const,
      pausedMinutes: 0,
      acceptedAt: accepted,
      expiresAt: expiry,
    };
    const middleOfTheNight = new Date(2026, 0, 2, 3, 0).getTime();
    expect(remainingMinutes(runtime, middleOfTheNight, 'start-within')).toBe(60);
    // The ring measures the same window: no awake time has passed yet.
    expect(questProgress(runtime, start, middleOfTheNight)).toBe(0);
    expect(questProgress(runtime, start, new Date(2026, 0, 2, 7, 30).getTime())).toBeCloseTo(0.5);
  });

  it('keeps a deadline on the day the quest belongs to', () => {
    // "Finish by 21:00" is a clock time on the quest's own day. A quest
    // accepted at 23:00 is over: its timer must not run into tomorrow.
    const finish = quest({ timer: { kind: 'finish-by', minutes: 45, deadline: '21:00' } });
    const late = new Date(2026, 0, 1, 23, 0).getTime();
    expect(computeExpiry(finish, late, undefined, '2026-01-01')).toBe(late);

    // A deadline that is still ahead stays on the day it belongs to.
    const morning = new Date(2026, 0, 1, 9, 0).getTime();
    const expiry = computeExpiry(finish, morning, undefined, '2026-01-01');
    expect(new Date(expiry).getDate()).toBe(1);
    expect(new Date(expiry).getHours()).toBe(21);
  });
});

describe('the countdown', () => {
  it('counts the seconds that are really left', () => {
    // The clock on the quest screen reads to the second. A clock that says
    // "12:00" for a minute and then "11:00" is not a clock.
    const runtime = {
      questId: 'q1',
      state: 'in-progress' as const,
      pausedMinutes: 0,
      acceptedAt: new Date(2026, 0, 1, 12, 0).getTime(),
      expiresAt: new Date(2026, 0, 1, 12, 45, 30).getTime(),
    };
    const now = new Date(2026, 0, 1, 12, 0, 30).getTime();
    expect(remainingSeconds(runtime, now, 'finish-by')).toBe(45 * 60);
    // The minutes round up, because that is what a person says.
    expect(remainingMinutes(runtime, now, 'finish-by')).toBe(45);
  });

  it('never shows a second it does not have', () => {
    const runtime = {
      questId: 'q1',
      state: 'in-progress' as const,
      pausedMinutes: 0,
      acceptedAt: new Date(2026, 0, 1, 12, 0).getTime(),
      expiresAt: new Date(2026, 0, 1, 12, 45, 30).getTime(),
    };
    // Half a second before the end: the clock says zero, not minus one.
    const now = new Date(2026, 0, 1, 12, 45, 29, 500).getTime();
    expect(remainingSeconds(runtime, now, 'finish-by')).toBe(0);
  });

  it('is zero once the quest is over', () => {
    const runtime = {
      questId: 'q1',
      state: 'expired' as const,
      pausedMinutes: 0,
      expiresAt: new Date(2026, 0, 1, 12, 45).getTime(),
    };
    const now = new Date(2026, 0, 1, 13, 0).getTime();
    expect(remainingSeconds(runtime, now, 'finish-by')).toBe(0);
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
