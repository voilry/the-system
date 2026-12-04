/**
 * THE SYSTEM — the spring tokens.
 *
 * Source of truth: docs/design.md 8.2. Reanimated's `withSpring` takes a
 * damping coefficient, not a damping ratio, so the table stores the ratio
 * and converts it: damping = 2 * ratio * sqrt(stiffness).
 *
 * Spatial springs overshoot. Effects springs never do. The two families are
 * the difference between a thing that moves like an object and a thing that
 * moves like a number, and a spring that forgets which family it is in
 * makes the whole app feel wrong in a way nobody can name.
 */

import { describe, expect, it } from 'vitest';

import {
  entranceRise,
  exitDurationRatio,
  pressScale,
  spring,
  springs,
  type SpringToken,
} from '../src/theme/springs';

const TOKENS: SpringToken[] = [
  'spatial-fast',
  'spatial-default',
  'spatial-slow',
  'spatial-calm',
  'effects-fast',
  'effects-default',
  'effects-slow',
];

describe('the spring table', () => {
  it('has every token', () => {
    for (const token of TOKENS) {
      expect(spring(token)).toBeDefined();
    }
  });

  it('converts the damping ratio the way the table says', () => {
    // damping = 2 * ratio * sqrt(stiffness)
    for (const token of TOKENS) {
      const config = spring(token);
      const ratio = config.damping / (2 * Math.sqrt(config.stiffness));
      if (token.startsWith('spatial')) {
        expect(ratio).toBeLessThan(1);
      } else {
        expect(ratio).toBeCloseTo(1, 6);
      }
    }
  });

  it('overshoots for the spatial springs and never for the effects', () => {
    // A damping ratio under 1 overshoots; a ratio of exactly 1 is critical
    // damping and comes to rest without passing the target.
    for (const token of TOKENS.filter((entry) => entry.startsWith('spatial'))) {
      const config = spring(token);
      expect(config.damping).toBeLessThan(2 * Math.sqrt(config.stiffness));
    }
    for (const token of TOKENS.filter((entry) => entry.startsWith('effects'))) {
      const config = spring(token);
      expect(config.damping).toBeCloseTo(2 * Math.sqrt(config.stiffness), 6);
    }
  });

  it('has a mass of one, so the stiffness is what the table says', () => {
    for (const token of TOKENS) {
      expect(spring(token).mass).toBe(1);
    }
  });

  it('settles the fast springs faster than the slow ones', () => {
    // The name is a promise about how long the movement takes.
    expect(springs['spatial-fast'].stiffness).toBeGreaterThan(springs['spatial-slow'].stiffness);
    expect(springs['effects-fast'].stiffness).toBeGreaterThan(springs['effects-slow'].stiffness);
  });
});

describe('the motion numbers', () => {
  it('presses to a hair under one', () => {
    // design.md 8.3 — the press scale. It has to be visible and it has to
    // be small.
    expect(pressScale).toBeGreaterThan(0.9);
    expect(pressScale).toBeLessThan(1);
  });

  it('rises twenty pixels into the screen', () => {
    expect(entranceRise).toBe(20);
  });

  it('exits faster than it enters, and never bounces', () => {
    expect(exitDurationRatio).toBeLessThan(1);
    expect(exitDurationRatio).toBeGreaterThan(0);
  });
});
