/**
 * THE SYSTEM — leaving a screen.
 *
 * Source of truth: docs/design.md 15 (every screen has a way out) and 21
 * (no dead ends).
 *
 * A screen can be opened from a notification when the app was dead, so it
 * may have no history to go back to. `router.back()` on an empty stack does
 * nothing, and the user is stranded on the screen they came to read.
 *
 * One helper, used everywhere, so the way out is the same on every screen.
 */

import { router } from 'expo-router';

/**
 * Leave the current screen.
 *
 * Goes back when there is somewhere to go back to, and replaces the screen
 * with the Space when there is not.
 */
export function leaveScreen(fallback: string = '/'): void {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(fallback);
}
