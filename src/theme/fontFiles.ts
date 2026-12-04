/**
 * THE SYSTEM — the font files.
 *
 * Source of truth: docs/design.md 5.1 — "Bricolage Grotesque for display,
 * Figtree for text."
 *
 * The files are separate from the type scale because the scale is a rule and
 * this is a pile of assets: the scale is checked by a test, and this is
 * loaded by the app.
 *
 * The keys are the family names the scale asks for, so the map and the
 * scale cannot drift apart without the app showing the wrong face.
 */

export const fontFiles = {
  BricolageGrotesque_600SemiBold: require('@expo-google-fonts/bricolage-grotesque/600SemiBold/BricolageGrotesque_600SemiBold.ttf'),
  BricolageGrotesque_700Bold: require('@expo-google-fonts/bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf'),
  Figtree_400Regular: require('@expo-google-fonts/figtree/400Regular/Figtree_400Regular.ttf'),
  Figtree_500Medium: require('@expo-google-fonts/figtree/500Medium/Figtree_500Medium.ttf'),
  Figtree_600SemiBold: require('@expo-google-fonts/figtree/600SemiBold/Figtree_600SemiBold.ttf'),
} as const;
