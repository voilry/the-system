/**
 * THE SYSTEM — the shape each call is asked for.
 *
 * Source of truth: docs/plan.md 16.2 (the structured-output mode), 6.2 (the
 * plan), 10.6 (the weekly review) and 10.1 (the Awakening).
 *
 * Three calls, three shapes. The review and the Awakening used to be asked
 * for a plan, and a provider that follows the schema it was given answers in
 * that schema: the review came back with dungeons and quests, and the
 * distillation came back with a dungeon too. Neither fitted the shape the
 * app accepts, so both calls failed and both were written off.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { runAwakening } from '../src/ai/awakening';
import { planNextDay, runWeeklyReview } from '../src/ai/planner';
import { awakeningShape, planShape, stripProviderKeywords, weeklyReviewShape } from '../src/ai/shapes';
import { AwakeningSchema, WeeklyReviewSchema } from '../src/engine/reviewSchema';
import { createWorld } from '../src/engine/world';
import type { ProviderSettings } from '../src/domain/settings';
import { validPlan } from './fixtures';

const SETTINGS: ProviderSettings = {
  baseUrl: 'https://shape.example.com/v1',
  apiKey: 'key',
  model: 'a-model',
  maxTokens: 4096,
  temperature: 0.4,
};

interface Sent {
  body: Record<string, unknown>;
}

/** A provider that answers with whatever it is given. */
function fakeFetch(answer: unknown): { sent: Sent[]; restore: () => void } {
  const original = globalThis.fetch;
  const sent: Sent[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent.push({ body: JSON.parse(String(init.body)) as Record<string, unknown> });
    return {
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: JSON.stringify(answer) } }] }),
      text: async () => '',
    };
  }) as unknown as typeof fetch;
  return { sent, restore: () => { globalThis.fetch = original; } };
}

const restores: Array<() => void> = [];

afterEach(() => {
  while (restores.length > 0) restores.pop()?.();
});

/** The name of the shape the request was sent in. */
function shapeName(body: Record<string, unknown>): string | undefined {
  const format = body.response_format as
    | { type?: string; json_schema?: { name?: string } }
    | undefined;
  return format?.json_schema?.name;
}

/** The schema the request was sent in. */
function shapeSchema(body: Record<string, unknown>): Record<string, unknown> {
  const format = body.response_format as
    | { json_schema?: { schema?: Record<string, unknown> } }
    | undefined;
  return format?.json_schema?.schema ?? {};
}

/** The keys of a schema's properties. */
function propertyNames(schema: Record<string, unknown>): string[] {
  const properties = schema.properties as Record<string, unknown> | undefined;
  return Object.keys(properties ?? {});
}

/** Every keyword in a schema, by name. */
function keywords(node: unknown, into: Set<string> = new Set()): Set<string> {
  if (Array.isArray(node)) {
    for (const item of node) keywords(item, into);
    return into;
  }
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      into.add(key);
      keywords(value, into);
    }
  }
  return into;
}

describe('the shape the planner is asked for', () => {
  it('is the plan when the answer carries one day', async () => {
    const { sent, restore } = fakeFetch(validPlan());
    restores.push(restore);
    await planNextDay({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings: SETTINGS,
      date: '2026-01-01',
      dates: ['2026-01-01'],
      daysMissed: 0,
    });

    expect(shapeName(sent[0]?.body ?? {})).toBe('plan');
  });

  it('is the set of plans when the answer carries two days', async () => {
    const first = validPlan({ id: 'plan-a', date: '2026-01-01' });
    const second = validPlan({ id: 'plan-b', date: '2026-01-02', focus: 'Another day.' });
    const { sent, restore } = fakeFetch({ plans: [first, second] });
    restores.push(restore);
    await planNextDay({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings: SETTINGS,
      date: '2026-01-01',
      dates: ['2026-01-01', '2026-01-02'],
      daysMissed: 0,
    });

    expect(shapeName(sent[0]?.body ?? {})).toBe('plan-set');
  });
});

describe('the shape the review is asked for', () => {
  it('is a review and not a plan', async () => {
    const { sent, restore } = fakeFetch({ summary: 'The week held.' });
    restores.push(restore);
    await runWeeklyReview({
      state: createWorld(new Date(2026, 0, 8, 7, 0).getTime()),
      settings: SETTINGS,
      daysSinceReview: 7,
    });

    expect(shapeName(sent[0]?.body ?? {})).toBe('weekly-review');
  });

  it('carries the fields the review answers in', async () => {
    const { sent, restore } = fakeFetch({ summary: 'The week held.' });
    restores.push(restore);
    await runWeeklyReview({
      state: createWorld(new Date(2026, 0, 8, 7, 0).getTime()),
      settings: SETTINGS,
      daysSinceReview: 7,
    });

    const names = propertyNames(shapeSchema(sent[0]?.body ?? {}));
    expect(names).toContain('summary');
    expect(names).toContain('patterns');
    expect(names).toContain('needsMap');
    expect(names).toContain('handoff');
    // The plan's fields are not the review's fields.
    expect(names).not.toContain('dungeons');
    expect(names).not.toContain('quests');
  });
});

describe('the shape the Awakening is asked for', () => {
  it('is a distillation and not a plan', async () => {
    const { sent, restore } = fakeFetch({
      profile: { goals: ['Run a 5k'], baseline: '', schedule: '' },
    });
    restores.push(restore);
    await runAwakening({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings: SETTINGS,
    });

    expect(shapeName(sent[0]?.body ?? {})).toBe('awakening');
  });

  it('carries the profile the distillation writes', async () => {
    const { sent, restore } = fakeFetch({
      profile: { goals: ['Run a 5k'], baseline: '', schedule: '' },
    });
    restores.push(restore);
    await runAwakening({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings: SETTINGS,
    });

    const names = propertyNames(shapeSchema(sent[0]?.body ?? {}));
    expect(names).toContain('profile');
    expect(names).toContain('needsMap');
    expect(names).not.toContain('dungeons');
  });
});

describe('the shapes themselves', () => {
  it('are the shapes the schemas own', () => {
    // The shape the provider is given and the shape the app accepts are
    // written from the same schema, so they cannot drift apart.
    const review = WeeklyReviewSchema.toJSONSchema({
      target: 'draft-2020-12',
      io: 'input',
    }) as Record<string, unknown>;
    const awakening = AwakeningSchema.toJSONSchema({
      target: 'draft-2020-12',
      io: 'input',
    }) as Record<string, unknown>;

    expect(propertyNames(weeklyReviewShape().schema)).toEqual(propertyNames(review));
    expect(propertyNames(awakeningShape().schema)).toEqual(propertyNames(awakening));
  });

  it('carry the bounds the app enforces', () => {
    // The free text of a review is bounded by a length the app enforces. A
    // provider that is not told the bound writes a paragraph where a line
    // was wanted.
    const review = weeklyReviewShape().schema as {
      properties?: { summary?: { maxLength?: number } };
    };
    expect(review.properties?.summary?.maxLength).toBe(1200);

    const plan = planShape(1).schema as {
      properties?: { focus?: { maxLength?: number } };
    };
    expect(plan.properties?.focus?.maxLength).toBe(160);
  });

  it('carry no keyword a provider may refuse', () => {
    // `$schema` names the dialect and `default` is a hint. Neither is part of
    // the subset the common structured-output modes accept, and a provider
    // that validates the schema refuses the whole call when it finds one.
    for (const shape of [planShape(1), planShape(2), weeklyReviewShape(), awakeningShape()]) {
      const names = keywords(shape.schema);
      expect(names.has('$schema')).toBe(false);
      expect(names.has('default')).toBe(false);
    }
  });

  it('keep a property that is named like a keyword', () => {
    // "default" is a name a field may carry. It is not the keyword, and it
    // stays.
    const stripped = stripProviderKeywords({
      type: 'object',
      properties: { default: { type: 'string', maxLength: 4 } },
      default: 'a hint',
    }) as { properties?: Record<string, unknown>; default?: unknown };

    expect(stripped.properties?.default).toBeDefined();
    expect((stripped.properties?.default as { maxLength?: number }).maxLength).toBe(4);
    expect(stripped.default).toBeUndefined();
  });
});
