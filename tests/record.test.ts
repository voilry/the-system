/**
 * THE SYSTEM — the record of the user.
 *
 * Source of truth: docs/plan.md 10.1 ("The user can rewrite it every few
 * months, since people change"), 10.3 ("A profile on the user, written
 * slowly and used constantly"), 10.4 (the needs map), 12.1 ("it only loads
 * what it needs") and 16.4 (the user can see what the app knows).
 *
 * The world holds two different things about the user: what the user said
 * and what the System read out of it. These tests are the rules for that
 * split, for the record the user can see and correct, and for what the app
 * sends out of the phone.
 */

import { describe, expect, it } from 'vitest';

import {
  applyAwakening,
  createWorld,
  forgetProfileLine,
  profileBaseline,
  profileGoals,
  profileReading,
  profileSchedule,
  readingIsStale,
  rewriteLetter,
  updateProfile,
  type WorldState,
} from '../src/engine/world';
import type { AwakeningOutput } from '../src/engine/types';
import { profileForModel } from '../src/ai/planner';
import { recordGroups, recordSize } from '../src/domain/profile';
import { reviewMemory } from '../src/memory/review';
import { createMemoryFiles } from '../src/memory/files';

const NOW = new Date(2026, 0, 1, 9, 0).getTime();

function output(overrides: Partial<AwakeningOutput> = {}): AwakeningOutput {
  return {
    profile: {
      goals: ['Run a 5k'],
      baseline: 'Has not run in two years.',
      schedule: 'Evenings only.',
      constraints: ['Works until six.'],
      works: ['Evening walks.'],
      fails: ['Early mornings.'],
      avoid: ['Anything before seven.'],
      observations: ['Responds better to afternoon sessions.'],
    },
    ...overrides,
  };
}

/** A world whose letter has been read once. */
function readWorld(): WorldState {
  const world = createWorld(NOW);
  world.profile.letter = 'I want to run again.';
  world.profile.goals = ['Run a 5k'];
  return applyAwakening(world, output(), NOW);
}

describe('the user\'s words and the System\'s reading', () => {
  it('keeps the goals apart', () => {
    const world = readWorld();
    expect(world.profile.goals).toEqual(['Run a 5k']);
    expect(world.profile.reading?.goals).toEqual(['Run a 5k']);
  });

  it('gives the planner both', () => {
    const world = readWorld();
    world.profile.goals = ['Finish the book'];
    expect(profileGoals(world.profile)).toEqual(['Finish the book', 'Run a 5k']);
  });

  it('never lets the model replace the baseline the user wrote', () => {
    const world = createWorld(NOW);
    world.profile.baseline = 'Has not run in a year.';
    const read = applyAwakening(world, output(), NOW);
    expect(read.profile.baseline).toBe('Has not run in a year.');
    expect(profileBaseline(read.profile)).toBe('Has not run in a year.');
    expect(read.profile.reading?.baseline).toBe('Has not run in two years.');
  });

  it('fills in what the user left empty', () => {
    const world = createWorld(NOW);
    const read = applyAwakening(world, output(), NOW);
    expect(profileBaseline(read.profile)).toBe('Has not run in two years.');
    expect(profileSchedule(read.profile)).toBe('Evenings only.');
  });

  it('does not read a profile that was never read', () => {
    const world = createWorld(NOW);
    const reading = profileReading(world.profile);
    expect(reading.goals).toEqual([]);
    expect(reading.constraints).toEqual([]);
  });
});

describe('the letter the user rewrites', () => {
  it('is read again', () => {
    const world = readWorld();
    const rewritten = rewriteLetter(world, 'I want to run a marathon.');
    expect(rewritten.profile.letter).toBe('I want to run a marathon.');
    expect(rewritten.profile.distilledAt).toBeUndefined();
  });

  it('marks the old reading as belonging to an earlier letter', () => {
    const world = readWorld();
    expect(readingIsStale(world.profile)).toBe(false);
    const rewritten = rewriteLetter(world, 'I want to run a marathon.');
    expect(readingIsStale(rewritten.profile)).toBe(true);
  });

  it('leaves the user\'s own words where they were', () => {
    const world = readWorld();
    const rewritten = rewriteLetter(world, 'I want to run a marathon.');
    expect(rewritten.profile.goals).toEqual(['Run a 5k']);
  });

  it('replaces the reading when the letter is read again', () => {
    const world = readWorld();
    const rewritten = rewriteLetter(world, 'I want to run a marathon.');
    const read = applyAwakening(
      rewritten,
      output({ profile: { constraints: ['Cannot train on Fridays.'] } }),
      NOW + 1000,
    );
    expect(read.profile.reading?.constraints).toEqual(['Cannot train on Fridays.']);
    expect(read.profile.reading?.works).toEqual([]);
  });

  it('adds to the reading when the same letter is read again', () => {
    const world = readWorld();
    const read = applyAwakening(
      world,
      output({ profile: { constraints: ['Cannot train on Fridays.'] } }),
      NOW + 1000,
    );
    expect(read.profile.reading?.constraints).toContain('Works until six.');
    expect(read.profile.reading?.constraints).toContain('Cannot train on Fridays.');
  });
});

describe('the record the user can correct', () => {
  it('shows the groups the screen draws', () => {
    const world = readWorld();
    const groups = recordGroups(world.profile);
    const kinds = groups.map((group) => group.kind);
    expect(kinds).toContain('constraints');
    expect(kinds).toContain('works');
    expect(kinds).toContain('fails');
    expect(kinds).toContain('avoid');
    expect(kinds).toContain('observations');
  });

  it('counts what it holds', () => {
    const world = readWorld();
    expect(recordSize(world.profile)).toBeGreaterThan(0);
  });

  it('forgets one line and keeps the rest', () => {
    const world = readWorld();
    const forgotten = forgetProfileLine(world, 'constraints', 0);
    expect(forgotten.profile.reading?.constraints).toEqual([]);
    expect(forgotten.profile.reading?.works).toEqual(['Evening walks.']);
  });

  it('forgets nothing when there is no reading', () => {
    const world = createWorld(NOW);
    expect(forgetProfileLine(world, 'constraints', 0)).toBe(world);
  });

  it('forgets nothing when the line is not there', () => {
    const world = readWorld();
    expect(forgetProfileLine(world, 'constraints', 9)).toBe(world);
    expect(forgetProfileLine(world, 'constraints', -1)).toBe(world);
  });

  it('keeps the user\'s own goals out of the reading', () => {
    // The goals the user typed are the user's. The reading holds what the
    // model read out of the letter.
    const world = createWorld(NOW);
    const edited = updateProfile(world, { goals: ['Swim'] });
    expect(edited.profile.goals).toEqual(['Swim']);
    expect(edited.profile.reading?.goals ?? []).toEqual([]);
  });
});

describe('what leaves the phone', () => {
  it('sends the profile the model reads and not the bookkeeping', () => {
    const world = readWorld();
    const sent = profileForModel(world.profile);
    expect(sent.letter).toBe('I want to run again.');
    expect(sent.goals).toEqual(['Run a 5k']);
    expect(Object.keys(sent)).not.toContain('id');
    expect(Object.keys(sent)).not.toContain('createdAt');
    expect(Object.keys(sent)).not.toContain('onboarded');
    expect(Object.keys(sent)).not.toContain('persona');
    expect(Object.keys(sent)).not.toContain('mode');
  });

  it('gives the weekly review the files it needs and no more', () => {
    const files = createMemoryFiles(NOW);
    const selected = reviewMemory(files);
    const paths = selected.map((file) => file.path);
    expect(paths).toContain('user/profile.md');
    expect(paths).not.toContain('core/frozen-prompt.md');
    expect(paths).not.toContain('quests/archive.md');
    expect(paths).not.toContain('world/codex.md');
  });

  it('bounds what the review reads', () => {
    const files = createMemoryFiles(NOW);
    const huge = files.map((file) =>
      file.path === 'user/patterns.md'
        ? { ...file, body: 'x'.repeat(200_000), size: 200_000 }
        : file,
    );
    const selected = reviewMemory(huge);
    const total = selected.reduce((sum, file) => sum + file.body.length, 0);
    expect(total).toBeLessThanOrEqual(24_000 + 64);
  });

  it('says when a file was cut', () => {
    const files = createMemoryFiles(NOW);
    const huge = files.map((file) =>
      file.path === 'user/patterns.md'
        ? { ...file, body: 'x'.repeat(200_000), size: 200_000 }
        : file,
    );
    const selected = reviewMemory(huge);
    const patterns = selected.find((file) => file.path === 'user/patterns.md');
    expect(patterns?.body).toContain('[cut]');
  });
});
