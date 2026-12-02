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

import { providerReady } from '../ai/client';
import { planNextDay } from '../ai/planner';
import { buildStarterPlan } from '../engine/starterPlan';
import { stagePlans } from '../engine/planBook';
import { lastOpenDate } from '../domain/selectors';
import { clockToMinutes, dateKey, dateWindow, nextDayKey } from '../engine/timers';
import type { Plan } from '../engine/types';
import { closeDay, markMissedDays } from '../engine/world';
import { journalDay } from '../memory/journal';
import { loadProviderSettings, loadWorld, saveWorld } from '../state/persistence';

export const AUTO_RUN_TASK = 'the-system-auto-run';

let registered = false;

/**
 * The worker. It closes an open day once the auto-run time has passed, then
 * asks the planner for the next one. It never blocks on the network for long:
 * if the plan cannot be produced, the day still closes and the starter plan
 * runs the next one.
 */
try {
  TaskManager.defineTask(AUTO_RUN_TASK, async () => {
    try {
      const bundle = await loadWorld();
      if (!bundle) return BackgroundTask.BackgroundTaskResult.Success;

      const now = Date.now();
      const today = dateKey(new Date(now));
      let world = bundle.world;
      let memory = bundle.memory;

      // The auto-run time is a wall clock time. The worker does not close the
      // day before it, or the day would end at whatever time the system
      // happened to wake the app.
      const autoRunMinutes = clockToMinutes(world.settings.autoRunTime);
      const currentMinutes = new Date(now).getHours() * 60 + new Date(now).getMinutes();
      if (currentMinutes < autoRunMinutes) {
        await saveWorld(world, memory);
        return BackgroundTask.BackgroundTaskResult.Success;
      }

      // Mark any unopened days as missed first, so the return flow is honest.
      const missed = markMissedDays(world, today, now);
      world = missed.state;

      // The day that closes is the last one the user opened, not the
      // calendar day. They may have opened yesterday's day and left it
      // open; the auto-run settles it, exactly as Complete Day would. The
      // next day is written after the day that was closed, so a day is
      // never skipped.
      const openDate = lastOpenDate(world);
      const openDay = openDate ? world.days[openDate] : undefined;

      if (openDay && openDate) {
        const closedPlan = world.plans[openDate];
        const result = closeDay(world, openDate, undefined, now, { daysMissed: missed.missed.length });
        world = result.state;
        // The closed day is written down, so the next plan reads the memory.
        // The plan's own reason and the day's signals go down with it.
        memory = journalDay(memory, result.digest, {
          ...(closedPlan?.decision ? { decision: closedPlan.decision } : {}),
          signals: world.signals.filter((signal) => dateKey(new Date(signal.at)) === openDate),
        });
        // The mark travels with the world, so the app does not write the same
        // day down a second time when it comes back.
        world = { ...world, journaledThrough: result.digest.date };

        // The next day is the day after the day that was closed. A day
        // closed in the past — the user was away — does not bring yesterday
        // back: the next day is today.
        const nextDate = nextDayKey(openDate, today);
        const provider = await loadProviderSettings();
        let plans: Plan[] = [];

        // plan.md 6.2 — one or two days per plan, according to the setting.
        const dates = dateWindow(nextDate, world.settings.planLengthDays);

        if (providerReady(provider)) {
          const planned = await planNextDay({
            state: world,
            settings: provider,
            date: nextDate,
            dates,
            daysMissed: missed.missed.length,
            digest: result.digest,
            // The background plan reads the memory too. A plan written
            // without the user's own words is a stranger's plan.
            memory: { files: memory, notes: [] },
            // The notes the validator raised on the last plan. The worker
            // reads the world and nothing else, so the notes have to live in
            // the world for the night plan to see them.
            ...(world.planNotes && world.planNotes.length > 0 ? { notes: world.planNotes } : {}),
          });
          plans = planned.plans ?? (planned.plan ? [planned.plan] : []);
          if (planned.notes) world = { ...world, planNotes: planned.notes };
        }

        // The world never goes dark. Without a plan, the starter plan runs.
        if (plans.length === 0) {
          plans = dates.map((date) =>
            buildStarterPlan({
              date,
              goals: world.profile.goals,
              persona: world.profile.persona,
              mode: world.profile.mode,
            }),
          );
        }

        const [first, ...rest] = plans;
        // The plan is for tomorrow. It waits in the book for its date: the
        // day opens when the user comes back for it. Opening it the night
        // before would make the day look lived in before it was touched.
        // Their ids are checked against the book too: two days can sit side
        // by side and the world keeps one runtime table.
        world = { ...world, plans: stagePlans(world.plans, [first as Plan, ...rest]) };
      }

      await saveWorld(world, memory);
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
