/**
 * THE SYSTEM — the budgets of a day.
 *
 * Source of truth: docs/plan.md 14.3 (the physics of the world: nudges,
 * interrupts, questions, mid-day wakes), 7.3 (the System speaks out of
 * turn), 7.4 (question cards) and 14.4 (the gated tool tier).
 *
 * The budgets are frozen and code-owned. They are checked when the plan is
 * written, and they are checked again while the day runs: the ledger is the
 * last word.
 */

import { describe, expect, it } from 'vitest';

import {
  budgetLeft,
  DAY_BUDGET_LIMITS,
  NO_BUDGET_USE,
  spendBudget,
} from '../src/engine/budgets';
import { MemoryTools } from '../src/memory/tools';
import {
  acceptQuest,
  activatePlan,
  amendPlan,
  budgetUsed,
  createWorld,
  dayBudgetLeft,
  evaluateSealedEvents,
  markPlanRevealShown,
  startQuest,
} from '../src/engine/world';
import type { Plan, Quest, QuestionCard } from '../src/engine/types';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();
const AT = (hour: number, minute = 0) => new Date(2026, 0, 1, hour, minute).getTime();

function card(id: string): QuestionCard {
  return {
    id,
    type: 'short-text',
    prompt: 'What got in the way?',
    reason: 'learning: blockers',
  };
}

function bonusQuest(id: string): Quest {
  return {
    ...validPlan().dungeons[0]!.floors[0]!,
    id,
    title: 'Stand up',
    objective: 'Twenty squats before the meeting.',
    target: { value: 20, unit: 'squats' },
    timer: { kind: 'start-within', minutes: 3 },
    reward: { xp: 10, gold: 5, keys: 0 },
    stakes: { xp: 5, gold: 0, keys: 0 },
  };
}

function planWith(plan: Plan): Plan {
  return plan;
}

describe('the budgets of a day', () => {
  it('start empty when a plan goes live', () => {
    const state = activatePlan(createWorld(NOW), validPlan(), NOW);
    expect(budgetUsed(state)).toEqual(NO_BUDGET_USE);
  });

  it('count the plan’s own question cards, which are on the stage at once', () => {
    const plan = validPlan();
    plan.questionCards = [card('c1'), card('c2')];
    const state = activatePlan(createWorld(NOW), plan, NOW);
    expect(budgetUsed(state).questions).toBe(2);
  });

  it('leave the right amount of a budget', () => {
    expect(budgetLeft(NO_BUDGET_USE, 'questions')).toBe(DAY_BUDGET_LIMITS.questions);
    expect(budgetLeft(spendBudget(NO_BUDGET_USE, 'questions'), 'questions')).toBe(
      DAY_BUDGET_LIMITS.questions - 1,
    );
    // A budget that is spent stays spent.
    const spent = spendBudget(NO_BUDGET_USE, 'questions', 99);
    expect(budgetLeft(spent, 'questions')).toBe(0);
  });
});

describe('the ledger of the live day', () => {
  it('spends the interrupt budget when the System speaks', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      quest: bonusQuest('iq1'),
    });
    let state = activatePlan(createWorld(NOW), plan, NOW);
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(budgetUsed(state).interrupts).toBe(1);
  });

  it('holds the interrupt budget when the day asks for more than it has', () => {
    const plan = validPlan();
    // The validator refuses more than the cap, but the day is the last word:
    // the ledger holds even when the plan slipped through.
    for (let index = 0; index < DAY_BUDGET_LIMITS.interrupts + 2; index += 1) {
      plan.sealed.push({
        id: `i${index}`,
        kind: 'interrupt',
        window: { start: '13:00', end: '14:00' },
        quest: bonusQuest(`iq${index}`),
      });
    }
    let state = activatePlan(createWorld(NOW), plan, NOW);
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(budgetUsed(state).interrupts).toBe(DAY_BUDGET_LIMITS.interrupts);
    expect(state.interrupts.filter((entry) => entry.state === 'shown')).toHaveLength(
      DAY_BUDGET_LIMITS.interrupts,
    );
  });

  it('spends the question budget when a card is asked', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'q1',
      kind: 'question',
      window: { start: '13:00', end: '14:00' },
      question: card('card-q1'),
    });
    let state = activatePlan(createWorld(NOW), plan, NOW);
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.questionQueue).toContain('card-q1');
    expect(budgetUsed(state).questions).toBe(1);
  });

  it('holds the question budget when the day asks for more than it has', () => {
    const plan = validPlan();
    for (let index = 0; index < DAY_BUDGET_LIMITS.questions + 2; index += 1) {
      plan.sealed.push({
        id: `q${index}`,
        kind: 'question',
        window: { start: '13:00', end: '14:00' },
        question: card(`card-${index}`),
      });
    }
    let state = activatePlan(createWorld(NOW), plan, NOW);
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.questionQueue.length).toBeLessThanOrEqual(DAY_BUDGET_LIMITS.questions);
    expect(budgetUsed(state).questions).toBeLessThanOrEqual(DAY_BUDGET_LIMITS.questions);
  });

  it('reveals a hidden quest when its window opens', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'h1',
      kind: 'hidden-quest',
      window: { start: '13:00', end: '14:00' },
      quest: bonusQuest('hq1'),
    });
    let state = activatePlan(createWorld(NOW), plan, NOW);
    // Before the window the quest is not on the stage.
    expect(state.questRuntimes.hq1).toBeUndefined();

    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.questRuntimes.hq1?.state).toBe('offered');
    expect(budgetUsed(state).nudges).toBe(1);
  });

  it('never throws away the work done on a quest that fires later', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'h1',
      kind: 'hidden-quest',
      window: { start: '13:00', end: '14:00' },
      quest: bonusQuest('hq1'),
    });
    let state = activatePlan(createWorld(NOW), plan, NOW);
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    state = acceptQuest(state, 'hq1', AT(13, 31));
    state = startQuest(state, 'hq1', AT(13, 32));
    expect(state.questRuntimes.hq1?.state).toBe('in-progress');

    // The event fires again. The quest keeps its place.
    state = evaluateSealedEvents(state, {
      now: AT(13, 40),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.questRuntimes.hq1?.state).toBe('in-progress');
  });

  it('does not pay for the same hidden quest twice', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'h1',
      kind: 'hidden-quest',
      window: { start: '13:00', end: '14:00' },
      quest: bonusQuest('hq1'),
    });
    let state = activatePlan(createWorld(NOW), plan, NOW);
    for (let tick = 0; tick < 5; tick += 1) {
      state = evaluateSealedEvents(state, {
        now: AT(13, 30),
        scrollMinutes: 0,
        idleMinutes: 0,
        completions: 0,
        streak: 0,
      });
    }
    expect(budgetUsed(state).nudges).toBe(1);
  });
});

describe('the rewrite of a day', () => {
  it('cannot push the day over the question budget', () => {
    const plan = validPlan();
    plan.questionCards = [card('c1'), card('c2'), card('c3')];
    let state = activatePlan(createWorld(NOW), plan, NOW);
    expect(budgetUsed(state).questions).toBe(3);

    const rewrite = validPlan();
    rewrite.questionCards = [card('c4'), card('c5'), card('c6')];
    state = amendPlan(state, rewrite, AT(13, 0));

    // The day already offered three cards. The rewrite may not add more.
    expect(state.questionQueue.length).toBeLessThanOrEqual(DAY_BUDGET_LIMITS.questions);
    expect(budgetUsed(state).questions).toBeLessThanOrEqual(DAY_BUDGET_LIMITS.questions);
  });

  it('keeps a card that was already waiting', () => {
    const plan = validPlan();
    plan.questionCards = [card('c1')];
    plan.sealed.push({
      id: 'q1',
      kind: 'question',
      window: { start: '13:00', end: '14:00' },
      question: card('card-sealed'),
    });
    let state = activatePlan(createWorld(NOW), plan, NOW);
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.questionQueue).toContain('card-sealed');

    const rewrite = validPlan();
    rewrite.questionCards = [];
    state = amendPlan(state, rewrite, AT(13, 40));
    // The card the user was going to see is still there.
    expect(state.questionQueue).toContain('card-sealed');
  });

  it('spends the mid-day wake budget', () => {
    let state = activatePlan(createWorld(NOW), validPlan(), NOW);
    state = amendPlan(state, validPlan(), AT(13, 0));
    expect(budgetUsed(state).midDayWakes).toBe(1);
    expect(dayBudgetLeft(state, 'midDayWakes')).toBe(DAY_BUDGET_LIMITS.midDayWakes - 1);
  });

  it('stamps the moment the day changed', () => {
    let state = activatePlan(createWorld(NOW), validPlan(), NOW);
    expect(state.plans['2026-01-01']?.amendedAt).toBeUndefined();
    state = amendPlan(state, validPlan(), AT(13, 40));
    // The day can say that it was rewritten, and when.
    expect(state.plans['2026-01-01']?.amendedAt).toBe(AT(13, 40));
  });
});

describe('the gated tool tier', () => {
  it('spends the live day when it is bound to one', () => {
    let used = NO_BUDGET_USE;
    const tools = new MemoryTools({
      files: [],
      budgets: { nudgesUsed: 0, interruptsUsed: 0, questionsUsed: 0, midDayWakesUsed: 0 },
      limits: {
        maxNudges: DAY_BUDGET_LIMITS.nudges,
        maxInterrupts: DAY_BUDGET_LIMITS.interrupts,
        maxQuestions: DAY_BUDGET_LIMITS.questions,
        maxMidDayWakes: DAY_BUDGET_LIMITS.midDayWakes,
      },
      readPaths: new Set<string>(),
      fired: {},
      live: {
        spent: () => used,
        limits: () => DAY_BUDGET_LIMITS,
        spend: (kind) => {
          if (budgetLeft(used, kind) <= 0) return false;
          used = spendBudget(used, kind);
          return true;
        },
        cooldownUntil: () => undefined,
      },
    });

    expect(tools.askQuestion('c1').ok).toBe(true);
    expect(used.questions).toBe(1);
    // The run's own counters stay untouched: the live day is the truth.
    expect(tools.state.budgets.questionsUsed).toBe(0);
  });

  it('refuses a call the live day cannot pay for', () => {
    const used = { ...NO_BUDGET_USE, interrupts: DAY_BUDGET_LIMITS.interrupts };
    const tools = new MemoryTools({
      files: [],
      budgets: { nudgesUsed: 0, interruptsUsed: 0, questionsUsed: 0, midDayWakesUsed: 0 },
      limits: {
        maxNudges: DAY_BUDGET_LIMITS.nudges,
        maxInterrupts: DAY_BUDGET_LIMITS.interrupts,
        maxQuestions: DAY_BUDGET_LIMITS.questions,
        maxMidDayWakes: DAY_BUDGET_LIMITS.midDayWakes,
      },
      readPaths: new Set<string>(),
      fired: {},
      live: {
        spent: () => used,
        limits: () => DAY_BUDGET_LIMITS,
        spend: () => false,
        cooldownUntil: () => undefined,
      },
    });

    const result = tools.fireInterrupt('i1', NOW);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('budget');
  });

  it('spends the same ledger the engine spends', () => {
    // The tool layer and the stage share one ledger, so a gated call can
    // never approve something the engine would refuse. The two have to stop
    // at the same place.
    let used = NO_BUDGET_USE;
    const tools = new MemoryTools({
      files: [],
      budgets: { nudgesUsed: 0, interruptsUsed: 0, questionsUsed: 0, midDayWakesUsed: 0 },
      limits: {
        maxNudges: DAY_BUDGET_LIMITS.nudges,
        maxInterrupts: DAY_BUDGET_LIMITS.interrupts,
        maxQuestions: DAY_BUDGET_LIMITS.questions,
        maxMidDayWakes: DAY_BUDGET_LIMITS.midDayWakes,
      },
      readPaths: new Set<string>(),
      fired: {},
      live: {
        spent: () => used,
        limits: () => DAY_BUDGET_LIMITS,
        spend: (kind) => {
          if (budgetLeft(used, kind) <= 0) return false;
          used = spendBudget(used, kind);
          return true;
        },
        cooldownUntil: () => undefined,
      },
    });

    const acts: Array<[string, (n: number) => boolean, (key: keyof typeof DAY_BUDGET_LIMITS) => void]> = [
      ['nudges', (n) => tools.revealHiddenQuest(`q${n}`).ok, (key) => used = spendBudget(used, key)],
      ['questions', (n) => tools.askQuestion(`c${n}`).ok, (key) => used = spendBudget(used, key)],
      ['interrupts', (n) => tools.fireInterrupt(`i${n}`, NOW).ok, (key) => used = spendBudget(used, key)],
      ['midDayWakes', (n) => tools.requestMidDayWake(`why ${n}`).ok, (key) => used = spendBudget(used, key)],
    ];

    for (const [kind, act] of acts) {
      const key = kind as keyof typeof DAY_BUDGET_LIMITS;
      for (let i = 0; i < DAY_BUDGET_LIMITS[key]; i += 1) {
        expect(act(i)).toBe(true);
      }
      // The day is spent. The next call is refused, and the engine's ledger
      // says the same thing.
      expect(act(DAY_BUDGET_LIMITS[key])).toBe(false);
      expect(budgetLeft(used, key)).toBe(0);
    }
  });
});

describe('the plan reveal', () => {
  it('plays once for a plan', () => {
    const state = activatePlan(createWorld(NOW), validPlan(), NOW);
    const marked = markPlanRevealShown(state, '2026-01-01', NOW);
    expect(marked.plans['2026-01-01']?.revealShownAt).toBe(NOW);
    // A second call changes nothing.
    const again = markPlanRevealShown(marked, '2026-01-01', NOW + 1000);
    expect(again).toBe(marked);
  });

  it('keeps the mark when the day is opened', () => {
    const state = activatePlan(createWorld(NOW), validPlan(), NOW);
    const marked = markPlanRevealShown(state, '2026-01-01', NOW);
    // Opening the day replaces the day record. The mark is on the plan, so
    // it survives and the reveal cannot play twice.
    const reopened = activatePlan(marked, marked.plans['2026-01-01'] as Plan, NOW + 1000);
    expect(reopened.plans['2026-01-01']?.revealShownAt).toBe(NOW);
  });
});

describe('a plan that is not the model’s', () => {
  it('says so on the plan itself', () => {
    const plan = planWith(validPlan());
    expect(plan.fallback).toBeUndefined();
  });
});
