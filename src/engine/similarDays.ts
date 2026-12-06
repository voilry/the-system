/**
 * THE SYSTEM — similar past days.
 *
 * Source of truth: docs/plan.md 6.3 step 2 ("...retrieve the few most
 * relevant past notes and similar past days") and 17.6 ("Similar past days
 * as evidence, to sharpen prediction versus actual").
 *
 * The days that look like the day in question. A user who cleared a run
 * before work has done it before, and the day that says so is worth more to
 * the planner than the average of the last fortnight.
 *
 * Pure: the digests go in, the evidence comes out.
 */

import type { DayDigest, DayType } from './types';
import { jaccardSimilarity } from './validator';

/** One past day, and what happened in it. */
export interface SimilarDay {
  date: string;
  focus: string;
  dayType: DayType;
  focusNeed: string;
  /** How many quests the day cleared. */
  done: number;
  /** How many the user dropped. */
  dropped: number;
  /** The mood the user tapped, when they tapped one. */
  mood?: string;
  /** What the user wrote, when they wrote something. */
  note?: string;
}

/**
 * How close two days have to be before one is evidence for the other.
 *
 * The floor is low on purpose: a day that shares the need and one word of
 * the focus is evidence, and the planner is told what the day was and what
 * came of it, so it can judge the evidence itself. A day that shares
 * nothing is not evidence, and a list of days that share nothing is noise
 * the model has to read past.
 */
const SIMILARITY_FLOOR = 0.18;

/** How many days the prompt carries. */
export const SIMILAR_DAY_LIMIT = 2;

/**
 * How much the weight of the need counts for.
 *
 * The need is what the day was for. Two days that served the same need are
 * the same kind of day, whatever else they had in them.
 */
const NEED_WEIGHT = 0.25;

/** How much the kind of day counts for. */
const TYPE_WEIGHT = 0.1;

/**
 * How similar two days are.
 *
 * The words of the day are the bulk of it: the focus and the titles of the
 * quests. The need and the kind of day are the rest, and they are there
 * because two days can serve the same need with completely different words
 * and still be the same day for this user.
 */
function daySimilarity(a: DayDigest, b: DayDigest): number {
  const textA = `${a.focus} ${a.quests.map((quest) => quest.title).join(' ')}`;
  const textB = `${b.focus} ${b.quests.map((quest) => quest.title).join(' ')}`;
  const words = jaccardSimilarity(textA, textB);
  const need = a.focusNeed && a.focusNeed === b.focusNeed ? NEED_WEIGHT : 0;
  const type = a.dayType === b.dayType ? TYPE_WEIGHT : 0;
  return words + need + type;
}

/**
 * The past days that look like the reference day.
 *
 * The reference is the day that just closed. The day being planned is not
 * known yet, so the last day is what the planner knows the shape of, and
 * the days that resemble it are the evidence about what this user does on
 * a day like this one.
 *
 * The newest of two equally similar days wins: the recent form is the one
 * the planner should copy.
 */
export function similarDays(
  history: DayDigest[],
  reference: DayDigest | undefined,
  topK = SIMILAR_DAY_LIMIT,
): SimilarDay[] {
  if (!reference) return [];
  const limit = Math.max(1, Math.min(5, Math.floor(topK) || 1));

  return history
    .filter((day) => day.date !== reference.date)
    .map((day) => ({ day, score: daySimilarity(day, reference) }))
    .filter((entry) => entry.score >= SIMILARITY_FLOOR)
    .sort((a, b) => b.score - a.score || b.day.date.localeCompare(a.day.date))
    .slice(0, limit)
    .map(({ day }) => ({
      date: day.date,
      focus: day.focus,
      dayType: day.dayType,
      focusNeed: day.focusNeed,
      done: day.quests.filter((quest) => quest.state === 'completed' || quest.state === 'partial')
        .length,
      dropped: day.quests.filter(
        (quest) => quest.state === 'declined' || quest.state === 'expired',
      ).length,
      ...(day.debrief?.mood ? { mood: day.debrief.mood } : {}),
      ...(day.debrief?.note ? { note: day.debrief.note } : {}),
    }));
}

/**
 * The similar days, as the lines the prompt carries.
 *
 * The line says what the day was and what came of it. The model is the one
 * that decides what it means, so the line gives it the facts and not the
 * conclusion.
 */
export function similarDayLines(days: SimilarDay[]): string[] {
  return days.map((day) => {
    const parts = [
      `${day.date} · ${day.dayType} · ${day.focus}`,
      `done ${day.done}, dropped ${day.dropped}`,
    ];
    if (day.mood) parts.push(`mood ${day.mood}`);
    if (day.note) parts.push(`the user wrote "${day.note}"`);
    return `- ${parts.join(' · ')}`;
  });
}
