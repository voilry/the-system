/**
 * THE SYSTEM — the signal permissions.
 *
 * Source of truth: docs/plan.md 10.1 ("Permissions as unlocks") and 16.4
 * ("the user can see and toggle which signals are shared").
 *
 * Usage Access and Health Connect are granted in the system settings,
 * outside the app. The app opens those settings and then has to wait for
 * the user to come back before it can ask whether the permission was
 * granted. The check therefore runs when the app returns to the
 * foreground, not right after the settings screen opens.
 */

import { useStore } from '../state/store';
import { useAppForeground } from './useAppForeground';

export function useSignalSync(): void {
  const { actions, ready } = useStore();

  useAppForeground(() => {
    if (!ready) return;
    void actions.syncSignals();
  });
}
