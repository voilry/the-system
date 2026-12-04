/**
 * THE SYSTEM — the touch bus.
 *
 * Source of truth: docs/design.md 11.4 — "The dock ... fades to 30% after
 * 3 seconds of no touch and returns on touch."
 *
 * The bus is what lets the dock hear the whole app. A listener hears every
 * touch, and a listener that walks away stops hearing it.
 */

import { describe, expect, it, vi } from 'vitest';

import { notifyTouch, onTouch } from '../src/services/touch';

describe('the touch bus', () => {
  it('tells the listeners that something was touched', () => {
    const listener = vi.fn();
    const stop = onTouch(listener);

    notifyTouch();

    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it('stops telling a listener that walked away', () => {
    const listener = vi.fn();
    const stop = onTouch(listener);
    stop();

    notifyTouch();

    expect(listener).not.toHaveBeenCalled();
  });

  it('tells every listener', () => {
    const first = vi.fn();
    const second = vi.fn();
    const stopFirst = onTouch(first);
    const stopSecond = onTouch(second);

    notifyTouch();

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);

    stopFirst();
    stopSecond();
  });

  it('keeps going when one listener throws', () => {
    const broken = vi.fn(() => {
      throw new Error('the listener is broken');
    });
    const listener = vi.fn();
    const stopBroken = onTouch(broken);
    const stop = onTouch(listener);

    // The touch still happened, and the listener after the broken one
    // still heard it.
    expect(() => notifyTouch()).not.toThrow();
    expect(broken).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);

    stopBroken();
    stop();
  });
});
