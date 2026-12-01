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
 */

import type { ContingencyCondition, SealedEvent } from '../engine/types';

/** The line that opens an interrupt, when the plan did not write one. */
export function deriveSystemLine(event: SealedEvent | undefined): string {
  const condition = event?.condition;
  if (!condition) return 'This is the moment.';

  switch (condition.type) {
    case 'scroll-minutes-after':
      // The one the design guide names.
      return `You have been scrolling for ${condition.minutes} minutes.`;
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
 * The line the takeover opens with.
 *
 * The plan's own line wins. It is trimmed and capped so a long line does
 * not break the takeover.
 */
export function systemLineFor(event: SealedEvent | undefined): string {
  const authored = event?.systemLine?.trim();
  if (authored) return authored.length > 160 ? `${authored.slice(0, 157)}…` : authored;
  return deriveSystemLine(event);
}

/** The condition, in one word, for the event log. */
export function conditionLabel(condition: ContingencyCondition | undefined): string {
  if (!condition) return 'window';
  return condition.type;
}
