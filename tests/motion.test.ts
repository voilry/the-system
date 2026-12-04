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
  AMBIENT_FPS,
  AMBIENT_FRAME_MS,
  AMBIENT_MAX_STEP_MS,
  ambientPhase,
  ambientWave,
  coreGlowIntensity,
  effectsEase,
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

describe('the ambient clock', () => {
  it('moves at thirty frames a second', () => {
    // design.md 17 — "Cap ambient layers at 30fps if needed."
    expect(AMBIENT_FPS).toBe(30);
    expect(AMBIENT_FRAME_MS).toBeCloseTo(33.333, 3);
  });

  it('takes one capped step at a time', () => {
    const phase = ambientPhase(0, AMBIENT_FRAME_MS, 16_000);
    expect(phase).toBeGreaterThan(0);
    expect(phase).toBeLessThan(0.01);
  });

  it('runs a whole cycle in the time the cycle asks for', () => {
    // Sixteen seconds of capped frames comes back to where it started.
    const cycle = 16_000;
    let phase = 0;
    for (let elapsed = 0; elapsed < cycle; elapsed += AMBIENT_FRAME_MS) {
      phase = ambientPhase(phase, AMBIENT_FRAME_MS, cycle);
    }
    expect(phase).toBeCloseTo(1, 2);
  });

  it('never leaves the phase behind one', () => {
    let phase = 0;
    for (let step = 0; step < 200; step += 1) {
      phase = ambientPhase(phase, AMBIENT_FRAME_MS, 4000);
      expect(phase).toBeGreaterThanOrEqual(0);
      expect(phase).toBeLessThan(1);
    }
  });

  it('does not jump when the app was away', () => {
    // The first frame after the app comes back can be seconds later. The
    // layer moves on as if the app had never left.
    const phase = ambientPhase(0.5, 60_000, 16_000);
    expect(phase).toBeCloseTo(0.5 + AMBIENT_MAX_STEP_MS / 16_000, 6);
  });

  it('stands still when the cycle has no length', () => {
    expect(ambientPhase(0.4, 100, 0)).toBe(0.4);
  });

  it('never resets the phase', () => {
    // A layer that is paused in the middle of its cycle picks up where it
    // left off, so the grain does not jump and the Core does not jolt.
    const paused = ambientPhase(0.4, 100, 16_000);
    const resumed = ambientPhase(paused, 100, 16_000);
    expect(resumed).toBeGreaterThan(paused);
  });

  it('does not go backwards', () => {
    expect(ambientPhase(0.5, -1000, 16_000)).toBeCloseTo(0.5, 6);
  });
});

describe('the ambient wave', () => {
  it('starts at the bottom and ends at the bottom', () => {
    expect(ambientWave(0)).toBeCloseTo(0, 6);
    expect(ambientWave(1)).toBeCloseTo(0, 6);
  });

  it('peaks in the middle of the cycle', () => {
    expect(ambientWave(0.5)).toBeCloseTo(1, 6);
  });

  it('never leaves the space between the two ends', () => {
    for (let phase = 0; phase < 1; phase += 0.01) {
      const wave = ambientWave(phase);
      expect(wave).toBeGreaterThanOrEqual(0);
      expect(wave).toBeLessThanOrEqual(1);
    }
  });

  it('is the same at the wrap as it is at the start', () => {
    // The grain does not jump when the cycle turns over.
    expect(ambientWave(0.9999)).toBeCloseTo(ambientWave(0), 6);
  });
});

describe('the count-up easing', () => {
  it('starts at the old number and ends at the new one', () => {
    expect(effectsEase(0)).toBe(0);
    expect(effectsEase(1)).toBe(1);
  });

  it('never overshoots', () => {
    // design.md 8.3 — "Numbers count up with effects-default easing when
    // they change, and never jump."
    for (let step = 0; step <= 20; step += 1) {
      const value = effectsEase(step / 20);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it('slows down as it goes', () => {
    // The first half covers more of the distance than the second half.
    expect(effectsEase(0.5)).toBeGreaterThan(0.5);
  });

  it('holds a number outside the range', () => {
    expect(effectsEase(-1)).toBe(0);
    expect(effectsEase(2)).toBe(1);
  });
});
