/**
 * THE SYSTEM — the plan book.
 *
 * Source of truth: docs/plan.md 6.2 (one or two days per plan) and 5.2 (the
 * day is the unit of truth).
 *
 * The book holds the plans that were written. A day that was written ahead
 * of time waits in the book for its date: the state is `validated`, not
 * `active`, and the day opens when the user comes back for it.
 *
 * Two days can sit in the book side by side, and the model is free to write
 * the same quest id in both. The world keeps one runtime table, so a day
 * that goes on the stage takes its ids with it (`planIds.ts`).
 *
 * This module is pure, so both the store and the background worker stage a
 * day the same way.
 */

import { bookIds, uniquePlanIds } from './planIds';
import type { Plan } from './types';

/**
 * Write the days after the first into the plan book.
 *
 * They wait for their date: the state is `validated`, not `active`.
 *
 * A day that is already in the book is never rewritten. The plan window
 * leaves it alone, and so does this: a day that was written ahead of time
 * keeps the plan it has.
 *
 * The ids of a staged day are checked against the book, because two days can
 * sit side by side and the world keeps one runtime table.
 */
export function stagePlans(base: Record<string, Plan>, plans: Plan[]): Record<string, Plan> {
  const staged: Record<string, Plan> = { ...base };
  for (const plan of plans) {
    if (!plan) continue;
    if (staged[plan.date]) continue;
    const unique = uniquePlanIds(plan, bookIds(staged, plan.date));
    staged[plan.date] = { ...unique, state: 'validated' };
  }
  return staged;
}
