/**
 * THE SYSTEM — spring tokens.
 *
 * Source of truth: docs/design.md section 8.2. Reanimated's `withSpring`
 * takes a damping coefficient, not a damping ratio, so the table stores the
 * ratio and converts it: damping = 2 * ratio * sqrt(stiffness).
 *
 * Spatial springs overshoot. Effects springs never do.
 */

export type SpringConfig = {
  stiffness: number;
  damping: number;
  mass: number;
};

export type SpringToken = 'spatial-fast' | 'spatial-default' | 'spatial-slow' | 'spatial-calm' | 'effects-fast' | 'effects-default' | 'effects-slow';

const convert = (stiffness: number, ratio: number): SpringConfig => ({
  stiffness,
  damping: 2 * ratio * Math.sqrt(stiffness),
  mass: 1,
});

export const springs = {
  'spatial-fast': convert(800, 0.6),
  'spatial-default': convert(380, 0.8),
  'spatial-slow': convert(200, 0.8),
  'spatial-calm': convert(700, 0.9),
  'effects-fast': convert(3800, 1.0),
  'effects-default': convert(1600, 1.0),
  'effects-slow': convert(800, 1.0),
} as const satisfies Record<SpringToken, SpringConfig>;

/** 8.3 — press scale. */
export const pressScale = 0.96;

/** 8.3 — entrances rise this far. */
export const entranceRise = 20;

/** 8.3 — exits are about 70% of entrance time and never bounce. */
export const exitDurationRatio = 0.7;

export function spring(token: SpringToken): SpringConfig {
  return springs[token];
}
