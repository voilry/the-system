import { describe, expect, it } from 'vitest';

import { CLOSED_PLAN_LIMIT, PLAN_LIMITS, QUESTION_RULES, WORLD_HISTORY_LIMIT } from '../src/engine/budgets';
import { mulberry32, rollMultiplier, xpAtLevel } from '../src/engine/economy';
import { canTransitionQuest } from '../src/engine/stateMachines';
import { addDaysKey } from '../src/engine/timers';
import { activePlan, createWorld, dayQuests, dayRewards, findQuest, partialQuest } from '../src/engine/world';
import type { Plan } from '../src/engine/types';
import {
  acceptQuest,
  activatePlan,
  amendPlan,
  answerQuestion,
  applyWeeklyReview,
  buyMarketItem,
  clearShownUnlock,
  closeDay,
  completeQuest,
  declineInterrupt,
  declineQuest,
  evaluateSealedEvents,
  markMissedDays,
  modeChangeAllowed,
  noteSignal,
  pullGate,
  SIGNAL_LOG_LIMIT,
  setMode,
  lightenDay,
  setOverride,
  skipQuestion,
  startQuest,
  useTwoMinuteVersion,
  wakeTriggerFiring,
} from '../src/engine/world';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();

function start(plan = validPlan()) {
  return activatePlan(createWorld(NOW), plan, NOW);
}

describe('the day loop', () => {
  it('activates a plan and offers its quests', () => {
    const state = start();
    expect(state.days['2026-01-01']?.state).toBe('active');
    expect(state.questRuntimes.f1?.state).toBe('offered');
    expect(state.dungeonRuntimes.d1?.state).toBe('discovered');
  });

  it('closes a day once', () => {
    // The digest is the record the planner and the review read. A second
    // close would write a second digest for the same day, and the day
    // would be counted twice.
    let state = start();
    state = closeDay(state, '2026-01-01', undefined, NOW).state;
    expect(state.history).toHaveLength(1);

    const again = closeDay(state, '2026-01-01', undefined, NOW + 1000);
    expect(again.state).toBe(state);
    expect(again.state.history).toHaveLength(1);
  });

  it('does not open a day that is already live', () => {
    // Going live again would hand the day a fresh set of runtimes and
    // throw away the work the user has already done.
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);

    const again = activatePlan(state, validPlan(), NOW + 1000);
    expect(again).toBe(state);
    expect(again.questRuntimes.f1?.state).toBe('in-progress');
  });

  it('does not open a day that is closed', () => {
    let state = start();
    state = closeDay(state, '2026-01-01', undefined, NOW).state;

    const again = activatePlan(state, validPlan(), NOW + 1000);
    expect(again).toBe(state);
    expect(again.days['2026-01-01']?.state).toBe('closed');
    expect(again.history).toHaveLength(1);
  });

  it('accepts, starts and completes a quest, paying the reward', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    expect(state.questRuntimes.f1?.state).toBe('accepted');
    state = startQuest(state, 'f1', NOW);
    expect(state.questRuntimes.f1?.state).toBe('in-progress');
    state = completeQuest(state, 'f1', NOW, mulberry32(1));
    expect(state.questRuntimes.f1?.state).toBe('completed');
    expect(state.economy.xp).toBeGreaterThan(0);
    expect(state.dungeonRuntimes.d1?.currentFloorIndex).toBe(1);
  });

  it('applies stakes when a quest is declined', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = declineQuest(state, 'f1', NOW);
    expect(state.questRuntimes.f1?.state).toBe('declined');
    expect(state.economy.xp).toBeLessThan(40);
  });

  it('records what the quest actually paid', () => {
    // The written reward is not the paid one: the visible roll multiplies it.
    // The celebration shows the number the purse received.
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    state = completeQuest(state, 'f1', NOW, mulberry32(1));
    const paid = state.questRuntimes.f1?.paid;
    expect(paid).toBeDefined();
    const quest = findQuest(activePlan(state), 'f1');
    expect(paid?.xp).toBe(Math.round((quest?.reward.xp ?? 0) * rollMultiplier(state.questRuntimes.f1?.roll ?? 'normal')));
  });

  it('records half the reward for a partial quest', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    state = partialQuest(state, 'f1', NOW);
    const paid = state.questRuntimes.f1?.paid;
    const quest = findQuest(activePlan(state), 'f1');
    expect(paid?.xp).toBe(Math.round((quest?.reward.xp ?? 0) * 0.5));
    expect(paid?.keys).toBe(quest?.reward.keys);
  });

  it('gives the two-minute version its own clock', () => {
    let state = start();
    state = useTwoMinuteVersion(state, 'f1', NOW);
    expect(state.questRuntimes.f1?.state).toBe('in-progress');
    expect(state.questRuntimes.f1?.usedTwoMinute).toBe(true);
    // Two minutes, not the hour the plan asked for.
    expect(state.questRuntimes.f1?.expiresAt).toBe(NOW + 2 * 60_000);
  });

  it('takes the two-minute version through the same door as every quest', () => {
    let state = start();
    state = useTwoMinuteVersion(state, 'f1', NOW);
    // The quest was never accepted, so the two-minute version accepts it on
    // the way in. The state machine still holds.
    expect(state.questRuntimes.f1?.acceptedAt).toBe(NOW);
    expect(canTransitionQuest('offered', 'in-progress')).toBe(false);
  });

  it('expires unfinished quests at close and does not pay them', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    const result = closeDay(state, '2026-01-01', undefined, NOW);
    expect(result.tally).toEqual({ done: 0, total: 2 });
    expect(result.state.questRuntimes.f1?.state).toBe('expired');
    expect(result.state.days['2026-01-01']?.state).toBe('closed');
  });

  it('counts a day with nothing done as showing up', () => {
    const state = start();
    const result = closeDay(state, '2026-01-01', undefined, NOW);
    expect(result.state.economy.streak).toBe(1);
  });

  it('labels a day that was opened but did nothing', () => {
    const state = start();
    const result = closeDay(state, '2026-01-01', undefined, NOW);
    expect(result.digest.label).toBe('opened, no activity');
  });

  it('labels the day it closes, not the other days in the world', () => {
    // The world holds the runtimes of every day that is still open. A quest
    // left running on another day must not make this day look as if the
    // user had done something in it.
    let state = start();
    state = {
      ...state,
      questRuntimes: {
        ...state.questRuntimes,
        'other-day-quest': {
          questId: 'other-day-quest',
          state: 'in-progress' as const,
          pausedMinutes: 0,
        },
      },
    };
    const result = closeDay(state, '2026-01-01', undefined, NOW);
    expect(result.digest.label).toBe('opened, no activity');
  });

  it('keeps a completed quest in the tally', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = completeQuest(state, 'f1', NOW, mulberry32(3));
    const result = closeDay(state, '2026-01-01', undefined, NOW);
    expect(result.tally.done).toBe(1);
    expect(result.digest.quests.find((quest) => quest.questId === 'f1')?.actual).toBe(1);
  });

  it('puts the real rewards and penalties in the digest', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = completeQuest(state, 'f1', NOW, mulberry32(1));
    const result = closeDay(state, '2026-01-01', undefined, NOW);
    // f1 paid its reward, f2 expired and its stakes applied.
    expect(result.digest.rewards.xp).toBeGreaterThan(0);
    expect(result.digest.rewards.keys).toBe(1);
    expect(result.digest.penalties.xp).toBeGreaterThan(0);
  });

  it('keeps a locked floor locked', () => {
    const state = start();
    // f2 is the second floor, so it cannot be entered before f1 is cleared.
    const accepted = acceptQuest(state, 'f2', NOW);
    expect(accepted.questRuntimes.f2?.state).toBe('offered');
  });

  it('opens the next floor once the first one is cleared', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = completeQuest(state, 'f1', NOW, mulberry32(3));
    const accepted = acceptQuest(state, 'f2', NOW);
    expect(accepted.questRuntimes.f2?.state).toBe('accepted');
  });
});

describe('the return flow', () => {
  it('marks unopened days as missed and applies the penalty', () => {
    let state = start();
    state = { ...state, economy: { ...state.economy, xp: 1000, gold: 500, bankedXp: 880, bankedGold: 500 } };
    const result = markMissedDays(state, '2026-01-04');
    expect(result.missed).toEqual(['2026-01-02', '2026-01-03']);
    expect(result.state.days['2026-01-02']?.state).toBe('missed');
    expect(result.state.economy.streak).toBe(0);
    expect(result.state.missedTally?.dates).toEqual(['2026-01-02', '2026-01-03']);
  });

  it('does not mark a day the user opened as missed', () => {
    const state = start();
    const result = markMissedDays(state, '2026-01-02');
    expect(result.missed).toEqual([]);
  });

  it('a streak shield absorbs a missed day', () => {
    let state = start();
    state = {
      ...state,
      economy: { ...state.economy, xp: 1000, gold: 500, streak: 4, streakShields: 1 },
    };
    const result = markMissedDays(state, '2026-01-04');
    // Two days were missed. The shield took one of them.
    expect(result.shielded).toBe(1);
    expect(result.state.economy.streakShields).toBe(0);
    // One day was not shielded, so the streak still breaks.
    expect(result.state.economy.streak).toBe(0);
  });

  it('a streak shield keeps the streak when it is the only missed day', () => {
    let state = start();
    state = {
      ...state,
      economy: { ...state.economy, xp: 1000, gold: 500, streak: 4, streakShields: 1 },
    };
    const result = markMissedDays(state, '2026-01-03');
    expect(result.shielded).toBe(1);
    expect(result.xpLost).toBe(0);
    expect(result.state.economy.streak).toBe(4);
  });
});

describe('the days that cross', () => {
  it('does not give the streak back when a missed day came later', () => {
    // The app marks the missed days when it opens and the close comes
    // later. The streak follows the days, not the order of the calls: a
    // missed day breaks it, and closing an earlier day cannot undo that.
    const missed = markMissedDays(start(), '2026-01-03');
    expect(missed.state.economy.streak).toBe(0);
    const closed = closeDay(
      missed.state,
      '2026-01-01',
      undefined,
      new Date(2026, 0, 3, 9, 5).getTime(),
    );
    expect(closed.state.economy.streak).toBe(0);
  });

  it('keeps the streak when a shield absorbed the missed day', () => {
    // The shield keeps the streak alive, so the day that was closed still
    // counts.
    let state = start();
    state = {
      ...state,
      economy: { ...state.economy, streak: 4, streakShields: 1 },
    };
    const missed = markMissedDays(state, '2026-01-03');
    expect(missed.shielded).toBe(1);
    expect(missed.state.days['2026-01-02']?.shielded).toBe(true);
    const closed = closeDay(
      missed.state,
      '2026-01-01',
      undefined,
      new Date(2026, 0, 3, 9, 5).getTime(),
    );
    expect(closed.state.economy.streak).toBe(5);
  });

  it('prices a missed day in the week it fell in', () => {
    // plan.md 8 — the weekly cap belongs to the week the loss happened in.
    // The user was away across a week boundary: the days of the first week
    // are charged against that week's room, and the day of the second week
    // against its own.
    const xp = xpAtLevel(25) + 100_000;
    let state = start();
    state = {
      ...state,
      profile: { ...state.profile, mode: 'hard' as const },
      economy: {
        ...state.economy,
        xp,
        gold: 500,
        bankedXp: 100_000,
        bankedGold: 500,
        weekKey: '2026-W01',
      },
      days: {
        '2025-12-31': { date: '2025-12-31', state: 'closed' as const, openedAt: 1, closedAt: 2 },
      },
    };
    const result = markMissedDays(state, '2026-01-06');
    expect(result.missed).toEqual([
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
      '2026-01-04',
      '2026-01-05',
    ]);
    // The week moved to the second one, and only the day of that week was
    // charged against its room. Priced against one week, the last day would
    // have found the room spent and paid nothing.
    expect(result.state.economy.weekKey).toBe('2026-W02');
    expect(result.state.economy.weekXpLost).toBeGreaterThan(0);
    expect(result.state.economy.weekXpLost).toBeLessThan(result.xpLost);
  });

  it('does not let a late loss open the week', () => {
    // The room belongs to the week the user is in. A loss priced late is
    // charged against it and never resets it.
    const xp = xpAtLevel(25) + 100_000;
    let state = start();
    state = {
      ...state,
      profile: { ...state.profile, mode: 'hard' as const },
      economy: {
        ...state.economy,
        xp,
        bankedXp: 100_000,
        weekKey: '2026-W02',
        weekXpLost: 20_000,
      },
      days: {
        '2025-12-31': { date: '2025-12-31', state: 'closed' as const, openedAt: 1, closedAt: 2 },
      },
    };
    const result = markMissedDays(state, '2026-01-03');
    expect(result.xpLost).toBeGreaterThan(0);
    expect(result.state.economy.weekKey).toBe('2026-W02');
    expect(result.state.economy.weekXpLost).toBeGreaterThan(20_000);
  });

  it('does not take on a quest whose deadline has passed', () => {
    // "By 08:00" and it is 23:00: the quest is over. It cannot be taken
    // on, and the user is not charged for a quest they never had the time
    // for. The dungeon is still open at that hour, so the deadline is the
    // only thing that closes the door.
    const plan = validPlan({
      dungeons: [
        {
          ...validPlan().dungeons[0]!,
          window: { start: '06:00', end: '23:59' },
          floors: [
            {
              ...validPlan().dungeons[0]!.floors[0]!,
              timer: { kind: 'finish-by', minutes: 45, deadline: '08:00' },
            },
          ],
        },
      ],
    });
    const state = start(plan);
    const late = new Date(2026, 0, 1, 23, 0).getTime();
    const accepted = acceptQuest(state, 'f1', late);
    expect(accepted.questRuntimes.f1?.state).toBe('expired');
    expect(accepted.economy.gold).toBe(state.economy.gold);
  });

  it('gives the two-minute version its own clock', () => {
    // The smaller quest runs on a window of two awake minutes, so the night
    // still does not count, and the run says which clock it is on.
    const state = start();
    // Early morning: the dungeon's window is open, and the quiet hours have
    // not ended yet, so the two minutes are waited for until the day starts.
    const night = new Date(2026, 0, 1, 6, 30).getTime();
    const smaller = useTwoMinuteVersion(state, 'f1', night);
    const runtime = smaller.questRuntimes.f1;
    expect(runtime?.timerKind).toBe('start-within');
    expect(runtime?.usedTwoMinute).toBe(true);
    // Two minutes of awake time: the night is not time the user can spend.
    expect(new Date(runtime?.expiresAt ?? 0).getHours()).toBe(7);
    expect(new Date(runtime?.expiresAt ?? 0).getMinutes()).toBe(2);
  });

  it('stamps its events with the clock the caller passed', () => {
    // The engine does not read the phone's clock behind the caller's back.
    // An event belongs to the day it happened in, and the caller is the one
    // that knows which day that is.
    const state = start();
    const accepted = acceptQuest(state, 'f1', NOW);
    const signal = accepted.signals[accepted.signals.length - 1];
    expect(signal?.type).toBe('quest_accepted');
    expect(signal?.at).toBe(NOW);
  });
});

describe('sealed events', () => {
  it('counts a quest once, even when a sealed quest shares its id', () => {
    // The runtime table is keyed by id, so a sealed quest that shares an id
    // with a quest of the day is the same quest in two places. The day would
    // count it twice in the tally.
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'hidden-quest',
      window: { start: '13:00', end: '14:00' },
      quest: { ...plan.dungeons[0]!.floors[0]!, timer: { kind: 'start-within', minutes: 30 } },
    });
    let state = start(plan);
    state = evaluateSealedEvents(state, {
      now: new Date(2026, 0, 1, 13, 30).getTime(),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    const live = activePlan(state);
    expect(live).toBeDefined();
    const quests = dayQuests(state, live as Plan);
    expect(quests.filter((quest) => quest.id === 'f1')).toHaveLength(1);
  });

  it('fires an interrupt inside its window and applies a cooldown on decline', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      quest: {
        ...plan.dungeons[0]!.floors[0]!,
        id: 'iq1',
        title: 'Stand up',
        target: { value: 20, unit: 'squats' },
        timer: { kind: 'start-within', minutes: 3 },
        reward: { xp: 10, gold: 5, keys: 0 },
        stakes: { xp: 5, gold: 0, keys: 0 },
      },
    });

    let state = start(plan);
    state = evaluateSealedEvents(state, {
      now: new Date(2026, 0, 1, 13, 30).getTime(),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });

    const interrupt = state.interrupts.find((entry) => entry.id === 'i1');
    expect(interrupt?.state).toBe('shown');

    state = declineInterrupt(state, 'i1', new Date(2026, 0, 1, 13, 31).getTime());
    const declined = state.interrupts.find((entry) => entry.id === 'i1');
    expect(declined?.state).toBe('declined');
    expect(declined?.cooldownUntil).toBeGreaterThan(new Date(2026, 0, 1, 13, 31).getTime());
  });

  it('stays quiet during quiet hours', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '23:30', end: '23:59' },
      quest: { ...plan.dungeons[0]!.floors[0]!, id: 'iq1', timer: { kind: 'start-within', minutes: 3 } },
    });
    let state = start(plan);
    state = evaluateSealedEvents(state, {
      now: new Date(2026, 0, 1, 23, 45).getTime(),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('armed');
  });

  it('stays quiet during quiet hours when a rule fires the interrupt', () => {
    // The rule path and the window path have to agree: the night is the
    // night, however the interrupt was woken up.
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '12:00', end: '23:59' },
      quest: { ...plan.dungeons[0]!.floors[0]!, id: 'iq1', timer: { kind: 'start-within', minutes: 3 } },
    });
    plan.contingencies.push({
      id: 'r1',
      condition: { type: 'always' },
      effect: { type: 'fire-interrupt', refId: 'i1' },
    });

    let state = start(plan);
    state = evaluateSealedEvents(state, {
      now: new Date(2026, 0, 1, 23, 45).getTime(),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('armed');
    expect(state.plans['2026-01-01']?.contingencies.find((rule) => rule.id === 'r1')?.fired).toBeUndefined();

    // The same rule in the afternoon still fires.
    state = evaluateSealedEvents(state, {
      now: new Date(2026, 0, 1, 15, 0).getTime(),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('shown');
  });

  it('reveals a question-only event and spends the rule', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'q1',
      kind: 'question',
      window: { start: '09:00', end: '09:30' },
      question: {
        id: 'card-1',
        type: 'single-choice',
        prompt: 'How is the energy today?',
        options: [{ id: 'high', label: 'High' }],
        reason: 'learning: energy',
      },
    });
    plan.contingencies.push({
      id: 'r1',
      condition: { type: 'always' },
      effect: { type: 'reveal', refId: 'q1' },
    });

    let state = start(plan);
    state = evaluateSealedEvents(state, {
      now: new Date(2026, 0, 1, 10, 0).getTime(),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });

    expect(state.questionQueue).toContain('card-1');
    expect(state.plans['2026-01-01']?.contingencies.find((rule) => rule.id === 'r1')?.fired).toBe(true);
  });

  it('delivers both payloads of an event that carries a quest and a question', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'both',
      kind: 'interrupt',
      window: { start: '09:00', end: '09:30' },
      quest: { ...plan.dungeons[0]!.floors[0]!, id: 'hidden-1' },
      question: {
        id: 'card-2',
        type: 'short-text',
        prompt: 'What got in the way?',
        reason: 'learning: blockers',
      },
    });
    plan.contingencies.push({
      id: 'r2',
      condition: { type: 'always' },
      effect: { type: 'reveal', refId: 'both' },
    });

    let state = start(plan);
    state = evaluateSealedEvents(state, {
      now: new Date(2026, 0, 1, 10, 0).getTime(),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });

    expect(state.questRuntimes['hidden-1']?.state).toBe('offered');
    expect(state.questionQueue).toContain('card-2');
  });

  it('does not spend a rule that points at nothing', () => {
    const plan = validPlan();
    plan.contingencies.push({
      id: 'r3',
      condition: { type: 'always' },
      effect: { type: 'reveal', refId: 'missing' },
    });
    let state = start(plan);
    state = evaluateSealedEvents(state, {
      now: new Date(2026, 0, 1, 10, 0).getTime(),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.plans['2026-01-01']?.contingencies.find((rule) => rule.id === 'r3')?.fired).toBeFalsy();
  });
});

describe('question cards', () => {
  it('queues the cards the plan wrote', () => {
    const plan = validPlan();
    plan.questionCards = [
      {
        id: 'c1',
        type: 'single-choice',
        prompt: 'How is the energy?',
        options: [{ id: 'high', label: 'High' }],
        reason: 'learning: energy',
      },
    ];
    const state = start(plan);
    expect(state.questionQueue).toContain('c1');
  });

  it('drains the queue when a card is answered', () => {
    const plan = validPlan();
    plan.questionCards = [
      {
        id: 'c1',
        type: 'single-choice',
        prompt: 'How is the energy?',
        options: [{ id: 'high', label: 'High' }],
        reason: 'learning: energy',
      },
    ];
    let state = start(plan);
    state = answerQuestion(state, 'c1', 'high', NOW);
    expect(state.questionQueue).not.toContain('c1');
    expect(state.questionAnswers[0]?.cardId).toBe('c1');
  });

  it('caps a written answer at the length the question allows', () => {
    // The answer is filed into a file with a budget of its own. A long
    // answer that does not fit the file would be filed nowhere, and the user
    // would never know.
    const plan = validPlan();
    plan.questionCards = [
      { id: 'c1', type: 'short-text', prompt: 'What got in the way?', reason: 'learning: blockers' },
    ];
    let state = start(plan);
    const long = 'x'.repeat(QUESTION_RULES.maxTextLength * 3);
    state = answerQuestion(state, 'c1', long, NOW);
    const filed = state.questionAnswers[0]?.answer;
    expect(typeof filed).toBe('string');
    expect((filed as string).length).toBe(QUESTION_RULES.maxTextLength);
  });

  it('never asks a card the user skipped again', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'q9',
      kind: 'question',
      window: { start: '09:00', end: '09:30' },
      question: { id: 'card-9', type: 'short-text', prompt: 'What got in the way?', reason: 'learning: blockers' },
    });
    plan.contingencies.push({
      id: 'r9',
      condition: { type: 'always' },
      effect: { type: 'reveal', refId: 'q9' },
    });

    let state = start(plan);
    state = skipQuestion(state, 'card-9');
    expect(state.questionQueue).not.toContain('card-9');

    state = evaluateSealedEvents(state, {
      now: new Date(2026, 0, 1, 10, 0).getTime(),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.questionQueue).not.toContain('card-9');
  });

  it('clears the skips when the next plan goes live', () => {
    const plan = validPlan();
    let state = start(plan);
    state = skipQuestion(state, 'card-1');
    expect(state.questionSkips).toContain('card-1');

    const tomorrow = validPlan();
    tomorrow.date = '2026-01-02';
    state = activatePlan(state, tomorrow, NOW);
    expect(state.questionSkips).toEqual([]);
  });

  it('does not skip a card the user already answered', () => {
    // The card is answered. Skipping it afterwards would leave the world
    // holding a card that is answered and skipped, and the memory would
    // file it twice.
    const plan = validPlan();
    plan.questionCards = [
      {
        id: 'c1',
        type: 'single-choice',
        prompt: 'How is the energy?',
        options: [{ id: 'high', label: 'High' }],
        reason: 'learning: energy',
      },
    ];
    let state = start(plan);
    state = answerQuestion(state, 'c1', 'high', NOW);
    state = skipQuestion(state, 'c1');
    expect(state.questionSkips).not.toContain('c1');
    expect(state.questionAnswers).toHaveLength(1);
  });
});

describe('a staged plan going live', () => {
  it('keeps the work of a day that was never closed', () => {
    // The user accepted a quest in the first day and never closed it.
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    expect(state.questRuntimes.f1?.state).toBe('in-progress');

    // The next day goes live. The first day's work must not vanish.
    const tomorrow = validPlan();
    tomorrow.date = '2026-01-02';
    tomorrow.dungeons = [
      { ...tomorrow.dungeons[0]!, id: 'd2', floors: tomorrow.dungeons[0]!.floors.map((floor) => ({ ...floor, id: `t-${floor.id}`, floorId: 'd2' })) },
    ];
    state = activatePlan(state, tomorrow, NOW);

    expect(state.questRuntimes.f1?.state).toBe('in-progress');
    // The new day has its own quests, offered.
    expect(state.questRuntimes['t-f1']?.state).toBe('offered');
  });

  it('drops the settled runtimes of the day before', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    state = completeQuest(state, 'f1', NOW, mulberry32(1));

    const tomorrow = validPlan();
    tomorrow.date = '2026-01-02';
    state = activatePlan(state, tomorrow, NOW);

    // The digest already holds it. The runtime is gone.
    expect(state.questRuntimes.f1).toBeUndefined();
  });
});

describe('the user override', () => {
  function planWithInterrupt(): Plan {
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      quest: { ...plan.dungeons[0]!.floors[0]!, id: 'iq1', timer: { kind: 'start-within', minutes: 3 } },
    });
    plan.contingencies.push({
      id: 'r1',
      condition: { type: 'always' },
      effect: { type: 'fire-interrupt', refId: 'i1' },
    });
    return plan;
  }

  const at = (hour: number, minute = 0) => new Date(2026, 0, 1, hour, minute).getTime();

  it('voids the stakes when the user declines a quest', () => {
    let state = start();
    state = { ...state, economy: { ...state.economy, xp: 1000, gold: 500, bankedXp: 880, bankedGold: 500 } };
    state = setOverride(state, 'sick', NOW);
    const before = state.economy.xp;
    state = declineQuest(state, 'f1', NOW);
    expect(state.economy.xp).toBe(before);
  });

  it('charges the stakes without an override', () => {
    let state = start();
    state = { ...state, economy: { ...state.economy, xp: 1000, gold: 500, bankedXp: 880, bankedGold: 500 } };
    const before = state.economy.xp;
    state = declineQuest(state, 'f1', NOW);
    expect(state.economy.xp).toBeLessThan(before);
  });

  it('voids the stakes of a quest that was never done when the day closes', () => {
    let state = start();
    state = { ...state, economy: { ...state.economy, xp: 1000, gold: 500, bankedXp: 880, bankedGold: 500 } };
    state = setOverride(state, 'sick', NOW);
    const before = state.economy.xp;
    const closed = closeDay(state, '2026-01-01', undefined, NOW);
    expect(closed.state.economy.xp).toBe(before);
    expect(closed.digest.penalties.xp).toBe(0);
  });

  it('holds back the interrupts when the user asks to be left alone', () => {
    let state = start(planWithInterrupt());
    state = setOverride(state, 'leave-me-alone', NOW);
    state = evaluateSealedEvents(state, {
      now: at(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('armed');
  });

  it('holds back the questions when the user is sick', () => {
    const plan = validPlan();
    plan.questionCards = [
      {
        id: 'card-1',
        type: 'single-choice',
        prompt: 'How is the energy?',
        options: [{ id: 'high', label: 'High' }],
        reason: 'learning: energy',
      },
    ];
    let state = start(plan);
    state = setOverride(state, 'sick', NOW);
    expect(state.questionQueue).toEqual([]);
  });

  it('keeps the interrupts for the exams until evening', () => {
    let state = start(planWithInterrupt());
    state = setOverride(state, 'exams', NOW);
    state = evaluateSealedEvents(state, {
      now: at(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('armed');

    state = evaluateSealedEvents(state, {
      now: at(18, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('shown');
  });

  it('lets the interrupt through once the override is lifted', () => {
    let state = start(planWithInterrupt());
    state = setOverride(state, 'leave-me-alone', NOW);
    state = evaluateSealedEvents(state, {
      now: at(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('armed');

    state = setOverride(state, undefined, NOW);
    state = evaluateSealedEvents(state, {
      now: at(13, 35),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('shown');
  });

  it('ends with the day it was set on', () => {
    let state = start();
    state = setOverride(state, 'sick', NOW);
    expect(state.settings.override).toBe('sick');
    const closed = closeDay(state, '2026-01-01', undefined, NOW);
    expect(closed.state.settings.override).toBeUndefined();
  });
});

describe('the day that bends without a model', () => {
  it('makes the live day smaller when the user is sick', () => {
    // plan.md 14.2 — the System respects the override with or without a
    // model behind it. The rules that hold back the stakes and the
    // interrupts are code; the shape of the day is code too.
    const state = start();
    const before = state.plans['2026-01-01']?.dungeons[0]?.floors[0]?.timer.minutes ?? 0;
    const lighter = lightenDay(state, '2026-01-01', 'sick', NOW);
    const after = lighter.plans['2026-01-01']?.dungeons[0]?.floors[0]?.timer.minutes ?? 0;
    expect(after).toBeLessThan(before);
    // The day still holds a dungeon: a day with nothing in it is not a light
    // day, it is a dark one.
    expect(lighter.plans['2026-01-01']?.dungeons[0]?.floors.length).toBeGreaterThanOrEqual(2);
  });

  it('keeps the work the user has already started', () => {
    // The day is rewritten around what is done, not over it: a quest that
    // is already running keeps its own length.
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    const lighter = lightenDay(state, '2026-01-01', 'sick', NOW);
    expect(lighter.questRuntimes.f1?.state).toBe('in-progress');
  });

  it('makes a waiting day smaller before it opens', () => {
    // The day is still in the book. There is nothing live, so the lighter
    // day simply takes its place.
    const plan = validPlan({ date: '2026-01-01' });
    const state = {
      ...createWorld(NOW),
      plans: { '2026-01-01': { ...plan, state: 'validated' as const } },
    };
    const lighter = lightenDay(state, '2026-01-01', 'sick', NOW);
    const floors = lighter.plans['2026-01-01']?.dungeons[0]?.floors ?? [];
    expect(floors.length).toBeGreaterThanOrEqual(2);
    expect((floors[0]?.timer.minutes ?? 0) + (floors[1]?.timer.minutes ?? 0)).toBeLessThan(105);
    expect(lighter.plans['2026-01-01']?.state).toBe('validated');
  });

  it('leaves a day it does not know alone', () => {
    const state = start();
    expect(lightenDay(state, '2026-01-02', 'sick', NOW)).toBe(state);
  });

  it('does not shrink the day twice when the override changes', () => {
    // The scale-down is a ceiling, not a dial. Changing the override from
    // one to another must not shrink the day again: the day is only ever
    // made lighter.
    const state = start();
    const sick = lightenDay(state, '2026-01-01', 'sick', NOW);
    const travel = lightenDay(sick, '2026-01-01', 'travel', NOW);
    const sickFloors = sick.plans['2026-01-01']?.dungeons[0]?.floors ?? [];
    const travelFloors = travel.plans['2026-01-01']?.dungeons[0]?.floors ?? [];
    expect(travelFloors[0]?.timer.minutes).toBe(sickFloors[0]?.timer.minutes);
  });
});

describe('the mid-day wake', () => {
  function planWithWake(): Plan {
    const plan = validPlan();
    plan.wakeTriggers.push({
      id: 'w1',
      reason: 'schedule-change',
      condition: { type: 'time-after', time: '12:00' },
    });
    return plan;
  }

  const at = (hour: number, minute = 0) => new Date(2026, 0, 1, hour, minute).getTime();

  it('fires the trigger when its condition holds', () => {
    const state = start(planWithWake());
    const trigger = wakeTriggerFiring(state, {
      now: at(12, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(trigger?.id).toBe('w1');
  });

  it('does not fire before the condition holds', () => {
    const state = start(planWithWake());
    const trigger = wakeTriggerFiring(state, {
      now: at(9, 0),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(trigger).toBeUndefined();
  });

  it('does not fire again once it has fired', () => {
    let state = start(planWithWake());
    state = { ...state, wakeTriggersFired: ['w1'] };
    const trigger = wakeTriggerFiring(state, {
      now: at(12, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(trigger).toBeUndefined();
  });

  it('does not fire when the wake budget is spent', () => {
    let state = start(planWithWake());
    state = { ...state, midDayWakes: PLAN_LIMITS.maxMidDayWakesPerDay };
    const trigger = wakeTriggerFiring(state, {
      now: at(12, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(trigger).toBeUndefined();
  });

  it('replaces the quests that were never taken up', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);

    const replacement = validPlan();
    replacement.quests = [
      {
        ...replacement.dungeons[0]!.floors[0]!,
        id: 'n1',
        floorId: undefined,
        title: 'Easy walk',
      },
    ];
    replacement.dungeons = [];

    const amended = amendPlan(state, replacement, NOW);
    // The running quest stays exactly where it was.
    expect(amended.questRuntimes.f1?.state).toBe('in-progress');
    // The quest that was never taken comes off the table.
    expect(amended.questRuntimes.f2?.state).toBe('expired');
    // The new quest is on offer.
    expect(amended.questRuntimes.n1?.state).toBe('offered');
    // The plan is amended, not replaced.
    expect(amended.plans['2026-01-01']?.state).toBe('amended');
    expect(amended.midDayWakes).toBe(1);
  });

  it('keeps the settled quests in the plan so the tally stays honest', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    state = completeQuest(state, 'f1', NOW);

    const replacement = validPlan();
    const template = replacement.dungeons[0]!.floors[0]!;
    replacement.dungeons = [];
    replacement.quests = [{ ...template, id: 'n1', floorId: undefined, title: 'Easy walk' }];

    const amended = amendPlan(state, replacement, NOW);
    const plan = amended.plans['2026-01-01'];
    expect(plan?.quests.map((quest) => quest.id)).toContain('f1');
    expect(plan?.quests.map((quest) => quest.id)).toContain('n1');
    expect(amended.questRuntimes.f1?.state).toBe('completed');
  });

  it('refuses the rewrite when the wake budget is spent', () => {
    // The screen asks for a rewrite and the engine decides. A third wake in
    // one day is not a wake: the day would be talking to itself, and the
    // budget is the last word.
    let state = start();
    const replacement = validPlan();
    replacement.dungeons = [];
    replacement.quests = [{ ...validPlan().dungeons[0]!.floors[0]!, id: 'n1', floorId: undefined }];

    state = amendPlan(state, replacement, NOW);
    state = amendPlan(state, replacement, NOW);
    expect(state.midDayWakes).toBe(PLAN_LIMITS.maxMidDayWakesPerDay);

    const third = amendPlan(state, replacement, NOW);
    expect(third).toBe(state);
    expect(third.midDayWakes).toBe(PLAN_LIMITS.maxMidDayWakesPerDay);
  });

  it('never asks a card the user skipped again', () => {
    // The rewrite may bring the same card the day already had. A card the
    // user skipped stays skipped.
    let state = start();
    state = skipQuestion(state, 'card-1');
    expect(state.questionSkips).toContain('card-1');

    const replacement = validPlan();
    replacement.questionCards = [
      {
        id: 'card-1',
        type: 'single-choice',
        prompt: 'How is the energy?',
        options: [{ id: 'high', label: 'High' }],
        reason: 'learning: energy',
      },
    ];

    const amended = amendPlan(state, replacement, NOW);
    expect(amended.questionQueue).not.toContain('card-1');
  });
});

describe('the gate', () => {
  it('pulls an item and files it in the codex', () => {
    let state = start();
    state = { ...state, economy: { ...state.economy, keys: 1 } };
    state = pullGate(state, NOW, mulberry32(7));
    expect(state.lastPull).toBeDefined();
    expect(state.codex.length).toBe(1);
    expect(state.economy.keys).toBe(0);
  });

  it('stamps the win with the time it was won', () => {
    // The engine never reads a clock of its own: the time is passed in, so
    // the codex says when the item was won and the test can say so too.
    let state = start();
    state = { ...state, economy: { ...state.economy, keys: 1 } };
    state = pullGate(state, NOW, mulberry32(7));
    expect(state.codex[0]?.earnedAt).toBe(new Date(NOW).toISOString());
  });

  it('turns a duplicate into shards', () => {
    let state = start();
    state = { ...state, economy: { ...state.economy, keys: 2 } };
    state = pullGate(state, NOW, mulberry32(7));
    const first = state.codex[0]?.id;
    state = pullGate(state, NOW, mulberry32(7));
    expect(state.codex.length).toBe(1);
    expect(state.lastPull?.duplicate).toBe(true);
    expect(state.lastPull?.item.id).toBe(first);
    expect(state.economy.shards).toBeGreaterThan(0);
  });

  it('never spends a key when there is none', () => {
    const state = start();
    const next = pullGate(state, NOW, mulberry32(7));
    expect(next).toBe(state);
  });
});

describe('the market', () => {
  it('sells a streak shield', () => {
    let state = start();
    state = {
      ...state,
      marketStock: [
        {
          id: 'm1',
          name: 'Streak shield',
          type: 'streak-shield',
          price: 100,
          currency: 'gold',
          description: 'Absorbs one missed day.',
          effect: { type: 'shield-missed-day' },
        },
      ],
      economy: { ...state.economy, gold: 500 },
    };
    const result = buyMarketItem(state, 'm1', NOW);
    expect(result.ok).toBe(true);
    expect(result.state.economy.streakShields).toBe(1);
    expect(result.state.economy.gold).toBe(400);
  });

  it('refuses an item the code cannot deliver', () => {
    let state = start();
    state = {
      ...state,
      marketStock: [
        {
          id: 'm2',
          name: 'Dungeon unlock',
          type: 'access-unlock',
          price: 100,
          currency: 'gold',
          description: 'Unlocks a dungeon.',
          effect: { type: 'unlock-dungeon', dungeonId: 'd1' },
        },
      ],
      economy: { ...state.economy, gold: 500 },
    };
    const result = buyMarketItem(state, 'm2', NOW);
    expect(result.ok).toBe(false);
    expect(result.state.economy.gold).toBe(500);
  });

  it('boosts the xp of a quest completed inside the window', () => {
    let state = start();
    state = { ...state, boost: { multiplier: 1.5, until: NOW + 60_000 } };
    state = acceptQuest(state, 'f1', NOW);
    const plain = completeQuest(start(), 'f1', NOW, mulberry32(1));
    state = completeQuest(state, 'f1', NOW, mulberry32(1));
    expect(state.economy.xp).toBeGreaterThan(plain.economy.xp);
  });

  it('lifts the interrupt cooldown by the minutes it says', () => {
    let state = start();
    state = {
      ...state,
      marketStock: [
        {
          id: 'm3',
          name: 'Cooldown lift',
          type: 'cooldown-lift',
          price: 100,
          currency: 'gold',
          description: 'Lifts the cooldown.',
          effect: { type: 'lift-cooldown', minutes: 60 },
        },
      ],
      economy: { ...state.economy, gold: 500 },
      interrupts: [
        {
          id: 'i1',
          state: 'declined',
          cooldownUntil: NOW + 4 * 60 * 60_000,
          questId: 'q1',
          firedAt: NOW,
        },
      ],
    };
    const result = buyMarketItem(state, 'm3', NOW);
    expect(result.ok).toBe(true);
    // An hour is lifted, not the whole cooldown.
    expect(result.state.interrupts[0]?.cooldownUntil).toBe(NOW + 3 * 60 * 60_000);
  });

  it('refuses a reroll for a quest the day does not have, and keeps the coins', () => {
    // The shelf must not sell what the code cannot hand over. The coins are
    // only spent when there is something to deliver.
    let state = start();
    state = {
      ...state,
      marketStock: [
        {
          id: 'm4',
          name: 'Reroll',
          type: 'quest-reroll',
          price: 100,
          currency: 'gold',
          description: 'Swap a quest for its smaller version.',
          effect: { type: 'reroll-quest', questId: 'nothing-here' },
        },
      ],
      economy: { ...state.economy, gold: 500 },
    };
    const result = buyMarketItem(state, 'm4', NOW);
    expect(result.ok).toBe(false);
    expect(result.state.economy.gold).toBe(500);
    expect(result.error).toBeTruthy();
  });

  it('refuses a reroll for a quest that is already finished', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    state = completeQuest(state, 'f1', NOW, mulberry32(1));
    state = {
      ...state,
      marketStock: [
        {
          id: 'm5',
          name: 'Reroll',
          type: 'quest-reroll',
          price: 100,
          currency: 'gold',
          description: 'Swap a quest for its smaller version.',
          effect: { type: 'reroll-quest', questId: 'f1' },
        },
      ],
      economy: { ...state.economy, gold: 500 },
    };
    const result = buyMarketItem(state, 'm5', NOW);
    expect(result.ok).toBe(false);
    expect(result.state.economy.gold).toBe(500);
  });

  it('sells a reroll for a quest that is on the stage', () => {
    let state = start();
    state = {
      ...state,
      marketStock: [
        {
          id: 'm6',
          name: 'Reroll',
          type: 'quest-reroll',
          price: 100,
          currency: 'gold',
          description: 'Swap a quest for its smaller version.',
          effect: { type: 'reroll-quest', questId: 'f1' },
        },
      ],
      economy: { ...state.economy, gold: 500 },
    };
    const result = buyMarketItem(state, 'm6', NOW);
    expect(result.ok).toBe(true);
    expect(result.state.economy.gold).toBe(400);
    // The quest is the smaller one now, and it is on the stage again.
    expect(result.state.questRuntimes.f1?.state).toBe('rerolled');
    expect(result.state.questRuntimes['f1-rerolled']?.state).toBe('offered');
    expect(findQuest(activePlan(result.state), 'f1-rerolled')?.title).toBe(
      findQuest(activePlan(result.state), 'f1-rerolled')?.twoMinute.title,
    );
  });

  it('refuses a rest-day pass for a day that is not in the book', () => {
    let state = start();
    state = {
      ...state,
      marketStock: [
        {
          id: 'm7',
          name: 'Rest day',
          type: 'rest-day-pass',
          price: 100,
          currency: 'gold',
          description: 'Withdraws the unfinished quests.',
          effect: { type: 'rest-day', date: '2026-02-01' },
        },
      ],
      economy: { ...state.economy, gold: 500 },
    };
    const result = buyMarketItem(state, 'm7', NOW);
    expect(result.ok).toBe(false);
    expect(result.state.economy.gold).toBe(500);
  });

  it('withdraws the unfinished quests when a rest day is bought', () => {
    let state = start();
    state = {
      ...state,
      marketStock: [
        {
          id: 'm10',
          name: 'Rest day',
          type: 'rest-day-pass',
          price: 100,
          currency: 'gold',
          description: 'Withdraws the unfinished quests.',
          effect: { type: 'rest-day', date: '2026-01-01' },
        },
      ],
      economy: { ...state.economy, gold: 500 },
    };
    const result = buyMarketItem(state, 'm10', NOW);
    expect(result.ok).toBe(true);
    expect(result.state.plans['2026-01-01']?.dayType).toBe('rest');
    expect(result.state.questRuntimes.f1?.state).toBe('declined');
  });

  it('leaves a finished quest as it is when a rest day is bought', () => {
    // An expired quest is already over. The state machine does not let it
    // become a dodge, and a rest day does not need it to.
    let state = start();
    state = {
      ...state,
      questRuntimes: {
        ...state.questRuntimes,
        f1: { ...state.questRuntimes.f1!, state: 'expired' },
      },
      marketStock: [
        {
          id: 'm11',
          name: 'Rest day',
          type: 'rest-day-pass',
          price: 100,
          currency: 'gold',
          description: 'Withdraws the unfinished quests.',
          effect: { type: 'rest-day', date: '2026-01-01' },
        },
      ],
      economy: { ...state.economy, gold: 500 },
    };
    const result = buyMarketItem(state, 'm11', NOW);
    expect(result.ok).toBe(true);
    expect(result.state.questRuntimes.f1?.state).toBe('expired');
  });

  it('takes the shelf down with the day that stocked it', () => {
    // The market restocks with the next plan. A shelf that stayed on after
    // the close sold yesterday's wares: the coins were taken for a day the
    // user had already lived.
    let state = start();
    state = {
      ...state,
      marketStock: [
        {
          id: 'm12',
          name: 'Streak shield',
          type: 'streak-shield',
          price: 100,
          currency: 'gold',
          description: 'Absorbs one missed day.',
          effect: { type: 'shield-missed-day' },
        },
      ],
      economy: { ...state.economy, gold: 500 },
    };
    state = closeDay(state, '2026-01-01', undefined, NOW).state;
    expect(state.marketStock).toEqual([]);
    // The coins are still the user's.
    expect(state.economy.gold).toBe(500);
  });

  it('refuses a pass for a day that is already over', () => {
    // The pass rests a day. A day that has closed cannot be rested, so the
    // coins would be taken for nothing. The guard is about the day, not
    // about the shelf: the pass is put back on the shelf to be tried.
    let state = start();
    state = closeDay(state, '2026-01-01', undefined, NOW).state;
    const closed = {
      ...state,
      marketStock: [
        {
          id: 'm13',
          name: 'Rest day',
          type: 'rest-day-pass' as const,
          price: 100,
          currency: 'gold' as const,
          description: 'Withdraws the unfinished quests.',
          effect: { type: 'rest-day' as const, date: '2026-01-01' },
        },
      ],
      economy: { ...state.economy, gold: 500 },
    };
    const result = buyMarketItem(closed, 'm13', NOW + 1000);
    expect(result.ok).toBe(false);
    expect(result.state.economy.gold).toBe(500);
    expect(result.error).toBeTruthy();
  });

  it('shows what the boost paid in the day total', () => {
    // The ceremony and the digest show the day total. A bought boost
    // changes the xp a quest pays, and the total has to be the number the
    // purse received.
    let state = start();
    state = { ...state, boost: { multiplier: 1.5, until: NOW + 60_000 } };
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    state = completeQuest(state, 'f1', NOW, mulberry32(1));
    const paid = state.questRuntimes.f1?.paid;
    const plan = activePlan(state);
    const quests = plan ? dayQuests(state, plan) : [];
    const rewards = dayRewards(quests, state.questRuntimes);
    expect(rewards.xp).toBe(paid?.xp);
    expect(rewards.gold).toBe(paid?.gold);
    expect(rewards.keys).toBe(paid?.keys);
  });

  it('does not sell the same item twice', () => {
    // The shelf is a shelf, not a catalogue. An item that has been bought is
    // gone, and the coins are never taken for the same thing twice.
    let state = start();
    state = {
      ...state,
      marketStock: [
        {
          id: 'm8',
          name: 'Streak shield',
          type: 'streak-shield',
          price: 100,
          currency: 'gold',
          description: 'Absorbs one missed day.',
          effect: { type: 'shield-missed-day' },
        },
      ],
      economy: { ...state.economy, gold: 500 },
    };
    const first = buyMarketItem(state, 'm8', NOW);
    expect(first.ok).toBe(true);
    expect(first.state.economy.gold).toBe(400);
    expect(first.state.marketStock[0]?.sold).toBe(true);

    const second = buyMarketItem(first.state, 'm8', NOW);
    expect(second.ok).toBe(false);
    // The second attempt took nothing.
    expect(second.state.economy.gold).toBe(400);
    expect(second.state.economy.streakShields).toBe(1);
  });

  it('refuses a cooldown lift when nothing is cooling down', () => {
    // A lift that has nothing to lift hands over nothing. The coins stay in
    // the purse, and the item stays on the shelf for later.
    let state = start();
    state = {
      ...state,
      marketStock: [
        {
          id: 'm9',
          name: 'Cooldown lift',
          type: 'cooldown-lift',
          price: 100,
          currency: 'gold',
          description: 'Lifts the cooldown.',
          effect: { type: 'lift-cooldown', minutes: 60 },
        },
      ],
      economy: { ...state.economy, gold: 500 },
    };
    const result = buyMarketItem(state, 'm9', NOW);
    expect(result.ok).toBe(false);
    expect(result.state.economy.gold).toBe(500);
    expect(result.error).toBeTruthy();
  });

  it('refuses a shard exchange when the Gate holds nothing rare', () => {
    // The exchange promises a rare-or-better collectible. A pool of commons
    // cannot keep that promise, so the shards stay where they are.
    let state = start();
    state = {
      ...state,
      gatePool: [
        {
          id: 'set1:common',
          name: 'Court cloth',
          description: 'Worn by the first dawn.',
          rarity: 'common',
          glyph: 'space',
        },
      ],
      marketStock: [
        {
          id: 'm10',
          name: 'Shard exchange',
          type: 'shard-exchange',
          price: 100,
          currency: 'shards',
          description: 'Trades shards for one rare or better collectible.',
        },
      ],
      economy: { ...state.economy, shards: 500 },
    };
    const result = buyMarketItem(state, 'm10', NOW);
    expect(result.ok).toBe(false);
    expect(result.state.economy.shards).toBe(500);
  });

  it('keeps a bought item bought when the day is rewritten', () => {
    // A mid-day rewrite brings a new stock. The item the user already paid
    // for does not come back onto the shelf.
    let state = start();
    state = {
      ...state,
      marketStock: [
        {
          id: 'm11',
          name: 'Streak shield',
          type: 'streak-shield',
          price: 100,
          currency: 'gold',
          description: 'Absorbs one missed day.',
          effect: { type: 'shield-missed-day' },
        },
      ],
      economy: { ...state.economy, gold: 500 },
    };
    const bought = buyMarketItem(state, 'm11', NOW);

    const rewritten = validPlan({ date: '2026-01-01' });
    rewritten.marketStock = [
      {
        id: 'm11',
        name: 'Streak shield',
        type: 'streak-shield',
        price: 100,
        currency: 'gold',
        description: 'Absorbs one missed day.',
        effect: { type: 'shield-missed-day' },
      },
    ];
    const after = amendPlan(bought.state, rewritten, NOW);
    expect(after.marketStock[0]?.sold).toBe(true);
  });

  it('adds the minutes of a second boost instead of replacing the first', () => {
    // The coins are not taken for a boost the user cannot feel. The first
    // boost had an hour left; after the second it has two.
    const boost = (id: string) => ({
      id,
      name: 'Xp boost',
      type: 'xp-boost' as const,
      price: 100,
      currency: 'gold' as const,
      description: 'Multiplies the xp.',
      effect: { type: 'xp-boost' as const, multiplier: 1.5, minutes: 60 },
    });
    let state = start();
    state = {
      ...state,
      marketStock: [boost('m12'), boost('m13')],
      economy: { ...state.economy, gold: 500 },
    };
    const first = buyMarketItem(state, 'm12', NOW);
    expect(first.ok).toBe(true);
    expect(first.state.boost?.until).toBe(NOW + 60 * 60_000);

    const second = buyMarketItem(first.state, 'm13', NOW);
    expect(second.ok).toBe(true);
    expect(second.state.boost?.until).toBe(NOW + 2 * 60 * 60_000);
    expect(second.state.boost?.multiplier).toBe(1.5);
  });
});

describe('the mode lock', () => {
  it('locks a hard mode for seven days', () => {
    // plan.md 8 — once the user picks Hard or No Mercy they cannot drop
    // down for seven days.
    let state = setMode(createWorld(NOW), 'hard', '2026-01-01');
    expect(state.profile.mode).toBe('hard');
    expect(state.profile.modeLockedUntil).toBe('2026-01-08');

    // The refusal is visible, not silent.
    const check = modeChangeAllowed(state, 'standard', '2026-01-03');
    expect(check.allowed).toBe(false);
    expect(check.until).toBe('2026-01-08');
    expect(setMode(state, 'standard', '2026-01-03').profile.mode).toBe('hard');
  });

  it('lets the user go up at once', () => {
    let state = setMode(createWorld(NOW), 'hard', '2026-01-01');
    state = setMode(state, 'no-mercy', '2026-01-02');
    expect(state.profile.mode).toBe('no-mercy');
    expect(modeChangeAllowed(state, 'hard', '2026-01-02').allowed).toBe(false);
  });

  it('lets the user down once the lock is over', () => {
    let state = setMode(createWorld(NOW), 'no-mercy', '2026-01-01');
    state = setMode(state, 'standard', '2026-01-09');
    expect(state.profile.mode).toBe('standard');
    // The lock does not follow the user into a soft mode.
    expect(state.profile.modeLockedUntil).toBeUndefined();
  });
});

describe('the weekly review', () => {
  it('writes the needs map and the stats down', () => {
    const state = start();
    const next = applyWeeklyReview(
      state,
      {
        needsMap: [{ id: 'craft', name: 'Craft', weight: 0.8, confidence: 0.3, evidence: ['finished two blocks'] }],
        stats: [{ id: 'blocks', name: 'Focus blocks', value: 4, evidence: 'study hours' }],
        titles: [{ id: 't1', name: 'Dawn Runner', description: 'Ran before six.' }],
      },
      '2026-01-08',
    );
    expect(next.profile.needsMap[0]?.name).toBe('Craft');
    expect(next.stats[0]?.value).toBe(4);
    expect(next.titles[0]?.name).toBe('Dawn Runner');
    expect(next.lastReviewAt).toBe('2026-01-08');
  });

  it('holds a new title until the user has seen it', () => {
    // plan.md 20 — the title-unlock window is a screen of its own.
    const state = start();
    const next = applyWeeklyReview(
      state,
      { titles: [{ id: 't1', name: 'Dawn Runner', description: 'Ran before six.' }] },
      '2026-01-08',
    );
    expect(next.pendingUnlocks?.[0]?.name).toBe('Dawn Runner');
    expect(next.pendingUnlocks?.[0]?.kind).toBe('title');

    // The moment ends, the title goes into the list and stays there.
    const shown = clearShownUnlock(next);
    expect(shown.pendingUnlocks).toBeUndefined();
    expect(shown.titles[0]?.name).toBe('Dawn Runner');
  });

  it('holds every title a review earned, one after the other', () => {
    // The window was a single slot: a review that earned four titles played
    // one moment and dropped the other three. Every unlock earns its moment.
    const state = start();
    const next = applyWeeklyReview(
      state,
      {
        titles: [
          { id: 't1', name: 'Dawn Runner', description: 'Ran before six.' },
          { id: 't2', name: 'Night Shift', description: 'Works after dark.' },
          { id: 't3', name: 'First Light', description: 'Up before the sun.' },
        ],
      },
      '2026-01-08',
    );
    expect(next.pendingUnlocks).toHaveLength(3);
    expect(next.titles).toHaveLength(3);

    // The moments play one after the other: each one takes its place.
    const first = clearShownUnlock(next);
    expect(first.pendingUnlocks?.[0]?.name).toBe('Night Shift');
    const second = clearShownUnlock(first);
    expect(second.pendingUnlocks?.[0]?.name).toBe('First Light');
    const third = clearShownUnlock(second);
    expect(third.pendingUnlocks).toBeUndefined();
    expect(third.titles).toHaveLength(3);
  });

  it('keeps a title that arrives while another one is waiting', () => {
    // An unlock that arrived while the window was busy was dropped on the
    // floor: the queue held one, and the guard refused the second.
    const state = start();
    const first = applyWeeklyReview(
      state,
      { titles: [{ id: 't1', name: 'Dawn Runner', description: 'Ran before six.' }] },
      '2026-01-08',
    );
    const second = applyWeeklyReview(
      first,
      { titles: [{ id: 't2', name: 'Night Shift', description: 'Works after dark.' }] },
      '2026-01-15',
    );
    expect(second.pendingUnlocks).toHaveLength(2);
    expect(second.titles).toHaveLength(2);
  });

  it('does not hold a title the user already has', () => {
    const state = start();
    const first = applyWeeklyReview(
      state,
      { titles: [{ id: 't1', name: 'Dawn Runner', description: 'Ran before six.' }] },
      '2026-01-08',
    );
    const second = applyWeeklyReview(
      clearShownUnlock(first),
      { titles: [{ id: 't1', name: 'Dawn Runner', description: 'Ran before six.' }] },
      '2026-01-15',
    );
    expect(second.pendingUnlocks).toBeUndefined();
    expect(second.titles).toHaveLength(1);
  });

  it('holds a class the same way it holds a title', () => {
    // plan.md 7.5 — classes are earned through behavior patterns, not given.
    const state = start();
    const next = applyWeeklyReview(
      state,
      { class: { id: 'c1', name: 'Builder', description: 'Ships every week.' } },
      '2026-01-08',
    );
    expect(next.pendingUnlocks?.[0]?.kind).toBe('class');
    expect(next.pendingUnlocks?.[0]?.name).toBe('Builder');
    expect(next.profile.class?.name).toBe('Builder');
    expect(next.profile.class?.earnedAt).toBe('2026-01-08');

    // The window closes and the class stays in the profile.
    const shown = clearShownUnlock(next);
    expect(shown.pendingUnlocks).toBeUndefined();
    expect(shown.profile.class?.name).toBe('Builder');
  });

  it('does not open the class window for the class the user already holds', () => {
    const state = start();
    const first = applyWeeklyReview(
      state,
      { class: { id: 'c1', name: 'Builder', description: 'Ships every week.' } },
      '2026-01-08',
    );
    const second = applyWeeklyReview(
      clearShownUnlock(first),
      { class: { id: 'c1', name: 'Builder', description: 'Ships every week.' } },
      '2026-01-15',
    );
    expect(second.pendingUnlocks).toBeUndefined();
    expect(second.profile.class?.name).toBe('Builder');
  });

  it('puts a class behind the titles that are already waiting', () => {
    // The class took the title's place: the window held one entry, and the
    // class overwrote it. The class waits its turn now.
    const state = start();
    const next = applyWeeklyReview(
      state,
      {
        titles: [{ id: 't1', name: 'Dawn Runner', description: 'Ran before six.' }],
        class: { id: 'c1', name: 'Builder', description: 'Ships every week.' },
      },
      '2026-01-08',
    );
    expect(next.pendingUnlocks).toHaveLength(2);
    expect(next.pendingUnlocks?.[0]?.kind).toBe('title');
    expect(next.pendingUnlocks?.[1]?.kind).toBe('class');
  });

  it('adds at most one new stat a week', () => {
    // plan.md 7.5 — restraint: start with about three stats and add at most
    // one per week. The prompt asks for it; code holds the line.
    const state = start();
    const next = applyWeeklyReview(
      state,
      {
        stats: [
          { id: 'blocks', name: 'Focus blocks', value: 4, evidence: 'study hours' },
          { id: 'pages', name: 'Pages read', value: 20, evidence: 'reading log' },
          { id: 'walks', name: 'Walks', value: 3, evidence: 'steps' },
        ],
      },
      '2026-01-08',
    );
    expect(next.stats).toHaveLength(1);
    expect(next.stats[0]?.id).toBe('blocks');
  });

  it('still moves every stat the review names', () => {
    const state = start();
    const first = applyWeeklyReview(
      state,
      { stats: [{ id: 'blocks', name: 'Focus blocks', value: 4, evidence: 'study hours' }] },
      '2026-01-08',
    );
    const second = applyWeeklyReview(
      first,
      {
        stats: [
          { id: 'blocks', name: 'Focus blocks', value: 9, evidence: 'study hours' },
          { id: 'pages', name: 'Pages read', value: 20, evidence: 'reading log' },
        ],
      },
      '2026-01-15',
    );
    expect(second.stats.find((stat) => stat.id === 'blocks')?.value).toBe(9);
    expect(second.stats.find((stat) => stat.id === 'pages')?.value).toBe(20);
  });
});

describe('the world keeps a window of its own history', () => {
  it('caps the signal log and keeps the open day whole', () => {
    // The signals are written down when the day closes. The world's own copy
    // is a working set and must not grow for a year.
    let state = createWorld(NOW);
    for (let index = 0; index < SIGNAL_LOG_LIMIT + 50; index += 1) {
      state = noteSignal(state, 'app_opened', `open ${index}`, NOW + index);
    }
    expect(state.signals.length).toBeLessThanOrEqual(SIGNAL_LOG_LIMIT);
    // The newest signal is the one that matters.
    expect(state.signals[state.signals.length - 1]?.reason).toBe(
      `open ${SIGNAL_LOG_LIMIT + 49}`,
    );
  });

  it('expires the interrupts of the day that closed', () => {
    // An interrupt that never fired belongs to the day it was written for.
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      quest: {
        ...plan.dungeons[0]!.floors[0]!,
        id: 'iq1',
        title: 'Stand up',
        target: { value: 20, unit: 'squats' },
        timer: { kind: 'start-within', minutes: 3 },
        reward: { xp: 10, gold: 5, keys: 0 },
        stakes: { xp: 5, gold: 0, keys: 0 },
      },
    });

    let state = start(plan);
    state = evaluateSealedEvents(state, {
      now: new Date(2026, 0, 1, 13, 30).getTime(),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('shown');

    const closed = closeDay(state, '2026-01-01', undefined, NOW + 60_000).state;
    expect(closed.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('expired');
  });

  it('caps the digests it keeps', () => {
    let state = createWorld(NOW);
    for (let day = 0; day < WORLD_HISTORY_LIMIT + 5; day += 1) {
      const date = addDaysKey('2026-01-01', day);
      const plan = { ...validPlan(), date };
      const at = new Date(`${date}T07:00:00`).getTime();
      state = activatePlan(state, plan, at);
      state = closeDay(state, date, undefined, at + 1000).state;
    }
    expect(state.history.length).toBeLessThanOrEqual(WORLD_HISTORY_LIMIT);
  });

  it('keeps the plan book small', () => {
    let state = createWorld(NOW);
    for (let day = 0; day < CLOSED_PLAN_LIMIT + 5; day += 1) {
      const date = addDaysKey('2026-01-01', day);
      const plan = { ...validPlan(), date };
      const at = new Date(`${date}T07:00:00`).getTime();
      state = activatePlan(state, plan, at);
      state = closeDay(state, date, undefined, at + 1000).state;
    }
    const closed = Object.values(state.plans).filter((plan) => plan.state === 'closed');
    expect(closed.length).toBeLessThanOrEqual(CLOSED_PLAN_LIMIT);
    // The last plan is still there: the world needs to know what it lived.
    const latest = Object.keys(state.plans).sort().slice(-1)[0];
    expect(latest && state.plans[latest]).toBeDefined();
  });
});
