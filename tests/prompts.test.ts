/**
 * THE SYSTEM — the prompts and the schemas they teach.
 *
 * Source of truth: docs/plan.md 15 ("the nightly planning prompt ... is the
 * single most important text in the project") and 6.1 (what a plan
 * contains).
 *
 * The prompt defines the shape the model answers in, and the schema decides
 * what the engine will accept. When they drift apart the night is lost: a
 * shape the prompt does not teach is a shape the model never writes, and a
 * shape the schema accepts but the engine cannot carry is a rule that never
 * fires.
 *
 * These tests are the seam between the two.
 */

import { describe, expect, it } from 'vitest';

import { awakeningPrompt, nightlyPlanningPrompt, weeklyReviewPrompt } from '../src/ai/prompts/tasks';
import {
  INTERRUPT_RULES,
  MARKET_BOUNDS,
  MODE_RULES,
  PLAN_LIMITS,
  SAFETY_FLOOR,
  STAKE_CEILINGS,
} from '../src/engine/budgets';
import { CONTINGENCY_EFFECT_TYPES, PlanSchema } from '../src/engine/planSchema';
import { AwakeningSchema, WeeklyReviewSchema } from '../src/engine/reviewSchema';

const nightly = nightlyPlanningPrompt({
  date: '2026-01-02',
  mode: 'standard',
  persona: 'system',
  daysMissed: 0,
  recentQuestTitles: [],
  maxDailyEffortMinutes: 180,
});

/** The shape of one quest as the template teaches it. */
interface TemplateQuest {
  id: string;
  floorId?: string;
  isBoss?: boolean;
  verification: string;
}

/** The shape of a card as the template teaches it. */
interface TemplateCard {
  options?: unknown[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}

/** The plan the template shows the model. */
interface TemplatePlan {
  dungeons: Array<{ floors: TemplateQuest[] }>;
  quests: TemplateQuest[];
  sealed: Array<{
    cooldownMinutes?: number;
    question?: TemplateCard;
    quest?: TemplateQuest;
  }>;
  questionCards: TemplateCard[];
}

/**
 * The JSON the prompt shows the model.
 *
 * The template is a shape, and a shape that cannot be parsed is a shape the
 * model reads as prose. It is read here as JSON so the tests can look at
 * the fields the engine will read.
 */
function templateOf(prompt: string): TemplatePlan {
  const output = prompt.indexOf('# Output');
  const start = prompt.indexOf('{', output);
  const end = prompt.indexOf('\n# ', start);
  const block = prompt.slice(start, end < 0 ? undefined : end).trim();
  return JSON.parse(block) as TemplatePlan;
}

/**
 * The JSON a prompt shows the model.
 *
 * The review and the awakening write their shape out in full. The block is
 * read as JSON so the tests can look at the fields the engine will read.
 */
function jsonBlockOf(prompt: string): Record<string, unknown> {
  const start = prompt.lastIndexOf('\n{');
  const end = prompt.lastIndexOf('}');
  return JSON.parse(prompt.slice(start + 1, end + 1)) as Record<string, unknown>;
}

/** The fields a schema names. */
function schemaFields(schema: {
  toJSONSchema: (options: { target: 'draft-2020-12'; io: 'input' }) => unknown;
}): string[] {
  const json = schema.toJSONSchema({ target: 'draft-2020-12', io: 'input' }) as {
    properties?: Record<string, unknown>;
  };
  return Object.keys(json.properties ?? {}).sort();
}

describe('the nightly prompt', () => {
  it('teaches every contingency effect the engine runs', () => {
    for (const effect of CONTINGENCY_EFFECT_TYPES) {
      expect(nightly).toContain(`"${effect}"`);
    }
  });

  it('teaches every kind of question card', () => {
    for (const type of ['single-choice', 'multi-select', 'slider', 'ranking', 'short-text']) {
      expect(nightly).toContain(type);
    }
  });

  it('teaches the bound on the answers under a card', () => {
    expect(nightly).toContain(`at most ${PLAN_LIMITS.maxQuestionOptions}`);
  });

  it('teaches the bounds the code enforces', () => {
    expect(nightly).toContain(`${PLAN_LIMITS.minFloors} to ${PLAN_LIMITS.maxFloors} floors`);
    expect(nightly).toContain(`At most ${PLAN_LIMITS.maxStandaloneQuests} quests outside a dungeon`);
    expect(nightly).toContain(`${PLAN_LIMITS.maxInterruptEventsPerDay} interrupts`);
  });

  it('teaches that the effort cap counts the sealed quests', () => {
    // The cap is the day's promise. A hidden quest is part of the day.
    expect(nightly).toContain('sealed quests included');
  });

  it('teaches the safety floor and says it reaches the sealed quests', () => {
    expect(nightly).toContain(`${SAFETY_FLOOR.maxSingleQuestMinutes} minutes`);
    expect(nightly).toContain(`${SAFETY_FLOOR.maxHighIntensityQuestsPerDay} quests a day`);
    expect(nightly).toContain('safety floor reaches every quest the day carries, sealed ones included');
  });

  it('teaches the size of an interrupt', () => {
    expect(nightly).toContain(`${INTERRUPT_RULES.maxQuestMinutes} minutes`);
    expect(nightly).toContain(`${INTERRUPT_RULES.maxQuestTargetValue} repetitions`);
  });

  it('teaches the ceiling on the stakes', () => {
    // The validator refuses a stake above the ceiling, and a plan refused at
    // the last attempt loses the night.
    const stakes = STAKE_CEILINGS.standard;
    expect(nightly).toContain(`Per quest stake at most xp ${stakes.xp}`);
  });

  it('says why the day changed when the day is being rewritten', () => {
    const rewrite = nightlyPlanningPrompt({
      date: '2026-01-02',
      mode: 'standard',
      persona: 'system',
      daysMissed: 0,
      recentQuestTitles: [],
      maxDailyEffortMinutes: 180,
      rewrite: true,
      rewriteReason: 'the user is ill',
    });
    expect(rewrite).toContain('the user is ill');
    expect(rewrite).toContain('Rewrite the rest of');
  });

  it('teaches the two-day answer when the plan covers two days', () => {
    const two = nightlyPlanningPrompt({
      date: '2026-01-02',
      mode: 'standard',
      persona: 'system',
      daysMissed: 0,
      recentQuestTitles: [],
      maxDailyEffortMinutes: 180,
      dates: ['2026-01-02', '2026-01-03'],
    });
    expect(two).toContain('"plans"');
    expect(two).toContain('2026-01-03');
  });

  it('names the day the override belongs to', () => {
    // An override lasts until the day it was set on closes, so the model has
    // to know which day of a two-day answer it shapes. A prompt that says
    // "the user is sick" and nothing else writes two sick days.
    const sick = nightlyPlanningPrompt({
      date: '2026-01-02',
      mode: 'standard',
      persona: 'system',
      daysMissed: 0,
      recentQuestTitles: [],
      maxDailyEffortMinutes: 180,
      dates: ['2026-01-02', '2026-01-03'],
      override: 'sick',
      overrideDate: '2026-01-02',
    });
    expect(sick).toContain('an override for 2026-01-02');
    expect(sick).toContain('Nothing is at stake on 2026-01-02');
    expect(sick).toContain('These rules are for 2026-01-02 only');
  });

  it('gives each day of a two-day answer its own effort cap', () => {
    // The cap belongs to code, so the prompt teaches the number code will
    // enforce: the sick day gets the sick cap and the normal day gets the
    // normal one.
    const sick = nightlyPlanningPrompt({
      date: '2026-01-02',
      mode: 'standard',
      persona: 'system',
      daysMissed: 0,
      recentQuestTitles: [],
      maxDailyEffortMinutes: 180,
      dates: ['2026-01-02', '2026-01-03'],
      override: 'sick',
      overrideDate: '2026-01-02',
    });
    expect(sick).toContain('Total daily effort on 2026-01-02 at most 54 minutes');
    expect(sick).toContain('Total daily effort on 2026-01-03 at most 180 minutes');
  });

  it('says when the whole day is being written because it has not opened yet', () => {
    const waiting = nightlyPlanningPrompt({
      date: '2026-01-02',
      mode: 'standard',
      persona: 'system',
      daysMissed: 0,
      recentQuestTitles: [],
      maxDailyEffortMinutes: 180,
      rewrite: true,
      rewriteWholeDay: true,
      rewriteReason: 'the user is ill',
    });
    expect(waiting).toContain('Write the whole day for 2026-01-02');
    expect(waiting).toContain('nothing has been started');
  });

  it('teaches the target completion of the mode', () => {
    // The validator warns when the day's prediction is far from the mode's
    // target, and the model cannot guess the number it is asked to land on.
    expect(nightly).toContain(
      `The mode's target completion for a day is ${MODE_RULES.standard.targetCompletion}`,
    );
  });

  it('teaches the rest cadence', () => {
    // Three full days and the fourth has to be recovery, rest or catch-up.
    // The prompt used to leave the rule to the safety floor, which names it
    // but not the number code enforces.
    expect(nightly).toContain(
      `At most ${SAFETY_FLOOR.maxConsecutiveNonRestDays} days in a row may be a normal day or a boss day`,
    );
  });

  it('teaches the quiet hours an interrupt cannot cross', () => {
    expect(nightly).toContain(INTERRUPT_RULES.quietHours.start);
    expect(nightly).toContain(INTERRUPT_RULES.quietHours.end);
  });

  it('teaches the decline cooldown the code enforces', () => {
    expect(nightly).toContain(`${INTERRUPT_RULES.declineCooldownMinutes} minutes`);
  });

  it('teaches the rank rule of the mode', () => {
    // Standard and Hard never drop a rank. No Mercy does.
    expect(nightly).toContain('This mode never drops a rank');
    const mercy = nightlyPlanningPrompt({
      date: '2026-01-02',
      mode: 'no-mercy',
      persona: 'system',
      daysMissed: 0,
      recentQuestTitles: [],
      maxDailyEffortMinutes: 180,
    });
    expect(mercy).toContain('This mode can drop a rank');
  });

  it('teaches that a sealed question is one of the day’s cards', () => {
    expect(nightly).toContain('A question sealed behind an event is one of the cards');
  });

  it('teaches that every id in the day is its own', () => {
    // The quest runtimes, the card queue and the fired rules are all keyed
    // by id, so two entries that share one id overwrite each other.
    expect(nightly).toContain('Every id in the day is its own.');
  });

  it('teaches that a wake trigger waits for its moment', () => {
    expect(nightly).toContain('Never the always condition');
  });

  it('teaches that a contingency effect has to fit its sealed content', () => {
    expect(nightly).toContain('The effect has to fit the content it points at');
  });

  it('teaches that a target in minutes fits inside the timer', () => {
    expect(nightly).toContain(
      'A target in minutes never asks for more minutes than the timer holds.',
    );
  });

  it('teaches the bounds of the market effects', () => {
    // The boost and the lift used to be hardcoded in the validator, so the
    // prompt could not teach them and the model guessed.
    expect(nightly).toContain(
      `An xp boost multiplies xp by at most ${MARKET_BOUNDS.xpBoostMultiplier}`,
    );
    expect(nightly).toContain(
      `A cooldown lift lifts at most ${INTERRUPT_RULES.declineCooldownMinutes} minutes`,
    );
  });
});

describe('the verification methods the prompt offers', () => {
  it('are self-report alone when the user has shared nothing', () => {
    // plan.md 16.4 — the user chooses which signals are shared, and the
    // validator refuses a quest verified by a signal that is not shared.
    const template = templateOf(nightly);
    expect(template.quests[0]?.verification).toBe('self-report');
    expect(nightly).toContain('Usage Access is not shared');
    expect(nightly).toContain('Health Connect is not shared');
  });

  it('open when the signals are shared', () => {
    const shared = nightlyPlanningPrompt({
      date: '2026-01-02',
      mode: 'standard',
      persona: 'system',
      daysMissed: 0,
      recentQuestTitles: [],
      maxDailyEffortMinutes: 180,
      sharedUsage: true,
      sharedHealth: true,
    });
    const template = templateOf(shared);
    expect(template.quests[0]?.verification).toBe('self-report | usage-data | health-connect');
    expect(shared).toContain('Every method is open.');
  });

  it('open one at a time when one signal is shared', () => {
    const usage = nightlyPlanningPrompt({
      date: '2026-01-02',
      mode: 'standard',
      persona: 'system',
      daysMissed: 0,
      recentQuestTitles: [],
      maxDailyEffortMinutes: 180,
      sharedUsage: true,
    });
    const template = templateOf(usage);
    expect(template.quests[0]?.verification).toBe('self-report | usage-data');
    expect(usage).toContain('Health Connect is not shared');
  });
});

describe('the plan template', () => {
  it('is JSON the model can read', () => {
    // A shape that cannot be parsed is a shape the model reads as prose.
    expect(() => templateOf(nightly)).not.toThrow();
  });

  it('names the fields the plan schema names', () => {
    // The prompt is what the model reads when the provider has no
    // structured-output mode, and the schema is what the app accepts. The
    // two have to name the same fields, or one of them is a lie.
    const taught = Object.keys(templateOf(nightly) as unknown as Record<string, unknown>).sort();
    expect(taught).toEqual(schemaFields(PlanSchema));
  });

  it('teaches a standalone quest without a floor id', () => {
    // The template used to teach only the floor, so a standalone quest had
    // to guess what to leave out. A quest outside a dungeon that carries a
    // floor id belongs to a dungeon that does not exist.
    const template = templateOf(nightly);
    const quest = template.quests[0];
    expect(quest).toBeDefined();
    expect(quest?.floorId).toBeUndefined();
    expect(quest?.isBoss).toBeUndefined();
    expect(nightly).toContain('A quest outside a dungeon is written like a floor without the floor id');
  });

  it('teaches the floor shape inside a dungeon', () => {
    const template = templateOf(nightly);
    const floors = template.dungeons[0]?.floors ?? [];
    expect(floors.length).toBeGreaterThanOrEqual(PLAN_LIMITS.minFloors);
    expect(floors[0]?.floorId).toBe('the dungeon id');
    // The boss floor is last.
    expect(floors[floors.length - 1]?.isBoss).toBe(true);
  });

  it('teaches the decline cooldown the code owns', () => {
    const template = templateOf(nightly);
    expect(template.sealed[0]?.cooldownMinutes).toBe(INTERRUPT_RULES.declineCooldownMinutes);
  });

  it('teaches the bounds of a sealed slider card', () => {
    // A sealed slider with no min and no max is refused by the validator,
    // and the template used to leave the fields out of the sealed card.
    const template = templateOf(nightly);
    const card = template.sealed[0]?.question;
    expect(card?.min).toBeDefined();
    expect(card?.max).toBeDefined();
    expect(card?.step).toBeDefined();
    expect(card?.unit).toBeDefined();
  });

  it('teaches two answers under a card', () => {
    const template = templateOf(nightly);
    expect((template.questionCards[0]?.options?.length ?? 0)).toBeGreaterThanOrEqual(2);
    expect((template.sealed[0]?.question?.options?.length ?? 0)).toBeGreaterThanOrEqual(2);
  });

  it('teaches the kinds the answer is filed by', () => {
    // plan.md 7.4 — the hidden reason says where the answer is filed. The
    // prompt showed one example and the model wrote that one every time.
    expect(nightly).toContain('"goal"');
    expect(nightly).toContain('"learning"');
    expect(nightly).toContain('The hidden reason of a card is');
  });
});

describe('the weekly review prompt', () => {
  const review = weeklyReviewPrompt({
    mode: 'standard',
    persona: 'system',
    daysSinceReview: 7,
  });

  it('teaches every shape the review answers in', () => {
    for (const key of ['summary', 'patterns', 'needsMap', 'stats', 'titles', 'sets', 'class', 'handoff']) {
      expect(review).toContain(`"${key}"`);
    }
  });

  it('says the set size the code enforces', () => {
    expect(review).toContain(`${PLAN_LIMITS.minSetSize} and ${PLAN_LIMITS.maxSetSize} entries`);
  });

  it('puts the needs the week served in front of the review', () => {
    // plan.md 10.4 — the review checks the balance of the needs, and it can
    // only do that if the days say which need they served.
    const withEvidence = weeklyReviewPrompt({
      mode: 'standard',
      persona: 'system',
      daysSinceReview: 7,
      digests: [
        {
          date: '2026-01-01',
          dayType: 'normal',
          focus: 'run',
          focusNeed: 'physiological',
          daysMissed: 0,
          quests: [
            {
              questId: 'q1',
              title: 'Morning run',
              needTag: 'physiological',
              state: 'completed',
              predicted: 0.8,
              actual: 1,
            },
          ],
          dungeons: [],
          rewards: { xp: 0, gold: 0, keys: 0 },
          penalties: { xp: 0, gold: 0, rankDrop: false },
        },
      ],
    });
    expect(withEvidence).toContain('need physiological');
    expect(withEvidence).toContain('needs physiological');
  });

  it('forbids prose', () => {
    // The nightly prompt says it, the review did not. A model that answers
    // with a paragraph gives the parser nothing to read.
    expect(review).toContain('No prose. No markdown fence.');
  });

  it('teaches the caps the review answers inside', () => {
    expect(review).toContain('At most 4 titles and 4 sets.');
  });

  it('teaches the target the difficulty is tuned toward', () => {
    expect(review).toContain(`The mode's target completion is ${MODE_RULES.standard.targetCompletion}`);
  });

  it('names the fields the review schema names', () => {
    const taught = Object.keys(jsonBlockOf(review)).sort();
    expect(taught).toEqual(schemaFields(WeeklyReviewSchema));
  });

  it('says that an answer with nothing in it is refused', () => {
    // The schema refuses an empty review, and the model was never told.
    expect(review).toContain('The answer carries at least one thing');
    expect(review).toContain('An answer with nothing in it is refused.');
  });
});

describe('the awakening prompt', () => {
  const awakening = awakeningPrompt({
    persona: 'system',
    mode: 'standard',
    letter: 'I want to run again.',
    goals: ['run'],
    baseline: '',
    schedule: '',
    failures: '',
  });

  it('teaches the profile lines the engine reads every night', () => {
    for (const key of ['goals', 'baseline', 'constraints', 'works', 'fails', 'avoid', 'observations']) {
      expect(awakening).toContain(`"${key}"`);
    }
  });

  it('teaches the schedule line of the profile', () => {
    // The schema and the engine both carry it. A prompt that leaves it out
    // loses the model's reading of the user's day.
    expect(awakening).toContain('"schedule"');
  });

  it('gives the model the letter the user wrote', () => {
    expect(awakening).toContain('I want to run again.');
  });

  it('forbids prose', () => {
    expect(awakening).toContain('No prose. No markdown fence.');
  });

  it('teaches the size of a set', () => {
    // The schema refuses a set outside six to twelve, and the awakening
    // prompt did not say so.
    expect(awakening).toContain(
      `A set\nholds between ${PLAN_LIMITS.minSetSize} and ${PLAN_LIMITS.maxSetSize} entries`,
    );
  });

  it('teaches the caps the distillation answers inside', () => {
    expect(awakening).toContain('At most 4 titles and 4 sets.');
  });

  it('names the fields the awakening schema names', () => {
    const taught = Object.keys(jsonBlockOf(awakening)).sort();
    expect(taught).toEqual(schemaFields(AwakeningSchema));
  });

  it('says that an answer with nothing in it is refused', () => {
    // The schema refuses an empty distillation, and the model was never told.
    expect(awakening).toContain('The answer carries at least one thing');
    expect(awakening).toContain('An answer with nothing in it is refused.');
  });
});
