/**
 * THE SYSTEM — the token budget.
 *
 * Source of truth: docs/plan.md 14.3 ("a token budget" among the world's
 * budgets) and 16.2 ("one strong-model call per day per user should land
 * around cents per month. Confirm with real token counts once the prompt
 * exists.").
 *
 * The promise is a number, so these tests are the number: the ledger counts
 * what was spent, the budget refuses what does not fit, and the prompt does
 * not grow without bound while the world grows.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const client = vi.hoisted(() => ({
  completePlan: vi.fn(),
  completeStructured: vi.fn(),
}));

vi.mock('../src/ai/client', async () => {
  const actual = await vi.importActual<typeof import('../src/ai/client')>('../src/ai/client');
  return {
    ...actual,
    completePlan: client.completePlan,
    completeStructured: client.completeStructured,
  };
});

import { planNextDay, setsForPrompt, profileForModel } from '../src/ai/planner';
import { nightlyPlanningPrompt } from '../src/ai/prompts/tasks';
import { TOKEN_BUDGET, QUESTION_ANSWER_LIMIT } from '../src/engine/budgets';
import {
  addSpend,
  canAfford,
  estimateCallTokens,
  estimateTokens,
  ledgerMonthKey,
  recordTokenSpend,
  spendOf,
  tokenBudgetLeft,
  tokenLedger,
} from '../src/engine/tokens';
import { createWorld, answerQuestion } from '../src/engine/world';
import { modelUsage, tokenCount } from '../src/domain/usage';
import { fallbackLine } from '../src/domain/lines';
import { createMemoryFiles } from '../src/memory/files';
import { validPlan } from './fixtures';

const settings = {
  baseUrl: 'https://example.test/v1',
  apiKey: 'k',
  model: 'm',
  maxTokens: 4096,
  temperature: 0.4,
};

const clock = new Date(2026, 0, 1, 7, 0);

function answer(text: string, totalTokens = 2000) {
  return {
    text,
    usage: {
      promptTokens: Math.round(totalTokens * 0.7),
      completionTokens: Math.round(totalTokens * 0.3),
      totalTokens,
      cachedPromptTokens: 0,
    },
  };
}

function planFor(date: string, focus: string) {
  const plan = validPlan({
    id: `plan-${date}`,
    date,
    focus,
    state: 'validated',
    decision: 'The day is written for what the user said.',
  });
  plan.dungeons[0]!.name = `The ${date} Court`;
  plan.dungeons[0]!.theme = `the court of ${date}`;
  return plan;
}

describe('what a call is worth', () => {
  it('counts four characters to a token', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('abcde')).toBe(2);
  });

  it('counts the system prompt, the request and the answer', () => {
    // The system prompt is sent on every call, and the answer may be as
    // large as the app says it may be. A ceiling that ignored either of them
    // would be a ceiling on something else.
    expect(estimateCallTokens('abcd', 'abcd', 100)).toBe(102);
  });

  it('names the month a ledger belongs to', () => {
    expect(ledgerMonthKey(clock)).toBe('2026-01');
  });
});

describe('the ledger', () => {
  it('starts empty', () => {
    const ledger = tokenLedger(createWorld(clock.getTime()), clock);
    expect(ledger.dayTokens).toBe(0);
    expect(ledger.monthTokens).toBe(0);
    expect(ledger.calls).toBe(0);
  });

  it('counts what a call cost', () => {
    const world = recordTokenSpend(
      createWorld(clock.getTime()),
      { promptTokens: 700, completionTokens: 300, totalTokens: 1000, calls: 1 },
      clock,
    );
    const ledger = tokenLedger(world, clock);
    expect(ledger.dayTokens).toBe(1000);
    expect(ledger.monthTokens).toBe(1000);
    expect(ledger.calls).toBe(1);
  });

  it('forgets yesterday', () => {
    // The day counter belongs to the day it was spent on. Yesterday's spend
    // is yesterday's.
    const world = recordTokenSpend(
      createWorld(clock.getTime()),
      { promptTokens: 700, completionTokens: 300, totalTokens: 1000, calls: 1 },
      clock,
    );
    const tomorrow = new Date(2026, 0, 2, 7, 0);
    const ledger = tokenLedger(world, tomorrow);
    expect(ledger.dayTokens).toBe(0);
    expect(ledger.calls).toBe(0);
    // The month is the same month, so the month's spend is still there.
    expect(ledger.monthTokens).toBe(1000);
  });

  it('forgets last month', () => {
    const world = recordTokenSpend(
      createWorld(clock.getTime()),
      { promptTokens: 700, completionTokens: 300, totalTokens: 1000, calls: 1 },
      clock,
    );
    const nextMonth = new Date(2026, 1, 1, 7, 0);
    const ledger = tokenLedger(world, nextMonth);
    expect(ledger.monthTokens).toBe(0);
  });

  it('adds the spend of a session', () => {
    const one = { promptTokens: 700, completionTokens: 300, totalTokens: 1000, calls: 1 };
    const two = { promptTokens: 400, completionTokens: 100, totalTokens: 500, calls: 1 };
    expect(addSpend(one, two)).toEqual({
      promptTokens: 1100,
      completionTokens: 400,
      totalTokens: 1500,
      calls: 2,
    });
  });
});

describe('the budget', () => {
  const empty = {
    date: '2026-01-01',
    month: '2026-01',
    dayTokens: 0,
    monthTokens: 0,
    calls: 0,
  };

  it('says how much is left', () => {
    const left = tokenBudgetLeft(empty);
    expect(left.perCall).toBe(TOKEN_BUDGET.perCall);
    expect(left.perNight).toBe(TOKEN_BUDGET.perNight);
    expect(left.perMonth).toBe(TOKEN_BUDGET.perMonth);
    expect(left.calls).toBe(TOKEN_BUDGET.callsPerNight);
  });

  it('counts a call by what the provider reported', () => {
    const spend = spendOf(
      { promptTokens: 5200, completionTokens: 1800, totalTokens: 7000 },
      99_999,
    );
    expect(spend.totalTokens).toBe(7000);
    expect(spend.calls).toBe(1);
  });

  it('counts a call by the estimate when the provider reported nothing', () => {
    // A local server, a proxy, an endpoint that leaves the usage field out.
    // A call that costs nothing in the ledger would let a night spend
    // without end, so the estimate stands in.
    const spend = spendOf(
      { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      6000,
    );
    expect(spend.totalTokens).toBe(6000);
    expect(spend.calls).toBe(1);
  });

  it('lets a call that fits', () => {
    expect(canAfford(empty, 1000).ok).toBe(true);
  });

  it('refuses a call that is too big on its own', () => {
    const refused = canAfford(empty, TOKEN_BUDGET.perCall + 1);
    expect(refused.ok).toBe(false);
    expect(refused.reason).toContain('One call');
  });

  it('refuses a call the night cannot pay for', () => {
    const spent = { ...empty, dayTokens: TOKEN_BUDGET.perNight - 10 };
    const refused = canAfford(spent, 100);
    expect(refused.ok).toBe(false);
    expect(refused.reason).toContain('night');
  });

  it('refuses a call the month cannot pay for', () => {
    const spent = { ...empty, monthTokens: TOKEN_BUDGET.perMonth - 10 };
    const refused = canAfford(spent, 100);
    expect(refused.ok).toBe(false);
    expect(refused.reason).toContain('month');
  });

  it('refuses another call when the night has made its calls', () => {
    const spent = { ...empty, calls: TOKEN_BUDGET.callsPerNight };
    const refused = canAfford(spent, 100);
    expect(refused.ok).toBe(false);
    expect(refused.reason).toContain('calls');
  });
});

describe('the nightly call', () => {
  beforeEach(() => {
    client.completePlan.mockReset();
    client.completeStructured.mockReset();
  });

  it('does not call when the budget is spent', async () => {
    // plan.md 14.3 — "When a budget is spent, tool calls fail with a clear
    // message and the AI adapts." The message is here, and the day falls
    // back to the plan the world already has.
    const world = createWorld(clock.getTime());
    world.tokens = {
      date: '2026-01-01',
      month: '2026-01',
      dayTokens: TOKEN_BUDGET.perNight,
      monthTokens: TOKEN_BUDGET.perNight,
      calls: TOKEN_BUDGET.callsPerNight,
    };

    const result = await planNextDay({
      state: world,
      settings,
      date: '2026-01-02',
      dates: ['2026-01-02'],
      daysMissed: 0,
      now: clock.getTime(),
    });

    expect(client.completePlan).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
    expect(result.budgetRefused).toBeTruthy();
  });

  it('says what the session cost', async () => {
    client.completePlan.mockResolvedValue(
      answer(JSON.stringify({ plans: [planFor('2026-01-02', 'A day.')] }), 5000),
    );

    const result = await planNextDay({
      state: createWorld(clock.getTime()),
      settings,
      date: '2026-01-02',
      dates: ['2026-01-02'],
      daysMissed: 0,
      now: clock.getTime(),
    });

    expect(result.ok).toBe(true);
    expect(result.spent?.totalTokens).toBe(5000);
    expect(result.spent?.calls).toBe(1);
  });

  it('spends the retry as well', async () => {
    // A rejected answer is worth one more try, and the retry is paid for
    // like any other call.
    client.completePlan
      .mockResolvedValueOnce(answer(JSON.stringify({ plans: [planFor('2026-01-03', 'Wrong.')] }), 3000))
      .mockResolvedValueOnce(answer(JSON.stringify({ plans: [planFor('2026-01-02', 'Right.')] }), 2000));

    const result = await planNextDay({
      state: createWorld(clock.getTime()),
      settings,
      date: '2026-01-02',
      dates: ['2026-01-02'],
      daysMissed: 0,
      now: clock.getTime(),
    });

    expect(result.ok).toBe(true);
    expect(result.spent?.totalTokens).toBe(5000);
    expect(result.spent?.calls).toBe(2);
  });

  it('sends the shorter prompt when it asks for a fix', async () => {
    // The retry answers "these are the errors in the plan you just wrote",
    // and none of the errors are about the memory map or the collection. So
    // the retry does not pay for them.
    client.completePlan
      .mockResolvedValueOnce(answer(JSON.stringify({ plans: [planFor('2026-01-03', 'Wrong.')] })))
      .mockResolvedValueOnce(answer(JSON.stringify({ plans: [planFor('2026-01-02', 'Right.')] })));

    await planNextDay({
      state: createWorld(clock.getTime()),
      settings,
      date: '2026-01-02',
      dates: ['2026-01-02'],
      daysMissed: 0,
      now: clock.getTime(),
    });

    const first = client.completePlan.mock.calls[0]?.[1]?.messages?.[0]?.content ?? '';
    const second = client.completePlan.mock.calls[1]?.[1]?.messages?.[0]?.content ?? '';
    expect(first).toContain('# Map');
    expect(second).not.toContain('# Map');
    expect(second.length).toBeLessThan(first.length);
  });
});

describe('the prompt does not grow with the world', () => {
  it('a full night still fits the budget', async () => {
    // The ceiling is only honest if a real night fits inside it. The world
    // here is the largest one the app can have: a full reading, twelve
    // stats, forty codex entries and twenty sets. If the prompt outgrows the
    // ceiling, the night stops being written and this test is what says so.
    client.completePlan.mockResolvedValue(
      answer(JSON.stringify({ plans: [planFor('2026-01-02', 'A day.')] }), 5000),
    );

    const world = createWorld(clock.getTime());
    world.stats = Array.from({ length: 12 }, (_, i) => ({
      id: `stat-${i}`,
      name: `Stat ${i}`,
      value: i * 3,
      evidence: `evidence ${i}`,
      delta: 1,
      history: [],
    }));
    world.codex = Array.from({ length: 40 }, (_, i) => ({
      id: `item-${i}`,
      setId: `set-${i % 4}`,
      name: `Item ${i}`,
      description: `a thing the user won, number ${i}`,
      rarity: 'rare' as const,
      glyph: '◆',
    }));
    world.codexSets = Array.from({ length: 20 }, (_, i) => ({
      id: `set-${i}`,
      name: `Set ${i}`,
      theme: `theme ${i}`,
      size: 8,
      completionReward: `keeper ${i}`,
      entries: [],
    }));
    world.profile.reading = {
      letter: 'A letter about the user.',
      goals: ['Goal one', 'Goal two'],
      baseline: 'The baseline.',
      schedule: 'The schedule.',
      constraints: Array.from({ length: 20 }, (_, i) => `constraint ${i}`),
      works: Array.from({ length: 20 }, (_, i) => `work ${i}`),
      fails: Array.from({ length: 20 }, (_, i) => `fail ${i}`),
      avoid: Array.from({ length: 20 }, (_, i) => `avoid ${i}`),
      observations: Array.from({ length: 20 }, (_, i) => `observation ${i}`),
    };

    const result = await planNextDay({
      state: world,
      settings,
      date: '2026-01-02',
      dates: ['2026-01-02'],
      daysMissed: 0,
      memory: { files: createMemoryFiles(clock.getTime()) },
      now: clock.getTime(),
    });

    expect(result.ok).toBe(true);
    const request = client.completePlan.mock.calls[0]?.[1];
    const system = request?.system ?? '';
    const user = request?.messages?.[0]?.content ?? '';
    expect(estimateCallTokens(system, user, settings.maxTokens)).toBeLessThanOrEqual(
      TOKEN_BUDGET.perCall,
    );
  });

  it('teaches the shape of a two-day answer once', () => {
    // The shape is the same for both days. It used to be taught twice, and
    // the second copy was the same two thousand tokens with another date in
    // it.
    const one = nightlyPlanningPrompt({
      date: '2026-01-01',
      dates: ['2026-01-01'],
      mode: 'standard',
      persona: 'system',
      daysMissed: 0,
      recentQuestTitles: [],
      maxDailyEffortMinutes: 180,
    });
    const two = nightlyPlanningPrompt({
      date: '2026-01-01',
      dates: ['2026-01-01', '2026-01-02'],
      mode: 'standard',
      persona: 'system',
      daysMissed: 0,
      recentQuestTitles: [],
      maxDailyEffortMinutes: 180,
    });
    expect(two.length).toBeLessThan(one.length * 1.5);
    expect(two).toContain('2026-01-02');
  });

  it('carries the sets that still matter and the names of the rest', () => {
    const sets = Array.from({ length: 30 }, (_, i) => ({
      id: `set-${i}`,
      name: `Set ${i}`,
      theme: `theme ${i}`,
      size: 8,
      completionReward: `keeper ${i}`,
    }));
    const chosen = setsForPrompt(sets, ['set-0', 'set-1']);

    // The sets that are still open are carried in full.
    expect(chosen.detailed.some((set) => set.id === 'set-29')).toBe(true);
    // The ones that are not carried are named, so the model does not rename
    // a set it was not shown.
    expect(chosen.names).toContain('Set 0');
    expect(chosen.detailed.length).toBeLessThanOrEqual(12);
  });

  it('carries the recent lines of the reading', () => {
    const world = createWorld(clock.getTime());
    world.profile.reading = {
      letter: '',
      goals: [],
      baseline: '',
      schedule: '',
      constraints: Array.from({ length: 20 }, (_, i) => `constraint ${i}`),
      works: [],
      fails: [],
      avoid: [],
      observations: [],
    };
    const profile = profileForModel(world.profile);
    expect(profile.constraints).toHaveLength(8);
    expect(profile.constraints[7]).toBe('constraint 19');
  });
});

describe('the world does not grow without bound', () => {
  it('keeps a working set of the answers', () => {
    // The world's copy of the answers is a working set: the prompt reads the
    // last few, the review reads the week's, and the memory keeps the words.
    // The world is saved and parsed on every change.
    let world = createWorld(clock.getTime());
    for (let i = 0; i < QUESTION_ANSWER_LIMIT + 5; i += 1) {
      world = answerQuestion(world, `card-${i}`, 'Yes', clock.getTime() + i);
    }
    expect(world.questionAnswers).toHaveLength(QUESTION_ANSWER_LIMIT);
    expect(world.questionAnswers[0]?.cardId).toBe('card-5');
  });
});

describe('the day says why it is a fallback', () => {
  it('says the budget when the budget is spent', () => {
    // plan.md 14.3 — the budget fails with a clear message. The day carries
    // the reason, so the screen can say which of the three failures it was.
    const line = fallbackLine(
      { ...validPlan({ date: '2026-01-01' }), fallback: true, fallbackReason: 'budget' },
      true,
    );
    expect(line).toContain('budget');
  });

  it('says the model when the model could not be reached', () => {
    const line = fallbackLine(
      { ...validPlan({ date: '2026-01-01' }), fallback: true, fallbackReason: 'unreachable' },
      true,
    );
    expect(line).toContain('reach the model');
  });

  it('says that there is no model when there is none', () => {
    const line = fallbackLine(
      { ...validPlan({ date: '2026-01-01' }), fallback: true, fallbackReason: 'budget' },
      false,
    );
    expect(line).toContain('No model set up');
  });

  it('says that the night did not write the day when there is no reason', () => {
    // The model wrote the other day of a two-day answer and left this one
    // out. "Couldn't plan the day" would be a lie: the night worked.
    const line = fallbackLine({ ...validPlan({ date: '2026-01-01' }), fallback: true }, true);
    expect(line).toContain('did not write this day');
  });

  it('has no line when the day is not a fallback', () => {
    expect(fallbackLine(validPlan({ date: '2026-01-01' }), true)).toBeUndefined();
  });
});

describe('the planner owns the reason', () => {
  beforeEach(() => {
    client.completePlan.mockReset();
    client.completeStructured.mockReset();
  });

  it('says the budget when the budget said no', async () => {
    // The day says which of the three failures it was, and the planner is
    // the only place that knows.
    const world = createWorld(clock.getTime());
    world.tokens = {
      date: '2026-01-01',
      month: '2026-01',
      dayTokens: TOKEN_BUDGET.perNight,
      monthTokens: TOKEN_BUDGET.perNight,
      calls: TOKEN_BUDGET.callsPerNight,
    };

    const result = await planNextDay({
      state: world,
      settings,
      date: '2026-01-02',
      dates: ['2026-01-02'],
      daysMissed: 0,
      now: clock.getTime(),
    });

    expect(result.reason).toBe('budget');
  });

  it('says the model when the model could not be reached', async () => {
    client.completePlan.mockRejectedValue(new Error('the model is unreachable'));

    const result = await planNextDay({
      state: createWorld(clock.getTime()),
      settings,
      date: '2026-01-02',
      dates: ['2026-01-02'],
      daysMissed: 0,
      now: clock.getTime(),
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('unreachable');
  });

  it('says the answer when the answer did not fit the day', async () => {
    // The model answered and the validator refused it. That is a different
    // fact from a model that could not be reached.
    client.completePlan.mockResolvedValue(
      answer(JSON.stringify({ plans: [{ ...planFor('2026-01-02', 'A day.'), focus: '' }] })),
    );

    const result = await planNextDay({
      state: createWorld(clock.getTime()),
      settings,
      date: '2026-01-02',
      dates: ['2026-01-02'],
      daysMissed: 0,
      now: clock.getTime(),
    });

    expect(result.reason).toBe('invalid');
  });

  it('has no reason when the night wrote the day', async () => {
    client.completePlan.mockResolvedValue(
      answer(JSON.stringify({ plans: [planFor('2026-01-02', 'A day.')] })),
    );

    const result = await planNextDay({
      state: createWorld(clock.getTime()),
      settings,
      date: '2026-01-02',
      dates: ['2026-01-02'],
      daysMissed: 0,
      now: clock.getTime(),
    });

    expect(result.ok).toBe(true);
    expect(result.reason).toBeUndefined();
  });
});

describe('what the Settings screen says', () => {
  it('counts the tokens in figures', () => {
    expect(tokenCount(0)).toBe('0 tokens');
    expect(tokenCount(1)).toBe('1 token');
    expect(tokenCount(1240)).toBe('1,240 tokens');
  });

  it('says nothing has been spent yet', () => {
    const usage = modelUsage(createWorld(clock.getTime()), clock);
    expect(usage.value).toBe('Nothing yet');
    expect(usage.lines.some((line) => line.label === 'Today')).toBe(true);
  });

  it('says what today cost', () => {
    const world = recordTokenSpend(
      createWorld(clock.getTime()),
      { promptTokens: 700, completionTokens: 300, totalTokens: 1000, calls: 1 },
      clock,
    );
    const usage = modelUsage(world, clock);
    expect(usage.value).toBe('1,000 tokens');
  });
});
