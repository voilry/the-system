/**
 * THE SYSTEM — the shapes the review and the awakening hand back.
 *
 * Source of truth: docs/plan.md 10.1 (the Awakening), 10.6 (the weekly
 * review), 13 and 17 (code owns the limits; the model owns the wording).
 *
 * The plan is validated before it reaches the engine. The review and the
 * awakening were not: the model's answer was cast to a type and trusted, so
 * a stat with a string value or a title with no name went straight into the
 * world and into the screens that read it.
 *
 * These schemas are the same bounds the engine already enforces, written
 * once. A rejected answer is a failed call, not a broken world.
 */

import { z } from 'zod';

import { PLAN_LIMITS } from './budgets';
import { sanitizeText } from './sanitize';

/**
 * A string that must say something.
 *
 * A blank name is not a name. The engine trims and drops blanks; the
 * schema refuses them before they reach it.
 *
 * The text is put on one line first. The review and the awakening are
 * written by the model and filed by the app: a line break in a pattern or
 * in a piece of evidence becomes a second line in a file the planner reads,
 * and a mark that is read but not seen is read by the planner and never by
 * the user.
 */
function text(max: number) {
  return z
    .string()
    .transform(sanitizeText)
    .pipe(
      z
        .string()
        .max(max)
        .refine((value) => value.trim().length > 0, { message: 'must not be blank' }),
    );
}

/** A line of free text that may be empty. */
function optionalText(max: number) {
  return z
    .string()
    .transform(sanitizeText)
    .pipe(z.string().max(max));
}

/** A line of free text. Long enough for a sentence, short enough for a row. */
const LineSchema = text(400);

/** The needs map (plan.md 10.4). A lens, not a rulebook. */
export const NeedsAreaSchema = z.object({
  id: text(60),
  name: text(60),
  weight: z.number().min(0).max(1),
  confidence: z.number().min(0).max(1),
  evidence: z.array(text(200)).max(8),
});

/** A stat (plan.md 7.5). Every stat declares the evidence that moves it. */
export const StatSchema = z.object({
  id: text(60),
  name: text(60),
  value: z.number().finite(),
  evidence: text(240),
  delta: z.number().finite().optional(),
  history: z.array(z.number().finite()).max(24).optional(),
});

/** A title (plan.md 7.5). Earned through behavior, not given. */
export const TitleSchema = z.object({
  id: text(60),
  name: text(80),
  description: text(240),
});

/** A class (plan.md 7.5). Earned through behavior patterns, not given. */
export const ClassSchema = z.object({
  id: text(60),
  name: text(80),
  description: text(240),
});

/**
 * A codex set (plan.md 9.4).
 *
 * A set holds six to twelve entries. The size is bounded here so the world
 * cannot grow a set the Gate could never fill.
 */
export const CodexSetSchema = z.object({
  id: text(60),
  name: text(80),
  theme: optionalText(200).default(''),
  size: z.number().int().min(6).max(12),
  completionReward: optionalText(200).default(''),
});

/** What the weekly review hands back (plan.md 10.6). */
export const WeeklyReviewSchema = z
  .object({
    summary: optionalText(1200).optional(),
    patterns: z.array(LineSchema).max(24).optional(),
    needsMap: z.array(NeedsAreaSchema).max(PLAN_LIMITS.maxStats).optional(),
    stats: z.array(StatSchema).max(PLAN_LIMITS.maxStats).optional(),
    titles: z.array(TitleSchema).max(4).optional(),
    sets: z.array(CodexSetSchema).max(4).optional(),
    class: ClassSchema.optional(),
    handoff: optionalText(1200).optional(),
  })
  /**
   * A review has to carry something.
   *
   * Every field is optional, so an empty answer was a valid review: the
   * week was spent and the world learned nothing. A model that answered
   * with nothing has not run the review.
   */
  .refine(
    (value) =>
      (value.summary !== undefined && value.summary.trim().length > 0) ||
      (value.patterns !== undefined && value.patterns.length > 0) ||
      (value.needsMap !== undefined && value.needsMap.length > 0) ||
      (value.stats !== undefined && value.stats.length > 0) ||
      (value.titles !== undefined && value.titles.length > 0) ||
      (value.sets !== undefined && value.sets.length > 0) ||
      value.class !== undefined ||
      (value.handoff !== undefined && value.handoff.trim().length > 0),
    { message: 'the review must carry at least one thing' },
  );

/**
 * Did the profile part of a distillation carry anything?
 *
 * The presence of a field is not the same as the presence of a fact: an
 * empty list of goals and a blank baseline say nothing about the user.
 */
function profileCarriesSomething(
  profile:
    | {
        goals?: string[];
        baseline?: string;
        schedule?: string;
        constraints?: string[];
        works?: string[];
        fails?: string[];
        avoid?: string[];
        observations?: string[];
      }
    | undefined,
): boolean {
  if (!profile) return false;
  const lines = [
    ...(profile.goals ?? []),
    ...(profile.constraints ?? []),
    ...(profile.works ?? []),
    ...(profile.fails ?? []),
    ...(profile.avoid ?? []),
    ...(profile.observations ?? []),
  ];
  if (lines.some((line) => line.trim().length > 0)) return true;
  if ((profile.baseline ?? '').trim().length > 0) return true;
  if ((profile.schedule ?? '').trim().length > 0) return true;
  return false;
}

/** What the Awakening hands back (plan.md 10.1). */
export const AwakeningSchema = z
  .object({
    profile: z
      .object({
        goals: z.array(LineSchema).max(12).optional(),
        baseline: optionalText(400).optional(),
        schedule: optionalText(400).optional(),
        constraints: z.array(LineSchema).max(12).optional(),
        works: z.array(LineSchema).max(12).optional(),
        fails: z.array(LineSchema).max(12).optional(),
        avoid: z.array(LineSchema).max(12).optional(),
        observations: z.array(LineSchema).max(12).optional(),
      })
      .optional(),
    needsMap: z.array(NeedsAreaSchema).max(PLAN_LIMITS.maxStats).optional(),
    stats: z.array(StatSchema).max(PLAN_LIMITS.maxStats).optional(),
    titles: z.array(TitleSchema).max(4).optional(),
    sets: z.array(CodexSetSchema).max(4).optional(),
    handoff: optionalText(1200).optional(),
  })
  /**
   * A distillation has to carry something.
   *
   * The same rule the weekly review answers to: an empty answer is a call
   * that did not happen. Without it, a model that answered `{}` was a
   * finished distillation — the letter was read, nothing was learned, and
   * the one distillation the letter ever gets was spent on it.
   */
  .refine(
    (value) =>
      profileCarriesSomething(value.profile) ||
      (value.needsMap !== undefined && value.needsMap.length > 0) ||
      (value.stats !== undefined && value.stats.length > 0) ||
      (value.titles !== undefined && value.titles.length > 0) ||
      (value.sets !== undefined && value.sets.length > 0) ||
      (value.handoff !== undefined && value.handoff.trim().length > 0),
    { message: 'the distillation must carry at least one thing' },
  );

export type WeeklyReviewInput = z.input<typeof WeeklyReviewSchema>;
export type AwakeningInput = z.input<typeof AwakeningSchema>;
