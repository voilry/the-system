/**
 * THE SYSTEM — the day digest and the weekly review.
 *
 * Source of truth: docs/plan.md 6.3 step 1 ("Digest built. Code compiles the
 * day: per-quest outcomes and timings, predictions versus actuals..."),
 * 10.6 (the weekly review "reviews which quest types and timings worked")
 * and 16.4 (the planner sees a summarized digest, never a raw app list).
 */

import { describe, expect, it } from 'vitest';

import { weeklyReviewPrompt } from '../src/ai/prompts/tasks';
import { buildDayDigest } from '../src/engine/digest';
import {
  acceptQuest,
  activatePlan,
  amendPlan,
  closeDay,
  completeQuest,
  createWorld,
  evaluateSealedEvents,
  startQuest,
} from '../src/engine/world';
import type { Plan } from '../src/engine/types';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();
const AT = (hour: number, minute = 0) => new Date(2026, 0, 1, hour, minute).getTime();

function planWithInterrupt(): Plan {
  const plan = validPlan();
  plan.sealed.push({
    id: 'i1',
    kind: 'interrupt',
    window: { start: '13:00', end: '14:00' },
    quest: {
      ...plan.dungeons[0]!.floors[0]!,
      id: 'iq1',
      title: 'Stand up',
      timer: { kind: 'start-within', minutes: 3 },
    },
  });
  return plan;
}

describe('the day digest', () => {
  it('names a revealed sealed quest by its title, not its id', () => {
    let state = activatePlan(createWorld(NOW), planWithInterrupt(), NOW);
    state = evaluateSealedEvents(state, {
      now: AT(13, 30),
      scrollMinutes: 0,
      idleMinutes: 0,
      completions: 0,
      streak: 0,
    });
    state = acceptQuest(state, 'iq1', AT(13, 31));
    state = startQuest(state, 'iq1', AT(13, 32));
    state = completeQuest(state, 'iq1', AT(13, 33), () => 0.5);

    const result = closeDay(state, '2026-01-01', undefined, AT(20, 0));
    const sealed = result.digest.quests.find((quest) => quest.questId === 'iq1');
    expect(sealed?.title).toBe('Stand up');
    expect(sealed?.state).toBe('completed');
  });

  it('leaves out a quest the rewrite took off the table', () => {
    let state = activatePlan(createWorld(NOW), validPlan(), NOW);

    // The day is rewritten before anything is done. The floors that were
    // only offered come off the table.
    const rewrite: Plan = validPlan();
    rewrite.dungeons = [];
    rewrite.quests = [
      { ...validPlan().dungeons[0]!.floors[0]!, id: 'n1', floorId: undefined, title: 'Easy walk' },
    ];
    state = amendPlan(state, rewrite, AT(9, 0));

    const result = closeDay(state, '2026-01-01', undefined, AT(20, 0));
    const ids = result.digest.quests.map((quest) => quest.questId);
    expect(ids).not.toContain('f1');
    expect(ids).not.toContain('f2');
    expect(ids).toContain('n1');
  });
});

describe('the weekly review', () => {
  it('is given the week it has to review', () => {
    const digest = buildDayDigest({
      plan: validPlan(),
      day: { date: '2026-01-01', state: 'closed' },
      quests: [
        { questId: 'f1', state: 'completed', pausedMinutes: 0 },
        { questId: 'f2', state: 'expired', pausedMinutes: 0 },
      ],
      dungeons: [],
      daysMissed: 0,
      rewards: { xp: 40, gold: 20, keys: 1 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
    });

    const prompt = weeklyReviewPrompt({
      mode: 'standard',
      persona: 'system',
      daysSinceReview: 7,
      digests: [digest],
    });

    expect(prompt).toContain('The week under review');
    expect(prompt).toContain('2026-01-01');
    expect(prompt).toContain('Morning walk');
    expect(prompt).toContain('cleared 1/2');
  });

  it('is given the memory it has to compact', () => {
    const prompt = weeklyReviewPrompt({
      mode: 'standard',
      persona: 'system',
      daysSinceReview: 7,
      memory: [{ path: 'user/patterns.md', body: '## patterns\n- mornings work best' }],
    });

    expect(prompt).toContain('The files you are reading');
    expect(prompt).toContain('user/patterns.md');
    expect(prompt).toContain('mornings work best');
  });

  it('says what happens to what it writes', () => {
    // The review was asked to compact memory, and the answer was thrown
    // away: only the patterns survived. The prompt now says what the app
    // keeps, so the model is not asked for work that is discarded.
    const prompt = weeklyReviewPrompt({
      mode: 'standard',
      persona: 'system',
      daysSinceReview: 7,
      memory: [{ path: 'user/patterns.md', body: '## patterns\n- mornings work best' }],
    });

    expect(prompt).toContain('The patterns you write replace the pattern file');
    expect(prompt).not.toContain('compact memory');
  });

  it('does not read the frozen core back to the model', () => {
    const prompt = weeklyReviewPrompt({
      mode: 'standard',
      persona: 'system',
      daysSinceReview: 7,
      memory: [{ path: 'core/rules.md', body: '## rules\nfrozen' }],
    });

    expect(prompt).not.toContain('core/rules.md');
  });
});
