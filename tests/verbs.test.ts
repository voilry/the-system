/**
 * THE SYSTEM — the verbs.
 *
 * The store owns the IO: it reads the device, it calls the model and it
 * writes the world down. The engine owns the world: every change to it is a
 * pure function over the state. Between them are the decisions the verbs
 * make before they act — whether the day can close, whether an answer is a
 * new one, whether the day has to bend.
 *
 * These are the questions the screens ask the app when they tap something,
 * so they are held here.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { answerVerb, dayCanClose, overrideVerb } from '../src/domain/verbs';
import { PLAN_LIMITS } from '../src/engine/budgets';
import { effortCapMinutes } from '../src/engine/overrides';
import { amendPlan, activatePlan, closeDay, createWorld, type WorldState } from '../src/engine/world';
import { richPlan, validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 9, 0).getTime();
const DATE = '2026-01-01';

function liveWorld(plan = validPlan()): WorldState {
  return activatePlan(createWorld(NOW), plan, NOW);
}

function dayMinutes(state: WorldState, date: string): number {
  const plan = state.plans[date];
  if (!plan) return 0;
  return [
    ...plan.dungeons.flatMap((dungeon) => dungeon.floors),
    ...plan.quests,
    ...plan.sealed.flatMap((event) => (event.quest ? [event.quest] : [])),
  ].reduce((sum, quest) => sum + quest.timer.minutes, 0);
}

describe('the user says they are sick', () => {
  it('and the day bends', () => {
    // plan.md 14.2 — the System must respect the user's overrides.
    const world = liveWorld();
    expect(dayMinutes(world, DATE)).toBeGreaterThan(effortCapMinutes('sick'));

    const verb = overrideVerb(world, 'sick', DATE, NOW, false);
    expect(verb.state.settings.override).toBe('sick');
    expect(dayMinutes(verb.state, DATE)).toBeLessThanOrEqual(effortCapMinutes('sick'));
  });

  it('and the day bends the same way whether or not a model is there', () => {
    // The bug this holds down: the code floor ran only when there was no
    // model, so a configured model that failed left the user with the full
    // day they had just said they could not do.
    const world = liveWorld();
    const withModel = overrideVerb(world, 'sick', DATE, NOW, true);
    const without = overrideVerb(world, 'sick', DATE, NOW, false);

    expect(withModel.state.plans[DATE]).toEqual(without.state.plans[DATE]);
    expect(withModel.rewrite).toBe(true);
    expect(without.rewrite).toBe(false);
    expect(without.reason).toBeTruthy();
  });

  it('and the floor is not a wake of the model', () => {
    // plan.md 6.4 — the budget is on the mid-day AI wakes. The code scaling
    // the day down is not the model speaking, so it costs the day nothing.
    const world = liveWorld();
    const verb = overrideVerb(world, 'sick', DATE, NOW, true);
    expect(verb.state.midDayWakes).toBe(0);
    expect(verb.state.budget?.used.midDayWakes ?? 0).toBe(0);
  });

  it('while the model that rewrites the day spends one', () => {
    const world = liveWorld();
    const amended = amendPlan(world, validPlan({ id: 'plan-2' }), NOW);
    expect(amended.midDayWakes).toBe(1);
    expect(amended.budget?.used.midDayWakes).toBe(1);
  });

  it('and clearing it leaves the day alone', () => {
    const world = liveWorld();
    const verb = overrideVerb(world, undefined, DATE, NOW, true);
    expect(verb.state.settings.override).toBeUndefined();
    expect(verb.rewrite).toBe(false);
  });
});

describe('the day is closed', () => {
  it('only while it is open', () => {
    const world = liveWorld();
    expect(dayCanClose(world, DATE)).toBe(true);
    expect(dayCanClose(world, '2026-01-02')).toBe(false);
  });

  it('and never twice', () => {
    const world = liveWorld();
    const closed = closeDay(world, DATE, undefined, NOW).state;
    expect(dayCanClose(closed, DATE)).toBe(false);
    // The engine refuses the second close as well, so the world holds one
    // digest and not two.
    expect(closeDay(closed, DATE, undefined, NOW).state.history).toHaveLength(1);
  });

  it('and a day that was never opened was missed, not closed', () => {
    const world = liveWorld();
    const missed: WorldState = {
      ...world,
      days: { ...world.days, [DATE]: { date: DATE, state: 'missed' } },
    };
    expect(dayCanClose(missed, DATE)).toBe(false);
  });
});

describe('a card is answered', () => {
  it('and the answer is new the first time', () => {
    const world = activatePlan(createWorld(NOW), richPlan(), NOW);
    const first = answerVerb(world, 'c-focus', 'work', NOW);
    expect(first.fresh).toBe(true);
    expect(first.card?.id).toBe('c-focus');
    expect(first.filed).toBe('work');  });

  it('and it is not new the second time', () => {
    // The engine keeps one answer, and the memory has to keep one too: the
    // planner reads the memory, and a second line there says the user
    // answered twice.
    const world = activatePlan(createWorld(NOW), richPlan(), NOW);
    const first = answerVerb(world, 'c-focus', 'work', NOW);
    const second = answerVerb(first.state, 'c-focus', 'rest', NOW);
    expect(second.fresh).toBe(false);
    expect(second.filed).toBeUndefined();
    expect(second.state.questionAnswers).toHaveLength(1);
    expect(second.state.questionAnswers[0]?.answer).toBe('work');
  });

  it('and the store files the answer only when the world took one', () => {
    const source = readFileSync('src/state/store.tsx', 'utf8');
    const start = source.indexOf('answerQuestion: (cardId, answer)');
    expect(start).toBeGreaterThan(-1);
    const body = source.slice(start, start + 1200);
    expect(body).toContain('answerVerb(');
    const guard = body.indexOf('if (!verb.fresh');
    const filing = body.indexOf('journalAnswer(');
    expect(guard).toBeGreaterThan(-1);
    expect(filing).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(filing);
  });
});

describe('the caps the code holds', () => {
  it('the day ceiling is the one the validator teaches', () => {
    // The floor has to be measured against the same number the prompt and
    // the validator use, or the day bends to a cap nothing else knows.
    expect(effortCapMinutes('sick')).toBeLessThan(PLAN_LIMITS.maxDailyEffortMinutes);
    expect(effortCapMinutes(undefined)).toBe(PLAN_LIMITS.maxDailyEffortMinutes);
  });
});
