/**
 * THE SYSTEM — the surfaces' tones.
 *
 * Source of truth: docs/design.md 13 (the components), 16 (the copy and the
 * colour) and 22 (the taste decisions).
 *
 * The rules that decide what a chip, a notice, a numeral or a card is
 * painted in are rules, not views. They live here, without a renderer beside
 * them, so they can be checked instead of trusted.
 *
 * Two of them are design laws rather than preferences:
 *
 *  - `clay` is for stakes. Nothing else may be painted in it. A reward in
 *    clay and a stake in clay are the same colour, and the user cannot tell
 *    them apart.
 *  - A selected shape is bone and ink. The bone is the one light surface in
 *    the palette, and it means "this one" everywhere it appears.
 */

import { colors, opacity, radii } from './tokens';

export type ChipTone = 'neutral' | 'selected' | 'stakes' | 'reward' | 'rarity';
export type NoticeTone = 'reward' | 'stakes' | 'neutral';
export type CurrencyTone = 'reward' | 'stakes';
export type NumeralTone = 'neutral' | 'reward' | 'stakes';
export type ProgressTone = 'ember' | 'sage' | 'bone';

export interface SurfacePalette {
  background: string;
  text: string;
}

/**
 * The chip's colours.
 *
 * A selected chip is bone and ink whatever tone it was asked for: the
 * selection is the message, and a selected stakes chip in clay would say
 * two things at once.
 */
export function chipTone(tone: ChipTone, selected: boolean): SurfacePalette {
  if (selected) return { background: colors.bone, text: colors.ink };
  switch (tone) {
    case 'stakes':
      return { background: colors['clay-container'], text: colors['on-clay-container'] };
    case 'reward':
      return { background: colors['ember-container'], text: colors['on-ember-container'] };
    case 'rarity':
      return { background: colors['surface-3'], text: colors['text-1'] };
    case 'selected':
    case 'neutral':
    default:
      return { background: colors['surface-2'], text: colors['text-1'] };
  }
}

/** The notice's colours. */
export function noticeTone(tone: NoticeTone): SurfacePalette {
  switch (tone) {
    case 'reward':
      return { background: colors['ember-container'], text: colors['on-ember-container'] };
    case 'stakes':
      return { background: colors['clay-container'], text: colors['on-clay-container'] };
    case 'neutral':
    default:
      return { background: colors['surface-2'], text: colors['text-1'] };
  }
}

/**
 * The currency chip's colours.
 *
 * design.md 15.3 — the reward is one ember-container chip and the stakes
 * are one clay-container chip.
 */
export function currencyTone(tone: CurrencyTone): SurfacePalette {
  return tone === 'stakes'
    ? { background: colors['clay-container'], text: colors['on-clay-container'] }
    : { background: colors['ember-container'], text: colors['on-ember-container'] };
}

/**
 * The numeral's colour.
 *
 * A number that means something gained is ember; a number that means
 * something at stake is clay; a number that is just a number is text.
 */
export function numeralTone(tone: NumeralTone): string {
  switch (tone) {
    case 'reward':
      return colors.ember;
    case 'stakes':
      return colors.clay;
    case 'neutral':
    default:
      return colors['text-1'];
  }
}

/** The progress bar's fill. */
export function progressTone(tone: ProgressTone): string {
  switch (tone) {
    case 'sage':
      return colors.sage;
    case 'bone':
      return colors.bone;
    case 'ember':
    default:
      return colors.ember;
  }
}

/**
 * The shape card's fill and corner.
 *
 * A focal card is the screen's one focus: bone, and the largest radius.
 */
export function shapeCardTone(
  focal: boolean,
  tone?: 'surface-1' | 'surface-2' | 'surface-3' | 'bone' | 'ember-container' | 'sage-container',
): { background: string; radius: number } {
  const background = tone ?? (focal ? 'bone' : 'surface-1');
  return {
    background: colors[background],
    radius: focal ? radii['r-xl'] : radii['r-lg'],
  };
}

/**
 * The selected shape's colours.
 *
 * The bone and the ink are the pair the design asks for wherever a choice
 * is made, and the rule lives in one place so the mode and the persona
 * cannot drift apart.
 */
export function selectableTone(selected: boolean): {
  background: string;
  title: string;
  detail: string;
} {
  return selected
    ? { background: colors.bone, title: colors.ink, detail: colors.ink }
    : { background: colors['surface-2'], title: colors['text-1'], detail: colors['text-2'] };
}

export type ButtonVariant = 'primary' | 'system' | 'secondary' | 'quiet';

/**
 * The button's colours.
 *
 * design.md 13.1 — one primary per screen. The primary is bone and ink,
 * the System's own button is ember, the secondary is a quiet surface and
 * the quiet button is nothing but its label.
 *
 * The System's button is ember and ink: the ink is the contrast the
 * palette asks for on the ember, and a button the user cannot read is not
 * a button.
 */
export function buttonTone(variant: ButtonVariant): SurfacePalette {
  switch (variant) {
    case 'primary':
      return { background: colors.bone, text: colors.ink };
    case 'system':
      return { background: colors.ember, text: colors.ink };
    case 'secondary':
      return { background: colors['surface-2'], text: colors['text-1'] };
    case 'quiet':
    default:
      return { background: 'transparent', text: colors['text-2'] };
  }
}

/**
 * How much a disabled control fades.
 *
 * design.md 13.2 — 40%. The number lives in the token table with the other
 * opacities, so a disabled control and a dimmed price cannot drift apart.
 */
export const DISABLED_OPACITY = opacity.disabled;
