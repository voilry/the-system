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
 *
 * Each file comes from the font package's own module, which is how those
 * packages are meant to be used: the module hands over the asset and the
 * package's metadata stays the one place that knows what it ships.
 */

import { BricolageGrotesque_600SemiBold } from '@expo-google-fonts/bricolage-grotesque/600SemiBold';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';

export const fontFiles = {
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
} as const;
