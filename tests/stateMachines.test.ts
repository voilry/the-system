import { describe, expect, it } from 'vitest';

import {
  canTransitionDay,
  canTransitionDungeon,
  canTransitionQuest,
  transitionDay,
  transitionDungeon,
  transitionQuest,
} from '../src/engine/stateMachines';

describe('quest state machine', () => {
  it('allows the normal lifecycle', () => {
    expect(canTransitionQuest('offered', 'accepted')).toBe(true);
    expect(canTransitionQuest('accepted', 'in-progress')).toBe(true);
    expect(canTransitionQuest('in-progress', 'completed')).toBe(true);
    expect(canTransitionQuest('in-progress', 'partial')).toBe(true);
  });

  it('refuses to reopen a completed quest', () => {
    expect(canTransitionQuest('completed', 'in-progress')).toBe(false);
    const result = transitionQuest('completed', 'in-progress');
    expect(result.ok).toBe(false);
  });

  it('refuses to skip straight from offered to completed', () => {
    expect(canTransitionQuest('offered', 'completed')).toBe(false);
  });

  it('allows a decline from offered', () => {
    expect(canTransitionQuest('offered', 'declined')).toBe(true);
  });

  it('treats every terminal state as terminal', () => {
    for (const terminal of ['completed', 'partial', 'declined', 'expired', 'rerolled'] as const) {
      expect(canTransitionQuest(terminal, 'in-progress')).toBe(false);
    }
  });
});

describe('dungeon state machine', () => {
  it('walks the happy path', () => {
    expect(canTransitionDungeon('locked', 'discovered')).toBe(true);
    expect(canTransitionDungeon('discovered', 'open')).toBe(true);
    expect(canTransitionDungeon('open', 'entered')).toBe(true);
    expect(canTransitionDungeon('entered', 'floor-cleared')).toBe(true);
    expect(canTransitionDungeon('floor-cleared', 'boss')).toBe(true);
    expect(canTransitionDungeon('boss', 'cleared')).toBe(true);
  });

  it('allows a collapsed dungeon to reopen smaller', () => {
    expect(canTransitionDungeon('collapsed', 'open')).toBe(true);
  });

  it('refuses to clear a dungeon that was never entered', () => {
    expect(canTransitionDungeon('discovered', 'cleared')).toBe(false);
  });
});

describe('day state machine', () => {
  it('moves from planned to active to closed', () => {
    expect(canTransitionDay('planned', 'active')).toBe(true);
    expect(canTransitionDay('active', 'closed')).toBe(true);
  });

  it('refuses to close a day that was never open', () => {
    expect(canTransitionDay('planned', 'closed')).toBe(false);
  });

  it('refuses to reopen a closed day', () => {
    const result = transitionDay('closed', 'active');
    expect(result.ok).toBe(false);
  });
});
