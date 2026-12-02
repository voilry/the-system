/**
 * THE SYSTEM — the app lifecycle.
 *
 * Source of truth: docs/plan.md 5.4 (uncompleted-day notification, auto-run)
 * and 5.5 (the return flow). The stage runs constantly, offline, without any
 * model call.
 */

import { router } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { planForSealedEvent } from '../domain/selectors';
import { overrideRules } from '../engine/overrides';
import {
  evaluateSealedEvents,
  markMissedDays,
  noteSignal,
  usageFactsFor,
  wakeTriggerFiring,
  type EventContext,
  type WorldState,
} from '../engine/world';
import { dateKey } from '../engine/timers';
import {
  buildDelivery,
  deliverInterrupt,
  dismissOverlay,
  subscribeToOverlayDecisions,
} from '../services/interrupts';
import {
  cancelAll,
  cancelUncompletedDayNotice,
  configureNotifications,
  lastNotificationTarget,
  requestNotificationPermission,
  schedulePlanNotice,
  scheduleUncompletedDayNotice,
  subscribeToNotificationResponses,
  type NotificationTarget,
} from '../services/notifications';
import { setAutoRun } from '../services/scheduler';
import { useStore } from '../state/store';

/**
 * How long after a notification was posted a cold start still follows it.
 * Ten minutes is enough to cover the tap and the launch, and short enough
 * that yesterday's notification is not opened today.
 */
const COLD_START_WINDOW_MS = 10 * 60_000;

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

  // Is there a day the user opened and has not closed? The uncompleted-day
  // notice only makes sense while there is one.
  const hasOpenDay = useMemo(
    () =>
      Object.values(state.days).some(
        (day) => day.openedAt !== undefined && day.state !== 'closed',
      ),
    [state.days],
  );

  // Notifications and auto-run follow the settings.
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;

    (async () => {
      await configureNotifications();
      // "Leave me alone" means no notices. The daily notices are cancelled
      // and not scheduled again until the override is lifted.
      const silent = overrideRules(state.settings.override).suppressNotifications;
      if (state.settings.notifications && !silent) {
        const granted = await requestNotificationPermission();
        if (granted && !cancelled) {
          await schedulePlanNotice(state.settings.wakeTime);
          if (hasOpenDay) {
            await scheduleUncompletedDayNotice(state.settings.completeDayTime);
          } else {
            // The day is sealed. A notice that fires now would ask the user
            // to close a day they already closed.
            await cancelUncompletedDayNotice();
          }
        }
      } else if (silent) {
        await cancelAll();
      }
      await setAutoRun(state.settings.autoRun);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, state.settings.notifications, state.settings.autoRun, state.settings.wakeTime, state.settings.completeDayTime, state.settings.override, hasOpenDay]);

  // Expire timers and evaluate sealed content whenever the app comes back.
  useEffect(() => {
    if (!ready) return undefined;

    const onChange = (status: AppStateStatus) => {
      if (status !== 'active') return;
      // plan.md 14.1 — the app opening is a signal, with a reason for the
      // run. It is recorded once per return, so the planner can tell a day
      // the user kept open from a day they walked away from.
      update((previous) => noteSignal(previous, 'app_opened', 'the app came back', Date.now()));
      // The permissions are granted outside the app. The app learns about
      // them when it comes back.
      void actions.syncSignals();
      // plan.md 7.3 — the System catches the user scrolling. The digest is
      // read now, while the app was in the background, and the conditions
      // are evaluated with the real numbers.
      void actions.syncUsage().then(() => {
        actions.expireOverdue();
        update((previous) => evaluateSealedEvents(previous, eventContext(previous, Date.now())));
      });
    };

    const subscription = AppState.addEventListener('change', onChange);
    return () => subscription.remove();
  }, [ready, actions, update]);

  // Mark missed days once per launch and send the user to the Return screen.
  useEffect(() => {
    if (!ready || missedRef.current) return;
    missedRef.current = true;
    const today = dateKey(new Date());
    // The marking runs against the live world. The Return screen marks them
    // again when it opens, and marking is idempotent.
    let missed: string[] = [];
    update((previous) => {
      // plan.md 14.1 — the app opening is a signal, with a reason for the
      // run.
      const opened = noteSignal(previous, 'app_opened', 'the app opened', Date.now());
      const result = markMissedDays(opened, today, Date.now());
      missed = result.missed;
      return result.state;
    });
    if (missed.length > 0) {
      // The penalties are applied by code. The AI is not involved.
      router.push('/return');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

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
        const next = evaluateSealedEvents(previous, eventContext(previous, Date.now()));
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
    const pending = state.interrupts.find(
      (entry) => entry.state === 'shown' && !deliveredRef.current.has(entry.id),
    );
    if (!pending) return;
    deliveredRef.current.add(pending.id);
    // The interrupt belongs to a day. The plan that holds it may not be
    // today's plan, so the event is looked for where it actually is.
    // The usage facts belong to one day, so a stale reading cannot put
    // yesterday's minutes in today's line.
    const facts = usageFactsFor(state, dateKey(new Date()));
    const delivery = buildDelivery(pending, planForSealedEvent(state, pending.id), facts);
    void deliverInterrupt(delivery);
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

  // A tapped notification takes the user back to the right screen.
  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;

    const handle = (target: NotificationTarget) => {
      if (!target.destination) return;
      router.push(target.destination as never);
    };

    // A notification tapped while the app was dead opens the app cold, and
    // the listener never sees it. A tap from another day is not acted on.
    void lastNotificationTarget().then((target) => {
      if (cancelled || !target) return;
      if (target.at !== undefined && Date.now() - target.at > COLD_START_WINDOW_MS) return;
      handle(target);
    });

    const subscription = subscribeToNotificationResponses(handle);
    return () => {
      cancelled = true;
      subscription();
    };
  }, [ready]);
}
