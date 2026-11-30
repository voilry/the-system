import { describe, expect, it } from 'vitest';

import { preDigest, tagFreeText } from '../src/ai/planner';
import { EmbeddingIndex, HashedEmbeddingModel, cosineSimilarity } from '../src/memory/embeddings';
import {
  appendToFile,
  budgetFor,
  createMemoryFiles,
  isCoreFile,
  listSections,
  makeFile,
  patchSection,
  readSection,
} from '../src/memory/files';
import { generateMap } from '../src/memory/map';
import { MemoryTools } from '../src/memory/tools';

describe('memory files', () => {
  it('marks core files as read only', () => {
    expect(isCoreFile('core/rules.md')).toBe(true);
    expect(isCoreFile('user/profile.md')).toBe(false);
  });

  it('seeds the folder structure from the plan', () => {
    const files = createMemoryFiles(Date.now());
    const paths = files.map((file) => file.path);
    expect(paths).toContain('core/frozen-prompt.md');
    expect(paths).toContain('user/profile.md');
    expect(paths).toContain('world/codex.md');
    expect(paths).toContain('ops/decisions-log.md');
    expect(paths).toContain('scratch/notes-to-self.md');
  });

  it('reads a section without loading the whole file', () => {
    const file = makeFile('user/profile.md', 'profile', '## goals\nOne\n\n## fails\nTwo\n', Date.now());
    expect(readSection(file, 'goals')).toContain('One');
    expect(readSection(file, 'fails')).toContain('Two');
    expect(readSection(file, 'missing')).toBe('');
    expect(listSections(file)).toEqual(['goals', 'fails']);
  });

  it('patches a section', () => {
    const file = makeFile('user/profile.md', 'profile', '## goals\nOne\n\n## fails\nTwo\n', Date.now());
    const result = patchSection(file, 'goals', '## goals\nBetter\n');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.body).toContain('Better');
  });

  it('refuses to exceed the file budget', () => {
    const file = makeFile('scratch/notes-to-self.md', 'notes', '## notes\nsmall\n', Date.now());
    const result = appendToFile(file, 'x'.repeat(budgetFor('scratch/notes-to-self.md') + 10));
    expect(result.ok).toBe(false);
  });
});

describe('the map', () => {
  it('lists every file with its description', () => {
    const files = createMemoryFiles(Date.now());
    const map = generateMap(files);
    expect(map.entries.length).toBe(files.length);
    expect(map.rendered).toContain('core/frozen-prompt.md');
    expect(map.rendered).toContain('user/profile.md');
  });
});

describe('the tool layer', () => {
  function makeTools() {
    return new MemoryTools({
      files: createMemoryFiles(Date.now()),
      budgets: { nudgesUsed: 0, interruptsUsed: 0, questionsUsed: 0, midDayWakesUsed: 0 },
      limits: { maxNudges: 2, maxInterrupts: 1, maxQuestions: 1, maxMidDayWakes: 1 },
      readPaths: new Set<string>(),
      interruptCooldowns: {},
    });
  }

  it('refuses to write into core', () => {
    const tools = makeTools();
    const result = tools.patchMemory('core/rules.md', 'safety floor', '## safety floor\nChanged.');
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('permission');
  });

  it('requires a prior read before changing the stats', () => {
    const tools = makeTools();
    const result = tools.proposeStat('world/stats.md', 'stats', '## stats\nA new stat.');
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('not-read');
  });

  it('allows the change after the read', () => {
    const tools = makeTools();
    tools.readFile('world/stats.md');
    const result = tools.proposeStat('world/stats.md', 'stats', '## stats\nA new stat.');
    expect(result.ok).toBe(true);
  });

  it('enforces the interrupt budget', () => {
    const tools = makeTools();
    expect(tools.fireInterrupt('i1', 0).ok).toBe(true);
    const second = tools.fireInterrupt('i2', 0);
    expect(second.ok).toBe(false);
    expect(second.reason).toBe('budget');
  });

  it('enforces an interrupt cooldown', () => {
    const tools = makeTools();
    tools.state.interruptCooldowns.i1 = 1000;
    const result = tools.fireInterrupt('i1', 0);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('cooldown');
  });

  it('names the forbidden actions', () => {
    const tools = makeTools();
    const result = tools.forbidden('set xp directly');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('forbidden');
  });
});

describe('embeddings', () => {
  it('produces a normalised vector', () => {
    const model = new HashedEmbeddingModel();
    const vector = model.embedSync('ran three kilometres, knee felt off');
    const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    expect(Math.round(magnitude * 1000) / 1000).toBe(1);
  });

  it('scores similar text higher than different text', () => {
    const model = new HashedEmbeddingModel();
    const a = model.embedSync('ran three kilometres today');
    const b = model.embedSync('ran three kilometres in the morning');
    const c = model.embedSync('read a chapter about taxation');
    expect(cosineSimilarity(a, b)).toBeGreaterThan(cosineSimilarity(a, c));
  });

  it('searches an index', async () => {
    const model = new HashedEmbeddingModel();
    const index = new EmbeddingIndex(model);
    await index.embedAndAdd('note-1', 'the knee hurt after running');
    await index.embedAndAdd('note-2', 'read about money and taxes');
    const hits = await index.search('knee pain', 2, 0.05);
    expect(hits.length).toBeGreaterThan(0);
  });

  it('drops the index when the model version changes', () => {
    const model = new HashedEmbeddingModel();
    const index = new EmbeddingIndex(model);
    index.add('a', model.embedSync('hello'));
    const restored = EmbeddingIndex.deserialize({ modelId: 'other-model-v9', dimension: 256, entries: index.serialize().entries });
    expect(restored.size).toBe(0);
  });
});

describe('the pre-digest', () => {
  it('tags free text offline', () => {
    expect(tagFreeText('ran 3k, knee felt off')).toContain('injury');
    expect(tagFreeText('felt exhausted and sleepy')).toContain('low-energy');
    expect(tagFreeText('traveling for work')).toContain('busy');
    expect(tagFreeText('all good')).not.toContain('injury');
  });

  it('retrieves the most relevant past notes', () => {
    const notes = [
      { path: 'scratch/notes-to-self.md#knee', text: 'the knee hurt after running' },
      { path: 'scratch/notes-to-self.md#tax', text: 'read about money and taxes' },
    ];
    const result = preDigest(notes, {
      date: '2026-01-01',
      dayType: 'normal',
      focus: 'run',
      daysMissed: 0,
      quests: [],
      dungeons: [],
      rewards: { xp: 0, gold: 0, keys: 0 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
      debrief: { note: 'ran 3k, knee felt off' },
    });
    expect(result.tags).toContain('injury');
    expect(result.notes[0]?.path).toContain('knee');
  });
});
