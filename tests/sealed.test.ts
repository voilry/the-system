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
  findQuest,
  startQuest,
} from '../src/engine/world';
import type { Plan, Quest } from '../src/engine/types';
import { validPlan } from './fixtures';

const NOW = Date.UTC(2026, 0, 1, 7, 0);
const AT = (hour: number, minute = 0) => new Date(2026, 0, 1, hour, minute).getTime();

function interruptQuest(id: string): Quest {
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
      completions: 0,
      streak: 0,
    });
    state = acceptInterrupt(state, 'i1', AT(13, 31));
    state = completeQuest(state, 'iq1', AT(13, 40), mulberry32(7));

    const result = closeDay(state, '2026-01-01', undefined, AT(20, 0));
    expect(result.tally.total).toBe(3);
    expect(result.tally.done).toBe(1);
  });

  it('pays its stakes when the day closes over it', () => {
    let state = start();
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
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
    expect(deriveSystemLine(event)).toBe('3 floors are down.');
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
});

describe('the rewrite of a day', () => {
  it('keeps the sealed content the day already has', () => {
    let state = start();
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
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
});
