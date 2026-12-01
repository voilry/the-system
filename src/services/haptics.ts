/**
 * THE SYSTEM — haptics.
 *
 * Source of truth: docs/design.md 9 (the haptic table) and 13 (the
 * components). Haptics are part of the feel and on by default, and the
 * setting in the app has to actually switch them off.
 *
 * The components are decoupled from the store, so the preference lives in
 * this module and the store keeps it current. Every haptic in the app goes
 * through here, which is the only way the toggle can be honest.
 */

import * as ExpoHaptics from 'expo-haptics';

export type NotificationType = 'success' | 'warning' | 'error';

let enabled = true;

/** The store calls this whenever the setting changes. */
export function setHapticsEnabled(next: boolean): void {
  enabled = next;
}

export function hapticsEnabled(): boolean {
  return enabled;
}

export const haptics = {
  /** A button press or a touch down. */
  impact(style: 'light' | 'medium' | 'heavy' = 'light'): void {
    if (!enabled) return;
    const feedback =
      style === 'heavy'
        ? ExpoHaptics.ImpactFeedbackStyle.Heavy
        : style === 'medium'
          ? ExpoHaptics.ImpactFeedbackStyle.Medium
          : ExpoHaptics.ImpactFeedbackStyle.Light;
    void ExpoHaptics.impactAsync(feedback);
  },

  /** A chip or toggle change. */
  selection(): void {
    if (!enabled) return;
    void ExpoHaptics.selectionAsync();
  },

  /** A quest complete, a reveal, an interrupt. */
  notification(type: NotificationType): void {
    if (!enabled) return;
    const style =
      type === 'success'
        ? ExpoHaptics.NotificationFeedbackType.Success
        : type === 'error'
          ? ExpoHaptics.NotificationFeedbackType.Error
          : ExpoHaptics.NotificationFeedbackType.Warning;
    void ExpoHaptics.notificationAsync(style);
  },
};
