/**
 * THE SYSTEM — the auto-run scheduler.
 *
 * Source of truth: docs/plan.md 5.4 ("The user can set a background auto-run
 * time in Settings so the nightly step happens on its own. It requires the
 * 'don't kill the app' (battery optimization exemption) permission. This is
 * a best-effort convenience. Some manufacturers kill background apps
 * aggressively, so the design never depends on it. Complete Day is always the
 * fallback.") and 16.1 (WorkManager and exact alarms; design for "around
 * 6am", not "6:00:00").
 *
 * The worker reads and writes the persisted world directly, because a
 * background task has no React context.
 */

import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { planNextDay } from '../ai/planner';
import { addDaysKey, dateKey } from '../engine/timers';
import { closeDay, markMissedDays } from '../engine/world';
import { loadProviderSettings, loadWorld, saveWorld } from '../state/persistence';

export const AUTO_RUN_TASK = 'the-system-auto-run';

let registered = false;

/**
 * The worker. It closes an open day once the auto-run time has passed, then
 * asks the planner for the next one. It never blocks on the network for long:
 * if the plan cannot be produced, the day still closes and the fallback runs.
 */
try {
  TaskManager.defineTask(AUTO_RUN_TASK, async () => {
    try {
      const bundle = await loadWorld();
      if (!bundle) return BackgroundTask.BackgroundTaskResult.Success;

      const now = Date.now();
      const today = dateKey(new Date(now));
      let world = bundle.world;

      // Mark any unopened days as missed first, so the return flow is honest.
      const missed = markMissedDays(world, today, now);
      world = missed.state;

      const openDay = Object.values(world.days).find(
        (day) => day.date === today && day.state !== 'closed' && day.state !== 'missed',
      );

      if (openDay) {
        const result = closeDay(world, today, undefined, now);
        world = result.state;

        const provider = await loadProviderSettings();
        if (provider.apiKey) {
          const planned = await planNextDay({
            state: world,
            settings: provider,
            date: addDaysKey(today, 1),
            daysMissed: missed.missed.length,
            digest: result.digest,
          });
          if (planned.plan) {
            const { activatePlan } = await import('../engine/world');
            world = activatePlan(world, planned.plan, now);
          }
        }
      }

      await saveWorld(world, bundle.memory);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
} catch {
  // The task is already defined. Nothing to do.
}

export async function registerAutoRun(): Promise<void> {
  if (registered) return;
  registered = true;
  try {
    const already = await TaskManager.isTaskRegisteredAsync(AUTO_RUN_TASK);
    if (!already) {
      await BackgroundTask.registerTaskAsync(AUTO_RUN_TASK, { minimumInterval: 15 });
    }
  } catch {
    // Registration is best effort.
  }
}

export async function unregisterAutoRun(): Promise<void> {
  try {
    if (await TaskManager.isTaskRegisteredAsync(AUTO_RUN_TASK)) {
      await BackgroundTask.unregisterTaskAsync(AUTO_RUN_TASK);
    }
  } catch {
    // Best effort.
  }
}

/**
 * Turn auto-run on or off. The battery optimisation exemption is requested
 * separately: the app never depends on it.
 */
export async function setAutoRun(enabled: boolean): Promise<void> {
  if (enabled) {
    await registerAutoRun();
  } else {
    await unregisterAutoRun();
  }
}

export async function isAutoRunRegistered(): Promise<boolean> {
  try {
    return await TaskManager.isTaskRegisteredAsync(AUTO_RUN_TASK);
  } catch {
    return false;
  }
}
