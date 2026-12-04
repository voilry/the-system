/**
 * THE SYSTEM — design tokens.
 *
 * Source of truth: docs/design.md sections 4 (color), 5 (typography),
 * 6 (shape), 7 (space). Nothing outside this file may hardcode a color,
 * radius, spacing step or type size.
 */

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
} as const;

export type Rarity = keyof typeof rarityColors;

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
  touchMin: 48,
  primaryHeight: 60,
  secondaryHeight: 52,
  /** 13.5 — the input is 56 tall and grows with the text. */
  inputHeight: 56,
  dockHeight: 64,
  switchWidth: 52,
  switchHeight: 32,
  progressTrack: 12,
  glyphGrid: 24,
  coreWidthRatio: 0.38,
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
