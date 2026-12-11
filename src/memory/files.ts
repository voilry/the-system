/**
 * THE SYSTEM — memory files.
 *
 * Source of truth: docs/plan.md 12 (the brain: memory and files),
 * 14.4 (tool permission tiers) and 15 (the prompts).
 *
 * The AI works like an agent with a folder of small files, so it only loads
 * what it needs. The files remain the source of truth; any embedding index
 * is a rebuildable sidecar.
 */

export type MemoryFolder = 'core' | 'user' | 'world' | 'quests' | 'ops' | 'scratch';

import { SAFETY_FLOOR_PROMPT } from '../engine/budgets';
import { personaGuide } from '../engine/personas';
import { sanitizeLines } from '../engine/sanitize';
import { PERSONA_IDS } from '../engine/types';

export const MEMORY_FOLDERS: readonly MemoryFolder[] = [
  'core',
  'user',
  'world',
  'quests',
  'ops',
  'scratch',
] as const;

export interface MemoryFile {
  /** Folder-relative path, for example "user/profile.md". */
  path: string;
  /** One-line description header. This is how the map stays accurate. */
  description: string;
  body: string;
  updatedAt: string;
  /** Bytes. Enforced against the per-file budget. */
  size: number;
  /** core/ is read-only at the tool level. */
  readOnly: boolean;
}

/** 12.3 — size budgets per file, enforced by code. */
export const FILE_BUDGETS: Record<string, number> = {
  'core/frozen-prompt.md': 24_000,
  'core/personas/system.md': 4_000,
  'core/personas/sarcastic.md': 4_000,
  'core/personas/cute.md': 4_000,
  'core/rules.md': 8_000,
  // The profile holds the user's own words: the goals, the constraints, the
  // works, the fails, the avoid list and the observations. Six lists of
  // twelve lines each fit in one file, and the file is the mirror of the
  // world, so it is not cut to fit a smaller number.
  'user/profile.md': 24_000,
  'user/needs-map.md': 6_000,
  'user/patterns.md': 8_000,
  'user/identity.md': 6_000,
  'user/goals.md': 4_000,
  'user/answers.md': 6_000,
  'world/stats.md': 6_000,
  // The titles are the record of what the user earned, and every one of them
  // is still true. The list is never cut, so the file has to hold it.
  'world/classes-titles.md': 12_000,
  'world/codex.md': 10_000,
  'world/lore.md': 6_000,
  'quests/active.md': 12_000,
  'quests/history-summary.md': 8_000,
  'quests/archive.md': 40_000,
  'ops/schedule.md': 4_000,
  'ops/events.md': 6_000,
  'ops/decisions-log.md': 8_000,
  'scratch/notes-to-self.md': 4_000,
};

export const DEFAULT_FILE_BUDGET = 8_000;

export function budgetFor(path: string): number {
  return FILE_BUDGETS[path] ?? DEFAULT_FILE_BUDGET;
}

export function isCoreFile(path: string): boolean {
  return path.startsWith('core/');
}

/**
 * Is this path a file of the brain?
 *
 * The memory is a set of folders the app owns. A path that walks out of them
 * (`../`), that is absolute, or that is not a markdown file is not a note:
 * it is a mistake, and a mistake that writes is a mistake that cannot be
 * taken back.
 *
 * The check is at the tool level, so it holds no matter who names the path.
 */
export function isMemoryPath(path: string): boolean {
  if (path.length === 0) return false;
  if (path.includes('\\') || path.startsWith('/')) return false;
  if (!path.endsWith('.md')) return false;
  const parts = path.split('/');
  if (parts.some((part) => part === '' || part === '.' || part === '..')) return false;
  const folder = parts[0];
  return folder !== undefined && MEMORY_FOLDERS.includes(folder as MemoryFolder);
}

/** Text size in bytes. */
export function byteSize(text: string): number {
  return new TextEncoder().encode(text).length;
}

/**
 * The description header.
 *
 * plan.md 12.3: "Each file starts with a one-line description header, which
 * is how the map stays accurate." The header lives in the body, so a file
 * that is read on its own says what it is, and the map is generated from the
 * same line instead of from a field beside it that can drift.
 */
export function descriptionHeader(description: string): string {
  const text = description.replace(/\s+/g, ' ').trim();
  // A comment cannot hold a comment end, so the dashes are broken and the
  // header stays a comment.
  const safe = text.replace(/-->/g, '-- >');
  return `<!-- ${safe || 'A note.'} -->`;
}

/**
 * The body with its description header at the top.
 *
 * A body that already carries a header gets the current one: the header
 * follows the description, and a file that keeps a stale header is a file
 * the map and the file disagree about.
 */
export function withDescription(body: string, description: string): string {
  const header = descriptionHeader(description);
  const lines = body.split('\n');
  if (lines[0]?.trim().startsWith('<!--')) {
    return [header, ...lines.slice(1)].join('\n');
  }
  return `${header}\n${body}`;
}

/**
 * The body as the files hold it.
 *
 * The memory files are line-based: one line is one record, and the search
 * index reads them a line at a time. Text that arrives from outside — a
 * quest title, an answer, a line the model wrote — is put on one line
 * before it is filed, so a line break inside a record cannot become a
 * second record. The breaks between the lines of a body stay: a file with
 * sections still has sections.
 */
function fileBody(body: string): string {
  return sanitizeLines(body);
}

export function makeFile(path: string, description: string, body: string, now: number): MemoryFile {
  const text = withDescription(fileBody(body), description);
  return {
    path,
    description,
    body: text,
    updatedAt: new Date(now).toISOString(),
    size: byteSize(text),
    readOnly: isCoreFile(path),
  };
}

/**
 * Read a section of a file. Sections are markdown headings.
 * "Section reads and patch writes, so it never loads or rewrites a whole
 * file for a small change." (plan.md 12.3)
 *
 * `undefined` means the section is not there. An empty string means it is
 * there and holds nothing. The two are different answers: a section that is
 * missing is a page the model has not got, and a section that is empty is a
 * page it may write on. Telling the model that an empty section is missing
 * makes it write a second copy of the heading.
 */
export function readSection(file: MemoryFile, heading?: string): string | undefined {
  if (!heading) return file.body;
  const lines = file.body.split('\n');
  const start = lines.findIndex((line) => line.trim().toLowerCase() === `## ${heading.toLowerCase()}`);
  if (start < 0) return undefined;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line !== undefined && line.trim().startsWith('## ')) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join('\n');
}

/**
 * The content of a section, without its heading.
 *
 * `undefined` when the section is not there, an empty string when it is
 * there and holds nothing.
 */
export function sectionContent(file: MemoryFile, heading: string): string | undefined {
  const section = readSection(file, heading);
  if (section === undefined) return undefined;
  return section.split('\n').slice(1).join('\n').trim();
}

/** List the section headings of a file. */
export function listSections(file: MemoryFile): string[] {
  return file.body
    .split('\n')
    .filter((line) => line.trim().startsWith('## '))
    .map((line) => line.trim().replace(/^##\s+/, ''));
}

/**
 * The first section of a file.
 *
 * A line appended to the end of a file with more than one section lands
 * inside the last one: a note about the user's goals ends up under the
 * schedule of their day, and a section read cannot find it. So a line goes
 * into a named section, or into the first one when none is named.
 */
export function firstSection(file: MemoryFile): string | undefined {
  const line = file.body.split('\n').find((entry) => entry.trim().startsWith('## '));
  return line?.trim().replace(/^##\s+/, '');
}

/**
 * Patch a file section. Returns the new body and whether the patch was
 * applied. A patch that would exceed the file budget is rejected.
 *
 * The replacement may be the whole section, heading included, or only the
 * body of it. Both are accepted and the heading is never written twice: a
 * duplicated heading splits the section in two and the content that was
 * just written becomes unreadable.
 */
export function patchSection(
  file: MemoryFile,
  heading: string,
  replacement: string,
): { ok: true; body: string } | { ok: false; error: string } {
  const lines = file.body.split('\n');
  const start = lines.findIndex((line) => line.trim().toLowerCase() === `## ${heading.toLowerCase()}`);
  if (start < 0) return { ok: false, error: `No section "${heading}" in ${file.path}` };

  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line !== undefined && line.trim().startsWith('## ')) {
      end = i;
      break;
    }
  }

  const replacementLines = fileBody(replacement).split('\n');
  const first = replacementLines[0]?.trim().toLowerCase() ?? '';
  const carriesHeading = first === `## ${heading.toLowerCase()}`;
  const section = carriesHeading
    ? replacementLines
    : [lines[start] ?? `## ${heading}`, ...replacementLines];

  const next = [...lines.slice(0, start), ...section, ...lines.slice(end)];
  const body = next.join('\n');
  if (byteSize(body) > budgetFor(file.path)) {
    return { ok: false, error: `${file.path} would exceed its size budget. Compact it first.` };
  }
  return { ok: true, body };
}

/** Append to a file, respecting the budget. */
export function appendToFile(
  file: MemoryFile,
  addition: string,
): { ok: true; body: string } | { ok: false; error: string } {
  const body = `${file.body.trimEnd()}\n${fileBody(addition).trim()}\n`;
  if (byteSize(body) > budgetFor(file.path)) {
    return { ok: false, error: `${file.path} would exceed its size budget. Compact it first.` };
  }
  return { ok: true, body };
}

/**
 * Append a line to one section of a file, respecting the budget.
 *
 * The section has to exist: code owns the file set, so a section that is not
 * there is a missing file and not something to invent on the spot. The line
 * goes at the end of the section, and the rest of the file is untouched.
 *
 * The blank lines at the end of a section are not carried along one by one:
 * a log that grows one line a day would grow two empty lines with it, and a
 * file that fills its budget with empty space refuses a line that would have
 * fitted.
 */
export function appendToSection(
  file: MemoryFile,
  heading: string,
  addition: string,
): { ok: true; body: string } | { ok: false; error: string } {
  const lines = file.body.split('\n');
  const start = lines.findIndex((line) => line.trim().toLowerCase() === `## ${heading.toLowerCase()}`);
  if (start < 0) return { ok: false, error: `No section "${heading}" in ${file.path}` };

  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line !== undefined && line.trim().startsWith('## ')) {
      end = i;
      break;
    }
  }

  // The content of the section, without the empty lines at its end.
  const content = lines.slice(start + 1, end);
  while (content.length > 0 && (content[content.length - 1] ?? '').trim() === '') {
    content.pop();
  }

  // The section that follows keeps one blank line between it and this one,
  // so the file still reads the way it was written.
  const after = lines.slice(end);
  const separator = content.length > 0 && after.length > 0 ? [''] : [];

  const next = [
    ...lines.slice(0, start + 1),
    ...content,
    fileBody(addition).trim(),
    ...separator,
    ...after,
  ];
  // The file ends with exactly one newline, whatever it had before.
  while (next.length > 0 && (next[next.length - 1] ?? '').trim() === '') {
    next.pop();
  }
  next.push('');

  const body = next.join('\n');
  if (byteSize(body) > budgetFor(file.path)) {
    return { ok: false, error: `${file.path} would exceed its size budget. Compact it first.` };
  }
  return { ok: true, body };
}

/**
 * The seeded file set.
 *
 * The core files are the frozen half of the memory, and they are written
 * out of the code that owns them: the persona guide of a persona is the
 * guide the prompt sends, and the safety floor is the floor the prompt
 * carries. They used to be a paraphrase written by hand, so the file on the
 * device and the prompt the model read were two different rules.
 *
 * No file on the device points at a file that is not on the device. The
 * seeds used to say "see docs/plan.md", which is a document in the
 * repository and not a page the model can open.
 */
export function createMemoryFiles(now: number): MemoryFile[] {
  const files: Array<[string, string, string]> = [
    [
      'core/frozen-prompt.md',
      'The frozen system prompt: identity, world rules, tool contract, design philosophy, memory protocol and the safety floor.',
      [
        '## identity',
        'You are The System. The frozen system prompt is the system message of every call, and it is the same on every call.',
        '',
        '## rules',
        'The world rules, the tool contract and the safety floor are in that prompt. This file is its index: it does not repeat them, and it cannot change them.',
        '',
        '## where',
        'core/rules.md holds the safety floor in words. The persona guides are in core/personas/.',
      ].join('\n'),
    ],
    ...PERSONA_IDS.map((id): [string, string, string] => {
      const guide = personaGuide(id);
      return [
        `core/personas/${id}.md`,
        `Style guide for ${guide.name} persona: ${firstSentence(guide.voice).toLowerCase()}.`,
        [
          '## voice',
          guide.voice,
          '',
          '## rules',
          ...guide.rules.map((rule) => `- ${rule}`),
          '',
          '## examples',
          ...guide.examples.map((example) => `- ${example}`),
        ].join('\n'),
      ];
    }),
    [
      'core/rules.md',
      'The frozen rules the AI may not change: economy, states, budgets, safety floor.',
      [
        '## safety floor',
        SAFETY_FLOOR_PROMPT,
        '',
        '## economy',
        'xp, gold, keys and shards. The curve, the ceilings, the prices and the penalties are code’s.',
        '',
        '## states',
        'The day, the quest, the dungeon and the plan have their states. Code owns them, and the frozen system prompt lists them.',
      ].join('\n'),
    ],
    [
      'user/profile.md',
      'Who the user is: their goals, the constraints, what works, what fails and what to avoid.',
      '## goals\n\n## constraints\n\n## works\n\n## fails\n\n## avoid\n\n## observations\n\n## baseline\n\n## schedule\n',
    ],
    ['user/needs-map.md', 'Adaptive needs map: each area has a weight, a confidence and the evidence behind it.', '## map\n'],
    ['user/patterns.md', 'Observed patterns: best times of day, quest types completed versus skipped, dodge triggers.', '## patterns\n'],
    [
      'user/identity.md',
      'The votes the user cast: every cleared quest and who it says they are becoming.',
      '## identity\n',
    ],
    [
      'user/goals.md',
      'The goals the user named when the System asked: they stay in charge of every plan.',
      '## goals\n',
    ],
    [
      'user/answers.md',
      'What the user answered when the System asked, and what each answer was about.',
      '## answers\n',
    ],
    ['world/stats.md', 'Stats the AI invented, each with the evidence that moves it.', '## stats\n'],
    ['world/classes-titles.md', 'Classes and titles earned by real patterns.', '## classes\n\n## titles\n'],
    ['world/codex.md', 'Sets, entries and the rules behind them.', '## sets\n'],
    ['world/lore.md', 'The world bible: what was invented and why.', '## relics\n'],
    ['quests/active.md', 'The quests currently on the stage.', '## active\n'],
    ['quests/history-summary.md', 'A compact summary of what has happened.', '## summary\n'],
    ['quests/archive.md', 'Raw history. Almost never opened.', '## archive\n'],
    ['ops/schedule.md', 'The schedule: Complete Day time, wake time, quiet hours, plan length.', '## schedule\n'],
    ['ops/events.md', 'The event log of signals the System has seen.', '## events\n'],
    ['ops/decisions-log.md', 'A short record of why the System issued what it issued.', '## decisions\n'],
    ['scratch/notes-to-self.md', 'Notes to self. Every run ends with a line or two here.', '## notes\n'],
  ];

  return files.map(([path, description, body]) => makeFile(path, description, body, now));
}

/** The first sentence of a line of prose, without its full stop. */
function firstSentence(text: string): string {
  const stop = text.indexOf('. ');
  return (stop >= 0 ? text.slice(0, stop) : text).trim();
}

/**
 * Repair the memory files that were stored on the device.
 *
 * The files are read back from a JSON blob the app wrote itself, so they
 * should be in the shape the app expects. A file that lost its body, or
 * whose path went missing, used to reach the code that reads sections and
 * split a string that was not there — and a broken note file took the map,
 * the journal and the planner with it.
 *
 * A file without a path is not a file: it is dropped. A file with a broken
 * body is an empty body. The file is kept, so the map still advertises it
 * and the next write fills it.
 */
export function repairMemory(files: unknown): MemoryFile[] {
  if (!Array.isArray(files)) return [];
  const out: MemoryFile[] = [];
  const seen = new Set<string>();
  for (const value of files) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const file = value as Partial<MemoryFile>;
    if (typeof file.path !== 'string' || file.path.length === 0) continue;
    // Two files with the same path are one file: the second one is a copy
    // written twice, and the map would list the same page twice.
    if (seen.has(file.path)) continue;
    seen.add(file.path);
    const body = typeof file.body === 'string' ? file.body : '';
    out.push({
      path: file.path,
      description:
        typeof file.description === 'string' ? file.description : file.path,
      body,
      updatedAt:
        typeof file.updatedAt === 'string' ? file.updatedAt : new Date(0).toISOString(),
      size: typeof file.size === 'number' ? file.size : byteSize(body),
      readOnly: isCoreFile(file.path),
    });
  }
  return out;
}

/**
 * Forward compatibility for the memory files.
 *
 * A file added in a later version was never in the saved bundle, so an old
 * install would have gone on without it. The seed files are added when they
 * are missing; the files the user already has are left alone.
 *
 * A section added in a later version is the same problem one level down: the
 * file is there, but the heading the code writes to is not. The missing
 * sections are added at the end of the file, so what is already written is
 * never touched.
 */
export function migrateMemory(files: MemoryFile[]): MemoryFile[] {
  const seeds = createMemoryFiles(Date.now());
  const known = new Set(files.map((file) => file.path));
  const missing = seeds.filter((file) => !known.has(file.path));

  const repaired = files.map((file) => {
    const seed = seeds.find((entry) => entry.path === file.path);
    // The header is the first line of the file. A file saved by an older
    // version has none, so the header is put there on the way in.
    const headed = withDescription(file.body, file.description);
    const body = seed ? addMissingSections(headed, seed.body) : headed;
    if (body === file.body) return file;
    return { ...file, body, size: byteSize(body) };
  });

  return [...repaired, ...missing];
}

/**
 * Add the sections of the seed that the saved file does not have.
 *
 * The headings are read from the seed body, so a new section is a new
 * heading in one place and every install picks it up.
 */
export function addMissingSections(body: string, seedBody: string): string {
  const headings = seedBody
    .split('\n')
    .filter((line) => line.trim().startsWith('## '))
    .map((line) => line.trim());
  if (headings.length === 0) return body;

  const present = new Set(
    body
      .split('\n')
      .filter((line) => line.trim().startsWith('## '))
      .map((line) => line.trim().toLowerCase()),
  );
  const additions = headings.filter((heading) => !present.has(heading.toLowerCase()));
  if (additions.length === 0) return body;

  const trimmed = body.trimEnd();
  return `${trimmed}\n\n${additions.join('\n\n')}\n`;
}
