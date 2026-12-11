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
  completeStructured: vi.fn(),
}));

vi.mock('../src/ai/client', async () => {
  const actual = await vi.importActual<typeof import('../src/ai/client')>('../src/ai/client');
  return { ...actual, completePlan: client.completePlan, completeStructured: client.completeStructured };
});

import { AIError } from '../src/ai/client';
import { candidateDate, moodTag, planNextDay, preDigest, runWeeklyReview } from '../src/ai/planner';
import { createWorld } from '../src/engine/world';
import type { DayDigest } from '../src/engine/types';
import { createMemoryFiles, makeFile } from '../src/memory/files';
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
  const plan = validPlan({
    id: `plan-${date}`,
    date,
    focus,
    state: 'validated',
    decision: 'The day is written for what the user said.',
  });
  // Two days of the same plan are two days: the same dungeon twice in a row
  // is refused by the anti-repetition, so each day gets its own.
  plan.dungeons[0]!.name = `The ${date} Court`;
  plan.dungeons[0]!.theme = `the court of ${date}`;
  return plan;
}

/** A plan that the validator throws away: the reward is over the ceiling. */
function brokenPlan(date: string) {
  const plan = planFor(date, 'Broken day.');
  plan.dungeons[0]!.floors[0]!.reward = { xp: 5000, gold: 20, keys: 1 };
  return plan;
}

/**
 * A day light enough for a sick day.
 *
 * The sick cap is 54 minutes, so the two floors are twenty minutes each.
 */
function lightPlan(date: string, focus: string) {
  const plan = planFor(date, focus);
  for (const floor of plan.dungeons[0]!.floors) {
    floor.timer = { kind: 'start-within', minutes: 20 };
    floor.target = { value: 15, unit: 'minutes' };
  }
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
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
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
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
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
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01', '2026-01-02'],
      daysMissed: 0,
    });

    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.includes('2026-01-02'))).toBe(true);
  });

  it('keeps the override on the day it belongs to', async () => {
    // An override lasts until the day it was set on closes, so it shapes that
    // day and not the day after it. The second day of a two-day answer is a
    // normal day: the sick cap must not be held against it, or a normal day
    // after a sick day is refused and the night loses its plan.
    client.completePlan.mockResolvedValue(
      answer(
        JSON.stringify({
          plans: [lightPlan('2026-01-01', 'A light day.'), planFor('2026-01-02', 'A normal day.')],
        }),
      ),
    );

    const result = await planNextDay({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01', '2026-01-02'],
      daysMissed: 0,
      override: 'sick',
    });

    expect(result.ok).toBe(true);
    expect(result.plans).toHaveLength(2);
    expect(result.plans?.[1]?.date).toBe('2026-01-02');
  });

  it('holds the sick cap on the day the override belongs to', async () => {
    // The cap is the engine's own, so the override holds the line even when
    // the model ignores it. The first day of a sick answer is a sick day.
    client.completePlan.mockResolvedValue(
      answer(
        JSON.stringify({
          plans: [planFor('2026-01-01', 'A normal day.'), lightPlan('2026-01-02', 'A light day.')],
        }),
      ),
    );

    const result = await planNextDay({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01', '2026-01-02'],
      daysMissed: 0,
      override: 'sick',
    });

    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.includes('54 minute cap'))).toBe(true);
  });

  it('tells the model only about the errors of the attempt it is fixing', async () => {
    // The first answer is wrong. The second one is right. The prompt that
    // asks for the fix must carry the errors of the first attempt and not
    // the history of every attempt before it.
    client.completePlan
      .mockResolvedValueOnce(answer(JSON.stringify({ plans: [planFor('2026-01-03', 'Wrong day.')] })))
      .mockResolvedValueOnce(answer(JSON.stringify({ plans: [planFor('2026-01-01', 'First day.')] })));

    const result = await planNextDay({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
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
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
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

  it('keeps the notes that travel to the next night on one line', async () => {
    // The notes are rendered as a list in the next prompt. A key the model
    // wrote with a line break in it must not become a section of that
    // prompt, and the error that names it must be one line too.
    const plan = planFor('2026-01-01', 'A day.');
    plan.replyLines['bad\nkey'] = plan.replyLines.f1!;
    client.completePlan.mockResolvedValue(answer(JSON.stringify({ plans: [plan] })));

    const result = await planNextDay({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01'],
      daysMissed: 0,
    });

    expect(result.ok).toBe(false);
    expect(result.issues.every((issue) => !issue.includes('\n'))).toBe(true);
  });

  it('tells the model why the day is being rewritten', async () => {
    // A mid-day wake happens because something changed. The model cannot see
    // the override, the trigger or the request, so the reason has to travel
    // with the call.
    client.completePlan.mockResolvedValue(
      answer(JSON.stringify({ plans: [planFor('2026-01-01', 'First day.')] })),
    );

    const result = await planNextDay({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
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

  it('carries the handoff the last runs left behind', async () => {
    // plan.md 12.3 — the handoff is how the next run starts with context
    // without rereading the history. The note the day close wrote is in the
    // prompt of the call that follows it.
    client.completePlan.mockResolvedValue(
      answer(JSON.stringify({ plans: [planFor('2026-01-01', 'First day.')] })),
    );

    const files = createMemoryFiles(Date.now()).map((file) =>
      file.path === 'scratch/notes-to-self.md'
        ? makeFile(
            file.path,
            file.description,
            '## notes\n- 2025-12-31: focus run · cleared Morning run · the knee was off\n',
            Date.now(),
          )
        : file,
    );

    await planNextDay({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01'],
      daysMissed: 0,
      memory: { files },
    });

    const call = client.completePlan.mock.calls[0]?.[1] as { messages: Array<{ content: string }> };
    expect(call.messages[0]?.content).toContain('# Handoff from the last runs');
    expect(call.messages[0]?.content).toContain('the knee was off');
  });

  it('counts the days it missed with a noun that agrees', async () => {
    // The reason the run happened is a number the model reads. "1 days
    // missed" is wrong for every number: it says "one days" when there is
    // one day.
    client.completePlan.mockResolvedValue(
      answer(JSON.stringify({ plans: [planFor('2026-01-01', 'First day.')] })),
    );

    await planNextDay({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01'],
      daysMissed: 1,
    });

    const call = client.completePlan.mock.calls[0]?.[1] as { messages: Array<{ content: string }> };
    expect(call.messages[0]?.content).toContain('1 day missed');
    expect(call.messages[0]?.content).not.toContain('1 days missed');
  });

  it('carries the days that look like the one that closed', async () => {
    // plan.md 6.3 step 2 and 17.6 — the similar past days are the evidence
    // the next day is written against.
    client.completePlan.mockResolvedValue(
      answer(JSON.stringify({ plans: [planFor('2026-01-01', 'First day.')] })),
    );

    const state = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    state.history = [
      {
        date: '2025-12-20',
        dayType: 'normal',
        focus: 'A run before work.',
        focusNeed: 'physiological',
        daysMissed: 0,
        quests: [
          {
            questId: 'q1',
            title: 'Morning run',
            needTag: 'physiological',
            state: 'completed',
            predicted: 0.8,
            actual: 1,
            usedTwoMinute: false,
          },
        ],
        dungeons: [],
        rewards: { xp: 40, gold: 10, keys: 1 },
        penalties: { xp: 0, gold: 0, rankDrop: false },
      },
      {
        date: '2025-12-31',
        dayType: 'normal',
        focus: 'A run before work.',
        focusNeed: 'physiological',
        daysMissed: 0,
        quests: [],
        dungeons: [],
        rewards: { xp: 0, gold: 0, keys: 0 },
        penalties: { xp: 0, gold: 0, rankDrop: false },
      },
    ];

    await planNextDay({
      state,
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01'],
      daysMissed: 0,
      digest: state.history[1],
    });

    const call = client.completePlan.mock.calls[0]?.[1] as { messages: Array<{ content: string }> };
    expect(call.messages[0]?.content).toContain('# Days like this one');
    expect(call.messages[0]?.content).toContain('2025-12-20');
  });

  it('refuses two days of the same plan that share a dungeon', async () => {
    // plan.md 17 — the dungeon is checked like the quest. Two days running
    // the same dungeon is the repeat the rule exists for.
    const first = planFor('2026-01-01', 'First day.');
    const second = planFor('2026-01-02', 'Second day.');
    second.dungeons[0]!.name = first.dungeons[0]!.name;
    second.dungeons[0]!.theme = first.dungeons[0]!.theme;

    client.completePlan.mockResolvedValue(answer(JSON.stringify({ plans: [first, second] })));

    const result = await planNextDay({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01', '2026-01-02'],
      daysMissed: 0,
    });

    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.includes('share a dungeon'))).toBe(true);
  });

  it("keeps yesterday's day as the fallback when the model cannot be reached", async () => {
    // plan.md 6.3b — the fallback is yesterday's day, made lighter. It
    // repeats the dungeon on purpose, so the anti-repetition cannot refuse
    // it: the day must never go dark.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    const yesterday = planFor('2025-12-31', 'Yesterday.');
    world.lastPlan = yesterday;
    world.history = [
      {
        date: '2025-12-31',
        dayType: 'normal',
        focus: 'Yesterday.',
        focusNeed: 'physiological',
        daysMissed: 0,
        quests: [
          {
            questId: 'f1',
            title: 'Morning walk',
            needTag: 'physiological',
            state: 'completed',
            predicted: 0.8,
            actual: 1,
          },
        ],
        dungeons: [
          {
            dungeonId: 'd1',
            name: yesterday.dungeons[0]!.name,
            theme: yesterday.dungeons[0]!.theme,
            state: 'cleared',
            floorsCleared: 2,
            floorsTotal: 2,
          },
        ],
        rewards: { xp: 40, gold: 20, keys: 1 },
        penalties: { xp: 0, gold: 0, rankDrop: false },
      },
    ];

    client.completePlan.mockRejectedValue(new Error('the model is unreachable'));

    const result = await planNextDay({
      state: world,
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01'],
      daysMissed: 0,
    });

    expect(result.ok).toBe(true);
    expect(result.usedFallback).toBe(true);
  });

  it('tries again when the connection failed', async () => {
    // plan.md 18 — "Planning call fails... retry with specific validation
    // errors a limited number of times". A dropped connection is the most
    // likely failure and the most recoverable one: the night used to give up
    // on the first one and run yesterday's day.
    client.completePlan
      .mockRejectedValueOnce(new Error('the connection dropped'))
      .mockResolvedValueOnce(answer(JSON.stringify({ plans: [planFor('2026-01-01', 'First day.')] })));

    const result = await planNextDay({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01'],
      daysMissed: 0,
    });

    expect(result.ok).toBe(true);
    expect(result.attempts).toBe(2);
    expect(result.usedFallback).toBe(false);
  });

  it('does not try again when the provider refused the request', async () => {
    // A refused key is the same refusal twice. The night should not spend
    // three waits to learn that.
    client.completePlan.mockRejectedValue(new AIError('Planner request failed with 401', 401, '{}'));

    const result = await planNextDay({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01'],
      daysMissed: 0,
    });

    expect(result.attempts).toBe(1);
  });

  it('gives up on a connection that stays dead', async () => {
    // The user is waiting. One more try, and then the previous day runs:
    // three dead calls are three dead minutes.
    client.completePlan.mockRejectedValue(new Error('the connection dropped'));

    const result = await planNextDay({
      state: createWorld(new Date(2026, 0, 1, 7, 0).getTime()),
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01'],
      daysMissed: 0,
    });

    expect(result.attempts).toBe(2);
  });

  it('leaves the day alone when the call was cancelled', async () => {
    // A cancelled call is not a failed plan. The day stays as it is: no
    // fallback, no starter plan.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    world.lastPlan = planFor('2025-12-31', 'Yesterday.');

    client.completePlan.mockRejectedValue(
      new AIError('The planner call was cancelled', undefined, undefined, true),
    );

    const result = await planNextDay({
      state: world,
      settings,
      date: '2026-01-01',
      dates: ['2026-01-01'],
      daysMissed: 0,
    });

    expect(result.ok).toBe(false);
    expect(result.cancelled).toBe(true);
    expect(result.usedFallback).toBe(false);
    expect(result.plan).toBeUndefined();
  });
});

describe('the weekly review', () => {
  beforeEach(() => {
    client.completeStructured.mockReset();
  });

  it('says the model answered when the answer did not fit', async () => {
    // The model was reached. The review ran; the answer was wrong. The week
    // is spent.
    client.completeStructured.mockResolvedValue(answer(JSON.stringify({ nonsense: true })));

    const result = await runWeeklyReview({
      state: createWorld(new Date(2026, 0, 8, 7, 0).getTime()),
      settings,
      daysSinceReview: 7,
    });

    expect(result.ok).toBe(false);
    expect(result.reached).toBe(true);
  });

  it('says the model was never reached when the call failed', async () => {
    // A dropped connection is not a review. The review stays due, so one bad
    // night does not cost the user a week of review.
    client.completeStructured.mockRejectedValue(new Error('the connection dropped'));

    const result = await runWeeklyReview({
      state: createWorld(new Date(2026, 0, 8, 7, 0).getTime()),
      settings,
      daysSinceReview: 7,
    });

    expect(result.ok).toBe(false);
    expect(result.reached).toBeUndefined();
  });
});
