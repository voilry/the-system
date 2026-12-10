/**
 * THE SYSTEM — view selectors.
 *
 * Pure functions that turn the world state into what a screen needs. Keeping
 * them here means the copy rules of docs/design.md section 16 are enforced in
 * one place and can be tested.
 */

import { DAY_RULES } from '../engine/budgets';
import { countNoun } from '../engine/copy';
import { overrideRules } from '../engine/overrides';
import { isQuestDone, isQuestFailed } from '../engine/stateMachines';
import { addDaysKey, dateKey, nextDayKey, remainingMinutes } from '../engine/timers';
import type { InterruptRuntime, Plan, Quest } from '../engine/types';
import {
  activePlan,
  bossFloorId,
  dayQuests,
  isFloorLocked,
  planQuests,
  type WorldState,
} from '../engine/world';
import { dayShapeLine } from './lines';
import { missingWorldLine, type WorldReadStatus } from './hydration';
import type { CoreLook } from '../theme/motion';

export type SpaceAction = 'begin' | 'resume' | 'close' | 'reload' | 'none';

export interface SpaceView {
  /** The System line. Ten words or fewer. */
  line: string;
  coreState: CoreLook;
  action: SpaceAction;
  actionLabel: string;
  questId?: string;
  /** One quiet extra only: the streak or the day number. */
  caption?: string;
}

/**
 * The plan that belongs to today.
 *
 * A closed day and a plan written for tomorrow are both not today's plan.
 * The Space must never show tomorrow's floors as if they were today's.
 * A plan that was written ahead of time waits for its date: until the day
 * arrives it is not live, so it is not today's plan either.
 */
export function currentPlan(state: WorldState, now: number): Plan | undefined {
  const key = dateKey(new Date(now));
  const today = state.plans[key];
  if (today && isLivePlan(today)) return today;
  const active = activePlan(state);
  if (active && active.date === key && isLivePlan(active)) return active;
  return undefined;
}

/** A plan is live once code has put it on the stage. */
export function isLivePlan(plan: Plan): boolean {
  return plan.state === 'active' || plan.state === 'amended';
}

/**
 * The plan the user is about to live: tomorrow's, when it is written. The
 * plan reveal shows this one.
 *
 * A closed plan is history, not the next thing to live, so it is never
 * returned. The reveal falls back to this when it is opened without a date,
 * and a plan from last week is not what the user is about to live.
 */
export function nextPlan(state: WorldState, now: number): Plan | undefined {
  const today = dateKey(new Date(now));
  const tomorrow = addDaysKey(today, 1);
  const written = state.plans[tomorrow];
  // A closed plan is history, not the next thing to live.
  if (written && written.state !== 'closed') return written;
  // The earliest day that is still ahead. The book can hold more than one
  // day, and the last plan in it is not the next one the user lives when
  // the day before it is missing.
  const dates = Object.keys(state.plans).sort();
  for (const key of dates) {
    if (key <= today) continue;
    const plan = state.plans[key];
    if (plan && plan.state !== 'closed') return plan;
  }
  return undefined;
}

/**
 * The plan that holds a sealed event.
 *
 * An interrupt belongs to a day. With a two-day plan book, the newest plan
 * is not necessarily the one that fired it, so the event is looked for in
 * every plan the world holds.
 */
export function planForSealedEvent(state: WorldState, eventId: string): Plan | undefined {
  const dates = Object.keys(state.plans).sort();
  for (const date of dates) {
    const plan = state.plans[date];
    if (plan?.sealed.some((event) => event.id === eventId)) return plan;
  }
  return undefined;
}

/**
 * The plan the Plan reveal shows.
 *
 * The reveal plays twice in the life of a plan: at the close of the night
 * before, when the plan has just been written, and in the morning, when it
 * goes live. At the close the plan on show is the one that was just written
 * — tomorrow's. In the morning it is today's.
 */
export function revealPlan(state: WorldState, now: number): Plan | undefined {
  const key = dateKey(new Date(now));
  const today = state.plans[key];
  if (today && (today.state === 'validated' || isLivePlan(today))) return today;
  return nextPlan(state, now);
}

/**
 * The day the last close settled.
 *
 * The close seals a day. The reveal that follows shows the plan for the
 * day after it.
 */
export function lastClosedDate(state: WorldState): string | undefined {
  const dates = Object.keys(state.days)
    .filter((date) => state.days[date]?.state === 'closed')
    .sort();
  return dates[dates.length - 1];
}

/**
 * The plan the Plan reveal shows in the morning: the day that has just
 * gone live.
 *
 * design.md 15.7 — the reveal waits for morning when the setting says so,
 * and it plays for the day the user is about to live.
 */
export function morningRevealPlan(state: WorldState, now: number): Plan | undefined {
  const today = state.plans[dateKey(new Date(now))];
  return today && isLivePlan(today) ? today : undefined;
}

/**
 * The plan the Plan reveal shows at the close: the plan for the day after
 * the day that was closed.
 *
 * One close, one reveal. A plan that has already been shown is never shown
 * again, and the plan for the day after it is not shown at the same close:
 * that one waits for its own close.
 */
export function closeRevealPlan(state: WorldState, now: number): Plan | undefined {
  const closed = lastClosedDate(state);
  if (!closed) return undefined;
  const next = nextDayKey(closed, dateKey(new Date(now)));
  const plan = state.plans[next];
  if (!plan || plan.revealShownAt !== undefined) return undefined;
  return plan;
}

/**
 * True before the user's wake time.
 *
 * The morning setting holds the day until the user is there for it. The
 * day opens at the wake time, not at whatever hour the phone woke up.
 */
export function beforeWakeTime(state: WorldState, now: number): boolean {
  const local = new Date(now);
  const minutes = local.getHours() * 60 + local.getMinutes();
  return minutes < morningMinutes(state);
}

/**
 * Should the plan wait in the book instead of going on the stage?
 *
 * A plan for a later day always waits: the day opens when it arrives. A
 * plan for today waits too when the reveal is held for the morning and the
 * user has not woken up yet — the day opens when the user is there for it.
 *
 * The rule is a question about the world's state, so it lives with the
 * other selectors and not in the store that acts on the answer.
 */
export function planWaits(state: WorldState, date: string, now: number): boolean {
  const today = dateKey(new Date(now));
  if (date > today) return true;
  if (date < today) return false;
  return state.settings.revealPlanAt === 'morning' && beforeWakeTime(state, now);
}

/**
 * The last day the user actually opened and has not closed yet. The return
 * flow closes this one day and leaves the missed days behind.
 */
export function lastOpenDate(state: WorldState): string | undefined {
  const dates = Object.keys(state.days)
    .filter((date) => {
      const day = state.days[date];
      return day?.openedAt !== undefined && day.state !== 'closed';
    })
    .sort();
  return dates[dates.length - 1];
}

/**
 * A day that was opened before today and never closed.
 *
 * Today is not stale: it is the day in progress. A day from before is the
 * one the return flow has to settle first. Until it is closed, the new
 * day's plan waits, so the two days never share a quest runtime.
 */
export function staleOpenDate(state: WorldState, now: number): string | undefined {
  const today = dateKey(new Date(now));
  const dates = Object.keys(state.days)
    .filter((date) => {
      if (date >= today) return false;
      const day = state.days[date];
      return day?.openedAt !== undefined && day.state !== 'closed';
    })
    .sort();
  return dates[dates.length - 1];
}

/** The day is ready to close at the Complete Day time, or when every quest is settled. */
export function isReadyToClose(state: WorldState, plan: Plan | undefined, now: number): boolean {
  if (!plan) return false;
  const local = new Date(now);
  const minutes = local.getHours() * 60 + local.getMinutes();
  const [hours, mins] = state.settings.completeDayTime.split(':');
  const closeMinutes = Number(hours) * 60 + Number(mins);
  if (minutes >= closeMinutes) return true;

  const quests = dayQuests(state, plan);
  if (quests.length === 0) return false;
  return quests.every((quest) => {
    const runtime = state.questRuntimes[quest.id];
    if (!runtime) return false;
    return isQuestDone(runtime.state) || isQuestFailed(runtime.state);
  });
}

/**
 * The Space.
 *
 * The screen has one answer: one line, one Core shape and one action. The
 * status of the read of the world is part of that answer: a world the app
 * could not read is not a day with nothing in it, and the Space says so and
 * offers the one thing that can be done about it.
 *
 * The planning flag is the app's own: a call in flight is true only while
 * this process is alive, so it is passed in and not read out of the world.
 */
export function spaceView(
  state: WorldState,
  now: number,
  status: WorldReadStatus = 'ok',
  planning = false,
): SpaceView {
  const missing = missingWorldLine(status);
  if (missing) {
    return {
      line: missing,
      coreState: 'idle',
      action: 'reload',
      actionLabel: 'Try again',
    };
  }

  const plan = currentPlan(state, now);
  // One answer for the whole screen: the quest the Space opens. A sealed
  // quest that was revealed counts — an interrupt the user accepted is a
  // quest like any other.
  const focus = focusQuest(state, now);
  const focusState = focus ? state.questRuntimes[focus.id]?.state : undefined;
  const running = focusState === 'in-progress' ? focus : undefined;

  const caption = state.economy.streak > 0 ? `${countNoun(state.economy.streak, 'day')} in a row` : undefined;
  const override = overrideRules(state.settings.override);
  // The reveal is held for the morning. The day has a plan in the book, but
  // the plan is not live yet, so the Space has to say that it is waiting
  // instead of saying that nothing is scheduled.
  //
  // The clock is read through `beforeWakeTime`: the wake time is a number of
  // minutes since midnight, and `now` is a timestamp. Comparing the two
  // directly was always false, so the Space never knew it was waiting.
  const awaitingReveal = Boolean(
    state.settings.revealPlanAt === 'morning' &&
      !plan &&
      state.plans[dateKey(new Date(now))] !== undefined &&
      beforeWakeTime(state, now),
  );

  // While an override is on, the System says why it is holding back. The
  // streak gives way to the override: one quiet extra, never two.
  const overrideCaption = state.settings.override ? override.label : undefined;
  // One rule for the quiet extra, in every state: the override first, the
  // streak second, and never both. The rule used to live in three of the
  // five branches, so a running quest showed the streak while an idle one
  // showed the override.
  const quiet = overrideCaption ?? caption;

  if (running) {
    const runtime = state.questRuntimes[running.id];
    const minutes = runtime ? remainingMinutes(runtime, now, runtime.timerKind ?? running.timer.kind) : 0;
    return {
      line: minutes > 0 ? `${countNoun(minutes, 'minute')} left.` : 'Time is up.',
      coreState: 'quest',
      action: 'resume',
      actionLabel: 'Resume',
      questId: running.id,
      ...(quiet ? { caption: quiet } : {}),
    };
  }

  if (plan && isReadyToClose(state, plan, now)) {
    return {
      line: 'Day is ready to close.',
      coreState: 'close',
      action: 'close',
      actionLabel: 'Close',
      ...(quiet ? { caption: quiet } : {}),
    };
  }

  // A day that was opened and never closed is still open, and the new day's
  // plan waits for it: two live days at once would share one quest table.
  //
  // Without this the Space would say "Nothing scheduled" and offer nothing
  // at all. The user would have no way to settle the day they left open,
  // and the new day would never start. The Core opens into its arch,
  // because the day is waiting to be closed.
  if (!plan) {
    const openDate = lastOpenDate(state);
    if (openDate) {
      return {
        line: 'A day is still open.',
        coreState: 'close',
        action: 'close',
        actionLabel: 'Close',
        ...(quiet ? { caption: quiet } : {}),
      };
    }
  }

  // The quest was accepted and never started. It is the one thing the
  // System is waiting for, so it is the one thing it offers.
  if (focusState === 'accepted' && focus) {
    return {
      line: 'Ready when you are.',
      coreState: 'quest',
      action: 'resume',
      actionLabel: 'Start',
      questId: focus.id,
      ...(quiet ? { caption: quiet } : {}),
    };
  }

  if (plan) {
    const coreState: CoreLook = plan.dayType === 'boss-day' ? 'boss' : plan.dayType === 'rest' ? 'resting' : 'idle';
    return {
      line: state.settings.override ? override.systemLine : dayShapeLine(plan),
      coreState,
      action: focusState === 'offered' && focus ? 'begin' : 'none',
      actionLabel: 'Begin',
      ...(focusState === 'offered' && focus ? { questId: focus.id } : {}),
      ...(quiet ? { caption: quiet } : {}),
    };
  }

  if (planning) {
    return {
      line: 'Planning.',
      coreState: 'planning',
      action: 'none',
      actionLabel: '',
      ...(quiet ? { caption: quiet } : {}),
    };
  }

  if (awaitingReveal) {
    return {
      line: 'The next plan waits for morning.',
      coreState: 'idle',
      action: 'none',
      actionLabel: '',
      ...(quiet ? { caption: quiet } : {}),
    };
  }

  return {
    line: 'Nothing scheduled.',
    coreState: 'resting',
    action: 'none',
    actionLabel: '',
    ...(quiet ? { caption: quiet } : {}),
  };
}

export function morningMinutes(state: WorldState): number {
  const [hours, minutes] = state.settings.wakeTime.split(':');
  return Number(hours) * 60 + Number(minutes);
}

export function eveningMinutes(state: WorldState): number {
  const [hours, minutes] = state.settings.completeDayTime.split(':');
  return Number(hours) * 60 + Number(minutes);
}

export function defaultCloseTime(): string {
  return DAY_RULES.defaultCloseTime;
}

/**
 * Is this quest the boss floor of its dungeon?
 *
 * The engine decides, and the screen asks. A plan may flag the boss floor
 * or may not: when it does not, the last floor of the dungeon is the boss,
 * because that is what the engine will clear the dungeon on. The moment
 * that clears the boss is a bigger moment everywhere (design.md 9), so the
 * two answers cannot disagree.
 */
export function isBossQuest(plan: Plan | undefined, quest: Quest | undefined): boolean {
  if (!plan || !quest) return false;
  if (quest.isBoss) return true;
  const dungeon = plan.dungeons.find((entry) => entry.id === quest.floorId);
  if (!dungeon) return false;
  return bossFloorId(dungeon) === quest.id;
}

/**
 * The interrupt the System should deliver next.
 *
 * One question at a time. While an interrupt the System already asked is
 * still waiting for its answer, the System does not ask another one: a second
 * takeover would replace the first, and the first would never be answered.
 *
 * The delivered set is the app's own memory of what it has already shown.
 * An interrupt that was delivered and is still waiting blocks the next one;
 * an interrupt that was delivered and answered does not.
 */
export function nextInterruptToDeliver(
  interrupts: InterruptRuntime[],
  delivered: ReadonlySet<string>,
): InterruptRuntime | undefined {
  const waiting = interrupts.find(
    (entry) => entry.state === 'shown' && delivered.has(entry.id),
  );
  if (waiting) return undefined;
  return interrupts.find((entry) => entry.state === 'shown' && !delivered.has(entry.id));
}

/** The quest the Space should open. */
export function focusQuest(state: WorldState, now: number): Quest | undefined {
  const plan = currentPlan(state, now);
  if (!plan) return undefined;
  // A sealed quest that was revealed is part of the day, so a running or
  // accepted one is the focus. An offered sealed quest is not: an interrupt
  // has to be accepted on its own screen first.
  const all = dayQuests(state, plan);
  const own = planQuests(plan);
  return (
    all.find((quest) => state.questRuntimes[quest.id]?.state === 'in-progress') ??
    all.find((quest) => state.questRuntimes[quest.id]?.state === 'accepted') ??
    own.find(
      (quest) =>
        state.questRuntimes[quest.id]?.state === 'offered' && !isFloorLocked(state, quest, now),
    )
  );
}
