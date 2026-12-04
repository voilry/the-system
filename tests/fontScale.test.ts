/**
 * THE SYSTEM — the font scale.
 *
 * Source of truth: docs/design.md 17 ("Text never below 12sp, and scales
 * with system font size") and 21.10 ("Readable at 130% font scale"), and
 * design.md 19 ("Test on devices ... with system font scale at 100% and
 * 130%").
 *
 * React Native scales a text's own size with the system font setting. A
 * container's height is in dp and does not scale by itself, so every fixed
 * slot that holds text has to ask for the room it needs at the current
 * scale. These are the rules that decide it.
 */

import { describe, expect, it } from 'vitest';

import { labelTravel, type, typeHeight } from '../src/theme/typography';

/** The scale the design asks the screens to survive. */
const DESIGN_SCALE = 1.3;

describe('the type scale', () => {
  it('never goes below twelve', () => {
    // design.md 17 — "Text never below 12sp".
    for (const step of Object.values(type)) {
      expect(step.fontSize).toBeGreaterThanOrEqual(12);
    }
  });

  it('gives every step a line height that fits its size', () => {
    for (const step of Object.values(type)) {
      expect(step.lineHeight).toBeGreaterThanOrEqual(step.fontSize);
    }
  });
});

describe('the room a block of text needs', () => {
  it('is the line height when the font is at its normal size', () => {
    expect(typeHeight('body')).toBe(type.body.lineHeight);
    expect(typeHeight('caption', 1, 1)).toBe(type.caption.lineHeight);
  });

  it('holds as many lines as the slot says', () => {
    expect(typeHeight('body', 2)).toBe(type.body.lineHeight * 2);
    expect(typeHeight('display-l', 3)).toBe(type['display-l'].lineHeight * 3);
  });

  it('grows with the system font size', () => {
    // A container's height is in dp and does not scale by itself, so the
    // slot has to be told how big the text has become.
    expect(typeHeight('body', 1, DESIGN_SCALE)).toBeCloseTo(type.body.lineHeight * DESIGN_SCALE, 6);
  });

  it('is never smaller at a bigger font size', () => {
    for (const step of Object.keys(type) as Array<keyof typeof type>) {
      expect(typeHeight(step, 2, DESIGN_SCALE)).toBeGreaterThan(typeHeight(step, 2));
    }
  });
});

describe('the floating label', () => {
  it('travels far enough to clear the text it stands in front of', () => {
    for (const scale of [1, DESIGN_SCALE, 1.5, 2]) {
      const text = type.body.lineHeight * scale;
      // The label shrinks to 80% as it lifts.
      const label = type.caption.lineHeight * scale * 0.8;
      expect(labelTravel(scale)).toBeCloseTo((text + label) / 2, 6);
    }
  });

  it('travels further as the font gets bigger', () => {
    expect(labelTravel(DESIGN_SCALE)).toBeGreaterThan(labelTravel(1));
  });

  it('travels about the same as the old fixed lift at the normal size', () => {
    // The rule was 18dp. The rule is now worked out, and at the normal
    // font size it lands in the same place.
    expect(labelTravel(1)).toBeGreaterThan(17);
    expect(labelTravel(1)).toBeLessThan(20);
  });
});
