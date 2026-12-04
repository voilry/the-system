/**
 * THE SYSTEM — the design laws, checked against the source.
 *
 * Source of truth: docs/design.md 4 (the laws), 14 (the iconography) and
 * 16 (the copy).
 *
 * Some of the design's rules are not about behaviour. They are about what
 * the source is allowed to contain: no borders, no emoji, no ALL CAPS, no
 * console. A rule like that is not checked when the app is run — it is
 * checked when the code is written, and the code is where the rule has to
 * hold.
 *
 * These tests read the sources. That is deliberate: a border in a style
 * sheet and an emoji in a string are invisible to every other kind of
 * test, and both are things the design says never happen.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const SOURCES = [...walk(join(ROOT, 'src')), ...walk(join(ROOT, 'app'))];

function sourceOf(path: string): string {
  return readFileSync(path, 'utf8');
}

function rel(path: string): string {
  return relative(ROOT, path);
}

/**
 * The strings in a source, with the comments taken out.
 *
 * The laws are about what the app shows, not about what the source says
 * about the app. The file headers are written in capitals on purpose — the
 * project's own name — and they are not copy the user ever reads.
 */
function stringLiterals(text: string): string[] {
  const withoutComments = text
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    // A `//` that follows a colon is a URL, not a comment.
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const literals = withoutComments.matchAll(
    /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g,
  );
  return [...literals].map((match) => match[1] ?? match[2] ?? match[3] ?? '');
}

describe('the sources', () => {
  it('are there to check', () => {
    expect(SOURCES.length).toBeGreaterThan(50);
  });
});

describe('law one: no borders', () => {
  it('draws no border anywhere', () => {
    // design.md 4 — "Never outline a container, button, input, card or
    // chip. Shapes are defined by fill tone and by space around them."
    const offenders: string[] = [];
    for (const file of SOURCES) {
      const text = sourceOf(file);
      text.split('\n').forEach((line, index) => {
        if (/borderWidth|borderColor|borderStyle|borderTopWidth|borderBottomWidth/.test(line)) {
          offenders.push(`${rel(file)}:${index + 1}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});

describe('law two: no ALL CAPS', () => {
  it('sets no uppercase transform', () => {
    // design.md 4 — "No `textTransform: uppercase`, no small-caps, no
    // wide-tracked labels."
    const offenders: string[] = [];
    for (const file of SOURCES) {
      sourceOf(file)
        .split('\n')
        .forEach((line, index) => {
          if (/textTransform\s*:\s*['"]uppercase['"]/.test(line)) {
            offenders.push(`${rel(file)}:${index + 1}`);
          }
        });
    }
    expect(offenders).toEqual([]);
  });

  it('writes no shouted label', () => {
    // A word of three letters or more in capitals is a label the design
    // says not to write. The exceptions it names — the ranks E, D, C, B,
    // A, S — are single letters, and the unit symbols are not words.
    const shouted = /\b[A-Z]{3,}\b/g;
    const allowed = new Set([
      'XP', // The currency's own name.
      'NFC', // Android's own.
      'URL', // The endpoint's own.
      'JSON', // The format's own.
      'API', // The endpoint's own.
      'POST', // The request's own.
      'YYYY',
      'MM',
      'DD',
      'HH', // The date and clock formats.
      'BLEED', // The background's own name.
      'ANIM',
    ]);
    const offenders: string[] = [];
    for (const file of SOURCES) {
      if (rel(file).startsWith('tests/')) continue;
      stringLiterals(sourceOf(file)).forEach((literal) => {
        for (const match of literal.matchAll(shouted)) {
          if (allowed.has(match[0])) continue;
          offenders.push(`${rel(file)}: ${match[0]} in "${literal.slice(0, 60)}"`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});

describe('law six: no emoji', () => {
  it('writes no emoji anywhere', () => {
    // design.md 14 — "No emoji anywhere in the UI."
    const emoji =
      /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE0F}\u{2B00}-\u{2BFF}]/u;
    const offenders: string[] = [];
    for (const file of SOURCES) {
      sourceOf(file)
        .split('\n')
        .forEach((line, index) => {
          if (emoji.test(line)) offenders.push(`${rel(file)}:${index + 1}`);
        });
    }
    expect(offenders).toEqual([]);
  });
});

describe('the icons', () => {
  it('draws every glyph it names', () => {
    // A glyph added to the list and not drawn is a blank button. The
    // switch in the component and the union of names have to agree.
    const file = join(ROOT, 'src/components/Glyph.tsx');
    const text = sourceOf(file);

    const union = text.match(/export type GlyphName =([\s\S]*?);/);
    expect(union).not.toBeNull();
    const names = [...(union?.[1] ?? '').matchAll(/'([^']+)'/g)].map((match) => match[1]);
    expect(names.length).toBeGreaterThan(10);

    const drawn = new Set(
      [...text.matchAll(/case '([^']+)':/g)].map((match) => match[1]),
    );
    for (const name of names) {
      expect(drawn.has(name)).toBe(true);
    }
  });

  it('draws nothing that it does not name', () => {
    const file = join(ROOT, 'src/components/Glyph.tsx');
    const text = sourceOf(file);
    const union = text.match(/export type GlyphName =([\s\S]*?);/);
    const names = new Set(
      [...(union?.[1] ?? '').matchAll(/'([^']+)'/g)].map((match) => match[1]),
    );
    for (const match of text.matchAll(/case '([^']+)':/g)) {
      expect(names.has(match[1])).toBe(true);
    }
  });
});

describe('the privacy of the sources', () => {
  it('logs nothing', () => {
    // plan.md 16.4 — the app keeps what the user gave it on the user's
    // own phone. A line on the log takes it off the phone.
    const offenders: string[] = [];
    for (const file of SOURCES) {
      sourceOf(file)
        .split('\n')
        .forEach((line, index) => {
          if (/\bconsole\.(log|info|warn|error|debug|trace)\b/.test(line)) {
            offenders.push(`${rel(file)}:${index + 1}`);
          }
        });
    }
    expect(offenders).toEqual([]);
  });

  it('keeps the api key out of the memory', () => {
    // The key is the one secret the app holds. It goes to the keystore
    // and to the endpoint and nowhere else. The memory layer is a set of
    // plain files the user can read, and the key has to stay out of them.
    const memory = walk(join(ROOT, 'src/memory'));
    const offenders: string[] = [];
    for (const file of memory) {
      sourceOf(file)
        .split('\n')
        .forEach((line, index) => {
          if (/apiKey|api_key|bearer/i.test(line)) {
            offenders.push(`${rel(file)}:${index + 1}`);
          }
        });
    }
    expect(offenders).toEqual([]);
  });
});

describe('the assets', () => {
  it('are on disk where the code says they are', () => {
    // The grain is generated by a script and checked in. A missing file
    // is a blank background.
    const grain = join(ROOT, 'assets/grain.png');
    expect(statSync(grain).size).toBeGreaterThan(0);
  });
});
