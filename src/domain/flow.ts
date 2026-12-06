/**
 * THE SYSTEM — the rules of the flow between screens.
 *
 * Source of truth: docs/design.md 12 (the four destinations), 15 (the
 * screens) and docs/plan.md 5.5 (the return flow).
 *
 * These are questions about where the user goes and about what a tap opens.
 * They used to live inside the screens, where nothing could hold them: a
 * screen that asked them slightly differently from its neighbour was a
 * screen that could disagree with the app about where the user is.
 */

import type { InterruptRuntime } from '../engine/types';
import type { WorldState } from '../engine/world';
import type { DockDestination } from './routes';

/**
 * The first run goes to the Awakening.
 *
 * There is no app before the user has woken up. The Space is the home of a
 * user the System knows, and a fresh install knows nothing yet — so the
 * Awakening comes first, and the Space only appears once it is done.
 */
export function firstRunGoesToAwakening(state: WorldState): boolean {
  return !state.profile.onboarded && Object.keys(state.plans).length === 0;
}

/**
 * The dock moves to a destination.
 *
 * design.md 12 — the dock holds Space, Today, Vault and You. They are
 * peers, not a history. The destination the dock is already on is not a
 * move: a push there would stack a second copy of the screen behind the
 * back gesture.
 */
export function dockMovesTo(destination: DockDestination, active: DockDestination): boolean {
  return destination !== active;
}

/**
 * Does a tapped notification still open a screen?
 *
 * A notice is a pointer, not a promise. An interrupt that has been answered
 * or has expired is not waiting for an answer any more, and walking the
 * user into a dead screen is worse than doing nothing at all.
 */
export function notificationTapIsLive(
  interruptId: string | undefined,
  interrupts: readonly InterruptRuntime[],
): boolean {
  if (!interruptId) return true;
  const live = interrupts.find((entry) => entry.id === interruptId);
  return Boolean(live && live.state === 'shown');
}
