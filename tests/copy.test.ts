/**
 * THE SYSTEM — the copy rules.
 *
 * Source of truth: docs/design.md 16 (Copy and text rules) and
 * docs/plan.md 7.6 (personas and voice).
 *
 * The rules are tested here and in the sources: a rule that only lives in a
 * document is a rule that lasts until the next edit.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  COPY_LIMITS,
  applyCopyRules,
  copyIssues,
  hasAllCaps,
  isTitleCased,
  normalizeCopy,
  sentenceCount,
  withoutExclamation,
  wordCount,
} from '../src/engine/copy';
import { validatePlan } from '../src/engine/validator';
import { buildStarterPlan } from '../src/engine/starterPlan';
import { overrideRules } from '../src/engine/overrides';
import { amountLine, currencyLine, unitOf, unitWord } from '../src/domain/currency';
import { closeInsight, focusWindowLine, hourLabel } from '../src/domain/insight';
import { spaceView } from '../src/domain/selectors';
import { validPlan } from './fixtures';

const ROOT = process.cwd();

describe('the copy rules', () => {
  it('counts the words and the sentences', () => {
    expect(wordCount('  Two floors today.  ')).toBe(3);
    expect(wordCount('')).toBe(0);
    expect(sentenceCount('One thing.')).toBe(1);
    expect(sentenceCount('One thing. Another thing.')).toBe(2);
    expect(sentenceCount('Logged!')).toBe(1);
  });

  it('hears a shouted word', () => {
    // design.md 16.2 — no ALL CAPS.
    expect(hasAllCaps('DO 20 PUSHUPS')).toBe(true);
    expect(hasAllCaps('40 XP')).toBe(true);
    expect(hasAllCaps('Two floors today.')).toBe(false);
    // The names of the platform's own things are not the app shouting.
    expect(hasAllCaps('The API key')).toBe(false);
  });

  it('knows a title from a name', () => {
    // design.md 16.2 — no Title Case On Every Word.
    expect(isTitleCased('Move The Body')).toBe(true);
    expect(isTitleCased('Move the body')).toBe(false);
    // The glossary's own terms are names.
    expect(isTitleCased('Health Connect')).toBe(false);
    expect(isTitleCased('Usage Access')).toBe(false);
  });

  it('says what the copy breaks', () => {
    expect(copyIssues('DO 20 PUSHUPS', 'title', 'system')).toContain('Copy must not use all caps');
    expect(copyIssues('Move The Body', 'title', 'system')).toContain('Titles are sentence case');
    expect(copyIssues('Logged!', 'line', 'system')).toContain(
      'The System voice takes no exclamation marks',
    );
    expect(copyIssues('A title that runs on and on', 'title', 'system')).toContain(
      'Titles are four words or fewer',
    );
    expect(copyIssues('One. Two. Three.', 'body', 'system')).toContain(
      'Body text is one or two sentences',
    );
  });

  it('lets the other personas use an exclamation mark', () => {
    // design.md 16.10 — personas may use them, sparingly.
    expect(copyIssues('Logged!', 'line', 'cute')).not.toContain(
      'The System voice takes no exclamation marks',
    );
    expect(copyIssues('Logged! Well done!', 'line', 'cute')).toContain(
      'One exclamation mark at most',
    );
  });

  it('keeps a clean copy clean', () => {
    expect(copyIssues('Move the body', 'title', 'system')).toEqual([]);
    expect(copyIssues('Two floors today.', 'line', 'system')).toEqual([]);
  });
});

describe('the copy repairs', () => {
  it('puts a shouted word back in sentence case', () => {
    expect(normalizeCopy('DO 20 PUSHUPS', 'system')).toBe('Do 20 pushups');
  });

  it('writes the currency the way the design writes it', () => {
    // design.md 16.9 — "xp", never "XP".
    expect(normalizeCopy('40 XP earned', 'system')).toBe('40 xp earned');
  });

  it('leaves the platform names alone', () => {
    expect(normalizeCopy('The API key', 'system')).toBe('The API key');
  });

  it('takes the exclamation mark out of the System voice', () => {
    expect(normalizeCopy('Logged!', 'system')).toBe('Logged.');
    expect(withoutExclamation('Wait! What?')).toBe('Wait. What?');
    expect(withoutExclamation('Wait!.')).toBe('Wait.');
  });

  it('leaves the other personas their voice', () => {
    expect(normalizeCopy('Logged!', 'cute')).toBe('Logged!');
  });

  it('lowers the words of a title that is in title case', () => {
    // design.md 16.2 — no Title Case On Every Word.
    expect(normalizeCopy('Move The Body', 'system', 'title')).toBe('Move the body');
    expect(normalizeCopy('Morning Walk', 'system', 'title')).toBe('Morning walk');
  });

  it('leaves a name alone', () => {
    // A name is a name: plan.md's own dungeon is "The Hollow Court".
    expect(normalizeCopy('THE HOLLOW COURT', 'system', 'name')).toBe('The Hollow Court');
    expect(normalizeCopy('The Hollow Court', 'system', 'name')).toBe('The Hollow Court');
  });

  it('writes the names of the app the same way every time', () => {
    expect(normalizeCopy('the system will wait', 'system')).toBe('The System will wait');
    expect(normalizeCopy('Health Connect is off', 'system')).toBe('Health Connect is off');
  });

  it('does not uncapitalise a name it does not know', () => {
    // "Read Tolkien" is not a title in title case that can be repaired
    // safely. The check reports it; the repair leaves it alone.
    expect(normalizeCopy('Read Tolkien', 'system', 'title')).toBe('Read Tolkien');
  });
});

describe('the copy of a plan', () => {
  it('repairs every string the user can read', () => {
    const plan = validPlan({
      focus: 'TWO FLOORS TODAY!',
      dungeons: [
        {
          ...validPlan().dungeons[0]!,
          name: 'The Hollow Court',
          floors: [
            {
              ...validPlan().dungeons[0]!.floors[0]!,
              title: 'Move The Body',
              objective: 'WALK FOR TWENTY MINUTES.',
              cue: 'After your first glass of water.',
            },
          ],
        },
      ],
    });

    const result = applyCopyRules(plan, 'system');
    expect(result.plan.focus).toBe('Two floors today.');
    expect(result.plan.dungeons[0]?.floors[0]?.title).toBe('Move the body');
    expect(result.plan.dungeons[0]?.floors[0]?.objective).toBe('Walk for twenty minutes.');
    // A dungeon is named, so its name keeps its capitals.
    expect(result.plan.dungeons[0]?.name).toBe('The Hollow Court');
    expect(result.issues.length).toBeGreaterThan(0);
  });

  it('repairs the lines the System says', () => {
    const plan = validPlan({
      replyLines: {
        f1: {
          onTime: 'Logged!',
          late: 'Late, but logged.',
          partial: 'Half logged.',
          streak: 'Streak holds.',
          personalBest: 'Best yet.',
          dodged: 'Skipped.',
        },
      },
    });
    const result = applyCopyRules(plan, 'system');
    expect(result.plan.replyLines.f1?.onTime).toBe('Logged.');
  });
});

describe('the validator and the copy', () => {
  it('repairs a plan that shouts and says so', () => {
    const plan = validPlan();
    plan.dungeons[0]!.floors[0]!.title = 'DO THE THING';
    const result = validatePlan(plan, { mode: 'standard', persona: 'system' });
    expect(result.ok).toBe(true);
    expect(result.plan?.dungeons[0]?.floors[0]?.title).toBe('Do the thing');
    expect(result.issues.some((issue) => issue.message === 'Copy must not use all caps')).toBe(true);
  });

  it('keeps the voice the persona asked for', () => {
    const plan = validPlan();
    plan.replyLines.f1!.onTime = 'Logged!';
    const system = validatePlan(plan, { mode: 'standard', persona: 'system' });
    expect(system.plan?.replyLines.f1?.onTime).toBe('Logged.');
    const cute = validatePlan(plan, { mode: 'standard', persona: 'cute' });
    expect(cute.plan?.replyLines.f1?.onTime).toBe('Logged!');
  });

  it('holds the notes it gives the next night to a handful', () => {
    const plan = validPlan();
    for (const floor of plan.dungeons[0]!.floors) {
      floor.title = 'DO THE THING';
      floor.objective = 'DO THE OTHER THING';
      floor.cue = 'DO IT LATER';
      floor.identityVote = 'DO THE VOTE';
      floor.twoMinute.title = 'DO IT NOW';
      floor.twoMinute.objective = 'DO IT BRIEFLY';
    }
    const result = validatePlan(plan, { mode: 'standard', persona: 'system' });
    const copyNotes = result.issues.filter((issue) => issue.path.startsWith('copy.'));
    expect(copyNotes.length).toBeLessThanOrEqual(6);
    // The rest is counted, not listed.
    expect(result.issues.some((issue) => issue.path === 'copy')).toBe(true);
  });
});

describe('the starter day', () => {
  it('obeys the copy rules in the System voice', () => {
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'system',
      mode: 'standard',
    });
    const result = applyCopyRules(plan, 'system');
    expect(result.issues).toEqual([]);
    for (const set of Object.values(result.plan.replyLines)) {
      expect(set.onTime).not.toContain('!');
      expect(set.dodged).not.toContain('!');
    }
  });

  it('lets the cute persona be cute', () => {
    const plan = buildStarterPlan({
      date: '2026-01-01',
      goals: [],
      persona: 'cute',
      mode: 'standard',
    });
    const result = applyCopyRules(plan, 'cute');
    expect(result.issues).toEqual([]);
  });
});

describe('the currency', () => {
  it('writes one key and two keys', () => {
    expect(unitWord(1, 'key')).toBe('key');
    expect(unitWord(2, 'key')).toBe('keys');
    expect(unitWord(0, 'key')).toBe('keys');
    expect(unitWord(3, 'shard')).toBe('shards');
    expect(unitWord(3, 'gold')).toBe('gold');
    expect(unitWord(3, 'xp')).toBe('xp');
  });

  it('writes the amount and the unit together', () => {
    expect(amountLine(1, 'key')).toBe('1 key');
    expect(amountLine(4, 'key')).toBe('4 keys');
    expect(amountLine(40, 'xp')).toBe('40 xp');
  });

  it('knows the unit a currency is written in', () => {
    expect(unitOf('gold')).toBe('gold');
    expect(unitOf('keys')).toBe('key');
    expect(unitOf('shards')).toBe('shard');
  });

  it('leaves the zeroes out of a line', () => {
    expect(currencyLine({ xp: 40, gold: 20, keys: 1 })).toBe('40 xp · 20 gold · 1 key');
    expect(currencyLine({ xp: 0, gold: 0, keys: 2 })).toBe('2 keys');
    expect(currencyLine(undefined)).toBe('');
  });
});

describe('the insight at the close of the day', () => {
  const at = (hour: number, minute = 0) => new Date(2026, 0, 6, hour, minute).getTime();

  it('finds the hour the work gets done in', () => {
    const insight = closeInsight([], [at(7), at(7, 30), at(8), at(19)]);
    expect(insight).toBe('Best focus window this week: 7 to 9am.');
  });

  it('says nothing when one quest is not a window', () => {
    expect(closeInsight([], [at(7)])).toBeUndefined();
    expect(closeInsight([], [])).toBeUndefined();
  });

  it('writes the hours the way a person says them', () => {
    expect(hourLabel(0)).toBe('12am');
    expect(hourLabel(7)).toBe('7am');
    expect(hourLabel(12)).toBe('12pm');
    expect(hourLabel(13)).toBe('1pm');
    expect(focusWindowLine({ start: 23, end: 1, count: 3 })).toBe('11 to 1am');
    expect(focusWindowLine({ start: 11, end: 13, count: 3 })).toBe('11 to 1pm');
  });
});

describe('the System lines the app writes itself', () => {
  it('never talks about the System in the third person', () => {
    // The line on the Space is the System's own voice: it does not say
    // "the System will not speak" while it is not speaking.
    for (const override of ['sick', 'travel', 'exams', 'leave-me-alone'] as const) {
      const line = overrideRules(override).systemLine;
      expect(line).not.toContain('The System');
      expect(wordCount(line)).toBeLessThanOrEqual(COPY_LIMITS.lineWords);
    }
  });

  it('keeps the Space action short', () => {
    // design.md 16.3 — buttons are one or two words.
    const now = new Date(2026, 0, 1, 9, 0).getTime();
    const states = [
      { plans: {}, days: {}, settings: { override: undefined }, economy: { streak: 0 }, questRuntimes: {} },
      {
        plans: { '2026-01-01': validPlan() },
        days: {},
        settings: { override: undefined },
        economy: { streak: 4 },
        questRuntimes: {},
      },
    ];
    for (const state of states) {
      const view = spaceView(state as never, now);
      expect(wordCount(view.actionLabel)).toBeLessThanOrEqual(2);
      expect(wordCount(view.line)).toBeLessThanOrEqual(COPY_LIMITS.lineWords);
    }
  });
});
/* ------------------------------------------------------------------ *
 * The app's own copy, read from the sources.
 * ------------------------------------------------------------------ */

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

/** The strings in a source, with the comments taken out. */
function stringLiterals(text: string): string[] {
  const withoutComments = text
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const literals = withoutComments.matchAll(
    /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g,
  );
  return [...literals].map((match) => match[1] ?? match[2] ?? match[3] ?? '');
}

/**
 * The files that hold the copy the user reads.
 *
 * The persona guides are not in the list: they are the model's handbook,
 * and the cute persona is allowed an exclamation mark. The starter plan is
 * not in the list for the same reason — its cute lines carry one, and the
 * System lines beside them do not.
 */
const COPY_SOURCES = [
  ...walk(join(ROOT, 'app')),
  ...walk(join(ROOT, 'src/domain')),
  ...walk(join(ROOT, 'src/components')),
  ...walk(join(ROOT, 'src/services')),
  ...walk(join(ROOT, 'src/hooks')),
  // The System's own lines, in the engine.
  join(ROOT, 'src/engine/overrides.ts'),
];

describe("the app's own copy", () => {
  it('takes no exclamation mark', () => {
    // design.md 16.10 — no exclamation marks in the default System voice.
    const offenders: string[] = [];
    for (const file of COPY_SOURCES) {
      stringLiterals(readFileSync(file, 'utf8')).forEach((literal) => {
        if (literal.includes('!')) {
          offenders.push(`${relative(ROOT, file)}: ${literal.slice(0, 60)}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });

  it('has no placeholder tone', () => {
    // design.md 16.11 — no "Oops!" and no "Something went wrong." Say
    // what happened and what to do.
    const banned = ['oops', 'something went wrong', 'not available yet', 'coming soon', 'todo'];
    const offenders: string[] = [];
    for (const file of COPY_SOURCES) {
      stringLiterals(readFileSync(file, 'utf8')).forEach((literal) => {
        const lower = literal.toLowerCase();
        if (banned.some((phrase) => lower.includes(phrase))) {
          offenders.push(`${relative(ROOT, file)}: ${literal.slice(0, 60)}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });

  it('keeps the button labels short', () => {
    // design.md 16.3 — buttons are one or two words.
    const offenders: string[] = [];
    for (const file of walk(join(ROOT, 'app'))) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/<Button[^>]*?\blabel="([^"]+)"/g)) {
        const label = match[1] ?? '';
        if (wordCount(label) > 2) {
          offenders.push(`${relative(ROOT, file)}: ${label}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('the Space line', () => {
  it('is ten words or fewer', () => {
    // design.md 16.3 — the System line is ten words or fewer.
    const state = {
      plans: {},
      days: {},
      settings: { override: undefined },
      economy: { streak: 0 },
      questRuntimes: {},
    };
    const view = spaceView(state as never, new Date(2026, 0, 1, 9, 0).getTime());
    expect(wordCount(view.line)).toBeLessThanOrEqual(COPY_LIMITS.lineWords);
  });
});

