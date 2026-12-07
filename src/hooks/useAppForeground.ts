/**
 * THE SYSTEM — the foreground.
 *
 * Source of truth: docs/plan.md 10.1 ("Permissions as unlocks") and
 * docs/design.md 15.14 (Settings).
 *
 * A permission can be granted or revoked outside the app, in the system
 * settings, while the app is in the background. A screen that read the
 * grant once — when it opened — is holding an answer the user has since
 * changed, and a row that says "Not granted" after the user granted it is
 * a lie the user can see with their own eyes.
 *
 * This hook runs a callback whenever the app comes back to the front. The
 * screen re-reads what it shows, and the row tells the truth.
 */

import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

export function useAppForeground(onForeground: () => void): void {
  const callback = useRef(onForeground);

  // The callback is written after every render, so the listener — which is
  // set up once — always calls the latest one and never a stale copy.
  useEffect(() => {
    callback.current = onForeground;
  });

  useEffect(() => {
    const onChange = (status: AppStateStatus) => {
      if (status !== 'active') return;
      callback.current();
    };
    const subscription = AppState.addEventListener('change', onChange);
    return () => subscription.remove();
  }, []);
}
