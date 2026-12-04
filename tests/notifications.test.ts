/**
 * THE SYSTEM — the notices.
 *
 * Source of truth: docs/plan.md 5.4 (the uncompleted-day notification), 7.3
 * (interrupt delivery), 4 (the plan reveal at morning) and 16.1 (the exact
 * alarm).
 *
 * A notice is a nudge back into the app. It never carries required
 * information on its own, and on a locked screen it says nothing at all:
 * the channels are private.
 *
 * The module keeps one configuration for the life of the app, so every test
 * loads it fresh: a channel that was set up by the previous test would
 * otherwise make this one look empty.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const expo = vi.hoisted(() => ({
  channels: [] as Array<{ id: string; channel: Record<string, unknown> }>,
  scheduled: [] as Array<Record<string, unknown>>,
  cancelled: [] as string[],
  permissions: { granted: true, status: 'granted' },
  exactAlarm: { granted: true },
  handlers: [] as unknown[],
  responses: [] as Array<{ data: unknown }>,
  listeners: [] as Array<(response: { notification: { request: { content: { data: unknown } } } }) => void>,
  lastResponse: undefined as { data: unknown } | undefined,
  cleared: 0,
  failChannel: false,
}));

vi.mock('expo-notifications', () => ({
  AndroidNotificationVisibility: { PRIVATE: 'private', PUBLIC: 'public', SECRET: 'secret' },
  AndroidImportance: { DEFAULT: 'default', HIGH: 'high', LOW: 'low' },
  SchedulableTriggerInputTypes: { DAILY: 'daily', TIME_INTERVAL: 'timeInterval' },
  setNotificationChannelAsync: vi.fn(async (id: string, channel: Record<string, unknown>) => {
    if (expo.failChannel) throw new Error('the device refused the channel');
    expo.channels.push({ id, channel });
  }),
  setNotificationHandler: vi.fn((handler: unknown) => {
    expo.handlers.push(handler);
  }),
  getPermissionsAsync: vi.fn(async () => expo.permissions),
  requestPermissionsAsync: vi.fn(async () => expo.permissions),
  getExactAlarmPermissionsAsync: vi.fn(async () => expo.exactAlarm),
  requestExactAlarmPermissionsAsync: vi.fn(async () => expo.exactAlarm),
  scheduleNotificationAsync: vi.fn(async (request: Record<string, unknown>) => {
    expo.scheduled.push(request);
    return 'id';
  }),
  getAllScheduledNotificationsAsync: vi.fn(async () =>
    expo.scheduled.map((request, index) => ({
      identifier: `n${index}`,
      content: { data: (request.content as { data?: unknown })?.data },
    })),
  ),
  cancelScheduledNotificationAsync: vi.fn(async (identifier: string) => {
    expo.cancelled.push(identifier);
  }),
  cancelAllScheduledNotificationsAsync: vi.fn(async () => {
    expo.cancelled.push('*');
  }),
  addNotificationResponseReceivedListener: vi.fn(
    (listener: (response: { notification: { request: { content: { data: unknown } } } }) => void) => {
      expo.listeners.push(listener);
      return { remove: () => undefined };
    },
  ),
  getLastNotificationResponseAsync: vi.fn(async () =>
    expo.lastResponse
      ? { notification: { request: { content: { data: expo.lastResponse.data } } } }
      : null,
  ),
  clearLastNotificationResponseAsync: vi.fn(async () => {
    expo.cleared += 1;
  }),
}));

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));

type Notices = typeof import('../src/services/notifications');

async function load(): Promise<Notices> {
  vi.resetModules();
  return await import('../src/services/notifications');
}

beforeEach(() => {
  expo.channels.length = 0;
  expo.scheduled.length = 0;
  expo.cancelled.length = 0;
  expo.handlers.length = 0;
  expo.responses.length = 0;
  expo.listeners.length = 0;
  expo.lastResponse = undefined;
  expo.cleared = 0;
  expo.failChannel = false;
  expo.permissions = { granted: true, status: 'granted' };
  expo.exactAlarm = { granted: true };
});

/** A tap on a notice, the way the platform delivers it. */
function tap(data: unknown): void {
  const response = { notification: { request: { content: { data } } } };
  for (const listener of expo.listeners) listener(response);
}

describe('the channels', () => {
  it('are set up once', async () => {
    const notices = await load();
    await notices.configureNotifications();
    await notices.configureNotifications();
    const ids = expo.channels.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('are private', async () => {
    // An interrupt carries a line about what the user was doing. On a
    // locked screen that is not the user's business alone.
    const notices = await load();
    await notices.configureNotifications();
    expect(expo.channels.length).toBeGreaterThan(0);
    for (const entry of expo.channels) {
      expect(entry.channel.lockscreenVisibility).toBe('private');
    }
  });

  it('are the three the app uses', async () => {
    const notices = await load();
    await notices.configureNotifications();
    const ids = expo.channels.map((entry) => entry.id).sort();
    expect(ids).toEqual(
      [notices.CHANNEL_INTERRUPT, notices.CHANNEL_REMINDER, notices.CHANNEL_SYSTEM].sort(),
    );
  });

  it('give the interrupts their own importance', async () => {
    // The interrupt is the takeover; the reminders are not.
    const notices = await load();
    await notices.configureNotifications();
    const interrupt = expo.channels.find((entry) => entry.id === notices.CHANNEL_INTERRUPT);
    expect(interrupt?.channel.importance).toBe('high');
  });

  it('never let the notice play a sound of its own', async () => {
    // The haptics and the sound are the app's business; a notification
    // channel that plays its own is a second sound on top of it.
    const notices = await load();
    await notices.configureNotifications();
    const handler = expo.handlers[0] as { handleNotification: () => Promise<Record<string, unknown>> };
    const result = await handler.handleNotification();
    expect(result.shouldPlaySound).toBe(false);
    expect(result.shouldSetBadge).toBe(false);
    expect(result.shouldShowBanner).toBe(true);
  });

  it('are tried again when the device refused them', async () => {
    // A device that refused the channels would keep refusing to show the
    // interrupts, and a remembered failure would make the refusal permanent.
    const notices = await load();
    expo.failChannel = true;
    await expect(notices.configureNotifications()).rejects.toThrow();
    expo.failChannel = false;
    await notices.configureNotifications();
    expect(expo.channels.length).toBeGreaterThan(0);
  });
});

describe('the notice permission', () => {
  it('is not asked for again when it is already granted', async () => {
    const notices = await load();
    expect(await notices.requestNotificationPermission()).toBe(true);
  });

  it('says no when the user says no', async () => {
    const notices = await load();
    expo.permissions = { granted: false, status: 'denied' };
    expect(await notices.requestNotificationPermission()).toBe(false);
  });
});

describe('the exact alarm', () => {
  it('reports what the device granted', async () => {
    const notices = await load();
    expect(await notices.exactAlarmGranted()).toBe(true);
    expo.exactAlarm = { granted: false };
    expect(await notices.exactAlarmGranted()).toBe(false);
  });

  it('asks for it and reports the answer', async () => {
    const notices = await load();
    expect(await notices.requestExactAlarmPermission()).toBe(true);
    expo.exactAlarm = { granted: false };
    expect(await notices.requestExactAlarmPermission()).toBe(false);
  });
});

describe('the morning notice', () => {
  it('fires at the wake time, every day', async () => {
    const notices = await load();
    await notices.schedulePlanNotice('06:30');
    const request = expo.scheduled[0] as {
      trigger: { hour: number; minute: number; type: string; channelId: string };
      content: { title: string; data: Record<string, unknown> };
    };
    expect(request.trigger.hour).toBe(6);
    expect(request.trigger.minute).toBe(30);
    expect(request.trigger.type).toBe('daily');
    expect(request.trigger.channelId).toBe(notices.CHANNEL_SYSTEM);
    expect(request.content.data.destination).toBe('/today');
  });

  it('is taken back when there is no plan to announce', async () => {
    const notices = await load();
    await notices.schedulePlanNotice('06:30');
    const scheduled = expo.scheduled.length;
    await notices.cancelPlanNotice();
    expect(expo.cancelled.length).toBeGreaterThan(0);
    // Nothing new was scheduled: the notice was withdrawn, not replaced.
    expect(expo.scheduled).toHaveLength(scheduled);
  });
});

describe('the uncompleted-day notice', () => {
  it('fires at the close time and opens the closing screen', async () => {
    const notices = await load();
    await notices.scheduleUncompletedDayNotice('22:00');
    const request = expo.scheduled[0] as {
      trigger: { hour: number; minute: number };
      content: { data: Record<string, unknown> };
    };
    expect(request.trigger.hour).toBe(22);
    expect(request.trigger.minute).toBe(0);
    expect(request.content.data.destination).toBe('/complete-day');
  });

  it('is taken back when the day is sealed', async () => {
    const notices = await load();
    await notices.scheduleUncompletedDayNotice('22:00');
    expo.cancelled.length = 0;
    await notices.cancelUncompletedDayNotice();
    expect(expo.cancelled.length).toBeGreaterThan(0);
  });
});

describe('the interrupt notice', () => {
  it('carries the line, the quest and the id', async () => {
    const notices = await load();
    await notices.notifyInterrupt({
      systemLine: 'You have been scrolling for 47 minutes.',
      questLine: 'Twenty squats.',
      reward: '40 xp',
      stakes: '10 xp',
      interruptId: 'e1',
    });
    const request = expo.scheduled[0] as {
      content: { title: string; body: string; data: Record<string, unknown> };
      trigger: { channelId: string };
    };
    expect(request.content.title).toBe('You have been scrolling for 47 minutes.');
    expect(request.content.body).toBe('Twenty squats.');
    expect(request.content.data.interruptId).toBe('e1');
    expect(request.trigger.channelId).toBe(notices.CHANNEL_INTERRUPT);
  });
});

describe('the small confirmation', () => {
  it('says what happened', async () => {
    const notices = await load();
    await notices.notifyPlanReady('Tomorrow is written.');
    const request = expo.scheduled[0] as { content: { body: string } };
    expect(request.content.body).toBe('Tomorrow is written.');
  });
});

describe('a tapped notice', () => {
  it('takes the user to the screen it names', async () => {
    const notices = await load();
    const seen: unknown[] = [];
    notices.subscribeToNotificationResponses((target) => seen.push(target));
    tap({ destination: '/today', at: 5 });
    expect(seen).toEqual([{ destination: '/today', at: 5 }]);
  });

  it('escapes the interrupt id into the query', async () => {
    // The id is model-written. It goes into a URL as a query value, so it
    // has to be escaped or a second id can smuggle in another route.
    const notices = await load();
    const seen: Array<{ destination: string }> = [];
    notices.subscribeToNotificationResponses((target) => seen.push(target));
    tap({ destination: '/interrupt', interruptId: 'a b&c=/x' });
    expect(seen[0]?.destination).toBe('/interrupt?interruptId=a%20b%26c%3D%2Fx');
  });

  it('ignores a notice that names nowhere', async () => {
    const notices = await load();
    const seen: unknown[] = [];
    notices.subscribeToNotificationResponses((target) => seen.push(target));
    tap({ nothing: true });
    tap('not an object');
    expect(seen).toHaveLength(0);
  });

  it('clears the stored tap once it has been handled', async () => {
    const notices = await load();
    notices.subscribeToNotificationResponses(() => undefined);
    tap({ destination: '/today' });
    expect(expo.cleared).toBe(1);
  });
});

describe('the notice that started the app', () => {
  it('is acted on once', async () => {
    const notices = await load();
    expo.lastResponse = { data: { destination: '/today' } };
    const target = await notices.takeLastNotificationTarget();
    expect(target?.destination).toBe('/today');
    // The stored copy goes with it, so the app does not open on the same
    // screen every time it is launched.
    expect(expo.cleared).toBe(1);
  });

  it('is nothing when there was no tap', async () => {
    const notices = await load();
    expect(await notices.takeLastNotificationTarget()).toBeUndefined();
  });
});

describe('taking every notice back', () => {
  it('cancels all of them', async () => {
    const notices = await load();
    await notices.cancelAll();
    expect(expo.cancelled).toContain('*');
  });
});
