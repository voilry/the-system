/**
 * THE SYSTEM — state machines.
 *
 * Source of truth: docs/plan.md 7.1 (quest states), 7.2 (dungeon states),
 * 5.3 (day states), 14.2 (states owned by code; the AI reads, it does not set).
 *
 * Pure transition tables. Illegal transitions are reported, never silently
 * applied.
 */

import type { DayState, DungeonState, PlanState, QuestState } from './types';

/* ------------------------------------------------------------------ *
 * Quests
 * ------------------------------------------------------------------ */

export const QUEST_TRANSITIONS: Record<QuestState, readonly QuestState[]> = {
  offered: ['accepted', 'declined', 'expired', 'rerolled'],
  accepted: ['in-progress', 'completed', 'partial', 'declined', 'expired', 'rerolled'],
  'in-progress': ['completed', 'partial', 'declined', 'expired'],
  completed: [],
  partial: [],
  declined: [],
  expired: [],
  rerolled: [],
};

export function canTransitionQuest(from: QuestState, to: QuestState): boolean {
  return QUEST_TRANSITIONS[from].includes(to);
}

export function transitionQuest(
  from: QuestState,
  to: QuestState,
): { ok: true; state: QuestState } | { ok: false; state: QuestState; error: string } {
  if (from === to) return { ok: true, state: from };
  if (!canTransitionQuest(from, to)) {
    return { ok: false, state: from, error: `Cannot move a quest from ${from} to ${to}` };
  }
  return { ok: true, state: to };
}

/* ------------------------------------------------------------------ *
 * Dungeons
 * ------------------------------------------------------------------ */

export const DUNGEON_TRANSITIONS: Record<DungeonState, readonly DungeonState[]> = {
  locked: ['discovered'],
  discovered: ['open', 'abandoned'],
  open: ['entered', 'collapsed', 'abandoned'],
  entered: ['floor-cleared', 'boss', 'collapsed', 'abandoned'],
  'floor-cleared': ['entered', 'boss', 'cleared', 'collapsed', 'abandoned'],
  boss: ['cleared', 'collapsed'],
  cleared: [],
  collapsed: ['open'],
  abandoned: [],
};

export function canTransitionDungeon(from: DungeonState, to: DungeonState): boolean {
  return DUNGEON_TRANSITIONS[from].includes(to);
}

export function transitionDungeon(
  from: DungeonState,
  to: DungeonState,
): { ok: true; state: DungeonState } | { ok: false; state: DungeonState; error: string } {
  if (from === to) return { ok: true, state: from };
  if (!canTransitionDungeon(from, to)) {
    return { ok: false, state: from, error: `Cannot move a dungeon from ${from} to ${to}` };
  }
  return { ok: true, state: to };
}

/* ------------------------------------------------------------------ *
 * Days
 * ------------------------------------------------------------------ */

export const DAY_TRANSITIONS: Record<DayState, readonly DayState[]> = {
  planned: ['active', 'missed'],
  active: ['closed', 'missed'],
  closed: [],
  missed: [],
};

export function canTransitionDay(from: DayState, to: DayState): boolean {
  return DAY_TRANSITIONS[from].includes(to);
}

export function transitionDay(
  from: DayState,
  to: DayState,
): { ok: true; state: DayState } | { ok: false; state: DayState; error: string } {
  if (from === to) return { ok: true, state: from };
  if (!canTransitionDay(from, to)) {
    return { ok: false, state: from, error: `Cannot move a day from ${from} to ${to}` };
  }
  return { ok: true, state: to };
}

/* ------------------------------------------------------------------ *
 * Plans
 * ------------------------------------------------------------------ */

export const PLAN_TRANSITIONS: Record<PlanState, readonly PlanState[]> = {
  drafting: ['validated'],
  validated: ['active', 'drafting'],
  active: ['amended', 'closed'],
  amended: ['active', 'closed'],
  closed: ['reviewed'],
  reviewed: [],
};

export function canTransitionPlan(from: PlanState, to: PlanState): boolean {
  return PLAN_TRANSITIONS[from].includes(to);
}

export function transitionPlan(
  from: PlanState,
  to: PlanState,
): { ok: true; state: PlanState } | { ok: false; state: PlanState; error: string } {
  if (from === to) return { ok: true, state: from };
  if (!canTransitionPlan(from, to)) {
    return { ok: false, state: from, error: `Cannot move a plan from ${from} to ${to}` };
  }
  return { ok: true, state: to };
}

/* ------------------------------------------------------------------ *
 * Derived status helpers used by the UI
 * ------------------------------------------------------------------ */

export function isQuestLive(state: QuestState): boolean {
  return state === 'accepted' || state === 'in-progress';
}

export function isQuestDone(state: QuestState): boolean {
  return state === 'completed' || state === 'partial';
}

export function isQuestFailed(state: QuestState): boolean {
  return state === 'declined' || state === 'expired';
}
