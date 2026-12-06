/**
 * THE SYSTEM — timers.
 *
 * Source of truth: docs/plan.md 7.1 (timers: two types, bounds, quiet hours,
 * sleep), 5.4 (uncompleted-day notification), 7.3 (quiet hours).
 *
 * Pure time arithmetic. The caller supplies the clock.
 */

import { INTERRUPT_RULES } from './budgets';
import type { Quest, QuestRuntime, QuestTimer, TimerKind } from './types';

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

/** Parse "HH:mm" into minutes since midnight. */
export function clockToMinutes(clock: string): number {
  const [hours, minutes] = clock.split(':');
  return Number(hours) * 60 + Number(minutes);
}

/** Format minutes since midnight as "HH:mm". */
export function minutesToClock(minutes: number): string {
  const clamped = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

/** Local date as "YYYY-MM-DD". */
export function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * A date key, the way the app writes one: YYYY-MM-DD, and a day that exists.
 *
 * The shape check is not enough: "2026-02-30" has the right shape and is not
 * a day. A plan is keyed by its date, so a key that is not a date is a plan
 * the world can never find again.
 */
export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year === undefined || month === undefined || day === undefined) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  );
}

/** A clock time, the way the app writes one: HH:mm. */
export function isClock(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return false;
  const [hours, minutes] = value.split(':').map(Number);
  if (hours === undefined || minutes === undefined) return false;
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

/** The local clock of a moment, as minutes since midnight. */
export function minutesOfDay(now: number): number {
  const local = new Date(now);
  return local.getHours() * 60 + local.getMinutes();
}

/** Shift a local date key by a number of days. */
export function addDaysKey(key: string, days: number): string {
  const parts = key.split('-').map(Number);
  const year = parts[0] ?? 1970;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  return dateKey(new Date(year, month - 1, day + days));
}

/**
 * The next day the user can live.
 *
 * A day that was closed in the past — the user was away for a few days —
 * does not make the next day yesterday. The missed days are gone, so the
 * next day is today. A day closed today gives tomorrow.
 */
export function nextDayKey(closedKey: string, todayKey: string): string {
  const next = addDaysKey(closedKey, 1);
  return next < todayKey ? todayKey : next;
}

/**
 * The day the next morning notice belongs to.
 *
 * Before the wake time the next notice is this morning's; after it, the next
 * notice is tomorrow's. The date key is used, not a number of hours, so a
 * clock that moves across a daylight-saving change still lands on the right
 * calendar day.
 *
 * The morning notice says the plan is live. It is only true when the plan
 * for that morning is in the book, so the code has to know which morning the
 * notice is about.
 */
export function nextWakeDateKey(now: Date, wakeTime: string): string {
  const today = dateKey(now);
  const wake = clockToMinutes(wakeTime);
  const minutes = now.getHours() * 60 + now.getMinutes();
  return minutes < wake ? today : addDaysKey(today, 1);
}

/**
 * plan.md 6.2 — the days one planning call covers.
 *
 * One day by default, two when the user asks for a longer plan.
 */
export function dateWindow(start: string, count: number): string[] {
  const length = Math.max(1, Math.min(2, Math.floor(count)));
  return Array.from({ length }, (_, index) => addDaysKey(start, index));
}

/** ISO week key used for weekly caps and the weekly review. */
export function weekKey(date: Date): string {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNumber = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/**
 * The week a day key falls in.
 *
 * The weekly cap belongs to the week the loss happened in, so a missed day
 * is priced in its own week and not in the week the app happened to be open
 * in.
 */
export function weekKeyOf(dayKey: string): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  return weekKey(new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1));
}

/** True when the clock falls inside the quiet hours window (may wrap midnight). */
export function isQuietTime(date: Date, quiet = INTERRUPT_RULES.quietHours): boolean {
  const minutes = date.getHours() * 60 + date.getMinutes();
  const start = clockToMinutes(quiet.start);
  const end = clockToMinutes(quiet.end);
  if (start <= end) return minutes >= start && minutes < end;
  return minutes >= start || minutes < end;
}

/**
 * Elapsed wall time minus the time spent inside quiet hours. Timers pause
 * during quiet hours and sleep (plan.md 7.1).
 *
 * The quiet hours are measured against the span itself. A span that starts at
 * 22:30 and runs to 23:30 crosses into the night, and the half hour that
 * belongs to the night does not count.
 */
export function effectiveElapsedMinutes(
  start: number,
  end: number,
  quiet = INTERRUPT_RULES.quietHours,
): number {
  if (end <= start) return 0;
  return (end - start - quietOverlapMs(start, end, quiet)) / MINUTE_MS;
}

/**
 * The quiet window of one local day.
 *
 * The window may wrap midnight: the quiet hours run from 23:00 to 07:00,
 * which is the end of the next local day. The times are built from the local
 * calendar, so a clock that moves across a daylight-saving change still
 * lands on the right hour.
 */
function quietWindow(
  day: Date,
  quiet = INTERRUPT_RULES.quietHours,
): { from: number; to: number } {
  const start = clockToMinutes(quiet.start);
  const end = clockToMinutes(quiet.end);
  const year = day.getFullYear();
  const month = day.getMonth();
  const date = day.getDate();
  const from = new Date(year, month, date, Math.floor(start / 60), start % 60).getTime();
  // The end of a window that wraps midnight is on the next local day. A
  // window whose ends are the same is empty, which is what `isQuietTime`
  // says as well.
  const to =
    end < start
      ? new Date(year, month, date + 1, Math.floor(end / 60), end % 60).getTime()
      : new Date(year, month, date, Math.floor(end / 60), end % 60).getTime();
  return { from, to };
}

/**
 * How much of a span falls inside the quiet hours.
 *
 * The answer is exact: the span is walked day by day and every window is
 * measured against it. Checking the hour a span happens to start in was the
 * old way, and it was wrong by up to an hour — a window that began at 23:30
 * was treated as awake until half past midnight, and a night that began at
 * 23:00 was counted as awake when the span started at 22:30.
 */
export function quietOverlapMs(
  start: number,
  end: number,
  quiet = INTERRUPT_RULES.quietHours,
): number {
  if (end <= start) return 0;
  let overlap = 0;
  const first = new Date(start);
  // The window that wraps midnight starts on the day before the span's own
  // day, so the walk begins there.
  let day = new Date(first.getFullYear(), first.getMonth(), first.getDate() - 1);
  for (let guard = 0; guard < 400; guard += 1) {
    const window = quietWindow(day, quiet);
    if (window.from >= end) break;
    const from = Math.max(start, window.from);
    const to = Math.min(end, window.to);
    if (to > from) overlap += to - from;
    const year = day.getFullYear();
    const month = day.getMonth();
    const date = day.getDate();
    day = new Date(year, month, date + 1);
  }
  return overlap;
}

/**
 * The parts of a span that are not quiet, in order.
 *
 * The parts never overlap, and the gap between them is always a quiet
 * window that explains itself.
 */
function awakeIntervals(
  start: number,
  end: number,
  quiet = INTERRUPT_RULES.quietHours,
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  if (end <= start) return out;
  const first = new Date(start);
  let day = new Date(first.getFullYear(), first.getMonth(), first.getDate() - 1);
  let cursor = start;
  for (let guard = 0; guard < 400; guard += 1) {
    const window = quietWindow(day, quiet);
    if (window.from >= end) break;
    if (window.to > cursor) {
      if (window.from > cursor) out.push([cursor, Math.min(window.from, end)]);
      cursor = Math.max(cursor, window.to);
    }
    const year = day.getFullYear();
    const month = day.getMonth();
    const date = day.getDate();
    day = new Date(year, month, date + 1);
    if (cursor >= end) break;
  }
  if (cursor < end) out.push([cursor, end]);
  return out;
}

/** The moment of a clock time on a day key. */
function clockOnDay(dayKey: string, clock: string): number {
  const [year, month, day] = dayKey.split('-').map(Number);
  const minutes = clockToMinutes(clock);
  return new Date(
    year ?? 1970,
    (month ?? 1) - 1,
    day ?? 1,
    Math.floor(minutes / 60),
    minutes % 60,
    0,
    0,
  ).getTime();
}

/**
 * When a timer runs out.
 *  - "finish-by" expires at the next occurrence of its clock deadline.
 *  - "start-within" expires after the given number of minutes from opening,
 *    counting only time outside quiet hours.
 *
 * `day` is the day the quest belongs to. A "finish-by" deadline is a clock
 * time on that day: a quest accepted after the deadline is over, and its
 * timer must not run into the next day.
 */
export function computeExpiry(
  quest: Quest,
  now: number,
  quiet = INTERRUPT_RULES.quietHours,
  day?: string,
): number {
  return computeTimerExpiry(quest.timer, now, quiet, day);
}

/**
 * The same rule, asked about a timer rather than a quest.
 *
 * A run may sit on a clock the plan did not write — the two-minute version
 * is one — so the rule takes the timer itself.
 */
export function computeTimerExpiry(
  timer: QuestTimer,
  now: number,
  quiet = INTERRUPT_RULES.quietHours,
  day?: string,
): number {
  if (timer.kind === 'finish-by') {
    if (timer.deadline) {
      if (day) {
        const deadline = clockOnDay(day, timer.deadline);
        return deadline > now ? deadline : now;
      }
      const targetMinutes = clockToMinutes(timer.deadline);
      const candidate = new Date(now);
      candidate.setHours(Math.floor(targetMinutes / 60), targetMinutes % 60, 0, 0);
      if (candidate.getTime() <= now) candidate.setDate(candidate.getDate() + 1);
      return candidate.getTime();
    }
    return now + timer.minutes * MINUTE_MS;
  }
  // start-within: the window counts only outside quiet hours. The window is
  // walked through the awake parts of the day, so a quest accepted inside the
  // quiet hours still gets the full number of minutes once the day starts.
  const horizon = now + (timer.minutes + 24 * 60) * MINUTE_MS;
  let remaining = timer.minutes * MINUTE_MS;
  for (const [from, to] of awakeIntervals(now, horizon, quiet)) {
    const span = to - from;
    if (span <= 0) continue;
    if (span >= remaining) return from + remaining;
    remaining -= span;
  }
  return now + timer.minutes * MINUTE_MS;
}

/**
 * Remaining minutes on a running quest.
 *
 * A "start-within" window pauses during quiet hours, so the time left is the
 * awake time left. A quest accepted at 22:50 has an hour left at three in
 * the morning, not five: the night is not time the user can spend.
 *
 * A "finish-by" quest is a clock moment, and the clock does not pause: the
 * wall time to the deadline is what is left.
 */
export function remainingMinutes(
  runtime: QuestRuntime,
  now: number,
  kind: TimerKind = 'finish-by',
): number {
  if (!runtime.expiresAt) return 0;
  const remainingMs = runtime.expiresAt - now;
  if (remainingMs <= 0) return 0;
  if (kind !== 'start-within') return Math.ceil(remainingMs / MINUTE_MS);
  const awake = remainingMs - quietOverlapMs(now, runtime.expiresAt);
  return Math.max(0, Math.ceil(awake / MINUTE_MS));
}

/**
 * Remaining seconds on a running quest.
 *
 * The same rule as the minutes, one step finer: a "start-within" window
 * pauses during quiet hours, so the time left is the awake time left, and a
 * "finish-by" quest is a clock moment that does not pause.
 *
 * The countdown on the screen is read to the second, so this is what the
 * clock shows. The minutes are the rounded-up number for the words around
 * it; a clock that says "12:00" for a minute and then "11:00" is not a
 * clock.
 */
export function remainingSeconds(
  runtime: QuestRuntime,
  now: number,
  kind: TimerKind = 'finish-by',
): number {
  if (!runtime.expiresAt) return 0;
  const remainingMs = runtime.expiresAt - now;
  if (remainingMs <= 0) return 0;
  if (kind !== 'start-within') return Math.floor(remainingMs / 1000);
  const awake = remainingMs - quietOverlapMs(now, runtime.expiresAt);
  return Math.max(0, Math.floor(awake / 1000));
}

/**
 * What the timer says on the screen. A finish-by quest is about a clock
 * time, not a length: "By 18:00". A start-within quest is about a window:
 * "45 min".
 */
export function questTimerLabel(quest: Quest): string {
  if (quest.timer.kind === 'finish-by' && quest.timer.deadline) return `By ${quest.timer.deadline}`;
  return `${quest.timer.minutes} min`;
}

/**
 * How much of the quest's window is gone. The window is measured from the
 * moment the quest was accepted, so a finish-by quest fills the ring between
 * the acceptance and the deadline instead of standing still.
 *
 * A "start-within" window is measured in awake time on both sides, so the
 * ring does not fill while the user sleeps, and the number of minutes the
 * quest promised is the number the ring measures.
 */
export function questProgress(runtime: QuestRuntime, quest: Quest, now: number): number {
  if (!runtime.expiresAt) return 0;
  const accepted = runtime.acceptedAt ?? now;
  const total = runtime.expiresAt - accepted;
  if (total <= 0) return 0;
  // The run carries the kind of the clock it is on. The two-minute version
  // runs on its own window, not on the clock the plan wrote.
  const kind = runtime.timerKind ?? quest.timer.kind;
  if (kind !== 'start-within') {
    const left = runtime.expiresAt - now;
    const fraction = 1 - left / total;
    if (!Number.isFinite(fraction)) return 0;
    return Math.max(0, Math.min(1, fraction));
  }
  const awakeTotal = total - quietOverlapMs(accepted, runtime.expiresAt);
  if (awakeTotal <= 0) return 0;
  const left = runtime.expiresAt - now;
  const awakeLeft = left - quietOverlapMs(now, runtime.expiresAt);
  const fraction = 1 - awakeLeft / awakeTotal;
  if (!Number.isFinite(fraction)) return 0;
  return Math.max(0, Math.min(1, fraction));
}

/** Has the quest run out of time? */
export function isExpired(runtime: QuestRuntime, now: number): boolean {
  if (runtime.state === 'declined' || runtime.state === 'expired') return true;
  return pastDeadline(runtime, now);
}

/**
 * Has the quest's own clock run out?
 *
 * plan.md 7.1 — a quest that runs out of time enters the expired state.
 * The question is about the clock alone, so a quest that is already
 * finished or already closed is not late: it is over.
 */
export function pastDeadline(runtime: QuestRuntime, now: number): boolean {
  if (runtime.state === 'completed' || runtime.state === 'partial') return false;
  if (runtime.state === 'declined' || runtime.state === 'expired') return false;
  if (runtime.expiresAt === undefined) return false;
  return now >= runtime.expiresAt;
}

/** Format seconds as "M:SS" with a fixed width slot so it does not jitter. */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * The wall clock of the day: "21:00".
 *
 * The local calendar is the only clock the user reads. Every date in the app
 * is a local one, so this is a local time too.
 */
export function formatTimeOfDay(at: number): string {
  const date = new Date(at);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** Whole days between two date keys. */
export function daysBetween(fromKey: string, toKey: string): number {
  const from = new Date(`${fromKey}T00:00:00`);
  const to = new Date(`${toKey}T00:00:00`);
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}

/** Add days to a date key. */
export function addDays(key: string, days: number): string {
  const date = new Date(`${key}T00:00:00`);
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

/** The list of dates between two keys, inclusive. */
export function dateRange(fromKey: string, toKey: string): string[] {
  const out: string[] = [];
  let cursor = fromKey;
  let guard = 0;
  while (cursor <= toKey && guard < 1000) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return out;
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * A date key as the user would say it: "Jan 5". The year is added only when
 * it is not the current one, so a recent day stays short.
 */
export function formatDayKey(key: string, now: Date = new Date()): string {
  const date = new Date(`${key}T00:00:00`);
  if (Number.isNaN(date.getTime())) return key;
  const month = MONTH_NAMES[date.getMonth()] ?? '';
  const label = `${month} ${date.getDate()}`;
  if (date.getFullYear() !== now.getFullYear()) return `${label}, ${date.getFullYear()}`;
  return label;
}
