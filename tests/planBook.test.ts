/**
 * THE SYSTEM — the plan book.
 *
 * Source of truth: docs/plan.md 6.2 (one or two days per plan) and 5.2 (the
 * day is the unit of truth).
 *
 * A day that was written ahead of time waits in the book for its date. The
 * day that was just activated stays in the book too: the book is the record
 * of every plan, and a day that fell out of it would lose its digest.
 */

import { describe, expect, it } from 'vitest';

import {
  migratePlan,
  migratePlans,
  plansForWindow,
  replaceWaitingPlan,
  stagePlans,
} from '../src/engine/planBook';
import { activatePlan, createWorld } from '../src/engine/world';
import type { Plan } from '../src/engine/types';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();

function tomorrowPlan(): Plan {
  return validPlan({ id: 'plan-2', date: '2026-01-02' });
}

describe('the plan book', () => {
  it('stages a day that was written ahead of time', () => {
    const book = stagePlans({}, [tomorrowPlan()]);
    expect(book['2026-01-02']?.state).toBe('validated');
  });

  it('keeps a day that was already in the book', () => {
    const first = tomorrowPlan();
    const book = stagePlans({ '2026-01-02': first }, [
      { ...tomorrowPlan(), focus: 'A different day entirely.' },
    ]);
    expect(book['2026-01-02']?.focus).toBe(first.focus);
  });

  it('keeps the day that was just activated', () => {
    // The day that goes live is in the book too. Staging the days after it
    // must not drop it: the digest and the history point at it.
    const today = validPlan();
    const activated = activatePlan(createWorld(NOW), today, NOW);
    const book = stagePlans(activated.plans, [tomorrowPlan()]);
    expect(book['2026-01-01']).toBeDefined();
    expect(book['2026-01-01']?.state).toBe('active');
    expect(book['2026-01-02']?.state).toBe('validated');
  });

  it('keeps two days apart when the model reuses an id', () => {
    const first = validPlan();
    const second = validPlan({ id: 'plan-2', date: '2026-01-02' });
    const book = stagePlans({ '2026-01-01': first }, [second]);
    expect(book['2026-01-02']?.dungeons[0]?.floors[0]?.id).not.toBe('f1');
  });
});

describe('the window of a plan', () => {
  const profile = { goals: ['ship it'], persona: 'system' as const, mode: 'standard' as const };

  it('fills in the day the model did not write', () => {
    // The model answered with one day of a two-day request. The world does
    // not go dark for a night: the starter plan runs the other day.
    const plans = plansForWindow([validPlan({ date: '2026-01-01' })], ['2026-01-01', '2026-01-02'], profile);
    expect(plans.map((plan) => plan.date)).toEqual(['2026-01-01', '2026-01-02']);
    expect(plans[1]?.fallback).toBe(true);
  });

  it('fills in every day when the model answered with nothing', () => {
    const plans = plansForWindow([], ['2026-01-01', '2026-01-02'], profile);
    expect(plans.map((plan) => plan.date)).toEqual(['2026-01-01', '2026-01-02']);
  });

  it('keeps the plan the model wrote', () => {
    const written = validPlan({ date: '2026-01-01', focus: 'The model wrote this.' });
    const plans = plansForWindow([written], ['2026-01-01', '2026-01-02'], profile);
    expect(plans[0]?.focus).toBe('The model wrote this.');
  });

  it('keeps the override on the day it belongs to', () => {
    // An override lasts until the day it was set on closes, so it shapes that
    // day and not the day after it. The starter plan of tomorrow is a normal
    // day: a user who was sick yesterday does not wake up to a recovery day.
    const plans = plansForWindow([], ['2026-01-01', '2026-01-02'], profile, {
      date: '2026-01-01',
      value: 'sick',
    });
    expect(plans[0]?.dayType).toBe('recovery');
    expect(plans[1]?.dayType).toBe('normal');
    // The stakes of a sick day are void, and the stakes of a normal day are
    // not.
    expect(plans[0]?.quests[0]?.stakes).toBeUndefined();
    expect(plans[1]?.quests[0]?.stakes).toBeDefined();
  });
});

describe('the rewrite of a waiting day', () => {
  it('puts the new plan in the book in place of the old one', () => {
    // The day has not opened yet, so there is nothing live to keep: the
    // rewrite replaces the plan and the day opens with the new one.
    const waiting = validPlan({ id: 'plan-1', date: '2026-01-01', focus: 'The old day.' });
    const book = replaceWaitingPlan({ '2026-01-01': waiting }, {
      ...validPlan({ id: 'plan-2', date: '2026-01-01', focus: 'The lighter day.' }),
    });
    expect(book['2026-01-01']?.focus).toBe('The lighter day.');
    expect(book['2026-01-01']?.state).toBe('validated');
  });

  it('keeps the rewrite apart from the day that is live', () => {
    // The world keeps one runtime table. A rewrite that brought the id of a
    // live quest would land on the quest the user is working on.
    const live = activatePlan(createWorld(NOW), validPlan(), NOW);
    const book = replaceWaitingPlan(live.plans, validPlan({ id: 'plan-2', date: '2026-01-02' }));
    expect(book['2026-01-02']?.dungeons[0]?.floors[0]?.id).not.toBe('f1');
  });
});

describe('reading back a stored plan', () => {
  it('fills in the fields a newer version added', () => {
    // A plan written before the sealed events existed comes back without
    // them, and the day that holds it reads `plan.sealed` on the first
    // line. The repair fills in what is missing.
    const stored = {
      id: 'plan-1',
      date: '2026-01-01',
      dayType: 'normal',
      focus: 'The day ahead.',
      focusNeed: 'physiological',
      dungeons: [],
      quests: [],
      replyLines: {},
      gateTheme: 'Court relics',
      predictions: { dayCompletion: 0.5 },
    };
    const plan = migratePlan(stored);
    expect(plan).not.toBeNull();
    expect(plan?.sealed).toEqual([]);
    expect(plan?.contingencies).toEqual([]);
    expect(plan?.questionCards).toEqual([]);
    expect(plan?.marketStock).toEqual([]);
    expect(plan?.wakeTriggers).toEqual([]);
    expect(plan?.gatePool).toEqual([]);
    expect(plan?.state).toBe('validated');
  });

  it('keeps a plan that was on the stage on the stage', () => {
    // The day records say the day was open when the app was closed. The plan
    // comes back without a state, and it must not be put back in the book as
    // a day that is waiting: that would reopen the day and lose the work.
    const stored = { id: 'plan-1', date: '2026-01-01' };
    const plans = migratePlans(
      { '2026-01-01': stored },
      { '2026-01-01': { date: '2026-01-01', state: 'active' } },
    );
    expect(plans['2026-01-01']?.state).toBe('active');
  });

  it('drops a plan that cannot be repaired', () => {
    // A day without a date cannot be opened, and a plan without an id
    // cannot be tracked. Both are dropped rather than kept as a half-plan.
    const plans = migratePlans({
      good: validPlan({ date: '2026-01-01' }),
      noDate: { id: 'plan-2' },
      noId: { date: '2026-01-02' },
      broken: 'not a plan',
    });
    expect(Object.keys(plans)).toEqual(['2026-01-01']);
  });

  it('keys the book by the date the plan belongs to', () => {
    // Every lookup in the app asks for a date. A plan stored under the wrong
    // key would never be found again.
    const plans = migratePlans({ 'wrong-key': validPlan({ date: '2026-01-01' }) });
    expect(plans['2026-01-01']).toBeDefined();
    expect(plans['wrong-key']).toBeUndefined();
  });
});
