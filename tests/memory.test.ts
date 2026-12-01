import { describe, expect, it } from 'vitest';

import { planCandidates, preDigest, tagFreeText } from '../src/ai/planner';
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
import { journalDay, journalReview, journalWorld } from '../src/memory/journal';
import { MemoryTools } from '../src/memory/tools';
import { validPlan } from './fixtures';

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

describe('the plan answer', () => {
  it('reads a single plan', () => {
    expect(planCandidates({ id: 'p1' })).toHaveLength(1);
  });

  it('reads a two-day plan set', () => {
    const candidates = planCandidates({ plans: [{ id: 'p1' }, { id: 'p2' }] });
    expect(candidates).toHaveLength(2);
  });

  it('reads a bare list of plans', () => {
    expect(planCandidates([{ id: 'p1' }, { id: 'p2' }])).toHaveLength(2);
  });

  it('never returns nothing', () => {
    expect(planCandidates(null)).toHaveLength(1);
    expect(planCandidates('nonsense')).toHaveLength(1);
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

describe('the journal', () => {
  const digest = {
    date: '2026-01-01',
    dayType: 'normal' as const,
    focus: 'run',
    daysMissed: 0,
    quests: [
      {
        questId: 'q1',
        title: 'Morning run',
        state: 'completed' as const,
        predicted: 0.8,
        actual: 1,
        usedTwoMinute: false,
      },
      {
        questId: 'q2',
        title: 'Reading',
        state: 'declined' as const,
        predicted: 0.5,
        actual: 0,
        usedTwoMinute: false,
      },
    ],
    dungeons: [],
    rewards: { xp: 40, gold: 10, keys: 1 },
    penalties: { xp: 5, gold: 0, rankDrop: false },
  };

  it('writes the closed day down', () => {
    const files = journalDay(createMemoryFiles(Date.now()), digest);
    const summary = files.find((file) => file.path === 'quests/history-summary.md');
    expect(summary?.body).toContain('2026-01-01');
    expect(summary?.body).toContain('done 1');
  });

  it('records the dropped quests as a pattern', () => {
    const files = journalDay(createMemoryFiles(Date.now()), digest);
    const patterns = files.find((file) => file.path === 'user/patterns.md');
    expect(patterns?.body).toContain('dropped Reading');
  });

  it('writes a note to self', () => {
    const files = journalDay(createMemoryFiles(Date.now()), digest);
    const notes = files.find((file) => file.path === 'scratch/notes-to-self.md');
    expect(notes?.body).toContain('2026-01-01');
  });

  it('folds a weekly review into the files', () => {
    const files = journalReview(createMemoryFiles(Date.now()), {
      patterns: ['mornings are the reliable ones'],
      summary: 'a quiet week',
      handoff: 'push the mornings',
    });
    const patterns = files.find((file) => file.path === 'user/patterns.md');
    expect(patterns?.body).toContain('mornings are the reliable ones');
    const decisions = files.find((file) => file.path === 'ops/decisions-log.md');
    expect(decisions?.body).toContain('a quiet week');
  });

  it('writes the plan\'s own reason into the decision log', () => {
    const files = journalDay(createMemoryFiles(Date.now()), digest, {
      decision: 'The morning run carries the day.',
    });
    const decisions = files.find((file) => file.path === 'ops/decisions-log.md');
    expect(decisions?.body).toContain('The morning run carries the day.');
  });

  it('leaves the decision log alone when the plan said nothing', () => {
    const files = journalDay(createMemoryFiles(Date.now()), digest);
    const decisions = files.find((file) => file.path === 'ops/decisions-log.md');
    expect(decisions?.body).not.toContain('2026-01-01');
  });

  it('writes the signals into the event log', () => {
    const files = journalDay(createMemoryFiles(Date.now()), digest, {
      signals: [
        { type: 'quest_accepted', at: 0, reason: 'quest accepted' },
        { type: 'day_closed', at: 0, reason: 'day closed' },
      ],
    });
    const events = files.find((file) => file.path === 'ops/events.md');
    expect(events?.body).toContain('quest_accepted');
    expect(events?.body).toContain('day_closed');
  });
});

describe('the live world in the files', () => {
  it('writes the schedule down', () => {
    const files = journalWorld(createMemoryFiles(Date.now()), {
      settings: {
        completeDayTime: '22:00',
        wakeTime: '06:40',
        planLengthDays: 2,
        autoRun: true,
        autoRunTime: '22:00',
        revealPlanAt: 'morning',
      },
      mode: 'standard',
    });
    const schedule = files.find((file) => file.path === 'ops/schedule.md');
    expect(schedule?.body).toContain('Complete Day: 22:00');
    expect(schedule?.body).toContain('Wake time: 06:40');
    expect(schedule?.body).toContain('in the morning');
  });

  it('writes the quests that are on the stage down', () => {
    const files = journalWorld(createMemoryFiles(Date.now()), {
      settings: {
        completeDayTime: '22:00',
        wakeTime: '06:40',
        planLengthDays: 1,
        autoRun: false,
        autoRunTime: '22:00',
        revealPlanAt: 'close',
      },
      mode: 'hard',
      plan: validPlan(),
    });
    const active = files.find((file) => file.path === 'quests/active.md');
    expect(active?.body).toContain('Morning walk');
    expect(active?.body).toContain('Study block');
  });
});
