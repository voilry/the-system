import { describe, expect, it } from 'vitest';

import { mulberry32 } from '../src/engine/economy';
import { createWorld } from '../src/engine/world';
import {
  acceptQuest,
  activatePlan,
  closeDay,
  completeQuest,
  declineInterrupt,
  declineQuest,
  evaluateSealedEvents,
  markMissedDays,
  startQuest,
} from '../src/engine/world';
import { validPlan } from './fixtures';

const NOW = Date.UTC(2026, 0, 1, 7, 0);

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

  it('keeps a completed quest in the tally', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = completeQuest(state, 'f1', NOW, mulberry32(3));
    const result = closeDay(state, '2026-01-01', undefined, NOW);
    expect(result.tally.done).toBe(1);
    expect(result.digest.quests.find((quest) => quest.questId === 'f1')?.actual).toBe(1);
  });
});

describe('the return flow', () => {
  it('marks unopened days as missed and applies the penalty', () => {
    let state = start();
    state = { ...state, economy: { ...state.economy, xp: 1000, gold: 500, bankedXp: 880, bankedGold: 500 } };
    const result = markMissedDays(state, '2026-01-04', NOW);
    expect(result.missed).toEqual(['2026-01-02', '2026-01-03']);
    expect(result.state.days['2026-01-02']?.state).toBe('missed');
    expect(result.state.economy.streak).toBe(0);
  });

  it('does not mark a day the user opened as missed', () => {
    const state = start();
    const result = markMissedDays(state, '2026-01-02', NOW);
    expect(result.missed).toEqual([]);
  });
});

describe('sealed events', () => {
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
      completions: 0,
      streak: 0,
    });
    expect(state.interrupts.find((entry) => entry.id === 'i1')?.state).toBe('armed');
  });
});
