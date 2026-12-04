/**
 * THE SYSTEM — the routes behind the dock.
 *
 * Source of truth: docs/design.md 12 (the dock) and 15 (the screens).
 *
 * The dock is the same on every screen, so the mapping lives in one place
 * and not four times over in four screens. It is a rule, not a view, so it
 * lives away from the view: the tests can hold it without a renderer.
 */

export type DockDestination = 'space' | 'today' | 'vault' | 'you';

/** The route behind each dock destination. */
export function routeFor(destination: DockDestination): string {
  switch (destination) {
    case 'today':
      return '/today';
    case 'vault':
      return '/vault';
    case 'you':
      return '/you';
    case 'space':
    default:
      return '/';
  }
}

/** The four places the dock goes, in the order the dock shows them. */
export const DOCK_DESTINATIONS: DockDestination[] = ['space', 'today', 'vault', 'you'];
