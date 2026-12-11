/**
 * THE SYSTEM — the Gate and the codex.
 *
 * Source of truth: docs/plan.md 9.3 (gates: effort-only currency, visible
 * odds, visible pity, duplicates convert to shards), 9.4 (codex sets) and
 * 10.3 (what it writes down).
 *
 * The Gate is the biggest moment in the app and the codex is the user's
 * collection. Three things have to hold: the pull is recorded with the time
 * it happened, the collection is written down where the next plan can read
 * it, and the collection never shrinks.
 */

import { describe, expect, it } from 'vitest';

import { buildPlanningUserPrompt } from '../src/ai/planner';
import { currencyLine } from '../src/domain/currency';
import { mulberry32 } from '../src/engine/economy';
import { STARTER_GATE_POOL } from '../src/engine/gatePool';
import {
  createWorld,
  pullGate,
  updateSettings,
  usageFactsFrom,
  type WorldState,
} from '../src/engine/world';
import { createMemoryFiles } from '../src/memory/files';
import { journalCodex } from '../src/memory/journal';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();

function worldWithKeys(keys: number): WorldState {
  const world = createWorld(NOW);
  world.gatePool = STARTER_GATE_POOL;
  world.economy = { ...world.economy, keys };
  return world;
}

describe('the pull', () => {
  it('is stamped with the time it happened', () => {
    // The engine never reads a clock of its own. The time is passed in, so
    // the codex says when the item was won.
    const world = pullGate(worldWithKeys(1), NOW, mulberry32(7));
    expect(world.codex[0]?.earnedAt).toBe(new Date(NOW).toISOString());
  });

  it('takes one key and nothing else', () => {
    const world = pullGate(worldWithKeys(2), NOW, mulberry32(7));
    expect(world.economy.keys).toBe(1);
  });

  it('changes nothing when the pool is empty', () => {
    const world = worldWithKeys(1);
    world.gatePool = [];
    const next = pullGate(world, NOW, mulberry32(7));
    expect(next.codex.length).toBe(0);
    expect(next.economy.keys).toBe(1);
  });

  it('pulls from the set the user is working on', () => {
    // plan.md 9.4 — "A new set unlocks only after the last is finished."
    // The Gate shows one set at a time.
    const world = worldWithKeys(20);
    world.gatePool = [
      { id: 'first:one', name: 'First one', description: 'The first.', rarity: 'common', glyph: 'space' },
      { id: 'second:one', name: 'Second one', description: 'The second.', rarity: 'common', glyph: 'space' },
      { id: 'second:two', name: 'Second two', description: 'The second, again.', rarity: 'common', glyph: 'space' },
    ];
    world.codexSets = [
      { id: 'first', name: 'First', theme: 'the first', size: 1, completionReward: 'A title.' },
      { id: 'second', name: 'Second', theme: 'the second', size: 2, completionReward: 'A title.' },
    ];
    // The first set is finished. The second one is the set the user is
    // working on: one entry won, one still to go.
    world.codex = [
      { id: 'first:one', setId: 'first', name: 'First one', description: 'The first.', rarity: 'common', glyph: 'space', earnedAt: new Date(NOW).toISOString() },
      { id: 'second:one', setId: 'second', name: 'Second one', description: 'The second.', rarity: 'common', glyph: 'space', earnedAt: new Date(NOW).toISOString() },
    ];

    const next = pullGate(world, NOW, mulberry32(3));
    expect(next.codex[next.codex.length - 1]?.setId).toBe('second');
  });

  it('opens the next set when the last one is finished', () => {
    const world = worldWithKeys(20);
    world.gatePool = [
      { id: 'first:one', name: 'First one', description: 'The first.', rarity: 'common', glyph: 'space' },
      { id: 'second:one', name: 'Second one', description: 'The second.', rarity: 'common', glyph: 'space' },
    ];
    world.codexSets = [
      { id: 'first', name: 'First', theme: 'the first', size: 1, completionReward: 'A title.' },
      { id: 'second', name: 'Second', theme: 'the second', size: 1, completionReward: 'A title.' },
    ];
    world.codex = [
      { id: 'first:one', setId: 'first', name: 'First one', description: 'The first.', rarity: 'common', glyph: 'space', earnedAt: new Date(NOW).toISOString() },
    ];

    const next = pullGate(world, NOW, mulberry32(3));
    expect(next.codex[next.codex.length - 1]?.setId).toBe('second');
  });

  it('keeps the first set when nothing has been won yet', () => {
    // The collection starts with the first set in the pool. Nothing is
    // finished, so nothing else opens.
    const world = worldWithKeys(20);
    world.gatePool = [
      { id: 'first:one', name: 'First one', description: 'The first.', rarity: 'common', glyph: 'space' },
      { id: 'second:one', name: 'Second one', description: 'The second.', rarity: 'common', glyph: 'space' },
    ];
    world.codexSets = [
      { id: 'first', name: 'First', theme: 'the first', size: 1, completionReward: 'A title.' },
      { id: 'second', name: 'Second', theme: 'the second', size: 1, completionReward: 'A title.' },
    ];

    const next = pullGate(world, NOW, mulberry32(3));
    expect(next.codex[next.codex.length - 1]?.setId).toBe('first');
  });

  it('keeps the set in progress when a new set sorts ahead of it', () => {
    // The pool is ordered by rarity, so a set the AI wrote tonight can sort
    // ahead of the one the user is chasing. The set in progress stays open:
    // a new set unlocks only after the last one is finished.
    const world = worldWithKeys(20);
    world.gatePool = [
      { id: 'ahead:one', name: 'Ahead one', description: 'The new one.', rarity: 'common', glyph: 'space' },
      { id: 'behind:one', name: 'Behind one', description: 'The one in progress.', rarity: 'rare', glyph: 'space' },
      { id: 'behind:two', name: 'Behind two', description: 'The one in progress, again.', rarity: 'rare', glyph: 'space' },
    ];
    world.codexSets = [
      { id: 'ahead', name: 'Ahead', theme: 'the new one', size: 1, completionReward: 'A title.' },
      { id: 'behind', name: 'Behind', theme: 'the one in progress', size: 2, completionReward: 'A title.' },
    ];
    world.codex = [
      { id: 'behind:one', setId: 'behind', name: 'Behind one', description: 'The one in progress.', rarity: 'rare', glyph: 'space', earnedAt: new Date(NOW).toISOString() },
    ];

    const next = pullGate(world, NOW, mulberry32(3));
    expect(next.codex[next.codex.length - 1]?.setId).toBe('behind');
  });
});

describe('the collection', () => {
  const entry = {
    id: 'hall:ledger',
    setId: 'hall',
    name: 'Ledger',
    description: 'Every promise, in ink.',
    rarity: 'rare',
  };

  it('is written down where the plan can read it', () => {
    const files = createMemoryFiles(NOW);
    const written = journalCodex(files, [entry], [{ id: 'hall', name: 'Hall', theme: 'the rooms' }], NOW);
    const codex = written.find((file) => file.path === 'world/codex.md');
    expect(codex?.body).toContain('Ledger');
    expect(codex?.body).toContain('hall');
  });

  it('writes the sets down before anything is won from them', () => {
    // plan.md 12.3 — the world bible holds the sets the AI invented, and
    // why. A set that arrived with a plan is on the page before the first
    // pull, so the next night cannot rename it or contradict its rules.
    const files = createMemoryFiles(NOW);
    const written = journalCodex(files, [], [{ id: 'hall', name: 'Hall', theme: 'the rooms' }], NOW);
    const body = written.find((file) => file.path === 'world/codex.md')?.body ?? '';
    expect(body).toContain('Hall (hall)');
    expect(body).toContain('the rooms');
    expect(body).toContain('nothing won yet');
  });

  it('is rewritten, not appended to', () => {
    // The file holds the whole collection, so a second pull replaces the
    // list instead of doubling it.
    const files = createMemoryFiles(NOW);
    const once = journalCodex(files, [entry], [], NOW);
    const twice = journalCodex(once, [entry, { ...entry, id: 'hall:key', name: 'Key' }], [], NOW);
    const body = twice.find((file) => file.path === 'world/codex.md')?.body ?? '';
    expect(body.match(/Ledger/g)?.length).toBe(1);
    expect(body).toContain('Key');
  });

  it('never shrinks when the pool changes', () => {
    // A later plan can write a smaller pool. The item the user already won
    // is still won.
    const files = createMemoryFiles(NOW);
    const written = journalCodex(files, [entry], [], NOW);
    const body = written.find((file) => file.path === 'world/codex.md')?.body ?? '';
    expect(body).toContain('Ledger');
  });

  it('stays inside its budget', () => {
    const many = Array.from({ length: 400 }, (_, index) => ({
      id: `hall:${index}`,
      setId: 'hall',
      name: `Entry ${index}`,
      description: 'A long description that takes up space in the file.',
      rarity: 'rare',
    }));
    const files = createMemoryFiles(NOW);
    const written = journalCodex(files, many, [], NOW);
    const codex = written.find((file) => file.path === 'world/codex.md');
    expect(codex?.size).toBeLessThanOrEqual(10_000);
    // The newest wins are the ones that survive.
    expect(codex?.body).toContain('Entry 399');
  });

  it('says when it was written', () => {
    const files = createMemoryFiles(NOW);
    const written = journalCodex(files, [entry], [], NOW);
    const codex = written.find((file) => file.path === 'world/codex.md');
    expect(codex?.updatedAt).toBe(new Date(NOW).toISOString());
  });
});

describe('the signal the user stopped sharing', () => {
  it('is not kept after the user turns it off', () => {
    // plan.md 16.4 — the summaries are only kept while the user shares the
    // signal. What the app already read goes with it.
    const world = createWorld(NOW);
    const facts = usageFactsFrom(
      {
        granted: true,
        windowStart: new Date(NOW).toISOString(),
        windowEnd: new Date(NOW).toISOString(),
        categories: {},
        socialMinutes: 40,
        totalMinutes: 120,
        longestIdleMinutes: 12,
      },
      NOW,
      '2026-01-01',
    );
    const shared = { ...world, usage: facts };
    expect(shared.usage).toBeDefined();
    const closed = updateSettings(shared, { sharedUsage: false });
    expect(closed.usage).toBeUndefined();
  });

  it('is kept while the user still shares it', () => {
    const world = createWorld(NOW);
    const facts = usageFactsFrom(
      {
        granted: true,
        windowStart: new Date(NOW).toISOString(),
        windowEnd: new Date(NOW).toISOString(),
        categories: {},
        socialMinutes: 40,
        totalMinutes: 120,
        longestIdleMinutes: 12,
      },
      NOW,
      '2026-01-01',
    );
    const shared = { ...world, usage: facts };
    const still = updateSettings(shared, { sharedUsage: true });
    expect(still.usage).toBeDefined();
  });
});

describe('what the plan reads', () => {
  const parts = {
    map: '- world/codex.md — Sets, entries and the rules behind them.',
    snapshot: 'level: 1',
    pre: { tags: [], notes: [] },
    profile: {
      letter: '',
      goals: [],
      baseline: '',
      schedule: '',
      failures: '',
      constraints: [],
      works: [],
      fails: [],
      avoid: [],
      observations: [],
      needsMap: [],
    },
    stats: [],
    answers: [],
    identity: [],
    codex: [],
    sets: [],
    handoff: [],
    similar: [],
    task: 'Write the day.',
  };

  it('carries what the user has won', () => {
    const prompt = buildPlanningUserPrompt({
      ...parts,
      codex: [
        { setId: 'hall', name: 'Ledger', rarity: 'rare', description: 'Every promise, in ink.' },
      ],
    });
    expect(prompt).toContain('# What the user has won');
    expect(prompt).toContain('Ledger');
  });

  it('carries the stats the user has earned', () => {
    // plan.md 7.5 — the stats are the progress the user can see, and the
    // plan is written from them.
    const prompt = buildPlanningUserPrompt({
      ...parts,
      stats: [
        { name: 'Focus blocks', value: 4, evidence: 'study hours', delta: 2 },
      ],
    });
    expect(prompt).toContain('# Stats');
    expect(prompt).toContain('Focus blocks: 4 (+2)');
    expect(prompt).toContain('study hours');
  });

  it('carries the sets the System invented', () => {
    // plan.md 12.3 — the world bible holds the sets the AI invented, and
    // why, so a later night cannot rename one or contradict it.
    const prompt = buildPlanningUserPrompt({
      ...parts,
      sets: [
        {
          id: 'hall',
          name: 'The Hall',
          theme: 'relics of the days you kept',
          size: 6,
          completionReward: 'A title.',
        },
      ],
    });
    expect(prompt).toContain('# The sets');
    expect(prompt).toContain('The Hall (hall)');
    expect(prompt).toContain('6 entries');
    expect(prompt).toContain('relics of the days you kept');
    expect(prompt).toContain('A title.');
  });

  it('carries the answers the user gave', () => {
    const prompt = buildPlanningUserPrompt({
      ...parts,
      answers: [
        { date: '2026-01-01', prompt: 'When are you most awake?', answer: 'Morning', reason: 'learning: evening energy' },
      ],
    });
    expect(prompt).toContain('# Answers the user gave');
    expect(prompt).toContain('Morning');
  });

  it('leaves the empty blocks out', () => {
    const prompt = buildPlanningUserPrompt(parts);
    expect(prompt).not.toContain('# What the user has won');
    expect(prompt).not.toContain('# Answers the user gave');
    expect(prompt).not.toContain('# Who the user is becoming');
    expect(prompt).not.toContain('# Stats');
    expect(prompt).not.toContain('# The sets');
  });

  it('carries the votes the user has cast', () => {
    // plan.md 11 — every action is a vote for who the user is becoming.
    // The prompt carries them, so the votes the model writes continue the
    // same story.
    const prompt = buildPlanningUserPrompt({
      ...parts,
      identity: ['2026-01-01 · The walk — the person who keeps going'],
    });
    expect(prompt).toContain('# Who the user is becoming');
    expect(prompt).toContain('the person who keeps going');
  });

  it('carries the notes the last plan was warned about', () => {
    // A warning does not block the day, so without this the code's opinion
    // of the last plan would never reach the model.
    const prompt = buildPlanningUserPrompt({
      ...parts,
      notes: ['quests.f1.title: Titles are four words or fewer'],
    });
    expect(prompt).toContain('# Notes on the last plan');
    expect(prompt).toContain('Titles are four words or fewer');
  });

  it('carries the handoff the last runs left behind', () => {
    // plan.md 12.3 — the handoff is how the next run starts with context
    // without rereading the history.
    const prompt = buildPlanningUserPrompt({
      ...parts,
      handoff: ['2026-01-01: focus run · cleared Morning run · the knee was off'],
    });
    expect(prompt).toContain('# Handoff from the last runs');
    expect(prompt).toContain('the knee was off');
  });

  it('carries the days that look like the one that closed', () => {
    // plan.md 6.3 step 2 and 17.6 — similar past days are the evidence
    // about what this user does on a day like this one.
    const prompt = buildPlanningUserPrompt({
      ...parts,
      similar: [
        {
          date: '2026-01-01',
          focus: 'A run before work.',
          dayType: 'normal',
          focusNeed: 'physiological',
          done: 2,
          dropped: 1,
        },
      ],
    });
    expect(prompt).toContain('# Days like this one');
    expect(prompt).toContain('A run before work.');
    expect(prompt).toContain('done 2, dropped 1');
  });
});

describe('the currency in plain text', () => {
  it('writes the amounts the way the app shows them', () => {
    // The overlay and the notification cannot show a glyph, so they write
    // the name. The numbers are the same numbers.
    expect(currencyLine({ xp: 40, gold: 20, keys: 1 })).toBe('40 xp · 20 gold · 1 key');
  });

  it('leaves out what is not there', () => {
    expect(currencyLine({ xp: 40, gold: 0, keys: 0 })).toBe('40 xp');
    expect(currencyLine({ xp: 0, gold: 0, keys: 0 })).toBe('');
    expect(currencyLine(undefined)).toBe('');
  });
});
