/**
 * THE SYSTEM — the Core's geometry.
 *
 * Source of truth: docs/design.md 10 (the Core). The form progresses with
 * rank: E is a smooth circle, then each rank adds lobes and softens into
 * richer shapes. The outline is sampled as about 64 points and morphed by
 * interpolating point sets, never by crossfading.
 */

import type { Rank } from '../../engine/types';

export type CoreShape = 'circle' | 'burst' | 'cookie' | 'clover' | 'flower' | 'star' | 'arch';

export const CORE_POINT_COUNT = 64;

/** A soft superellipse, so the circle reads as an object rather than a disc. */
function superellipse(angle: number, radius: number, exponent = 2.6): { x: number; y: number } {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const power = 2 / exponent;
  return {
    x: Math.sign(cos) * Math.pow(Math.abs(cos), power) * radius,
    y: Math.sign(sin) * Math.pow(Math.abs(sin), power) * radius,
  };
}

const RADIAL: Record<Exclude<CoreShape, 'arch'>, (angle: number) => number> = {
  circle: () => 1,
  burst: (angle) => 1 + 0.07 * Math.cos(6 * angle),
  cookie: (angle) => 1 + 0.06 * Math.cos(3 * angle) + 0.03 * Math.cos(7 * angle),
  clover: (angle) => 1 + 0.1 * Math.cos(4 * angle),
  flower: (angle) => 1 + 0.11 * Math.cos(6 * angle) + 0.03 * Math.cos(12 * angle),
  star: (angle) => 1 + 0.12 * Math.cos(8 * angle) + 0.04 * Math.cos(16 * angle),
};

/** The shape a rank wears. */
export function shapeForRank(rank: Rank): CoreShape {
  switch (rank) {
    case 'E':
      return 'circle';
    case 'D':
      return 'burst';
    case 'C':
      return 'cookie';
    case 'B':
      return 'clover';
    case 'A':
      return 'flower';
    case 'S':
    default:
      return 'star';
  }
}

/**
 * Sample a shape into a flat array of x,y pairs in the range -1 to 1.
 * The arch is a doorway: a tall form with a rounded top.
 */
export function sampleShape(shape: CoreShape, count = CORE_POINT_COUNT): number[] {
  const points: number[] = [];

  if (shape === 'arch') {
    // Half of the samples trace the right side up, over the top and down the
    // left. The bottom edge is a straight line.
    const half = Math.floor(count / 2);
    for (let i = 0; i < count; i += 1) {
      const t = i / count;
      if (t < 0.5) {
        const p = t / 0.5;
        points.push(0.62, -0.95 + p * 1.9);
      } else {
        const p = (t - 0.5) / 0.5;
        const angle = Math.PI * (1 - p);
        const arc = superellipse(angle, 0.62, 2.2);
        points.push(arc.x, -0.95 + arc.y * 0.95);
      }
    }
    void half;
    return points;
  }

  const radial = RADIAL[shape];
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const base = superellipse(angle, 1, 2.4);
    const radius = radial(angle);
    points.push(base.x * radius, base.y * radius);
  }
  return points;
}

/** Interpolate two sampled outlines. */
export function interpolatePoints(from: number[], to: number[], t: number): number[] {
  const length = Math.min(from.length, to.length);
  const out = new Array<number>(length);
  for (let i = 0; i < length; i += 1) {
    const a = from[i] ?? 0;
    const b = to[i] ?? 0;
    out[i] = a + (b - a) * t;
  }
  return out;
}

/** The current interpolated outline, used when a morph starts. */
export function currentPoints(from: number[], to: number[], t: number): number[] {
  return interpolatePoints(from, to, t);
}
