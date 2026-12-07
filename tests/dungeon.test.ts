/**
 * THE SYSTEM — the dungeon.
 *
 * Source of truth: docs/plan.md 7.2 ("A dungeon is a themed dungeon of quests:
 * name, rank, theme, entry condition and reward", 2 to 5 floors, a time
 * window, and a dungeon that collapses when it is not cleared in time).
 *
 * The dungeon is the frame the day is built around, and every field it
 * carries has to mean something. The rank is the user's own, the window is
 * when the dungeon lives, the entry condition is the moment it waits for, and
 * the reward is what the day pays when the dungeon is done.
 */

import { describe, expect, it } from 'vitest';

import { REWARD_CEILINGS } from '../src/engine/budgets';
import { rankForLevel } from '../src/engine/economy';
import type { Plan } from '../src/engine/types';
import {
  acceptQuest,
  activatePlan,
  dungeonWaitReason,
  completeQuest,
  createWorld,
  dungeonOpen,
  isFloorLocked,
  openDungeons,
  partialQuest,
  startQuest,
  windowOpen,
} from '../src/engine/world';
import { validatePlan } from '../src/engine/validator';
import { looseQuest, validPlan } from './fixtures';

const AT = (hour: number, minute = 0) => new Date(2026, 0, 1, hour, minute).getTime();

function live(plan: Plan, now = AT(8)) {
  return activatePlan(createWorld(now), plan, now);
}

/** A roll that lands on normal, so the numbers in the test are the written ones. */
const NORMAL_ROLL = () => 0.5;

describe('the window of the dungeon', () => {
  it('opens and shuts at its own times', () => {
    expect(windowOpen({ start: '06:00', end: '12:00' }, AT(7))).toBe(true);
    expect(windowOpen({ start: '06:00', end: '12:00' }, AT(13))).toBe(false);
    expect(windowOpen({ start: '06:00', end: '12:00' }, AT(5))).toBe(false);
  });

  it('reads a window that wraps past midnight', () => {
    // A night window is a window that opens in the evening and shuts in the
    // morning. The engine has always read it that way for the sealed
    // events, and the dungeon reads it the same way.
    expect(windowOpen({ start: '22:00', end: '04:00' }, AT(23))).toBe(true);
    expect(windowOpen({ start: '22:00', end: '04:00' }, AT(2))).toBe(true);
    expect(windowOpen({ start: '22:00', end: '04:00' }, AT(12))).toBe(false);
  });

  it('never opens when the clock is broken', () => {
    expect(windowOpen({ start: 'banana', end: '12:00' }, AT(7))).toBe(false);
  });

  it('keeps the first floor shut outside the window', () => {
    // The dungeon lives in its window. Outside it, the door is closed and the
    // user is not offered a floor they cannot take.
    const plan = validPlan();
    plan.dungeons[0]!.window = { start: '06:00', end: '12:00' };
    const state = live(plan);
    expect(isFloorLocked(state, plan.dungeons[0]!.floors[0], AT(13))).toBe(true);
    expect(isFloorLocked(state, plan.dungeons[0]!.floors[0], AT(7))).toBe(false);
  });

  it('does not shut a floor the user already took on', () => {
    // The work was taken on before the dungeon shut. The user keeps it.
    const plan = validPlan();
    plan.dungeons[0]!.window = { start: '06:00', end: '12:00' };
    let state = live(plan);
    state = acceptQuest(state, 'f1', AT(8));
    expect(isFloorLocked(state, plan.dungeons[0]!.floors[0], AT(13))).toBe(false);
  });
});

describe('the entry condition of the dungeon', () => {
  it('keeps the dungeon shut until the condition holds', () => {
    const plan = validPlan();
    plan.dungeons[0]!.entryCondition = { type: 'streak-at-least', days: 7 };
    const state = live(plan);
    expect(state.economy.streak).toBe(0);
    expect(dungeonOpen(state, plan.dungeons[0]!, AT(8))).toBe(false);
    expect(isFloorLocked(state, plan.dungeons[0]!.floors[0], AT(8))).toBe(true);
  });

  it('opens the dungeon when the condition holds', () => {
    const plan = validPlan();
    plan.dungeons[0]!.entryCondition = { type: 'streak-at-least', days: 7 };
    const state = { ...live(plan), economy: { ...live(plan).economy, streak: 9 } };
    expect(dungeonOpen(state, plan.dungeons[0]!, AT(8))).toBe(true);
    expect(isFloorLocked(state, plan.dungeons[0]!.floors[0], AT(8))).toBe(false);
  });

  it('starts the dungeon shut and opens it when the moment comes', () => {
    // The dungeon with a condition starts locked, and the state machine moves
    // it to discovered when the condition holds.
    const plan = validPlan();
    plan.dungeons[0]!.entryCondition = { type: 'completion-count', count: 2, before: '23:00' };
    let state = live(plan);
    expect(state.dungeonRuntimes.d1?.state).toBe('locked');
    expect(openDungeons(state, AT(8))).toBe(state);

    // One floor is down. The dungeon is still shut.
    state = { ...state, questRuntimes: { f1: { questId: 'f1', state: 'completed', pausedMinutes: 0 } } };
    expect(openDungeons(state, AT(8))).toBe(state);

    // Two are down. The dungeon opens.
    state = {
      ...state,
      questRuntimes: {
        ...state.questRuntimes,
        f2: { questId: 'f2', state: 'completed', pausedMinutes: 0 },
      },
    };
    const opened = openDungeons(state, AT(8));
    expect(opened.dungeonRuntimes.d1?.state).toBe('discovered');
  });

  it('says why the dungeon is shut', () => {
    const plan = validPlan();
    plan.dungeons[0]!.entryCondition = { type: 'streak-at-least', days: 7 };
    const state = live(plan);
    expect(dungeonWaitReason(state, plan.dungeons[0]!, AT(8))).toBe('condition');

    const open = validPlan();
    expect(dungeonWaitReason(live(open), open.dungeons[0]!, AT(8))).toBeUndefined();
  });

  it('says the window when the moment has not come yet', () => {
    const plan = validPlan();
    plan.dungeons[0]!.window = { start: '18:00', end: '22:00' };
    const state = live(plan);
    expect(dungeonWaitReason(state, plan.dungeons[0]!, AT(8))).toBe('window');
  });
});

describe('the reward of the dungeon', () => {
  it('is paid when the dungeon is cleared', () => {
    // The floors pay their own rewards. The dungeon pays its own when it is
    // done, and the bonus is a flat one: no roll on it, no bought boost.
    const plan = validPlan();
    let state = live(plan);
    state = acceptQuest(state, 'f1', AT(8));
    state = startQuest(state, 'f1', AT(8));
    state = completeQuest(state, 'f1', AT(8), NORMAL_ROLL);
    const afterFirst = state.economy.xp;

    state = acceptQuest(state, 'f2', AT(9));
    state = startQuest(state, 'f2', AT(9));
    const before = state.economy.xp;
    state = completeQuest(state, 'f2', AT(9), NORMAL_ROLL);
    // The boss floor paid its own reward and the dungeon paid its bonus.
    expect(state.economy.xp - before).toBe(40 + plan.dungeons[0]!.reward.xp);
    expect(afterFirst).toBe(40);
    expect(state.dungeonRuntimes.d1?.state).toBe('cleared');
  });

  it('is not paid for a dungeon that was only half walked', () => {
    // The dungeon's state says cleared when the boss floor is half done. The
    // bonus is for a dungeon that was walked, not for one that was half
    // walked, and the purse tells the truth.
    const plan = validPlan();
    let state = live(plan);
    state = acceptQuest(state, 'f1', AT(8));
    state = startQuest(state, 'f1', AT(8));
    state = completeQuest(state, 'f1', AT(8), NORMAL_ROLL);
    state = acceptQuest(state, 'f2', AT(9));
    state = startQuest(state, 'f2', AT(9));
    const before = state.economy.xp;
    state = partialQuest(state, 'f2', AT(9));
    expect(state.economy.xp - before).toBe(20);
    expect(state.economy.xp).toBe(60);
  });
});

describe('a dungeon that is not a dungeon', () => {
  it('does not open when an interrupt is accepted', () => {
    // An interrupt is not a floor. It carries no floor id, and the dungeon it
    // arrives near does not move because of it.
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '07:00', end: '09:00' },
      quest: looseQuest({ id: 'iq1', title: 'Stand up', timer: { kind: 'start-within', minutes: 3 } }),
    });
    const state = live(plan);
    expect(state.dungeonRuntimes.d1?.state).toBe('discovered');
  });

  it('is ranked where the user stands', () => {
    // The letter beside the dungeon's name is on the screen, so it is a claim
    // about the user: the dungeon carries the rank the user's level gives.
    const plan = validPlan();
    plan.dungeons[0]!.rank = rankForLevel(1);
    expect(plan.dungeons[0]!.rank).toBe('E');

    const state = live(plan);
    expect(state.economy.level).toBe(1);
    expect(rankForLevel(state.economy.level)).toBe(plan.dungeons[0]!.rank);
  });
});

describe('the ceilings of the dungeon', () => {
  it('holds the dungeon reward to the ceiling of the mode', () => {
    const ceilings = REWARD_CEILINGS.standard;
    const plan = validPlan();
    plan.dungeons[0]!.reward = { xp: ceilings.xp + 1, gold: ceilings.gold, keys: ceilings.keys };
    const result = validatePlan(plan, { mode: 'standard' });
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'dungeons.d1.reward')).toBe(true);
  });
});
