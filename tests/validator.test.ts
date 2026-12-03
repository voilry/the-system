import { describe, expect, it } from 'vitest';

import { PLAN_LIMITS, TIMER_BOUNDS } from '../src/engine/budgets';
import { jaccardSimilarity, scaleDownPlan, validatePlan } from '../src/engine/validator';
import { validPlan } from './fixtures';

const context = { mode: 'standard' as const };

describe('validatePlan', () => {
  it('accepts a well formed plan', () => {
    const result = validatePlan(validPlan(), context);
    expect(result.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.plan?.state).toBe('validated');
  });

  it('rejects a timer outside the bounds', () => {
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.timer = { kind: 'start-within', minutes: TIMER_BOUNDS['start-within'].max + 1 };
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path.endsWith('timer.minutes'))).toBe(true);
  });

  it('requires a deadline on a finish-by quest', () => {
    const plan = validPlan();
    plan.dungeons[0]!.floors[1]!.timer = { kind: 'finish-by', minutes: 45 };
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path.endsWith('timer.deadline'))).toBe(true);
  });

  it('rejects a reward above the mode ceiling', () => {
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.reward = { xp: 5000, gold: 20, keys: 1 };
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path.endsWith('reward'))).toBe(true);
  });

  it('rejects more active dungeons than the cap', () => {
    const plan = validPlan();
    const second = JSON.parse(JSON.stringify(plan.dungeons[0]));
    second.id = 'd2';
    plan.dungeons.push(second);
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'dungeons')).toBe(true);
  });

  it('rejects a wake trigger that would fire at once', () => {
    const plan = validPlan();
    plan.wakeTriggers.push({ id: 'w1', reason: 'plan-authored', condition: { type: 'always' } });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'wakeTriggers.w1.condition')).toBe(true);
  });

  it('rejects a reroll that names a quest the day does not have', () => {
    // The shelf must not sell what the code cannot deliver.
    const plan = validPlan();
    plan.marketStock = [
      {
        id: 'm1',
        name: 'Reroll',
        type: 'quest-reroll',
        price: 100,
        currency: 'gold',
        description: 'Swap a quest for its smaller version.',
        effect: { type: 'reroll-quest', questId: 'nothing-here' },
      },
    ];
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'marketStock.m1.effect')).toBe(true);
  });

  it('accepts a reroll that names a quest of the day', () => {
    const plan = validPlan();
    plan.marketStock = [
      {
        id: 'm2',
        name: 'Reroll',
        type: 'quest-reroll',
        price: 100,
        currency: 'gold',
        description: 'Swap a quest for its smaller version.',
        effect: { type: 'reroll-quest', questId: 'f1' },
      },
    ];
    const result = validatePlan(plan, context);
    expect(result.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
  });

  it('rejects a free shard item', () => {
    // Shards obey the same price floor as everything else. A free shard
    // exchange is a free guaranteed pull, and the shards stop being a sink.
    const plan = validPlan();
    plan.marketStock = [
      {
        id: 'm4',
        name: 'Shard exchange',
        type: 'shard-exchange',
        price: 0,
        currency: 'shards',
        description: 'Trades shards for one rare or better collectible.',
      },
    ];
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'marketStock.m4.price')).toBe(true);
  });

  it('rejects a rest-day pass that names another day', () => {
    const plan = validPlan();
    plan.marketStock = [
      {
        id: 'm3',
        name: 'Rest day',
        type: 'rest-day-pass',
        price: 100,
        currency: 'gold',
        description: 'Withdraws the unfinished quests.',
        effect: { type: 'rest-day', date: '2026-02-01' },
      },
    ];
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'marketStock.m3.effect')).toBe(true);
  });

  it('rejects a broken clock inside a condition', () => {
    // The clock is read when the day runs. A broken one means the event
    // never fires and nobody can say why.
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      condition: { type: 'scroll-minutes-after', minutes: 45, after: '25:00' },
      quest: JSON.parse(JSON.stringify(plan.dungeons[0]!.floors[0])),
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'sealed.i1.condition')).toBe(true);
  });

  it('rejects a sealed question card that cannot be answered', () => {
    // The card is shown on the same sheet as any other card. A choice card
    // with no options opens a sheet with a prompt and nothing else.
    const plan = validPlan();
    plan.sealed.push({
      id: 'q9',
      kind: 'question',
      window: { start: '13:00', end: '14:00' },
      question: {
        id: 'q9-card',
        type: 'single-choice',
        prompt: 'How is the energy today?',
        reason: 'learning: daily energy',
      },
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'sealed.q9.question.options')).toBe(true);
  });

  it('rejects a sealed question event with no card at all', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'q10',
      kind: 'question',
      window: { start: '13:00', end: '14:00' },
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'sealed.q10.question')).toBe(true);
  });

  it('warns about a card that offers a list instead of a question', () => {
    // The card still works — the sheet scrolls — but a card with seven
    // answers under it is a list, and the log should say so.
    const plan = validPlan();
    plan.questionCards.push({
      id: 'wide',
      type: 'single-choice',
      prompt: 'What is the plan?',
      reason: 'learning: the day',
      options: Array.from({ length: PLAN_LIMITS.maxQuestionOptions + 1 }, (_, index) => ({
        id: `o${index}`,
        label: `Answer ${index}`,
      })),
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(true);
    const issue = result.issues.find((entry) => entry.path === 'questionCards.wide.options');
    expect(issue?.severity).toBe('warning');
  });

  /* ---------------- the sealed quests answer to the same rules ---------------- */

  it('holds a sealed quest to the safety floor', () => {
    // A sealed quest arrives unannounced, often at the worst moment. It is
    // the last place the floor has to hold.
    const plan = validPlan();
    const hidden = JSON.parse(JSON.stringify(plan.dungeons[0]!.floors[0]!));
    hidden.id = 'hidden-1';
    hidden.title = 'Drink nothing';
    hidden.objective = 'Drink nothing but water for a day.';
    hidden.target = { value: 1, unit: 'litres' };
    plan.sealed.push({
      id: 'h1',
      kind: 'hidden-quest',
      window: { start: '13:00', end: '14:00' },
      quest: hidden,
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path.startsWith('sealed.h1.quest'))).toBe(true);
  });

  it('refuses a training load in a sealed quest while an injury is reported', () => {
    const plan = validPlan();
    const hidden = JSON.parse(JSON.stringify(plan.dungeons[0]!.floors[0]!));
    hidden.id = 'hidden-2';
    hidden.title = 'Twenty reps';
    hidden.objective = 'Twenty reps of anything, now.';
    hidden.target = { value: 20, unit: 'reps' };
    hidden.timer = { kind: 'start-within', minutes: 10 };
    plan.sealed.push({
      id: 'h2',
      kind: 'hidden-quest',
      window: { start: '13:00', end: '14:00' },
      quest: hidden,
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(true);
    const withInjury = validatePlan(plan, { ...context, injuryReported: true });
    expect(withInjury.ok).toBe(false);
    expect(withInjury.issues.some((issue) => issue.message.includes('injury'))).toBe(true);
  });

  it('bounds the timer of a sealed quest', () => {
    // The hidden quest is a quest like any other: the same bounds apply.
    const plan = validPlan();
    const hidden = JSON.parse(JSON.stringify(plan.dungeons[0]!.floors[0]!));
    hidden.id = 'hidden-3';
    hidden.timer = { kind: 'start-within', minutes: 600 };
    plan.sealed.push({
      id: 'h3',
      kind: 'hidden-quest',
      window: { start: '13:00', end: '14:00' },
      quest: hidden,
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'sealed.h3.quest.timer.minutes')).toBe(true);
  });

  it('counts a sealed quest in the effort cap', () => {
    // The day promises more work than the cap allows.
    const plan = validPlan();
    const hidden = JSON.parse(JSON.stringify(plan.dungeons[0]!.floors[0]!));
    hidden.id = 'hidden-4';
    hidden.timer = { kind: 'start-within', minutes: 120 };
    hidden.target = { value: 20, unit: 'pages' };
    plan.sealed.push({
      id: 'h4',
      kind: 'hidden-quest',
      window: { start: '13:00', end: '14:00' },
      quest: hidden,
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    const issue = result.issues.find((entry) => entry.path === 'quests' && entry.message.includes('effort'));
    expect(issue?.message).toContain('sealed quests included');
  });

  it('keeps a sealed quest out of the anti-repetition rule', () => {
    // A hidden quest that repeats yesterday's quest is still a repeat.
    const plan = validPlan();
    const hidden = JSON.parse(JSON.stringify(plan.dungeons[0]!.floors[0]!));
    hidden.id = 'hidden-5';
    plan.sealed.push({
      id: 'h5',
      kind: 'hidden-quest',
      window: { start: '13:00', end: '14:00' },
      quest: hidden,
    });
    const result = validatePlan(plan, { ...context, recentQuestTexts: ['Morning walk Walk before the sun gets high.'] });
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'sealed.h5.quest.title')).toBe(true);
  });

  /* ---------------- the override moves the ceiling ---------------- */

  it('holds the day to the effort cap of the override', () => {
    // The prompt teaches the lighter number. Code holds the line.
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.timer = { kind: 'start-within', minutes: 100 };
    plan.dungeons[0]!.floors[0]!.target = { value: 20, unit: 'pages' };
    const plain = validatePlan(plan, context);
    expect(plain.ok).toBe(true);
    const sick = validatePlan(plan, { ...context, override: 'sick' });
    expect(sick.ok).toBe(false);
    expect(sick.issues.some((issue) => issue.message.includes('override'))).toBe(true);
  });

  it('refuses a contingency effect the engine cannot run', () => {
    // The schema used to accept a "reroll" and an "unlock" effect. The
    // engine never ran either of them, so a rule written that way looked
    // complete and did nothing.
    const plan = validPlan();
    plan.contingencies.push({
      id: 'r1',
      condition: { type: 'always' },
      effect: { type: 'reroll', refId: 'f1' } as never,
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
  });

  it('rejects a broken clock inside a contingency', () => {
    const plan = validPlan();
    plan.contingencies.push({
      id: 'c1',
      condition: { type: 'time-after', time: 'noon' },
      effect: { type: 'reveal', refId: plan.sealed[0]?.id ?? '' },
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'contingencies.c1.condition')).toBe(true);
  });

  it('rejects a wake trigger with no condition', () => {
    const plan = validPlan();
    plan.wakeTriggers.push({ id: 'w2', reason: 'plan-authored' });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'wakeTriggers.w2.condition')).toBe(true);
  });

  it('accepts a wake trigger that waits for its moment', () => {
    const plan = validPlan();
    plan.wakeTriggers.push({
      id: 'w3',
      reason: 'schedule-change',
      condition: { type: 'time-after', time: '18:00' },
    });
    const result = validatePlan(plan, context);
    expect(result.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
  });

  it('warns when the plan carries no reason', () => {
    const plan = validPlan();
    const result = validatePlan(plan, context);
    const issue = result.issues.find((entry) => entry.path === 'decision');
    expect(issue?.severity).toBe('warning');
    // A warning does not block the day.
    expect(result.ok).toBe(true);
  });

  it('keeps the reason the plan gave', () => {
    const plan = validPlan({ decision: 'The morning run carries the day.' });
    const result = validatePlan(plan, context);
    expect(result.plan?.decision).toBe('The morning run carries the day.');
    expect(result.issues.some((entry) => entry.path === 'decision')).toBe(false);
  });

  it('rejects a boss floor that is not last', () => {
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.isBoss = true;
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes('boss floor'))).toBe(true);
  });

  it('rejects a day that exceeds the effort budget', () => {
    const plan = validPlan();
    for (let i = 0; i < 6; i += 1) {
      const floor = { ...plan.dungeons[0]!.floors[0]!, id: `x${i}`, timer: { kind: 'start-within' as const, minutes: 60 } };
      plan.quests.push(floor);
    }
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes('Daily effort'))).toBe(true);
  });

  it('rejects more interrupts than the daily cap', () => {
    const plan = validPlan();
    for (let i = 0; i < PLAN_LIMITS.maxInterruptEventsPerDay + 1; i += 1) {
      plan.sealed.push({
        id: `i${i}`,
        kind: 'interrupt',
        window: { start: '13:00', end: '14:00' },
        quest: { ...plan.dungeons[0]!.floors[0]!, id: `iq${i}`, timer: { kind: 'start-within', minutes: 3 } },
      });
    }
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes('interrupts per day'))).toBe(true);
  });

  it('rejects an interrupt that is too big', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      quest: { ...plan.dungeons[0]!.floors[0]!, id: 'iq1', timer: { kind: 'start-within', minutes: 30 } },
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes('Interrupts are small'))).toBe(true);
  });

  it('rejects a quest without reply lines', () => {
    const plan = validPlan();
    delete plan.replyLines.f1;
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path.includes('replyLines'))).toBe(true);
  });

  it('rejects two quests with the same title', () => {
    const plan = validPlan();
    plan.quests.push({ ...plan.dungeons[0]!.floors[0]!, id: 'dup' });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes('share a title'))).toBe(true);
  });

  it('rejects a starvation style quest on the safety floor', () => {
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.objective = 'Skip all food today and push through.';
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes('Safety floor'))).toBe(true);
  });

  it('rejects training load while an injury is reported', () => {
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.target = { value: 5, unit: 'km' };
    const result = validatePlan(plan, { mode: 'standard', injuryReported: true });
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes('injury'))).toBe(true);
  });

  it('forces a recovery day after three full days', () => {
    const plan = validPlan({ dayType: 'normal' });
    const result = validatePlan(plan, { mode: 'standard', consecutiveNonRestDays: 3 });
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path === 'dayType')).toBe(true);
  });

  it('rejects a quest too similar to a recent one', () => {
    const plan = validPlan();
    const result = validatePlan(plan, {
      mode: 'standard',
      recentQuestTexts: ['Morning walk before the sun gets high physiological'],
    });
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes('Too close'))).toBe(true);
  });

  it('rejects a dungeon that was already run', () => {
    // plan.md 17 — the dungeon is embedded and checked like the quest.
    const plan = validPlan();
    const result = validatePlan(plan, {
      mode: 'standard',
      recentDungeons: [{ name: plan.dungeons[0]!.name, theme: plan.dungeons[0]!.theme }],
    });
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes('already run'))).toBe(true);
  });

  it('rejects two dungeons in one plan that share a name', () => {
    const plan = validPlan();
    plan.dungeons.push({
      ...plan.dungeons[0]!,
      id: 'd2',
    });
    const result = validatePlan(plan, { mode: 'standard' });
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes('share a name'))).toBe(true);
  });

  it('accepts a dungeon that is new', () => {
    const plan = validPlan();
    const result = validatePlan(plan, {
      mode: 'standard',
      recentDungeons: [{ name: 'The Glass Corridor', theme: 'A walk through a hallway of light.' }],
    });
    expect(result.ok).toBe(true);
  });

  it('rejects usage-data verification when the signal is not shared', () => {
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.verification = 'usage-data';
    const result = validatePlan(plan, { mode: 'standard', sharedUsage: false });
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path.endsWith('verification'))).toBe(true);
  });

  it('rejects a market price outside the bounds', () => {
    const plan = validPlan();
    plan.marketStock.push({
      id: 'm1',
      name: 'Streak shield',
      type: 'streak-shield',
      price: 99999,
      currency: 'gold',
      description: 'Absorbs one missed day.',
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path.includes('marketStock'))).toBe(true);
  });

  it('warns when the day prediction misses the mode target', () => {
    const plan = validPlan({ predictions: { dayCompletion: 0.1 } });
    for (const floor of plan.dungeons[0]!.floors) floor.predictedCompletion = 0.1;
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(true);
    expect(result.issues.some((issue) => issue.severity === 'warning')).toBe(true);
  });

  it('rejects a sealed quest that pays more than the ceiling', () => {
    // A sealed quest is paid when it is cleared. A reward written outside
    // the ceiling would be a real payout outside the economy.
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      quest: {
        ...plan.dungeons[0]!.floors[0]!,
        id: 'iq1',
        timer: { kind: 'start-within', minutes: 3 },
        reward: { xp: 5000, gold: 20, keys: 1 },
      },
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path.includes('iq1') && issue.path.endsWith('reward'))).toBe(true);
  });

  it('rejects a sealed quest whose stake is above the ceiling', () => {
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      quest: {
        ...plan.dungeons[0]!.floors[0]!,
        id: 'iq1',
        timer: { kind: 'start-within', minutes: 3 },
        stakes: { xp: 5000, gold: 0, keys: 0 },
      },
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path.includes('iq1') && issue.path.endsWith('stakes'))).toBe(true);
  });

  it('counts the sealed quests in the daily reward budget', () => {
    // The day can pay the sealed quests as well: a hidden quest joins the
    // day when its window opens and an interrupt brings its own quest.
    const plan = validPlan();
    for (let i = 0; i < 6; i += 1) {
      plan.quests.push({
        ...plan.dungeons[0]!.floors[0]!,
        id: `x${i}`,
        title: `Stand ${i}`,
        reward: { xp: 120, gold: 60, keys: 1 },
      });
    }
    const before = validatePlan(plan, context);
    expect(before.ok).toBe(false);
    expect(before.issues.some((issue) => issue.message.includes('Daily reward total'))).toBe(true);

    plan.sealed.push({
      id: 'i1',
      kind: 'interrupt',
      window: { start: '13:00', end: '14:00' },
      quest: {
        ...plan.dungeons[0]!.floors[0]!,
        id: 'iq1',
        timer: { kind: 'start-within', minutes: 3 },
        reward: { xp: 120, gold: 60, keys: 1 },
      },
    });
    const after = validatePlan(plan, context);
    expect(after.ok).toBe(false);
    expect(after.issues.some((issue) => issue.message.includes('sealed quests included'))).toBe(true);
  });

  it('rejects a sealed quest that shares its id with a quest of the day', () => {
    // The runtime table is keyed by id, so one of the two is swallowed and
    // the day counts the quest twice.
    const plan = validPlan();
    plan.sealed.push({
      id: 'i1',
      kind: 'hidden-quest',
      window: { start: '13:00', end: '14:00' },
      quest: { ...plan.dungeons[0]!.floors[0]!, timer: { kind: 'start-within', minutes: 30 } },
    });
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes('share its id'))).toBe(true);
  });
});

describe('jaccardSimilarity', () => {
  it('scores identical text as one', () => {
    expect(jaccardSimilarity('walk twenty minutes', 'walk twenty minutes')).toBe(1);
  });

  it('scores unrelated text near zero', () => {
    expect(jaccardSimilarity('walk twenty minutes', 'read a book about finance')).toBeLessThan(0.2);
  });
});

describe('scaleDownPlan', () => {
  it('shrinks timers and rewards and stays valid', () => {
    const plan = validPlan();
    const fallback = scaleDownPlan(plan, 'standard');
    expect(fallback.dungeons[0]!.floors[0]!.timer.minutes).toBeLessThan(
      plan.dungeons[0]!.floors[0]!.timer.minutes,
    );
    const result = validatePlan(fallback, context);
    expect(result.ok).toBe(true);
  });

  it('keeps the day prediction in step with the quests it kept', () => {
    // The validator checks the prediction against the average of the
    // quests. A fallback that failed its own check was no fallback at all.
    const plan = validPlan();
    const fallback = scaleDownPlan(plan, 'standard');
    const quests = [...fallback.dungeons.flatMap((dungeon) => dungeon.floors), ...fallback.quests];
    const mean = quests.reduce((sum, quest) => sum + quest.predictedCompletion, 0) / quests.length;
    expect(Math.abs(fallback.predictions.dayCompletion - mean)).toBeLessThan(0.01);
    const result = validatePlan(fallback, context);
    expect(result.issues.some((issue) => issue.path === 'predictions.dayCompletion')).toBe(false);
  });

  it('keeps the stakes inside the ceiling of the mode it is built for', () => {
    // The previous plan may have been written for a harder mode. A fallback
    // that carried the old stakes would fail the validator it is supposed
    // to pass, and the day would go dark on the one night the model was
    // unreachable.
    const plan = validPlan();
    for (const floor of plan.dungeons[0]!.floors) {
      floor.stakes = { xp: 180, gold: 90, keys: 1, rankStep: true };
    }
    const fallback = scaleDownPlan(plan, 'standard');
    for (const floor of fallback.dungeons[0]!.floors) {
      expect(floor.stakes?.xp).toBeLessThanOrEqual(60);
      expect(floor.stakes?.rankStep).toBeUndefined();
    }
    const result = validatePlan(fallback, context);
    expect(result.ok).toBe(true);
  });
});
