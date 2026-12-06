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

import { routeFor, type DockDestination } from '../domain/routes';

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

/**
 * Go to one of the four destinations.
 *
 * design.md 12 — the dock holds Space, Today, Vault and You. They are
 * peers, not a history: the dock is a tab bar and a tab bar does not leave
 * a trail of the tabs it visited.
 *
 * A plain push stacks a second copy of the destination every time the user
 * moved between them, so Space → Today → Space left the back gesture with
 * three screens to walk through and two of them were the screen the user
 * had just left. The singular push takes the copy that is already in the
 * stack and brings it forward, so a destination is in the stack once and
 * the back gesture still reverses the last move.
 */
export function goToDestination(destination: DockDestination): void {
  router.push(routeFor(destination), { dangerouslySingular: true });
}

/**
 * Go to a screen and leave no trail.
 *
 * The end of a flow — the ceremony, the return, the plan reveal — lands on
 * a screen that is usually already in the stack. A plain replace put a
 * second copy of it behind the back gesture, so the user pressed back and
 * saw the same screen again.
 *
 * `dismissTo` pops to the screen when it is in the stack and puts it there
 * when it is not.
 */
export function goToScreen(href: string): void {
  router.dismissTo(href);
}
