/**
 * THE SYSTEM — the plan schema.
 *
 * This is the contract between the AI (brain) and the app (stage).
 * Source of truth: docs/plan.md 6.1 (what a plan contains) and 13 (frozen
 * versus free). Anything not expressible here is not part of the UI grammar.
 *
 * The schema checks SHAPE. The validator (validator.ts) checks BOUNDS,
 * BUDGETS and the SAFETY FLOOR.
 */

import { z } from 'zod';

/**
 * The ids the model writes.
 *
 * An id is a key in a table the engine keeps: the quest runtimes, the
 * question queue, the rules that fired, the shelf, the plan book. It is also
 * part of a path — "dungeons.d1.floors.f1.title" — and that path is read by
 * the model on the next night.
 *
 * So an id is short, and it is made of the characters a key can hold: no
 * spaces, no line breaks, nothing that can be read as part of a path or a
 * query. A model that writes "Morning Walk" as an id is told what an id may
 * look like and writes it again; the answer is bounced back with the rule,
 * not silently rewritten, because every id is named in a dozen places and
 * one renamed id is one broken reference.
 *
 * The length is a bound on the input as much as on the key: an id of five
 * thousand characters is not a name, and the world should not have to carry
 * it.
 */
export const MAX_ID_LENGTH = 64;

/** The characters an id may hold. */
export const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:~-]*$/;

/** The id the model writes. */
export const IdSchema = z
  .string()
  .min(1)
  .max(MAX_ID_LENGTH)
  .regex(
    ID_PATTERN,
    'Ids are short and plain: letters, digits, dashes, underscores, dots and colons, and no spaces',
  );

export const DayTypeSchema = z.enum(['normal', 'boss-day', 'recovery', 'rest', 'catch-up']);
export const RankSchema = z.enum(['E', 'D', 'C', 'B', 'A', 'S']);
export const VerificationSchema = z.enum(['self-report', 'usage-data', 'health-connect']);
export const TimerKindSchema = z.enum(['start-within', 'finish-by']);
export const QuestionTypeSchema = z.enum(['single-choice', 'multi-select', 'slider', 'ranking', 'short-text']);

export const QuestTargetSchema = z.object({
  value: z.number().finite().nonnegative(),
  unit: z.string().min(1).max(40),
});

export const QuestTimerSchema = z.object({
  kind: TimerKindSchema,
  minutes: z.number().finite().positive(),
  deadline: z.string().optional(),
});

export const QuestRewardSchema = z.object({
  xp: z.number().finite().nonnegative(),
  gold: z.number().finite().nonnegative(),
  keys: z.number().finite().nonnegative(),
});

export const QuestStakesSchema = z.object({
  xp: z.number().finite().nonnegative(),
  gold: z.number().finite().nonnegative(),
  keys: z.number().finite().nonnegative(),
  rankStep: z.boolean().optional(),
});

export const QuestSchema = z.object({
  id: IdSchema,
  title: z.string().min(1).max(80),
  objective: z.string().min(1).max(240),
  target: QuestTargetSchema,
  timer: QuestTimerSchema,
  reward: QuestRewardSchema,
  stakes: QuestStakesSchema.optional(),
  cue: z.string().min(1).max(160),
  twoMinute: z.object({
    title: z.string().min(1).max(80),
    objective: z.string().min(1).max(240),
    target: QuestTargetSchema,
  }),
  identityVote: z.string().min(1).max(160),
  needTag: z.string().min(1).max(60),
  verification: VerificationSchema,
  predictedCompletion: z.number().min(0).max(1),
  floorId: IdSchema.optional(),
  /** Marks the boss floor of a dungeon. It must be the last floor. */
  isBoss: z.boolean().optional(),
});

/**
 * The conditions code can evaluate.
 *
 * The model writes the condition; the phone decides whether it holds. The
 * same vocabulary drives the contingency rules, the wake triggers, the
 * sealed events and the entry condition of a dungeon, so a rule is written
 * once and means the same thing everywhere.
 */
export const ContingencyConditionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('all-quests-done-by'), time: z.string() }),
  z.object({ type: z.literal('quest-completed'), questId: IdSchema }),
  z.object({ type: z.literal('scroll-minutes-after'), minutes: z.number(), after: z.string() }),
  z.object({ type: z.literal('idle-minutes-after'), minutes: z.number(), after: z.string() }),
  z.object({ type: z.literal('completion-count'), count: z.number(), before: z.string() }),
  z.object({ type: z.literal('time-after'), time: z.string() }),
  z.object({ type: z.literal('time-before'), time: z.string() }),
  z.object({ type: z.literal('streak-at-least'), days: z.number() }),
  z.object({ type: z.literal('always') }),
]);

export const DungeonSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(80),
  rank: RankSchema,
  theme: z.string().min(1).max(120),
  /**
   * plan.md 7.2 — a dungeon is a dungeon with an entry condition.
   *
   * The condition is one the engine can evaluate, not a line of prose: the
   * dungeon waits until it holds. A condition the code cannot read is a
   * condition that never opens, so the shape is the one the engine runs.
   */
  entryCondition: ContingencyConditionSchema.optional(),
  /** Paid when the dungeon is cleared. The floor rewards are paid one by one. */
  reward: QuestRewardSchema,
  floors: z.array(QuestSchema).min(2).max(5),
  window: z.object({ start: z.string().min(1), end: z.string().min(1) }),
});

/**
 * The contingency effects the engine runs.
 *
 * The prompt teaches exactly these. A shape the prompt does not teach is a
 * shape the model will not write, and a shape the engine cannot carry is a
 * rule that never fires.
 */
export const CONTINGENCY_EFFECT_TYPES = ['reveal', 'fire-interrupt', 'fire-question'] as const;

/**
 * What a contingency rule does when its condition holds.
 *
 * plan.md 6.1 — "if everything is done by noon, reveal the bonus quest";
 * "if scrolling passes 40 minutes after 6pm, fire the interrupt". Those are
 * the three the engine runs: reveal a sealed event, make the System speak
 * now, or put a card in front of the user.
 *
 * There is no fourth. A shape the engine cannot carry is a rule that never
 * fires, and the plan would look complete while doing nothing.
 */
export const ContingencyEffectSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('reveal'), refId: IdSchema }),
  z.object({ type: z.literal('fire-interrupt'), refId: IdSchema }),
  z.object({ type: z.literal('fire-question'), refId: IdSchema }),
]);

export const ContingencyRuleSchema = z.object({
  id: IdSchema,
  condition: ContingencyConditionSchema,
  effect: ContingencyEffectSchema,
  fired: z.boolean().optional(),
});

export const QuestionOptionSchema = z.object({ id: IdSchema, label: z.string().min(1).max(120) });

export const QuestionCardSchema = z.object({
  id: IdSchema,
  type: QuestionTypeSchema,
  prompt: z.string().min(1).max(240),
  options: z.array(QuestionOptionSchema).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().optional(),
  unit: z.string().max(40).optional(),
  reason: z.string().min(1).max(240),
});

export const SealedEventSchema = z.object({
  id: IdSchema,
  kind: z.enum(['hidden-quest', 'interrupt', 'question']),
  window: z.object({ start: z.string().min(1), end: z.string().min(1) }),
  condition: ContingencyConditionSchema.optional(),
  quest: QuestSchema.optional(),
  question: QuestionCardSchema.optional(),
  cooldownMinutes: z.number().nonnegative().optional(),
  /**
   * The System's line when the event fires.
   *
   * design.md 15.4: the interrupt opens with one or two short sentences,
   * and they have to carry a fact ("You've been scrolling for 47
   * minutes"). The plan writes the line; when it does not, code derives
   * one from the condition.
   */
  systemLine: z.string().min(1).max(160).optional(),
});

export const ReplyLineSetSchema = z.object({
  onTime: z.string().min(1).max(200),
  late: z.string().min(1).max(200),
  partial: z.string().min(1).max(200),
  streak: z.string().min(1).max(200),
  personalBest: z.string().min(1).max(200),
  dodged: z.string().min(1).max(200),
});

export const ReplyLinesSchema = z.record(z.string(), ReplyLineSetSchema);

/**
 * The market effects code can deliver.
 *
 * The shape only: the bounds belong to the validator, which can say why an
 * effect was refused in words the model can act on. A boost that multiplies
 * nothing is refused there, and refused again at the point of sale.
 */
export const MarketEffectSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('shield-missed-day') }),
  z.object({ type: z.literal('reroll-quest'), questId: IdSchema }),
  z.object({ type: z.literal('rest-day'), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  z.object({ type: z.literal('xp-boost'), multiplier: z.number(), minutes: z.number() }),
  z.object({ type: z.literal('lift-cooldown'), minutes: z.number() }),
  z.object({ type: z.literal('unlock-dungeon'), dungeonId: IdSchema }),
]);

export const MarketStockItemSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(80),
  type: z.enum([
    'streak-shield',
    'quest-reroll',
    'rest-day-pass',
    'xp-boost',
    'cooldown-lift',
    'access-unlock',
    'shard-exchange',
  ]),
  price: z.number().finite().nonnegative(),
  currency: z.enum(['gold', 'keys', 'shards']),
  description: z.string().min(1).max(240),
  effect: MarketEffectSchema.optional(),
});

export const WakeTriggerSchema = z.object({
  id: IdSchema,
  reason: z.enum(['illness', 'travel', 'schedule-change', 'user-replan-request', 'plan-authored']),
  condition: ContingencyConditionSchema.optional(),
});

export const GatePoolItemSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(80),
  description: z.string().min(1).max(240),
  rarity: z.enum(['common', 'rare', 'epic', 'legendary']),
  glyph: z.string().min(1).max(40),
  hint: z.string().max(200).optional(),
});

export const PlanSchema = z.object({
  id: IdSchema,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dayType: DayTypeSchema,
  focus: z.string().min(1).max(160),
  focusNeed: z.string().min(1).max(60),
  dungeons: z.array(DungeonSchema).max(4),
  quests: z.array(QuestSchema).max(12),
  sealed: z.array(SealedEventSchema).max(12),
  contingencies: z.array(ContingencyRuleSchema).max(24),
  questionCards: z.array(QuestionCardSchema).max(6),
  replyLines: ReplyLinesSchema,
  gateTheme: z.string().min(1).max(160),
  gatePool: z.array(GatePoolItemSchema).max(24).optional().default([]),
  marketStock: z.array(MarketStockItemSchema).max(24),
  wakeTriggers: z.array(WakeTriggerSchema).max(8),
  predictions: z.object({ dayCompletion: z.number().min(0).max(1) }),
  /**
   * plan.md 6.3 step 8 — the plan carries the reason it was written. The
   * decision log is written from this, so it has to be short and it has to
   * be the AI's own words.
   */
  decision: z.string().min(1).max(400).optional(),
  /**
   * The marks code owns are not in this schema.
   *
   * The plan's lifecycle state, the fallback flag, the moment the day was
   * amended and the mark that says the Plan reveal has already played are
   * written by the app. A schema that accepted them would let the model set
   * them, and a plan that arrives with the reveal mark set never shows its
   * reveal. Zod strips the keys the schema does not name, so a model that
   * writes one loses it and the app's own mark is the only one that counts.
   */
});

export type PlanInput = z.input<typeof PlanSchema>;
export type PlanOutput = z.output<typeof PlanSchema>;

/**
 * plan.md 6.2 — one or two days per plan, according to a user setting.
 *
 * A longer plan is one model call that carries more than one day, so the
 * shape of the answer is a list of days.
 */
export const PlanSetSchema = z.object({
  plans: z.array(PlanSchema).min(1).max(2),
});

export type PlanSetInput = z.input<typeof PlanSetSchema>;
export type PlanSetOutput = z.output<typeof PlanSetSchema>;
