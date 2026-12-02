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
});
