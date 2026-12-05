/**
 * THE SYSTEM — the shared signals.
 *
 * Source of truth: docs/plan.md 10.2 (what the System learns from), 16.1
 * (Usage Access and Health Connect) and 16.4 (privacy: summaries only, and
 * only when the user shared the signal).
 *
 * Both digests are read on demand, at the moment the day closes. Nothing is
 * collected in the background, and nothing is kept that the user did not
 * agree to share. The bridge is mocked here: the rule that matters is the
 * one in this file, not the one in Kotlin.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const bridge = vi.hoisted(() => ({
  usage: {
    granted: true,
    categories: { social: 40, video: 20 },
    socialMinutes: 40,
    totalMinutes: 60,
    longestIdleMinutes: 25,
  },
  health: { granted: true, steps: 4200, sleepMinutes: 430 },
  calls: [] as Array<{ kind: string; start: number; end: number }>,
  hang: false,
}));

vi.mock('../src/native', () => ({
  readUsageDigest: vi.fn(async (start: number, end: number) => {
    bridge.calls.push({ kind: 'usage', start, end });
    // A bridge that never answers.
    if (bridge.hang) return new Promise<typeof bridge.usage>(() => undefined);
    return bridge.usage;
  }),
  readHealthSummary: vi.fn(async (start: number, end: number) => {
    bridge.calls.push({ kind: 'health', start, end });
    if (bridge.hang) return new Promise<typeof bridge.health>(() => undefined);
    return bridge.health;
  }),
}));

import { collectHealthDigest, collectUsageDigest } from '../src/services/signals';

const DAY = '2026-01-01';

describe('the usage digest', () => {
  beforeEach(() => {
    bridge.calls.length = 0;
    bridge.usage.granted = true;
    bridge.health.granted = true;
  });

  it('is not read when the user did not share it', async () => {
    // The signal is off. The bridge is not asked anything: a permission the
    // app holds is not a permission to use.
    const digest = await collectUsageDigest(DAY, false);
    expect(digest).toBeUndefined();
    expect(bridge.calls).toHaveLength(0);
  });

  it('is read for the day when the user shared it', async () => {
    const digest = await collectUsageDigest(DAY, true);
    expect(digest?.granted).toBe(true);
    expect(digest?.socialMinutes).toBe(40);
    expect(digest?.totalMinutes).toBe(60);
    expect(digest?.longestIdleMinutes).toBe(25);
    expect(bridge.calls).toHaveLength(1);
  });

  it('carries no app list', async () => {
    // The package names never cross the bridge: the native module folds them
    // into six categories, and what the app holds is the categories.
    const digest = await collectUsageDigest(DAY, true);
    expect(Object.keys(digest?.categories ?? {})).toEqual(['social', 'video']);
    expect(JSON.stringify(digest)).not.toContain('com.');
  });

  it('reads the day itself, and no later', async () => {
    const start = new Date(`${DAY}T00:00:00`).getTime();
    await collectUsageDigest(DAY, true);
    const call = bridge.calls[0];
    expect(call?.start).toBe(start);
    expect(call?.end).toBeLessThanOrEqual(Date.now());
    // The day ends at the next midnight.
    expect(call?.end).toBeLessThan(start + 24 * 60 * 60 * 1000);
  });

  it('is nothing when the permission was refused', async () => {
    bridge.usage.granted = false;
    const digest = await collectUsageDigest(DAY, true);
    expect(digest).toBeUndefined();
  });
});

describe('the health digest', () => {
  beforeEach(() => {
    bridge.calls.length = 0;
    bridge.health.granted = true;
    bridge.hang = false;
  });

  it('is not read when the user did not share it', async () => {
    const digest = await collectHealthDigest(DAY, false);
    expect(digest).toBeUndefined();
    expect(bridge.calls).toHaveLength(0);
  });

  it('is steps and sleep and nothing else', async () => {
    const digest = await collectHealthDigest(DAY, true);
    expect(digest?.granted).toBe(true);
    expect(digest?.steps).toBe(4200);
    expect(digest?.sleepMinutes).toBe(430);
    // The health summary has no window and no categories: two numbers.
    expect(Object.keys(digest ?? {}).sort()).toEqual(['granted', 'sleepMinutes', 'steps']);
  });

  it('is nothing when the permission was refused', async () => {
    bridge.health.granted = false;
    const digest = await collectHealthDigest(DAY, true);
    expect(digest).toBeUndefined();
  });
});

describe('a bridge that does not answer', () => {
  beforeEach(() => {
    bridge.calls.length = 0;
    bridge.hang = false;
  });

  it('does not keep the day from closing', async () => {
    // The day is closed when the user closes it, and the close waits for the
    // two reads. A bridge that does not answer must not keep the user on the
    // Complete Day screen: a day without a digest is a whole day.
    bridge.hang = true;
    vi.useFakeTimers();
    try {
      const usage = collectUsageDigest(DAY, true);
      const health = collectHealthDigest(DAY, true);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await usage).toBeUndefined();
      expect(await health).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
