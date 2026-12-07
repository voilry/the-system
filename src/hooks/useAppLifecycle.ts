/**
 * THE SYSTEM — the app lifecycle.
 *
 * Source of truth: docs/plan.md 5.4 (uncompleted-day notification, auto-run)
 * and 5.5 (the return flow). The stage runs constantly, offline, without any
 * model call.
 */

import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { notificationTapIsLive } from '../domain/flow';
import { nextInterruptToDeliver, planForSealedEvent } from '../domain/selectors';
import { overrideRules } from '../engine/overrides';
import {
  evaluateSealedEvents,
  markMissedDays,
  noteSignal,
  openDungeons,
  usageFactsFor,
  wakeTriggerFiring,
  type EventContext,
  type WorldState,
} from '../engine/world';
import { dateKey, nextWakeDateKey } from '../engine/timers';
import {
  buildDelivery,
  deliverInterrupt,
  dismissOverlay,
  subscribeToOverlayDecisions,
} from '../services/interrupts';
import {
  cancelAll,
  cancelPlanNotice,
  cancelUncompletedDayNotice,
  configureNotifications,
  requestNotificationPermission,
  schedulePlanNotice,
  scheduleUncompletedDayNotice,
  subscribeToNotificationResponses,
  takeLastNotificationTarget,
  type NotificationTarget,
} from '../services/notifications';
import { setAutoRun } from '../services/scheduler';
import { useStore } from '../state/store';

/**
 * How close together two app-open signals have to be to count as one.
 *
 * The launch is one event and the app coming back is another. The platform
 * reports the launch as a foreground transition as well, so without this the
 * event log held two lines for one launch.
 */
const APP_OPEN_MIN_GAP_MS = 30_000;

/**
 * What the engine needs to know to evaluate a condition.
 *
 * The usage numbers come from the digest the phone read last. They are the
 * real ones, not the thresholds the plan wrote. They belong to one day, so
 * a reading from yesterday never answers a condition about today.
 */
function eventContext(state: WorldState, now: number): EventContext {
  const facts = usageFactsFor(state, dateKey(new Date(now)));
  return {
    now,
    scrollMinutes: facts?.scrollMinutes ?? 0,
    idleMinutes: facts?.idleMinutes ?? 0,
    completions: Object.values(state.questRuntimes).filter(
      (runtime) => runtime.state === 'completed',
    ).length,
    streak: state.economy.streak,
  };
}

export function useAppLifecycle(): void {
  const { state, actions, ready, update } = useStore();
  const missedRef = useRef(false);
  const deliveredRef = useRef<Set<string>>(new Set());
  const openedAtRef = useRef<number | null>(null);
  // Whether the stage is still on screen. The stage belongs to the app and
  // not to a route, so this is true for the whole life of the app.
  const aliveRef = useRef(true);
  // Whether the tap that started the app has been read. It is read once.
  const coldStartRef = useRef(false);

  // The stage lives for as long as the app does. A promise that is still in
  // flight when the app goes away must not navigate into a screen that is
  // not there any more.
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  /**
   * plan.md 14.1 — the app opening is a signal, with a reason for the run.
   *
   * One launch is one signal. The app coming back from the background is a
   * signal of its own, but the launch has already been recorded by then,
   * and the platform reports the launch as a foreground transition too.
   */
  const recordAppOpen = useCallback(
    (reason: string) => {
      const now = Date.now();
      const last = openedAtRef.current;
      if (last !== null && now - last < APP_OPEN_MIN_GAP_MS) return;
      openedAtRef.current = now;
      update((previous) => noteSignal(previous, 'app_opened', reason, now));
    },
    [update],
  );

  /**
   * plan.md 5.5 — code marks the unopened days as missed and applies the
   * fixed penalty for each. The AI is not involved.
   *
   * Coming back is not the same as launching. An app that stays alive in the
   * background across the gap has to mark the days too: the world would
   * otherwise keep a day the user never lived as if it were still ahead of
   * them, and the return flow would never open. The marking is idempotent,
   * so it can run on every return.
   */
  const markMissed = useCallback(() => {
    const today = dateKey(new Date());
    let missed: string[] = [];
    update((previous) => {
      const result = markMissedDays(previous, today);
      missed = result.missed;
      return result.state;
    });
    if (missed.length > 0) {
      // The penalties are applied by code. The AI is not involved.
      router.push('/return');
    }
  }, [update]);

  // Is there a day the user opened and has not closed? The uncompleted-day
  // notice only makes sense while there is one.
  const hasOpenDay = useMemo(
    () =>
      Object.values(state.days).some(
        (day) => day.openedAt !== undefined && day.state !== 'closed',
      ),
    [state.days],
  );

  /**
   * The morning notice announces a plan.
   *
   * It is only true when the plan for the morning it would fire in is in the
   * book. A day that was left open has no plan behind it, so the notice is
   * taken back and the uncompleted-day notice takes its place: the user is
   * told to close the day, not that floors are waiting.
   *
   * The notice is a daily trigger, so it is armed and withdrawn as the book
   * changes: the plan for the next morning is written in the evening, and
   * the notice is armed then.
   */
  const morningHasPlan = useMemo(() => {
    const key = nextWakeDateKey(new Date(), state.settings.wakeTime);
    return Boolean(state.plans[key]);
  }, [state.plans, state.settings.wakeTime]);

  // Notifications and auto-run follow the settings.
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;

    (async () => {
      try {
        await configureNotifications();
        // "Leave me alone" means no notices. The daily notices are cancelled
        // and not scheduled again until the override is lifted.
        const silent = overrideRules(state.settings.override).suppressNotifications;
        if (state.settings.notifications && !silent) {
          const granted = await requestNotificationPermission();
          if (granted && !cancelled) {
            if (morningHasPlan) {
              await schedulePlanNotice(state.settings.wakeTime);
            } else {
              // There is no plan for the morning the notice would announce.
              // The notice would say the plan is live, and it would be wrong.
              await cancelPlanNotice();
            }
            if (hasOpenDay) {
              await scheduleUncompletedDayNotice(state.settings.completeDayTime);
            } else {
              // The day is sealed. A notice that fires now would ask the user
              // to close a day they already closed.
              await cancelUncompletedDayNotice();
            }
          }
        } else {
          // The notices are off, or the user asked for silence. The daily
          // notices are taken back: a setting that does not stop the notices
          // is not a setting.
          await cancelPlanNotice();
          await cancelUncompletedDayNotice();
          if (silent) {
            // Silence takes the interrupts' notices with it.
            await cancelAll();
          }
        }
      } catch {
        // A device that will not schedule a notice must not take the rest
        // of the stage down with it. The notices are a convenience; the
        // auto-run worker is the part the day depends on.
      }

      try {
        await setAutoRun(state.settings.autoRun);
      } catch {
        // The worker is best effort. Complete Day is always the fallback.
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, state.settings.notifications, state.settings.autoRun, state.settings.wakeTime, state.settings.completeDayTime, state.settings.override, hasOpenDay, morningHasPlan]);

  // Expire timers and evaluate sealed content whenever the app comes back.
  useEffect(() => {
    if (!ready) return undefined;

    const onChange = (status: AppStateStatus) => {
      if (status !== 'active') return;
      // plan.md 14.1 — the app opening is a signal, with a reason for the
      // run. It is recorded once per return, so the planner can tell a day
      // the user kept open from a day they walked away from.
      recordAppOpen('the app came back');
      // The days the user was away are marked now. The app may have been
      // alive the whole time, and a day that was never lived is missed
      // whether the app was launched or merely woken.
      markMissed();
      // The permissions are granted outside the app. The app learns about
      // them when it comes back.
      void actions.syncSignals();
      // plan.md 7.3 — the System catches the user scrolling. The digest is
      // read now, while the app was in the background, and the conditions
      // are evaluated with the real numbers.
      //
      // A failed read does not stop the rest: the timers still expire and
      // the sealed content is still evaluated. A device that cannot read
      // the usage must not leave yesterday's quest running forever.
      void actions
        .syncUsage()
        .catch(() => undefined)
        .then(() => {
          actions.expireOverdue();
          update((previous) => {
            const opened = openDungeons(previous, Date.now());
            return evaluateSealedEvents(opened, eventContext(opened, Date.now()));
          });
        });
    };

    const subscription = AppState.addEventListener('change', onChange);
    return () => subscription.remove();
  }, [ready, actions, markMissed, recordAppOpen, update]);

  // Mark the missed days when the app opens and send the user to the Return
  // screen.
  useEffect(() => {
    if (!ready || missedRef.current) return;
    missedRef.current = true;
    // The marking runs against the live world. The Return screen marks them
    // again when it opens, and marking is idempotent.
    recordAppOpen('the app opened');
    markMissed();
  }, [ready, markMissed, recordAppOpen]);

  // Keep expired quests and sealed content honest while the app is open.
  //
  // A time window can open while the user is looking at the app, so the
  // tick evaluates the rules as well as expiring the timers.
  //
  // plan.md 6.4 — the tick also watches the plan's wake triggers. When one
  // holds, the day is rewritten once, within the mid-day wake budget.
  useEffect(() => {
    if (!ready) return undefined;
    const handle = setInterval(() => {
      actions.expireOverdue();
      // The day opens when it is time. A plan written the night before waits
      // for the user's wake time, and the tick is what opens it.
      void actions.ensureTodayPlan();
      // The updater stays pure: it decides whether a trigger fired and marks
      // it spent. The call to the model happens after, outside the updater.
      let fired: { date: string; reason: string } | undefined;
      update((previous) => {
        // The dungeon opens when its moment comes: the window it belongs to and
        // the entry condition it waits for. The sealed content is evaluated
        // first, because a dungeon may wait for a quest that a sealed event
        // only just brought into the day.
        const opened = openDungeons(previous, Date.now());
        const next = evaluateSealedEvents(opened, eventContext(opened, Date.now()));
        const trigger = wakeTriggerFiring(next, eventContext(next, Date.now()));
        if (!trigger || !next.activePlanDate) return next;
        fired = { date: next.activePlanDate, reason: trigger.reason };
        // The trigger is spent the moment it fires, so it fires once.
        return {
          ...next,
          wakeTriggersFired: [...next.wakeTriggersFired, trigger.id],
        };
      });
      if (fired) void actions.requestReplan(fired.date, fired.reason);
    }, 30_000);
    return () => clearInterval(handle);
  }, [ready, actions, update]);

  // Deliver an interrupt as soon as the engine arms it.
  useEffect(() => {
    if (!ready) return;
    // One question at a time. While an interrupt the System already asked is
    // still waiting for its answer, the System does not ask another one: a
    // second takeover would replace the first, and the first would never be
    // answered.
    const pending = nextInterruptToDeliver(state.interrupts, deliveredRef.current);
    if (!pending) return;
    deliveredRef.current.add(pending.id);
    // The interrupt belongs to a day. The plan that holds it may not be
    // today's plan, so the event is looked for where it actually is.
    // The usage facts belong to one day, so a stale reading cannot put
    // yesterday's minutes in today's line.
    const facts = usageFactsFor(state, dateKey(new Date()));
    const delivery = buildDelivery(pending, planForSealedEvent(state, pending.id), facts);
    // The delivery never rejects, but the guard is here so a broken device
    // cannot take the stage down with an unhandled rejection. A delivery
    // that did fail is forgotten, so the next time the world changes the
    // question can be asked again: an interrupt nobody saw is not an
    // interrupt that was answered.
    void deliverInterrupt(delivery).catch(() => {
      deliveredRef.current.delete(pending.id);
    });
  }, [ready, state.interrupts, state]);

  // The native overlay sits above the app. Its decision comes back here.
  useEffect(() => {
    if (!ready) return undefined;
    return subscribeToOverlayDecisions((decision) => {
      if (decision.decision === 'accept') {
        actions.acceptInterrupt(decision.id);
      } else {
        actions.declineInterrupt(decision.id);
      }
      void dismissOverlay();
    });
  }, [ready, actions]);

  /**
   * A tapped notification takes the user back to the right screen.
   */
  const handleNotificationTarget = useCallback(
    (target: NotificationTarget) => {
      if (!target.destination) return;
      // An interrupt has to be waiting for an answer. A notice that was
      // posted at one in the afternoon and tapped at four points at an
      // interrupt that has been answered or has expired, and walking the
      // user into a dead screen is worse than doing nothing at all.
      if (!notificationTapIsLive(target.interruptId, state.interrupts)) return;
      router.push(target.destination as never);
    },
    [state.interrupts],
  );

  // The listener. It is rebuilt whenever the interrupts change, because the
  // tap has to be judged against the interrupts as they are now.
  useEffect(() => {
    if (!ready) return undefined;
    const subscription = subscribeToNotificationResponses(handleNotificationTarget);
    return () => subscription();
  }, [ready, handleNotificationTarget]);

  /**
   * The tap that started the app.
   *
   * A notification tapped while the app was dead opens the app cold, and the
   * listener never sees it: the stored response is read instead.
   *
   * The read is taken once and it does not belong to the listener's life.
   * The listener is rebuilt whenever the interrupts change, and a read that
   * was still in flight when it was rebuilt was dropped by the old code —
   * but the response has already been cleared by then, so the tap was lost
   * for good. Two reads at once could also both see the same response and
   * open the app on the same screen twice.
   */
  useEffect(() => {
    if (!ready) return;
    if (coldStartRef.current) return;
    coldStartRef.current = true;
    void takeLastNotificationTarget().then((target) => {
      if (!aliveRef.current || !target) return;
      handleNotificationTarget(target);
    });
  }, [ready, handleNotificationTarget]);
}
