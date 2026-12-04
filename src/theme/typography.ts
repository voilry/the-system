/**
 * THE SYSTEM — typography.
 *
 * Source of truth: docs/design.md section 5. Two families only:
 * Bricolage Grotesque (display) and Figtree (text).
 *
 * This module is pure. The font files live in `fontFiles.ts` and the
 * loading lives in `fonts.ts`, so the rules that decide how big a piece of
 * text is — the size floor and the room it needs at the system font size —
 * can be checked by a test instead of trusted.
 */

import type { FontMode } from './fonts';

export const fontFamilies = {
  display: 'BricolageGrotesque_600SemiBold',
  displayBold: 'BricolageGrotesque_700Bold',
  text: 'Figtree_400Regular',
  textMedium: 'Figtree_500Medium',
  textSemibold: 'Figtree_600SemiBold',
} as const;

/** 5.2 Scale. */
export const type = {
  'display-xl': { fontSize: 64, lineHeight: 64, fontFamily: fontFamilies.displayBold, letterSpacing: -1.2 },
  'display-l': { fontSize: 44, lineHeight: 48, fontFamily: fontFamilies.display, letterSpacing: -0.8 },
  'display-m': { fontSize: 32, lineHeight: 38, fontFamily: fontFamilies.display, letterSpacing: -0.6 },
  title: { fontSize: 24, lineHeight: 30, fontFamily: fontFamilies.display, letterSpacing: -0.3 },
  'body-l': { fontSize: 18, lineHeight: 27, fontFamily: fontFamilies.text, letterSpacing: 0 },
  body: { fontSize: 16, lineHeight: 24, fontFamily: fontFamilies.text, letterSpacing: 0 },
  label: { fontSize: 14, lineHeight: 20, fontFamily: fontFamilies.textMedium, letterSpacing: 0 },
  caption: { fontSize: 12, lineHeight: 16, fontFamily: fontFamilies.text, letterSpacing: 0 },
} as const;

export type TypeToken = keyof typeof type;

/**
 * The room a block of text needs at the current system font size.
 *
 * React Native scales a text's own size with the system font setting: the
 * `fontSize` and the `lineHeight` are both converted from sp. A container's
 * height is in dp and does not scale with it, so a slot sized in the
 * unscaled line height clips the text as soon as the user turns the font up.
 *
 * design.md 21.10 asks for the screen to be readable at 130% font scale, so
 * every fixed slot that holds text asks this instead of guessing.
 *
 * @param token the type step.
 * @param lines how many lines the slot has to hold.
 * @param fontScale the system font scale, from `useWindowDimensions`.
 */
export function typeHeight(token: TypeToken, lines = 1, fontScale = 1): number {
  return type[token].lineHeight * lines * fontScale;
}

/**
 * How far a floating label travels when it leaves the placeholder's place.
 *
 * The label stands where the text will stand, so when it lifts it has to
 * clear the text that takes its place. A label that travels a fixed 18dp
 * lands on the text at 130% (design.md 21.10), so the travel is worked out
 * from the type scale and the current font scale instead.
 *
 * The label shrinks as it lifts, so the room it needs at the top is smaller
 * than the room it takes at rest.
 */
export function labelTravel(fontScale = 1): number {
  const text = type.body.lineHeight;
  const label = type.caption.lineHeight * 0.8;
  return ((text + label) / 2) * fontScale;
}

/**
 * 5.3 — the system sans, for when the web font is not ready.
 *
 * The app is Android only, so the fallback is the Android system sans. The
 * splash screen is held until the fonts are loaded, so this is only ever
 * used when a font failed to load at all.
 */
export const fallbackFont = 'sans-serif';

/**
 * The face a piece of text is drawn in.
 *
 * design.md 5.3 — the system sans stands in when the web font is not ready.
 * The splash is held until the fonts are loaded, so the fallback is only
 * ever seen when a font failed to load at all, and then the system sans is
 * the honest face rather than a name Android cannot find.
 *
 * The rule is here rather than in the text component: every piece of text
 * in the app asks the same question, and the answer has to be the same
 * everywhere.
 *
 * @param token the type step.
 * @param mode what the font loader settled on.
 */
export function fontFamilyFor(token: TypeToken, mode: FontMode): string {
  if (mode !== 'web') return fallbackFont;
  return type[token].fontFamily;
}
