/**
 * THE SYSTEM — design tokens.
 *
 * Source of truth: docs/design.md sections 4 (color), 5 (typography),
 * 6 (shape), 7 (space). Nothing outside this file may hardcode a color,
 * radius, spacing step or type size.
 */

import type { Rarity } from '../engine/types';

export const colors = {
  // 4.1 Core palette
  space: '#100D0C',
  'space-lift': '#17130F',
  'surface-1': '#1B1715',
  'surface-2': '#262120',
  'surface-3': '#322C29',
  bone: '#F1EBDD',
  'bone-dim': '#DDD5C4',
  ink: '#14110F',
  'text-1': '#F1EBDD',
  'text-2': '#B0A79A',
  // design.md 17 — the quiet tone. It has to reach 4.5:1 on the three
  // darkest surfaces, or the sentence in the design that says it does is a
  // wish. `#867E73` measured 4.45 on `surface-1`, which is under the bar.
  'text-3': '#8A8277',

  // 4.2 Accent and meaning
  ember: '#F5A524',
  'ember-container': '#3A2B10',
  'on-ember-container': '#FFD08A',
  clay: '#E8684A',
  'clay-container': '#3A1C16',
  'on-clay-container': '#FFB4A3',
  sage: '#9CCB8F',
  'sage-container': '#1E2B1B',
  'on-sage-container': '#C9EDBE',

  // 4.3 Rarity (Gates and Codex only)
  rarityCommon: '#DDD5C4',
  rarityRare: '#8DB7E0',
  rarityEpic: '#B79CE6',
  rarityLegendary: '#F5A524',

  // 4.4 Depth. These carry no meaning: one is the scrim under a sheet, the
  // other is the shadow under a floating surface. They live here because
  // nothing outside this file may name a colour.
  scrim: 'rgba(8,6,5,0.72)',
  shadow: '#000000',
} as const;

export type ColorToken = keyof typeof colors;

/** 4.4 — clay is the only color allowed to mean loss. Ember means attention or payout. */
export const rarityColors = {
  common: colors.rarityCommon,
  rare: colors.rarityRare,
  epic: colors.rarityEpic,
  legendary: colors.rarityLegendary,
} satisfies Record<Rarity, string>;

/** 7 — base unit 4. */
export const spacing = {
  x1: 4,
  x2: 8,
  x3: 12,
  x4: 16,
  x6: 24,
  x8: 32,
  x12: 48,
  x16: 64,
  x24: 96,
} as const;

export type SpacingToken = keyof typeof spacing;

/** 7 — screen margins. */
export const margins = { horizontal: spacing.x6 } as const;

/** 6.2 Radius scale. */
export const radii = {
  'r-sm': 16,
  'r-md': 24,
  'r-lg': 32,
  'r-xl': 44,
  'r-full': 999,
} as const;

export type RadiusToken = keyof typeof radii;

/** 13 — component metrics. */
export const sizes = {
  /** 7 — the floor for every touch target. */
  touchMin: 48,
  /** 13.1 — the primary button. */
  primaryHeight: 60,
  /** 13.1 — the secondary button. */
  secondaryHeight: 52,
  /** 13.5 — the input is 56 tall and grows with the text. */
  inputHeight: 56,
  /** 13.6 — a question option is at least 56 tall, and the ranking's rows are the same. */
  questionChipHeight: 56,
  /** 13.2 — the chip's own floor. The label grows with the system font size. */
  chipHeight: 34,
  /** The rarity label's own pill: smaller than a chip, and it holds one word. */
  rarityPillHeight: 30,
  /** 15.8 — the Gate's hold pill. It is held, so it has to be a thumb's size. */
  gateHoldHeight: 64,
  /** 15.10 — the market's tile. The two columns stay even. */
  marketTileHeight: 150,
  /** 13.6 — the slider's thumb. */
  sliderThumb: 28,
  /** The slider's stepper column: two buttons side by side. */
  stepperWidth: 72,
  /** 13.10 — the switch's track padding. The thumb is the track minus this. */
  switchInset: 3,
  /** The ranking's drag handle. */
  gripSize: 20,
  /** 11 — the caption slot on the Space. The line does not move when it appears. */
  captionSlotHeight: 20,
  /** 5.3 — the measure of a display line. It never runs the full width of a wide phone. */
  lineMeasure: 320,
  /** 11 — a focal card's own floor, so it never reads as a thin strip. */
  cardMinWidth: 260,
  /** 13.7 — the unit beside a hero numeral sits a little lower than the numeral's baseline. */
  numeralUnitNudge: 2,
  /** 15.11 — the stat's trend line. */
  trendHeight: 40,
  /** 15.11 — the trend line's stroke. It is a data line, not a hairline. */
  trendStroke: 3,
  /** 12 — the dock's own height. */
  dockHeight: 64,
  /** The dock's glyph box. */
  dockGlyph: 40,
  /** The bone pill behind the selected destination's glyph. */
  dockGlyphHeight: 32,
  /** 13.10 — the switch. */
  switchWidth: 52,
  switchHeight: 32,
  /** 13.8 — the progress track is at least 12dp tall. */
  progressTrack: 12,
  /** 14 — the icon grid. Every glyph is drawn on 24 by 24. */
  glyphGrid: 24,
  /** 14 — a glyph inside a chip or a small label. */
  glyphMicro: 16,
  /** 14 — a glyph beside a body line. */
  glyphSmall: 20,
  /** 14 — a glyph in the dock or beside a numeral. */
  glyphMedium: 22,
  /** 14 — a glyph that carries a card of its own. */
  glyphLarge: 26,
  /** 14 — a glyph beside a hero numeral. */
  glyphHero: 28,
  /** 10 — the Core is about 38% of the screen width on Space. */
  coreWidthRatio: 0.38,
  /** 10 — how far the sampled outline's points reach from the centre. */
  corePointRadius: 0.38,
  /** 15.4 — the takeover's bloom and the ripple that expands from the centre. */
  takeoverBloom: 360,
  takeoverRipple: 260,
  /** 13.9 — the moment's circle. */
  momentCircle: 220,
} as const;

/**
 * 6.3 — the shadows on the floating surfaces.
 *
 * The design allows a shadow on the dock and on the bottom sheets, and on
 * nothing else: "large blur, low opacity, warm-black". The dock sits lower
 * and softer than a sheet, so the two are two shadows.
 */
export const shadow = {
  /** The bottom sheet: the tallest thing on the screen. */
  sheet: { blur: 28, opacity: 0.4, elevation: 24, offsetY: -8 },
  /** The dock: lower and softer, because it never leaves the bottom. */
  dock: { blur: 22, opacity: 0.35, elevation: 12, offsetY: 8 },
} as const;

/**
 * 4.4, 13.2, 15.2, 15.10 — the opacities the design names.
 *
 * A control that cannot be used and a price the user cannot pay are two
 * different things, so they are two numbers. The grain is the third: it is
 * the one place where the background is not flat.
 */
export const opacity = {
  /** 13.2 — a disabled control fades to forty percent and never scales. */
  disabled: 0.4,
  /** 15.10 — an item the user cannot afford yet. */
  dimmed: 0.5,
  /** 15.2 — a cleared floor keeps most of its weight. */
  cleared: 0.9,
  /** 15.2 — a floor that was dodged or that expired. */
  missed: 0.75,
  /** 4.4 — the film grain on the background. */
  grain: 0.035,
  /** 14 — the ink inside the coin glyph, so the coin reads as a ring. */
  glyphInk: 0.22,
} as const;

export const durations = {
  momentMaxMs: 2500,
  fastMs: 150,
  defaultMs: 220,
  reducedMotionMs: 200,
  entranceStaggerMs: 50,
  /** 13.9 — the notice holds for two and a half seconds and then leaves. */
  noticeHoldMs: 2500,
  /** 8.3 — at most six items are staggered, so the wait stays short. */
  maxStaggeredItems: 6,
} as const;
