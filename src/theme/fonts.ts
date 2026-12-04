/**
 * THE SYSTEM — whether the web fonts are ready.
 *
 * Source of truth: docs/design.md 5.3 — "system sans fallback if the web
 * font is not ready" — and 17 — "Hold the splash screen until fonts and the
 * Core are ready, so there is never a flash of fallback text."
 *
 * The splash is held until the fonts are loaded, so the fallback is only
 * ever seen when a font failed to load at all. The root layout sets this
 * before the first text is drawn, so every piece of text in the app knows
 * which family it can use.
 */

/**
 * Which face the text is using.
 *
 * - `pending` — the fonts have not been asked about yet.
 * - `web` — the web fonts are there and are being used.
 * - `fallback` — a font failed to load, so the system sans stands in.
 */
export type FontMode = 'pending' | 'web' | 'fallback';

let mode: FontMode = 'pending';

/**
 * The fonts have settled: either they loaded, or they failed.
 *
 * The call is idempotent and monotonic: once it has been made with a
 * settled answer, a later call cannot move the app back to a font that is
 * no longer there. It only ever moves from "pending" to one of the two
 * settled answers.
 *
 * @param loaded whether the web fonts loaded.
 */
export function markFontsReady(loaded: boolean): void {
  if (mode !== 'pending') return;
  mode = loaded ? 'web' : 'fallback';
}

/** Which face the text is using right now. */
export function fontMode(): FontMode {
  return mode;
}

/** Are the web fonts available? */
export function fontsAreReady(): boolean {
  return mode === 'web';
}
