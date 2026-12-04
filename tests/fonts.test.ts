/**
 * THE SYSTEM — the font mode.
 *
 * Source of truth: docs/design.md 5.3 — "system sans fallback if the web
 * font is not ready" — and 17 — "Hold the splash screen until fonts and the
 * Core are ready, so there is never a flash of fallback text."
 *
 * The mode is a module-level answer, because every piece of text in the app
 * has to know which face it can use without asking a component. The answer
 * is settled once: a font that loaded later cannot replace one that is
 * already on the screen, and a failure cannot be undone by a later success.
 */

import { describe, expect, it, vi } from 'vitest';

/** A fresh copy of the module, so the settled answer can be watched. */
async function freshFonts() {
  vi.resetModules();
  return await import('../src/theme/fonts');
}

describe('the font mode', () => {
  it('is pending before the fonts are asked about', async () => {
    const fonts = await freshFonts();
    expect(fonts.fontMode()).toBe('pending');
    expect(fonts.fontsAreReady()).toBe(false);
  });

  it('is the web face when the fonts loaded', async () => {
    const fonts = await freshFonts();
    fonts.markFontsReady(true);
    expect(fonts.fontMode()).toBe('web');
    expect(fonts.fontsAreReady()).toBe(true);
  });

  it('is the fallback when a font failed', async () => {
    // A font that cannot be loaded is not a reason to hold the splash
    // forever: the system sans stands in.
    const fonts = await freshFonts();
    fonts.markFontsReady(false);
    expect(fonts.fontMode()).toBe('fallback');
    expect(fonts.fontsAreReady()).toBe(false);
  });

  it('never moves back', async () => {
    // The first settled answer is the truth. A later load cannot put a face
    // on the screen that is already drawn.
    const fonts = await freshFonts();
    fonts.markFontsReady(false);
    fonts.markFontsReady(true);
    expect(fonts.fontMode()).toBe('fallback');

    const other = await freshFonts();
    other.markFontsReady(true);
    other.markFontsReady(false);
    expect(other.fontMode()).toBe('web');
  });
});
