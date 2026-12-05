/**
 * THE SYSTEM — day-scoped identifiers.
 *
 * Source of truth: docs/plan.md 6.2 (one or two days per plan), 5.2 (the day
 * is the unit of truth) and 13 (the world keeps its own keys).
 *
 * The world keeps one runtime table for the quests of the day. Two days can
 * sit in the plan book side by side, and the model is free to write the same
 * quest id in both. The starter plan does exactly that.
 */

import { describe, expect, it } from 'vitest';

import { bookIds, dayScopedIds, uniquePlanIds } from '../src/engine/planIds';
import { buildStarterPlan } from '../src/engine/starterPlan';
import {
  acceptQuest,
  activatePlan,
  amendPlan,
  closeDay,
  createWorld,
  evaluateSealedEvents,
  startQuest,
} from '../src/engine/world';
import type { Plan } from '../src/engine/types';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();
const AT = (hour: number, minute = 0) => new Date(2026, 0, 1, hour, minute).getTime();

describe('the ids of a day', () => {
  it('cover the quests, the dungeons, the sealed content and the question cards', () => {
    const plan = validPlan();
    plan.questionCards.push({
      id: 'card-1',
      type: 'single-choice',
      prompt: 'How is the energy today?',
      options: [{ id: 'high', label: 'High' }],
      reason: 'learning',
    });
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      quest: { ...plan.dungeons[0]!.floors[0]!, id: 'iq1' },
    });

    const ids = dayScopedIds(plan);
    expect(ids.has('f1')).toBe(true);
    expect(ids.has('d1')).toBe(true);
    expect(ids.has('i1')).toBe(true);
    expect(ids.has('iq1')).toBe(true);
    expect(ids.has('card-1')).toBe(true);
  });

  it('leave the gate pool and the market stock alone', () => {
    // The gate remembers what it pulled and the market remembers what it
    // sold. Their ids are cross-day and must never move.
    const plan = validPlan();
    plan.gatePool = [
      { id: 'court:blade', name: 'Blade', description: 'A blade.', rarity: 'common', glyph: 'blade' },
    ];
    plan.marketStock = [
      {
        id: 'stock-1',
        name: 'Streak shield',
        type: 'streak-shield',
        price: 400,
        currency: 'gold',
        description: 'Absorbs one missed day.',
      },
    ];

    const unique = uniquePlanIds(plan, new Set(['court:blade', 'stock-1']));
    expect(unique.gatePool[0]!.id).toBe('court:blade');
    expect(unique.marketStock[0]!.id).toBe('stock-1');
  });
});

describe('two days in the same book', () => {
  it('give the second day its own ids when the model reuses the first', () => {
    const first = validPlan();
    const second = validPlan();
    second.date = '2026-01-02';

    const unique = uniquePlanIds(second, bookIds({ '2026-01-01': first }));
    const ids = dayScopedIds(unique);

    expect(ids.has('f1')).toBe(false);
    expect(ids.has('d1')).toBe(false);
    expect(unique.dungeons[0]!.floors[0]!.id).not.toBe('f1');
    expect(unique.dungeons[0]!.floors[0]!.floorId).toBe(unique.dungeons[0]!.id);
  });

  it('keep the reply lines with their quest', () => {
    const first = validPlan();
    const second = validPlan();
    second.date = '2026-01-02';

    const unique = uniquePlanIds(second, bookIds({ '2026-01-01': first }));
    const floor = unique.dungeons[0]!.floors[0]!;
    expect(unique.replyLines[floor.id]).toBeDefined();
    expect(unique.replyLines[floor.id]?.onTime).toBe('Logged.');
    // The old key is gone: it would point at the other day's quest.
    expect(unique.replyLines.f1).toBeUndefined();
  });

  it('keep the contingency conditions and the market effects pointing at the right quest', () => {
    const first = validPlan();
    const second = validPlan();
    second.date = '2026-01-02';
    second.contingencies.push({
      id: 'r1',
      condition: { type: 'quest-completed', questId: 'f1' },
      effect: { type: 'fire-question', refId: 'f1' },
    });
    second.marketStock.push({
      id: 'reroll-1',
      name: 'Two-minute reroll',
      type: 'quest-reroll',
      price: 250,
      currency: 'gold',
      description: 'Swap a quest for its smaller version.',
      effect: { type: 'reroll-quest', questId: 'f1' },
    });

    const unique = uniquePlanIds(second, bookIds({ '2026-01-01': first }));
    const floor = unique.dungeons[0]!.floors[0]!;
    expect(unique.contingencies[0]!.condition).toEqual({ type: 'quest-completed', questId: floor.id });
    expect(unique.contingencies[0]!.effect.refId).toBe(floor.id);
    expect(unique.marketStock[0]!.effect).toEqual({ type: 'reroll-quest', questId: floor.id });
  });

  it('leave a plan alone when nothing collides', () => {
    const plan = validPlan();
    const unique = uniquePlanIds(plan, new Set(['something-else']));
    expect(unique).toBe(plan);
    expect(unique.dungeons[0]!.floors[0]!.id).toBe('f1');
  });

  it('keep the work of the first day when the second day goes live', () => {
    let state = activatePlan(createWorld(NOW), validPlan(), NOW);
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    expect(state.questRuntimes.f1?.state).toBe('in-progress');

    // The model writes the same ids again for tomorrow.
    const tomorrow = validPlan();
    tomorrow.date = '2026-01-02';
    state = activatePlan(state, tomorrow, NOW);

    // The first day's work is still there.
    expect(state.questRuntimes.f1?.state).toBe('in-progress');
    // And the second day has its own quest, under its own id.
    const second = state.plans['2026-01-02']!;
    const floor = second.dungeons[0]!.floors[0]!;
    expect(floor.id).not.toBe('f1');
    expect(state.questRuntimes[floor.id]?.state).toBe('offered');
  });

  it('give two starter days their own ids', () => {
    // Every starter day reuses the same quest ids. Two of them in one book
    // would fight over one runtime table.
    const today = buildStarterPlan({ date: '2026-01-01', goals: [], persona: 'system', mode: 'standard' });
    const tomorrow = buildStarterPlan({ date: '2026-01-02', goals: [], persona: 'system', mode: 'standard' });

    const unique = uniquePlanIds(tomorrow, bookIds({ '2026-01-01': today }));
    const ids = dayScopedIds(unique);
    expect(ids.has('starter-f1')).toBe(false);
    expect(unique.replyLines[unique.dungeons[0]!.floors[0]!.id]).toBeDefined();
  });
});

describe('a day that is rewritten', () => {
  it('does not let the rewrite take over a revealed sealed quest', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      quest: { ...plan.dungeons[0]!.floors[0]!, id: 'iq1', timer: { kind: 'start-within', minutes: 3 } },
    });

    let state = activatePlan(createWorld(NOW), plan, NOW);
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    state = acceptQuest(state, 'iq1', AT(13, 31));
    state = startQuest(state, 'iq1', AT(13, 32));
    expect(state.questRuntimes.iq1?.state).toBe('in-progress');

    // The rewrite writes a new quest under the id of the sealed one.
    const rewrite: Plan = validPlan();
    rewrite.quests = [
      { ...rewrite.dungeons[0]!.floors[0]!, id: 'iq1', floorId: undefined, title: 'Something else' },
    ];

    state = amendPlan(state, rewrite, AT(13, 40));

    // The sealed quest keeps its work.
    expect(state.questRuntimes.iq1?.state).toBe('in-progress');
    // And the day does not hold two quests under one id.
    const amended = state.plans['2026-01-01']!;
    const all = [
      ...amended.dungeons.flatMap((dungeon) => dungeon.floors),
      ...amended.quests,
      ...amended.sealed.flatMap((event) => (event.quest ? [event.quest] : [])),
    ];
    expect(all.filter((quest) => quest.id === 'iq1')).toHaveLength(1);
  });

  it('does not let the rewrite take over another day', () => {
    // The world keeps one runtime table. The day before is closed and the
    // day after waits in the book, and both of them hold a quest called
    // "f1" — the model writes the same ids every day. A rewrite that
    // brought "f1" would land on the closed day's quest and the two days
    // would share one record of what the user did.
    const yesterday = validPlan();
    const today = validPlan({ id: 'today', date: '2026-01-02' });

    let state = activatePlan(createWorld(NOW), yesterday, NOW);
    state = closeDay(state, '2026-01-01', undefined, NOW + 3_600_000).state;
    state = activatePlan(state, today, NOW + 7_200_000);
    state = { ...state, plans: { ...state.plans, '2026-01-03': validPlan({ id: 'later', date: '2026-01-03' }) } };

    // The rewrite writes a quest under the id the other days already use.
    const rewrite = validPlan({ id: 'rewrite', date: '2026-01-02' });
    rewrite.quests = [
      { ...rewrite.dungeons[0]!.floors[0]!, id: 'f1', floorId: undefined, title: 'Something else' },
    ];
    rewrite.dungeons = [];

    const amended = amendPlan(state, rewrite, NOW + 7_200_000);
    const incoming = amended.plans['2026-01-02']?.quests ?? [];
    expect(incoming.some((quest) => quest.id === 'f1')).toBe(false);
    // And the quest it brought has a record of its own.
    const fresh = incoming[incoming.length - 1];
    expect(fresh).toBeDefined();
    expect(amended.questRuntimes[fresh!.id]?.state).toBe('offered');
  });
});
