/**
 * THE SYSTEM — interrupt delivery.
 *
 * Source of truth: docs/plan.md 7.3 (the interrupt is delivered as a full
 * screen takeover, an overlay or a notification) and docs/design.md 15.4.
 *
 * The strongest path wins: a native overlay over whatever the user is
 * doing, then the in-app takeover route, then a notification. The user can
 * always decline, and declining always costs something.
 */

import { router } from 'expo-router';
import { NativeEventEmitter, NativeModules } from 'react-native';

import type { InterruptRuntime, Plan, Quest } from '../engine/types';
import type { UsageFacts } from '../engine/world';
import { currencyLine } from '../domain/currency';
import { systemLineFor } from '../domain/lines';
import { hideInterruptOverlay, isOverlayGranted, showInterruptOverlay } from '../native';
import { notifyInterrupt } from './notifications';

const EVENT_NAME = 'SystemNativeInterruptDecision';

export interface InterruptDelivery {
  id: string;
  quest?: Quest;
  reward: string;
  stakes: string;
  systemLine: string;
  questLine: string;
}

interface NativeDecision {
  id: string;
  decision: 'accept' | 'decline';
}

/** Build the lines the takeover shows from the plan. */
export function buildDelivery(
  runtime: InterruptRuntime,
  plan?: Plan,
  facts?: UsageFacts,
): InterruptDelivery {
  const event = plan?.sealed.find((entry) => entry.id === runtime.id);
  const quest = event?.quest;
  const lines = quest ? plan?.replyLines[quest.id] : undefined;

  return {
    id: runtime.id,
    ...(quest ? { quest } : {}),
    // The overlay and the notification show plain text, so the amounts are
    // written out. The chip in the app shows the same numbers with their
    // glyphs.
    reward: currencyLine(quest?.reward),
    stakes: currencyLine(quest?.stakes),
    // design.md 15.4 — the line carries a fact. The plan writes it; code
    // derives it from the condition when the plan did not, and code owns the
    // number when the condition is about the user's usage.
    systemLine: systemLineFor(event, facts),
    questLine: quest?.objective ?? lines?.onTime ?? 'A moment.',
  };
}

/**
 * Deliver an interrupt. Returns the path that was used, so the caller can
 * decide whether to navigate.
 *
 * The strongest path wins: the native overlay, then the in-app takeover. The
 * notification rides along with the takeover, but it is never the thing
 * that decides: a device that will not post a notification must still get
 * the interrupt, so a failure to post one is swallowed here rather than
 * taking the takeover down with it.
 */
export async function deliverInterrupt(delivery: InterruptDelivery): Promise<'overlay' | 'route' | 'notification'> {
  if (await isOverlayGranted()) {
    const shown = await showInterruptOverlay({
      id: delivery.id,
      systemLine: delivery.systemLine,
      questLine: delivery.questLine,
      reward: delivery.reward,
      stakes: delivery.stakes,
    });
    if (shown) return 'overlay';
  }

  try {
    await notifyInterrupt({
      systemLine: delivery.systemLine,
      questLine: delivery.questLine,
      reward: delivery.reward,
      stakes: delivery.stakes,
      interruptId: delivery.id,
    });
  } catch {
    // The notification is a nudge. The takeover is the delivery.
  }

  router.push({ pathname: '/interrupt', params: { interruptId: delivery.id } });
  return 'route';
}

export async function dismissOverlay(): Promise<void> {
  await hideInterruptOverlay();
}

/**
 * Listen for the decision the user makes on the native overlay. The overlay
 * is above the app, so the decision comes back as a device event.
 */
export function subscribeToOverlayDecisions(
  onDecision: (decision: NativeDecision) => void,
): () => void {
  const module = NativeModules.SystemNative;
  if (!module) return () => undefined;

  const emitter = new NativeEventEmitter(module);
  const subscription = emitter.addListener(EVENT_NAME, (...args: readonly unknown[]) => {
    const payload = args[0] as NativeDecision | undefined;
    if (!payload || typeof payload.id !== 'string') return;
    onDecision(payload);
  });

  return () => subscription.remove();
}
