/**
 * THE SYSTEM — the routes behind the dock.
 *
 * Source of truth: docs/design.md 12 (the dock) and 15 (the screens).
 *
 * The dock is the same on every screen, so the mapping lives in one place
 * and not four times over in four screens. It is a rule, not a view, so it
 * lives away from the view: the tests can hold it without a renderer.
 */

import { describe, expect, it } from 'vitest';

import { DOCK_DESTINATIONS, routeFor } from '../src/domain/routes';

describe('the dock', () => {
  it('has the four places', () => {
    expect(DOCK_DESTINATIONS).toEqual(['space', 'today', 'vault', 'you']);
  });

  it('takes every place to a route', () => {
    for (const destination of DOCK_DESTINATIONS) {
      expect(routeFor(destination)).toMatch(/^\//);
    }
  });

  it('takes each place to its own screen', () => {
    expect(routeFor('space')).toBe('/');
    expect(routeFor('today')).toBe('/today');
    expect(routeFor('vault')).toBe('/vault');
    expect(routeFor('you')).toBe('/you');
  });

  it('takes an unknown place to the Space', () => {
    // The route is read from a table that is written by hand. A place the
    // table does not know must not send the user nowhere.
    expect(routeFor('nowhere' as never)).toBe('/');
  });

  it('gives every place a different route', () => {
    const routes = DOCK_DESTINATIONS.map((destination) => routeFor(destination));
    expect(new Set(routes).size).toBe(routes.length);
  });
});
