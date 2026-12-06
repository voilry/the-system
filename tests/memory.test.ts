import { describe, expect, it } from 'vitest';

import { handoffNotes, planCandidates, preDigest, tagFreeText } from '../src/ai/planner';
import { EmbeddingIndex, HashedEmbeddingModel, cosineSimilarity, isTooSimilar } from '../src/memory/embeddings';
import {
  appendToFile,
  appendToSection,
  budgetFor,
  createMemoryFiles,
  isCoreFile,
  listSections,
  makeFile,
  migrateMemory,
  patchSection,
  readSection,
} from '../src/memory/files';
import { generateMap } from '../src/memory/map';
import { compactPatterns, mergeNearDuplicates, parsePatternLine, trimSection } from '../src/memory/compact';
import {
  journalDay,
  journalLore,
  journalPlan,
  journalProfile,
  journalReview,
  journalTitles,
  journalWorld,
} from '../src/memory/journal';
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

  it('starts every file with its description header', () => {
    // plan.md 12.3 — "Each file starts with a one-line description header,
    // which is how the map stays accurate." A file that is read on its own
    // has to say what it is.
    const files = createMemoryFiles(Date.now());
    for (const file of files) {
      expect(file.body.startsWith('<!--')).toBe(true);
      expect(file.body.split('\n')[0]).toContain(file.description);
    }
  });

  it('puts the header on a file saved by an older version', () => {
    const old = createMemoryFiles(Date.now()).map((file) =>
      file.path === 'user/profile.md'
        ? makeFile(file.path, file.description, '## goals\nOne\n', Date.now())
        : file,
    );
    // A body that was written before the header existed gets one on the way
    // in, and the header it had is not doubled.
    const stripped = old.map((file) =>
      file.path === 'user/profile.md'
        ? { ...file, body: '## goals\nOne\n' }
        : file,
    );
    const migrated = migrateMemory(stripped);
    const profile = migrated.find((file) => file.path === 'user/profile.md');
    expect(profile?.body.startsWith('<!--')).toBe(true);
    expect(profile?.body.match(/<!--/g)).toHaveLength(1);
    expect(profile?.body).toContain('## goals');
    expect(profile?.body).toContain('One');
  });

  it('patches a section', () => {
    const file = makeFile('user/profile.md', 'profile', '## goals\nOne\n\n## fails\nTwo\n', Date.now());
    const result = patchSection(file, 'goals', '## goals\nBetter\n');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.body).toContain('Better');
  });

  it('does not write the heading of a patched section twice', () => {
    const file = makeFile('user/profile.md', 'profile', '## goals\nOne\n\n## fails\nTwo\n', Date.now());
    const result = patchSection(file, 'goals', '## goals\nBetter\n');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // The section is read back whole: the content that was written is the
    // content that is read.
    expect(readSection({ ...file, body: result.body }, 'goals')).toContain('Better');
    // The heading is not duplicated.
    expect(listSections({ ...file, body: result.body })).toEqual(['goals', 'fails']);
  });

  it('patches a section that is given without its heading', () => {
    const file = makeFile('user/profile.md', 'profile', '## goals\nOne\n\n## fails\nTwo\n', Date.now());
    const result = patchSection(file, 'goals', 'Better\n');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(readSection({ ...file, body: result.body }, 'goals')).toContain('Better');
    expect(listSections({ ...file, body: result.body })).toEqual(['goals', 'fails']);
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

  it('refuses a path that walks out of the memory', () => {
    // The brain is a set of folders the app owns. A path that leaves them
    // is not a note, and a note that writes cannot be taken back.
    const tools = makeTools();
    for (const path of ['../secrets.md', '/etc/passwd', 'user/../../x.md', 'notes.txt', 'elsewhere/x.md']) {
      expect(tools.writeNote(path, 'A note.').ok).toBe(false);
      expect(tools.patchMemory(path, 'notes', '## notes\nA note.').ok).toBe(false);
      expect(tools.readFile(path).ok).toBe(false);
    }
    expect(tools.state.files.some((file) => file.path.includes('..'))).toBe(false);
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

  it('refuses a stat proposal aimed at another file', () => {
    // A read of the stats followed by a write somewhere else is not
    // read-before-write: it is a read that was never used.
    const tools = makeTools();
    tools.readFile('world/stats.md');
    const result = tools.proposeStat('world/lore.md', 'lore', '## lore\nSomething else.');
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('permission');
  });

  it('refuses a codex proposal aimed at another file', () => {
    const tools = makeTools();
    tools.readFile('world/codex.md');
    const result = tools.proposeSet('world/stats.md', 'stats', '## stats\nSomething else.');
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('permission');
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

  it('arms the cooldown it hands out', () => {
    // The tool layer keeps its own ledger when there is no live day. The
    // cooldown it gives has to be remembered, or the same interrupt can be
    // fired again the moment the budget allows.
    const tools = makeTools();
    expect(tools.fireInterrupt('i1', 0, 30).ok).toBe(true);
    const again = tools.fireInterrupt('i1', 60_000);
    expect(again.ok).toBe(false);
    expect(again.reason).toBe('cooldown');
    // The cooldown runs out: the second call is refused by the budget
    // instead, which is what is left of the day.
    const later = tools.fireInterrupt('i1', 31 * 60_000);
    expect(later.reason).toBe('budget');
  });

  it('names the forbidden actions', () => {
    const tools = makeTools();
    const result = tools.forbidden('set xp directly');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('forbidden');
  });

  it('searches the files by meaning, not by path', () => {
    const tools = makeTools();
    tools.patchMemory(
      'user/patterns.md',
      'patterns',
      '## patterns\nThe knee was bad after running.',
    );
    const result = tools.searchMemory('knee injury after running');
    expect(result.ok).toBe(true);
    // The hit names the file and the section it came from.
    expect(result.output).toMatch(/^[a-z]+\/[a-z-]+\.md > .+$/m);
  });

  it('does not search the frozen core', () => {
    // The rules are in the frozen prompt already, and the rules are not the
    // user's history. A search that answered from them would hand the
    // model its own instructions as a past note.
    const tools = makeTools();
    const result = tools.searchMemory('reported injury training');
    expect(result.output).toContain('Nothing in memory matches');
  });

  it('says when nothing in memory matches', () => {
    const tools = makeTools();
    const result = tools.searchMemory('zzzznothingmatchesthis');
    expect(result.ok).toBe(true);
    expect(result.output).toContain('Nothing in memory matches');
  });

  it('counts a search hit as a read', () => {
    const tools = makeTools();
    tools.patchMemory(
      'user/patterns.md',
      'patterns',
      '## patterns\nThe knee was bad after running.',
    );
    tools.searchMemory('knee injury after running');
    // The stats file was not in the hit, so it still needs its own read.
    const blocked = tools.proposeStat('world/stats.md', 'stats', '## stats\nA new stat.');
    expect(blocked.reason).toBe('not-read');
  });

  it('rebuilds the index when a file changes', () => {
    const tools = makeTools();
    tools.searchMemory('knee injury');
    tools.patchMemory('user/patterns.md', 'patterns', '## patterns\nThe knee was bad after running.');
    const result = tools.searchMemory('the knee was bad');
    expect(result.output).toContain('knee was bad');
  });

  it('rebuilds the index when a patch keeps the size of the file', () => {
    const tools = makeTools();
    // The patch swaps three letters for three letters, so the size of the
    // file does not change. The index still has to be rebuilt.
    tools.patchMemory('user/patterns.md', 'patterns', '## patterns\nThe knee was odd after running.');
    tools.searchMemory('knee');
    tools.patchMemory('user/patterns.md', 'patterns', '## patterns\nThe knee was bad after running.');
    const result = tools.searchMemory('knee was odd');
    expect(result.output).not.toContain('knee was odd');
  });

  it('finds a line inside a long section', () => {
    const tools = makeTools();
    tools.patchMemory(
      'user/patterns.md',
      'patterns',
      [
        '## patterns',
        'Ran three kilometres before work.',
        'Read twelve pages of a book about taxation.',
        'The knee hurt after running.',
        'Cooked dinner and cleaned the kitchen.',
        'Called my mother and talked for an hour.',
      ].join('\n'),
    );
    const result = tools.searchMemory('knee');
    // The line is found, not the whole section diluted by everything else.
    expect(result.output).toContain('knee hurt after running');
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

  it('compares a candidate against the candidates, not against the whole index', async () => {
    const model = new HashedEmbeddingModel();
    const index = new EmbeddingIndex(model);
    // Three unrelated notes crowd the top of the index.
    await index.embedAndAdd('other-1', 'the weather was cold and grey');
    await index.embedAndAdd('other-2', 'a chapter about taxation');
    await index.embedAndAdd('other-3', 'the train was late again');
    // This one is an exact match, so it takes the top spot on its own.
    await index.embedAndAdd('other-4', 'used the two-minute version 1 time(s)');
    // The candidate is close, but it is not the top of the index.
    await index.embedAndAdd('candidate', 'used the two-minute version 2 time(s)');

    const tooSimilar = await isTooSimilar(
      index,
      'used the two-minute version 1 time(s)',
      ['candidate'],
    );
    expect(tooSimilar).toBe(true);

    const notSimilar = await isTooSimilar(index, 'used the two-minute version 1 time(s)', [
      'other-2',
    ]);
    expect(notSimilar).toBe(false);
  });

  it('never calls an empty candidate set too similar', async () => {
    const model = new HashedEmbeddingModel();
    const index = new EmbeddingIndex(model);
    await index.embedAndAdd('note', 'the knee hurt after running');
    expect(await isTooSimilar(index, 'knee pain', [])).toBe(false);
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
    const files = createMemoryFiles(Date.now()).map((file) =>
      file.path === 'user/patterns.md'
        ? makeFile(
            file.path,
            file.description,
            ['## patterns', 'the knee hurt after running', 'read about money and taxes'].join('\n'),
            Date.now(),
          )
        : file,
    );
    const result = preDigest(files, {
      date: '2026-01-01',
      dayType: 'normal',
      focus: 'run',
      focusNeed: 'physiological',
      daysMissed: 0,
      quests: [],
      dungeons: [],
      rewards: { xp: 0, gold: 0, keys: 0 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
      debrief: { note: 'ran 3k, knee felt off' },
    });
    expect(result.tags).toContain('injury');
    expect(result.notes[0]?.path).toBe('user/patterns.md');
    expect(result.notes[0]?.text).toContain('knee hurt after running');
  });

  it('returns a snippet, not a whole file', () => {
    // plan.md 17.1 — "gets 5 snippets instead of whole files. This is the
    // biggest token saver." A hit that hands over the whole file is the
    // opposite of that.
    const files = createMemoryFiles(Date.now()).map((file) =>
      file.path === 'user/patterns.md'
        ? makeFile(
            file.path,
            file.description,
            [
              '## patterns',
              'the knee hurt after running',
              'read about money and taxes',
              'called my mother and talked for an hour',
            ].join('\n'),
            Date.now(),
          )
        : file,
    );
    const result = preDigest(files, {
      date: '2026-01-01',
      dayType: 'normal',
      focus: 'run',
      focusNeed: 'physiological',
      daysMissed: 0,
      quests: [],
      dungeons: [],
      rewards: { xp: 0, gold: 0, keys: 0 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
      debrief: { note: 'ran 3k, knee felt off' },
    });
    const hit = result.notes[0];
    expect(hit?.text).toContain('knee');
    // The line that had nothing to do with the question is not in the hit.
    expect(hit?.text).not.toContain('called my mother');
  });

  it('tags the usage patterns of the day', () => {
    // plan.md 6.3 step 2 names "38 min social scroll" as a thing the
    // pre-digest tags. The thresholds are the ones the signals use, so the
    // tag and the signal cannot disagree.
    const files = createMemoryFiles(Date.now());
    const digest = {
      date: '2026-01-01',
      dayType: 'normal',
      focus: 'run',
      focusNeed: 'physiological',
      daysMissed: 0,
      quests: [],
      dungeons: [],
      rewards: { xp: 0, gold: 0, keys: 0 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
      usage: {
        granted: true,
        windowStart: '2026-01-01T00:00:00.000Z',
        windowEnd: '2026-01-01T23:59:00.000Z',
        categories: { social: 52 },
        socialMinutes: 52,
        totalMinutes: 180,
        longestIdleMinutes: 75,
      },
    };
    const result = preDigest(files, digest as never);
    expect(result.tags).toContain('heavy-scrolling');
    expect(result.tags).toContain('idle');
  });

  it('tags nothing when the user did not share the usage', () => {
    const files = createMemoryFiles(Date.now());
    const digest = {
      date: '2026-01-01',
      dayType: 'normal',
      focus: 'run',
      focusNeed: 'physiological',
      daysMissed: 0,
      quests: [],
      dungeons: [],
      rewards: { xp: 0, gold: 0, keys: 0 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
      usage: {
        granted: false,
        windowStart: '2026-01-01T00:00:00.000Z',
        windowEnd: '2026-01-01T23:59:00.000Z',
        categories: {},
        socialMinutes: 0,
        totalMinutes: 0,
        longestIdleMinutes: 0,
      },
    };
    const result = preDigest(files, digest as never);
    expect(result.tags).not.toContain('heavy-scrolling');
    expect(result.tags).not.toContain('idle');
  });

  it('does not draw from the raw archive', () => {
    // plan.md 12.3 — "Raw history lives in the archive and is almost never
    // opened. The AI reads summaries." The archive holds every day in full,
    // so a similarity search that could reach it would always prefer it.
    const files = createMemoryFiles(Date.now()).map((file) =>
      file.path === 'quests/archive.md'
        ? makeFile(
            file.path,
            file.description,
            '## archive\n- 2026-01-01 · Morning run · done\n- 2026-01-01 · knee hurt after running\n',
            Date.now(),
          )
        : file,
    );
    const result = preDigest(files, {
      date: '2026-01-01',
      dayType: 'normal',
      focus: 'run',
      focusNeed: 'physiological',
      daysMissed: 0,
      quests: [],
      dungeons: [],
      rewards: { xp: 0, gold: 0, keys: 0 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
      debrief: { note: 'knee hurt after running' },
    });
    expect(result.notes.every((note) => note.path !== 'quests/archive.md')).toBe(true);
  });
});

describe('the handoff', () => {
  it('reads the notes the last runs left behind', () => {
    const files = createMemoryFiles(Date.now()).map((file) =>
      file.path === 'scratch/notes-to-self.md'
        ? makeFile(
            file.path,
            file.description,
            [
              '## notes',
              '- 2026-01-01: focus run · cleared Morning run',
              '- 2026-01-02: planned 3 quests around "run"',
            ].join('\n'),
            Date.now(),
          )
        : file,
    );
    const notes = handoffNotes(files);
    expect(notes).toHaveLength(2);
    expect(notes[1]).toContain('planned 3 quests');
  });

  it('is written when a day closes', () => {
    const files = journalDay(createMemoryFiles(Date.now()), {
      date: '2026-01-01',
      dayType: 'normal',
      focus: 'run',
      focusNeed: 'physiological',
      daysMissed: 0,
      quests: [
        {
          questId: 'q1',
          title: 'Morning run',
          needTag: 'physiological',
          state: 'completed',
          predicted: 0.8,
          actual: 1,
          usedTwoMinute: false,
        },
        {
          questId: 'q2',
          title: 'Reading',
          needTag: 'esteem',
          state: 'declined',
          predicted: 0.5,
          actual: 0,
          usedTwoMinute: false,
        },
      ],
      dungeons: [],
      rewards: { xp: 40, gold: 10, keys: 1 },
      penalties: { xp: 5, gold: 0, rankDrop: false },
      debrief: { note: 'the knee was off', mood: 'flat' },
    });
    const handoff = handoffNotes(files);
    // The line carries the context the next run cannot get anywhere else.
    expect(handoff[0]).toContain('focus run');
    expect(handoff[0]).toContain('cleared Morning run');
    expect(handoff[0]).toContain('dropped Reading');
    expect(handoff[0]).toContain('mood flat');
    expect(handoff[0]).toContain('the knee was off');
  });

  it('is written when a plan lands', () => {
    // plan.md 6.3 step 5 — the run ends with a handoff. A planning run that
    // left none was a run the next one could not pick up from.
    const plan = validPlan({ date: '2026-01-02' });
    const files = journalPlan(createMemoryFiles(Date.now()), plan);
    const handoff = handoffNotes(files);
    expect(handoff).toHaveLength(1);
    expect(handoff[0]).toContain('2026-01-02');
    expect(handoff[0]).toContain('planned');
  });
});

describe('the logs', () => {
  it('writes the line into the section the log is named after', () => {
    // A log file that holds one section today can hold two tomorrow, and a
    // line written past the section is a line the section read cannot find.
    const file = makeFile('user/profile.md', 'profile', '## goals\nOne\n\n## fails\nTwo\n', Date.now());
    const result = appendToSection(file, 'goals', '- Three');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(readSection({ ...file, body: result.body }, 'goals')).toContain('- Three');
    // The other section is untouched.
    expect(readSection({ ...file, body: result.body }, 'fails')).toContain('Two');
  });

  it('does not pile up empty lines', () => {
    // A log that grows one line a day grew two empty lines with it, and a
    // file that fills its budget with empty space refuses a line that would
    // have fitted.
    const file = makeFile('scratch/notes-to-self.md', 'notes', '## notes\n', Date.now());
    const first = appendToSection(file, 'notes', '- one');
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = appendToSection({ ...file, body: first.body }, 'notes', '- two');
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.body.split('\n').filter((line) => line.trim() === '')).toHaveLength(1);
    expect(second.body).toContain('- one');
    expect(second.body).toContain('- two');
  });
});

describe('the journal', () => {
  const digest = {
    date: '2026-01-01',
    dayType: 'normal' as const,
    focus: 'run',
    focusNeed: 'physiological',
    daysMissed: 0,
    quests: [
      {
        questId: 'q1',
        title: 'Morning run',
        needTag: 'physiological',
        state: 'completed' as const,
        predicted: 0.8,
        actual: 1,
        usedTwoMinute: false,
      },
      {
        questId: 'q2',
        title: 'Reading',
        needTag: 'esteem',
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

  it('writes the profile down', () => {
    // plan.md 6.3 step 5 — the profile is patched into the memory, and the
    // map advertises it to the planner every night.
    const files = journalProfile(createMemoryFiles(Date.now()), {
      goals: ['run a 5k'],
      baseline: 'runs twice a week',
      schedule: 'mornings',
      constraints: ['no training on Mondays'],
      works: ['the first run of the day'],
      fails: ['late sessions'],
      avoid: ['anything that wakes the house'],
      observations: ['skips evenings after a late night'],
      needsMap: [
        { id: 'body', name: 'Body', weight: 0.8, confidence: 0.3, evidence: ['finished two runs'] },
      ],
    }, []);
    const profile = files.find((file) => file.path === 'user/profile.md');
    expect(profile?.body).toContain('run a 5k');
    expect(profile?.body).toContain('no training on Mondays');
    expect(profile?.body).toContain('anything that wakes the house');
    expect(profile?.body).toContain('mornings');

    const map = files.find((file) => file.path === 'user/needs-map.md');
    expect(map?.body).toContain('Body');
    expect(map?.body).toContain('weight 0.80');
  });

  it('writes the stats down', () => {
    const files = journalProfile(
      createMemoryFiles(Date.now()),
      {
        goals: [],
        baseline: '',
        schedule: '',
        constraints: [],
        works: [],
        fails: [],
        avoid: [],
        observations: [],
        needsMap: [],
      },
      [{ id: 'blocks', name: 'Focus blocks', value: 4, evidence: 'study hours', delta: 2 }],
    );
    const stats = files.find((file) => file.path === 'world/stats.md');
    expect(stats?.body).toContain('Focus blocks: 4 (+2)');
    expect(stats?.body).toContain('study hours');
  });

  it('writes the lore down', () => {
    // plan.md 12.3 and 13 — the loot is the AI's own free column, and the
    // world bible is where what it invented is kept.
    const files = journalLore(createMemoryFiles(Date.now()), [
      { id: 'hall:ledger', name: 'Ledger of Hours', description: 'A record of every hour.', hint: 'Earned by closing a day.' },
    ]);
    const lore = files.find((file) => file.path === 'world/lore.md');
    expect(lore?.body).toContain('Ledger of Hours (hall)');
    expect(lore?.body).toContain('Earned by closing a day.');
  });

  it('adds a section a later version introduced to a saved file', () => {
    // The profile file of an old install has no "avoid" section. The
    // migration adds it, so the write that follows has somewhere to go.
    const old = createMemoryFiles(Date.now()).map((file) =>
      file.path === 'user/profile.md'
        ? makeFile(file.path, file.description, '## goals\n\n## constraints\n\n## works\n\n## fails\n', Date.now())
        : file,
    );
    const migrated = migrateMemory(old);
    const profile = migrated.find((file) => file.path === 'user/profile.md');
    expect(profile?.body).toContain('## avoid');
    expect(listSections(profile!)).toContain('avoid');
    // What was already written is still there.
    expect(profile?.body).toContain('## goals');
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

  it('keeps the titles the user already earned', () => {
    // The title list is cumulative: a title earned in March is still true in
    // December, so the second write must not erase the first.
    const files = journalTitles(createMemoryFiles(Date.now()), [
      { name: 'Dawn Runner', description: 'Ran before six.' },
      { name: 'Early Bird', description: 'Up before six.' },
    ]);
    const bible = files.find((file) => file.path === 'world/classes-titles.md');
    expect(bible?.body).toContain('Dawn Runner');
    expect(bible?.body).toContain('Early Bird');
  });

  it('writes the class the user holds', () => {
    const files = journalTitles(createMemoryFiles(Date.now()), [], {
      name: 'Builder',
      description: 'Ships every week.',
    });
    const bible = files.find((file) => file.path === 'world/classes-titles.md');
    expect(bible?.body).toContain('Builder');
  });

  it('leaves the classes section alone when only a title was earned', () => {
    const files = journalTitles(createMemoryFiles(Date.now()), [
      { name: 'Dawn Runner', description: 'Ran before six.' },
    ]);
    const bible = files.find((file) => file.path === 'world/classes-titles.md');
    expect(bible?.body).toContain('## classes');
    expect(bible?.body).toContain('## titles');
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

  it('keeps writing when a log has filled its budget', () => {
    // A summary file that is already at its limit.
    const full = createMemoryFiles(Date.now()).map((file) =>
      file.path === 'quests/history-summary.md'
        ? makeFile(
            file.path,
            file.description,
            `## summary\n${Array.from({ length: 200 }, (_, i) => `- 2026-01-01 · old line ${i}`).join('\n')}\n`,
            Date.now(),
          )
        : file,
    );
    const files = journalDay(full, digest);
    const summary = files.find((file) => file.path === 'quests/history-summary.md');
    // The day was still written down: the log made room for it.
    expect(summary?.body).toContain('2026-01-01 · normal · run');
    expect(summary?.size).toBeLessThanOrEqual(8_000);
  });

  it('keeps the pattern of the day when the pattern file has filled up', () => {
    // The pattern file is a log as well. The observation of a day that
    // actually happened is not dropped because the file filled up.
    const full = createMemoryFiles(Date.now()).map((file) =>
      file.path === 'user/patterns.md'
        ? makeFile(
            file.path,
            file.description,
            `## patterns\n${Array.from({ length: 400 }, (_, i) => `- 2026-01-01 · old observation number ${i}`).join('\n')}\n`,
            Date.now(),
          )
        : file,
    );
    const files = journalDay(full, digest);
    const patterns = files.find((file) => file.path === 'user/patterns.md');
    expect(patterns?.body).toContain('dropped Reading');
    expect(patterns?.size).toBeLessThanOrEqual(8_000);
  });

  it('keeps the review\'s own record when a log has filled its budget', () => {
    // The decision log is full. The review's summary is a record of a week
    // that actually happened, so the log makes room for it.
    const full = createMemoryFiles(Date.now()).map((file) =>
      file.path === 'ops/decisions-log.md'
        ? makeFile(
            file.path,
            file.description,
            `## decisions\n${Array.from({ length: 400 }, (_, i) => `- 2026-01-01 · old decision ${i}`).join('\n')}\n`,
            Date.now(),
          )
        : file,
    );
    const files = journalReview(full, { summary: 'The week held.' });
    const log = files.find((file) => file.path === 'ops/decisions-log.md');
    expect(log?.body).toContain('review: The week held.');
    expect(log?.size).toBeLessThanOrEqual(8_000);
  });

  it('keeps the review\'s patterns when they do not fit the file', () => {
    // The model wrote more than the pattern file can hold. The patterns are
    // the point of the review, so they are merged and cut down instead of
    // being dropped.
    const patterns = Array.from(
      { length: 400 },
      (_, i) => `observation ${'x'.repeat(24)}${i} about the morning`,
    );
    const files = journalReview(createMemoryFiles(Date.now()), { patterns });
    const file = files.find((entry) => entry.path === 'user/patterns.md');
    expect(file?.body).toContain('## patterns');
    expect(file?.body).toContain(`observation ${'x'.repeat(24)}0 about the morning`);
    expect(file?.size).toBeLessThanOrEqual(8_000);
    // The file holds the patterns that fit, not all four hundred of them.
    const lines = (file?.body ?? '').split('\n').filter((line) => line.startsWith('- '));
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.length).toBeLessThanOrEqual(20);
  });
});

describe('the compaction of memory', () => {
  it('merges the same observation written twice', () => {
    const merged = mergeNearDuplicates([
      { dates: ['2026-01-01'], text: 'dropped Morning walk' },
      { dates: ['2026-01-02'], text: 'dropped Morning walk' },
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.dates).toEqual(['2026-01-01', '2026-01-02']);
  });

  it('keeps two observations that are not the same', () => {
    const merged = mergeNearDuplicates([
      { dates: ['2026-01-01'], text: 'dropped Morning walk' },
      { dates: ['2026-01-02'], text: 'used the two-minute version 1 time(s)' },
    ]);
    expect(merged).toHaveLength(2);
  });

  it('reads a dated line apart from the observation', () => {
    const entry = parsePatternLine('- 2026-01-05: dropped Morning walk');
    expect(entry?.dates).toEqual(['2026-01-05']);
    expect(entry?.text).toBe('dropped Morning walk');
  });

  it('reads a line with no date', () => {
    const entry = parsePatternLine('- mornings are the reliable ones');
    expect(entry?.dates).toEqual([]);
    expect(entry?.text).toBe('mornings are the reliable ones');
  });

  it('compacts the pattern file in place', () => {
    const files = createMemoryFiles(Date.now()).map((file) =>
      file.path === 'user/patterns.md'
        ? makeFile(
            file.path,
            file.description,
            '## patterns\n- 2026-01-01: dropped Morning walk\n- 2026-01-02: dropped Morning walk\n',
            Date.now(),
          )
        : file,
    );
    const compacted = compactPatterns(files);
    const patterns = compacted.find((file) => file.path === 'user/patterns.md');
    expect(patterns?.body).toContain('2026-01-01, 2026-01-02');
    expect(patterns?.body.match(/dropped Morning walk/g)).toHaveLength(1);
  });

  it('trims a log to the lines the planner reads', () => {
    const body = ['## summary', '', ...Array.from({ length: 40 }, (_, i) => `- line ${i}`)].join('\n');
    const files = createMemoryFiles(Date.now()).map((file) =>
      file.path === 'quests/history-summary.md'
        ? makeFile(file.path, file.description, body, Date.now())
        : file,
    );
    const trimmed = trimSection(files, 'quests/history-summary.md', 'summary', 30);
    const summary = trimmed.find((file) => file.path === 'quests/history-summary.md');
    expect(summary?.body).toContain('- line 39');
    expect(summary?.body).not.toContain('- line 9\n');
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
