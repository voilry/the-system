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
import { INTERRUPT_RULES, PLAN_LIMITS, SAFETY_FLOOR, STAKE_CEILINGS } from '../src/engine/budgets';
import { CONTINGENCY_EFFECT_TYPES } from '../src/engine/planSchema';

const nightly = nightlyPlanningPrompt({
  date: '2026-01-02',
  mode: 'standard',
  persona: 'system',
  daysMissed: 0,
  recentQuestTitles: [],
  maxDailyEffortMinutes: 180,
});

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
});
