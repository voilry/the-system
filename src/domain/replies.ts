/**
 * THE SYSTEM — the reply lines.
 *
 * Source of truth: docs/plan.md 7.6 ("Replies on quest completion are
 * pre-written by the nightly plan: variants for on-time, late, partial,
 * streak, personal best and dodged. Code picks the matching one. It costs
 * nothing at runtime but feels personal.").
 *
 * The AI writes six lines for every quest. Code decides which one the user
 * sees. The choice is a pure function of the world, so the same moment
 * always produces the same words.
 */

import type { Plan, Quest, QuestRuntime, ReplyLineSet } from '../engine/types';
import type { WorldState } from '../engine/world';
import { MODE_RULES } from '../engine/budgets';

/** The six moments a quest can end in. */
export type ReplyMoment =
  | 'onTime'
  | 'late'
  | 'partial'
  | 'streak'
  | 'personalBest'
  | 'dodged';

export interface ReplyContext {
  /** The runtime of the quest, if it has one. */
  runtime?: QuestRuntime;
  /** The plan the quest belongs to. */
  plan?: Plan;
  /** The quest itself. */
  quest?: Quest;
  /** The world, for the streak and the best time. */
  state?: WorldState;
  /** The moment that just happened. */
  moment: ReplyMoment;
}

/**
 * The fastest a quest of this kind was ever cleared, in milliseconds.
 *
 * The personal best is about the same kind of work, not the same quest id:
 * a plan writes new quest ids every night, so the id never repeats. The
 * title is what repeats.
 */
export function personalBestMs(state: WorldState | undefined, quest: Quest | undefined): number | undefined {
  if (!state || !quest) return undefined;
  let best: number | undefined;
  for (const digest of state.history) {
    for (const entry of digest.quests) {
      if (entry.title !== quest.title) continue;
      if (entry.state !== 'completed') continue;
      if (entry.startedAt === undefined || entry.completedAt === undefined) continue;
      const took = entry.completedAt - entry.startedAt;
      if (took <= 0) continue;
      if (best === undefined || took < best) best = took;
    }
  }
  return best;
}

/**
 * The line the System says.
 *
 * The order matters: the specific moments win over the general ones. A
 * quest cleared faster than ever is a personal best first and a streak
 * second — the bigger news is the bigger news.
 */
export function replyLine(context: ReplyContext): string | undefined {
  const { quest, plan, runtime, state, moment } = context;
  if (!quest) return undefined;
  const lines: ReplyLineSet | undefined = plan?.replyLines[quest.id];
  if (!lines) return undefined;

  if (moment === 'dodged') {
    // plan.md 8 — Standard notes a dodge; Hard and No Mercy call it out.
    // The mode owns whether the System rubs it in, so the line is written
    // but not spoken when the mode only notes it.
    if (state && !MODE_RULES[state.profile.mode].callsOutDodges) return undefined;
    return lines.dodged;
  }

  if (moment === 'partial') return lines.partial;

  if (moment === 'late') return lines.late;

  // A personal best beats the streak, and the streak beats the plain line.
  if (moment === 'onTime' || moment === 'streak' || moment === 'personalBest') {
    if (runtime?.startedAt !== undefined && runtime.completedAt !== undefined) {
      const took = runtime.completedAt - runtime.startedAt;
      const best = personalBestMs(state, quest);
      // The first clear of a kind has no best to beat, so it is not a
      // personal best — there is nothing to have beaten.
      if (best !== undefined && took > 0 && took < best) return lines.personalBest;
    }
    if (state && state.economy.streak > 1) return lines.streak;
    return lines.onTime;
  }

  return lines.onTime;
}

/**
 * The moment a quest ended in, from the world.
 *
 * The engine decides, not the screen: the same state always yields the
 * same line. A quest that has not ended has no line yet, so the answer is
 * nothing.
 *
 * The moment is a property of the world, not of the clock: a quest that was
 * cleared on time stays on time, however long after the fact it is asked
 * about. The comparison is between the two moments the world recorded — the
 * one the quest ended and the one the clock ran out.
 */
export function replyMomentFor(
  state: WorldState,
  runtime: QuestRuntime | undefined,
): ReplyMoment | undefined {
  if (!runtime) return undefined;
  // A quest that was put down on purpose is a dodge. A quest that ran out of
  // time is late: the user did not dodge it, and the mode must not call it
  // out as one.
  if (runtime.state === 'declined') return 'dodged';
  if (runtime.state === 'expired') return 'late';
  if (runtime.state === 'partial') return 'partial';
  if (runtime.state !== 'completed') return undefined;
  // Late means it was cleared after the clock ran out. The expiry is the
  // deadline the plan asked for.
  if (
    runtime.expiresAt !== undefined &&
    runtime.completedAt !== undefined &&
    runtime.completedAt > runtime.expiresAt
  ) {
    return 'late';
  }
  if (state.economy.streak > 1) return 'streak';
  return 'onTime';
}
