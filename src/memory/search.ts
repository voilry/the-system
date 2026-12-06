/**
 * THE SYSTEM — memory retrieval.
 *
 * Source of truth: docs/plan.md 17.1 ("As months of notes pile up, the
 * planner searches ('days like tomorrow,' 'times the user mentioned their
 * knee') and gets 5 snippets instead of whole files. This is the biggest
 * token saver") and 12.3 ("Raw history lives in the archive and is almost
 * never opened. The AI reads summaries.").
 *
 * One rule, two callers: the tool the AI calls and the pre-digest the
 * planner runs. They were two copies of the same thing, and they disagreed:
 * the tool searched line by line and dropped the hits that shared no word,
 * and the pre-digest searched file by file and kept whole files.
 */

import { normalizeText } from '../engine/validator';
import { EmbeddingIndex, HashedEmbeddingModel, type EmbeddingModel } from './embeddings';
import type { MemoryFile } from './files';

/** One hit: where it came from and the line itself. */
export interface MemorySnippet {
  path: string;
  section: string;
  /** The line, cut to a readable length. */
  text: string;
}

/**
 * The similarity floor for a hit.
 *
 * The floor only removes the obvious noise. The real filter is the word
 * overlap below: the local embedder finds similarity by hashing words, so
 * two short texts that share nothing can still land close by accident.
 */
const SEARCH_THRESHOLD = 0.1;

/** How much of a line the search shows back. */
const EXCERPT_LIMIT = 320;

/**
 * The raw history.
 *
 * The archive holds every day in full. The summary holds the same days in
 * one line each, and that is what the planner reads. The archive is left for
 * the days when the AI reads it on purpose — it is not a pool that a
 * similarity search can be allowed to win, because a wall of raw lines
 * always looks closer to a question than the short answer does.
 */
const RAW_HISTORY = 'quests/archive.md';

/**
 * Is this file part of the pool the retrieval draws from?
 *
 * The frozen core is the app's own rules and the prompt already carries
 * them. The raw archive is history the summary already stands for.
 */
export function isRetrievalSource(path: string): boolean {
  if (path.startsWith('core/')) return false;
  if (path === RAW_HISTORY) return false;
  return true;
}

/**
 * Does the query and the text share a word that means something?
 *
 * plan.md 17: "Embeddings find similar, not true, so they suggest." A hit
 * that shares no word with the question is not a suggestion, it is a
 * collision, and it is dropped.
 */
export function sharesWord(query: string, text: string): boolean {
  const queryWords = new Set(
    normalizeText(query)
      .split(' ')
      .filter((word) => word.length >= 3),
  );
  // A query with no word in it ("3k", "50%") has nothing to compare, so the
  // embedding decides alone.
  if (queryWords.size === 0) return true;
  return normalizeText(text)
    .split(' ')
    .some((word) => queryWords.has(word));
}

/**
 * Split a file into its sections.
 *
 * A file with no heading becomes one section called "body", so every file
 * is searchable even when it has no structure yet.
 */
export function splitSections(file: MemoryFile): Array<{ heading: string; text: string }> {
  const lines = file.body.split('\n');
  const sections: Array<{ heading: string; text: string }> = [];
  let heading = 'body';
  let current: string[] = [];

  const flush = () => {
    const text = current.join('\n').trim();
    if (text.length > 0) sections.push({ heading, text });
    current = [];
  };

  for (const line of lines) {
    if (line.trim().startsWith('## ')) {
      flush();
      heading = line.trim().replace(/^##\s+/, '');
      continue;
    }
    current.push(line);
  }
  flush();

  if (sections.length === 0) return [{ heading: 'body', text: file.body.trim() }];
  return sections;
}

/**
 * The lines of a section, with the ones that say nothing removed.
 *
 * The index is built per line, not per section: a short question ("knee")
 * against a long section of prose scores almost nothing, because the words
 * the user cares about are diluted by everything around them. A line is
 * short enough to be answered.
 *
 * The description header is not a line of the file's content: it says what
 * the file is, and every file says one, so it would match every query.
 */
export function contentLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.replace(/^[-*#>\s]+/, '').trim())
    .filter((line) => line.length > 0 && !line.startsWith('<!--'));
}

/** The first lines of a section, cut to a readable length. */
export function excerptOf(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= EXCERPT_LIMIT) return flat;
  return `${flat.slice(0, EXCERPT_LIMIT).trimEnd()}…`;
}

/**
 * A cheap content hash.
 *
 * The memory files are small and bounded, so hashing the body is cheaper
 * than the mistake it prevents: a patch that keeps the size of the file
 * would leave a stale excerpt in the index.
 */
export function hashText(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** One indexed line of one section of one file. */
interface IndexEntry {
  path: string;
  section: string;
  excerpt: string;
  /** The text that was embedded: the heading and the line together. */
  text: string;
}

/** The fingerprint of the pool: the path, the size and a hash of the body. */
function fingerprintOf(files: MemoryFile[]): string {
  return files
    .filter((file) => isRetrievalSource(file.path))
    .map((file) => `${file.path}:${file.size}:${hashText(file.body)}`)
    .join('|');
}

/**
 * The search over the memory.
 *
 * The index is built from the files themselves, so it can never drift from
 * what is on disk. It is rebuilt only when a file changes, and it is
 * rebuilt per line, so a hit names the file, the section and the line it
 * came from — and the hit is a line, not a file.
 */
export class MemorySearch {
  private readonly model: EmbeddingModel;
  private cached?: {
    fingerprint: string;
    embedding: EmbeddingIndex;
    entries: Map<string, IndexEntry>;
  };

  constructor(model?: EmbeddingModel) {
    this.model = model ?? new HashedEmbeddingModel();
  }

  /** The hits for a query, best first. */
  search(files: MemoryFile[], query: string, topK = 5): MemorySnippet[] {
    const text = query.trim();
    if (!text) return [];
    // The number of hits is a number of hits. A negative one would ask the
    // index for everything but the last entry, and a huge one would pull the
    // whole memory into one answer.
    const limit = Math.max(1, Math.min(20, Math.floor(topK) || 1));

    const index = this.index(files);
    if (index.embedding.size === 0) return [];

    const vector = this.model.embedSync(text);
    // The candidates are widened, because the word filter runs after the
    // search: a real hit can sit below a collision that shares no word.
    const candidates = index.embedding.searchWithVector(vector, limit * 4, SEARCH_THRESHOLD);
    return candidates
      .filter((hit) => {
        const entry = index.entries.get(hit.id);
        return entry ? sharesWord(text, entry.text) : false;
      })
      .slice(0, limit)
      .map((hit) => {
        const entry = index.entries.get(hit.id) as IndexEntry;
        return { path: entry.path, section: entry.section, text: entry.excerpt };
      });
  }

  /** The paths a hit came from count as read. */
  readPathsOf(files: MemoryFile[], query: string, topK = 5): string[] {
    return [...new Set(this.search(files, query, topK).map((hit) => hit.path))];
  }

  private index(files: MemoryFile[]): {
    fingerprint: string;
    embedding: EmbeddingIndex;
    entries: Map<string, IndexEntry>;
  } {
    const fingerprint = fingerprintOf(files);
    if (this.cached && this.cached.fingerprint === fingerprint) return this.cached;

    const embedding = new EmbeddingIndex(this.model);
    const entries = new Map<string, IndexEntry>();

    for (const file of files) {
      if (!isRetrievalSource(file.path)) continue;
      const sections = splitSections(file);
      for (const section of sections) {
        const lines = contentLines(section.text);
        // A section with no lines of its own is still worth indexing: its
        // heading may be the only thing there is.
        const bodies = lines.length > 0 ? lines : [section.heading];
        bodies.forEach((line, position) => {
          const id = `${file.path}#${section.heading}#${position}`;
          // The heading travels with the line, so a question about a topic
          // finds the lines under it.
          const body = `${section.heading} ${line}`;
          embedding.add(id, this.model.embedSync(body));
          entries.set(id, {
            path: file.path,
            section: section.heading,
            excerpt: excerptOf(line),
            text: body,
          });
        });
      }
    }

    this.cached = { fingerprint, embedding, entries };
    return this.cached;
  }
}
