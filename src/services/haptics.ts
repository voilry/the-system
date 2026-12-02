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

/**
 * The gap between the heavy impact and the success that follows it.
 *
 * design.md 9 — "Heavy impact, then success". The two are separate so the
 * big moment has a beat of its own before it is named.
 */
const HEAVY_SUCCESS_DELAY_MS = 140;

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

  /**
   * A heavy impact, then a success notification.
   *
   * design.md 9 — "Boss cleared, rare or better reveal, rank up | Heavy
   * impact, then success". These are the moments that are bigger than the
   * event that caused them, so they are felt harder than a plain success.
   */
  heavySuccess(): void {
    if (!enabled) return;
    void ExpoHaptics.impactAsync(ExpoHaptics.ImpactFeedbackStyle.Heavy);
    setTimeout(() => {
      if (!enabled) return;
      void ExpoHaptics.notificationAsync(ExpoHaptics.NotificationFeedbackType.Success);
    }, HEAVY_SUCCESS_DELAY_MS);
  },
};
