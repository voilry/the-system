/**
 * THE SYSTEM — the motion rules.
 *
 * Source of truth: docs/design.md 8 (motion), 8.3 (behaviors) and 10 (the
 * Core).
 *
 * These are the rules the app moves by, and they are rules, not taste: the
 * stagger stops after six items, the exit is quicker than the entrance,
 * and the Core carries the glow its state asks for.
 */

import { describe, expect, it } from 'vitest';

import {
  coreGlowIntensity,
  exitMs,
  GLOW_BOSS,
  GLOW_IDLE,
  staggerDelay,
  type CoreLook,
} from '../src/theme/motion';
import { durations } from '../src/theme/tokens';

describe('the entrance stagger', () => {
  it('waits between the items', () => {
    // design.md 8.3 — "Stagger by 40 to 60ms".
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(1)).toBe(durations.entranceStaggerMs);
    expect(staggerDelay(3)).toBe(3 * durations.entranceStaggerMs);
  });

  it('takes a step of its own when the screen asks for one', () => {
    expect(staggerDelay(2, 60)).toBe(120);
  });

  it('stops waiting after the sixth item', () => {
    // "max 6 staggered items, total under 600ms". A list of twenty items
    // must not take four seconds to arrive.
    expect(staggerDelay(5)).toBe(5 * durations.entranceStaggerMs);
    expect(staggerDelay(6)).toBe(staggerDelay(5));
    expect(staggerDelay(19)).toBe(staggerDelay(5));
  });

  it('keeps the whole stagger inside six hundred milliseconds', () => {
    const last = staggerDelay(99);
    expect(last + durations.defaultMs).toBeLessThan(600);
  });

  it('never waits less than nothing', () => {
    expect(staggerDelay(-1)).toBe(0);
  });
});

describe('the exit', () => {
  it('is quicker than the entrance', () => {
    // design.md 8.3 — "Exits are quicker than entrances (about 70% of the
    // time) and never bounce."
    expect(exitMs).toBeLessThan(durations.defaultMs);
    expect(exitMs).toBe(Math.round(durations.defaultMs * 0.7));
  });
});

describe('the glow behind the Core', () => {
  it('is about six percent while the Core idles', () => {
    // design.md 10 — "Idle | Slow breathing, soft ember glow behind it at
    // about 6%".
    expect(coreGlowIntensity('idle')).toBe(GLOW_IDLE);
    expect(coreGlowIntensity('quest')).toBe(GLOW_IDLE);
    expect(coreGlowIntensity('close')).toBe(GLOW_IDLE);
    expect(coreGlowIntensity('planning')).toBe(GLOW_IDLE);
  });

  it('is about twelve percent on a boss day', () => {
    // "Boss day | Larger, slower breathing, glow at about 12%".
    expect(coreGlowIntensity('boss')).toBe(GLOW_BOSS);
  });

  it('is nothing when the user is resting', () => {
    // "Resting or override | Dimmed, no glow, no breathing".
    expect(coreGlowIntensity('resting')).toBe(0);
  });

  it('never goes outside the six to twelve the design asks for', () => {
    const states: CoreLook[] = [
      'idle',
      'quest',
      'boss',
      'close',
      'closing',
      'interrupt',
      'resting',
      'planning',
    ];
    for (const state of states) {
      const glow = coreGlowIntensity(state);
      expect(glow).toBeGreaterThanOrEqual(0);
      expect(glow).toBeLessThanOrEqual(GLOW_BOSS);
    }
  });
});
