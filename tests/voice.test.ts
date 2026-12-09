/**
 * THE SYSTEM — the voice.
 *
 * Source of truth: docs/design.md 11 (the System line), 15.4 (the
 * interrupt), 15.6 (the Return) and 16 (the copy rules).
 *
 * The System says a number and a noun, and the noun has to agree with the
 * number. "1 minute left." is a line; "1 minutes left." says two things at
 * once and both of them are wrong. The rule lives in one place, and the
 * sources are read on every run so a line written the old way is a failing
 * test rather than a line the user reads.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { countNoun, pluralNoun, verbFor } from '../src/engine/copy';
import { dayShapeLine, deriveSystemLine, dungeonGateLine } from '../src/domain/lines';
import { spaceView } from '../src/domain/selectors';
import { activatePlan, createWorld, noteUsage } from '../src/engine/world';
import type { ContingencyCondition, Dungeon, SealedEvent } from '../src/engine/types';
import { looseQuest, validPlan } from './fixtures';

const ROOT = join(__dirname, '..');
const NOW = new Date(2026, 0, 1, 9, 0).getTime();

describe('the number and the noun', () => {
  it('agree with each other', () => {
    expect(countNoun(0, 'floor')).toBe('0 floors');
    expect(countNoun(1, 'floor')).toBe('1 floor');
    expect(countNoun(2, 'floor')).toBe('2 floors');
    expect(countNoun(11, 'minute')).toBe('11 minutes');
  });

  it('takes a noun that does not end in s', () => {
    expect(pluralNoun(1, 'day')).toBe('day');
    expect(pluralNoun(3, 'day')).toBe('days');
    expect(pluralNoun(2, 'quest', 'quests')).toBe('quests');
  });

  it('agree with the verb too', () => {
    expect(verbFor(1)).toBe('is');
    expect(verbFor(0)).toBe('are');
    expect(verbFor(2)).toBe('are');
  });
});

describe("the System's line on the Space", () => {
  it('counts the day in floors', () => {
    const state = activatePlan(createWorld(NOW), validPlan(), NOW);
    expect(spaceView(state, NOW).line).toBe('2 floors today.');
    expect(dayShapeLine(validPlan())).toBe('2 floors today.');
  });

  it('counts a day with no dungeon in quests', () => {
    // A quest outside a dungeon is a quest. Calling it a floor gives the
    // user a word the glossary gives another meaning.
    const plan = validPlan({ dungeons: [], quests: [looseQuest({ id: 'q9' })] });
    const state = activatePlan(createWorld(NOW), plan, NOW);
    expect(spaceView(state, NOW).line).toBe('1 quest today.');
  });

  it('counts both when the day has both', () => {
    const plan = validPlan({ quests: [looseQuest({ id: 'q9' })] });
    const state = activatePlan(createWorld(NOW), plan, NOW);
    expect(spaceView(state, NOW).line).toBe('2 floors and 1 quest today.');
  });

  it('never counts a sealed quest', () => {
    // design.md 15.2 — a sealed quest is not shown until it fires, so it is
    // not in the shape of the day either.
    const plan = validPlan();
    plan.sealed.push({
      id: 's1',
      kind: 'hidden-quest',
      window: { start: '13:00', end: '14:00' },
      quest: looseQuest({ id: 'h9' }),
    });
    const state = activatePlan(createWorld(NOW), plan, NOW);
    expect(spaceView(state, NOW).line).toBe('2 floors today.');
  });

  it('says the minutes in the number they are', () => {
    const plan = validPlan();
    const state = activatePlan(createWorld(NOW), plan, NOW);
    const runtimes = {
      ...state.questRuntimes,
      f1: {
        ...state.questRuntimes.f1!,
        state: 'in-progress' as const,
        startedAt: NOW - 59 * 60_000,
        expiresAt: NOW + 60_000,
      },
    };
    expect(spaceView({ ...state, questRuntimes: runtimes }, NOW).line).toBe('1 minute left.');
  });
});

describe("the System's line in an interrupt", () => {
  const event = (condition: ContingencyCondition): SealedEvent => ({
    id: 'e1',
    kind: 'interrupt',
    window: { start: '09:00', end: '20:00' },
    condition,
  });

  it('agrees with the floor it counts', () => {
    // The day is a dungeon and nothing else, so a completion is a floor.
    const plan = validPlan();
    expect(
      deriveSystemLine(event({ type: 'completion-count', count: 1, before: '21:00' }), undefined, plan),
    ).toBe('1 floor is down.');
    expect(
      deriveSystemLine(event({ type: 'completion-count', count: 3, before: '21:00' }), undefined, plan),
    ).toBe('3 floors are down.');
  });

  it('says quest when the day holds one', () => {
    // A day with a quest of its own holds both kinds, and a completion may
    // be either. The line says quest, which is true either way.
    const mixed = validPlan({ quests: [validPlan().dungeons[0]!.floors[0]!] });
    expect(
      deriveSystemLine(event({ type: 'completion-count', count: 1, before: '21:00' }), undefined, mixed),
    ).toBe('1 quest is done.');
  });

  it('agrees with the day it counts', () => {
    expect(deriveSystemLine(event({ type: 'streak-at-least', days: 1 }))).toBe('1 day in a row.');
    expect(deriveSystemLine(event({ type: 'streak-at-least', days: 4 }))).toBe('4 days in a row.');
  });

  it('agrees with the minutes it counts', () => {
    expect(
      deriveSystemLine(event({ type: 'scroll-minutes-after', minutes: 1, after: '09:00' })),
    ).toBe('You have been scrolling for 1 minute.');
    expect(
      deriveSystemLine(event({ type: 'idle-minutes-after', minutes: 47, after: '09:00' })),
    ).toBe('You have been idle for 47 minutes.');
  });
});

describe("the System's line on a shut dungeon", () => {
  const dungeon = (condition: ContingencyCondition): Dungeon => ({
    id: 'd1',
    name: 'The Hollow Court',
    rank: 'E',
    theme: 'court',
    reward: { xp: 60, gold: 30, keys: 1 },
    window: { start: '06:00', end: '22:00' },
    entryCondition: condition,
    floors: validPlan().dungeons[0]!.floors,
  });

  it('agrees with the day it waits for', () => {
    const line = dungeonGateLine(dungeon({ type: 'streak-at-least', days: 1 }), 'condition', NOW);
    expect(line).toBe('The dungeon opens after 1 day in a row.');
  });

  it('agrees with the floor it waits for', () => {
    const line = dungeonGateLine(
      dungeon({ type: 'completion-count', count: 1, before: '21:00' }),
      'condition',
      NOW,
    );
    expect(line).toBe('The dungeon opens once 1 floor is down.');
  });

  it('agrees with the minutes it waits for', () => {
    const line = dungeonGateLine(
      dungeon({ type: 'scroll-minutes-after', minutes: 1, after: '09:00' }),
      'condition',
      NOW,
    );
    expect(line).toBe('The dungeon opens after 1 minute of scrolling.');
  });
});

describe('the event log', () => {
  it('records the minutes it saw', () => {
    // The signal only fires when the threshold is crossed, so the number in
    // the log is never one. The line is still written through the same rule
    // as the rest of the app, so it stays right if the threshold moves.
    const state = noteUsage(
      createWorld(NOW),
      { date: '2026-01-01', scrollMinutes: 45, idleMinutes: 0, at: NOW },
      NOW,
    );
    const reason = state.signals.find((signal) => signal.type === 'scroll_threshold_hit')?.reason;
    expect(reason).toBe('45 minutes of scrolling today');
  });
});

/* ------------------------------------------------------------------ *
 * The sources, read on every run.
 * ------------------------------------------------------------------ */

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

/** The source without its comments. */
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/**
 * Every interpolation in a source, with the text that follows it.
 *
 * The braces are counted, so an expression with a block inside it does not
 * cut the text short.
 */
function interpolations(text: string): Array<{ code: string; after: string }> {
  const out: Array<{ code: string; after: string }> = [];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== '$' || text[index + 1] !== '{') continue;
    let depth = 0;
    let end = index + 1;
    for (; end < text.length; end += 1) {
      if (text[end] === '{') depth += 1;
      else if (text[end] === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    if (end >= text.length) break;
    out.push({ code: text.slice(index + 2, end), after: text.slice(end + 1, end + 40) });
    index = end;
  }
  return out;
}

/** The nouns that have a singular of their own. */
const PLURALS = [
  'minutes',
  'floors',
  'days',
  'quests',
  'keys',
  'shields',
  'times',
  'cards',
  'items',
  'relics',
  'shards',
  // The countable units the app knows how to write. A target's unit is put
  // back into its number by `targetUnit`, so a number in front of one of
  // these is a number and a noun that were written apart.
  'reps',
  'pushups',
  'squats',
  'situps',
  'lunges',
  'planks',
  'burpees',
  'pages',
  'chapters',
  'problems',
  'questions',
  'episodes',
  'rounds',
  'blocks',
  'sets',
  'drills',
  'stretches',
  'breaths',
  'lines',
  'words',
  'glasses',
  'sips',
  'steps',
  'hours',
  'miles',
  'kilometres',
  'kilometers',
];

/**
 * The copy the app writes.
 *
 * The memory files are in the list: the planner reads them, so a line that
 * says "1 day(s)" reaches the model that writes the next day.
 *
 * The planner is in the list as well. Its prompts are excluded, because
 * their numbers are frozen constants that can never be one; the planner's
 * own lines are written for the model to read and one of them counts the
 * days the user missed.
 */
const COPY_SOURCES = [
  ...walk(join(ROOT, 'app')),
  ...walk(join(ROOT, 'src/domain')),
  ...walk(join(ROOT, 'src/components')),
  ...walk(join(ROOT, 'src/memory')),
  join(ROOT, 'src/ai/planner.ts'),
];

describe("the app's own numbers", () => {
  it('never puts a number in front of a plural noun', () => {
    // A line written as `${count} minutes` cannot know how many there are,
    // so the noun is wrong the moment the number is one. The number and the
    // noun are written together by `countNoun` instead.
    const offenders: string[] = [];
    for (const file of COPY_SOURCES) {
      const source = withoutComments(readFileSync(file, 'utf8'));
      for (const { code, after } of interpolations(source)) {
        const match = after.match(/^\s+([a-z]+)\b/);
        if (!match) continue;
        const noun = match[1] ?? '';
        if (!PLURALS.includes(noun)) continue;
        // The helper writes the noun itself, so it is not a second one.
        if (code.includes('countNoun(') || code.includes('pluralWord(')) continue;
        offenders.push(`${relative(ROOT, file)}: \${${code}} ${noun}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('never writes a noun as "noun(s)"', () => {
    // "1 day(s)" is wrong for every number: it says "one days" when there
    // is one and "1 days" when there are not. The number and the noun are
    // written together by `countNoun` instead.
    const offenders: string[] = [];
    for (const file of COPY_SOURCES) {
      const source = withoutComments(readFileSync(file, 'utf8'));
      for (const { code, after } of interpolations(source)) {
        const match = after.match(/^\s+([a-z]+)\(s\)/);
        if (!match) continue;
        offenders.push(`${relative(ROOT, file)}: \${${code}} ${match[1]}(s)`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('never writes the plural of a noun by hand', () => {
    // "quest${count === 1 ? '' : 's'}" is the number and the noun falling
    // apart: the noun is right for one number and wrong for every other,
    // and the scan above cannot see it because the number comes after the
    // noun.
    const offenders: string[] = [];
    for (const file of COPY_SOURCES) {
      const source = withoutComments(readFileSync(file, 'utf8'));
      const pattern = /([a-z]+)\$\{[^}]*?\?\s*(''|"")\s*:\s*('s'|"s")[^}]*\}/g;
      let match = pattern.exec(source);
      while (match) {
        offenders.push(`${relative(ROOT, file)}: ${match[0]}`);
        match = pattern.exec(source);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('never puts a number in front of a plural noun in a view', () => {
    // The scan above reads the template literals. A view writes its text
    // the other way round — "{count} shards" as two pieces of markup — and
    // that was where the Gate's duplicate line hid: "1 shards" whenever a
    // duplicate gave one shard.
    const offenders: string[] = [];
    for (const file of COPY_SOURCES) {
      const source = withoutComments(readFileSync(file, 'utf8'));
      const pattern = /\{([^{}]+)\}\s+([a-z]+)\b/g;
      let match = pattern.exec(source);
      while (match) {
        const code = match[1] ?? '';
        const noun = match[2] ?? '';
        if (!PLURALS.includes(noun)) {
          match = pattern.exec(source);
          continue;
        }
        // The helper writes the noun itself, so it is not a second one.
        if (code.includes('countNoun(') || code.includes('pluralWord(')) {
          match = pattern.exec(source);
          continue;
        }
        offenders.push(`${relative(ROOT, file)}: {${code}} ${noun}`);
        match = pattern.exec(source);
      }
    }
    expect(offenders).toEqual([]);
  });
});
