/**
 * THE SYSTEM — the native bridge.
 *
 * Source of truth: docs/plan.md 16.1 (Android only: Usage Access, the
 * interrupt overlay, Health Connect, battery optimisation).
 *
 * Every call degrades safely when the native side is missing, so the app
 * still runs in a bare development build. A bridge that throws is a device
 * that refused; the app has to carry on, because the day does not depend on
 * any one of these.
 *
 * The bridge is captured when the module is loaded, so every test loads it
 * fresh: a module that had already seen the native side would answer as
 * though it were always there.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({
  present: true,
  throwOn: new Set<string>(),
  hangOn: new Set<string>(),
  calls: [] as string[],
  overlayShown: true,
  overlayPayload: undefined as Record<string, unknown> | undefined,
}));

const linking = vi.hoisted(() => ({ opened: [] as string[] }));

vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  Linking: {
    openSettings: vi.fn(async () => {
      linking.opened.push('settings');
    }),
  },
  NativeModules: {
    get SystemNative() {
      return native.present
        ? {
            isUsageAccessGranted: async () => {
              native.calls.push('isUsageAccessGranted');
              if (native.throwOn.has('isUsageAccessGranted')) throw new Error('no');
              return true;
            },
            getUsageDigest: async () => {
              native.calls.push('getUsageDigest');
              if (native.throwOn.has('getUsageDigest')) throw new Error('no');
              return {
                granted: true,
                categories: { social: 40 },
                socialMinutes: 40,
                totalMinutes: 60,
                longestIdleMinutes: 25,
              };
            },
            isOverlayGranted: async () => {
              native.calls.push('isOverlayGranted');
              if (native.throwOn.has('isOverlayGranted')) throw new Error('no');
              return true;
            },
            openUsageAccessSettings: async () => {
              native.calls.push('openUsageAccessSettings');
              if (native.throwOn.has('openUsageAccessSettings')) throw new Error('no');
            },
            openOverlaySettings: async () => {
              native.calls.push('openOverlaySettings');
              if (native.throwOn.has('openOverlaySettings')) throw new Error('no');
            },
            isBatteryOptimizationExempt: async () => {
              native.calls.push('isBatteryOptimizationExempt');
              if (native.throwOn.has('isBatteryOptimizationExempt')) throw new Error('no');
              return true;
            },
            requestBatteryOptimizationExemption: async () => {
              native.calls.push('requestBatteryOptimizationExemption');
              if (native.throwOn.has('requestBatteryOptimizationExemption')) throw new Error('no');
              return true;
            },
            hasHealthPermissions: async () => {
              native.calls.push('hasHealthPermissions');
              if (native.throwOn.has('hasHealthPermissions')) throw new Error('no');
              return true;
            },
            requestHealthPermissions: async () => {
              native.calls.push('requestHealthPermissions');
              if (native.throwOn.has('requestHealthPermissions')) throw new Error('no');
              if (native.hangOn.has('requestHealthPermissions')) {
                // A permission screen the user never comes back from.
                await new Promise(() => undefined);
              }
              return true;
            },
            readHealthSummary: async () => {
              native.calls.push('readHealthSummary');
              if (native.throwOn.has('readHealthSummary')) throw new Error('no');
              return { granted: true, steps: 4200, sleepMinutes: 430 };
            },
            showInterruptOverlay: async (payload: Record<string, unknown>) => {
              native.calls.push('showInterruptOverlay');
              native.overlayPayload = payload;
              if (native.throwOn.has('showInterruptOverlay')) throw new Error('no');
              return native.overlayShown;
            },
            hideInterruptOverlay: async () => {
              native.calls.push('hideInterruptOverlay');
              if (native.throwOn.has('hideInterruptOverlay')) throw new Error('no');
              return true;
            },
          }
        : undefined;
    },
  },
}));

type Bridge = typeof import('../src/native');

async function load(): Promise<Bridge> {
  vi.resetModules();
  return await import('../src/native');
}

beforeEach(() => {
  native.present = true;
  native.throwOn.clear();
  native.hangOn.clear();
  native.calls.length = 0;
  native.overlayShown = true;
  native.overlayPayload = undefined;
  linking.opened.length = 0;
});

describe('the bridge itself', () => {
  it('is there on an android build', async () => {
    const bridge = await load();
    expect(bridge.nativeAvailable).toBe(true);
  });
});

describe('the usage access', () => {
  it('answers the question', async () => {
    const bridge = await load();
    expect(await bridge.isUsageAccessGranted()).toBe(true);
  });

  it('says no when the device refuses', async () => {
    const bridge = await load();
    native.throwOn.add('isUsageAccessGranted');
    expect(await bridge.isUsageAccessGranted()).toBe(false);
  });

  it('reads the digest for the window it is given', async () => {
    const bridge = await load();
    const digest = await bridge.readUsageDigest(1000, 2000);
    expect(digest.granted).toBe(true);
    expect(digest.socialMinutes).toBe(40);
  });

  it('says nothing was read when the device refuses', async () => {
    const bridge = await load();
    native.throwOn.add('getUsageDigest');
    const digest = await bridge.readUsageDigest(1000, 2000);
    expect(digest.granted).toBe(false);
    expect(digest.categories).toEqual({});
    expect(digest.socialMinutes).toBe(0);
  });

  it('opens the system settings', async () => {
    const bridge = await load();
    await bridge.openUsageAccessSettings();
    expect(native.calls).toContain('openUsageAccessSettings');
    expect(linking.opened).toHaveLength(0);
  });

  it('falls back to the settings screen when the native call fails', async () => {
    const bridge = await load();
    native.throwOn.add('openUsageAccessSettings');
    await bridge.openUsageAccessSettings();
    expect(linking.opened).toContain('settings');
  });
});

describe('the overlay', () => {
  it('answers the question', async () => {
    const bridge = await load();
    expect(await bridge.isOverlayGranted()).toBe(true);
  });

  it('says no when the device refuses', async () => {
    const bridge = await load();
    native.throwOn.add('isOverlayGranted');
    expect(await bridge.isOverlayGranted()).toBe(false);
  });

  it('shows the overlay with the line and the quest', async () => {
    const bridge = await load();
    const shown = await bridge.showInterruptOverlay({
      id: 'e1',
      systemLine: 'Now.',
      questLine: 'A quest.',
      reward: '40 xp',
      stakes: '',
    });
    expect(shown).toBe(true);
    expect(native.overlayPayload?.systemLine).toBe('Now.');
  });

  it('says it did not show when the device refuses', async () => {
    const bridge = await load();
    native.throwOn.add('showInterruptOverlay');
    const shown = await bridge.showInterruptOverlay({
      id: 'e1',
      systemLine: 'Now.',
      questLine: 'A quest.',
      reward: '',
      stakes: '',
    });
    expect(shown).toBe(false);
  });

  it('hides the overlay', async () => {
    const bridge = await load();
    expect(await bridge.hideInterruptOverlay()).toBe(true);
  });

  it('opens the system settings', async () => {
    const bridge = await load();
    await bridge.openOverlaySettings();
    expect(native.calls).toContain('openOverlaySettings');
  });
});

describe('the battery', () => {
  it('answers the question', async () => {
    const bridge = await load();
    expect(await bridge.isBatteryOptimizationExempt()).toBe(true);
  });

  it('asks for the exemption', async () => {
    const bridge = await load();
    expect(await bridge.requestBatteryOptimizationExemption()).toBe(true);
  });

  it('says no when the device refuses', async () => {
    const bridge = await load();
    native.throwOn.add('requestBatteryOptimizationExemption');
    expect(await bridge.requestBatteryOptimizationExemption()).toBe(false);
  });
});

describe('the health', () => {
  it('answers the question', async () => {
    const bridge = await load();
    expect(await bridge.hasHealthPermissions()).toBe(true);
  });

  it('asks for the permission', async () => {
    const bridge = await load();
    expect(await bridge.requestHealthPermissions()).toBe(true);
  });

  it('gives up on a permission screen that never comes back', async () => {
    // The Health Connect screen is a screen the user reads. A screen that is
    // never answered must not leave the switch waiting for ever.
    vi.useFakeTimers();
    try {
      native.hangOn.add('requestHealthPermissions');
      const bridge = await load();
      const pending = bridge.requestHealthPermissions();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(await pending).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads steps and sleep and nothing else', async () => {
    const bridge = await load();
    const summary = await bridge.readHealthSummary(0, 1000);
    expect(summary.granted).toBe(true);
    expect(summary.steps).toBe(4200);
    expect(summary.sleepMinutes).toBe(430);
  });

  it('says nothing was read when the device refuses', async () => {
    const bridge = await load();
    native.throwOn.add('readHealthSummary');
    const summary = await bridge.readHealthSummary(0, 1000);
    expect(summary.granted).toBe(false);
    expect(summary.steps).toBeUndefined();
  });
});

describe('a build without the native module', () => {
  it('answers no to every question', async () => {
    native.present = false;
    const bridge = await load();
    expect(bridge.nativeAvailable).toBe(false);
    expect(await bridge.isUsageAccessGranted()).toBe(false);
    expect(await bridge.isOverlayGranted()).toBe(false);
    expect(await bridge.isBatteryOptimizationExempt()).toBe(false);
    expect(await bridge.hasHealthPermissions()).toBe(false);
    expect(await bridge.requestHealthPermissions()).toBe(false);
    expect(await bridge.hideInterruptOverlay()).toBe(false);
  });

  it('reads nothing', async () => {
    native.present = false;
    const bridge = await load();
    const usage = await bridge.readUsageDigest(0, 1000);
    expect(usage.granted).toBe(false);
    const health = await bridge.readHealthSummary(0, 1000);
    expect(health.granted).toBe(false);
  });

  it('shows no overlay', async () => {
    native.present = false;
    const bridge = await load();
    const shown = await bridge.showInterruptOverlay({
      id: 'e1',
      systemLine: 'Now.',
      questLine: 'A quest.',
      reward: '',
      stakes: '',
    });
    expect(shown).toBe(false);
  });

  it('opens the settings screen instead', async () => {
    native.present = false;
    const bridge = await load();
    await bridge.openUsageAccessSettings();
    await bridge.openOverlaySettings();
    expect(linking.opened).toEqual(['settings', 'settings']);
  });

  it('asks for the battery exemption in the settings', async () => {
    native.present = false;
    const bridge = await load();
    expect(await bridge.requestBatteryOptimizationExemption()).toBe(false);
    expect(linking.opened).toContain('settings');
  });
});
