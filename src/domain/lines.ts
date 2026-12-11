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

/**
 * Why the day is a fallback, in one line.
 *
 * design.md 16.11 — say what happened and what is being done about it. No
 * placeholder tone, no apology.
 *
 * The three reasons are the three ways a night fails, and they are different
 * facts: a model that could not be reached, an answer that did not fit the
 * day, and a budget that would not pay for the call. A user who knows which
 * one it was can do something about it — wait for the month to turn over, or
 * change the endpoint, or do nothing at all.
 *
 * A day that is not a fallback has no line.
 */
export function fallbackLine(plan: Plan, modelReady: boolean): string | undefined {
  if (!plan.fallback) return undefined;
  if (!modelReady) return 'No model set up. A starter day runs today.';
  if (plan.fallbackReason === 'budget') {
    return "The model's budget is spent. Using a lighter version.";
  }
  if (plan.fallbackReason === 'unreachable') {
    return "Couldn't reach the model. Using a lighter version.";
  }
  if (plan.fallbackReason === 'invalid') {
    return "Couldn't plan the day. Using a lighter version.";
  }
  // The night worked and this day was not in it: the model wrote the other
  // day of a two-day answer and left this one out.
  return 'The System did not write this day. A starter day runs today.';
}

/**
 * The line that opens an interrupt, when the plan did not write one.
 *
 * The line names what actually happened. A completion is called a floor when
 * the day holds nothing but floors, and a quest otherwise: the day's own
 * quests sit beside the floors of its dungeon, and a line that calls a
 * standalone quest a floor is a line that is wrong.
 */
export function deriveSystemLine(
  event: SealedEvent | undefined,
  facts?: UsageFacts,
  plan?: Plan,
): string {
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
      return dayIsAllFloors(plan)
        ? `${countNoun(condition.count, 'floor')} ${verbFor(condition.count)} down.`
        : `${countNoun(condition.count, 'quest')} ${verbFor(condition.count)} done.`;
    case 'quest-completed':
      return questIsFloor(plan, condition.questId)
        ? `${countNoun(1, 'floor')} ${verbFor(1)} down.`
        : `${countNoun(1, 'quest')} ${verbFor(1)} done.`;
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
 * Is the quest the condition names a floor of a dungeon?
 *
 * The plan knows: a floor carries the id of the dungeon it belongs to.
 */
function questIsFloor(plan: Plan | undefined, questId: string): boolean {
  if (!plan) return false;
  const quest = planQuestsOf(plan).find((entry) => entry.id === questId);
  return quest?.floorId !== undefined;
}

/**
 * Is the day nothing but a dungeon?
 *
 * A day that is a dungeon and a handful of quests is both, and a completion
 * in it may be either. The line then says "quest", which is true either way.
 */
function dayIsAllFloors(plan: Plan | undefined): boolean {
  if (!plan) return false;
  return plan.quests.length === 0 && plan.dungeons.some((dungeon) => dungeon.floors.length > 0);
}

/** Every quest the plan names, visible or sealed. */
function planQuestsOf(plan: Plan): Array<{ id: string; floorId?: string }> {
  return [
    ...plan.dungeons.flatMap((dungeon) => dungeon.floors),
    ...plan.quests,
    ...plan.sealed.flatMap((event) => (event.quest ? [event.quest] : [])),
  ];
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
 * The plan is read so the line can name what was done: a floor of the day's
 * dungeon and a standalone quest are not the same thing.
 *
 * The line is trimmed and capped so a long line does not break the
 * takeover.
 */
export function systemLineFor(
  event: SealedEvent | undefined,
  facts?: UsageFacts,
  plan?: Plan,
): string {
  if (isUsageCondition(event?.condition) && facts) {
    return deriveSystemLine(event, facts, plan);
  }
  const authored = event?.systemLine?.trim();
  if (authored) return authored.length > 160 ? `${authored.slice(0, 157)}…` : authored;
  return deriveSystemLine(event, facts, plan);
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
        return `The dungeon opens once ${countNoun(condition.count, 'floor')} ${verbFor(condition.count)} down.`;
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
