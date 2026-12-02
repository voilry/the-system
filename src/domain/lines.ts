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

import type { ContingencyCondition, SealedEvent } from '../engine/types';
import type { UsageFacts } from '../engine/world';

/** The line that opens an interrupt, when the plan did not write one. */
export function deriveSystemLine(event: SealedEvent | undefined, facts?: UsageFacts): string {
  const condition = event?.condition;
  if (!condition) return 'This is the moment.';

  switch (condition.type) {
    case 'scroll-minutes-after': {
      // The real number, when the phone knows it.
      const minutes = facts?.scrollMinutes ?? condition.minutes;
      return `You have been scrolling for ${minutes} minutes.`;
    }
    case 'idle-minutes-after': {
      const minutes = facts?.idleMinutes ?? condition.minutes;
      return `You have been idle for ${minutes} minutes.`;
    }
    case 'completion-count':
      return `${condition.count} floors are down.`;
    case 'quest-completed':
      return 'One floor is down.';
    case 'all-quests-done-by':
      return 'The day is done.';
    case 'streak-at-least':
      return `${condition.days} days in a row.`;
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
