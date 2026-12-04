/**
 * THE SYSTEM — the way out of a screen.
 *
 * Source of truth: docs/design.md 15 (every screen has a way out) and 21
 * (no dead ends).
 *
 * A screen can be opened from a notification when the app was dead, so it
 * may have no history to go back to. `router.back()` on an empty stack does
 * nothing, and the user is stranded on the screen they came to read.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const navigation = vi.hoisted(() => ({
  canGoBack: false,
  back: vi.fn(),
  replace: vi.fn(),
}));

vi.mock('expo-router', () => ({
  router: {
    canGoBack: () => navigation.canGoBack,
    back: () => navigation.back(),
    replace: (route: string) => navigation.replace(route),
  },
}));

import { leaveScreen } from '../src/services/navigation';

describe('leaving a screen', () => {
  beforeEach(() => {
    navigation.canGoBack = false;
    navigation.back.mockClear();
    navigation.replace.mockClear();
  });

  it('goes back when there is somewhere to go back to', () => {
    navigation.canGoBack = true;
    leaveScreen('/today');
    expect(navigation.back).toHaveBeenCalledTimes(1);
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it('replaces the screen when there is no history', () => {
    // The screen was opened from a notification with the app dead. There is
    // nothing behind it, and the user must not be stranded.
    navigation.canGoBack = false;
    leaveScreen('/today');
    expect(navigation.back).not.toHaveBeenCalled();
    expect(navigation.replace).toHaveBeenCalledWith('/today');
  });

  it('goes to the Space when no way out was named', () => {
    navigation.canGoBack = false;
    leaveScreen();
    expect(navigation.replace).toHaveBeenCalledWith('/');
  });
});
