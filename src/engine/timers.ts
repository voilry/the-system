/**
 * THE SYSTEM — timers.
 *
 * Source of truth: docs/plan.md 7.1 (timers: two types, bounds, quiet hours,
 * sleep), 5.4 (uncompleted-day notification), 7.3 (quiet hours).
 *
 * Pure time arithmetic. The caller supplies the clock.
 */

import { INTERRUPT_RULES } from './budgets';
import type { Quest, QuestRuntime } from './types';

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
 */
export function effectiveElapsedMinutes(
  start: number,
  end: number,
  quiet = INTERRUPT_RULES.quietHours,
): number {
  if (end <= start) return 0;
  let total = 0;
  const cursor = new Date(start);
  while (cursor.getTime() < end) {
    const next = Math.min(end, cursor.getTime() + HOUR_MS);
    if (!isQuietTime(cursor, quiet)) {
      total += (next - cursor.getTime()) / MINUTE_MS;
    }
    cursor.setTime(next);
  }
  return total;
}

/**
 * When a quest timer runs out.
 *  - "finish-by" expires at the next occurrence of its clock deadline.
 *  - "start-within" expires after the given number of minutes from opening,
 *    counting only time outside quiet hours.
 */
export function computeExpiry(
  quest: Quest,
  now: number,
  quiet = INTERRUPT_RULES.quietHours,
): number {
  if (quest.timer.kind === 'finish-by') {
    if (quest.timer.deadline) {
      const targetMinutes = clockToMinutes(quest.timer.deadline);
      const candidate = new Date(now);
      candidate.setHours(Math.floor(targetMinutes / 60), targetMinutes % 60, 0, 0);
      if (candidate.getTime() <= now) candidate.setDate(candidate.getDate() + 1);
      return candidate.getTime();
    }
    return now + quest.timer.minutes * MINUTE_MS;
  }
  // start-within: the window counts only outside quiet hours.
  let remaining = quest.timer.minutes;
  let cursor = now;
  while (remaining > 0) {
    if (!isQuietTime(new Date(cursor), quiet)) {
      const minutesInHour = Math.min(remaining, 60 - (new Date(cursor).getMinutes() % 60));
      cursor += minutesInHour * MINUTE_MS;
      remaining -= minutesInHour;
    } else {
      cursor += HOUR_MS;
    }
  }
  return cursor;
}

/** Remaining minutes on a running quest. */
export function remainingMinutes(runtime: QuestRuntime, now: number): number {
  if (!runtime.expiresAt) return 0;
  const remainingMs = runtime.expiresAt - now;
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / MINUTE_MS);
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
 */
export function questProgress(runtime: QuestRuntime, quest: Quest, now: number): number {
  if (!runtime.expiresAt) return 0;
  const total = runtime.acceptedAt
    ? runtime.expiresAt - runtime.acceptedAt
    : quest.timer.minutes * MINUTE_MS;
  if (total <= 0) return 0;
  const left = runtime.expiresAt - now;
  const fraction = 1 - left / total;
  if (!Number.isFinite(fraction)) return 0;
  return Math.max(0, Math.min(1, fraction));
}

/** Has the quest run out of time? */
export function isExpired(runtime: QuestRuntime, now: number): boolean {
  if (runtime.state === 'completed' || runtime.state === 'partial') return false;
  if (runtime.state === 'declined' || runtime.state === 'expired') return true;
  if (!runtime.expiresAt) return false;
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
