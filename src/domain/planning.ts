/**
 * THE SYSTEM — the planning guards.
 *
 * Source of truth: docs/plan.md 6.2 (one or two days per plan), 6.4 (the
 * mid-day wake, inside a budget), 5.2 (the day is the unit of truth) and 14.3
 * (the day keeps a ledger of what it has spent).
 *
 * The store asks the model for a plan, and it asks the model to rewrite the
 * day. Both questions have answers that depend on the world: a day that
 * already has a plan does not need another one, a day that is gone cannot be
 * planned, an earlier day that is still open has to be settled first, and a
 * day that has spent its wakes is not rewritten again.
 *
 * These answers used to live inside the store, where nothing could hold them
 * and the engine could not be compared with them. They live here now: pure,
 * so a test can ask them, and in one place, so the screen and the engine
 * cannot drift apart.
 */

import { PLAN_LIMITS } from '../engine/budgets';
import { dateKey, dateWindow } from '../engine/timers';
import { budgetUsed, dayBudgetLeft, type WorldState } from '../engine/world';
import { staleOpenDate } from './selectors';

/**
 * The answer to "may this call go ahead?".
 *
 * The reason is written in plain words because it is also what the user is
 * told when the day does not move.
 */
export interface PlanningCheck {
  /** True when the call may go ahead. */
  ok: boolean;
  /** Why it may not. */
  reason?: string;
}

/**
 * The days one planning call covers.
 *
 * plan.md 6.2 — the window starts at the day that needs a plan and runs for
 * the user's plan length. Days that already have a plan are left alone, so a
 * day that was written ahead of time is never rewritten.
 */
export function planWindow(state: WorldState, date: string): string[] {
  return dateWindow(date, state.settings.planLengthDays);
}

/**
 * May the model be asked for the plan of this day?
 *
 * The check is a question about the world, so it is asked here and not in the
 * store that acts on the answer. The store asks it again after it has waited
 * its turn, because the world moves while the call waits.
 */
export function canRequestPlan(state: WorldState, date: string, now: number): PlanningCheck {
  // The Awakening comes first. There is no day before the user has said who
  // they are: a day written now would be a day built from a profile that
  // does not exist yet — no goals, no mode, no persona.
  if (!state.profile.onboarded) {
    return { ok: false, reason: 'the user has not woken up yet' };
  }
  // A plan for that day already exists. One model call per window.
  if (state.plans[date]) {
    return { ok: false, reason: 'the day already has a plan' };
  }
  const today = dateKey(new Date(now));
  // A day that is already gone cannot be planned. The user was away: the
  // days they missed are marked, and the next plan is for today.
  if (date < today) {
    return { ok: false, reason: 'the day is gone' };
  }
  // An earlier day that is still open comes first. The return flow closes it.
  // Two live days at once would share one quest-runtime table, and the work of
  // the first day would be lost. A plan for a later day only waits in the
  // book, so it is never blocked by this.
  if (date <= today && staleOpenDate(state, now)) {
    return { ok: false, reason: 'an earlier day is still open' };
  }
  return { ok: true };
}

/**
 * How many mid-day wakes the day has spent.
 *
 * The day keeps a counter and a ledger, and the ledger is the one the engine
 * spends. A day whose counter says one and whose ledger says two has spent
 * two: the ledger is the record the engine reads, so the two are read
 * together and the larger one wins. Reading only the counter would let the
 * day be woken once more than the budget allows.
 */
export function wakesSpent(state: WorldState): number {
  return Math.max(budgetUsed(state).midDayWakes, state.midDayWakes);
}

/**
 * May the model be asked to rewrite this day?
 *
 * plan.md 6.4 — a mid-day wake is rare and budgeted. The wake belongs to the
 * day that is running: a day that is closed, or a day that is still waiting
 * in the book, is not the day that gets rewritten.
 *
 * The day that is waiting for *today* is the exception. The user says they
 * are ill before the day opens, and the day has not been lived yet: there is
 * nothing to keep and everything to write. A day that waits for tomorrow is
 * not rewritten — the override is about today.
 */
export function canRequestReplan(state: WorldState, date: string, now: number): PlanningCheck {
  const live = state.activePlanDate === date;
  const waiting =
    state.plans[date]?.state === 'validated' && date === dateKey(new Date(now));
  // The wake is for the day that is running, or for the day that is about to.
  if (!live && !waiting) {
    return { ok: false, reason: 'the day is not the live one' };
  }
  // The budget is the point: mid-day wakes are the exception.
  if (live && state.midDayWakes >= PLAN_LIMITS.maxMidDayWakesPerDay) {
    return { ok: false, reason: 'the day has spent its wakes' };
  }
  // The ledger is the last word on the budget.
  if (dayBudgetLeft(state, 'midDayWakes') <= 0) {
    return { ok: false, reason: 'the day has spent its wakes' };
  }
  return { ok: true };
}
