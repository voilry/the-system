/**
 * THE SYSTEM — the app lifecycle.
 *
 * Source of truth: docs/plan.md 5.4 (uncompleted-day notification, auto-run)
 * and 5.5 (the return flow). The stage runs constantly, offline, without any
 * model call.
 */

import { router } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { currentPlan } from '../domain/selectors';
import { evaluateSealedEvents, markMissedDays } from '../engine/world';
import { dateKey } from '../engine/timers';
import {
  buildDelivery,
  deliverInterrupt,
  dismissOverlay,
  subscribeToOverlayDecisions,
} from '../services/interrupts';
import {
  configureNotifications,
  requestNotificationPermission,
  schedulePlanNotice,
  scheduleUncompletedDayNotice,
  subscribeToNotificationResponses,
} from '../services/notifications';
import { setAutoRun } from '../services/scheduler';
import { useStore } from '../state/store';

export function useAppLifecycle(): void {
  const { state, actions, ready, update } = useStore();
  const missedRef = useRef(false);
  const deliveredRef = useRef<Set<string>>(new Set());

  // Notifications and auto-run follow the settings.
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;

    (async () => {
      await configureNotifications();
      if (state.settings.notifications) {
        const granted = await requestNotificationPermission();
        if (granted && !cancelled) {
          await schedulePlanNotice(state.settings.wakeTime);
          await scheduleUncompletedDayNotice(state.settings.completeDayTime);
        }
      }
      await setAutoRun(state.settings.autoRun);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, state.settings.notifications, state.settings.autoRun, state.settings.wakeTime, state.settings.completeDayTime]);

  // Expire timers and evaluate sealed content whenever the app comes back.
  useEffect(() => {
    if (!ready) return undefined;

    const onChange = (status: AppStateStatus) => {
      if (status !== 'active') return;
      actions.expireOverdue();
      update((previous) =>
        evaluateSealedEvents(previous, {
          now: Date.now(),
          scrollMinutes: 0,
          completions: Object.values(previous.questRuntimes).filter(
            (runtime) => runtime.state === 'completed',
          ).length,
          streak: previous.economy.streak,
        }),
      );
    };

    const subscription = AppState.addEventListener('change', onChange);
    return () => subscription.remove();
  }, [ready, actions, update]);

  // Mark missed days once per launch and send the user to the Return screen.
  useEffect(() => {
    if (!ready || missedRef.current) return;
    missedRef.current = true;
    const today = dateKey(new Date());
    const result = markMissedDays(state, today, Date.now());
    if (result.missed.length > 0) {
      // The penalties are applied by code. The AI is not involved.
      update(() => result.state);
      router.push('/return');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Keep expired quests and sealed content honest while the app is open.
  //
  // A time window can open while the user is looking at the app, so the
  // tick evaluates the rules as well as expiring the timers.
  useEffect(() => {
    if (!ready) return undefined;
    const handle = setInterval(() => {
      actions.expireOverdue();
      update((previous) =>
        evaluateSealedEvents(previous, {
          now: Date.now(),
          scrollMinutes: 0,
          completions: Object.values(previous.questRuntimes).filter(
            (runtime) => runtime.state === 'completed',
          ).length,
          streak: previous.economy.streak,
        }),
      );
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
    const delivery = buildDelivery(pending, currentPlan(state, Date.now()));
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
    return subscribeToNotificationResponses((destination) => {
      router.push(destination as never);
    });
  }, [ready]);
}
