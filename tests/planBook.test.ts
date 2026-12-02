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

import { plansForWindow, stagePlans } from '../src/engine/planBook';
import { activatePlan, createWorld } from '../src/engine/world';
import type { Plan } from '../src/engine/types';
import { validPlan } from './fixtures';

const NOW = Date.UTC(2026, 0, 1, 7, 0);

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
});
