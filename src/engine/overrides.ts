/**
 * THE SYSTEM — user overrides.
 *
 * Source of truth: docs/plan.md 14.2 ("User overrides: sick, travel, exams,
 * 'leave me alone' mode — must exist from day one and the System must
 * respect them"), 6.4 (a mid-day wake is valid when the user reports
 * illness, travel or a big schedule change) and design.md 15.14 (the
 * Settings list ends with the overrides).
 *
 * An override is the user telling the System that the usual rules do not
 * apply today. The rules live here, in code, so every path that can charge a
 * penalty, fire an interrupt or ask a question asks the same question and
 * gets the same answer.
 *
 * An override lasts until the day closes. The user clears it by hand if they
 * want it to end sooner.
 */

import { PLAN_LIMITS } from './budgets';
import type { UserOverride } from './types';

export interface OverrideRules {
  /** Stakes are not paid while the override is on. */
  voidStakes: boolean;
  /** Interrupts do not fire at all. */
  suppressInterrupts: boolean;
  /** Interrupts may only fire from this minute onwards. */
  interruptNotBefore?: number;
  /** Sealed bonus quests are not revealed. */
  suppressHiddenQuests: boolean;
  /** Question cards do not fire. */
  suppressQuestions: boolean;
  /** A factor on the daily effort ceiling. The plan the AI writes is lighter. */
  effortFactor: number;
  /** The daily notices stop. */
  suppressNotifications: boolean;
  /** The name shown in Settings. */
  label: string;
  /** One line the System can say. Ten words or fewer. */
  systemLine: string;
}

const NEUTRAL: OverrideRules = {
  voidStakes: false,
  suppressInterrupts: false,
  suppressHiddenQuests: false,
  suppressQuestions: false,
  effortFactor: 1,
  suppressNotifications: false,
  label: 'None',
  systemLine: '',
};

const RULES: Record<UserOverride, OverrideRules> = {
  sick: {
    voidStakes: true,
    suppressInterrupts: true,
    suppressHiddenQuests: true,
    suppressQuestions: true,
    effortFactor: 0.3,
    suppressNotifications: false,
    label: 'Sick',
    systemLine: 'Everything is optional today.',
  },
  travel: {
    voidStakes: true,
    suppressInterrupts: true,
    suppressHiddenQuests: true,
    suppressQuestions: false,
    effortFactor: 0.5,
    suppressNotifications: false,
    label: 'Traveling',
    systemLine: 'The day bends around the travel.',
  },
  exams: {
    voidStakes: true,
    suppressInterrupts: false,
    interruptNotBefore: 18 * 60,
    suppressHiddenQuests: false,
    suppressQuestions: false,
    effortFactor: 0.6,
    suppressNotifications: false,
    label: 'Exams',
    systemLine: 'The System stays quiet until evening.',
  },
  'leave-me-alone': {
    voidStakes: true,
    suppressInterrupts: true,
    suppressHiddenQuests: true,
    suppressQuestions: true,
    effortFactor: 0.4,
    suppressNotifications: true,
    label: 'Leave me alone',
    systemLine: 'The System will not speak unless asked.',
  },
};

/** The rules for the override that is on, or the neutral rules. */
export function overrideRules(override: UserOverride | undefined): OverrideRules {
  if (!override) return NEUTRAL;
  return RULES[override] ?? NEUTRAL;
}

/**
 * The daily effort ceiling while an override is on.
 *
 * The cap belongs to code, not to the prompt. The user says "I am sick" and
 * the day gets smaller, whether or not the model listened: the prompt
 * teaches the number and the validator holds the line.
 */
export function effortCapMinutes(override: UserOverride | undefined): number {
  const factor = overrideRules(override).effortFactor;
  return Math.round(PLAN_LIMITS.maxDailyEffortMinutes * factor);
}

export interface OverrideChoice {
  id: UserOverride;
  name: string;
  /** What the System does while it is on. */
  detail: string;
}

/**
 * The choices the Settings screen offers, in the order the System asks for them.
 *
 * The detail line says what the rules actually do. A line that says "no
 * interrupts" and leaves out the questions is a line that is half true, and
 * the user finds out the other half when a card appears on a day they asked
 * to be left alone.
 */
export const OVERRIDE_CHOICES: OverrideChoice[] = [
  {
    id: 'sick',
    name: 'Sick',
    detail: 'No stakes, no interrupts, no questions, a lighter day.',
  },
  {
    id: 'travel',
    name: 'Traveling',
    detail: 'No stakes, no interrupts, questions still welcome.',
  },
  {
    id: 'exams',
    name: 'Exams',
    detail: 'No stakes. Interrupts wait until evening.',
  },
  {
    id: 'leave-me-alone',
    name: 'Leave me alone',
    detail: 'No stakes, no interrupts, no questions, no notices.',
  },
];

/** The name shown next to the setting. */
export function overrideLabel(override: UserOverride | undefined): string {
  if (!override) return 'None';
  return RULES[override]?.label ?? 'None';
}
