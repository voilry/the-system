/**
 * THE SYSTEM — the signals and the device.
 *
 * Source of truth: docs/plan.md 16.4 (privacy: "The user can see and
 * toggle which signals are shared") and 10.1 (permissions as unlocks).
 *
 * The consent and the permission are two different things, and the app
 * holds both. The consent is the app's promise to the user; the permission
 * is the device's answer, and the user can change it in the system
 * settings while the app is in the background.
 *
 * When the two disagree, the app has to follow the device: it reads
 * nothing without the permission, the planner must not be told a signal is
 * shared when it is not, and the numbers the app already read go with the
 * consent.
 */

import { describe, expect, it } from 'vitest';

import { applySignalGrants, createWorld, updateSettings } from '../src/engine/world';
import type { UsageFacts, WorldState } from '../src/engine/world';

const START = new Date(2026, 0, 1, 7, 0).getTime();

function world(patch: (state: WorldState) => WorldState = (state) => state): WorldState {
  return patch(createWorld(START));
}

const USAGE: UsageFacts = {
  date: '2026-01-01',
  scrollMinutes: 40,
  idleMinutes: 12,
  at: START,
};

describe('the consent follows the device', () => {
  it('turns the signal on when the device grants it', () => {
    const next = applySignalGrants(world(), { usage: true, health: false });
    expect(next.settings.sharedUsage).toBe(true);
    expect(next.settings.sharedHealth).toBe(false);
  });

  it('turns the signal off when the permission is revoked', () => {
    // The user revokes Usage Access in the system settings and comes back.
    // The app reads nothing, the planner must not be told the signal is
    // shared, and the switch in Settings must not say "on" for a signal
    // that will never arrive.
    const shared = world((state) => ({
      ...state,
      settings: { ...state.settings, sharedUsage: true },
      usage: USAGE,
    }));
    expect(shared.settings.sharedUsage).toBe(true);

    const revoked = applySignalGrants(shared, { usage: false, health: false });
    expect(revoked.settings.sharedUsage).toBe(false);
    // The numbers the app already read go with the consent.
    expect(revoked.usage).toBeUndefined();
  });

  it('heals on its own when the grant comes back', () => {
    const revoked = applySignalGrants(
      world((state) => ({ ...state, settings: { ...state.settings, sharedUsage: true } })),
      { usage: false, health: false },
    );
    expect(revoked.settings.sharedUsage).toBe(false);

    const granted = applySignalGrants(revoked, { usage: true, health: false });
    expect(granted.settings.sharedUsage).toBe(true);
  });

  it('never turns a signal the user turned off on purpose back on', () => {
    // The opt-out is the user's own decision and it outranks the device.
    const optedOut = world((state) => ({
      ...state,
      settings: { ...state.settings, usageOptOut: true, healthOptOut: true },
    }));
    const next = applySignalGrants(optedOut, { usage: true, health: true });
    expect(next.settings.sharedUsage).toBe(false);
    expect(next.settings.sharedHealth).toBe(false);
  });

  it('leaves the world alone when nothing changed', () => {
    const before = world();
    expect(applySignalGrants(before, { usage: false, health: false })).toBe(before);
  });

  it('does the same for the health signal', () => {
    const shared = world((state) => ({
      ...state,
      settings: { ...state.settings, sharedHealth: true },
    }));
    const revoked = applySignalGrants(shared, { usage: false, health: false });
    expect(revoked.settings.sharedHealth).toBe(false);
  });
});

describe('turning a signal off in Settings', () => {
  it('takes the numbers the app already read with it', () => {
    const shared = world((state) => ({
      ...state,
      settings: { ...state.settings, sharedUsage: true },
      usage: USAGE,
    }));
    const off = updateSettings(shared, { sharedUsage: false });
    expect(off.settings.sharedUsage).toBe(false);
    expect(off.usage).toBeUndefined();
  });
});
