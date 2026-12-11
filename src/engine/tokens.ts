/**
 * THE SYSTEM — the token ledger.
 *
 * Source of truth: docs/plan.md 14.3 ("a token budget" among the world's
 * budgets) and 16.2 ("one strong-model call per day per user should land
 * around cents per month. Confirm with real token counts once the prompt
 * exists.").
 *
 * The prompt exists. This is the confirmation: what the calls cost is
 * counted, counted by code, and capped.
 *
 * There is no tokenizer on the phone, so the estimate is a character count
 * divided by four — the usual rule of thumb for English text, and a rule
 * that errs on the generous side, which is the side a ceiling wants: an
 * estimate that is too low would let the night spend more than it meant to.
 *
 * The ledger is part of the world, so it survives a restart. A budget that
 * resets when the app is closed is not a budget.
 */

import type { TokenLedger, TokenSpend } from './types';
import { TOKEN_BUDGET } from './budgets';
import type { WorldState } from './world';

/**
 * How many characters make a token.
 *
 * Four characters to a token is the usual estimate for English prose. The
 * number is a ceiling's friend: it counts a little more than the provider
 * will charge, so the app stops a little before the money does.
 */
export const CHARS_PER_TOKEN = 4;

/**
 * How many tokens a piece of text is worth.
 *
 * The empty text is worth nothing. A string of whitespace is worth its
 * length, because it is in the request either way.
 */
export function estimateTokens(text: string): number {
  if (text.length === 0) return 0;
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/**
 * How many tokens a call is worth, before the answer comes back.
 *
 * The system prompt counts: it is sent on every call, and it is the largest
 * fixed part of the request. The answer counts too, because the app knows
 * how many tokens it is willing to be given and that is the most the call
 * can cost.
 */
export function estimateCallTokens(system: string, user: string, answerTokens = 0): number {
  return estimateTokens(system) + estimateTokens(user) + Math.max(0, answerTokens);
}

/** The day a ledger belongs to, "YYYY-MM-DD". */
export function ledgerDateKey(now: Date): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** The month a ledger belongs to, "YYYY-MM". */
export function ledgerMonthKey(now: Date): string {
  return ledgerDateKey(now).slice(0, 7);
}

/**
 * The ledger as it stands now.
 *
 * The day and the month counters are rolled over when the clock says the day
 * or the month changed. A ledger from last month is not this month's spend,
 * and a ledger from yesterday is not today's.
 */
export function tokenLedger(state: WorldState, now: Date): TokenLedger {
  const date = ledgerDateKey(now);
  const month = ledgerMonthKey(now);
  const stored = state.tokens;
  if (!stored) {
    return { date, month, dayTokens: 0, monthTokens: 0, calls: 0 };
  }
  const sameDay = stored.date === date;
  const sameMonth = stored.month === month;
  return {
    date,
    month,
    dayTokens: sameDay ? Math.max(0, stored.dayTokens) : 0,
    monthTokens: sameMonth ? Math.max(0, stored.monthTokens) : 0,
    // The calls of the day are the day's calls. The calls of the month are
    // not counted separately: the month is measured in tokens, and the call
    // count is a per-day number the night uses to stop retrying.
    calls: sameDay ? Math.max(0, stored.calls) : 0,
  };
}

/**
 * What is left of the budget.
 *
 * Three numbers, because there are three ways to run out: one call may be
 * too big, the night may be spent, and the month may be spent.
 */
export interface TokenBudgetLeft {
  /** What one more call may cost. */
  perCall: number;
  /** What the rest of tonight may cost. */
  perNight: number;
  /** What the rest of the month may cost. */
  perMonth: number;
  /** How many more calls tonight may be made. */
  calls: number;
}

/** How much of the budget is left. */
export function tokenBudgetLeft(ledger: TokenLedger): TokenBudgetLeft {
  return {
    perCall: TOKEN_BUDGET.perCall,
    perNight: Math.max(0, TOKEN_BUDGET.perNight - ledger.dayTokens),
    perMonth: Math.max(0, TOKEN_BUDGET.perMonth - ledger.monthTokens),
    calls: Math.max(0, TOKEN_BUDGET.callsPerNight - ledger.calls),
  };
}

/**
 * Can the next call be made?
 *
 * The answer is the whole point of the budget: a call that does not fit is
 * not made, and the app says so in words rather than spending the money and
 * finding out afterwards.
 */
export function canAfford(
  ledger: TokenLedger,
  estimatedTokens: number,
): { ok: boolean; reason?: string } {
  const left = tokenBudgetLeft(ledger);
  const cost = Math.max(0, estimatedTokens);
  if (left.calls <= 0) {
    return { ok: false, reason: `The night has made its ${TOKEN_BUDGET.callsPerNight} calls` };
  }
  if (cost > left.perCall) {
    return {
      ok: false,
      reason: `One call may not cost more than ${TOKEN_BUDGET.perCall} tokens`,
    };
  }
  if (cost > left.perNight) {
    return { ok: false, reason: `The night has ${left.perNight} tokens left` };
  }
  if (cost > left.perMonth) {
    return { ok: false, reason: `The month has ${left.perMonth} tokens left` };
  }
  return { ok: true };
}

/**
 * A ledger with one more call's spend on it.
 *
 * The spend is counted in the day it happened and in the month it happened.
 * The day's counter rolls over on its own when the clock moves, and the
 * month's counter rolls over when the month does.
 */
export function spendLedger(ledger: TokenLedger, spend: TokenSpend): TokenLedger {
  const total = Math.max(0, Math.round(spend.totalTokens));
  return {
    ...ledger,
    dayTokens: ledger.dayTokens + total,
    monthTokens: ledger.monthTokens + total,
    calls: ledger.calls + Math.max(1, Math.round(spend.calls)),
  };
}

/**
 * Record what a call cost, in the world.
 *
 * The holder of the world owns the write-back, so the engine stays pure and
 * the ledger can never be two different numbers at once.
 */
export function recordTokenSpend(
  state: WorldState,
  spend: TokenSpend,
  now: Date,
): WorldState {
  return { ...state, tokens: spendLedger(tokenLedger(state, now), spend) };
}

/** What a provider reported about a call. */
export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

/**
 * What one call cost.
 *
 * The provider's own report is the truth: it is the number the bill is made
 * of. A provider that reports nothing — a local server, a proxy, an endpoint
 * that leaves the usage field out — is counted by the estimate instead. A
 * call that costs nothing in the ledger would let a night spend without
 * end, and the budget would be a decoration.
 */
export function spendOf(usage: TokenUsage, fallbackTotal: number): TokenSpend {
  const reported = Math.max(0, Math.round(usage.totalTokens));
  if (reported > 0) {
    return {
      promptTokens: Math.max(0, Math.round(usage.promptTokens)),
      completionTokens: Math.max(0, Math.round(usage.completionTokens)),
      totalTokens: reported,
      calls: 1,
    };
  }
  // Nothing was reported, so the estimate stands in. The prompt and the
  // answer are not told apart: the app does not know which was which, and a
  // split that was guessed would be a fact that was not.
  const total = Math.max(0, Math.round(fallbackTotal));
  return {
    promptTokens: total,
    completionTokens: 0,
    totalTokens: total,
    calls: 1,
  };
}

/**
 * The spend of a session, added up.
 *
 * A night may make more than one call: a validation error is worth one more
 * try. The session's spend is the sum of its calls, and the sum is what the
 * ledger is given, so the budget counts what was really spent.
 */
export function addSpend(a: TokenSpend, b: TokenSpend): TokenSpend {
  return {
    promptTokens: a.promptTokens + b.promptTokens,
    completionTokens: a.completionTokens + b.completionTokens,
    totalTokens: a.totalTokens + b.totalTokens,
    calls: a.calls + b.calls,
  };
}

/** A spend of nothing. */
export const NO_SPEND: TokenSpend = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
  calls: 0,
};
