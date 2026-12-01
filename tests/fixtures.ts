/**
 * Test fixtures: a valid plan and a minimal world.
 */

import type { Plan, Quest } from '../src/engine/types';
import { createWorld, type WorldState } from '../src/engine/world';

export function quest(overrides: Partial<Quest> = {}): Quest {
  return {
    id: 'q1',
    title: 'Morning walk',
    objective: 'Walk before the sun gets high.',
    target: { value: 20, unit: 'minutes' },
    timer: { kind: 'start-within', minutes: 60 },
    reward: { xp: 40, gold: 20, keys: 1 },
    stakes: { xp: 10, gold: 5, keys: 0 },
    cue: 'After your first glass of water.',
    twoMinute: {
      title: 'Two minute walk',
      objective: 'Walk for two minutes.',
      target: { value: 2, unit: 'minutes' },
    },
    identityVote: 'Dawn Walker: vote cast.',
    needTag: 'physiological',
    verification: 'self-report',
    predictedCompletion: 0.8,
    ...overrides,
  };
}

export function validPlan(overrides: Partial<Plan> = {}): Plan {
  const floorOne = quest({ id: 'f1', floorId: 'd1' });
  const floorTwo = quest({
    id: 'f2',
    floorId: 'd1',
    title: 'Study block',
    objective: 'Defend twenty five minutes of study.',
    target: { value: 25, unit: 'minutes' },
    timer: { kind: 'finish-by', minutes: 45, deadline: '21:00' },
    predictedCompletion: 0.7,
    isBoss: true,
  });

  const plan: Plan = {
    id: 'plan-1',
    date: '2026-01-01',
    dayType: 'normal',
    focus: 'Two floors today.',
    focusNeed: 'physiological',
    dungeons: [
      {
        id: 'd1',
        name: 'The Hollow Court',
        rank: 'C',
        theme: 'court',
        reward: { xp: 60, gold: 30, keys: 1 },
        window: { start: '06:00', end: '12:00' },
        floors: [floorOne, floorTwo],
      },
    ],
    quests: [],
    sealed: [],
    contingencies: [],
    questionCards: [],
    replyLines: {
      f1: {
        onTime: 'Logged.',
        late: 'Late, but logged.',
        partial: 'Half logged.',
        streak: 'Streak holds.',
        personalBest: 'Best yet.',
        dodged: 'Skipped.',
      },
      f2: {
        onTime: 'Logged.',
        late: 'Late, but logged.',
        partial: 'Half logged.',
        streak: 'Streak holds.',
        personalBest: 'Best yet.',
        dodged: 'Skipped.',
      },
    },
    gateTheme: 'Court relics',
    gatePool: [],
    marketStock: [],
    wakeTriggers: [],
    predictions: { dayCompletion: 0.75 },
    state: 'validated',
    ...overrides,
  };

  return plan;
}

export function worldWithPlan(plan: Plan = validPlan()): WorldState {
  const world = createWorld(Date.UTC(2026, 0, 1, 7, 0));
  world.plans[plan.date] = plan;
  world.activePlanDate = plan.date;
  return world;
}
