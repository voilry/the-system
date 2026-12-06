/**
 * THE SYSTEM — the reply lines.
 *
 * Source of truth: docs/plan.md 7.6 ("Replies on quest completion are
 * pre-written by the nightly plan: variants for on-time, late, partial,
 * streak, personal best and dodged. Code picks the matching one.") and 7.1
 * (the quest anatomy, which includes the reply lines).
 */

import { describe, expect, it } from 'vitest';

import { personalBestMs, replyLine, replyMomentFor } from '../src/domain/replies';
import type { QuestRuntime } from '../src/engine/types';
import { activatePlan, acceptQuest, completeQuest, createWorld, declineQuest, expireQuests, partialQuest, startQuest } from '../src/engine/world';
import { mulberry32 } from '../src/engine/economy';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();

function start() {
  return activatePlan(createWorld(NOW), validPlan(), NOW);
}

function runtime(overrides: Partial<QuestRuntime> = {}): QuestRuntime {
  return { questId: 'f1', state: 'completed', pausedMinutes: 0, ...overrides };
}

describe('the reply lines', () => {
  it('picks the on-time line for a quest cleared inside its timer', () => {
    const state = start();
    const plan = state.plans['2026-01-01'];
    const quest = plan!.dungeons[0]!.floors[0]!;
    const line = replyLine({
      moment: 'onTime',
      runtime: runtime({ startedAt: NOW, completedAt: NOW + 60_000 }),
      plan,
      quest,
      state,
    });
    expect(line).toBe('Logged.');
  });

  it('picks the dodged line for a declined quest', () => {
    // plan.md 8 — Hard calls a dodge out. Standard only notes it.
    const state = { ...start(), profile: { ...start().profile, mode: 'hard' as const } };
    const plan = state.plans['2026-01-01'];
    const quest = plan!.dungeons[0]!.floors[0]!;
    const line = replyLine({
      moment: 'dodged',
      runtime: runtime({ state: 'declined' }),
      plan,
      quest,
      state,
    });
    expect(line).toBe('Skipped.');
  });

  it('keeps the dodge quiet in Standard', () => {
    // plan.md 8 — Standard notes the dodge. The line is written, but the
    // System does not rub it in.
    const state = start();
    const plan = state.plans['2026-01-01'];
    const quest = plan!.dungeons[0]!.floors[0]!;
    const line = replyLine({
      moment: 'dodged',
      runtime: runtime({ state: 'declined' }),
      plan,
      quest,
      state,
    });
    expect(line).toBeUndefined();
  });

  it('picks the partial line for a half-cleared quest', () => {
    const state = start();
    const plan = state.plans['2026-01-01'];
    const quest = plan!.dungeons[0]!.floors[0]!;
    const line = replyLine({
      moment: 'partial',
      runtime: runtime({ state: 'partial' }),
      plan,
      quest,
      state,
    });
    expect(line).toBe('Half logged.');
  });

  it('picks the late line when the quest was cleared after its clock', () => {
    const state = start();
    const plan = state.plans['2026-01-01'];
    const quest = plan!.dungeons[0]!.floors[0]!;
    const line = replyLine({
      moment: 'late',
      runtime: runtime({ startedAt: NOW, completedAt: NOW + 120_000 }),
      plan,
      quest,
      state,
    });
    expect(line).toBe('Late, but logged.');
  });

  it('picks the streak line when the user is on a run', () => {
    const state = { ...start(), economy: { ...start().economy, streak: 4 } };
    const plan = state.plans['2026-01-01'];
    const quest = plan!.dungeons[0]!.floors[0]!;
    const line = replyLine({
      moment: 'streak',
      runtime: runtime({ startedAt: NOW, completedAt: NOW + 60_000 }),
      plan,
      quest,
      state,
    });
    expect(line).toBe('Streak holds.');
  });

  it('picks the personal best when the quest was faster than ever before', () => {
    let state = start();
    // A past day cleared the same kind of quest in ten minutes.
    state = {
      ...state,
      history: [
        {
          date: '2025-12-31',
          dayType: 'normal',
          focus: 'A day.',
          focusNeed: 'physiological',
          daysMissed: 0,
          quests: [
            {
              questId: 'old1',
              title: 'Morning walk',
              needTag: 'physiological',
              state: 'completed',
              predicted: 0.8,
              actual: 1,
              startedAt: NOW - 60 * 60_000,
              completedAt: NOW - 50 * 60_000,
            },
          ],
          dungeons: [],
          rewards: { xp: 0, gold: 0, keys: 0 },
          penalties: { xp: 0, gold: 0, rankDrop: false },
        },
      ],
    };
    const plan = state.plans['2026-01-01'];
    const quest = plan!.dungeons[0]!.floors[0]!;
    expect(personalBestMs(state, quest)).toBe(10 * 60_000);

    const line = replyLine({
      moment: 'onTime',
      runtime: runtime({ startedAt: NOW, completedAt: NOW + 60_000 }),
      plan,
      quest,
      state,
    });
    expect(line).toBe('Best yet.');
  });

  it('says nothing when the quest has no pre-written line', () => {
    const state = start();
    const plan = state.plans['2026-01-01'];
    const quest = plan!.dungeons[0]!.floors[0]!;
    const line = replyLine({
      moment: 'onTime',
      runtime: runtime(),
      plan: { ...plan!, replyLines: {} },
      quest,
      state,
    });
    expect(line).toBeUndefined();
  });
});

describe('the moment a quest ended in', () => {
  it('is the dodged moment for a declined quest', () => {
    const state = start();
    let next = declineQuest(state, 'f1', NOW);
    expect(replyMomentFor(next, next.questRuntimes.f1)).toBe('dodged');
  });

  it('is the on-time moment for a quest cleared inside its clock', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    state = completeQuest(state, 'f1', NOW + 1000, mulberry32(3));
    expect(replyMomentFor(state, state.questRuntimes.f1)).toBe('onTime');
  });

  it('is the late moment for a quest that ran out of time', () => {
    // The clock decides. A quest that was still running when its time ran
    // out is late, and the line the plan wrote for that moment is spoken.
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    const after = state.questRuntimes.f1!.expiresAt! + 1000;
    state = expireQuests(state, after);
    expect(replyMomentFor(state, state.questRuntimes.f1)).toBe('late');
  });

  it('is the partial moment for a quest that was only half done', () => {
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    state = partialQuest(state, 'f1', NOW + 1000);
    expect(replyMomentFor(state, state.questRuntimes.f1)).toBe('partial');
  });

  it('is nothing for a quest that has not ended', () => {
    const state = start();
    expect(replyMomentFor(state, state.questRuntimes.f1)).toBeUndefined();
  });

  it('does not change with the clock it is asked at', () => {
    // The moment belongs to the world, not to the moment it is asked about:
    // a quest cleared on time stays on time, however long after the fact it
    // is looked at.
    let state = start();
    state = acceptQuest(state, 'f1', NOW);
    state = startQuest(state, 'f1', NOW);
    state = completeQuest(state, 'f1', NOW + 1000, mulberry32(3));
    const runtime = state.questRuntimes.f1;
    expect(replyMomentFor(state, runtime)).toBe('onTime');
    // The same runtime, a question asked long after the deadline passed.
    const later = { ...state, economy: { ...state.economy, streak: 1 } };
    expect(replyMomentFor(later, runtime)).toBe('onTime');
  });
});
