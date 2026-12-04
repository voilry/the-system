/**
 * THE SYSTEM — the contrast of the palette.
 *
 * Source of truth: docs/design.md 17 — "Contrast: body text at least 4.5:1,
 * large text at least 3:1. `text-1` and `text-2` pass on `space` and every
 * surface. `text-3` passes only on `space` and `surface-1`, which is why it
 * never carries required information."
 *
 * The design says the palette passes. This is the test that holds it to
 * that: every tone is measured against every surface it is allowed on, and
 * the surfaces it is not allowed on are refused.
 */

import { describe, expect, it } from 'vitest';

import {
  ALLOWED_SURFACES,
  BODY_CONTRAST,
  CONTAINER_PAIRS,
  contrastRatio,
  INK_PAIRS,
  LARGE_CONTRAST,
  relativeLuminance,
  SURFACES,
  toneAllowedOn,
  type AccentToken,
  type SurfaceToken,
  type TextToken,
  type ToneToken,
} from '../src/theme/contrast';
import { colors, rarityColors } from '../src/theme/tokens';

const TEXT_TONES: TextToken[] = ['text-1', 'text-2', 'text-3', 'bone', 'bone-dim'];
const ACCENT_TONES: AccentToken[] = ['ember', 'clay', 'sage'];
const TONES: ToneToken[] = [...TEXT_TONES, ...ACCENT_TONES];

describe('the contrast arithmetic', () => {
  it('puts black and white at the ends of the scale', () => {
    // WCAG 2.1: 1 is the same colour twice, 21 is black on white.
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#123456', '#123456')).toBeCloseTo(1, 5);
  });

  it('is the same whichever way round the pair is read', () => {
    expect(contrastRatio('#F1EBDD', '#1B1715')).toBeCloseTo(
      contrastRatio('#1B1715', '#F1EBDD'),
      10,
    );
  });

  it('reads a light colour as brighter than a dark one', () => {
    expect(relativeLuminance(colors.bone)).toBeGreaterThan(relativeLuminance(colors['text-2']));
    expect(relativeLuminance(colors['text-2'])).toBeGreaterThan(relativeLuminance(colors.space));
  });

  it('does not care how the colour is written', () => {
    expect(relativeLuminance('#fff')).toBeCloseTo(relativeLuminance('#FFFFFF'), 10);
  });
});

describe('the tones on the surfaces they are allowed on', () => {
  for (const tone of TONES) {
    for (const surface of ALLOWED_SURFACES[tone]) {
      it(`${tone} on ${surface} reaches the body ratio`, () => {
        const ratio = contrastRatio(colors[tone], colors[surface]);
        expect(ratio).toBeGreaterThanOrEqual(BODY_CONTRAST);
        expect(toneAllowedOn(tone, surface, colors)).toBe(true);
      });
    }
  }

  it('lets the two readable tones onto every surface', () => {
    // design.md 17 — "`text-1` and `text-2` pass on `space` and every
    // surface."
    expect(ALLOWED_SURFACES['text-1']).toEqual(SURFACES);
    expect(ALLOWED_SURFACES['text-2']).toEqual(SURFACES);
  });

  it('keeps the quiet tone to the three dark surfaces', () => {
    // design.md 17 — "`text-3` passes only on `space` and `surface-1`".
    // The space-lift surface is the same family as space, so it passes too.
    expect(ALLOWED_SURFACES['text-3']).toEqual(['space', 'space-lift', 'surface-1']);
  });

  it('keeps clay off the lightest surface', () => {
    // clay on `surface-3` measures 4.26:1, which is under the bar, so clay
    // does not carry small text there. The stake chips use the clay
    // container instead.
    expect(ALLOWED_SURFACES.clay).not.toContain('surface-3');
    expect(toneAllowedOn('clay', 'surface-3', colors)).toBe(false);
  });
});

describe('the tones on the surfaces they are refused on', () => {
  for (const tone of TONES) {
    for (const surface of SURFACES) {
      if (ALLOWED_SURFACES[tone].includes(surface)) continue;
      it(`${tone} on ${surface} is refused`, () => {
        expect(toneAllowedOn(tone, surface, colors)).toBe(false);
        // The refusal is not bookkeeping: the pair really is under the bar.
        expect(contrastRatio(colors[tone], colors[surface])).toBeLessThan(BODY_CONTRAST);
      });
    }
  }

  it('refuses the quiet tone on the two light surfaces', () => {
    expect(toneAllowedOn('text-3', 'surface-2', colors)).toBe(false);
    expect(toneAllowedOn('text-3', 'surface-3', colors)).toBe(false);
  });
});

describe('the fills that carry their own text', () => {
  for (const pair of CONTAINER_PAIRS) {
    it(`${pair.text} on ${pair.fill} reaches the body ratio`, () => {
      expect(contrastRatio(colors[pair.text], colors[pair.fill])).toBeGreaterThanOrEqual(
        BODY_CONTRAST,
      );
    });
  }

  for (const pair of INK_PAIRS) {
    it(`${pair.text} on ${pair.fill} reaches the body ratio`, () => {
      expect(contrastRatio(colors[pair.text], colors[pair.fill])).toBeGreaterThanOrEqual(
        BODY_CONTRAST,
      );
    });
  }
});

describe('the rarity colours', () => {
  it('reads on every surface a rarity pill is put on', () => {
    // design.md 4.3 — the rarity colours carry the rarity as a word beside
    // them, so they are read as text on the Gate and in the Codex.
    for (const rarity of Object.keys(rarityColors) as Array<keyof typeof rarityColors>) {
      for (const surface of SURFACES as SurfaceToken[]) {
        expect(contrastRatio(rarityColors[rarity], colors[surface])).toBeGreaterThanOrEqual(
          BODY_CONTRAST,
        );
      }
    }
  });
});

describe('large text', () => {
  it('reaches the large ratio everywhere a tone is allowed', () => {
    // design.md 17 — large text needs 3:1. The body ratio is stricter, so
    // every allowed pair clears this as well.
    for (const tone of TONES) {
      for (const surface of ALLOWED_SURFACES[tone]) {
        expect(contrastRatio(colors[tone], colors[surface])).toBeGreaterThanOrEqual(
          LARGE_CONTRAST,
        );
      }
    }
  });
});
