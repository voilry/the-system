/**
 * THE SYSTEM — the view selectors.
 *
 * The selectors are the copy rules of docs/design.md section 16 in code.
 * They are pure, so they are tested without a renderer.
 */

import { describe, expect, it } from 'vitest';

import {
  currentPlan,
  focusQuest,
  isReadyToClose,
  lastOpenDate,
  nextPlan,
  revealPlan,
  spaceView,
  staleOpenDate,
} from '../src/domain/selectors';
import { activatePlan, acceptInterrupt, createWorld, evaluateSealedEvents, setOverride, startQuest } from '../src/engine/world';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 9, 0).getTime();

function active() {
  const plan = validPlan();
  return activatePlan(createWorld(NOW), plan, NOW);
}

describe('the current plan', () => {
  it('is the plan that is live today', () => {
    const state = active();
    expect(currentPlan(state, NOW)?.date).toBe('2026-01-01');
  });

  it('is not a plan that was written ahead of time', () => {
    const state = active();
    const tomorrow = validPlan({ date: '2026-01-02', state: 'validated' });
    const withTomorrow = {
      ...state,
      activePlanDate: undefined,
      plans: { '2026-01-02': tomorrow },
    };
    expect(currentPlan(withTomorrow, NOW)).toBeUndefined();
  });

  it('is not a plan from another day', () => {
    const state = active();
    const yesterday = validPlan({ date: '2025-12-31', state: 'active' });
    const withYesterday = { ...state, plans: { ...state.plans, '2025-12-31': yesterday } };
    expect(currentPlan(withYesterday, NOW)?.date).toBe('2026-01-01');
  });
});

describe('the next plan', () => {
  it('is tomorrow, when it is written', () => {
    const state = active();
    const tomorrow = validPlan({ date: '2026-01-02', state: 'validated' });
    const withTomorrow = { ...state, plans: { ...state.plans, '2026-01-02': tomorrow } };
    expect(nextPlan(withTomorrow, NOW)?.date).toBe('2026-01-02');
  });
});

describe('the plan on show', () => {
  it('is today, when the plan has just gone live', () => {
    const state = active();
    const tomorrow = validPlan({ date: '2026-01-02', state: 'validated' });
    const withTomorrow = { ...state, plans: { ...state.plans, '2026-01-02': tomorrow } };
    expect(revealPlan(withTomorrow, NOW)?.date).toBe('2026-01-01');
  });

  it('is tomorrow, when the plan was written at the close of the night before', () => {
    const state = active();
    const tomorrow = validPlan({ date: '2026-01-02', state: 'validated' });
    const closed = {
      ...state,
      activePlanDate: undefined,
      plans: {
        '2026-01-01': { ...state.plans['2026-01-01']!, state: 'closed' as const },
        '2026-01-02': tomorrow,
      },
    };
    expect(revealPlan(closed, NOW)?.date).toBe('2026-01-02');
  });
});

describe('the stale open day', () => {
  it('is an earlier day that was opened and never closed', () => {
    const state = active();
    const later = new Date(2026, 0, 3, 9, 0).getTime();
    expect(staleOpenDate(state, later)).toBe('2026-01-01');
  });

  it('is not today', () => {
    const state = active();
    expect(staleOpenDate(state, NOW)).toBeUndefined();
  });

  it('is not a day that was missed', () => {
    const state = active();
    const missed = {
      ...state,
      days: { ...state.days, '2026-01-01': { date: '2026-01-01', state: 'missed' as const } },
    };
    expect(staleOpenDate(missed, new Date(2026, 0, 3, 9, 0).getTime())).toBeUndefined();
  });
});

describe('the space', () => {
  it('counts the floors of the day', () => {
    const state = active();
    const view = spaceView(state, NOW);
    expect(view.line).toBe('two floors today.');
    expect(view.action).toBe('begin');
  });

  it('says why it is holding back when an override is on', () => {
    const state = setOverride(active(), 'sick');
    const view = spaceView(state, NOW);
    expect(view.line).toBe('Everything is optional today.');
    expect(view.caption).toBe('Sick');
  });

  it('offers a quest the user can enter', () => {
    const state = active();
    expect(focusQuest(state, NOW)?.id).toBe('f1');
  });

  it('waits for a quest that was accepted and never started', () => {
    const state = active();
    const runtimes = {
      ...state.questRuntimes,
      f1: { ...state.questRuntimes.f1!, state: 'accepted' as const },
    };
    const view = spaceView({ ...state, questRuntimes: runtimes }, NOW);
    expect(view.line).toBe('Ready when you are.');
    expect(view.action).toBe('resume');
    expect(view.actionLabel).toBe('Start');
    expect(view.questId).toBe('f1');
  });

  it('resumes a sealed quest the user accepted', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      quest: { ...plan.dungeons[0]!.floors[0]!, id: 'iq1' },
    });
    let state = activatePlan(createWorld(NOW), plan, NOW);
    state = evaluateSealedEvents(state, {
      now: new Date(2026, 0, 1, 13, 30).getTime(),
      scrollMinutes: 0,
      completions: 0,
      streak: 0,
    });
    state = acceptInterrupt(state, 'i1', new Date(2026, 0, 1, 13, 31).getTime());
    state = startQuest(state, 'iq1', new Date(2026, 0, 1, 13, 32).getTime());

    const view = spaceView(state, new Date(2026, 0, 1, 13, 33).getTime());
    expect(view.action).toBe('resume');
    expect(view.questId).toBe('iq1');
  });
});

describe('the last open day', () => {
  it('is the day the user has not closed', () => {
    const state = active();
    expect(lastOpenDate(state)).toBe('2026-01-01');
  });

  it('is gone once the day is closed', () => {
    const state = active();
    const closed = {
      ...state,
      days: { ...state.days, '2026-01-01': { ...state.days['2026-01-01']!, state: 'closed' as const } },
    };
    expect(lastOpenDate(closed)).toBeUndefined();
  });
});

describe('the close', () => {
  it('is ready when every quest is settled', () => {
    const state = active();
    const runtimes = {
      ...state.questRuntimes,
      f1: { ...state.questRuntimes.f1!, state: 'completed' as const },
      f2: { ...state.questRuntimes.f2!, state: 'declined' as const },
    };
    const ready = isReadyToClose({ ...state, questRuntimes: runtimes }, state.plans['2026-01-01'], NOW);
    expect(ready).toBe(true);
  });

  it('is not ready while a quest waits', () => {
    const state = active();
    expect(isReadyToClose(state, state.plans['2026-01-01'], NOW)).toBe(false);
  });
});
