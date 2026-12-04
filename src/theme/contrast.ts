/**
 * THE SYSTEM — the contrast of the palette.
 *
 * Source of truth: docs/design.md 17 — "Contrast: body text at least 4.5:1,
 * large text at least 3:1. `text-1` and `text-2` pass on `space` and every
 * surface. `text-3` passes only on `space` and `surface-1`, which is why it
 * never carries required information."
 *
 * The numbers in that sentence were a claim in a document. This is the
 * claim, as arithmetic, so the palette can be checked instead of trusted:
 * the rule lives here and the test holds the colours to it.
 *
 * The maths is the WCAG 2.1 relative luminance and contrast ratio.
 */

import type { ColorToken } from './tokens';

/** The surfaces a tone can be read on. */
export type SurfaceToken = 'space' | 'space-lift' | 'surface-1' | 'surface-2' | 'surface-3';

/** The tones the app writes body text with. */
export type TextToken = 'text-1' | 'text-2' | 'text-3' | 'bone' | 'bone-dim';

/** The tones that carry meaning: the accent, the loss and the gain. */
export type AccentToken = 'ember' | 'clay' | 'sage';

/** Every tone that is written as text. */
export type ToneToken = TextToken | AccentToken;

/** The ratio body text has to reach. */
export const BODY_CONTRAST = 4.5;

/** The ratio large text has to reach. */
export const LARGE_CONTRAST = 3;

/** Every surface of the app, in the order the stack is built. */
export const SURFACES: SurfaceToken[] = ['space', 'space-lift', 'surface-1', 'surface-2', 'surface-3'];

/**
 * Where each tone may be used.
 *
 * design.md 17 — `text-1` and `text-2` pass on every surface. `text-3` is
 * the quiet tone: it passes only on the three darkest surfaces, so it is
 * never used where the information matters.
 */
export const ALLOWED_SURFACES: Record<ToneToken, SurfaceToken[]> = {
  'text-1': SURFACES,
  'text-2': SURFACES,
  'text-3': ['space', 'space-lift', 'surface-1'],
  bone: SURFACES,
  'bone-dim': SURFACES,
  // The accent is read as text on the reward and the delta lines, so it has
  // to hold the body ratio everywhere it is written.
  ember: SURFACES,
  sage: SURFACES,
  // clay on `surface-3` measures 4.26:1, which is under the bar, so clay
  // does not carry small text on the lightest surface. The stake chips use
  // the clay container instead, and there the pair is 9.07:1.
  clay: ['space', 'space-lift', 'surface-1', 'surface-2'],
};

/** The channels of a hex colour, from 0 to 1. */
function channels(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((c) => c + c)
          .join('')
      : value;
  const read = (index: number): number => parseInt(full.slice(index, index + 2), 16) / 255;
  return [read(0), read(2), read(4)];
}

/**
 * The relative luminance of a colour.
 *
 * WCAG 2.1: each channel is linearised first, and the three are weighted by
 * the eye's sensitivity.
 */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = channels(hex);
  const linear = (c: number): number =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/**
 * The contrast between two colours.
 *
 * From 1 (the same colour) to 21 (black on white).
 */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const high = Math.max(la, lb);
  const low = Math.min(la, lb);
  return (high + 0.05) / (low + 0.05);
}

/**
 * May this tone be written on this surface?
 *
 * The rule is both halves of design.md 17: the tone has to reach the
 * contrast body text needs, and the quiet tone is kept to the surfaces it
 * passes on.
 */
export function toneAllowedOn(
  tone: ToneToken,
  surface: SurfaceToken,
  colors: Record<string, string>,
): boolean {
  if (!ALLOWED_SURFACES[tone].includes(surface)) return false;
  return contrastRatio(colors[tone] ?? '#000000', colors[surface] ?? '#000000') >= BODY_CONTRAST;
}

/**
 * The fills that carry their own text.
 *
 * design.md 4.2 — the container tones are darker than the tone they carry,
 * so the pair is read as one shape. The pairs are listed here so the test
 * holds them to the same bar as everything else.
 */
export const CONTAINER_PAIRS: Array<{ text: ColorToken; fill: ColorToken }> = [
  { text: 'on-ember-container', fill: 'ember-container' },
  { text: 'on-clay-container', fill: 'clay-container' },
  { text: 'on-sage-container', fill: 'sage-container' },
];

/**
 * The pairs that put the ink on a light fill.
 *
 * The primary button is ink on bone, the system button is ink on ember, and
 * the selected chip is ink on bone. A button nobody can read is a button
 * that is not there.
 */
export const INK_PAIRS: Array<{ text: ColorToken; fill: ColorToken }> = [
  { text: 'ink', fill: 'bone' },
  { text: 'ink', fill: 'ember' },
];
