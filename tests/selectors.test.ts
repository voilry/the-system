/**
 * THE SYSTEM — the view selectors.
 *
 * The selectors are the copy rules of docs/design.md section 16 in code.
 * They are pure, so they are tested without a renderer.
 */

import { describe, expect, it } from 'vitest';

import {
  beforeWakeTime,
  closeRevealPlan,
  currentPlan,
  eveningMinutes,
  focusQuest,
  isBossQuest,
  isReadyToClose,
  lastClosedDate,
  lastOpenDate,
  morningMinutes,
  morningRevealPlan,
  nextInterruptToDeliver,
  nextPlan,
  planWaits,
  revealPlan,
  spaceView,
  staleOpenDate,
} from '../src/domain/selectors';
import { activatePlan, acceptInterrupt, closeDay, createWorld, evaluateSealedEvents, setOverride, startQuest } from '../src/engine/world';
import type { InterruptRuntime } from '../src/engine/types';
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

  it('is never a plan that has already been lived', () => {
    // The reveal falls back to this when it is opened without a date. A plan
    // from last week is history, not the next thing to live.
    const state = active();
    const closed = {
      ...state,
      activePlanDate: undefined,
      plans: {
        '2026-01-01': { ...state.plans['2026-01-01']!, state: 'closed' as const },
      },
    };
    expect(nextPlan(closed, NOW)).toBeUndefined();
    expect(revealPlan(closed, NOW)).toBeUndefined();
  });

  it('is the earliest day ahead, not the last one in the book', () => {
    // The book holds two days and the day before them is missing. The user
    // lives the earlier one first.
    const state = active();
    const later = validPlan({ date: '2026-01-03', state: 'validated' });
    const sooner = validPlan({ date: '2026-01-02', state: 'validated' });
    const book = {
      ...state,
      activePlanDate: undefined,
      plans: { '2026-01-01': state.plans['2026-01-01']!, '2026-01-02': sooner, '2026-01-03': later },
    };
    // Tomorrow is written, so it wins.
    expect(nextPlan(book, NOW)?.date).toBe('2026-01-02');
    // Tomorrow is missing: the day after it is the next one to live.
    const gap = { ...book, plans: { '2026-01-01': state.plans['2026-01-01']!, '2026-01-03': later } };
    expect(nextPlan(gap, NOW)?.date).toBe('2026-01-03');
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

describe('the plan reveal', () => {
  it('shows the day that has just gone live in the morning', () => {
    const state = active();
    expect(morningRevealPlan(state, NOW)?.date).toBe('2026-01-01');
  });

  it('shows nothing in the morning while the plan is still waiting', () => {
    const state = active();
    const tomorrow = validPlan({ date: '2026-01-02', state: 'validated' });
    const withTomorrow = { ...state, plans: { ...state.plans, '2026-01-02': tomorrow } };
    const later = new Date(2026, 0, 2, 9, 0).getTime();
    expect(morningRevealPlan(withTomorrow, later)).toBeUndefined();
  });

  it('shows the plan for the day after the day that was closed', () => {
    const state = active();
    const tomorrow = validPlan({ date: '2026-01-02', state: 'validated' });
    const withTomorrow = { ...state, plans: { ...state.plans, '2026-01-02': tomorrow } };
    const closed = closeDay(withTomorrow, '2026-01-01', undefined, NOW).state;
    expect(lastClosedDate(closed)).toBe('2026-01-01');
    expect(closeRevealPlan(closed, NOW)?.date).toBe('2026-01-02');
  });

  it('does not show the same plan twice', () => {
    const state = active();
    const tomorrow = validPlan({ date: '2026-01-02', state: 'validated' });
    const withTomorrow = { ...state, plans: { ...state.plans, '2026-01-02': tomorrow } };
    const closed = closeDay(withTomorrow, '2026-01-01', undefined, NOW).state;
    const shown = { ...closed, plans: { ...closed.plans, '2026-01-02': { ...tomorrow, revealShownAt: NOW } } };
    expect(closeRevealPlan(shown, NOW)).toBeUndefined();
  });

  it('does not show the plan for the day after the one it just showed', () => {
    // One close, one reveal. The plan for the next day waits for its own
    // close.
    const state = active();
    const tomorrow = validPlan({ date: '2026-01-02', state: 'validated' });
    const later = validPlan({ date: '2026-01-03', state: 'validated' });
    const withBoth = {
      ...state,
      plans: { ...state.plans, '2026-01-02': tomorrow, '2026-01-03': later },
    };
    const closed = closeDay(withBoth, '2026-01-01', undefined, NOW).state;
    const shown = { ...closed, plans: { ...closed.plans, '2026-01-02': { ...tomorrow, revealShownAt: NOW } } };
    expect(closeRevealPlan(shown, NOW)).toBeUndefined();
  });

  it('shows today when the day that was closed is in the past', () => {
    // The user was away. The missed days are gone: the next plan is for
    // today, not for yesterday.
    const state = active();
    const todayPlan = validPlan({ date: '2026-01-05', state: 'validated' });
    const withToday = { ...state, plans: { ...state.plans, '2026-01-05': todayPlan } };
    const closed = closeDay(withToday, '2026-01-01', undefined, NOW).state;
    const later = new Date(2026, 0, 5, 9, 0).getTime();
    expect(closeRevealPlan(closed, later)?.date).toBe('2026-01-05');
  });
});

describe('the wake time', () => {
  it('is before the day starts', () => {
    const state = createWorld(NOW);
    const early = new Date(2026, 0, 1, 5, 0).getTime();
    expect(beforeWakeTime(state, early)).toBe(true);
  });

  it('is over once the day has started', () => {
    const state = createWorld(NOW);
    expect(beforeWakeTime(state, NOW)).toBe(false);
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
    expect(view.line).toBe('2 floors today.');
    expect(view.action).toBe('begin');
  });

  it('says Planning while a call is in flight', () => {
    // The flag is the app's own: a call in flight is true only while this
    // process is alive, so it is passed to the Space and not read out of
    // the user's saved world.
    //
    // A day that is already live keeps its own answer — the floors are
    // still there while the next night is written.
    expect(spaceView(active(), NOW, 'ok', true).line).toBe('2 floors today.');
    expect(spaceView(createWorld(NOW), NOW, 'ok', true).line).toBe('Planning.');
    expect(spaceView(createWorld(NOW), NOW, 'ok', true).coreState).toBe('planning');
  });

  it('does not keep a planning flag in the world', () => {
    // The world is the user's history. A flag that says "the app is calling
    // a model right now" used to be written into it, which rewrote the
    // saved file twice a night to say that the app was busy.
    expect(Object.keys(createWorld(NOW))).not.toContain('planning');
  });

  it('says why it is holding back when an override is on', () => {
    const state = setOverride(active(), 'sick', new Date(2026, 0, 1, 7, 0).getTime());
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
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    state = acceptInterrupt(state, 'i1', new Date(2026, 0, 1, 13, 31).getTime());
    state = startQuest(state, 'iq1', new Date(2026, 0, 1, 13, 32).getTime());

    const view = spaceView(state, new Date(2026, 0, 1, 13, 33).getTime());
    expect(view.action).toBe('resume');
    expect(view.questId).toBe('iq1');
  });

  it('offers to close a day the user left open', () => {
    // The day the user opened is still open, and the new day's plan waits
    // for it. The Space has to offer the one thing that settles it, or the
    // user is stranded with a day they cannot close.
    const state = active();
    const tomorrow = validPlan({ date: '2026-01-02', state: 'validated' });
    const stale = {
      ...state,
      plans: { ...state.plans, '2026-01-02': tomorrow },
    };
    const view = spaceView(stale, new Date(2026, 0, 2, 9, 0).getTime());
    expect(view.action).toBe('close');
    // design.md 16.3 — a button is one or two words.
    expect(view.actionLabel).toBe('Close');
    expect(view.line).toBe('A day is still open.');
  });

  it('says it is waiting for the morning when the plan is held', () => {
    // The reveal is held for the morning and the plan is written but not
    // live. The Space must not say that nothing is scheduled: the plan is
    // there, it is waiting for the user to wake up.
    const world = createWorld(NOW);
    const held = {
      ...world,
      plans: { '2026-01-01': validPlan({ date: '2026-01-01', state: 'validated' }) },
      settings: { ...world.settings, revealPlanAt: 'morning' as const, wakeTime: '07:00' },
    };
    const early = new Date(2026, 0, 1, 6, 0).getTime();
    const view = spaceView(held, early);
    expect(view.line).toBe('The next plan waits for morning.');
  });

  it('does not wait for the morning when the reveal is at the close', () => {
    const world = createWorld(NOW);
    const held = {
      ...world,
      plans: { '2026-01-01': validPlan({ date: '2026-01-01', state: 'validated' }) },
      settings: { ...world.settings, revealPlanAt: 'close' as const, wakeTime: '07:00' },
    };
    const early = new Date(2026, 0, 1, 6, 0).getTime();
    expect(spaceView(held, early).line).not.toBe('The next plan waits for morning.');
  });

  it('says why it is holding back in every state', () => {
    // The streak gives way to the override in one quiet extra, never two.
    // The rule used to live in three of the five branches, so a running
    // quest showed the streak while an idle one showed the override.
    const state = setOverride(active(), 'sick', new Date(2026, 0, 1, 7, 0).getTime());
    const runtimes = {
      ...state.questRuntimes,
      f1: {
        ...state.questRuntimes.f1!,
        state: 'in-progress' as const,
        startedAt: NOW - 60_000,
        expiresAt: NOW + 60 * 60_000,
      },
    };
    expect(spaceView({ ...state, questRuntimes: runtimes }, NOW).caption).toBe('Sick');
    expect(spaceView(state, NOW).caption).toBe('Sick');
  });
});

describe('the boss floor', () => {
  it('is the floor the plan flagged', () => {
    const plan = validPlan();
    expect(isBossQuest(plan, plan.dungeons[0]!.floors[1])).toBe(true);
    expect(isBossQuest(plan, plan.dungeons[0]!.floors[0])).toBe(false);
  });

  it('is the last floor when the plan flagged none', () => {
    // The engine clears the dungeon on the last floor when no floor is
    // flagged, so the screen has to call that floor the boss too.
    const plan = validPlan();
    const floors = plan.dungeons[0]!.floors.map((floor) => ({ ...floor, isBoss: undefined }));
    const unflagged = {
      ...plan,
      dungeons: [{ ...plan.dungeons[0]!, floors }],
    };
    expect(isBossQuest(unflagged, floors[1])).toBe(true);
    expect(isBossQuest(unflagged, floors[0])).toBe(false);
  });

  it('is a quest the plan flagged, wherever it stands', () => {
    const plan = validPlan();
    const flagged = { ...plan.dungeons[0]!.floors[0]!, isBoss: true };
    expect(isBossQuest(plan, flagged)).toBe(true);
  });

  it('is nothing for a quest outside a dungeon', () => {
    const plan = validPlan();
    const solo = { ...plan.dungeons[0]!.floors[0]!, floorId: undefined };
    expect(isBossQuest(plan, solo)).toBe(false);
    expect(isBossQuest(undefined, plan.dungeons[0]!.floors[1])).toBe(false);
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

describe('the wake time', () => {
  it('is the number of minutes after midnight', () => {
    const state = createWorld();
    state.settings.wakeTime = '08:00';
    state.settings.completeDayTime = '22:00';
    expect(morningMinutes(state)).toBe(8 * 60);
    expect(eveningMinutes(state)).toBe(22 * 60);
  });

  it('is before the wake time early in the morning', () => {
    const state = createWorld();
    state.settings.wakeTime = '08:00';
    const early = new Date(2026, 0, 2, 7, 30).getTime();
    expect(beforeWakeTime(state, early)).toBe(true);
  });

  it('is not before the wake time later', () => {
    const state = createWorld();
    state.settings.wakeTime = '08:00';
    expect(beforeWakeTime(state, new Date(2026, 0, 2, 8, 0).getTime())).toBe(false);
    expect(beforeWakeTime(state, new Date(2026, 0, 2, 12, 0).getTime())).toBe(false);
  });
});

describe('a plan that waits in the book', () => {
  const MORNING = new Date(2026, 0, 2, 7, 30).getTime();

  function waiting(): ReturnType<typeof createWorld> {
    const state = createWorld();
    state.settings.wakeTime = '08:00';
    state.settings.revealPlanAt = 'morning';
    return state;
  }

  it('waits when it is for a later day', () => {
    expect(planWaits(waiting(), '2026-01-03', MORNING)).toBe(true);
  });

  it('does not wait when it is for a day that is gone', () => {
    // A plan for yesterday is a plan that was not opened. It waits for
    // nothing: the day is over.
    expect(planWaits(waiting(), '2026-01-01', MORNING)).toBe(false);
  });

  it('waits for today when the morning is held and the user has not woken', () => {
    expect(planWaits(waiting(), '2026-01-02', MORNING)).toBe(true);
  });

  it('goes on the stage for today once the user is up', () => {
    const later = new Date(2026, 0, 2, 9, 0).getTime();
    expect(planWaits(waiting(), '2026-01-02', later)).toBe(false);
  });

  it('goes on the stage for today when the reveal is not held for the morning', () => {
    const state = waiting();
    state.settings.revealPlanAt = 'close';
    expect(planWaits(state, '2026-01-02', MORNING)).toBe(false);
  });

  it('always waits for a later day, whatever the reveal setting', () => {
    const state = waiting();
    state.settings.revealPlanAt = 'close';
    expect(planWaits(state, '2026-01-03', MORNING)).toBe(true);
  });
});

describe('the interrupt that comes next', () => {
  const AT = new Date(2026, 0, 2, 7, 30).getTime();

  function shown(id: string): InterruptRuntime {
    return { id, questId: `q-${id}`, state: 'shown', firedAt: AT };
  }

  it('is the one the engine armed and the app has not shown', () => {
    const pending = nextInterruptToDeliver([shown('e1')], new Set());
    expect(pending?.id).toBe('e1');
  });

  it('is nothing when there is no interrupt waiting', () => {
    expect(nextInterruptToDeliver([], new Set())).toBeUndefined();
    const armed: InterruptRuntime = { id: 'e1', questId: 'q1', state: 'armed' };
    expect(nextInterruptToDeliver([armed], new Set())).toBeUndefined();
  });

  it('waits while an interrupt it already asked is still unanswered', () => {
    // One question at a time. A second takeover would replace the first, and
    // the first would never be answered.
    const interrupts = [shown('e1'), shown('e2')];
    expect(nextInterruptToDeliver(interrupts, new Set(['e1']))).toBeUndefined();
  });

  it('asks the next one once the first has been answered', () => {
    const answered: InterruptRuntime = { ...shown('e1'), state: 'accepted' };
    const interrupts = [answered, shown('e2')];
    expect(nextInterruptToDeliver(interrupts, new Set(['e1']))?.id).toBe('e2');
  });

  it('does not ask the same one twice', () => {
    expect(nextInterruptToDeliver([shown('e1')], new Set(['e1']))).toBeUndefined();
  });
});
