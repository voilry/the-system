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
import { sanitizeValue } from './sanitize';
import { buildStarterPlan } from './starterPlan';
import { DAY_TYPES, FALLBACK_REASONS, PLAN_STATES } from './types';
import type {
  DayRuntime,
  FallbackReason,
  IntensityMode,
  PersonaId,
  Plan,
  PlanState,
  Rank,
  UserOverride,
} from './types';

/**
 * The plans for a window of days, with the gaps filled in.
 *
 * The model may answer with one day of a two-day request, and the scaled-down
 * fallback covers the first day only. The world never goes dark for a night:
 * every day of the window gets a plan, and the day the model did not write is
 * filled in by the starter plan.
 *
 * The store and the background worker both write days into the book, and both
 * use this, so the two cannot drift apart again: the night that was written
 * by the app and the night that was written in the background are the same
 * night.
 *
 * An override belongs to the day it was set on. It lasts until that day
 * closes, so the starter plan of a later day is a normal day: a user who was
 * sick yesterday does not wake up to a recovery day tomorrow.
 */
export function plansForWindow(
  plans: Plan[],
  dates: string[],
  profile: {
    goals: string[];
    persona: PersonaId;
    mode: IntensityMode;
    /** The rank the user holds, so the starter dungeon is ranked with them. */
    rank?: Rank;
  },
  /** The override, and the day it belongs to. */
  override?: { date: string; value: UserOverride },
  /**
   * Why the day is a fallback.
   *
   * The day the model did not write is filled in by the starter plan, and the
   * reason the model did not write it belongs on that day too.
   */
  fallbackReason?: FallbackReason,
): Plan[] {
  const out = [...plans];
  for (const date of dates) {
    if (out.some((plan) => plan.date === date)) continue;
    const forDay = override && override.date === date ? override.value : undefined;
    out.push(
      buildStarterPlan({
        date,
        goals: profile.goals,
        persona: profile.persona,
        mode: profile.mode,
        ...(profile.rank ? { rank: profile.rank } : {}),
        ...(forDay ? { override: forDay } : {}),
        ...(fallbackReason ? { fallbackReason } : {}),
      }),
    );
  }
  return out;
}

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

/**
 * Put a rewritten plan into the book in place of the one that was waiting.
 *
 * A day that has not opened yet has nothing live: the rewrite replaces the
 * plan in the book, and the day opens with the new one. The ids are checked
 * against the rest of the book, because two days can sit side by side and
 * the world keeps one runtime table.
 */
export function replaceWaitingPlan(base: Record<string, Plan>, plan: Plan): Record<string, Plan> {
  const unique = uniquePlanIds(plan, bookIds(base, plan.date));
  return { ...base, [plan.date]: { ...unique, state: 'validated' } };
}

/* ------------------------------------------------------------------ *
 * Reading back a stored plan
 * ------------------------------------------------------------------ */

/**
 * The words a stored plan is checked against.
 *
 * The plan's states and the day types are written down once, in `types.ts`.
 * The copies that were here were lists that could fall behind the engine:
 * a state the engine gained would be repaired into the wrong state.
 */
const PLAN_STATE_LIST: PlanState[] = [...PLAN_STATES];
const DAY_TYPE_LIST: Plan['dayType'][] = [...DAY_TYPES];

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asText(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

/**
 * Repair a plan that was stored by an older version of the app.
 *
 * The world is saved as JSON and read back exactly as it was written. A plan
 * written before a field existed comes back without that field, and the day
 * that holds it crashes on the first line that reads it — `plan.sealed.filter`
 * is not optional in the code that runs it.
 *
 * The repair fills in what a newer version added and keeps everything the
 * older version wrote. A plan that cannot be repaired — no id, no date — is
 * dropped: a day without a date cannot be opened.
 *
 * The fallback state is what the plan is assumed to be when the stored plan
 * does not say. A day that was on the stage when the app was last closed is
 * still on the stage, so the reader passes `active` for it; a plan that was
 * written ahead of its date is still waiting, so it passes `validated`.
 */
export function migratePlan(raw: unknown, fallbackState: PlanState = 'validated'): Plan | null {
  const plan = asObject(raw);
  const id = plan.id;
  const date = plan.date;
  if (typeof id !== 'string' || id.length === 0) return null;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

  const state = PLAN_STATE_LIST.includes(plan.state as PlanState)
    ? (plan.state as PlanState)
    : fallbackState;
  const dayType = DAY_TYPE_LIST.includes(plan.dayType as Plan['dayType'])
    ? (plan.dayType as Plan['dayType'])
    : 'normal';
  const predictions = asObject(plan.predictions);
  const dayCompletion = predictions.dayCompletion;

  /**
   * The plan is put back on one line.
   *
   * A plan that was saved before the app cleaned its own text may carry a
   * line break in a title. The plan is rendered, filed in the memory files
   * and read back into the next prompt, so the text is put on one line here
   * as it comes in. The keys of the reply lines are left alone: a key that
   * does not match a quest is a plan the validator refuses, not a key to
   * rename.
   */
  const repaired: Plan = {
    id,
    date,
    dayType,
    focus: asText(plan.focus, 'The day ahead.'),
    focusNeed: asText(plan.focusNeed, 'physiological'),
    dungeons: asArray(plan.dungeons) as Plan['dungeons'],
    quests: asArray(plan.quests) as Plan['quests'],
    sealed: asArray(plan.sealed) as Plan['sealed'],
    contingencies: asArray(plan.contingencies) as Plan['contingencies'],
    questionCards: asArray(plan.questionCards) as Plan['questionCards'],
    replyLines: asObject(plan.replyLines) as Plan['replyLines'],
    gateTheme: asText(plan.gateTheme, 'Gate relics'),
    gatePool: asArray(plan.gatePool) as Plan['gatePool'],
    marketStock: asArray(plan.marketStock) as Plan['marketStock'],
    wakeTriggers: asArray(plan.wakeTriggers) as Plan['wakeTriggers'],
    predictions: {
      dayCompletion:
        typeof dayCompletion === 'number' && Number.isFinite(dayCompletion)
          ? Math.max(0, Math.min(1, dayCompletion))
          : 0,
    },
    decision: typeof plan.decision === 'string' ? plan.decision : undefined,
    fallback: typeof plan.fallback === 'boolean' ? plan.fallback : undefined,
    fallbackReason: FALLBACK_REASONS.includes(plan.fallbackReason as FallbackReason)
      ? (plan.fallbackReason as FallbackReason)
      : undefined,
    amendedAt: typeof plan.amendedAt === 'number' ? plan.amendedAt : undefined,
    revealShownAt: typeof plan.revealShownAt === 'number' ? plan.revealShownAt : undefined,
    state,
  };

  return sanitizeValue(repaired).value as Plan;
}

/**
 * Repair every plan the world holds.
 *
 * The book is keyed by the date the plan belongs to, and the plan's own date
 * wins: a plan stored under the wrong key would never be found again, because
 * every lookup in the app asks for the date.
 *
 * The day records say which plans were on the stage. A plan that was on the
 * stage when the app was closed is still on the stage after the update.
 */
export function migratePlans(
  raw: unknown,
  days: Record<string, DayRuntime> = {},
): Record<string, Plan> {
  const out: Record<string, Plan> = {};
  for (const value of Object.values(asObject(raw))) {
    const source = asObject(value);
    const date = source.date;
    const wasOnStage =
      typeof date === 'string' && days[date]?.state === 'active';
    const plan = migratePlan(value, wasOnStage ? 'active' : 'validated');
    if (!plan) continue;
    out[plan.date] = plan;
  }
  return out;
}
