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
import { plansForWindow, stagePlans } from '../engine/planBook';
import { lastOpenDate } from '../domain/selectors';
import { clockToMinutes, dateKey, dateWindow, nextDayKey } from '../engine/timers';
import type { Plan } from '../engine/types';
import { closeDay, markMissedDays, profileGoals, type WorldState } from '../engine/world';
import { recordTokenSpend } from '../engine/tokens';
import type { FallbackReason, TokenSpend } from '../engine/types';
import { journalDay, journalPlan } from '../memory/journal';
import type { MemoryFile } from '../memory/files';
import { loadProviderSettings, loadWorld, saveWorld } from '../state/persistence';

export const AUTO_RUN_TASK = 'the-system-auto-run';

/**
 * The worker. It closes an open day once the auto-run time has passed, then
 * asks the planner for the next one. It never blocks on the network for long:
 * if the plan cannot be produced, the day still closes and the starter plan
 * runs the next one.
 *
 * Everything the worker closes is written down before it asks for anything.
 * A day that was closed and not saved is a day that happens twice, so the
 * close is never lost to a failure further down the line — and the model
 * call can take a minute, which is long enough for the operating system to
 * kill a background task.
 */
try {
  TaskManager.defineTask(AUTO_RUN_TASK, async () => {
    // The world and the memory are held outside the try, so the failure
    // path can still write down what was already settled.
    let world: WorldState | undefined;
    let memory: MemoryFile[] | undefined;
    try {
      const loaded = await loadWorld();
      // A world that could not be read is not worked on: the worker would
      // be closing a day in an empty world and writing it over the file the
      // user still has.
      if (!loaded.bundle) return BackgroundTask.BackgroundTaskResult.Success;

      const now = Date.now();
      const today = dateKey(new Date(now));
      world = loaded.bundle.world;
      memory = loaded.bundle.memory;

      // The setting is the truth. A device that kept the worker registered
      // after the user turned auto-run off still runs the task for a while,
      // and the day is not closed against the user's wishes.
      if (!world.settings.autoRun) {
        return BackgroundTask.BackgroundTaskResult.Success;
      }

      // The auto-run time is a wall clock time. The worker does not close the
      // day before it, or the day would end at whatever time the system
      // happened to wake the app.
      const autoRunMinutes = clockToMinutes(world.settings.autoRunTime);
      const currentMinutes = new Date(now).getHours() * 60 + new Date(now).getMinutes();
      if (currentMinutes < autoRunMinutes) {
        // Nothing to say, so nothing is written.
        //
        // The worker used to save the world back on this path. It had read
        // the world a moment earlier and changed nothing, and the save put
        // that older copy over the file the app may have written since — a
        // quest the user cleared in the same minute, a setting they changed.
        // The worker is not the owner of the file; the app is.
        return BackgroundTask.BackgroundTaskResult.Success;
      }

      // Mark any unopened days as missed first, so the return flow is honest.
      const missed = markMissedDays(world, today);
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

        // The close is written down before the model is asked anything. The
        // call can take a minute, and a background task that is killed
        // mid-call must not take the closed day with it.
        await saveWorld(world, memory);

        // The next day is the day after the day that was closed. A day
        // closed in the past — the user was away — does not bring yesterday
        // back: the next day is today.
        const nextDate = nextDayKey(openDate, today);
        const provider = await loadProviderSettings();
        let plans: Plan[] = [];

        // plan.md 6.2 — one or two days per plan, according to the setting.
        const dates = dateWindow(nextDate, world.settings.planLengthDays);

        // What the call cost, and what it said about the plan. Both are
        // written on the world that is read again below, because that world
        // is the one the app and the worker agree on.
        let plannedSpend: TokenSpend | undefined;
        let plannedNotes: string[] | undefined;
        // Why the night did not write the day, when it did not.
        let plannedReason: FallbackReason | undefined;

        if (providerReady(provider)) {
          try {
            const planned = await planNextDay({
              state: world,
              settings: provider,
              date: nextDate,
              dates,
              daysMissed: missed.missed.length,
              digest: result.digest,
              // The background plan reads the memory too. A plan written
              // without the user's own words is a stranger's plan.
              memory: { files: memory },
              // The notes the validator raised on the last plan. The worker
              // reads the world and nothing else, so the notes have to live in
              // the world for the night plan to see them.
              ...(world.planNotes && world.planNotes.length > 0 ? { notes: world.planNotes } : {}),
              // The clock, so the token budget knows which day it is spending.
              now,
            });
            plans = planned.plans ?? (planned.plan ? [planned.plan] : []);
            if (planned.spent) plannedSpend = planned.spent;
            if (planned.notes) plannedNotes = planned.notes;
            if (planned.reason) plannedReason = planned.reason;
          } catch {
            // The model call failed. The day that was closed stays closed:
            // the starter plan runs the next one. A planning failure never
            // costs the user a day.
            plans = [];
          }
        }

        /**
         * The world is read again before the plans are written.
         *
         * The model call took a minute, and the app may have written the
         * world in the meantime: a quest cleared, a setting changed, a day
         * closed by hand. The worker's copy is stale, and saving it would
         * throw the user's work away.
         *
         * If the app has the day open again, the app owns the world now: the
         * worker puts nothing down, and the day is planned by the app that
         * is in front of the user.
         */
        const fresh = await loadWorld();
        if (!fresh.bundle) return BackgroundTask.BackgroundTaskResult.Success;
        if (fresh.bundle.world.days[openDate]?.state !== 'closed') {
          return BackgroundTask.BackgroundTaskResult.Success;
        }
        world = fresh.bundle.world;
        memory = fresh.bundle.memory;

        // plan.md 14.3 — the token budget. The spend of the night's call is
        // written on the world that is about to be saved, so the next night
        // knows what is left of the month.
        if (plannedSpend && plannedSpend.totalTokens > 0) {
          world = recordTokenSpend(world, plannedSpend, new Date(Date.now()));
        }
        // The notes of the plan that was written go to the next night. They
        // are written on the fresh world: the copy this task started with is
        // a moment old, and writing on it would throw the user's work away.
        if (plannedNotes) world = { ...world, planNotes: plannedNotes };

        // The world never goes dark. Without a plan, the starter plan runs.
        //
        // The days the model did not write are filled in the same way the
        // store fills them in: the night written in the background is the
        // night the app would have written.
        plans = plansForWindow(
          plans,
          dates,
          {
            goals: profileGoals(world.profile),
            persona: world.profile.persona,
            mode: world.profile.mode,
            // The starter dungeon is ranked where the user stands.
            rank: world.economy.rank,
          },
          // The override belongs to the day it was set on, and the worker
          // writes the day after the one that closed.
          undefined,
          // The day the model did not write says why it was not written. The
          // planner is the one that knows which of the three failures it was.
          plannedReason,
        );
        const [first, ...rest] = plans;
        // The plan is for tomorrow. It waits in the book for its date: the
        // day opens when the user comes back for it. Opening it the night
        // before would make the day look lived in before it was touched.
        // Their ids are checked against the book too: two days can sit side
        // by side and the world keeps one runtime table.
        world = { ...world, plans: stagePlans(world.plans, [first as Plan, ...rest]) };
        // plan.md 12.3 — a run ends with a handoff, so the next run starts
        // from what this one decided instead of from the whole history. Every
        // day of the window is handed off, the starter ones included.
        for (const plan of plans) memory = journalPlan(memory, plan);

        // The plans are written down on the world that was read again above,
        // so this write is the one the app and the worker agree on.
        await saveWorld(world, memory);
        return BackgroundTask.BackgroundTaskResult.Success;
      }

      /**
       * No day was open, so the only thing the worker has to say is the days
       * the user was away.
       *
       * They are marked on the world that is on the device now, not on the
       * copy this task started with. The copy is a moment old, and the app
       * may have written the world since — a quest cleared, a setting
       * changed. Writing the old copy back would throw that away to say
       * something the app already says.
       */
      const fresh = await loadWorld();
      if (!fresh.bundle) return BackgroundTask.BackgroundTaskResult.Success;
      world = markMissedDays(fresh.bundle.world, today).state;
      memory = fresh.bundle.memory;
      await saveWorld(world, memory);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      // Something went wrong after the world was loaded. Whatever was
      // already settled is written down anyway: a closed day that was not
      // saved is a day the user has to live twice.
      if (world && memory) await saveWorld(world, memory);
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
} catch {
  // The task is already defined. Nothing to do.
}

/**
 * Register the background worker.
 *
 * There is no "already done" flag here on purpose. The platform is asked
 * whether the task is registered, and the answer is the truth. A flag that
 * remembered a failed registration would keep the worker from ever running,
 * and a flag that was never cleared would stop it from running again after
 * the user turned it off and on.
 */
export async function registerAutoRun(): Promise<boolean> {
  try {
    const already = await TaskManager.isTaskRegisteredAsync(AUTO_RUN_TASK);
    if (already) return true;
    await BackgroundTask.registerTaskAsync(AUTO_RUN_TASK, { minimumInterval: 15 });
    return true;
  } catch {
    // Registration is best effort. The next attempt tries again.
    return false;
  }
}

export async function unregisterAutoRun(): Promise<boolean> {
  try {
    if (await TaskManager.isTaskRegisteredAsync(AUTO_RUN_TASK)) {
      await BackgroundTask.unregisterTaskAsync(AUTO_RUN_TASK);
    }
    return true;
  } catch {
    // Best effort. The worker checks the setting before it closes anything.
    return false;
  }
}

/**
 * Turn auto-run on or off. The battery optimisation exemption is requested
 * separately: the app never depends on it.
 *
 * The answer is the truth: the caller can tell the user whether the worker
 * is actually going to run.
 */
export async function setAutoRun(enabled: boolean): Promise<boolean> {
  return enabled ? registerAutoRun() : unregisterAutoRun();
}

export async function isAutoRunRegistered(): Promise<boolean> {
  try {
    return await TaskManager.isTaskRegisteredAsync(AUTO_RUN_TASK);
  } catch {
    return false;
  }
}
