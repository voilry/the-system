/**
 * THE SYSTEM — what the app says about itself.
 *
 * Source of truth: docs/design.md 15.14 (Settings) and §16 (copy: every
 * string carries information).
 *
 * The rows on the Settings screen are the app's account of itself. A row
 * that says "Granted" when the user has not granted it, or "Not granted"
 * after they have, is a lie the user can see with their own eyes.
 *
 * The values are written in `src/domain/settings.ts` so they can be asked
 * about. These are the questions.
 */

import { describe, expect, it } from 'vitest';

import { goalsValue, MODE_CHOICES, PERSONA_CHOICES, settingsSummary } from '../src/domain/settings';
import { createWorld } from '../src/engine/world';
import type { WorldState } from '../src/engine/world';

const START = new Date(2026, 0, 1, 7, 0).getTime();

function world(patch: (state: WorldState) => WorldState = (state) => state): WorldState {
  return patch(createWorld(START));
}

function summary(overrides: Partial<Parameters<typeof settingsSummary>[0]> = {}) {
  return settingsSummary({
    state: world(),
    overlayGranted: false,
    batteryExempt: false,
    exactAlarms: false,
    autoRunLive: false,
    saveFailed: false,
    nativeAvailable: true,
    ...overrides,
  });
}

describe('the Settings screen tells the truth', () => {
  it('says what it has written', () => {
    expect(summary().letter).toBe('Empty');
    expect(
      summary({ state: world((state) => ({ ...state, profile: { ...state.profile, letter: 'I am.' } })) })
        .letter,
    ).toBe('Written');
    // A letter of spaces is no letter.
    expect(
      summary({ state: world((state) => ({ ...state, profile: { ...state.profile, letter: '   ' } })) })
        .letter,
    ).toBe('Empty');
  });

  it('counts the goals instead of squeezing them into one line', () => {
    // The row is one line and the value is truncated. A list joined with
    // commas is unreadable the moment there is more than one goal.
    expect(goalsValue([])).toBe('None');
    expect(goalsValue(['Run further'])).toBe('One goal');
    expect(goalsValue(['Run further', 'Sleep earlier'])).toBe('Two goals');
    expect(goalsValue(['a', 'b', 'c'])).toBe('3 goals');
    const value = summary({
      state: world((state) => ({
        ...state,
        profile: { ...state.profile, goals: ['Run further', 'Sleep earlier'] },
      })),
    }).goals;
    expect(value).toBe('Two goals');
    expect(value.length).toBeLessThan(20);
  });

  it('names the mode and the persona it is running', () => {
    expect(summary().mode).toBe('Standard');
    expect(summary().persona).toBe('The System');
    expect(MODE_CHOICES.map((choice) => choice.id)).toEqual(['standard', 'hard', 'no-mercy']);
    expect(PERSONA_CHOICES.map((choice) => choice.id)).toEqual(['system', 'sarcastic', 'cute']);
  });

  it('says when the plan is written and when it is shown', () => {
    expect(summary().planLength).toBe('One day');
    expect(
      summary({ state: world((state) => ({ ...state, settings: { ...state.settings, planLengthDays: 2 } })) })
        .planLength,
    ).toBe('Two days');
    expect(summary().reveal).toBe('In the morning');
    expect(
      summary({ state: world((state) => ({ ...state, settings: { ...state.settings, revealPlanAt: 'close' } })) })
        .reveal,
    ).toBe('At the close');
  });

  it('says what the worker is doing, not what the switch says', () => {
    const off = summary({
      state: world((state) => ({ ...state, settings: { ...state.settings, autoRun: false } })),
      autoRunLive: false,
    });
    expect(off.autoRunDetail).toBe('You close the day yourself.');

    const on = summary({
      state: world((state) => ({ ...state, settings: { ...state.settings, autoRun: true } })),
      autoRunLive: true,
    });
    expect(on.autoRunDetail).toBe('The day closes without you.');

    // A switch that says "on" while the worker never starts is a promise
    // the app cannot keep.
    const broken = summary({
      state: world((state) => ({ ...state, settings: { ...state.settings, autoRun: true } })),
      autoRunLive: false,
    });
    expect(broken.autoRunDetail).toBe('The worker could not start.');
  });

  it('reports the permissions the device granted', () => {
    expect(summary().exactAlarms).toBe('Not granted');
    expect(summary({ exactAlarms: true }).exactAlarms).toBe('Granted');
    expect(summary().batteryExemption).toBe('Not granted');
    expect(summary({ batteryExempt: true }).batteryExemption).toBe('Granted');
    expect(summary().overlay).toBe('Not granted');
    expect(summary({ overlayGranted: true }).overlay).toBe('Granted');
  });

  it('does not promise an overlay in a build without the bridge', () => {
    // A build with no Android bridge cannot hold the permission at all, so
    // it must not say "Not granted" and it must say why.
    const noBridge = summary({ nativeAvailable: false });
    expect(noBridge.overlay).toBe('Not in this build');
    expect(noBridge.bridgeNote).toBe(
      'This build carries no Android bridge. The signals and the overlay are not in it.',
    );
    expect(summary().bridgeNote).toBeUndefined();
  });

  it('says when the device refused the write', () => {
    expect(summary().storage).toBe('Saving');
    expect(summary().storageNote).toBeUndefined();
    const refused = summary({ saveFailed: true });
    expect(refused.storage).toBe('Not saving');
    expect(refused.storageNote).toBe(
      'The device refused the last write. Nothing is being written down.',
    );
  });
});
