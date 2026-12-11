/**
 * THE SYSTEM — the contract between the model and the app.
 *
 * Source of truth: docs/plan.md 6.1 (what a plan contains), 10.1 (the
 * Awakening), 11 (every action is a vote) and 13 (code owns the limits).
 *
 * The boundary is where the app meets the model, and it is the one place
 * where a mistake is paid for twice: the night is written, the answer is
 * refused, and the user pays for the call that fixed it.
 *
 * These tests hold the boundary down:
 *
 * - The schema and the types agree, field for field. A field the model can
 *   write and the engine cannot read is a field that means nothing; a field
 *   the engine reads and the model cannot write is a field the engine sets
 *   itself. The type-level assertions below are checked by the compiler.
 * - The marks code owns are stripped from the model's answer.
 * - The prompts teach the shapes the schema accepts.
 * - The votes the model casts reach the memory and the next prompt.
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { identityVotes } from '../src/ai/planner';
import { nightlyPlanningPrompt } from '../src/ai/prompts/tasks';
import { buildDayDigest } from '../src/engine/digest';
import {
  ContingencyRuleSchema,
  DungeonSchema,
  GatePoolItemSchema,
  MarketStockItemSchema,
  PlanSchema,
  QuestionCardSchema,
  QuestSchema,
  SealedEventSchema,
  WakeTriggerSchema,
} from '../src/engine/planSchema';
import { AwakeningSchema, WeeklyReviewSchema } from '../src/engine/reviewSchema';
import type {
  ContingencyRule,
  Dungeon,
  GatePoolItem,
  MarketStockItem,
  Plan,
  Quest,
  QuestionCard,
  SealedEvent,
  WakeTrigger,
} from '../src/engine/types';
import { scaleDownPlan, validatePlan } from '../src/engine/validator';
import { applyAwakening } from '../src/engine/world';
import { journalDay } from '../src/memory/journal';
import { createMemoryFiles } from '../src/memory/files';
import { validPlan, worldWithPlan } from './fixtures';

/* ------------------------------------------------------------------ *
 * The type-level half of the contract.
 *
 * A schema and a type that drift apart do not fail loudly: the field that
 * only one of them names is simply never read, or never written. The
 * assertions below are checked by the compiler, so the drift cannot be
 * committed.
 * ------------------------------------------------------------------ */

/** The keys of a zod object. */
type ShapeKeys<S> = S extends z.ZodObject<infer Shape> ? Extract<keyof Shape, string> : never;

/** True when A and B name exactly the same keys. */
type SameKeys<A extends string, B extends string> = [Exclude<A, B>] extends [never]
  ? [Exclude<B, A>] extends [never]
    ? true
    : false
  : false;

/** A compile-time assertion. */
type Assert<T extends true> = T;

type PlanSchemaKeys = ShapeKeys<typeof PlanSchema>;
type QuestSchemaKeys = ShapeKeys<typeof QuestSchema>;
type DungeonSchemaKeys = ShapeKeys<typeof DungeonSchema>;
type SealedSchemaKeys = ShapeKeys<typeof SealedEventSchema>;
type ContingencySchemaKeys = ShapeKeys<typeof ContingencyRuleSchema>;
type CardSchemaKeys = ShapeKeys<typeof QuestionCardSchema>;
type MarketSchemaKeys = ShapeKeys<typeof MarketStockItemSchema>;
type GateSchemaKeys = ShapeKeys<typeof GatePoolItemSchema>;
type WakeSchemaKeys = ShapeKeys<typeof WakeTriggerSchema>;

/** Every key the schema names exists in the type. */
export type _PlanSchemaKeysExist = Assert<
  [Exclude<PlanSchemaKeys, Extract<keyof Plan, string>>] extends [never] ? true : false
>;
export type _QuestSchemaKeysExist = Assert<
  [Exclude<QuestSchemaKeys, Extract<keyof Quest, string>>] extends [never] ? true : false
>;
export type _DungeonSchemaKeysExist = Assert<
  [Exclude<DungeonSchemaKeys, Extract<keyof Dungeon, string>>] extends [never] ? true : false
>;
export type _SealedSchemaKeysExist = Assert<
  [Exclude<SealedSchemaKeys, Extract<keyof SealedEvent, string>>] extends [never] ? true : false
>;
export type _ContingencySchemaKeysExist = Assert<
  [Exclude<ContingencySchemaKeys, Extract<keyof ContingencyRule, string>>] extends [never]
    ? true
    : false
>;
export type _CardSchemaKeysExist = Assert<
  [Exclude<CardSchemaKeys, Extract<keyof QuestionCard, string>>] extends [never] ? true : false
>;
export type _MarketSchemaKeysExist = Assert<
  [Exclude<MarketSchemaKeys, Extract<keyof MarketStockItem, string>>] extends [never] ? true : false
>;
export type _GateSchemaKeysExist = Assert<
  [Exclude<GateSchemaKeys, Extract<keyof GatePoolItem, string>>] extends [never] ? true : false
>;
export type _WakeSchemaKeysExist = Assert<
  [Exclude<WakeSchemaKeys, Extract<keyof WakeTrigger, string>>] extends [never] ? true : false
>;

/**
 * Every key the type names that the schema does not is a mark code owns.
 *
 * The plan's lifecycle state, the fallback flag and the reason beside it,
 * the moment the day was amended, the mark that says the reveal has played,
 * and the mark that says a market item was bought: the app writes them and
 * the model never does.
 */
export type _PlanCodeOwnedKeys = Assert<
  SameKeys<
    Exclude<Extract<keyof Plan, string>, PlanSchemaKeys>,
    'state' | 'fallback' | 'fallbackReason' | 'amendedAt' | 'revealShownAt'
  >
>;
export type _MarketCodeOwnedKeys = Assert<
  SameKeys<Exclude<Extract<keyof MarketStockItem, string>, MarketSchemaKeys>, 'sold'>
>;

/** The shapes the model writes are the shapes the type declares. */
export type _QuestShapesMatch = Assert<SameKeys<QuestSchemaKeys, Extract<keyof Quest, string>>>;
export type _DungeonShapesMatch = Assert<
  SameKeys<DungeonSchemaKeys, Extract<keyof Dungeon, string>>
>;
export type _SealedShapesMatch = Assert<
  SameKeys<SealedSchemaKeys, Extract<keyof SealedEvent, string>>
>;
export type _ContingencyShapesMatch = Assert<
  SameKeys<ContingencySchemaKeys, Extract<keyof ContingencyRule, string>>
>;
export type _CardShapesMatch = Assert<SameKeys<CardSchemaKeys, Extract<keyof QuestionCard, string>>>;
export type _GateShapesMatch = Assert<SameKeys<GateSchemaKeys, Extract<keyof GatePoolItem, string>>>;
export type _WakeShapesMatch = Assert<
  SameKeys<WakeSchemaKeys, Extract<keyof WakeTrigger, string>>
>;

describe('the plan schema and the plan type', () => {
  it('strips the marks code owns', () => {
    // The model must not be able to set the plan's state, the fallback flag,
    // the moment the day was amended or the reveal mark.
    const parsed = PlanSchema.parse({
      ...validPlan(),
      state: 'active',
      fallback: false,
      amendedAt: 123,
      revealShownAt: 456,
    });
    expect(parsed).not.toHaveProperty('state');
    expect(parsed).not.toHaveProperty('fallback');
    expect(parsed).not.toHaveProperty('amendedAt');
    expect(parsed).not.toHaveProperty('revealShownAt');
  });

  it('strips the mark that says a market item was bought', () => {
    // The shelf is a shelf: an item that has been bought is gone, and the
    // app owns that, not the model.
    const parsed = MarketStockItemSchema.parse({
      id: 'm1',
      name: 'A reroll',
      type: 'quest-reroll',
      price: 100,
      currency: 'gold',
      description: 'Another chance at one quest.',
      effect: { type: 'reroll-quest', questId: 'q1' },
      sold: true,
    });
    expect(parsed).not.toHaveProperty('sold');
  });

  it('never lets a model write the reveal mark', () => {
    // A plan that arrives with the mark set never shows its reveal: the
    // user gets a day with no ceremony, and the mark says it is done.
    const result = validatePlan({ ...validPlan(), revealShownAt: 999 }, { mode: 'standard' });
    expect(result.ok).toBe(true);
    expect(result.plan?.revealShownAt).toBeUndefined();
  });

  it('strips the flag that meant nothing', () => {
    // The quest's sealed flag was read from the runtime, not from the plan.
    // The schema asked the model for it on every quest and nothing read it.
    const parsed = QuestSchema.parse({
      ...validPlan().dungeons[0]?.floors[0],
      sealed: true,
    });
    expect(parsed).not.toHaveProperty('sealed');
  });
});

describe('the fallback plan', () => {
  it('does not inherit the reveal mark of the day it was built from', () => {
    // The fallback is yesterday's day, made lighter. Yesterday's reveal has
    // already played, and the mark travelled with the plan: the new day
    // inherited it and never showed its own reveal.
    const previous = { ...validPlan(), revealShownAt: 1000, amendedAt: 900 };
    const fallback = scaleDownPlan(previous, 'standard');
    expect(fallback.revealShownAt).toBeUndefined();
    expect(fallback.amendedAt).toBeUndefined();
  });

  it('does not inherit the mark through the validator either', () => {
    const previous = { ...validPlan(), revealShownAt: 1000 };
    const result = validatePlan(scaleDownPlan(previous, 'standard'), { mode: 'standard' });
    expect(result.plan?.revealShownAt).toBeUndefined();
  });
});

describe('the awakening answer', () => {
  it('has to carry something', () => {
    // An empty answer is a call that did not happen. Without the rule, the
    // one distillation the letter ever gets was spent on nothing.
    expect(AwakeningSchema.safeParse({}).success).toBe(false);
    expect(AwakeningSchema.safeParse({ profile: { goals: ['run'] } }).success).toBe(true);
    expect(AwakeningSchema.safeParse({ profile: {} }).success).toBe(false);
    // An empty list is not a fact either.
    expect(AwakeningSchema.safeParse({ profile: { goals: [] } }).success).toBe(false);
    expect(AwakeningSchema.safeParse({ profile: { baseline: '  ' } }).success).toBe(false);
  });

  it('does not stamp the mark when nothing was learned', () => {
    const world = worldWithPlan(validPlan());
    const next = applyAwakening(world, {}, 1000);
    expect(next.profile.distilledAt).toBeUndefined();
  });

  it('stamps the mark when something was learned', () => {
    const world = worldWithPlan(validPlan());
    const next = applyAwakening(world, { profile: { goals: ['run'] } }, 1000);
    expect(next.profile.distilledAt).toBe(1000);
  });

  it('answers to the same rule as the weekly review', () => {
    // The review was given the rule; the distillation was not.
    expect(WeeklyReviewSchema.safeParse({}).success).toBe(false);
    expect(AwakeningSchema.safeParse({}).success).toBe(false);
  });
});

describe('the nightly prompt', () => {
  const nightly = nightlyPlanningPrompt({
    date: '2026-01-02',
    mode: 'standard',
    persona: 'system',
    daysMissed: 0,
    recentQuestTitles: [],
    maxDailyEffortMinutes: 180,
  });

  it('teaches the sealed quest as the object the schema wants', () => {
    // The template used to say "a whole quest object" where an object had
    // to be. A model that follows the template wrote a string, and the
    // schema refused the plan.
    expect(nightly).toContain('"quest": {');
    expect(nightly).toContain('"question": {');
    expect(nightly).not.toContain('"quest": "a whole quest object"');
    expect(nightly).not.toContain('"question": "a whole question card object"');
  });

  it('says where the reply lines of a sealed quest live', () => {
    // The quest carries no reply lines. The plan's map carries them, keyed
    // by the quest id.
    expect(nightly).toContain('replyLines map');
  });

  it('teaches the entry condition of the dungeon as a condition', () => {
    // plan.md 7.2 — a dungeon has an entry condition, and code reads it. The
    // template used to ask for a line of prose, and a line of prose is
    // nothing code can evaluate.
    expect(nightly).toContain('"entryCondition": {');
    expect(nightly).not.toContain('"entryCondition": "string');
  });

  it('says where the user stands when the dungeon is ranked', () => {
    // plan.md 7.2 — the rank of the dungeon follows the rank of the user, and
    // the letter is on the screen.
    const ranked = nightlyPlanningPrompt({
      date: '2026-01-02',
      mode: 'standard',
      persona: 'system',
      daysMissed: 0,
      recentQuestTitles: [],
      maxDailyEffortMinutes: 180,
      userRank: 'C',
    });
    expect(ranked).toContain('The user is C.');
  });
});

describe('the dungeon the model writes', () => {
  it('takes a condition for its entry, not a line of prose', () => {
    // The schema and the engine agree: the entry condition is one of the
    // conditions code can evaluate.
    const dungeon = validPlan().dungeons[0]!;
    expect(
      DungeonSchema.safeParse({ ...dungeon, entryCondition: { type: 'streak-at-least', days: 7 } })
        .success,
    ).toBe(true);
    expect(DungeonSchema.safeParse({ ...dungeon, entryCondition: 'after the first quest' }).success).toBe(
      false,
    );
  });
});

describe('the identity vote', () => {
  it('reaches the digest', () => {
    // plan.md 11 — every action is a vote for who the user is becoming.
    const plan = validPlan();
    const digest = buildDayDigest({
      plan,
      day: { date: plan.date, state: 'closed' },
      quests: [
        { questId: 'f1', state: 'completed', pausedMinutes: 0 },
        { questId: 'f2', state: 'completed', pausedMinutes: 0 },
      ],
      dungeons: [],
      daysMissed: 0,
      rewards: { xp: 0, gold: 0, keys: 0 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
    });
    const voted = digest.quests.find((quest) => quest.questId === 'f1');
    expect(voted?.identityVote).toBe(plan.dungeons[0]?.floors[0]?.identityVote);
  });

  it('is written down when the day closes', () => {
    const plan = validPlan();
    const digest = buildDayDigest({
      plan,
      day: { date: plan.date, state: 'closed' },
      quests: [{ questId: 'f1', state: 'completed', pausedMinutes: 0 }],
      dungeons: [],
      daysMissed: 0,
      rewards: { xp: 0, gold: 0, keys: 0 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
    });
    const files = journalDay(createMemoryFiles(Date.now()), digest);
    const identity = files.find((file) => file.path === 'user/identity.md');
    expect(identity?.body).toContain(plan.dungeons[0]?.floors[0]?.identityVote ?? '');
  });

  it('reaches the next prompt', () => {
    const files = createMemoryFiles(Date.now());
    const withVotes = files.map((file) =>
      file.path === 'user/identity.md'
        ? { ...file, body: '## identity\n\n- 2026-01-01 · The walk — the person who keeps going\n' }
        : file,
    );
    expect(identityVotes(withVotes)).toEqual([
      '2026-01-01 · The walk — the person who keeps going',
    ]);
    expect(identityVotes(files)).toEqual([]);
  });
});
