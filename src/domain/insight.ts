/**
 * THE SYSTEM — the insight at the close of the day.
 *
 * Source of truth: docs/plan.md 5.2 and 9.1 ("insight line on close") and
 * docs/design.md 15.5 ("The insight line in body-l, if the System has
 * one") and 16.4 ("numbers over adjectives ... use real data from the
 * user's life").
 *
 * The tally on the screen already says how many floors were cleared. A
 * line that says it again is a label that restates what the content says
 * (design.md 16.6), so the insight has to be a fact the tally does not
 * carry: when the user actually does the work.
 *
 * plan.md's own example is "Best focus window this week: 7 to 9am." The
 * hours are the phone's hours, not the model's guess: the completion
 * times are in the world, and the window is counted from them.
 */

import type { DayDigest } from '../engine/types';

/** How many days the window is read over. */
export const INSIGHT_DAYS = 7;

/**
 * The hours a piece of work gets done in.
 *
 * The window covers two hours, from `start` up to `end`. It may wrap past
 * midnight: a window that opens at eleven at night closes at one in the
 * morning.
 */
export interface FocusWindow {
  /** The hour the window opens, 0 to 23. */
  start: number;
  /** The hour the window closes, 0 to 23. */
  end: number;
  /** How many quests were cleared inside it. */
  count: number;
}

/**
 * Every two-hour window of the day, with what was cleared inside it.
 *
 * The hours are counted in the phone's own time zone, so the window is
 * the hour the user lives in and not the hour the phone was set to.
 */
export function focusWindows(times: number[]): FocusWindow[] {
  const buckets = new Array<number>(24).fill(0);
  for (const time of times) {
    const hour = new Date(time).getHours();
    buckets[hour] = (buckets[hour] ?? 0) + 1;
  }
  const windows: FocusWindow[] = [];
  for (let start = 0; start < 24; start += 1) {
    const end = (start + 2) % 24;
    windows.push({ start, end, count: (buckets[start] ?? 0) + (buckets[(start + 1) % 24] ?? 0) });
  }
  return windows;
}

/**
 * The window the user does their work in.
 *
 * One quest is not a window, so a day with a single completion says
 * nothing: the line would be a number dressed up as a fact.
 */
export function bestFocusWindow(times: number[]): FocusWindow | undefined {
  let best: FocusWindow | undefined;
  for (const window of focusWindows(times)) {
    if (window.count < 2) continue;
    if (!best || window.count > best.count) best = window;
  }
  return best;
}

/** The hour in the words a person says: "7am", "12pm". */
export function hourLabel(hour: number): string {
  const normalised = ((hour % 24) + 24) % 24;
  const twelve = normalised % 12 === 0 ? 12 : normalised % 12;
  return `${twelve}${normalised < 12 ? 'am' : 'pm'}`;
}

/** The window in words: "7 to 9am". */
export function focusWindowLine(window: FocusWindow): string {
  const start = window.start % 12 === 0 ? 12 : window.start % 12;
  return `${start} to ${hourLabel(window.end)}`;
}

/**
 * The insight for the day that is closing.
 *
 * The day being closed is counted with the days before it, so the line
 * says something about the week and not only about today. The days are
 * the last closed ones: a day the user missed has nothing in it to count.
 */
export function closeInsight(history: DayDigest[], times: number[]): string | undefined {
  const closed = history.slice(-(INSIGHT_DAYS - 1));
  const all = [
    ...times,
    ...closed.flatMap((digest) =>
      digest.quests
        .map((quest) => quest.completedAt)
        .filter((at): at is number => typeof at === 'number'),
    ),
  ];
  const window = bestFocusWindow(all);
  if (!window) return undefined;
  return `Best focus window this week: ${focusWindowLine(window)}.`;
}
