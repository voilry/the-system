/**
 * THE SYSTEM — the one list for every word.
 *
 * plan.md 14.2 — the states, the day types, the overrides and the phases are
 * one set of words each, and they are written down once.
 *
 * They used to be written out in three or four places: the engine's types,
 * the readers that repair a stored value, the module that checks the world's
 * own shape and the table of transitions. A word added to one of them was a
 * word the others had never heard of — a plan repaired into the wrong state,
 * a day type read as one the app does not have.
 *
 * The lists are values now, and the types are derived from them, so the
 * compiler says when a table or a reader falls behind.
 */

import { describe, expect, it } from 'vitest';

import {
  DAY_STATES,
  DUNGEON_STATES,
  INTENSITY_MODES,
  INTERRUPT_STATES,
  PERSONA_IDS,
  PLAN_STATES,
  QUEST_STATES,
  RARITIES,
  USER_OVERRIDES,
  WORLD_PHASES,
} from '../src/engine/types';
import { DAY_TRANSITIONS, DUNGEON_TRANSITIONS, PLAN_TRANSITIONS, QUEST_TRANSITIONS } from '../src/engine/stateMachines';
import { migrateDigest } from '../src/engine/digest';
import { rarityColors } from '../src/theme/tokens';

describe('the lists the engine owns', () => {
  it('cover every state the transition tables know', () => {
    // The table has a row for every state and no state that the list does
    // not have. The compiler checks the first half; this checks the second.
    expect(Object.keys(QUEST_TRANSITIONS).sort()).toEqual([...QUEST_STATES].sort());
    expect(Object.keys(DUNGEON_TRANSITIONS).sort()).toEqual([...DUNGEON_STATES].sort());
    expect(Object.keys(DAY_TRANSITIONS).sort()).toEqual([...DAY_STATES].sort());
    expect(Object.keys(PLAN_TRANSITIONS).sort()).toEqual([...PLAN_STATES].sort());
  });

  it('name every state the tables can reach', () => {
    // A state the table can move to is a state the app knows.
    const reachable = (table: Record<string, readonly string[]>): string[] =>
      [...new Set(Object.values(table).flat())];
    for (const state of reachable(QUEST_TRANSITIONS)) {
      expect(QUEST_STATES).toContain(state);
    }
    for (const state of reachable(DUNGEON_TRANSITIONS)) {
      expect(DUNGEON_STATES).toContain(state);
    }
    for (const state of reachable(DAY_TRANSITIONS)) {
      expect(DAY_STATES).toContain(state);
    }
    for (const state of reachable(PLAN_TRANSITIONS)) {
      expect(PLAN_STATES).toContain(state);
    }
  });

  it('are the words the readers and the app use', () => {
    expect(INTENSITY_MODES).toEqual(['standard', 'hard', 'no-mercy']);
    expect(USER_OVERRIDES).toEqual(['sick', 'travel', 'exams', 'leave-me-alone']);
    expect(WORLD_PHASES).toEqual([
      'awakening',
      'calibration',
      'growth',
      'plateau',
      'maintenance',
    ]);
    expect(INTERRUPT_STATES).toEqual(['armed', 'shown', 'accepted', 'declined', 'expired']);
    expect(PERSONA_IDS).toEqual(['system', 'sarcastic', 'cute']);
  });

  it('carry a colour for every rarity and no colour without one', () => {
    // The theme draws the tiers the engine rolls. A tier the engine gains
    // has to be drawn, and a colour without a tier is a colour for nothing.
    expect(Object.keys(rarityColors).sort()).toEqual([...RARITIES].sort());
  });

  it('are the words the readers repair a stored value against', () => {
    // A day type the engine knows survives the repair; a day type it does
    // not is replaced by the normal one. The reader used to hold its own
    // copy of the list, so a type the engine gained was read as one the app
    // does not have.
    const repaired = migrateDigest({
      date: '2026-01-01',
      dayType: 'boss-day',
      focus: 'a day',
      focusNeed: 'physiological',
      quests: [],
      dungeons: [],
      sealed: [],
      questionCards: [],
      replyLines: {},
      predictions: { dayCompletion: 0.5 },
      economy: { xpEarned: 0, goldEarned: 0, keysEarned: 0, shardsEarned: 0 },
      signals: [],
    });
    expect(repaired?.dayType).toBe('boss-day');
  });
});
