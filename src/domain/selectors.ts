/**
 * THE SYSTEM — view selectors.
 *
 * Pure functions that turn the world state into what a screen needs. Keeping
 * them here means the copy rules of docs/design.md section 16 are enforced in
 * one place and can be tested.
 */

import { DAY_RULES } from '../engine/budgets';
import { dateKey, remainingMinutes } from '../engine/timers';
import type { Plan, Quest } from '../engine/types';
import {
  activePlan,
  isFloorLocked,
  planQuests,
  type WorldState,
} from '../engine/world';
import type { CoreState } from '../components/core/Core';

export type SpaceAction = 'begin' | 'resume' | 'close' | 'none';

export interface SpaceView {
  /** The System line. Ten words or fewer. */
  line: string;
  coreState: CoreState;
  action: SpaceAction;
  actionLabel: string;
  questId?: string;
  /** One quiet extra only: the streak or the day number. */
  caption?: string;
  /** The plan reveal is waiting for morning. */
  awaitingReveal: boolean;
}

function numberWord(value: number): string {
  if (value <= 0) return 'no';
  if (value === 1) return 'one';
  if (value === 2) return 'two';
  if (value === 3) return 'three';
  if (value === 4) return 'four';
  if (value === 5) return 'five';
  if (value === 6) return 'six';
  return String(value);
}

/**
 * The plan that belongs to today.
 *
 * A closed day and a plan written for tomorrow are both not today's plan.
 * The Space must never show tomorrow's floors as if they were today's.
 */
export function currentPlan(state: WorldState, now: number): Plan | undefined {
  const key = dateKey(new Date(now));
  const today = state.plans[key];
  if (today && today.state !== 'closed') return today;
  const active = activePlan(state);
  if (active && active.date === key && active.state !== 'closed') return active;
  return undefined;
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

/** The day is ready to close at the Complete Day time, or when every quest is settled. */
export function isReadyToClose(state: WorldState, plan: Plan | undefined, now: number): boolean {
  if (!plan) return false;
  const local = new Date(now);
  const minutes = local.getHours() * 60 + local.getMinutes();
  const [hours, mins] = state.settings.completeDayTime.split(':');
  const closeMinutes = Number(hours) * 60 + Number(mins);
  if (minutes >= closeMinutes) return true;

  const quests = planQuests(plan);
  if (quests.length === 0) return false;
  return quests.every((quest) => {
    const runtime = state.questRuntimes[quest.id];
    if (!runtime) return false;
    return (
      runtime.state === 'completed' ||
      runtime.state === 'partial' ||
      runtime.state === 'declined' ||
      runtime.state === 'expired'
    );
  });
}

export function spaceView(state: WorldState, now: number): SpaceView {
  const plan = currentPlan(state, now);
  const quests = plan ? planQuests(plan) : [];
  const running = quests.find((quest) => state.questRuntimes[quest.id]?.state === 'in-progress');
  // The offered quest has to be one the user can actually enter. A floor
  // beyond the current one is locked by the engine, so the Space must not
  // offer it as the way in.
  const offered = quests.find(
    (quest) =>
      state.questRuntimes[quest.id]?.state === 'offered' && !isFloorLocked(state, quest),
  );

  const caption = state.economy.streak > 0 ? `${state.economy.streak} in a row` : undefined;
  const awaitingReveal = Boolean(
    state.settings.revealPlanAt === 'morning' &&
      !plan &&
      state.history.length > 0 &&
      now < morningMinutes(state),
  );

  if (running) {
    const runtime = state.questRuntimes[running.id];
    const minutes = runtime ? remainingMinutes(runtime, now) : 0;
    return {
      line: minutes > 0 ? `${numberWord(minutes)} minutes left.` : 'Time is up.',
      coreState: 'quest',
      action: 'resume',
      actionLabel: 'Resume',
      questId: running.id,
      ...(caption ? { caption } : {}),
      awaitingReveal,
    };
  }

  if (plan && isReadyToClose(state, plan, now)) {
    return {
      line: 'Day is ready to close.',
      coreState: 'close',
      action: 'close',
      actionLabel: 'Close the day',
      ...(caption ? { caption } : {}),
      awaitingReveal,
    };
  }

  if (plan) {
    const floorCount = plan.dungeons[0]?.floors.length ?? quests.length;
    const coreState: CoreState = plan.dayType === 'boss-day' ? 'boss' : plan.dayType === 'rest' ? 'resting' : 'idle';
    return {
      line: `${numberWord(floorCount)} floors today.`,
      coreState,
      action: offered ? 'begin' : 'none',
      actionLabel: 'Begin',
      ...(offered ? { questId: offered.id } : {}),
      ...(caption ? { caption } : {}),
      awaitingReveal,
    };
  }

  if (state.planning) {
    return {
      line: 'Planning.',
      coreState: 'planning',
      action: 'none',
      actionLabel: '',
      ...(caption ? { caption } : {}),
      awaitingReveal,
    };
  }

  if (awaitingReveal) {
    return {
      line: 'The next plan waits for morning.',
      coreState: 'idle',
      action: 'none',
      actionLabel: '',
      ...(caption ? { caption } : {}),
      awaitingReveal,
    };
  }

  return {
    line: 'Nothing scheduled.',
    coreState: 'resting',
    action: 'none',
    actionLabel: '',
    ...(caption ? { caption } : {}),
    awaitingReveal,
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

/** The quest the Space should open. */
export function focusQuest(state: WorldState, now: number): Quest | undefined {
  const plan = currentPlan(state, now);
  if (!plan) return undefined;
  const quests = planQuests(plan);
  return (
    quests.find((quest) => state.questRuntimes[quest.id]?.state === 'in-progress') ??
    quests.find((quest) => state.questRuntimes[quest.id]?.state === 'accepted') ??
    quests.find(
      (quest) =>
        state.questRuntimes[quest.id]?.state === 'offered' && !isFloorLocked(state, quest),
    )
  );
}
