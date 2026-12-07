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

/**
 * A quest that belongs to no dungeon.
 *
 * Sealed content is not a floor: a hidden quest joins the day when its
 * event fires and an interrupt arrives out of turn, and neither moves the
 * dungeon on.
 */
export function looseQuest(overrides: Partial<Quest> = {}): Quest {
  const { floorId: _floorId, isBoss: _isBoss, ...base } = quest();
  return { ...base, ...overrides };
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
        // The dungeon is ranked where the user stands, and a fresh world is
        // rank E.
        rank: 'E',
        theme: 'court',
        reward: { xp: 60, gold: 30, keys: 1 },
        // The window has to cover the dungeon it holds: the boss floor is due
        // at 21:00, so the dungeon stays open until after it.
        window: { start: '06:00', end: '22:00' },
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
  const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
  world.plans[plan.date] = plan;
  world.activePlanDate = plan.date;
  return world;
}

/**
 * A plan with everything in it.
 *
 * The plain plan above has quests and nothing else. A day in the app also
 * carries a dungeon, a standalone quest, hidden content, an interrupt, a
 * card, a rule that fires, a shelf and a Gate pool — and the parts of the
 * engine that touch them are only reached when they are there. This plan
 * has all of them, so a test that drives a day can drive the whole day.
 */
export function richPlan(overrides: Partial<Plan> = {}): Plan {
  const floorOne = quest({ id: 'f1', floorId: 'd1' });
  const floorTwo = quest({
    id: 'f2',
    floorId: 'd1',
    title: 'Study block',
    objective: 'Defend twenty five minutes of study.',
    target: { value: 25, unit: 'minutes' },
    timer: { kind: 'finish-by', minutes: 45, deadline: '21:00' },
    predictedCompletion: 0.7,
  });
  const floorThree = quest({
    id: 'f3',
    floorId: 'd1',
    title: 'The last door',
    objective: 'Walk the last stretch of the court.',
    target: { value: 10, unit: 'minutes' },
    timer: { kind: 'start-within', minutes: 30 },
    predictedCompletion: 0.6,
    isBoss: true,
  });

  const solo = quest({
    id: 'q1',
    title: 'Call home',
    objective: 'Call someone who asks how you are.',
    target: { value: 10, unit: 'minutes' },
    timer: { kind: 'start-within', minutes: 60 },
    reward: { xp: 30, gold: 15, keys: 0 },
  });

  const hidden = quest({
    id: 'h1',
    title: 'The long way home',
    objective: 'Walk the long way.',
    target: { value: 15, unit: 'minutes' },
    timer: { kind: 'start-within', minutes: 90 },
    reward: { xp: 50, gold: 25, keys: 1 },
  });

  const bonus = quest({
    id: 'b1',
    title: 'One more round',
    objective: 'One more round of the thing.',
    target: { value: 20, unit: 'minutes' },
    timer: { kind: 'start-within', minutes: 120 },
    reward: { xp: 60, gold: 30, keys: 1 },
  });

  const reply = {
    onTime: 'Logged.',
    late: 'Late, but logged.',
    partial: 'Half logged.',
    streak: 'Streak holds.',
    personalBest: 'Best yet.',
    dodged: 'Skipped.',
  };

  const plan: Plan = {
    id: 'plan-rich',
    date: '2026-01-01',
    dayType: 'normal',
    focus: 'A full day.',
    focusNeed: 'physiological',
    dungeons: [
      {
        id: 'd1',
        name: 'The Hollow Court',
        rank: 'E',
        theme: 'court',
        reward: { xp: 60, gold: 30, keys: 1 },
        window: { start: '06:00', end: '22:00' },
        floors: [floorOne, floorTwo, floorThree],
      },
    ],
    quests: [solo],
    sealed: [
      {
        id: 's-hidden',
        kind: 'hidden-quest',
        window: { start: '09:00', end: '20:00' },
        quest: hidden,
        systemLine: 'The long way is still open.',
      },
      {
        id: 's-interrupt',
        kind: 'interrupt',
        window: { start: '09:00', end: '20:00' },
        quest: bonus,
        cooldownMinutes: 30,
        systemLine: 'One more round, if you want it.',
      },
      {
        id: 's-question',
        kind: 'question',
        window: { start: '09:00', end: '20:00' },
        question: {
          id: 'c-hidden',
          type: 'single-choice',
          prompt: 'When does the day go well?',
          options: [
            { id: 'morning', label: 'Morning' },
            { id: 'evening', label: 'Evening' },
          ],
          reason: 'learning: evening energy',
        },
      },
    ],
    contingencies: [
      {
        id: 'c-interrupt',
        condition: { type: 'always' },
        effect: { type: 'fire-interrupt', refId: 's-interrupt' },
      },
      {
        id: 'c-question',
        condition: { type: 'time-after', time: '12:00' },
        effect: { type: 'fire-question', refId: 's-question' },
      },
    ],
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
      {
        id: 'c-rank',
        type: 'ranking',
        prompt: 'What matters most?',
        options: [
          { id: 'a', label: 'Deep work' },
          { id: 'b', label: 'Movement' },
          { id: 'c', label: 'People' },
        ],
        reason: 'learning: priorities',
      },
    ],
    replyLines: {
      f1: reply,
      f2: reply,
      f3: reply,
      q1: reply,
      h1: reply,
      b1: reply,
    },
    gateTheme: 'Court relics',
    gatePool: [
      {
        id: 'g1',
        name: 'A court seal',
        description: 'A seal of the hollow court.',
        rarity: 'common',
        glyph: 'seal',
      },
      {
        id: 'g2',
        name: 'A lamp of the court',
        description: 'It burns without fuel.',
        rarity: 'rare',
        glyph: 'lamp',
      },
    ],
    marketStock: [
      {
        id: 'm-shield',
        name: 'Streak shield',
        type: 'streak-shield',
        price: 30,
        currency: 'gold',
        description: 'Absorbs one missed day.',
        effect: { type: 'shield-missed-day' },
      },
      {
        id: 'm-boost',
        name: 'Xp boost',
        type: 'xp-boost',
        price: 40,
        currency: 'gold',
        description: 'One hour of doubled xp.',
        effect: { type: 'xp-boost', multiplier: 1.5, minutes: 60 },
      },
      {
        id: 'm-shards',
        name: 'Shard exchange',
        type: 'shard-exchange',
        price: 5,
        currency: 'shards',
        description: 'One guaranteed pick.',
      },
    ],
    wakeTriggers: [],
    predictions: { dayCompletion: 0.75 },
    state: 'validated',
    ...overrides,
  };

  return plan;
}
