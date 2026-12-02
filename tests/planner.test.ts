/**
 * THE SYSTEM — the planner.
 *
 * Source of truth: docs/plan.md 6.2 (one or two days per plan), 6.3 (the
 * nightly flow: draft, validate, retry with the errors) and 6.3b (the
 * fallback).
 *
 * The planner is where a model answer becomes a day. The two things that
 * matter here are that a day gets the plan written for it, and that a
 * rejected plan does not leave anything behind: its warnings must not travel
 * to the next night as if the day had been accepted.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const client = vi.hoisted(() => ({
  completePlan: vi.fn(),
}));

vi.mock('../src/ai/client', async () => {
  const actual = await vi.importActual<typeof import('../src/ai/client')>('../src/ai/client');
  return { ...actual, completePlan: client.completePlan };
});

import { candidateDate, moodTag, planNextDay, preDigest } from '../src/ai/planner';
import { createWorld } from '../src/engine/world';
import type { DayDigest } from '../src/engine/types';
import { validPlan } from './fixtures';

const settings = {
  baseUrl: 'https://example.test/v1',
  apiKey: 'k',
  model: 'm',
  maxTokens: 4096,
  temperature: 0.4,
};

function answer(text: string) {
  return { text, usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2, cachedPromptTokens: 0 } };
}

/** A plan for another day, with a different focus so the days are distinct. */
function planFor(date: string, focus: string) {
  return validPlan({
    id: `plan-${date}`,
    date,
    focus,
    state: 'validated',
    decision: 'The day is written for what the user said.',
  });
}

/** A plan that the validator throws away: the reward is over the ceiling. */
function brokenPlan(date: string) {
  const plan = planFor(date, 'Broken day.');
  plan.dungeons[0]!.floors[0]!.reward = { xp: 5000, gold: 20, keys: 1 };
  return plan;
}

describe('candidateDate', () => {
  it('reads the date a candidate claims', () => {
    expect(candidateDate({ date: '2026-01-01' })).toBe('2026-01-01');
  });

  it('has no date for something that is not a plan', () => {
    expect(candidateDate(null)).toBeUndefined();
    expect(candidateDate('nonsense')).toBeUndefined();
    expect(candidateDate({ date: 7 })).toBeUndefined();
  });
});

describe('the mood the user tapped', () => {
  it('carries a tag', () => {
    // The chips are a closed set, so the meaning is written down. A pattern
    // would have read "sharp pain" as a good mood.
    expect(moodTag('sharp')).toBe('positive-mood');
    expect(moodTag('good')).toBe('positive-mood');
    expect(moodTag('flat')).toBe('low-energy');
    expect(moodTag('heavy')).toBe('low-energy');
  });

  it('has no tag for a word the app does not know', () => {
    expect(moodTag('wonderful')).toBeUndefined();
    expect(moodTag(undefined)).toBeUndefined();
  });

  it('reaches the on-device tags of the next night', () => {
    const digest = {
      date: '2026-01-01',
      dayType: 'normal',
      focus: 'Two floors today.',
      quests: [],
      dungeons: [],
      rewards: { xp: 0, gold: 0, keys: 0 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
      debrief: { mood: 'flat' },
    } as unknown as DayDigest;
    const pre = preDigest([], digest);
    expect(pre.tags).toContain('low-energy');
  });
});

describe('planNextDay', () => {
  beforeEach(() => {
    client.completePlan.mockReset();
  });

  it('gives each day the plan that was written for it', async () => {
    // The model answered with the days in the other order. The plan book is
    // keyed by date, so the order of the answer cannot decide the day.
    client.completePlan.mockResolvedValue(
      answer(
        JSON.stringify({
          plans: [planFor('2026-01-02', 'Second day.'), planFor('2026-01-01', 'First day.')],
        }),
      ),
    );

    const result = await planNextDay({
      state: createWorld(Date.UTC(2026, 0, 1, 7, 0)),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01', '2026-01-02'],
      daysMissed: 0,
    });

    expect(result.ok).toBe(true);
    expect(result.plans).toHaveLength(2);
    expect(result.plans?.[0]?.date).toBe('2026-01-01');
    expect(result.plans?.[0]?.focus).toBe('First day.');
    expect(result.plans?.[1]?.date).toBe('2026-01-02');
    expect(result.plans?.[1]?.focus).toBe('Second day.');
  });

  it('ignores a plan for a day nobody asked for', async () => {
    // Three plans came back for two days. The third day is a day the world
    // never agreed to live, so it is not in the book.
    client.completePlan.mockResolvedValue(
      answer(
        JSON.stringify({
          plans: [
            planFor('2026-01-01', 'First day.'),
            planFor('2026-01-02', 'Second day.'),
            planFor('2026-01-03', 'Third day.'),
          ],
        }),
      ),
    );

    const result = await planNextDay({
      state: createWorld(Date.UTC(2026, 0, 1, 7, 0)),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01', '2026-01-02'],
      daysMissed: 0,
    });

    expect(result.ok).toBe(true);
    expect(result.plans?.map((plan) => plan.date)).toEqual(['2026-01-01', '2026-01-02']);
  });

  it('says which day is missing when the model leaves one out', async () => {
    client.completePlan.mockResolvedValue(
      answer(JSON.stringify({ plans: [planFor('2026-01-01', 'First day.')] })),
    );

    const result = await planNextDay({
      state: createWorld(Date.UTC(2026, 0, 1, 7, 0)),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01', '2026-01-02'],
      daysMissed: 0,
    });

    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.includes('2026-01-02'))).toBe(true);
  });

  it('tells the model only about the errors of the attempt it is fixing', async () => {
    // The first answer is wrong. The second one is right. The prompt that
    // asks for the fix must carry the errors of the first attempt and not
    // the history of every attempt before it.
    client.completePlan
      .mockResolvedValueOnce(answer(JSON.stringify({ plans: [planFor('2026-01-03', 'Wrong day.')] })))
      .mockResolvedValueOnce(answer(JSON.stringify({ plans: [planFor('2026-01-01', 'First day.')] })));

    const result = await planNextDay({
      state: createWorld(Date.UTC(2026, 0, 1, 7, 0)),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01'],
      daysMissed: 0,
    });

    expect(result.ok).toBe(true);
    expect(result.attempts).toBe(2);
    expect(client.completePlan).toHaveBeenCalledTimes(2);

    const retry = client.completePlan.mock.calls[1]?.[1] as { messages: Array<{ content: string }> };
    const retryText = retry.messages[0]?.content ?? '';
    expect(retryText).toContain('Validation errors from your previous attempt');
    expect(retryText).toContain('2026-01-03');
  });

  it('does not carry the warnings of a plan that was thrown away', async () => {
    // The first answer is good for the first day and broken for the second,
    // so the whole attempt is thrown away. The second answer is good for
    // both days. The warnings of the first attempt must not travel: they
    // were about a plan that no longer exists.
    const warned = planFor('2026-01-01', 'First day.');
    delete warned.decision;

    client.completePlan
      .mockResolvedValueOnce(
        answer(JSON.stringify({ plans: [warned, brokenPlan('2026-01-02')] })),
      )
      .mockResolvedValueOnce(
        answer(
          JSON.stringify({
            plans: [planFor('2026-01-01', 'First day.'), planFor('2026-01-02', 'Second day.')],
          }),
        ),
      );

    const result = await planNextDay({
      state: createWorld(Date.UTC(2026, 0, 1, 7, 0)),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01', '2026-01-02'],
      daysMissed: 0,
    });

    expect(result.ok).toBe(true);
    expect(result.attempts).toBe(2);
    // The first attempt warned about the missing decision line. That plan
    // was thrown away, so the warning belongs to it and to nothing else.
    expect(result.notes ?? []).toEqual([]);
    // The record of what went wrong is still kept.
    expect(result.issues.some((issue) => issue.includes('reward'))).toBe(true);
  });

  it('tells the model why the day is being rewritten', async () => {
    // A mid-day wake happens because something changed. The model cannot see
    // the override, the trigger or the request, so the reason has to travel
    // with the call.
    client.completePlan.mockResolvedValue(
      answer(JSON.stringify({ plans: [planFor('2026-01-01', 'First day.')] })),
    );

    const result = await planNextDay({
      state: createWorld(Date.UTC(2026, 0, 1, 7, 0)),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01'],
      daysMissed: 0,
      rewrite: true,
      rewriteReason: 'the user is sick',
    });

    expect(result.ok).toBe(true);
    const call = client.completePlan.mock.calls[0]?.[1] as { messages: Array<{ content: string }> };
    expect(call.messages[0]?.content).toContain('the user is sick');
  });
});
