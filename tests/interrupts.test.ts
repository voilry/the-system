/**
 * THE SYSTEM — the interrupt takeover.
 *
 * Source of truth: docs/plan.md 7.3 (the interrupt is delivered as a full
 * screen takeover, an overlay or a notification) and docs/design.md 15.4.
 *
 * The strongest path wins: a native overlay over whatever the user is
 * doing, then the in-app takeover route, then a notification. The user can
 * always decline, and declining always costs something.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({
  overlayGranted: true,
  shown: true,
  overlay: [] as Array<Record<string, unknown>>,
  hidden: 0,
  hang: false,
}));

const notifications = vi.hoisted(() => ({
  sent: [] as Array<Record<string, unknown>>,
  fail: false,
  hang: false,
}));

const router = vi.hoisted(() => ({
  pushed: [] as Array<unknown>,
}));

vi.mock('../src/native', () => ({
  isOverlayGranted: vi.fn(async () => native.overlayGranted),
  showInterruptOverlay: vi.fn(async (payload: Record<string, unknown>) => {
    native.overlay.push(payload);
    // A bridge that never answers. The delivery must not wait for it.
    if (native.hang) return new Promise<boolean>(() => undefined);
    return native.shown;
  }),
  hideInterruptOverlay: vi.fn(async () => {
    native.hidden += 1;
  }),
}));

vi.mock('../src/services/notifications', () => ({
  notifyInterrupt: vi.fn(async (payload: Record<string, unknown>) => {
    if (notifications.hang) return new Promise<void>(() => undefined);
    if (notifications.fail) throw new Error('the notification was refused');
    notifications.sent.push(payload);
  }),
}));

vi.mock('expo-router', () => ({
  router: {
    push: (target: unknown) => router.pushed.push(target),
  },
}));

// The service reaches for the platform's event emitter to hear the overlay's
// decision. The test never uses it; the platform's own code cannot be parsed
// outside a device.
vi.mock('react-native', () => ({
  NativeEventEmitter: class {
    addListener() {
      return { remove: () => undefined };
    }
  },
  NativeModules: {},
}));

import { buildDelivery, deliverInterrupt } from '../src/services/interrupts';
import type { InterruptRuntime, Plan, Quest } from '../src/engine/types';

const quest: Quest = {
  id: 'q1',
  title: 'Twenty squats',
  objective: 'Twenty squats before the shower.',
  target: { value: 20, unit: 'squats' },
  timer: { kind: 'finish-by', minutes: 45, deadline: '21:00' },
  reward: { xp: 40, gold: 20, keys: 1 },
  stakes: { xp: 10, gold: 5, keys: 0 },
  cue: 'After you brush your teeth.',
  twoMinute: {
    title: 'Two squats',
    objective: 'Two squats before the shower.',
    target: { value: 2, unit: 'squats' },
  },
  identityVote: 'strength',
  needTag: 'strength',
  verification: 'self-report',
  predictedCompletion: 0.8,
};

const runtime: InterruptRuntime = {
  id: 'e1',
  questId: 'q1',
  state: 'armed',
  firedAt: 0,
  cooldownUntil: 0,
};

const plan = {
  sealed: [
    {
      id: 'e1',
      kind: 'interrupt',
      window: { start: '09:00', end: '21:00' },
      condition: { type: 'scroll-minutes-after', minutes: 45, after: '09:00' },
      quest,
    },
  ],
  replyLines: {},
} as unknown as Plan;

describe('the lines the takeover shows', () => {
  it('carries the quest and the amounts in plain text', () => {
    const delivery = buildDelivery(runtime, plan);
    expect(delivery.quest?.id).toBe('q1');
    // The overlay and the notification cannot show a glyph, so the amounts
    // are written out.
    expect(delivery.reward).toBe('40 xp · 20 gold · 1 key');
    expect(delivery.stakes).toBe('10 xp · 5 gold');
  });

  it('carries the objective as the quest line', () => {
    const delivery = buildDelivery(runtime, plan);
    expect(delivery.questLine).toBe('Twenty squats before the shower.');
  });

  it('carries a line that says something', () => {
    const delivery = buildDelivery(runtime, plan);
    expect(delivery.systemLine.length).toBeGreaterThan(0);
  });

  it('says something even without a plan', () => {
    // The plan is not there. The takeover still has to open with a line.
    const delivery = buildDelivery(runtime, undefined);
    expect(delivery.systemLine).toBe('This is the moment.');
    expect(delivery.questLine).toBe('A moment.');
    expect(delivery.reward).toBe('');
  });
});

describe('the delivery', () => {
  beforeEach(() => {
    native.overlayGranted = true;
    native.shown = true;
    native.overlay.length = 0;
    native.hang = false;
    notifications.sent.length = 0;
    notifications.fail = false;
    notifications.hang = false;
    router.pushed.length = 0;
  });

  it('takes the screen over with the overlay when it can', async () => {
    const path = await deliverInterrupt({
      id: 'e1',
      reward: '40 xp',
      stakes: '',
      systemLine: 'You have been scrolling for 47 minutes.',
      questLine: 'Twenty squats.',
    });
    expect(path).toBe('overlay');
    expect(native.overlay).toHaveLength(1);
    expect(router.pushed).toHaveLength(0);
  });

  it('falls back to the takeover when the overlay is not allowed', async () => {
    native.overlayGranted = false;
    const path = await deliverInterrupt({
      id: 'e1',
      reward: '',
      stakes: '',
      systemLine: 'Now.',
      questLine: 'A quest.',
    });
    expect(path).toBe('route');
    expect(router.pushed).toHaveLength(1);
  });

  it('falls back to the takeover when the overlay refuses', async () => {
    native.shown = false;
    const path = await deliverInterrupt({
      id: 'e1',
      reward: '',
      stakes: '',
      systemLine: 'Now.',
      questLine: 'A quest.',
    });
    expect(path).toBe('route');
  });

  it('still takes over when the notification is refused', async () => {
    // The notification is a nudge. The takeover is the delivery.
    native.overlayGranted = false;
    notifications.fail = true;
    const path = await deliverInterrupt({
      id: 'e1',
      reward: '',
      stakes: '',
      systemLine: 'Now.',
      questLine: 'A quest.',
    });
    expect(path).toBe('route');
    expect(router.pushed).toHaveLength(1);
  });

  it('carries the interrupt id into the takeover', async () => {
    native.overlayGranted = false;
    await deliverInterrupt({
      id: 'e1',
      reward: '',
      stakes: '',
      systemLine: 'Now.',
      questLine: 'A quest.',
    });
    expect(router.pushed[0]).toEqual({
      pathname: '/interrupt',
      params: { interruptId: 'e1' },
    });
  });

  it('takes over when the overlay never answers', async () => {
    // The overlay is the strongest path, and it talks to the device. A
    // bridge that does not answer must not swallow the interrupt: the
    // takeover is the delivery.
    native.hang = true;
    vi.useFakeTimers();
    try {
      const delivery = deliverInterrupt({
        id: 'e1',
        reward: '',
        stakes: '',
        systemLine: 'Now.',
        questLine: 'A quest.',
      });
      await vi.advanceTimersByTimeAsync(5000);
      expect(await delivery).toBe('route');
      expect(router.pushed).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('takes over when the notification never answers', async () => {
    // The notification is a nudge that rides along with the takeover. A
    // notice that is late is not a notice, and the takeover must not wait
    // for one.
    native.overlayGranted = false;
    notifications.hang = true;
    vi.useFakeTimers();
    try {
      const delivery = deliverInterrupt({
        id: 'e1',
        reward: '',
        stakes: '',
        systemLine: 'Now.',
        questLine: 'A quest.',
      });
      await vi.advanceTimersByTimeAsync(5000);
      expect(await delivery).toBe('route');
      expect(router.pushed).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
