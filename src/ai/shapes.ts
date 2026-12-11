/**
 * THE SYSTEM — the shapes the app asks the model for.
 *
 * Source of truth: docs/plan.md 16.2 ("structured output or JSON-schema
 * mode"), 6.2 (the plan), 10.6 (the weekly review) and 10.1 (the
 * Awakening).
 *
 * Three calls, three shapes. The review and the Awakening used to inherit
 * the plan's shape, which told a strict provider to answer with dungeons and
 * quests: the review then never fitted its own shape, and the distillation
 * never fitted the profile. A shape belongs to the call that asked for it.
 *
 * The shapes are built from the schemas that validate the answers, so the
 * shape the provider is given and the shape the app accepts cannot drift
 * apart. The plan's shape is built from the input side of its schema and the
 * review's from the output side: the plan has a field the model may leave
 * out, and the review's free text carries its bounds on the output side.
 */

import { PlanSchema, PlanSetSchema } from '../engine/planSchema';
import { AwakeningSchema, WeeklyReviewSchema } from '../engine/reviewSchema';

/** A shape the model is asked to answer in. */
export interface JsonShape {
  /** The name the provider knows the shape by. */
  name: string;
  /** The schema the answer has to fit. */
  schema: Record<string, unknown>;
  /** Whether the provider may refuse anything outside the shape. */
  strict?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The keywords a provider may not know.
 *
 * `$schema` names the dialect and `default` is a hint. Neither is part of
 * the subset the common structured-output modes accept, and a provider that
 * validates the schema it was given refuses the whole call when it finds
 * one. The app applies its own defaults when it parses the answer, so the
 * hint is not lost — it is simply not sent.
 *
 * A property that happens to be named "default" is not the keyword, and it
 * stays.
 */
export function stripProviderKeywords(node: unknown): unknown {
  if (Array.isArray(node)) return node.map((item) => stripProviderKeywords(item));
  if (!isRecord(node)) return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === '$schema') continue;
    if (key === 'default') continue;
    if (key === 'properties' && isRecord(value)) {
      const names: Record<string, unknown> = {};
      for (const [name, property] of Object.entries(value)) {
        names[name] = stripProviderKeywords(property);
      }
      out.properties = names;
      continue;
    }
    out[key] = stripProviderKeywords(value);
  }
  return out;
}

/** The schema of a zod type, without the keywords a provider may refuse. */
function schemaOf(source: unknown): Record<string, unknown> {
  return stripProviderKeywords(source) as Record<string, unknown>;
}

/**
 * The shapes are built once.
 *
 * A schema is the same on every night of every season, and a provider that
 * is asked for the same shape gets the same answer more often.
 */
const built = new Map<string, JsonShape>();

function once(key: string, build: () => JsonShape): JsonShape {
  const found = built.get(key);
  if (found) return found;
  const shape = build();
  built.set(key, shape);
  return shape;
}

/**
 * The shape of a plan.
 *
 * plan.md 6.2 — a plan may carry two days, so the answer is a list of them.
 * The input side of the schema is the one the model writes against: the
 * plan carries a field the app fills in when it is missing, and the model
 * is not asked to write it.
 */
export function planShape(days: number): JsonShape {
  if (days > 1) {
    return once('plan-set', () => ({
      name: 'plan-set',
      schema: schemaOf(
        PlanSetSchema.toJSONSchema({ target: 'draft-2020-12', io: 'input' }),
      ),
      strict: false,
    }));
  }
  return once('plan', () => ({
    name: 'plan',
    schema: schemaOf(PlanSchema.toJSONSchema({ target: 'draft-2020-12', io: 'input' })),
    strict: false,
  }));
}

/**
 * The shape of the weekly review.
 *
 * The output side of the schema is the one the model writes against: the
 * free text of a review is bounded by a length the app enforces, and a
 * provider that is not told the bound writes a paragraph where a line was
 * wanted.
 */
export function weeklyReviewShape(): JsonShape {
  return once('weekly-review', () => ({
    name: 'weekly-review',
    schema: schemaOf(
      WeeklyReviewSchema.toJSONSchema({ target: 'draft-2020-12', io: 'output' }),
    ),
    strict: false,
  }));
}

/** The shape of the Awakening distillation. */
export function awakeningShape(): JsonShape {
  return once('awakening', () => ({
    name: 'awakening',
    schema: schemaOf(
      AwakeningSchema.toJSONSchema({ target: 'draft-2020-12', io: 'output' }),
    ),
    strict: false,
  }));
}
