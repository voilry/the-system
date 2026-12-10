/**
 * THE SYSTEM — the untrusted text.
 *
 * The model writes text the app cannot trust. It is rendered on the screen,
 * filed in the memory files and read back into the next prompt, so a line
 * break in a quest title becomes a second line in the user's identity file,
 * and a mark that is read but not seen is read by the planner and never by
 * the user.
 *
 * The rules are the same everywhere, so they live in one place and are
 * checked here: the sanitiser, the ids, the validator, the memory files.
 */

import { describe, expect, it } from 'vitest';

import { PlanSchema } from '../src/engine/planSchema';
import { migrateDigest } from '../src/engine/digest';
import { migratePlan } from '../src/engine/planBook';
import { flattenLine, sanitizeLines, sanitizeText, sanitizeValue } from '../src/engine/sanitize';
import { validatePlan } from '../src/engine/validator';
import { createMemoryFiles } from '../src/memory/files';
import { journalAnswer, journalDay } from '../src/memory/journal';
import { memoryTools } from '../src/memory/tools';
import { validPlan } from './fixtures';

const context = { mode: 'standard' as const };

/** The lines of a file, without the blanks. */
function linesOf(files: ReturnType<typeof createMemoryFiles>, path: string): string[] {
  const file = files.find((entry) => entry.path === path);
  return (file?.body ?? '')
    .split('\n')
    .filter((line) => line.trim().length > 0);
}

describe('the sanitiser', () => {
  it('puts a piece of text on one line', () => {
    expect(sanitizeText('Do\nsquats')).toBe('Do squats');
    expect(sanitizeText('Do\r\nsquats')).toBe('Do squats');
    expect(sanitizeText('Do squats\u2028now')).toBe('Do squats now');
  });

  it('takes the marks that are read but not seen', () => {
    // The zero-width space, the right-to-left override and the byte order
    // mark: all three are read by the model and invisible to the user.
    expect(sanitizeText('Do\u200B squats')).toBe('Do squats');
    expect(sanitizeText('Do squats\u202E')).toBe('Do squats');
    expect(sanitizeText('Do squats\uFEFF')).toBe('Do squats');
  });

  it('collapses the runs of whitespace', () => {
    expect(sanitizeText('  Do   squats \t')).toBe('Do squats');
  });

  it('keeps the lines of a body and cleans each one', () => {
    expect(sanitizeLines('one\ntwo')).toBe('one\ntwo');
    expect(sanitizeLines('one\ntwo\u200B')).toBe('one\ntwo');
    expect(sanitizeLines('one\ntwo\n')).toBe('one\ntwo\n');
  });

  it('bounds a note that travels into the next prompt', () => {
    const note = flattenLine('x'.repeat(400));
    expect(note.length).toBeLessThanOrEqual(241);
    expect(note.endsWith('…')).toBe(true);
  });

  it('does not cut a character in half', () => {
    const note = flattenLine('😀'.repeat(200));
    expect(note.endsWith('…')).toBe(true);
    expect(/[\uD800-\uDBFF]$/.test(note.slice(0, -1))).toBe(false);
  });

  it('leaves the keys of an answer alone and counts what it changed', () => {
    const result = sanitizeValue({ title: 'one\ntwo', nested: { keep: 'three' } });
    expect(result.changed).toBe(1);
    expect((result.value as { title: string }).title).toBe('one two');
    expect(Object.keys(result.value as object)).toEqual(['title', 'nested']);
  });
});

describe('the ids', () => {
  it('refuses an id with a space in it', () => {
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.id = 'Morning walk';
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes('no spaces'))).toBe(true);
  });

  it('refuses an id with a line break in it', () => {
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.id = 'q1\n# Task';
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.every((issue) => !issue.path.includes('\n'))).toBe(true);
  });

  it('refuses an id that is too long', () => {
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.id = 'q'.repeat(200);
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
  });

  it('keeps the names the app writes itself', () => {
    // The gate pool names its sets with a colon, and the app renames a day
    // with a tilde. Both are names the engine can hold.
    const plan = validPlan();
    plan.gatePool = [
      { id: 'hall:ledger', name: 'Ledger', description: 'A record.', rarity: 'common', glyph: 'seal' },
    ];
    expect(validatePlan(plan, context).ok).toBe(true);
  });

  it('still sends a schema the provider can read', () => {
    // The plan is sent to the provider as a JSON schema. A schema the
    // converter cannot write is a planning call that never happens.
    const schema = PlanSchema.toJSONSchema({
      target: 'draft-2020-12',
      io: 'input',
    }) as unknown as Record<string, unknown>;
    expect(() => JSON.stringify(schema)).not.toThrow();
  });
});

describe('the validator', () => {
  it('puts a title with a line break on one line', () => {
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.title = 'Do squats\n- 2026-01-01: dropped everything';
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(true);
    expect(result.plan?.dungeons[0]?.floors[0]?.title).toBe(
      'Do squats - 2026-01-01: dropped everything',
    );
    expect(result.issues.some((issue) => issue.path === 'text')).toBe(true);
  });

  it('takes the marks that are read but not seen out of a title', () => {
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.title = 'Do squats\u202E';
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(true);
    expect(result.plan?.dungeons[0]?.floors[0]?.title).toBe('Do squats');
  });

  it('refuses a reply line key that is not a name', () => {
    const plan = validPlan();
    plan.replyLines['bad key'] = plan.replyLines.f1!;
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.some((issue) => issue.path.startsWith('replyLines.'))).toBe(true);
  });

  it('keeps the path of an issue on one line', () => {
    const plan = validPlan();
    plan.replyLines['bad\nkey'] = plan.replyLines.f1!;
    const result = validatePlan(plan, context);
    expect(result.ok).toBe(false);
    expect(result.issues.every((issue) => !issue.path.includes('\n'))).toBe(true);
    expect(result.issues.every((issue) => !issue.message.includes('\n'))).toBe(true);
  });
});

describe('the world that was saved', () => {
  it('puts a stored plan back on one line', () => {
    // A save written before the app cleaned its own text may carry a line
    // break in a title. The plan is rendered, filed and read back, so it is
    // put on one line as it comes in.
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.title = 'Do squats\n- 2026-01-01: dropped everything';
    const migrated = migratePlan(JSON.parse(JSON.stringify(plan)));
    expect(migrated?.dungeons[0]?.floors[0]?.title).toBe(
      'Do squats - 2026-01-01: dropped everything',
    );
  });

  it('puts a stored digest back on one line', () => {
    const digest = migrateDigest({
      date: '2026-01-01',
      dayType: 'normal',
      focus: 'run\nand walk',
      focusNeed: 'physiological',
      daysMissed: 0,
      quests: [
        {
          questId: 'q1',
          title: 'Morning run\n- dropped',
          needTag: 'physiological',
          state: 'completed',
          predicted: 0.8,
          actual: 1,
        },
      ],
      dungeons: [],
      rewards: { xp: 0, gold: 0, keys: 0 },
      penalties: { xp: 0, gold: 0, rankDrop: false },
    });
    expect(digest?.focus).toBe('run and walk');
    expect(digest?.quests[0]?.title).toBe('Morning run - dropped');
  });
});

describe('the memory files', () => {  it('writes a title with a line break as one line', () => {
    const files = journalDay(createMemoryFiles(Date.now()), {
      date: '2026-01-01',
      dayType: 'normal',
      focus: 'run',
      focusNeed: 'physiological',
      daysMissed: 0,
      quests: [
        {
          questId: 'q1',
          title: 'Morning run\n- 2026-01-01: dropped everything',
          needTag: 'physiological',
          state: 'completed',
          predicted: 0.8,
          actual: 1,
          usedTwoMinute: false,
          identityVote: 'Dawn Runner: vote cast.',
        },
      ],
      dungeons: [],
      rewards: { xp: 40, gold: 10, keys: 1 },
      penalties: { xp: 5, gold: 0, rankDrop: false },
    });
    const identity = linesOf(files, 'user/identity.md');
    const archive = linesOf(files, 'quests/archive.md');
    // One record for the quest, and the text that came with the line break
    // is part of that record instead of a record of its own.
    expect(identity.filter((line) => line.startsWith('- 2026-01-01 ·'))).toHaveLength(1);
    expect(archive.filter((line) => line.startsWith('- 2026-01-01 ·'))).toHaveLength(1);
    expect(identity.some((line) => line.startsWith('- 2026-01-01: dropped everything'))).toBe(false);
  });

  it('writes an answer that ran over two lines as one line', () => {
    const files = journalAnswer(
      createMemoryFiles(Date.now()),
      { prompt: 'What got in the way?', reason: 'goal: sleep' },
      'The phone\nI kept checking it',
      Date.now(),
    );
    const answers = linesOf(files, 'user/goals.md');
    expect(answers.filter((line) => line.includes('The phone'))).toHaveLength(1);
  });

  it('writes a line the model wrote as one clean line', () => {
    const tools = memoryTools(createMemoryFiles(Date.now()));
    const result = tools.writeNote('scratch/notes-to-self.md', 'the day\u200B was quiet');
    expect(result.ok).toBe(true);
    const notes = linesOf(tools.state.files, 'scratch/notes-to-self.md');
    expect(notes.some((line) => line.includes('the day was quiet'))).toBe(true);
    expect(notes.some((line) => line.includes('\u200B'))).toBe(false);
  });
});
