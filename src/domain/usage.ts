/**
 * THE SYSTEM — what the model calls have cost.
 *
 * Source of truth: docs/plan.md 14.3 ("a token budget" among the world's
 * budgets) and 16.2 ("one strong-model call per day per user should land
 * around cents per month. Confirm with real token counts once the prompt
 * exists.").
 *
 * The promise is a number, so the number is on the screen. A budget the
 * user cannot see is a budget the user cannot trust, and a bill that only
 * appears on a provider's invoice is a bill that arrives too late to be
 * part of a decision.
 *
 * The words are written here rather than in the view, so that they can be
 * asked about: the test asks this module the same questions the row has to
 * answer.
 */

import { TOKEN_BUDGET } from '../engine/budgets';
import { tokenBudgetLeft, tokenLedger } from '../engine/tokens';
import type { WorldState } from '../engine/world';

/** One row of the sheet: a label and a value. */
export interface UsageLine {
  label: string;
  value: string;
}

/** What the Settings screen says about the model's spend. */
export interface ModelUsage {
  /** The value on the row. */
  value: string;
  /** The rows in the sheet behind it. */
  lines: UsageLine[];
  /** The line under the rows. */
  note: string;
}

/**
 * The number, written the way every number in the app is written.
 *
 * Figures, with the noun in agreement: "1 token", "2 tokens", "1,240
 * tokens". The thousands separator is there because a month of tokens is a
 * number nobody reads without one.
 */
export function tokenCount(count: number): string {
  const value = Math.max(0, Math.round(count));
  const grouped = value.toLocaleString('en-US');
  return `${grouped} ${value === 1 ? 'token' : 'tokens'}`;
}

/**
 * What the calls have cost, and what is left.
 *
 * The ledger is the provider's own report of what it charged, so these
 * numbers are what the calls really cost and not an estimate of them. The
 * estimate is what the app uses before a call, to decide whether the call
 * fits.
 */
export function modelUsage(state: WorldState, now: Date): ModelUsage {
  const ledger = tokenLedger(state, now);
  const left = tokenBudgetLeft(ledger);

  const value = ledger.dayTokens > 0 ? tokenCount(ledger.dayTokens) : 'Nothing yet';

  const lines: UsageLine[] = [
    { label: 'Today', value: tokenCount(ledger.dayTokens) },
    { label: 'This month', value: tokenCount(ledger.monthTokens) },
    { label: 'Calls today', value: String(ledger.calls) },
    { label: 'Left tonight', value: tokenCount(left.perNight) },
    { label: 'Left this month', value: tokenCount(left.perMonth) },
    { label: 'One call may use', value: tokenCount(TOKEN_BUDGET.perCall) },
    { label: 'One night may use', value: tokenCount(TOKEN_BUDGET.perNight) },
    { label: 'One month may use', value: tokenCount(TOKEN_BUDGET.perMonth) },
  ];

  return {
    value,
    lines,
    note: 'When the budget is spent the System stops asking and the day falls back to the plan it already had.',
  };
}
