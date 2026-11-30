/**
 * THE SYSTEM — typography.
 *
 * Source of truth: docs/design.md section 5. Two families only:
 * Bricolage Grotesque (display) and Figtree (text).
 */

import { Platform } from 'react-native';

export const fontFamilies = {
  display: 'BricolageGrotesque_600SemiBold',
  displayBold: 'BricolageGrotesque_700Bold',
  text: 'Figtree_400Regular',
  textMedium: 'Figtree_500Medium',
  textSemibold: 'Figtree_600SemiBold',
} as const;

export const fontFiles = {
  BricolageGrotesque_600SemiBold: require('@expo-google-fonts/bricolage-grotesque/600SemiBold/BricolageGrotesque_600SemiBold.ttf'),
  BricolageGrotesque_700Bold: require('@expo-google-fonts/bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf'),
  Figtree_400Regular: require('@expo-google-fonts/figtree/400Regular/Figtree_400Regular.ttf'),
  Figtree_500Medium: require('@expo-google-fonts/figtree/500Medium/Figtree_500Medium.ttf'),
  Figtree_600SemiBold: require('@expo-google-fonts/figtree/600SemiBold/Figtree_600SemiBold.ttf'),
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

/** 5.3 — system sans fallback if the web font is not ready. */
export const fallbackFont = Platform.select({ android: 'sans-serif', default: 'System' }) as string;
