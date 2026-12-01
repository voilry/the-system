import { describe, expect, it } from 'vitest';

import { mulberry32 } from '../src/engine/economy';
import { createWorld } from '../src/engine/world';
import {
  acceptQuest,
  activatePlan,
  answerQuestion,
  applyWeeklyReview,
  buyMarketItem,
  closeDay,
  completeQuest,
  declineInterrupt,
  declineQuest,
  evaluateSealedEvents,
  markMissedDays,
  pullGate,
  skipQuestion,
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
    const result = markMissedDays(state, '2026-01-04', NOW);
    expect(result.missed).toEqual(['2026-01-02', '2026-01-03']);
    expect(result.state.days['2026-01-02']?.state).toBe('missed');
    expect(result.state.economy.streak).toBe(0);
    expect(result.state.missedTally?.dates).toEqual(['2026-01-02', '2026-01-03']);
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
});

describe('the gate', () => {
  it('pulls an item and files it in the codex', () => {
    let state = start();
    state = { ...state, economy: { ...state.economy, keys: 1 } };
    state = pullGate(state, mulberry32(7));
    expect(state.lastPull).toBeDefined();
    expect(state.codex.length).toBe(1);
    expect(state.economy.keys).toBe(0);
  });

  it('turns a duplicate into shards', () => {
    let state = start();
    state = { ...state, economy: { ...state.economy, keys: 2 } };
    state = pullGate(state, mulberry32(7));
    const first = state.codex[0]?.id;
    state = pullGate(state, mulberry32(7));
    expect(state.codex.length).toBe(1);
    expect(state.lastPull?.duplicate).toBe(true);
    expect(state.lastPull?.item.id).toBe(first);
    expect(state.economy.shards).toBeGreaterThan(0);
  });

  it('never spends a key when there is none', () => {
    const state = start();
    const next = pullGate(state, mulberry32(7));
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
          name: 'Chain unlock',
          type: 'access-unlock',
          price: 100,
          currency: 'gold',
          description: 'Unlocks a chain.',
          effect: { type: 'unlock-chain', chainId: 'c1' },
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
});
