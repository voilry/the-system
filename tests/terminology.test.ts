/**
 * THE SYSTEM — the words the app and the model use.
 *
 * Source of truth: docs/plan.md 24 (the glossary) and docs/design.md 21.8
 * ("consistent terms, matching the concept doc glossary: day, plan, dungeon,
 * floor, quest, Gate, key, codex, relic").
 *
 * The glossary names the things. The app and the prompt have to use the same
 * name for the same thing, or the user reads a word the docs never taught
 * them and the model writes a different word than the screen shows.
 *
 * The rule is tested here and in the sources: a word that is only right in a
 * document is a word that lasts until the next edit.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { dungeonGateLine } from '../src/domain/lines';
import { MarketEffectSchema } from '../src/engine/planSchema';

const ROOT = process.cwd();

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
 * The frozen prompt is allowed one sentence: it is where the word is
 * defined. "Dungeons: themed chains of quests with floors" — that is the
 * glossary's own sentence, and it teaches the model what a dungeon is.
 */
const FROZEN_PROMPT = join(ROOT, 'src/ai/prompts/frozen.ts');

/** This file names the old word on purpose: it is the rule, not a user. */
const THIS_FILE = join(ROOT, 'tests/terminology.test.ts');

const SOURCES = [
  ...walk(join(ROOT, 'app')),
  ...walk(join(ROOT, 'src')),
  ...walk(join(ROOT, 'tests')),
].filter((file) => file !== FROZEN_PROMPT && file !== THIS_FILE);

describe('the name of the dungeon', () => {
  it('is the name the glossary gives it', () => {
    // plan.md 24 — "Dungeon. A themed chain of quests with floors and a boss
    // floor." The thing is a dungeon. "Chain" is how the glossary describes
    // it, not what the app calls it.
    //
    // The old market effect name is allowed: the migration has to name the
    // shape it renames.
    const offenders: string[] = [];
    for (const file of SOURCES) {
      const text = readFileSync(file, 'utf8');
      const lines = text.split('\n');
      lines.forEach((line, index) => {
        if (/\bchains?\b/i.test(line) && !line.includes('unlock-chain')) {
          offenders.push(`${relative(ROOT, file)}:${index + 1}: ${line.trim().slice(0, 70)}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });

  it('is the name the model is taught', () => {
    // The prompt and the screen have to use the same word, or the model
    // writes "the chain of the day" and the screen says "the dungeon".
    const prompt = readFileSync(join(ROOT, 'src/ai/prompts/tasks.ts'), 'utf8');
    expect(/\bchain\b/i.test(prompt)).toBe(false);
  });

  it('is the name the screen says', () => {
    // The line that tells the user why a floor is shut.
    const line = dungeonGateLine(
      {
        id: 'd1',
        name: 'The Hollow Court',
        rank: 'C',
        theme: 'stillness',
        window: { start: '09:00', end: '17:00' },
        entryCondition: { type: 'always' },
        reward: { xp: 10, gold: 0, keys: 0 },
        floors: [],
      },
      'window',
      new Date(2026, 0, 1, 7, 0).getTime(),
    );
    expect(line).toBe('The dungeon opens at 09:00.');
  });
});

describe('the names that are proper', () => {
  it('are written as names', () => {
    // The Gate and the Codex are the names of things. The dungeon and the
    // quest are ordinary nouns.
    const offenders: string[] = [];
    const files = [
      ...walk(join(ROOT, 'app')),
      ...walk(join(ROOT, 'src/domain')),
      ...walk(join(ROOT, 'src/components')),
      ...walk(join(ROOT, 'src/services')),
    ];
    for (const file of files) {
      for (const literal of stringLiterals(readFileSync(file, 'utf8'))) {
        if (/\bthe (gate|codex)\b/.test(literal)) {
          offenders.push(`${relative(ROOT, file)}: ${literal.slice(0, 60)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('the market effect that unlocks a dungeon', () => {
  it('is written with the name of the thing it unlocks', () => {
    expect(MarketEffectSchema.safeParse({ type: 'unlock-dungeon', dungeonId: 'd1' }).success).toBe(
      true,
    );
    expect(
      MarketEffectSchema.safeParse({ type: 'unlock-chain', chainId: 'd1' } as unknown).success,
    ).toBe(false);
  });
});
