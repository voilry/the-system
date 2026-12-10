/**
 * THE SYSTEM — the sanitiser for model-written text.
 *
 * The model writes text the app cannot trust. It is rendered on the screen,
 * filed in the memory files and read back into the next prompt, so a line
 * break in a quest title becomes a second line in the user's identity file,
 * and a zero-width mark in a reply line is read by the planner and never by
 * the user.
 *
 * The rules are the same everywhere, so they live in one place:
 *
 * - The control characters go, the line breaks among them. A title is one
 *   line, and a line is one line.
 * - The characters that are read but not seen go: the zero-width marks and
 *   the bidi controls, which can reorder a line on the screen and hide what
 *   a title says.
 * - The runs of whitespace become one space.
 *
 * Pure: strings in, strings out. No IO, no React, no model.
 */

/**
 * The control characters, the line breaks among them.
 *
 * The line and paragraph separators are here too: JavaScript does not treat
 * them as line breaks, but the phone does.
 */
const CONTROL = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g;

/**
 * The characters that are read but not seen.
 *
 * The zero-width space and its family, the bidi embeddings and overrides
 * (which can put a title's words in a different order than it was written
 * in), the invisible operators, the variation selectors and the byte order
 * mark.
 */
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFE00-\uFE0F\uFEFF]/g;

/**
 * One line of clean text.
 *
 * The line breaks become spaces rather than disappearing: "Do\nsquats" is
 * "Do squats" and not "Dosquats".
 */
export function sanitizeText(value: string): string {
  return value
    .replace(CONTROL, ' ')
    .replace(INVISIBLE, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * A body of text with its lines kept.
 *
 * The memory files are line-based: one line is one record, and the search
 * index reads them a line at a time. A line that breaks into two is two
 * records, so the breaks inside a line go and the breaks between lines stay.
 */
export function sanitizeLines(value: string): string {
  return value
    .split('\n')
    .map((line) => sanitizeText(line))
    .join('\n');
}

/**
 * A note that travels into the next prompt.
 *
 * The notes the planner reads are the app's own words about the model's
 * answer, and they are rendered as a list. A note that carries a line break
 * becomes two list items, and a note that carries a heading becomes a
 * section of the prompt the model was never given. So the note is one line,
 * and it is short enough to read.
 */
export function flattenLine(value: string, max = 240): string {
  const text = sanitizeText(value);
  if (text.length <= max) return text;
  let cut = text.slice(0, max);
  // A cut in the middle of a character is a broken character on the screen.
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/**
 * The walk over an answer the app has not checked yet.
 *
 * The model's answer is JSON the app has not looked at, so the walk cannot
 * know which string is a title and which is a date. Every string is put
 * back into one clean line, and the keys are left alone: a key that is not
 * a usable name is caught by the schema, which can say so.
 */
export interface SanitizedValue {
  /** The answer, with its strings cleaned. */
  value: unknown;
  /** How many strings were changed. */
  changed: number;
}

export function sanitizeValue(input: unknown): SanitizedValue {
  if (typeof input === 'string') {
    const clean = sanitizeText(input);
    return { value: clean, changed: clean === input ? 0 : 1 };
  }
  if (Array.isArray(input)) {
    let changed = 0;
    const items = input.map((entry) => {
      const result = sanitizeValue(entry);
      changed += result.changed;
      return result.value;
    });
    return { value: items, changed };
  }
  if (input !== null && typeof input === 'object') {
    let changed = 0;
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(input as Record<string, unknown>)) {
      const result = sanitizeValue(entry);
      changed += result.changed;
      out[key] = result.value;
    }
    return { value: out, changed };
  }
  return { value: input, changed: 0 };
}
