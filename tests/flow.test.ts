/**
 * THE SYSTEM — the rules of the flow between screens.
 *
 * Source of truth: docs/design.md 12 (the four destinations), 15 (the
 * screens) and docs/plan.md 5.5 (the return flow).
 *
 * The rules live in `src/domain/flow.ts` so they can be asked here. A screen
 * that asked them differently from its neighbour was a screen that could
 * disagree with the app about where the user is.
 */

import { describe, expect, it } from 'vitest';

import {
  dockMovesTo,
  firstRunGoesToAwakening,
  notificationTapIsLive,
} from '../src/domain/flow';
import { createWorld, type WorldState } from '../src/engine/world';
import type { InterruptRuntime } from '../src/engine/types';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 9, 0).getTime();

function awake(state: WorldState): WorldState {
  return { ...state, profile: { ...state.profile, onboarded: true } };
}

function interrupt(state: InterruptRuntime['state']): InterruptRuntime {
  return {
    id: 'int-1',
    questId: 'q-1',
    state,
    firedAt: NOW,
    cooldownUntil: NOW + 60_000,
  };
}

describe('the first run', () => {
  it('goes to the Awakening', () => {
    // A fresh install knows nothing yet. The Space is the home of a user the
    // System knows.
    expect(firstRunGoesToAwakening(createWorld(NOW))).toBe(true);
  });

  it('stays in the Space once the user has woken up', () => {
    expect(firstRunGoesToAwakening(awake(createWorld(NOW)))).toBe(false);
  });

  it('stays in the Space when the world already holds a plan', () => {
    // A world with a plan in it was written by a user who had woken up.
    const state = createWorld(NOW);
    const withPlan: WorldState = {
      ...state,
      plans: { '2026-01-01': validPlan({ date: '2026-01-01' }) },
    };
    expect(firstRunGoesToAwakening(withPlan)).toBe(false);
  });
});

describe('the dock', () => {
  it('moves to another destination', () => {
    expect(dockMovesTo('today', 'space')).toBe(true);
  });

  it('does not move to the destination it is already on', () => {
    // The dock is a tab bar. The screen it is already on is not a move: a
    // push there would stack a second copy behind the back gesture.
    expect(dockMovesTo('space', 'space')).toBe(false);
  });
});

describe('a tapped notification', () => {
  it('opens the screen when it points at nothing in particular', () => {
    expect(notificationTapIsLive(undefined, [])).toBe(true);
  });

  it('opens the screen when the interrupt is still waiting', () => {
    expect(notificationTapIsLive('int-1', [interrupt('shown')])).toBe(true);
  });

  it('does not open the screen when the interrupt was answered', () => {
    expect(notificationTapIsLive('int-1', [interrupt('accepted')])).toBe(false);
    expect(notificationTapIsLive('int-1', [interrupt('declined')])).toBe(false);
  });

  it('does not open the screen when the interrupt expired', () => {
    expect(notificationTapIsLive('int-1', [interrupt('expired')])).toBe(false);
  });

  it('does not open the screen when the interrupt is not in the world', () => {
    // A stale notice from a day that is gone.
    expect(notificationTapIsLive('int-1', [])).toBe(false);
  });
});
