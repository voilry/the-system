/**
 * THE SYSTEM — the pre-ship checklist, run on every screen.
 *
 * Source of truth: docs/design.md 21 (the pre-ship checklist) and 13 (the
 * components), with 6 (shape), 7 (space) and 4 (colour) behind them.
 *
 * The checklist says to run twelve questions on every screen. Some of them
 * are answered by a thumb on a phone: the emptiness, the focal point, the
 * sixty frames a second. The rest are answered by the source, because a
 * border, a radius written by hand or a second accent is in the code and
 * not on the screen.
 *
 * These tests read the sources. That is deliberate: a radius written as a
 * number is invisible to every other kind of test, and the design says the
 * components are built from tokens.
 */

import { readdirSync, readFileSync } from 'node:fs';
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

const SCREENS = walk(join(ROOT, 'app')).filter((file) => !file.endsWith('_layout.tsx'));
const COMPONENTS = walk(join(ROOT, 'src/components'));
const DRAWN = [...SCREENS, ...COMPONENTS];

function sourceOf(path: string): string {
  return readFileSync(path, 'utf8');
}

function rel(path: string): string {
  return relative(ROOT, path);
}

/** The style block of one named style in a source. */
function styleBlock(text: string, name: string): string {
  const match = text.match(new RegExp(`\\n  ${name}: \\{([\\s\\S]*?)\\n  \\}`));
  return match?.[1] ?? '';
}

/**
 * The base style of every pressable in a source.
 *
 * The opening tag is found by counting braces, because `onPress={() => …}`
 * holds a `>` that does not end the tag.
 */
function pressableStyles(text: string): string[] {
  const found: string[] = [];
  let index = text.indexOf('<Pressable');
  while (index !== -1) {
    let depth = 0;
    let end = index;
    for (; end < text.length; end += 1) {
      const char = text[end];
      if (char === '{') depth += 1;
      else if (char === '}') depth -= 1;
      else if (char === '>' && depth === 0) break;
    }
    const tag = text.slice(index, end);
    const prop = tag.match(/style=\{([^}]*)\}/);
    const first = prop?.[1]?.match(/styles\.(\w+)/);
    if (first?.[1]) found.push(first[1]);
    index = text.indexOf('<Pressable', end);
  }
  return found;
}

/**
 * The numbers the table owns.
 *
 * design.md 13 — "All components are built from tokens. No hardcoded
 * colors, sizes or springs." The table in `src/theme/tokens.ts` is that
 * home, and these are the numbers it holds. A metric written by hand in a
 * screen is a second home for it, and a screen that changes the touch
 * target would leave the others behind.
 */
const TOKEN_NUMBERS = [
  28, // sliderThumb
  30, // rarityPillHeight
  32, // switchHeight, dockGlyphHeight
  34, // chipHeight
  40, // dockGlyph
  48, // touchMin
  52, // secondaryHeight, switchWidth
  56, // inputHeight, questionChipHeight
  60, // primaryHeight
  64, // dockHeight, gateHoldHeight
  150, // marketTileHeight
  220, // momentCircle
  260, // takeoverRipple
  360, // takeoverBloom
];

describe('the shape audit', () => {
  it('takes every radius from the scale', () => {
    // design.md 6.2 — the radius scale, and nothing else. A circle is the
    // one exception: its radius is half its own size, so it is written as
    // half of a number that is in the table.
    const offenders: string[] = [];
    for (const file of DRAWN) {
      sourceOf(file)
        .split('\n')
        .forEach((line, index) => {
          const match = line.match(/borderRadius:\s*([^,]+),/);
          if (!match) return;
          const value = (match[1] ?? '').trim();
          if (value.includes('radii[')) return;
          if (value.endsWith('/ 2')) return;
          if (value.endsWith('.radius')) return;
          offenders.push(`${rel(file)}:${index + 1}: ${value}`);
        });
    }
    expect(offenders).toEqual([]);
  });
});

describe('the thumb audit', () => {
  it('gives every touch target its floor', () => {
    // design.md 7 — "Touch targets: at least 48dp, and 56dp for primary
    // actions." A row that reaches 48 by its padding is a row that can be
    // 47 tomorrow, so the floor is written down.
    const offenders: string[] = [];
    for (const file of SCREENS) {
      const text = sourceOf(file);
      for (const named of pressableStyles(text)) {
        const body = styleBlock(text, named);
        if (body.length === 0) continue;
        if (/aspectRatio/.test(body)) continue;
        if (!/minHeight|height/.test(body)) {
          offenders.push(`${rel(file)}: ${named} says no height`);
          continue;
        }
        if (!/sizes\./.test(body)) {
          offenders.push(`${rel(file)}: ${named} writes its height by hand`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('the metric audit', () => {
  it('writes no metric the table already owns', () => {
    // A width or a height is a component's size, so it comes from the
    // table. A minimum or a maximum width is a measure of the layout — how
    // far the line reaches, how wide the card is — and it belongs to the
    // screen that has it.
    const offenders: string[] = [];
    for (const file of DRAWN) {
      sourceOf(file)
        .split('\n')
        .forEach((line, index) => {
          const match = line.match(/\b(width|height|minHeight|maxHeight):\s*(\d+),/);
          if (!match) return;
          const value = Number(match[2]);
          if (!TOKEN_NUMBERS.includes(value)) return;
          offenders.push(`${rel(file)}:${index + 1}: ${match[1]}: ${value}`);
        });
    }
    expect(offenders).toEqual([]);
  });
});

/** The colour tokens a source names. */
function colorTokens(text: string): string[] {
  const names = [
    ...text.matchAll(/colors\.([A-Za-z][\w-]*)/g),
    ...text.matchAll(/colors\['([\w-]+)'\]/g),
  ].map((match) => match[1] ?? '');
  return names;
}

describe('the colour audit', () => {
  /**
   * The screens the design gives more than one tone, and why.
   *
   * design.md 4.4 — "One accent per screen. `ember` is the default. `clay`
   * may appear next to it only to show stakes." The design's own screen
   * specs are the exceptions, and they are written down here so a second
   * accent cannot arrive without a reason.
   */
  const TWO_TONES: Record<string, string> = {
    'today.tsx':
      'design.md 15.2 gives the cleared floors sage and the boss floor ember.',
    'quest.tsx':
      'The completion moment blooms in sage (design.md 4.2 — cleared), and the screen accent is ember.',
  };

  it('gives every screen one accent', () => {
    const offenders: string[] = [];
    for (const file of SCREENS) {
      const text = sourceOf(file);
      const name = file.split('/').pop() ?? '';
      const tones = new Set<string>();
      for (const token of colorTokens(text)) {
        if (token.startsWith('ember')) tones.add('ember');
        if (token.startsWith('sage')) tones.add('sage');
      }
      if (tones.size > 1 && !TWO_TONES[name]) {
        offenders.push(`${name}: ${[...tones].join(' and ')}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('uses clay only where something is lost', () => {
    // design.md 4.2 — "Stakes and loss only (penalties, skipped cost, rank
    // slip). Never decoration."
    const loss = /stake|loss|lost|penalt|collapsed|dodged|expired|delta|slip/i;
    const offenders: string[] = [];
    for (const file of SCREENS) {
      const text = sourceOf(file);
      const clay = colorTokens(text).some((token) => token.startsWith('clay'));
      if (!clay) continue;
      if (!loss.test(text)) offenders.push(`${file.split('/').pop()}: clay with no loss`);
    }
    expect(offenders).toEqual([]);
  });
});

describe('the thumb zone audit', () => {
  it('keeps the primary action out of the scrolling body', () => {
    // design.md 7 — "Primary actions live in the bottom third, full width
    // minus margins." A primary action inside the scroll view scrolls away
    // with the content: the user has to scroll back down to find the button
    // they came for.
    const offenders: string[] = [];
    for (const file of SCREENS) {
      const text = sourceOf(file);
      const open = text.indexOf('<ScrollView');
      if (open === -1) continue;
      const close = text.indexOf('</ScrollView>', open);
      if (close === -1) continue;
      for (const match of text.matchAll(/variant="primary"/g)) {
        const at = match.index ?? 0;
        if (at > open && at < close) {
          offenders.push(`${file.split('/').pop()}: a primary action scrolls away`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('the one-primary audit', () => {
  /**
   * The screens that write two, and why only one of them is ever on screen.
   *
   * design.md 13.1 — "One per screen." The rule is about what the user sees,
   * so a second button in the source is only a fault when both can be on the
   * screen at once. These three are the ones that write two, and the reason
   * each is safe is written down here so the next reader does not have to
   * work it out again.
   */
  const TWO_PRIMARIES: Record<string, string> = {
    'complete-day.tsx':
      'The Close button belongs to the debrief and the Continue button to the planning phase. The phases are exclusive.',
    'plan-reveal.tsx':
      'The Back button belongs to the empty state and the Enter button to the plan. The empty state returns early.',
    'settings.tsx':
      'Each primary belongs to its own sheet, and a sheet covers the screen behind it.',
  };

  it('gives every screen one primary action', () => {
    const offenders: string[] = [];
    for (const file of SCREENS) {
      const text = sourceOf(file);
      const name = file.split('/').pop() ?? '';
      const count = [...text.matchAll(/variant="primary"/g)].length;
      if (count > 1 && !TWO_PRIMARIES[name]) {
        offenders.push(`${name}: ${count} primary actions`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('the focal point audit', () => {
  it('gives every screen at most one focal card', () => {
    // design.md 13.3 — "The focal card is bone with ink text and r-xl. A
    // screen has at most one focal card." Two bone cards on one screen are
    // two focal points, and the eye has nowhere to land.
    //
    // The card is the `ShapeCard` component, so the count is the component's
    // own focal cards plus any focal card a screen wrote by hand.
    const offenders: string[] = [];
    for (const file of SCREENS) {
      const text = sourceOf(file);
      const component = [...text.matchAll(/<ShapeCard\s+focal/g)].length;
      const hand = [
        ...text.matchAll(
          /backgroundColor:\s*colors\.bone,[\s\S]{0,120}?borderRadius:\s*radii\['r-xl'\]/g,
        ),
      ].length;
      const reverse = [
        ...text.matchAll(
          /borderRadius:\s*radii\['r-xl'\],[\s\S]{0,120}?backgroundColor:\s*colors\.bone/g,
        ),
      ].length;
      const total = component + hand + reverse;
      if (total > 1) {
        offenders.push(`${file.split('/').pop()}: ${total} focal cards`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('the spring audit', () => {
  it('writes no spring numbers outside the theme', () => {
    // design.md 8.2 — "Define these once in the theme and never hardcode
    // spring numbers in components."
    const offenders: string[] = [];
    for (const file of DRAWN) {
      sourceOf(file)
        .split('\n')
        .forEach((line, index) => {
          if (/stiffness\s*:|damping\s*:|\bmass\s*:/.test(line)) {
            offenders.push(`${rel(file)}:${index + 1}`);
          }
        });
    }
    expect(offenders).toEqual([]);
  });
});

describe('the opacity audit', () => {
  it('writes no alpha by hand', () => {
    // design.md 13 — the components are built from tokens. A faded control
    // and a dimmed price are two different things, so they are two numbers
    // in the table, and a screen that writes its own alpha is a third
    // home for a value the design already named.
    const offenders: string[] = [];
    for (const file of DRAWN) {
      sourceOf(file)
        .split('\n')
        .forEach((line, index) => {
          const match = line.match(/opacity[:=]\s*\{?(\d+(?:\.\d+)?)/);
          if (!match) return;
          offenders.push(`${rel(file)}:${index + 1}: ${match[1]}`);
        });
    }
    expect(offenders).toEqual([]);
  });
});

describe('the ambient audit', () => {
  it('pauses every ambient layer when the user cannot see it', () => {
    // design.md 8.4 — "Ambient motion pauses when the app is backgrounded
    // or the screen is not focused." Two layers move on their own: the
    // background grain and the Core's breath. Both have to be told when to
    // stop, and the only place that knows is the layer itself.
    const offenders: string[] = [];
    for (const file of walk(join(ROOT, 'src'))) {
      // The hook itself is where the clock lives; the layers are the callers.
      if (file.endsWith('useAmbientPhase.ts')) continue;
      const text = sourceOf(file);
      if (!text.includes('useAmbientPhase(')) continue;
      if (!/AppState\.currentState === 'active'/.test(text)) {
        offenders.push(`${rel(file)}: no foreground check`);
      }
      if (!/active:\s*[^,]+/.test(text)) {
        offenders.push(`${rel(file)}: the phase is always active`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('the motion audit', () => {
  it('keeps every moment under two and a half seconds', () => {
    // design.md 8.4 and 13.9 — the moment is skippable and never holds the
    // user. The timing table in the component is the place the number
    // lives, so it is read from there.
    const text = sourceOf(join(ROOT, 'src/components/Moment.tsx'));
    const table = text.match(/const TIMING[\s\S]*?\n\};/);
    expect(table).not.toBeNull();
    const rows = [...(table?.[0] ?? '').matchAll(
      /(small|medium|large):\s*\{\s*anticipation:\s*(\d+),\s*burst:\s*(\d+),\s*settle:\s*(\d+)/g,
    )];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const total = Number(row[2]) + Number(row[3]) + Number(row[4]);
      expect(total, `${row[1]} runs for ${total}ms`).toBeLessThanOrEqual(2500);
    }
  });
});
