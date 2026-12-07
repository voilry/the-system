/**
 * THE SYSTEM — the shared signals.
 *
 * Source of truth: docs/plan.md 10.2 (what the System learns from), 16.1
 * (Usage Access and Health Connect) and 16.4 (privacy: summaries only, and
 * only when the user shared the signal).
 *
 * Both digests are read on demand, at the moment the day closes. Nothing is
 * collected in the background, and nothing is kept that the user did not
 * agree to share.
 */

import type { HealthDigest, UsageDigest } from '../engine/types';
import { readHealthSummary, readUsageDigest } from '../native';
import { DEFAULT_DEADLINE_MS, withDeadline } from './deadline';

/**
 * How long the device is given to answer.
 *
 * The day is closed when the user closes it, and the close waits for these
 * two reads. A bridge that does not answer must not keep the user on the
 * Complete Day screen: the digest is a summary, and a day without one is a
 * whole day. Four seconds is long enough for a slow Health Connect and short
 * enough that the screen does not feel stuck.
 *
 * The number is the one the deadline module holds, so the wait a device is
 * given has a single home.
 */
const SIGNAL_DEADLINE_MS = DEFAULT_DEADLINE_MS;

/**
 * The usage digest: six categories of minutes, never an app list. The
 * package names are folded into categories inside the native module and do
 * not cross the bridge.
 *
 * The window is the day itself. A day that is closed late — the user was
 * away and the System settles the day they left open — must not read the
 * usage of the days in between, or the day's scroll minutes would be the
 * minutes of three days.
 */
export async function collectUsageDigest(
  date: string,
  shared: boolean,
): Promise<UsageDigest | undefined> {
  if (!shared) return undefined;

  const start = new Date(`${date}T00:00:00`).getTime();
  // The day ends at the next midnight, and no later than now.
  const end = Math.min(new Date(`${date}T23:59:59.999`).getTime(), Date.now());
  if (!Number.isFinite(start) || end <= start) return undefined;

  const raw = await withDeadline(
    readUsageDigest(start, end),
    SIGNAL_DEADLINE_MS,
    // The shape the bridge itself gives when it refuses. A read that ran out
    // of time reads exactly like a read that was not permitted.
    { granted: false, categories: {}, socialMinutes: 0, totalMinutes: 0, longestIdleMinutes: 0 },
  );
  if (!raw.granted) return undefined;

  return {
    granted: true,
    windowStart: new Date(start).toISOString(),
    windowEnd: new Date(end).toISOString(),
    categories: raw.categories,
    socialMinutes: raw.socialMinutes,
    totalMinutes: raw.totalMinutes,
    longestIdleMinutes: raw.longestIdleMinutes,
  };
}

/**
 * The health digest: steps and sleep for the day that is closing. Read only
 * when the user granted Health Connect and turned the signal on.
 *
 * The window is the day itself, the same as the usage digest. A day closed
 * late — the user was away and the System settles the day they left open —
 * must not report today's steps as yesterday's.
 */
export async function collectHealthDigest(
  date: string,
  shared: boolean,
): Promise<HealthDigest | undefined> {
  if (!shared) return undefined;

  const start = new Date(`${date}T00:00:00`).getTime();
  // The day ends at the next midnight, and no later than now.
  const end = Math.min(new Date(`${date}T23:59:59.999`).getTime(), Date.now());
  if (!Number.isFinite(start) || end <= start) return undefined;

  const raw = await withDeadline(
    readHealthSummary(start, end),
    SIGNAL_DEADLINE_MS,
    { granted: false },
  );
  if (!raw.granted) return undefined;

  return {
    granted: true,
    ...(typeof raw.steps === 'number' ? { steps: raw.steps } : {}),
    ...(typeof raw.sleepMinutes === 'number' ? { sleepMinutes: raw.sleepMinutes } : {}),
  };
}
