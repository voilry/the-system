/**
 * THE SYSTEM — native bridges.
 *
 * Source of truth: docs/plan.md 16.1 (Android only: Usage Access, interrupt
 * delivery, scheduling, Health Connect, battery optimisation) and 10.1
 * (permissions as unlocks: granting Usage Access is framed as the System
 * "gaining sight", optional and user-controlled).
 *
 * The Kotlin module lives in `native/system-native/`. The config plugin
 * copies it into the generated project as
 * `android/app/src/main/java/com/thesystem/app/`, so the sources are the
 * ones in the repository and the generated tree is never committed.
 *
 * Every call degrades safely when the native side is missing, so the app
 * still runs in a bare development build.
 */

import { Linking, NativeModules, Platform } from 'react-native';

import { withDeadline } from '../services/deadline';

interface SystemNativeModule {
  isUsageAccessGranted(): Promise<boolean>;
  getUsageDigest(windowStart: number, windowEnd: number): Promise<{
    granted: boolean;
    categories: Record<string, number>;
    socialMinutes: number;
    totalMinutes: number;
    longestIdleMinutes: number;
  }>;
  isOverlayGranted(): Promise<boolean>;
  openUsageAccessSettings(): Promise<void>;
  openOverlaySettings(): Promise<void>;
  isBatteryOptimizationExempt(): Promise<boolean>;
  requestBatteryOptimizationExemption(): Promise<boolean>;
  hasHealthPermissions(): Promise<boolean>;
  requestHealthPermissions(): Promise<boolean>;
  readHealthSummary(windowStart: number, windowEnd: number): Promise<{
    granted: boolean;
    steps?: number;
    sleepMinutes?: number;
    workouts?: number;
  }>;
  showInterruptOverlay(payload: {
    id: string;
    systemLine: string;
    questLine: string;
    reward: string;
    stakes: string;
  }): Promise<boolean>;
  hideInterruptOverlay(): Promise<boolean>;
}

const native = NativeModules.SystemNative as SystemNativeModule | undefined;

/** Whether the native bridge is there at all. */
export const nativeAvailable = Platform.OS === 'android' && Boolean(native);

export async function isUsageAccessGranted(): Promise<boolean> {
  if (!native) return false;
  try {
    return await native.isUsageAccessGranted();
  } catch {
    return false;
  }
}

export async function readUsageDigest(
  windowStart: number,
  windowEnd: number,
): Promise<{
  granted: boolean;
  categories: Record<string, number>;
  socialMinutes: number;
  totalMinutes: number;
  longestIdleMinutes: number;
}> {
  if (!native) {
    return { granted: false, categories: {}, socialMinutes: 0, totalMinutes: 0, longestIdleMinutes: 0 };
  }
  try {
    return await native.getUsageDigest(windowStart, windowEnd);
  } catch {
    return { granted: false, categories: {}, socialMinutes: 0, totalMinutes: 0, longestIdleMinutes: 0 };
  }
}

export async function openUsageAccessSettings(): Promise<void> {
  if (native) {
    try {
      await native.openUsageAccessSettings();
      return;
    } catch {
      // fall through to the generic settings screen
    }
  }
  await Linking.openSettings();
}

export async function isOverlayGranted(): Promise<boolean> {
  if (!native) return false;
  try {
    return await native.isOverlayGranted();
  } catch {
    return false;
  }
}

export async function openOverlaySettings(): Promise<void> {
  if (native) {
    try {
      await native.openOverlaySettings();
      return;
    } catch {
      // fall through
    }
  }
  await Linking.openSettings();
}

export async function isBatteryOptimizationExempt(): Promise<boolean> {
  if (!native) return false;
  try {
    return await native.isBatteryOptimizationExempt();
  } catch {
    return false;
  }
}

export async function requestBatteryOptimizationExemption(): Promise<boolean> {
  if (!native) {
    await Linking.openSettings();
    return false;
  }
  try {
    return await native.requestBatteryOptimizationExemption();
  } catch {
    return false;
  }
}

export async function hasHealthPermissions(): Promise<boolean> {
  if (!native) return false;
  try {
    return await native.hasHealthPermissions();
  } catch {
    return false;
  }
}

/**
 * How long the Health Connect permission screen is given to answer.
 *
 * The screen is a screen the user reads, and the answer comes when the user
 * comes back. A minute is long enough for a person and short enough that a
 * screen that never comes back does not leave the switch waiting for ever.
 */
const HEALTH_PERMISSION_DEADLINE_MS = 60_000;

export async function requestHealthPermissions(): Promise<boolean> {
  if (!native) return false;
  try {
    return await withDeadline(
      native.requestHealthPermissions(),
      HEALTH_PERMISSION_DEADLINE_MS,
      false,
    );
  } catch {
    return false;
  }
}

/**
 * The health summary for one window.
 *
 * The window is the day that is closing, the same as the usage digest: a day
 * settled late must not report today's steps as yesterday's.
 */
export async function readHealthSummary(
  windowStart: number,
  windowEnd: number,
): Promise<{
  granted: boolean;
  steps?: number;
  sleepMinutes?: number;
  workouts?: number;
}> {
  if (!native) return { granted: false };
  try {
    return await native.readHealthSummary(windowStart, windowEnd);
  } catch {
    return { granted: false };
  }
}

export async function showInterruptOverlay(payload: {
  id: string;
  systemLine: string;
  questLine: string;
  reward: string;
  stakes: string;
}): Promise<boolean> {
  if (!native) return false;
  try {
    return await native.showInterruptOverlay(payload);
  } catch {
    return false;
  }
}

export async function hideInterruptOverlay(): Promise<boolean> {
  if (!native) return false;
  try {
    return await native.hideInterruptOverlay();
  } catch {
    return false;
  }
}
