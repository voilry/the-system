import { describe, expect, it } from 'vitest';

import { buildStarterPlan } from '../src/engine/starterPlan';
import { scaleDownPlan, validatePlan } from '../src/engine/validator';
import { validPlan } from './fixtures';

describe('starter plans', () => {
  it('passes the validator in every mode', () => {
    for (const mode of ['standard', 'hard', 'no-mercy'] as const) {
      const plan = buildStarterPlan({
        date: '2026-01-01',
        goals: ['run further', 'study more'],
        persona: 'system',
        mode,
      });
      const result = validatePlan(plan, { mode });
      expect(result.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
      expect(result.ok).toBe(true);
    }
  });

  it('says that it is a fallback, so the day can say what it is', () => {
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'system',
      mode: 'standard',
    });
    expect(plan.fallback).toBe(true);
  });

  it('leaves a plan the model wrote unmarked', () => {
    expect(validPlan().fallback).toBeUndefined();
  });

  it('uses the persona voice in the reply lines', () => {
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'cute',
      mode: 'standard',
    });
    expect(plan.replyLines['starter-f1']?.onTime).toContain('Logged');
    expect(plan.replyLines['starter-f1']?.onTime).not.toBe(
      buildStarterPlan({ date: '2026-01-01', goals: [], persona: 'system', mode: 'standard' }).replyLines[
        'starter-f1'
      ]?.onTime,
    );
  });

  it('puts a boss floor last', () => {
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'system',
      mode: 'standard',
    });
    const floors = plan.dungeons[0]!.floors;
    expect(floors[floors.length - 1]?.isBoss).toBe(true);
  });

  it('keeps a lighter version of the last plan marked as a fallback', () => {
    const lighter = scaleDownPlan(validPlan(), 'standard');
    expect(lighter.fallback).toBe(true);
    expect(lighter.state).toBe('validated');
  });
});
