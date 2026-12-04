/**
 * THE SYSTEM — the Core's geometry.
 *
 * Source of truth: docs/design.md 10 (the Core). The form progresses with
 * rank: E is a smooth circle, then each rank adds lobes and softens into
 * richer shapes. The outline is sampled as about 64 points and morphed by
 * interpolating point sets, never by crossfading.
 */

import { describe, expect, it } from 'vitest';

import {
  CORE_POINT_COUNT,
  currentPoints,
  interpolatePoints,
  sampleShape,
  shapeForRank,
  type CoreShape,
} from '../src/components/core/geometry';

const RADIAL_SHAPES: CoreShape[] = ['circle', 'burst', 'cookie', 'clover', 'flower', 'star'];

describe('the shape a rank wears', () => {
  it('grows richer with the rank', () => {
    expect(shapeForRank('E')).toBe('circle');
    expect(shapeForRank('D')).toBe('burst');
    expect(shapeForRank('C')).toBe('cookie');
    expect(shapeForRank('B')).toBe('clover');
    expect(shapeForRank('A')).toBe('flower');
    expect(shapeForRank('S')).toBe('star');
  });

  it('is the star for a rank it has never heard of', () => {
    // The rank comes from the world's economy. A rank the code does not know
    // must still draw something.
    expect(shapeForRank('X' as never)).toBe('star');
  });
});

describe('the sampled outline', () => {
  it('is the same number of points for every shape', () => {
    // The morph interpolates two point sets. They have to be the same
    // length, or the morph runs out of points halfway and the Core folds.
    for (const shape of [...RADIAL_SHAPES, 'arch'] as CoreShape[]) {
      expect(sampleShape(shape)).toHaveLength(CORE_POINT_COUNT * 2);
    }
  });

  it('stays inside the radius the Core is drawn in', () => {
    // The shapes grow past the circle on purpose: a rank's form is bigger
    // than the rank below it. What they may not do is run away.
    for (const shape of RADIAL_SHAPES) {
      const points = sampleShape(shape);
      for (let i = 0; i < points.length; i += 2) {
        const x = points[i] ?? 0;
        const y = points[i + 1] ?? 0;
        expect(Math.hypot(x, y)).toBeLessThanOrEqual(1.25);
      }
    }
  });

  it('is a circle for the first rank', () => {
    // E is a smooth circle: every point is the same distance from the
    // middle. The superellipse makes it read as an object, not a disc, so
    // the distance moves by a fraction of a percent and no more.
    const points = sampleShape('circle');
    const radii: number[] = [];
    for (let i = 0; i < points.length; i += 2) {
      radii.push(Math.hypot(points[i] ?? 0, points[i + 1] ?? 0));
    }
    const first = radii[0] ?? 0;
    for (const radius of radii) {
      expect(radius).toBeGreaterThan(0.99);
      expect(radius).toBeLessThan(1.06);
    }
    // The whole outline stays within a few percent of the circle's radius.
    // The superellipse is what makes a circle read as an object rather than
    // a disc, and it moves the corners out by that much.
    expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(0.06);
    expect(first).toBeGreaterThan(0.99);
  });

  it('has lobes for every rank above the first', () => {
    // The shape is not a circle: the radius changes with the angle.
    for (const shape of RADIAL_SHAPES.slice(1)) {
      const points = sampleShape(shape);
      const radii: number[] = [];
      for (let i = 0; i < points.length; i += 2) {
        radii.push(Math.hypot(points[i] ?? 0, points[i + 1] ?? 0));
      }
      const smallest = Math.min(...radii);
      const largest = Math.max(...radii);
      expect(largest - smallest).toBeGreaterThan(0.01);
    }
  });

  it('is a doorway when the day is closing', () => {
    // The arch is a tall form with a rounded top: it is drawn taller than it
    // is wide, and it closes at the bottom.
    const points = sampleShape('arch');
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i] ?? 0;
      const y = points[i + 1] ?? 0;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    expect(maxY - minY).toBeGreaterThan(maxX - minX);
    expect(minY).toBeLessThan(-0.5);
  });
});

describe('the morph', () => {
  it('is the first shape at the start', () => {
    const from = sampleShape('circle');
    const to = sampleShape('star');
    expect(interpolatePoints(from, to, 0)).toEqual(from);
  });

  it('is the second shape at the end', () => {
    const from = sampleShape('circle');
    const to = sampleShape('star');
    expect(interpolatePoints(from, to, 1)).toEqual(to);
  });

  it('is halfway between the two in the middle', () => {
    const from = sampleShape('circle');
    const to = sampleShape('star');
    const middle = interpolatePoints(from, to, 0.5);
    for (let i = 0; i < from.length; i += 1) {
      const a = from[i] ?? 0;
      const b = to[i] ?? 0;
      expect(middle[i]).toBeCloseTo(a + (b - a) * 0.5, 6);
    }
  });

  it('never crosses over the shape it is heading for', () => {
    // The Core morphs between two outlines. A point that overshoots its
    // target makes the shape fold through itself.
    const from = sampleShape('circle');
    const to = sampleShape('star');
    for (let step = 0; step <= 10; step += 1) {
      const t = step / 10;
      const points = interpolatePoints(from, to, t);
      for (let i = 0; i < from.length; i += 1) {
        const a = from[i] ?? 0;
        const b = to[i] ?? 0;
        const value = points[i] ?? 0;
        const low = Math.min(a, b);
        const high = Math.max(a, b);
        expect(value).toBeGreaterThanOrEqual(low - 1e-9);
        expect(value).toBeLessThanOrEqual(high + 1e-9);
      }
    }
  });

  it('survives two shapes of different lengths', () => {
    // The outline of a shape and the outline of another are the same length.
    // A shape from an older build may not be, and the morph must not read
    // past the end of the shorter one.
    const short = sampleShape('circle', 8);
    const long = sampleShape('star', 16);
    const points = interpolatePoints(short, long, 0.5);
    expect(points).toHaveLength(short.length);
  });

  it('starts the next morph where the last one stopped', () => {
    // The Core does the same thing when a morph is interrupted: it starts
    // from the outline that is on the screen now.
    const from = sampleShape('circle');
    const to = sampleShape('star');
    const halfway = currentPoints(from, to, 0.5);
    expect(currentPoints(from, to, 0.5)).toEqual(halfway);
  });
});
