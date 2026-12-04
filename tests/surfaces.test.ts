/**
 * THE SYSTEM — the surfaces' tones.
 *
 * Source of truth: docs/design.md 13 (the components), 16 (the colour) and
 * 22 (the taste decisions).
 *
 * Two of these rules are design laws rather than preferences:
 *
 *  - `clay` is for stakes. Nothing else may be painted in it. A reward in
 *    clay and a stake in clay are the same colour, and the user cannot tell
 *    them apart.
 *  - A selected shape is bone and ink. The bone is the one light surface in
 *    the palette, and it means "this one" everywhere it appears.
 */

import { describe, expect, it } from 'vitest';

import {
  chipTone,
  currencyTone,
  noticeTone,
  numeralTone,
  progressTone,
  selectableTone,
  shapeCardTone,
  type ChipTone,
  type NoticeTone,
} from '../src/theme/surfaces';
import { colors, radii } from '../src/theme/tokens';

describe('the chip', () => {
  it('is a quiet surface when nothing is selected', () => {
    expect(chipTone('neutral', false)).toEqual({
      background: colors['surface-2'],
      text: colors['text-1'],
    });
  });

  it('is bone and ink when it is selected', () => {
    // The selection is the message. A selected stakes chip in clay would
    // say two things at once.
    for (const tone of ['neutral', 'selected', 'stakes', 'reward', 'rarity'] as ChipTone[]) {
      expect(chipTone(tone, true)).toEqual({ background: colors.bone, text: colors.ink });
    }
  });

  it('is clay only when it is about stakes', () => {
    for (const tone of ['neutral', 'selected', 'reward', 'rarity'] as ChipTone[]) {
      expect(chipTone(tone, false).background).not.toBe(colors['clay-container']);
    }
    expect(chipTone('stakes', false).background).toBe(colors['clay-container']);
  });

  it('is ember only when it is about a reward', () => {
    expect(chipTone('reward', false).background).toBe(colors['ember-container']);
    for (const tone of ['neutral', 'selected', 'stakes', 'rarity'] as ChipTone[]) {
      expect(chipTone(tone, false).background).not.toBe(colors['ember-container']);
    }
  });

  it('never paints the text in the same colour as its fill', () => {
    for (const tone of ['neutral', 'selected', 'stakes', 'reward', 'rarity'] as ChipTone[]) {
      for (const selected of [false, true]) {
        const palette = chipTone(tone, selected);
        expect(palette.text).not.toBe(palette.background);
      }
    }
  });
});

describe('the notice', () => {
  it('is ember for a reward and clay for the stakes', () => {
    expect(noticeTone('reward').background).toBe(colors['ember-container']);
    expect(noticeTone('stakes').background).toBe(colors['clay-container']);
  });

  it('is a quiet surface when it says nothing special', () => {
    expect(noticeTone('neutral').background).toBe(colors['surface-2']);
  });

  it('never paints clay for anything but the stakes', () => {
    for (const tone of ['reward', 'neutral'] as NoticeTone[]) {
      expect(noticeTone(tone).background).not.toBe(colors['clay-container']);
    }
  });
});

describe('the currency chip', () => {
  it('is ember for the reward and clay for the stakes', () => {
    // design.md 15.3 — the reward is one ember-container chip and the
    // stakes are one clay-container chip.
    expect(currencyTone('reward').background).toBe(colors['ember-container']);
    expect(currencyTone('stakes').background).toBe(colors['clay-container']);
  });
});

describe('the numeral', () => {
  it('is ember for a gain and clay for a stake', () => {
    expect(numeralTone('reward')).toBe(colors.ember);
    expect(numeralTone('stakes')).toBe(colors.clay);
  });

  it('is ordinary text when it is just a number', () => {
    expect(numeralTone('neutral')).toBe(colors['text-1']);
  });
});

describe('the progress bar', () => {
  it('is ember by default', () => {
    expect(progressTone('ember')).toBe(colors.ember);
  });

  it('is sage or bone when it is asked to be', () => {
    expect(progressTone('sage')).toBe(colors.sage);
    expect(progressTone('bone')).toBe(colors.bone);
  });
});

describe('the shape card', () => {
  it('is bone and the largest radius when it is the focus', () => {
    const card = shapeCardTone(true);
    expect(card.background).toBe(colors.bone);
    expect(card.radius).toBe(radii['r-xl']);
  });

  it('is a quiet surface when it is not', () => {
    const card = shapeCardTone(false);
    expect(card.background).toBe(colors['surface-1']);
    expect(card.radius).toBe(radii['r-lg']);
  });

  it('is what the caller asked for', () => {
    expect(shapeCardTone(false, 'surface-3').background).toBe(colors['surface-3']);
    expect(shapeCardTone(true, 'ember-container').background).toBe(colors['ember-container']);
  });
});

describe('the selectable shape', () => {
  it('is bone and ink when it is chosen', () => {
    const palette = selectableTone(true);
    expect(palette.background).toBe(colors.bone);
    expect(palette.title).toBe(colors.ink);
    expect(palette.detail).toBe(colors.ink);
  });

  it('is a quiet surface when it is not', () => {
    const palette = selectableTone(false);
    expect(palette.background).toBe(colors['surface-2']);
    expect(palette.title).toBe(colors['text-1']);
    expect(palette.detail).toBe(colors['text-2']);
  });

  it('never paints itself in clay', () => {
    for (const selected of [false, true]) {
      expect(selectableTone(selected).background).not.toBe(colors['clay-container']);
    }
  });
});
