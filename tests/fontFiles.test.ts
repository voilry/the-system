/**
 * THE SYSTEM — the font files and the theme's barrel.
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

import { describe, expect, it, vi } from 'vitest';

// The font files are binary assets. The test is about the names they are
// filed under, so the assets themselves are stubbed.
vi.mock('@expo-google-fonts/bricolage-grotesque/600SemiBold', () => ({
  BricolageGrotesque_600SemiBold: 1,
}));
vi.mock('@expo-google-fonts/bricolage-grotesque/700Bold', () => ({
  BricolageGrotesque_700Bold: 2,
}));
vi.mock('@expo-google-fonts/figtree/400Regular', () => ({ Figtree_400Regular: 3 }));
vi.mock('@expo-google-fonts/figtree/500Medium', () => ({ Figtree_500Medium: 4 }));
vi.mock('@expo-google-fonts/figtree/600SemiBold', () => ({ Figtree_600SemiBold: 5 }));

import { fontFiles } from '../src/theme/fontFiles';
import { fontFamilies, type } from '../src/theme/typography';

describe('the font files', () => {
  it('carry every family the scale asks for', () => {
    // A family the scale names and the files do not have is a piece of
    // text drawn in a face Android cannot find.
    for (const family of Object.values(fontFamilies)) {
      expect(Object.keys(fontFiles)).toContain(family as string);
    }
  });

  it('carry nothing the scale does not ask for', () => {
    // Every file is loaded at the splash, so a file nobody uses is a
    // download the user waits for and never reads.
    const wanted = new Set<string>(Object.values(fontFamilies));
    for (const key of Object.keys(fontFiles)) {
      expect(wanted.has(key)).toBe(true);
    }
  });

  it('use the display face for the display steps', () => {
    // design.md 5.1 — Bricolage Grotesque for display, Figtree for text.
    // The largest display is the bold one; the rest are the semibold.
    expect(type['display-xl'].fontFamily).toBe(fontFamilies.displayBold);
    for (const token of ['display-l', 'display-m', 'title'] as const) {
      expect(type[token].fontFamily).toBe(fontFamilies.display);
      expect(type[token].fontFamily.startsWith('Bricolage')).toBe(true);
    }
  });
  it('use the text face for the reading steps', () => {
    for (const token of ['body-l', 'body', 'label', 'caption'] as const) {
      expect(type[token].fontFamily.startsWith('Figtree')).toBe(true);
    }
  });
});
