/**
 * THE SYSTEM — the dodge and the broken dungeon.
 *
 * Source of truth: docs/plan.md 7.1 (a quest ends in declined), 7.2 (a
 * dungeon that is not cleared in time collapses) and 8 (the modes: what a
 * dodged quest costs, whether it comes back, whether it is called out).
 *
 * These are the rules the user can feel: the System asks for the work, the
 * user can put it down, and something true happens when they do.
 */

import { describe, expect, it } from 'vitest';

import { DODGE_STAKE_STEP } from '../src/engine/budgets';
import { questStakesFor, raisedQuestStakes } from '../src/engine/economy';
import type { IntensityMode } from '../src/engine/types';
import {
  acceptQuest,
  activatePlan,
  dungeonBroken,
  closeDay,
  completeQuest,
  createWorld,
  declineQuest,
  isFloorLocked,
  updateProfile,
} from '../src/engine/world';
import type { WorldState } from '../src/engine/world';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();

/** A world with something in the purse, so a stake can actually be taken. */
function start(mode: IntensityMode = 'standard'): WorldState {
  const world = createWorld(NOW);
  world.profile.mode = mode;
  world.economy = { ...world.economy, xp: 100, gold: 50, bankedXp: 100, bankedGold: 50 };
  return activatePlan(world, validPlan(), NOW);
}

describe('the dodge', () => {
  it('ends the quest and takes the stake', () => {
    const state = start('hard');
    const before = state.economy.xp;
    const dodged = declineQuest(state, 'f1', NOW);

    expect(dodged.questRuntimes.f1?.state).toBe('declined');
    expect(dodged.questRuntimes.f1?.declines).toBe(1);
    expect(dodged.economy.xp).toBeLessThan(before);
    // The engine records what it actually took, so the screen never guesses.
    expect(dodged.questRuntimes.f1?.paidStakes?.xp).toBeGreaterThan(0);
  });

  it('takes half the stake in Standard, which only notes a dodge', () => {
    const standard = declineQuest(start('standard'), 'f1', NOW);
    const hard = declineQuest(start('hard'), 'f1', NOW);
    expect(standard.questRuntimes.f1?.paidStakes?.xp).toBe(
      (hard.questRuntimes.f1?.paidStakes?.xp ?? 0) / 2,
    );
  });

  it('hands the quest back in No Mercy', () => {
    // plan.md 8 — No Mercy returns the same quest until it is cleared.
    const state = start('no-mercy');
    const dodged = declineQuest(state, 'f1', NOW);

    expect(dodged.questRuntimes.f1?.state).toBe('offered');
    expect(dodged.questRuntimes.f1?.declines).toBe(1);
    // The dungeon waits: the quest is still on the table.
    expect(dungeonBroken(dodged, validPlan().dungeons[0]!.floors[0]!)).toBe(false);
  });

  it('raises the stake with every dodge', () => {
    const first = declineQuest(start('no-mercy'), 'f1', NOW);
    const second = declineQuest(first, 'f1', NOW + 1000);

    const firstCost = first.questRuntimes.f1?.paidStakes?.xp ?? 0;
    const secondCost = second.questRuntimes.f1?.paidStakes?.xp ?? 0;
    expect(secondCost).toBeGreaterThan(firstCost);
    expect(second.questRuntimes.f1?.declines).toBe(2);
  });

  it('caps the rise at the mode ceiling', () => {
    const stakes = { xp: 100, gold: 50, keys: 1 };
    const raised = raisedQuestStakes(stakes, 20, 'no-mercy');
    expect(raised.xp).toBeLessThanOrEqual(180);
    expect(raised.gold).toBeLessThanOrEqual(90);
    expect(DODGE_STAKE_STEP).toBeGreaterThan(0);
  });

  it('raises the stake in Hard as well as in No Mercy', () => {
    // plan.md 8 — Hard calls a dodge out and raises the stake. The quest
    // does not come back, but the next one of the same kind is dearer.
    const stakes = { xp: 10, gold: 5, keys: 0 };
    const hard = questStakesFor(stakes, 'hard', 1);
    const standard = questStakesFor(stakes, 'standard', 1);
    expect(hard.xp).toBeGreaterThan(questStakesFor(stakes, 'hard', 0).xp);
    // Standard only notes a dodge. It does not raise the price.
    expect(standard.xp).toBe(questStakesFor(stakes, 'standard', 0).xp);
  });

  it('counts the keys the dodge actually took', () => {
    // The screen shows what was paid. The keys were taken from the purse,
    // so the number cannot be zero when the purse had keys.
    const plan = validPlan();
    const floor = plan.dungeons[0]?.floors[0];
    if (!floor) throw new Error('the fixture has no floor');
    floor.stakes = { xp: 10, gold: 5, keys: 1 };

    const world = createWorld(NOW);
    world.profile.mode = 'hard';
    world.economy = { ...world.economy, xp: 100, gold: 50, bankedXp: 100, bankedGold: 50, keys: 2 };
    const state = activatePlan(world, plan, NOW);

    const dodged = declineQuest(state, floor.id, NOW);
    expect(dodged.economy.keys).toBe(1);
    expect(dodged.questRuntimes[floor.id]?.paidStakes?.keys).toBe(1);
  });

  it('does not charge for the same dodge twice', () => {
    // The quest that came back already paid at the dodge. The close does
    // not take the same stake a second time.
    const state = declineQuest(start('no-mercy'), 'f1', NOW);
    const afterDodge = state.economy.xp;
    const closed = closeDay(state, '2026-01-01', undefined, NOW + 60_000).state;
    const runtime = closed.questRuntimes.f1;
    expect(runtime?.state).toBe('expired');
    expect(runtime?.paidStakes?.xp).toBeGreaterThan(0);
    expect(closed.economy.xp).toBe(afterDodge);
  });
});

describe('the broken dungeon', () => {
  it('collapses when a floor is dodged', () => {
    // plan.md 7.2 — a dungeon that breaks collapses there and then.
    const state = declineQuest(start('standard'), 'f1', NOW);
    expect(state.dungeonRuntimes.d1?.state).toBe('collapsed');
    expect(dungeonBroken(state, validPlan().dungeons[0]!.floors[0]!)).toBe(true);
  });

  it('closes the floors under the break', () => {
    const state = declineQuest(start('standard'), 'f1', NOW);
    const floorTwo = validPlan().dungeons[0]!.floors[1]!;
    expect(isFloorLocked(state, floorTwo)).toBe(true);
  });

  it('does not charge for a floor the System kept locked', () => {
    // The System does not bill for a door it kept closed. The floor that
    // was on the table still costs: that one was the user's to take.
    const state = start('standard');
    const before = state.economy.xp;
    const closed = closeDay(state, '2026-01-01', undefined, NOW + 60_000).state;

    // The first floor was the open one: half of ten xp in Standard.
    expect(before - closed.economy.xp).toBe(5);
    expect(closed.questRuntimes.f1?.state).toBe('expired');
    // The second floor was locked, so it cost nothing.
    expect(closed.questRuntimes.f2?.state).toBe('expired');
  });

  it('collapses at the close when the dungeon was not cleared', () => {
    // plan.md 7.2 — a dungeon that is not cleared in time collapses.
    const accepted = acceptQuest(start('standard'), 'f1', NOW);
    const closed = closeDay(accepted, '2026-01-01', undefined, NOW + 60_000);
    expect(closed.state.dungeonRuntimes.d1?.state).toBe('collapsed');
    // The digest says so, and the planner reads it.
    expect(closed.digest.dungeons[0]?.state).toBe('collapsed');
  });

  it('keeps a cleared dungeon standing', () => {
    const accepted = acceptQuest(start('standard'), 'f1', NOW);
    const cleared = completeQuest(accepted, 'f1', NOW + 1000);
    expect(cleared.dungeonRuntimes.d1?.state).toBe('floor-cleared');

    const acceptedTwo = acceptQuest(cleared, 'f2', NOW + 2000);
    const done = completeQuest(acceptedTwo, 'f2', NOW + 3000);
    expect(done.dungeonRuntimes.d1?.state).toBe('cleared');

    const closed = closeDay(done, '2026-01-01', undefined, NOW + 60_000);
    expect(closed.state.dungeonRuntimes.d1?.state).toBe('cleared');
    expect(closed.digest.dungeons[0]?.state).toBe('cleared');
  });

  it('never locks a floor that was already cleared', () => {
    const accepted = acceptQuest(start('standard'), 'f1', NOW);
    const cleared = completeQuest(accepted, 'f1', NOW + 1000);
    const floorOne = validPlan().dungeons[0]!.floors[0]!;
    expect(isFloorLocked(cleared, floorOne)).toBe(false);
  });
});

describe('the mode', () => {
  it('cannot be dropped through a profile edit', () => {
    // plan.md 8 — the lock-in holds. The mode is changed through the locked
    // action, never through a profile patch.
    const world = createWorld(NOW);
    const patched = updateProfile(world, { mode: 'standard' });
    expect(patched.profile.mode).toBe(world.profile.mode);
  });
});
