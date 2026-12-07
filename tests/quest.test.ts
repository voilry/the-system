/**
 * THE SYSTEM — the quest window.
 *
 * Source of truth: docs/plan.md 7.1 (the quest, its timer and its states),
 * 9.5 (the two-minute version is worth a quarter of the reward), 8 (the
 * stakes) and 7.6 (the reply lines).
 *
 * The quest is the core verb, so the rules around it are read here on their
 * own: what the clock decides, and what the smaller version is worth.
 */

import { describe, expect, it } from 'vitest';

import { smallerQuestReward } from '../src/engine/economy';
import {
  acceptQuest,
  activatePlan,
  completeQuest,
  createWorld,
  declineQuest,
  expireQuest,
  expireQuests,
  findQuest,
  partialQuest,
  startQuest,
  useTwoMinuteVersion,
} from '../src/engine/world';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();
const HOUR = 60 * 60_000;

function start() {
  return activatePlan(createWorld(NOW), validPlan(), NOW);
}

/** A quest taken on and running, with its clock still to run. */
function running() {
  let state = start();
  state = acceptQuest(state, 'f1', NOW);
  state = startQuest(state, 'f1', NOW);
  return state;
}

describe('the clock decides', () => {
  it('does not complete a quest whose time ran out', () => {
    // plan.md 7.1 — a quest that runs out of time enters the expired state.
    const state = running();
    const after = state.questRuntimes.f1!.expiresAt! + 1000;
    const next = completeQuest(state, 'f1', after, () => 0.5);
    expect(next.questRuntimes.f1?.state).toBe('expired');
    expect(next.economy.xp).toBe(state.economy.xp);
  });

  it('does not half a quest whose time ran out', () => {
    const state = running();
    const after = state.questRuntimes.f1!.expiresAt! + 1000;
    const next = partialQuest(state, 'f1', after);
    expect(next.questRuntimes.f1?.state).toBe('expired');
    expect(next.economy.xp).toBe(state.economy.xp);
  });

  it('does not start a quest whose time ran out', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    const after = state.questRuntimes.f1!.expiresAt! + 1000;
    const next = startQuest(state, 'f1', after);
    expect(next.questRuntimes.f1?.state).toBe('expired');
  });

  it('gives the same answer whether or not the tick ran', () => {
    // The expiry is the engine's and not the tick's. A quest that ran out of
    // time is over whether the app noticed it a second ago or a minute ago.
    const state = running();
    const after = state.questRuntimes.f1!.expiresAt! + 1000;
    const withTick = expireQuests(state, after);
    const withoutTick = completeQuest(state, 'f1', after, () => 0.5);
    expect(withTick.questRuntimes.f1?.state).toBe('expired');
    expect(withoutTick.questRuntimes.f1?.state).toBe('expired');
  });

  it('pays the stake of a quest that ran out of time', () => {
    const base = running();
    const state = {
      ...base,
      economy: { ...base.economy, gold: 100, bankedGold: 100 },
    };
    const after = state.questRuntimes.f1!.expiresAt! + 1000;
    const next = expireQuest(state, 'f1', after);
    expect(next.questRuntimes.f1?.state).toBe('expired');
    // Standard takes half of what was written down.
    expect(next.economy.gold).toBe(state.economy.gold - 3);
  });

  it('completes a quest inside its clock', () => {
    const state = running();
    const next = completeQuest(state, 'f1', NOW + 1000, () => 0.5);
    expect(next.questRuntimes.f1?.state).toBe('completed');
    expect(next.economy.xp).toBeGreaterThan(state.economy.xp);
  });
});

describe('the two-minute version', () => {
  it('is worth a quarter of the quest it stands in for', () => {
    const state = start();
    const quest = findQuest(state.plans['2026-01-01'], 'f1')!;
    const smaller = useTwoMinuteVersion(state, 'f1', NOW);
    const done = completeQuest(smaller, 'f1', NOW + 1000, () => 0.5);
    // The written reward was 40 xp; the smaller version pays a tenth.
    expect(done.economy.xp - state.economy.xp).toBe(10);
    expect(smallerQuestReward(quest.reward).xp).toBe(10);
  });

  it('carries no stake', () => {
    // The market's own words: the reroll swaps a quest for its two-minute
    // version at a quarter of the reward. The fallback is the same swap, so
    // it is not a bet either.
    const state = start();
    const smaller = useTwoMinuteVersion(state, 'f1', NOW);
    const after = smaller.questRuntimes.f1!.expiresAt! + 1000;
    const expired = expireQuest(smaller, 'f1', after);
    expect(expired.economy.gold).toBe(smaller.economy.gold);
  });

  it('costs nothing when it is put down', () => {
    const state = start();
    const smaller = useTwoMinuteVersion(state, 'f1', NOW);
    const put = declineQuest(smaller, 'f1', NOW);
    expect(put.economy.gold).toBe(smaller.economy.gold);
  });

  it('can be taken from a quest that was accepted and not started', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    const smaller = useTwoMinuteVersion(state, 'f1', NOW);
    expect(smaller.questRuntimes.f1?.state).toBe('in-progress');
    expect(smaller.questRuntimes.f1?.usedTwoMinute).toBe(true);
  });

  it('cannot be taken from a quest that is already running', () => {
    const state = running();
    const next = useTwoMinuteVersion(state, 'f1', NOW);
    expect(next).toBe(state);
  });

  it('cannot be taken from a floor the dungeon keeps locked', () => {
    // The dungeon is in the way, and the smaller version is not a way around
    // it: the floor above has to be cleared first.
    const state = start();
    const next = useTwoMinuteVersion(state, 'f2', NOW);
    expect(next).toBe(state);
  });

  it('cannot be taken after the clock ran out', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    const after = state.questRuntimes.f1!.expiresAt! + 1000;
    const next = useTwoMinuteVersion(state, 'f1', after);
    expect(next).toBe(state);
  });

  it('runs on its own clock, not the clock of the quest', () => {
    const state = start();
    const smaller = useTwoMinuteVersion(state, 'f1', NOW);
    expect(smaller.questRuntimes.f1?.expiresAt).toBe(NOW + 2 * 60_000);
  });
});

describe('the reward of a quest', () => {
  it('keeps a reward of nothing at nothing', () => {
    const smaller = smallerQuestReward({ xp: 0, gold: 0, keys: 0 });
    expect(smaller).toEqual({ xp: 0, gold: 0, keys: 0 });
  });

  it('rounds a small reward up to one', () => {
    const smaller = smallerQuestReward({ xp: 2, gold: 1, keys: 0 });
    expect(smaller.xp).toBe(1);
    expect(smaller.gold).toBe(1);
  });

  it('keeps the keys the quest carried', () => {
    const smaller = smallerQuestReward({ xp: 40, gold: 20, keys: 1 });
    expect(smaller.keys).toBe(1);
  });

  it('is the same number the market quotes', () => {
    // The market says "at a quarter of the reward", and the copy and the
    // code have to agree.
    const reward = { xp: 40, gold: 20, keys: 1 };
    expect(smallerQuestReward(reward)).toEqual({ xp: 10, gold: 5, keys: 1 });
  });
});

describe('a quest that is still running', () => {
  it('keeps the clock it was accepted on', () => {
    const state = running();
    expect(state.questRuntimes.f1?.expiresAt).toBe(NOW + HOUR);
  });
});
