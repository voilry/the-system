/**
 * THE SYSTEM — the System's lines.
 *
 * Source of truth: docs/design.md 15.4 (the interrupt opens with "The
 * System line in display-l, centered, one or two short sentences — 'You've
 * been scrolling for 47 minutes.'") and section 16 (numbers over
 * adjectives, real data from the user's life, no placeholder tone).
 *
 * The plan writes the line when it wants to. When it does not, code derives
 * one from the condition that fired the event, so the line always carries a
 * fact about what just happened and never says nothing.
 *
 * When the condition is about the user's usage, code owns the number. The
 * plan wrote the threshold; the phone knows the truth. "You have been
 * scrolling for 47 minutes" has to be 47, not the number the plan hoped
 * for.
 */

import type { ContingencyCondition, Dungeon, Plan, SealedEvent } from '../engine/types';
import { countNoun, verbFor } from '../engine/copy';
import { clockToMinutes, minutesOfDay } from '../engine/timers';
import type { UsageFacts } from '../engine/world';

/**
 * The shape of the day, in one line.
 *
 * design.md 11 — the line changes with the state: "Three floors today."
 * A day is a dungeon or it is a handful of quests, and the line names the
 * one it is. The count is the day's own floors and quests: a sealed quest
 * is invisible until it fires (design.md 15.2), so it is never in the
 * number, and the count is never the number of things that happened to be
 * on the stage.
 */
export function dayShapeLine(plan: Plan): string {
  const floors = plan.dungeons.flatMap((dungeon) => dungeon.floors).length;
  const quests = plan.quests.length;
  if (floors > 0 && quests > 0) {
    return `${countNoun(floors, 'floor')} and ${countNoun(quests, 'quest')} today.`;
  }
  if (floors > 0) return `${countNoun(floors, 'floor')} today.`;
  return `${countNoun(quests, 'quest')} today.`;
}

/** The line that opens an interrupt, when the plan did not write one. */
export function deriveSystemLine(event: SealedEvent | undefined, facts?: UsageFacts): string {
  const condition = event?.condition;
  if (!condition) return 'This is the moment.';

  switch (condition.type) {
    case 'scroll-minutes-after': {
      // The real number, when the phone knows it.
      const minutes = facts?.scrollMinutes ?? condition.minutes;
      return `You have been scrolling for ${countNoun(minutes, 'minute')}.`;
    }
    case 'idle-minutes-after': {
      const minutes = facts?.idleMinutes ?? condition.minutes;
      return `You have been idle for ${countNoun(minutes, 'minute')}.`;
    }
    case 'completion-count':
      return `${countNoun(condition.count, 'floor')} ${verbFor(condition.count)} down.`;
    case 'quest-completed':
      return `${countNoun(1, 'floor')} ${verbFor(1)} down.`;
    case 'all-quests-done-by':
      return 'The day is done.';
    case 'streak-at-least':
      return `${countNoun(condition.days, 'day')} in a row.`;
    case 'time-after':
      return `It is past ${condition.time}.`;
    case 'time-before':
      return `It is close to ${condition.time}.`;
    case 'always':
    default:
      return 'This is the moment.';
  }
}

/**
 * Does the condition carry a number the phone knows and the plan only
 * guessed?
 */
function isUsageCondition(condition: ContingencyCondition | undefined): boolean {
  return condition?.type === 'scroll-minutes-after' || condition?.type === 'idle-minutes-after';
}

/**
 * The line the takeover opens with.
 *
 * The plan's own line wins, except when the condition is about the user's
 * usage and the phone knows the real number: then the number is the fact
 * and the line is written from it.
 *
 * The line is trimmed and capped so a long line does not break the
 * takeover.
 */
export function systemLineFor(event: SealedEvent | undefined, facts?: UsageFacts): string {
  if (isUsageCondition(event?.condition) && facts) {
    return deriveSystemLine(event, facts);
  }
  const authored = event?.systemLine?.trim();
  if (authored) return authored.length > 160 ? `${authored.slice(0, 157)}…` : authored;
  return deriveSystemLine(event, facts);
}

/** The condition, in one word, for the event log. */
export function conditionLabel(condition: ContingencyCondition | undefined): string {
  if (!condition) return 'window';
  return condition.type;
}

/**
 * Why the dungeon is shut.
 *
 * 'window' means the dungeon is not open at this hour. 'condition' means the
 * moment it waits for has not come.
 */
export type DungeonWaitReason = 'window' | 'condition';

/**
 * The line that says why the dungeon is shut.
 *
 * The user is told the fact and not the mechanism: the dungeon opens at six,
 * or the dungeon opens after a quest of the day is cleared. A floor with a
 * lock on it and no reason is a dead end.
 */
export function dungeonGateLine(
  dungeon: Dungeon | undefined,
  reason: DungeonWaitReason | undefined,
  now: number,
): string | undefined {
  if (!dungeon || !reason) return undefined;

  if (reason === 'condition') {
    const condition = dungeon.entryCondition;
    if (!condition) return undefined;
    switch (condition.type) {
      case 'time-after':
        return `The dungeon opens after ${condition.time}.`;
      case 'time-before':
        return `The dungeon opens before ${condition.time}.`;
      case 'streak-at-least':
        return `The dungeon opens after ${countNoun(condition.days, 'day')} in a row.`;
      case 'completion-count':
        return `The dungeon opens after ${countNoun(condition.count, 'floor')} ${verbFor(condition.count)} down.`;
      case 'quest-completed':
        return 'The dungeon opens when a quest of the day is cleared.';
      case 'all-quests-done-by':
        return `The dungeon opens when the day is done by ${condition.time}.`;
      case 'scroll-minutes-after':
        return `The dungeon opens after ${countNoun(condition.minutes, 'minute')} of scrolling.`;
      case 'idle-minutes-after':
        return `The dungeon opens after ${countNoun(condition.minutes, 'minute')} of quiet.`;
      case 'always':
      default:
        return undefined;
    }
  }

  const start = clockToMinutes(dungeon.window.start);
  const end = clockToMinutes(dungeon.window.end);
  const current = minutesOfDay(now);
  if (start <= end && current > end) return `The dungeon shut at ${dungeon.window.end}.`;
  return `The dungeon opens at ${dungeon.window.start}.`;
}
