/**
 * THE SYSTEM — sealed content.
 *
 * Source of truth: docs/plan.md 6.1 (the plan holds sealed content), 6.5
 * (hidden quests and interrupts), 7.3 (the System speaks out of turn) and
 * 14.3 (the budgets of the day).
 *
 * A sealed quest is a quest like any other once it has been revealed: it can
 * be accepted, run, completed and paid. The day it belongs to counts it.
 */

import { describe, expect, it } from 'vitest';

import { PLAN_LIMITS } from '../src/engine/budgets';
import { mulberry32 } from '../src/engine/economy';
import { deriveSystemLine, systemLineFor } from '../src/domain/lines';
import {
  acceptInterrupt,
  acceptQuest,
  activatePlan,
  amendPlan,
  closeDay,
  completeQuest,
  createWorld,
  declineInterrupt,
  dayQuests,
  evaluateSealedEvents,
  expireQuests,
  findQuest,
  noteUsage,
  startQuest,
  usageFactsFor,
  usageFactsFrom,
} from '../src/engine/world';
import type { Plan, Quest } from '../src/engine/types';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();
const AT = (hour: number, minute = 0) => new Date(2026, 0, 1, hour, minute).getTime();

function interruptQuest(id: string): Quest {
  const base = validPlan().dungeons[0]!.floors[0]!;
  const { floorId: _floorId, ...quest } = base;
  return {
    ...quest,
    id,
    title: 'Stand up',
    objective: 'Twenty squats before the meeting.',
    target: { value: 20, unit: 'squats' },
    timer: { kind: 'start-within', minutes: 3 },
    reward: { xp: 10, gold: 5, keys: 0 },
    stakes: { xp: 5, gold: 0, keys: 0 },
  };
}

function planWithInterrupt(id = 'i1'): Plan {
  const plan = validPlan();
  plan.sealed.push({
    id,
    kind: 'interrupt',
    window: { start: '13:00', end: '14:00' },
    quest: interruptQuest('iq1'),
  });
  return plan;
}

function start(plan = planWithInterrupt()) {
  return activatePlan(createWorld(NOW), plan, NOW);
}

describe('a sealed quest', () => {
  it('is not part of the day until it is revealed', () => {
    const state = start();
    const plan = state.plans['2026-01-01'];
    expect(plan).toBeDefined();
    expect(dayQuests(state, plan!)).toHaveLength(2);
  });

  it('joins the day when it fires', () => {
    let state = start();
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    const plan = state.plans['2026-01-01'];
    expect(dayQuests(state, plan!)).toHaveLength(3);
  });

  it('can be found by its id, so the quest window opens it', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      quest: interruptQuest('iq1'),
    });
    expect(findQuest(plan, 'iq1')?.title).toBe('Stand up');
    expect(findQuest(plan, 'nothing')).toBeUndefined();
  });

  it('can be accepted, started and completed, and it pays its reward', () => {
    let state = start();
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });

    const xpBefore = state.economy.xp;
    state = acceptInterrupt(state, 'i1', AT(13, 31));
    expect(state.questRuntimes.iq1?.state).toBe('accepted');
    // A quest that was accepted has a timer.
    expect(state.questRuntimes.iq1?.expiresAt).toBeGreaterThan(AT(13, 31));

    state = startQuest(state, 'iq1', AT(13, 32));
    expect(state.questRuntimes.iq1?.state).toBe('in-progress');

    state = completeQuest(state, 'iq1', AT(13, 33), mulberry32(7));
    expect(state.questRuntimes.iq1?.state).toBe('completed');
    expect(state.economy.xp).toBeGreaterThan(xpBefore);
  });

  it('is counted in the tally of the day it belongs to', () => {
    let state = start();
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    state = acceptInterrupt(state, 'i1', AT(13, 31));
    state = completeQuest(state, 'iq1', AT(13, 33), mulberry32(7));

    const result = closeDay(state, '2026-01-01', undefined, AT(20, 0));
    expect(result.tally.total).toBe(3);
    expect(result.tally.done).toBe(1);
  });

  it('pays its stakes when the day closes over it', () => {
    let state = start();
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    state = acceptInterrupt(state, 'i1', AT(13, 31));
    // There has to be something to lose.
    state = { ...state, economy: { ...state.economy, xp: 100, gold: 50 } };

    const xpBefore = state.economy.xp;
    const result = closeDay(state, '2026-01-01', undefined, AT(20, 0));
    expect(result.tally.done).toBe(0);
    expect(result.state.economy.xp).toBeLessThan(xpBefore);
  });
});

describe('the System line of an interrupt', () => {
  it('says the fact the condition carries', () => {
    const event = {
      id: 'i1',
      kind: 'interrupt' as const,
      window: { start: '13:00', end: '14:00' },
      condition: { type: 'scroll-minutes-after' as const, minutes: 47, after: '09:00' },
    };
    expect(deriveSystemLine(event)).toBe('You have been scrolling for 47 minutes.');
  });

  it('names the count when the day is being counted', () => {
    const event = {
      id: 'i1',
      kind: 'interrupt' as const,
      window: { start: '13:00', end: '14:00' },
      condition: { type: 'completion-count' as const, count: 3, before: '18:00' },
    };
    // The day is a dungeon and nothing else, so a completion is a floor.
    expect(deriveSystemLine(event, undefined, validPlan())).toBe('3 floors are down.');
  });

  it('uses the line the plan wrote', () => {
    const event = {
      id: 'i1',
      kind: 'interrupt' as const,
      window: { start: '13:00', end: '14:00' },
      condition: { type: 'always' as const },
      systemLine: 'The meeting starts in four minutes.',
    };
    expect(systemLineFor(event)).toBe('The meeting starts in four minutes.');
  });

  it('falls back to the condition when the plan wrote nothing', () => {
    const event = {
      id: 'i1',
      kind: 'interrupt' as const,
      window: { start: '13:00', end: '14:00' },
      condition: { type: 'streak-at-least' as const, days: 8 },
    };
    expect(systemLineFor(event)).toBe('8 days in a row.');
  });

  it('never says the same nothing twice', () => {
    const event = {
      id: 'i1',
      kind: 'interrupt' as const,
      window: { start: '13:00', end: '14:00' },
    };
    const line = systemLineFor(event);
    expect(line.length).toBeGreaterThan(0);
    expect(line).not.toBe('The System saw that.');
  });

  it('says the real number when the phone knows it', () => {
    // The plan wrote the threshold. The phone knows the truth.
    const event = {
      id: 'i1',
      kind: 'interrupt' as const,
      window: { start: '13:00', end: '14:00' },
      condition: { type: 'scroll-minutes-after' as const, minutes: 30, after: '09:00' },
      systemLine: 'You have been scrolling for 30 minutes.',
    };
    const facts = { scrollMinutes: 63, idleMinutes: 12, at: NOW, date: '2026-01-01' };
    expect(systemLineFor(event, facts)).toBe('You have been scrolling for 63 minutes.');
  });

  it('says the real idle time', () => {
    const event = {
      id: 'i1',
      kind: 'interrupt' as const,
      window: { start: '13:00', end: '14:00' },
      condition: { type: 'idle-minutes-after' as const, minutes: 45, after: '09:00' },
    };
    const facts = { scrollMinutes: 4, idleMinutes: 47, at: NOW, date: '2026-01-01' };
    expect(deriveSystemLine(event, facts)).toBe('You have been idle for 47 minutes.');
  });
});

describe('the usage facts', () => {
  it('come out of the digest', () => {
    const facts = usageFactsFrom(
      {
        granted: true,
        windowStart: '2026-01-01T00:00:00.000Z',
        windowEnd: '2026-01-01T23:00:00.000Z',
        categories: { social: 62 },
        socialMinutes: 62,
        totalMinutes: 300,
        longestIdleMinutes: 47,
      },
      NOW,
    );
    expect(facts?.scrollMinutes).toBe(62);
    expect(facts?.idleMinutes).toBe(47);
  });

  it('are not read when the signal was not shared', () => {
    expect(usageFactsFrom(undefined, NOW)).toBeUndefined();
  });

  it('write the signal once, when the line is crossed', () => {
    let state = createWorld(NOW);
    state = noteUsage(state, { scrollMinutes: 50, idleMinutes: 10, at: NOW, date: '2026-01-01' }, NOW);
    const scrollSignals = state.signals.filter((signal) => signal.type === 'scroll_threshold_hit');
    expect(scrollSignals).toHaveLength(1);
    expect(scrollSignals[0]?.payload?.minutes).toBe(50);
    // The idle line was not crossed.
    expect(state.signals.filter((signal) => signal.type === 'idle_detected')).toHaveLength(0);

    // The same reading again does not write it a second time.
    state = noteUsage(state, { scrollMinutes: 55, idleMinutes: 10, at: NOW, date: '2026-01-01' }, NOW);
    expect(state.signals.filter((signal) => signal.type === 'scroll_threshold_hit')).toHaveLength(1);
  });

  it('write the idle signal when the phone was left alone', () => {
    let state = createWorld(NOW);
    state = noteUsage(state, { scrollMinutes: 2, idleMinutes: 90, at: NOW, date: '2026-01-01' }, NOW);
    const idle = state.signals.filter((signal) => signal.type === 'idle_detected');
    expect(idle).toHaveLength(1);
    expect(idle[0]?.payload?.minutes).toBe(90);
  });

  it('do not cross the line on a day that was not read', () => {
    // Yesterday's reading is not today's history. A new day starts clean.
    let state = createWorld(NOW);
    state = noteUsage(state, { scrollMinutes: 50, idleMinutes: 90, at: NOW, date: '2026-01-01' }, NOW);
    state = noteUsage(state, { scrollMinutes: 50, idleMinutes: 90, at: NOW, date: '2026-01-02' }, NOW);
    // The scroll line was crossed on the first day and again on the second,
    // because each day is its own history.
    expect(state.signals.filter((signal) => signal.type === 'scroll_threshold_hit')).toHaveLength(2);
  });

  it('are not used for a day they do not belong to', () => {
    let state = createWorld(NOW);
    state = noteUsage(state, { scrollMinutes: 90, idleMinutes: 90, at: NOW, date: '2026-01-01' }, NOW);
    // The facts belong to the first of January. The second has none.
    expect(usageFactsFor(state, '2026-01-01')?.scrollMinutes).toBe(90);
    expect(usageFactsFor(state, '2026-01-02')).toBeUndefined();
  });
});

describe('an interrupt that waits on the usage', () => {
  it('fires when the user has really been scrolling', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      condition: { type: 'scroll-minutes-after', minutes: 45, after: '09:00' },
      quest: interruptQuest('iq1'),
    });
    let state = activatePlan(createWorld(NOW), plan, NOW);
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 20,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    // Not yet.
    expect(state.questRuntimes.iq1).toBeUndefined();

    state = evaluateSealedEvents(state, {
      now: AT(13, 31),
      scrollMinutes: 52,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.questRuntimes.iq1).toBeDefined();
  });

  it('fires when the user has left the phone alone', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      condition: { type: 'idle-minutes-after', minutes: 60, after: '09:00' },
      quest: interruptQuest('iq1'),
    });
    let state = activatePlan(createWorld(NOW), plan, NOW);
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 75,
      completions: 0,
      streak: 0,
    });
    expect(state.questRuntimes.iq1).toBeDefined();
  });
});

describe('the rewrite of a day', () => {
  it('keeps the sealed content the day already has', () => {    let state = start();
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    state = declineInterrupt(state, 'i1', AT(13, 31));

    const rewrite = validPlan();
    rewrite.sealed = [];
    state = amendPlan(state, rewrite, AT(13, 40));

    const plan = state.plans['2026-01-01'];
    expect(plan?.sealed.map((event) => event.id)).toContain('i1');
    // A declined interrupt never fires a second time.
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('declined');
  });

  it('cannot push the day over the interrupt budget', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      quest: interruptQuest('iq1'),
    });
    let state = activatePlan(createWorld(NOW), plan, NOW);
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });

    const rewrite = validPlan();
    rewrite.sealed = [
      {
        id: 'i2',
        kind: 'interrupt',
        window: { start: '15:00', end: '16:00' },
        quest: interruptQuest('iq2'),
      },
      {
        id: 'i3',
        kind: 'interrupt',
        window: { start: '17:00', end: '18:00' },
        quest: interruptQuest('iq3'),
      },
    ];
    state = amendPlan(state, rewrite, AT(13, 40));

    const interrupts = state.plans['2026-01-01']?.sealed.filter(
      (event) => event.kind === 'interrupt',
    );
    expect(interrupts?.length).toBeLessThanOrEqual(PLAN_LIMITS.maxInterruptEventsPerDay);
  });

  it('keeps a revealed quest in the day', () => {
    let state = start();
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    state = acceptQuest(state, 'iq1', AT(13, 31));

    const rewrite = validPlan();
    rewrite.sealed = [];
    state = amendPlan(state, rewrite, AT(13, 40));

    expect(state.questRuntimes.iq1?.state).toBe('accepted');
    const plan = state.plans['2026-01-01'];
    expect(dayQuests(state, plan!)).toHaveLength(3);
  });

  it('keeps a card the Space was about to ask', () => {
    // The day put a card in the queue and the rewrite came. The user is
    // going to see that card, so the rewrite does not take it away — and the
    // plan keeps it, or the question screen opens on nothing.
    const plan = validPlan({
      questionCards: [
        {
          id: 'c-focus',
          type: 'single-choice',
          prompt: 'What is the day for?',
          options: [
            { id: 'work', label: 'Work' },
            { id: 'rest', label: 'Rest' },
          ],
          reason: 'learning: focus',
        },
      ],
    });
    let state = activatePlan(createWorld(NOW), plan, NOW);
    expect(state.questionQueue).toContain('c-focus');

    const rewrite = validPlan();
    rewrite.questionCards = [];
    state = amendPlan(state, rewrite, AT(13, 40));

    expect(state.questionQueue).toContain('c-focus');
    expect(state.plans['2026-01-01']?.questionCards.map((card) => card.id)).toContain('c-focus');
  });
});

describe('the budgets of the sealed content', () => {
  /**
   * A plan with two interrupts and one rule.
   *
   * The rule points at the first interrupt and waits for the afternoon, so
   * the interrupt fires on its own schedule first and the rule finds it
   * already delivered. The second interrupt waits in the afternoon, and the
   * user may decline the first one.
   */
  function planWithTwoInterrupts(): Plan {
    const plan = planWithInterrupt('i1');
    plan.sealed[0]!.window = { start: '13:00', end: '20:00' };
    plan.sealed.push({
      id: 'i2',
      kind: 'interrupt',
      window: { start: '15:00', end: '20:00' },
      quest: interruptQuest('iq2'),
    });
    plan.contingencies = [
      {
        id: 'c-late',
        condition: { type: 'time-after', time: '15:00' },
        effect: { type: 'fire-interrupt', refId: 'i1' },
      },
    ];
    return plan;
  }

  const context = (now: number) => ({
    now,
    scrollMinutes: 0,
    idleMinutes: 0,
    completions: 0,
    streak: 0,
  });

  it('are not spent twice for one event', () => {
    // One interrupt and a rule that points at it. The interrupt speaks on
    // its own schedule, and the rule finds it already spoken.
    const plan = planWithInterrupt('i1');
    plan.sealed[0]!.window = { start: '13:00', end: '20:00' };
    plan.contingencies = [
      {
        id: 'c-late',
        condition: { type: 'time-after', time: '15:00' },
        effect: { type: 'fire-interrupt', refId: 'i1' },
      },
    ];
    let state = activatePlan(createWorld(NOW), plan, NOW);
    // The first interrupt fires on its own schedule.
    state = evaluateSealedEvents(state, context(AT(13, 30)));
    expect(state.budget?.used.interrupts).toBe(1);

    // The rule comes later and finds the interrupt already spoken. The day
    // does not pay for it a second time, and the System does not speak twice.
    state = evaluateSealedEvents(state, context(AT(15, 30)));
    expect(state.budget?.used.interrupts).toBe(1);
    expect(state.questRuntimes.iq1?.state).toBe('offered');
  });

  it('are not spent by a reveal of an interrupt', () => {
    const plan = planWithInterrupt('i1');
    plan.contingencies = [
      {
        id: 'c-reveal',
        condition: { type: 'always' },
        effect: { type: 'reveal', refId: 'i1' },
      },
    ];
    let state = activatePlan(createWorld(NOW), plan, NOW);
    state = evaluateSealedEvents(state, context(AT(13, 30)));
    // The quest appeared on the stage. The System has not spoken yet, so the
    // day's interrupt budget is not spent.
    expect(state.questRuntimes.iq1).toBeDefined();
    expect(state.budget?.used.interrupts).toBe(0);
    expect(state.budget?.used.nudges).toBe(1);

    // The interrupt speaks in its own window, and that is the one interrupt
    // the day pays for.
    state = evaluateSealedEvents(state, context(AT(13, 31)));
    expect(state.budget?.used.interrupts).toBe(1);
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('shown');
  });

  it('hold the day back after a decline', () => {
    let state = activatePlan(createWorld(NOW), planWithTwoInterrupts(), NOW);
    state = evaluateSealedEvents(state, context(AT(13, 30)));
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('shown');
    state = declineInterrupt(state, 'i1', AT(13, 31));

    // The second interrupt's window opens while the user is still saying no.
    state = evaluateSealedEvents(state, context(AT(15, 30)));
    expect(state.questRuntimes.iq2).toBeUndefined();
    expect(state.interrupts.find((entry) => entry.id === 'i2')?.state).toBe('armed');

    // The cooldown is over, and the System may speak again.
    state = evaluateSealedEvents(state, context(AT(17, 32)));
    expect(state.questRuntimes.iq2).toBeDefined();
  });
});

describe('an interrupt whose quest ran out of time', () => {
  it('is over, and the takeover stops offering the choice', () => {
    let state = start();
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    state = acceptInterrupt(state, 'i1', AT(13, 31));
    const expiresAt = state.questRuntimes.iq1?.expiresAt;
    expect(expiresAt).toBeDefined();

    state = expireQuests(state, (expiresAt as number) + 1);
    expect(state.questRuntimes.iq1?.state).toBe('expired');
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('expired');
  });
});

describe('the sealed content that fired', () => {
  it('is written down with the day', () => {
    let state = start();
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    const signal = state.signals.find((entry) => entry.type === 'sealed_event_fired');
    expect(signal).toBeDefined();
    expect(signal?.payload?.eventId).toBe('i1');
    expect(signal?.payload?.kind).toBe('interrupt');
  });
});

describe('the sealed content of a day that is over', () => {
  it('does not fire on the next day', () => {
    // The day was never closed, so the world still holds it and keeps asking
    // the user to close it. Its interrupts do not cut into the next day: the
    // System caught the user scrolling today, and a quest from a day that is
    // over is a quest nobody asked for.
    let state = start();
    state = evaluateSealedEvents(state, {
      now: new Date(2026, 0, 3, 13, 30).getTime(),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('armed');
    expect(state.questRuntimes.iq1).toBeUndefined();
  });
});

describe('the price of a declined interrupt', () => {
  it('is paid once', () => {
    // The stakes of a declined interrupt are taken when the user says no.
    // The close must not take them a second time: the quest of the
    // interrupt was still waiting on the stage, and a quest nobody did looks
    // like a quest the user dodged.
    let state = start();
    state = {
      ...state,
      economy: { ...state.economy, xp: 1000, gold: 500, bankedXp: 1000, bankedGold: 500 },
    };
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    state = declineInterrupt(state, 'i1', AT(13, 31));
    const declined = closeDay(state, '2026-01-01', undefined, AT(22, 0));

    // The same day without the interrupt: the same loss from the day's own
    // quests, and nothing more.
    const plain = closeDay(
      {
        ...start(),
        economy: { ...state.economy, xp: 1000, gold: 500, bankedXp: 1000, bankedGold: 500 },
      },
      '2026-01-01',
      undefined,
      AT(22, 0),
    );

    expect(declined.digest.penalties.xp).toBe(plain.digest.penalties.xp);
    // The day knows the quest was dodged.
    expect(declined.state.questRuntimes.iq1?.state).toBe('declined');
  });
});