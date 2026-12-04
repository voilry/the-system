/**
 * THE SYSTEM — the haptics.
 *
 * Source of truth: docs/design.md 9 (the haptic table) and 13 (the
 * components). Haptics are part of the feel and on by default, and the
 * setting in the app has to actually switch them off.
 *
 * Every haptic in the app goes through this module. That is the only way
 * the toggle can be honest: a haptic called directly from a component would
 * keep buzzing after the user turned the feel off.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const expo = vi.hoisted(() => ({
  impacts: [] as string[],
  selections: 0,
  notifications: [] as string[],
}));

vi.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  impactAsync: vi.fn(async (style: string) => {
    expo.impacts.push(style);
  }),
  selectionAsync: vi.fn(async () => {
    expo.selections += 1;
  }),
  notificationAsync: vi.fn(async (style: string) => {
    expo.notifications.push(style);
  }),
}));

import { haptics, hapticsEnabled, setHapticsEnabled } from '../src/services/haptics';

beforeEach(() => {
  expo.impacts.length = 0;
  expo.selections = 0;
  expo.notifications.length = 0;
  setHapticsEnabled(true);
});

afterEach(() => {
  vi.useRealTimers();
  setHapticsEnabled(true);
});

describe('the switch', () => {
  it('is on by default', () => {
    // The feel is part of the product. The user turns it off; the app does
    // not start it off.
    expect(hapticsEnabled()).toBe(true);
  });

  it('is what the store says', () => {
    setHapticsEnabled(false);
    expect(hapticsEnabled()).toBe(false);
    setHapticsEnabled(true);
    expect(hapticsEnabled()).toBe(true);
  });
});

describe('the impacts', () => {
  it('are light by default', () => {
    haptics.impact();
    expect(expo.impacts).toEqual(['light']);
  });

  it('carry the strength the caller asked for', () => {
    haptics.impact('medium');
    haptics.impact('heavy');
    expect(expo.impacts).toEqual(['medium', 'heavy']);
  });

  it('do not happen when the feel is off', () => {
    // A setting that does not stop the haptics is not a setting.
    setHapticsEnabled(false);
    haptics.impact('heavy');
    haptics.selection();
    haptics.notification('success');
    expect(expo.impacts).toHaveLength(0);
    expect(expo.selections).toBe(0);
    expect(expo.notifications).toHaveLength(0);
  });
});

describe('the selection', () => {
  it('is one tap of its own', () => {
    haptics.selection();
    expect(expo.selections).toBe(1);
  });
});

describe('the notifications', () => {
  it('carry the kind of the event', () => {
    haptics.notification('success');
    haptics.notification('warning');
    haptics.notification('error');
    expect(expo.notifications).toEqual(['success', 'warning', 'error']);
  });
});

describe('the big moment', () => {
  it('is a heavy impact and then a success', () => {
    // design.md 9 — "Boss cleared, rare or better reveal, rank up | Heavy
    // impact, then success".
    vi.useFakeTimers();
    haptics.heavySuccess();
    expect(expo.impacts).toEqual(['heavy']);
    expect(expo.notifications).toHaveLength(0);

    vi.advanceTimersByTime(200);
    expect(expo.notifications).toEqual(['success']);
  });

  it('does not land the second half when the feel is turned off in between', () => {
    // The user can turn the feel off between the two parts.
    vi.useFakeTimers();
    haptics.heavySuccess();
    setHapticsEnabled(false);
    vi.advanceTimersByTime(200);
    expect(expo.notifications).toHaveLength(0);
  });
});
