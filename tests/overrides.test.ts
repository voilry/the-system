/**
 * THE SYSTEM — the user's overrides.
 *
 * Source of truth: docs/plan.md 14.2 ("User overrides: sick, travel, exams,
 * 'leave me alone' mode — must exist from day one and the System must
 * respect them"), 6.4 and design.md 15.14.
 *
 * An override is the user telling the System that the usual rules do not
 * apply today. The rules live in code, so every path that can charge a
 * penalty, fire an interrupt or ask a question asks the same question and
 * gets the same answer. The Settings screen shows what the override does in
 * one line, and that line has to tell the truth about the rules: a line that
 * says "no interrupts" and leaves out the questions is a line that is half
 * true.
 */

import { describe, expect, it } from 'vitest';

import { PLAN_LIMITS } from '../src/engine/budgets';
import {
  effortCapMinutes,
  OVERRIDE_CHOICES,
  overrideLabel,
  overrideRules,
} from '../src/engine/overrides';
import type { UserOverride } from '../src/engine/types';

const ALL: UserOverride[] = ['sick', 'travel', 'exams', 'leave-me-alone'];

describe('the override rules', () => {
  it('are the usual rules when nothing is on', () => {
    const rules = overrideRules(undefined);
    expect(rules.voidStakes).toBe(false);
    expect(rules.suppressInterrupts).toBe(false);
    expect(rules.suppressQuestions).toBe(false);
    expect(rules.suppressHiddenQuests).toBe(false);
    expect(rules.suppressNotifications).toBe(false);
    expect(rules.effortFactor).toBe(1);
  });

  it('are the usual rules for an override that does not exist', () => {
    const rules = overrideRules('invented' as UserOverride);
    expect(rules).toEqual(overrideRules(undefined));
  });

  it('void the stakes for every override', () => {
    // The user reported something. The System does not take money for it.
    for (const id of ALL) {
      expect(overrideRules(id).voidStakes).toBe(true);
    }
  });

  it('make the day lighter for every override', () => {
    for (const id of ALL) {
      const factor = overrideRules(id).effortFactor;
      expect(factor).toBeGreaterThan(0);
      expect(factor).toBeLessThan(1);
      expect(effortCapMinutes(id)).toBeLessThan(PLAN_LIMITS.maxDailyEffortMinutes);
    }
  });

  it('keep the interrupts for the exams and quiet them for the rest', () => {
    expect(overrideRules('exams').suppressInterrupts).toBe(false);
    expect(overrideRules('exams').interruptNotBefore).toBe(18 * 60);
    for (const id of ['sick', 'travel', 'leave-me-alone'] as UserOverride[]) {
      expect(overrideRules(id).suppressInterrupts).toBe(true);
      expect(overrideRules(id).interruptNotBefore).toBeUndefined();
    }
  });

  it('keep the questions for the travel and the exams', () => {
    expect(overrideRules('travel').suppressQuestions).toBe(false);
    expect(overrideRules('exams').suppressQuestions).toBe(false);
    expect(overrideRules('sick').suppressQuestions).toBe(true);
    expect(overrideRules('leave-me-alone').suppressQuestions).toBe(true);
  });

  it('quiet the notices only when the user asked to be left alone', () => {
    expect(overrideRules('leave-me-alone').suppressNotifications).toBe(true);
    for (const id of ['sick', 'travel', 'exams'] as UserOverride[]) {
      expect(overrideRules(id).suppressNotifications).toBe(false);
    }
  });

  it('hide the sealed quests when the day is not a normal one', () => {
    expect(overrideRules('sick').suppressHiddenQuests).toBe(true);
    expect(overrideRules('leave-me-alone').suppressHiddenQuests).toBe(true);
    // The exams keep them: the sealed content is the evening's, and the
    // evening is when the interrupts are allowed too.
    expect(overrideRules('exams').suppressHiddenQuests).toBe(false);
  });
});

describe('the effort ceiling', () => {
  it('is the usual one when nothing is on', () => {
    expect(effortCapMinutes(undefined)).toBe(PLAN_LIMITS.maxDailyEffortMinutes);
  });

  it('is smaller for every override, in the order the System asks', () => {
    const sick = effortCapMinutes('sick');
    const travel = effortCapMinutes('travel');
    const exams = effortCapMinutes('exams');
    const alone = effortCapMinutes('leave-me-alone');
    expect(sick).toBeLessThan(alone);
    expect(alone).toBeLessThan(travel);
    expect(travel).toBeLessThan(exams);
    expect(exams).toBeLessThan(PLAN_LIMITS.maxDailyEffortMinutes);
  });
});

describe('the line in Settings', () => {
  it('offers every override, once', () => {
    expect(OVERRIDE_CHOICES.map((choice) => choice.id)).toEqual(ALL);
  });

  it('says what the rules do', () => {
    // The copy is what the user reads before they turn it on. It has to
    // agree with the engine, or the user finds out the truth from a card
    // that was supposed to be silent.
    //
    // The sealed quests are not in the list: they are hidden until they
    // appear, and an override that keeps them hidden changes nothing the
    // user can see. What the copy must not hide is what the user notices.
    for (const choice of OVERRIDE_CHOICES) {
      const rules = overrideRules(choice.id);
      const detail = choice.detail.toLowerCase();

      if (rules.voidStakes) expect(detail).toContain('no stakes');
      if (rules.suppressInterrupts) expect(detail).toContain('no interrupts');
      if (rules.suppressQuestions) expect(detail).toContain('no questions');
      if (rules.suppressNotifications) expect(detail).toContain('no notices');
      if (rules.interruptNotBefore !== undefined) {
        expect(detail).toContain('evening');
      }
    }
  });

  it('names the override the way the Settings row shows it', () => {
    expect(overrideLabel(undefined)).toBe('None');
    expect(overrideLabel('sick')).toBe('Sick');
    expect(overrideLabel('travel')).toBe('Traveling');
    expect(overrideLabel('exams')).toBe('Exams');
    expect(overrideLabel('leave-me-alone')).toBe('Leave me alone');
    expect(overrideLabel('invented' as UserOverride)).toBe('None');
  });
});
