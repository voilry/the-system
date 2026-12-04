/**
 * THE SYSTEM — notifications.
 *
 * Source of truth: docs/plan.md 5.4 (uncompleted-day notification: if a day
 * is left open, the app tells the user and the user has to come back and
 * close it), 7.3 (interrupt delivery) and 4 (the plan reveal at morning).
 *
 * Notifications never carry required information on their own. They are a
 * nudge back into the app.
 */

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { colors } from '../theme/tokens';

export const CHANNEL_SYSTEM = 'system';
export const CHANNEL_INTERRUPT = 'interrupts';
export const CHANNEL_REMINDER = 'reminders';

/**
 * The one configuration, shared by every caller.
 *
 * The channels are set up once. A configuration that failed is not remembered
 * as done: the next call tries again, because a device that refused the
 * channels would keep refusing to show the interrupts, and the flag would
 * have made the refusal permanent.
 *
 * The channels are private. An interrupt carries a line about what the user
 * was doing and the name of the quest — "You have been scrolling for 47
 * minutes" is not a thing to read over someone's shoulder. On a locked
 * screen the notification shows the app's name and nothing else; the text
 * is there when the phone is in the user's hand.
 */
let configuring: Promise<void> | undefined;

async function configureOnce(): Promise<void> {
  if (Platform.OS === 'android') {
    const privateChannel = {
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    };
    await Notifications.setNotificationChannelAsync(CHANNEL_SYSTEM, {
      name: 'The System',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 120, 80, 120],
      // The accent of the app. The channel carries no colour of its own.
      lightColor: colors.ember,
      ...privateChannel,
    });
    await Notifications.setNotificationChannelAsync(CHANNEL_INTERRUPT, {
      name: 'Interrupts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 100, 200],
      lightColor: colors.ember,
      ...privateChannel,
    });
    await Notifications.setNotificationChannelAsync(CHANNEL_REMINDER, {
      name: 'Reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
      ...privateChannel,
    });
  }

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export function configureNotifications(): Promise<void> {
  if (!configuring) {
    configuring = configureOnce().catch((error) => {
      configuring = undefined;
      throw error;
    });
  }
  return configuring;
}

export async function requestNotificationPermission(): Promise<boolean> {
  await configureNotifications();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

/**
 * May the notices be delivered on time?
 *
 * plan.md 16.1 — "WorkManager and exact alarms; design for 'around 6am',
 * not '6:00:00'". The app asks for the permission, because without it
 * Android holds the morning notice back and delivers it when it feels like
 * it. The plan is revealed in the morning: a notice that arrives at noon is
 * a notice that announces nothing.
 *
 * The permission is asked for in the system settings. Android restarts the
 * app when the user revokes it there, and a promise that is never answered
 * is not an answer, so every path here ends in a plain true or false.
 */
export async function exactAlarmGranted(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const status = await Notifications.getExactAlarmPermissionsAsync();
    return status.granted;
  } catch {
    return false;
  }
}

/**
 * Ask for the exact-alarm permission. The system settings open; the answer
 * comes when the user comes back.
 */
export async function requestExactAlarmPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const status = await Notifications.requestExactAlarmPermissionsAsync();
    return status.granted;
  } catch {
    // A device that refuses the question keeps its answer.
    return false;
  }
}

/** Cancel every scheduled notification that carries the given data key. */
async function cancelScheduledWithKey(key: string): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const request of scheduled) {
    const content = request.content.data as Record<string, unknown> | undefined;
    if (content && content.scheduleKey === key) {
      await Notifications.cancelScheduledNotificationAsync(request.identifier);
    }
  }
}

/**
 * The morning notice: the new plan is live. Scheduled once per day at the
 * wake time.
 */
export async function schedulePlanNotice(wakeTime: string): Promise<void> {
  await configureNotifications();
  await cancelScheduledWithKey('plan');
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'The plan is live',
      body: 'Today has floors.',
      data: { destination: '/today', scheduleKey: 'plan' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: Number(wakeTime.split(':')[0]),
      minute: Number(wakeTime.split(':')[1]),
      channelId: CHANNEL_SYSTEM,
    },
  });
}

/**
 * Take the morning notice back.
 *
 * The notice says the plan is live. When there is no plan for the morning it
 * would announce, the notice is a lie and the tap opens an empty day, so it
 * is withdrawn until a plan is written.
 */
export async function cancelPlanNotice(): Promise<void> {
  await configureNotifications();
  await cancelScheduledWithKey('plan');
}

/**
 * The uncompleted-day notice. The day waits for the user; the System only
 * runs when a day gets closed.
 */
export async function scheduleUncompletedDayNotice(closeTime: string): Promise<void> {
  await configureNotifications();
  await cancelScheduledWithKey('reminder');
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'A day is open',
      body: 'Close it when you are ready.',
      data: { destination: '/complete-day', scheduleKey: 'reminder' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: Number(closeTime.split(':')[0]),
      minute: Number(closeTime.split(':')[1]),
      channelId: CHANNEL_REMINDER,
    },
  });
}

/**
 * Take the uncompleted-day notice back.
 *
 * The notice is scheduled for every day, so it has to be withdrawn when the
 * day it was talking about is closed. A notice that fires after the day is
 * sealed tells the user to close a day they already closed.
 */
export async function cancelUncompletedDayNotice(): Promise<void> {
  await configureNotifications();
  await cancelScheduledWithKey('reminder');
}

/** An interrupt that arrives as a high-priority notification. */
export async function notifyInterrupt(payload: {
  systemLine: string;
  questLine: string;
  reward: string;
  stakes: string;
  interruptId: string;
}): Promise<void> {
  await configureNotifications();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: payload.systemLine,
      body: payload.questLine,
      data: {
        destination: '/interrupt',
        interruptId: payload.interruptId,
        at: Date.now(),
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 1,
      channelId: CHANNEL_INTERRUPT,
    },
  });
}

/** A small confirmation, for example that the plan was generated. */
export async function notifyPlanReady(body: string): Promise<void> {
  await configureNotifications();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Tomorrow is written',
      body,
      data: { destination: '/', at: Date.now() },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 1,
      channelId: CHANNEL_SYSTEM,
    },
  });
}

export async function cancelAll(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/** Where a tapped notification wants the user to go. */
export interface NotificationTarget {
  /** The route, with the query it needs. */
  destination: string;
  /** The interrupt the notice points at, when it points at one. */
  interruptId?: string;
  /** When the notification was posted. */
  at?: number;
}

function targetOf(data: unknown): NotificationTarget | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const record = data as Record<string, unknown>;
  const base = typeof record.destination === 'string' ? record.destination : undefined;
  if (!base) return undefined;
  const interruptId = typeof record.interruptId === 'string' ? record.interruptId : undefined;
  // An interrupt without its id opens a dead screen: there is nothing to
  // accept or decline. The id is model-written, so it is escaped before it
  // goes into the query.
  const destination = interruptId
    ? `${base}?interruptId=${encodeURIComponent(interruptId)}`
    : base;
  return {
    destination,
    ...(interruptId ? { interruptId } : {}),
    ...(typeof record.at === 'number' ? { at: record.at } : {}),
  };
}

/**
 * A tapped notification takes the user back into the app at the right
 * place. The destination is set when the notification is scheduled.
 *
 * The response is taken once. The platform keeps the last response until
 * somebody clears it, so a response that was already acted on would be
 * replayed on the next cold start and the app would open on the wrong
 * screen every time.
 */
export function subscribeToNotificationResponses(
  onOpen: (target: NotificationTarget) => void,
): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const target = targetOf(response.notification.request.content.data);
    if (!target) return;
    onOpen(target);
    // The tap is handled. The stored copy goes with it, so it is not acted
    // on a second time when the app is opened again.
    void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
  });
  return () => subscription.remove();
}

/**
 * The tap that started the app.
 *
 * A notification tapped while the app was dead opens the app cold, and the
 * response listener never sees it. The last response is read instead — and
 * cleared, because it is acted on once and only once.
 */
export async function takeLastNotificationTarget(): Promise<NotificationTarget | undefined> {
  try {
    const response = await Notifications.getLastNotificationResponseAsync();
    if (!response) return undefined;
    const target = targetOf(response.notification.request.content.data);
    // The response is cleared whether or not it pointed anywhere: a stored
    // response that is never acted on would open the app on the wrong screen
    // the next time.
    await Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
    return target;
  } catch {
    return undefined;
  }
}
