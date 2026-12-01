/**
 * THE SYSTEM — memory compaction.
 *
 * Source of truth: docs/plan.md 12.3 ("Size budgets per file, enforced by
 * code. If a file exceeds its limit, the AI must compact it before adding
 * more"), 10.6 (the weekly review "merges near-duplicates") and 17
 * (embeddings: memory compaction).
 *
 * The pattern file grows one line per day. Left alone it fills with the
 * same observation written in slightly different words, and the planner
 * reads a wall of near-duplicates instead of the handful of things that
 * actually happened.
 *
 * This is code, not the model: the merge is deterministic, offline and
 * free. The weekly review still gets the last word — it rewrites the file
 * when it runs.
 */

import { cosineSimilarity, EmbeddingIndex, isTooSimilarSync } from './embeddings';
import { byteSize, makeFile, type MemoryFile } from './files';

/**
 * How close two observations have to be to count as the same one.
 *
 * On the local embedder a reworded observation lands between 0.75 and 1.0
 * and two different ones land below 0.4, so the line sits in the gap
 * between them.
 */
const MERGE_THRESHOLD = 0.72;

/** One line of the pattern file, taken apart. */
export interface PatternEntry {
  /** The dates the observation is about, oldest first. */
  dates: string[];
  /** The observation itself. */
  text: string;
}

/**
 * Read one line apart.
 *
 * The lines the world writes look like "- 2026-01-05: dropped Morning
 * walk". A line the model wrote may have no date at all, so the date is
 * optional and the rest is the observation.
 */
export function parsePatternLine(line: string): PatternEntry | undefined {
  const trimmed = line.trim().replace(/^[-*]\s*/, '');
  if (!trimmed) return undefined;
  const match = /^(\d{4}-\d{2}-\d{2})\s*[:·]\s*(.+)$/.exec(trimmed);
  if (match) return { dates: [match[1] as string], text: match[2]?.trim() ?? '' };
  return { dates: [], text: trimmed };
}

/** Render one merged observation back into a line. */
export function renderPatternLine(entry: PatternEntry): string {
  if (entry.dates.length === 0) return `- ${entry.text}`;
  return `- ${entry.text} (${entry.dates.join(', ')})`;
}

/**
 * Merge the near-duplicates in a list of observations.
 *
 * The first occurrence wins and keeps its wording; later ones fold into it
 * and contribute their date. The order of the file is preserved, so the
 * newest observation stays where the reader expects it.
 */
export function mergeNearDuplicates(entries: PatternEntry[]): PatternEntry[] {
  const index = new EmbeddingIndex();
  const merged: PatternEntry[] = [];
  const ids: string[] = [];
  const vectors: number[][] = [];

  for (const entry of entries) {
    const vector = index.embedder.embedSync(entry.text);
    // The candidate is compared against the observations that are already
    // kept, not against the whole file.
    const tooClose = isTooSimilarSync(index, entry.text, ids, MERGE_THRESHOLD);
    if (!tooClose) {
      const id = `pattern-${merged.length}`;
      index.add(id, vector);
      ids.push(id);
      vectors.push(vector);
      merged.push({ dates: [...entry.dates], text: entry.text });
      continue;
    }

    // The closest observation is the one it belongs to.
    let target = -1;
    let best = -1;
    for (let j = 0; j < vectors.length; j += 1) {
      const other = vectors[j];
      if (!other) continue;
      const score = cosineSimilarity(vector, other);
      if (score > best) {
        best = score;
        target = j;
      }
    }

    const host = merged[target];
    if (!host) continue;
    for (const date of entry.dates) {
      if (!host.dates.includes(date)) host.dates.push(date);
    }
  }

  return merged;
}

/**
 * Compact the pattern file.
 *
 * The file is rewritten, not appended to, so it never grows past its
 * budget. The other files are untouched.
 */
export function compactPatterns(files: MemoryFile[]): MemoryFile[] {
  const file = files.find((entry) => entry.path === 'user/patterns.md');
  if (!file) return files;

  const lines = file.body.split('\n');
  const start = lines.findIndex((line) => line.trim().toLowerCase() === '## patterns');
  if (start < 0) return files;

  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line !== undefined && line.trim().startsWith('## ')) {
      end = i;
      break;
    }
  }

  const entries = lines
    .slice(start + 1, end)
    .map(parsePatternLine)
    .filter((entry): entry is PatternEntry => Boolean(entry));

  const merged = mergeNearDuplicates(entries);
  const body = [
    ...lines.slice(0, start + 1),
    '',
    ...merged.map(renderPatternLine),
    ...lines.slice(end),
  ].join('\n');

  const next = makeFile(file.path, file.description, body, Date.now());
  return files.map((entry) => (entry.path === file.path ? next : entry));
}

/**
 * Trim a section of a file to its last lines.
 *
 * The files the app writes on its own are logs: one line per day, one per
 * signal, one per decision. A log that only grows fills its budget and
 * then refuses every new line, and the day that was closed is lost with
 * it. The log is trimmed instead: the newest lines are the ones the
 * planner reads, and the raw history lives in the archive.
 */
export function trimSection(
  files: MemoryFile[],
  path: string,
  section: string,
  keepLast: number,
  maxBytes?: number,
): MemoryFile[] {
  const file = files.find((entry) => entry.path === path);
  if (!file) return files;

  const lines = file.body.split('\n');
  const start = lines.findIndex(
    (line) => line.trim().toLowerCase() === `## ${section.toLowerCase()}`,
  );
  if (start < 0) return files;

  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line !== undefined && line.trim().startsWith('## ')) {
      end = i;
      break;
    }
  }

  const content = lines.slice(start + 1, end).filter((line) => line.trim().length > 0);
  if (content.length <= keepLast && maxBytes === undefined) return files;

  const before = [...lines.slice(0, start + 1), ...lines.slice(end)];
  const kept = content.slice(Math.max(0, content.length - keepLast));

  // The line count is not the whole story: one long line can fill a file on
  // its own, so the oldest lines are dropped until the file fits.
  if (maxBytes !== undefined) {
    while (kept.length > 1) {
      const size = byteSize([...before, '', ...kept].join('\n'));
      if (size <= maxBytes) break;
      kept.shift();
    }
  }

  const body = [...before.slice(0, start + 1), '', ...kept, ...before.slice(start + 1)].join('\n');
  const next = makeFile(file.path, file.description, body, Date.now());
  return files.map((entry) => (entry.path === path ? next : entry));
}

/**
 * Compact a file that has grown past its budget.
 *
 * plan.md 12.3: a file that is too big must be compacted before more is
 * added to it. The pattern file is the one the app writes on its own, so
 * it is the one the app compacts. The files the model writes are left
 * alone: the model owns its own words, and code does not rewrite them.
 */
export function compactFiles(
  files: MemoryFile[],
  budgetFor: (path: string) => number,
): MemoryFile[] {
  const over = files.find(
    (file) => file.path === 'user/patterns.md' && file.size > budgetFor(file.path),
  );
  if (!over) return files;
  return compactPatterns(files);
}
