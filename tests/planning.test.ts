/**
 * THE SYSTEM — the planning guards and the planning queue.
 *
 * Source of truth: docs/plan.md 6.2 (one model call per window), 6.4 (the
 * mid-day wake is rare and budgeted), 5.2 (the day is the unit of truth)
 * and 14.3 (the day keeps a ledger of what it has spent).
 *
 * The store asks the model for a plan from more than one place, and the
 * rules that decide whether the call goes ahead used to live inside the
 * store, where nothing could hold them. They live in `src/domain/planning.ts`
 * now, and the queue that keeps the calls apart lives in
 * `src/state/planQueue.ts`.
 */

import { describe, expect, it } from 'vitest';

import {
  canRequestPlan,
  canRequestReplan,
  planWindow,
  wakesSpent,
} from '../src/domain/planning';
import { PlanQueue } from '../src/state/planQueue';
import { withDeadline } from '../src/services/deadline';
import { activatePlan, createWorld, type WorldState } from '../src/engine/world';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 9, 0).getTime();
const TODAY = '2026-01-01';
const TOMORROW = '2026-01-02';

/**
 * A world whose user has woken up.
 *
 * There is no day before the Awakening: a day written now would be a day
 * built from a profile that does not exist yet. The guard is asked about a
 * world that has one.
 */
function awake(state: WorldState): WorldState {
  return { ...state, profile: { ...state.profile, onboarded: true } };
}

function live(): WorldState {
  return activatePlan(awake(createWorld(NOW)), validPlan(), NOW);
}

/**
 * A day that is written ahead of its date and waiting in the book.
 *
 * The plan is staged, not live: the day opens when it is time.
 */
function waiting(date: string): WorldState {
  const state = awake(createWorld(NOW));
  const plan = validPlan({ date });
  return {
    ...state,
    plans: { ...state.plans, [date]: { ...plan, state: 'validated' } },
  };
}

describe('the planning guards', () => {
  it('lets a day without a plan be planned', () => {
    const state = awake(createWorld(NOW));
    expect(canRequestPlan(state, TODAY, NOW).ok).toBe(true);
  });

  it('refuses a day before the user has woken up', () => {
    // The Awakening comes first. There is no day before it.
    const state = createWorld(NOW);
    const check = canRequestPlan(state, TODAY, NOW);
    expect(check.ok).toBe(false);
    expect(check.reason).toBe('the user has not woken up yet');
  });

  it('refuses a day that already has a plan', () => {
    // One model call per window. A day that was written ahead of time is not
    // written again.
    const state = live();
    const check = canRequestPlan(state, TODAY, NOW);
    expect(check.ok).toBe(false);
    expect(check.reason).toBe('the day already has a plan');
  });

  it('refuses a day that is gone', () => {
    // The user was away. The days they missed are marked, and the next plan
    // is for today.
    const state = awake(createWorld(NOW));
    const check = canRequestPlan(state, '2025-12-31', NOW);
    expect(check.ok).toBe(false);
    expect(check.reason).toBe('the day is gone');
  });

  it('refuses today while an earlier day is still open', () => {
    // Two live days at once would share one quest-runtime table, and the work
    // of the first day would be lost.
    const state = activatePlan(awake(createWorld(NOW)), validPlan({ date: '2025-12-31' }), NOW);
    const check = canRequestPlan(state, TODAY, NOW);
    expect(check.ok).toBe(false);
    expect(check.reason).toBe('an earlier day is still open');
  });

  it('lets a later day be planned while an earlier day is open', () => {
    // The later day only waits in the book, so it is never blocked by the
    // open one.
    const state = activatePlan(awake(createWorld(NOW)), validPlan({ date: '2025-12-31' }), NOW);
    expect(canRequestPlan(state, TOMORROW, NOW).ok).toBe(true);
  });

  it('covers the days the plan length asks for', () => {
    const state = createWorld(NOW);
    expect(planWindow(state, TODAY)).toEqual([TODAY]);
    state.settings.planLengthDays = 2;
    expect(planWindow(state, TODAY)).toEqual([TODAY, TOMORROW]);
  });
});

describe('the mid-day wake', () => {
  it('is allowed for the day that is running', () => {
    const state = live();
    expect(canRequestReplan(state, TODAY, NOW).ok).toBe(true);
  });

  it('is refused for a day that is not the live one', () => {
    const state = live();
    const check = canRequestReplan(state, TOMORROW, NOW);
    expect(check.ok).toBe(false);
    expect(check.reason).toBe('the day is not the live one');
  });

  it('is refused when the day has spent its wakes', () => {
    const state = { ...live(), midDayWakes: 2 };
    const check = canRequestReplan(state, TODAY, NOW);
    expect(check.ok).toBe(false);
    expect(check.reason).toBe('the day has spent its wakes');
  });

  it('is refused when the ledger says the wakes are spent', () => {
    // The ledger is the record the engine spends. A day whose counter says
    // nothing and whose ledger says two has spent two.
    const state = live();
    const spent = {
      ...state,
      midDayWakes: 0,
      budget: {
        date: TODAY,
        used: { nudges: 0, interrupts: 0, questions: 0, midDayWakes: 2 },
      },
    };
    expect(wakesSpent(spent)).toBe(2);
    expect(canRequestReplan(spent, TODAY, NOW).ok).toBe(false);
  });

  it('is allowed for the day that is waiting for today', () => {
    // The user says they are ill before the day opens. The day is still
    // waiting in the book, so there is nothing to keep and everything to
    // write: the day has to become lighter, not just lose its stakes.
    const state = waiting(TODAY);
    expect(canRequestReplan(state, TODAY, NOW).ok).toBe(true);
  });

  it('is refused for the day that waits for tomorrow', () => {
    // The override is about today. Tomorrow is a new day, and the plan that
    // waits for it is not the day that is being rewritten.
    const state = waiting(TOMORROW);
    const check = canRequestReplan(state, TOMORROW, NOW);
    expect(check.ok).toBe(false);
    expect(check.reason).toBe('the day is not the live one');
  });

  it('is refused for a waiting day whose wakes are spent', () => {
    // The wake is a call to the model. A day that waits can be rewritten
    // twice, not for ever.
    const state = {
      ...waiting(TODAY),
      budget: {
        date: TODAY,
        used: { nudges: 0, interrupts: 0, questions: 0, midDayWakes: 2 },
      },
    };
    const check = canRequestReplan(state, TODAY, NOW);
    expect(check.ok).toBe(false);
    expect(check.reason).toBe('the day has spent its wakes');
  });
});

describe('the planning queue', () => {
  it('makes one call for a day, however many callers ask', async () => {
    // The tick asks for today's plan every thirty seconds. With a model that
    // is slow to answer, a queue would grow faster than it drains and the app
    // would call the model forever without ever writing a day.
    const queue = new PlanQueue();
    let calls = 0;
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const task = async (): Promise<void> => {
      calls += 1;
      await gate;
    };

    const first = queue.run(TODAY, task);
    const second = queue.run(TODAY, task);
    const third = queue.run(TODAY, task);
    expect(calls).toBe(1);
    expect(queue.isRunning(TODAY)).toBe(true);

    release();
    await Promise.all([first, second, third]);
    expect(calls).toBe(1);
    expect(queue.size).toBe(0);
  });

  it('runs one day at a time', async () => {
    // The app is one user on one phone: two model calls at once would cost
    // the user twice for the same night.
    const queue = new PlanQueue();
    const order: string[] = [];
    const first = queue.run(TODAY, async () => {
      order.push('today:start');
      await Promise.resolve();
      order.push('today:end');
    });
    const second = queue.run(TOMORROW, async () => {
      order.push('tomorrow:start');
      order.push('tomorrow:end');
    });
    await Promise.all([first, second]);
    expect(order).toEqual(['today:start', 'today:end', 'tomorrow:start', 'tomorrow:end']);
  });

  it('keeps a failing call from stopping the next one', async () => {
    const queue = new PlanQueue();
    const failed = queue.run(TODAY, async () => {
      throw new Error('the model refused');
    });
    await expect(failed).rejects.toThrow('the model refused');

    let ran = false;
    await queue.run(TOMORROW, async () => {
      ran = true;
    });
    expect(ran).toBe(true);
  });

  it('lets the same day be planned again once the call is done', async () => {
    const queue = new PlanQueue();
    let calls = 0;
    const task = async (): Promise<void> => {
      calls += 1;
    };
    await queue.run(TODAY, task);
    await queue.run(TODAY, task);
    expect(calls).toBe(2);
  });
});

describe('a bounded wait', () => {
  it('takes the answer when it comes in time', async () => {
    const value = await withDeadline(Promise.resolve('here'), 1000, 'too late');
    expect(value).toBe('here');
  });

  it('falls back when the answer does not come', async () => {
    // A promise that never settles is not an error. It is a promise that
    // never settles, and the thing waiting for it waits forever.
    const never = new Promise<string>(() => undefined);
    const value = await withDeadline(never, 10, 'too late');
    expect(value).toBe('too late');
  });

  it('lets a failure through', async () => {
    const failed = withDeadline(Promise.reject(new Error('no')), 1000, 'too late');
    await expect(failed).rejects.toThrow('no');
  });
});
