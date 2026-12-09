/**
 * THE SYSTEM — the System's own lines.
 *
 * Source of truth: docs/design.md 15.4 (the interrupt opens with "The System
 * line in display-l, centered, one or two short sentences — 'You've been
 * scrolling for 47 minutes.'") and section 16 (numbers over adjectives, real
 * data from the user's life, no placeholder tone).
 *
 * The plan writes the line when it wants to. When it does not, code derives
 * one from the condition that fired the event, so the line always carries a
 * fact about what just happened and never says nothing. When the condition
 * is about the user's usage, code owns the number: the plan wrote the
 * threshold, the phone knows the truth.
 */

import { describe, expect, it } from 'vitest';

import { currencyLine } from '../src/domain/currency';
import { conditionLabel, deriveSystemLine, systemLineFor } from '../src/domain/lines';
import type { ContingencyCondition, SealedEvent } from '../src/engine/types';
import { validPlan } from './fixtures';

function event(condition: ContingencyCondition, systemLine?: string): SealedEvent {
  return {
    id: 'e1',
    kind: 'interrupt',
    window: { start: '09:00', end: '21:00' },
    condition,
    ...(systemLine ? { systemLine } : {}),
  };
}

describe('the derived line', () => {
  it('says something when there is no condition', () => {
    expect(deriveSystemLine(undefined)).toBe('This is the moment.');
    expect(deriveSystemLine(event({ type: 'always' }))).toBe('This is the moment.');
  });

  it('carries the number the condition carries', () => {
    expect(
      deriveSystemLine(event({ type: 'scroll-minutes-after', minutes: 45, after: '09:00' })),
    ).toBe('You have been scrolling for 45 minutes.');
    expect(
      deriveSystemLine(event({ type: 'idle-minutes-after', minutes: 30, after: '09:00' })),
    ).toBe('You have been idle for 30 minutes.');
    expect(deriveSystemLine(event({ type: 'completion-count', count: 3, before: '18:00' }))).toBe(
      '3 quests are done.',
    );
    expect(deriveSystemLine(event({ type: 'quest-completed', questId: 'q1' }))).toBe(
      '1 quest is done.',
    );
    expect(deriveSystemLine(event({ type: 'all-quests-done-by', time: '21:00' }))).toBe(
      'The day is done.',
    );
    expect(deriveSystemLine(event({ type: 'streak-at-least', days: 7 }))).toBe(
      '7 days in a row.',
    );
    expect(deriveSystemLine(event({ type: 'time-after', time: '21:00' }))).toBe(
      'It is past 21:00.',
    );
    expect(deriveSystemLine(event({ type: 'time-before', time: '21:00' }))).toBe(
      'It is close to 21:00.',
    );
  });

  it('names a floor a floor and a quest a quest', () => {
    // The day is a dungeon and a quest. The line may not call one of them
    // the other: the System says what happened.
    const plan = validPlan();
    const floor = plan.dungeons[0]!.floors[0]!;
    expect(deriveSystemLine(event({ type: 'quest-completed', questId: floor.id }), undefined, plan)).toBe(
      '1 floor is down.',
    );
    expect(
      deriveSystemLine(event({ type: 'quest-completed', questId: 'nothing-at-all' }), undefined, plan),
    ).toBe('1 quest is done.');
  });

  it('counts floors only when the day is nothing but a dungeon', () => {
    const plan = validPlan();
    // The plain plan is a dungeon with two floors.
    expect(
      deriveSystemLine(event({ type: 'completion-count', count: 3, before: '18:00' }), undefined, plan),
    ).toBe('3 floors are down.');
    // A day with a quest of its own holds both, so the line says quest.
    const mixed = validPlan({ quests: [validPlan().dungeons[0]!.floors[0]!] });
    expect(
      deriveSystemLine(event({ type: 'completion-count', count: 3, before: '18:00' }), undefined, mixed),
    ).toBe('3 quests are done.');
  });
});

describe('the line the takeover opens with', () => {
  it('is the line the plan wrote', () => {
    const written = event({ type: 'quest-completed', questId: 'q1' }, 'You skipped floor two.');
    expect(systemLineFor(written)).toBe('You skipped floor two.');
  });

  it('is derived when the plan wrote nothing', () => {
    const written = event({ type: 'quest-completed', questId: 'q1' }, '   ');
    expect(systemLineFor(written)).toBe('1 quest is done.');
  });
  it('carries the real number when the phone knows it', () => {
    // The plan wrote the threshold. The phone knows the truth, and the truth
    // is what the line says.
    const written = event(
      { type: 'scroll-minutes-after', minutes: 45, after: '09:00' },
      'You have been scrolling too long.',
    );
    expect(
      systemLineFor(written, { scrollMinutes: 47, idleMinutes: 12, at: 0, date: '2026-01-01' }),
    ).toBe('You have been scrolling for 47 minutes.');
  });

  it('keeps the plan line for a condition the phone cannot measure', () => {
    const written = event({ type: 'quest-completed', questId: 'q1' }, 'One more.');
    expect(
      systemLineFor(written, { scrollMinutes: 47, idleMinutes: 12, at: 0, date: '2026-01-01' }),
    ).toBe('One more.');
  });

  it('is capped so a long line does not break the takeover', () => {
    const long = 'x'.repeat(400);
    const line = systemLineFor(event({ type: 'quest-completed', questId: 'q1' }, long));
    expect(line.length).toBeLessThanOrEqual(160);
    expect(line.endsWith('…')).toBe(true);
  });
});

describe('the condition label', () => {
  it('names the condition for the event log', () => {
    expect(conditionLabel(undefined)).toBe('window');
    expect(conditionLabel({ type: 'scroll-minutes-after', minutes: 45, after: '09:00' })).toBe(
      'scroll-minutes-after',
    );
  });
});

describe('the amounts in plain text', () => {
  it('says nothing when there is nothing to say', () => {
    expect(currencyLine(undefined)).toBe('');
    expect(currencyLine({ xp: 0, gold: 0, keys: 0 })).toBe('');
  });

  it('leaves the zeroes out', () => {
    // A stake of no gold is not a stake of zero gold, it is no gold.
    expect(currencyLine({ xp: 40, gold: 0, keys: 0 })).toBe('40 xp');
    expect(currencyLine({ xp: 0, gold: 20, keys: 0 })).toBe('20 gold');
  });

  it('says one key and two keys', () => {
    expect(currencyLine({ xp: 0, gold: 0, keys: 1 })).toBe('1 key');
    expect(currencyLine({ xp: 0, gold: 0, keys: 2 })).toBe('2 keys');
  });

  it('puts them in the order the chip shows them', () => {
    expect(currencyLine({ xp: 40, gold: 20, keys: 1 })).toBe('40 xp · 20 gold · 1 key');
  });
});
