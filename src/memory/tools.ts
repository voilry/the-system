/**
 * THE SYSTEM — the tool layer.
 *
 * Source of truth: docs/plan.md 14.4 (tool permission tiers),
 * 12.3 (rules: budgets, section reads, patch writes, handoff notes,
 * read-before-write for key decisions, core/ is read-only at the tool level)
 * and 14.3 (budgets: the physics of the world).
 *
 * The tier is enforced in code, not by instruction.
 */

import {
  DAY_BUDGET_LIMITS,
  INTERRUPT_RULES,
  type BudgetKind,
  type LiveBudget,
} from '../engine/budgets';
import {
  appendToFile,
  budgetFor,
  byteSize,
  isCoreFile,
  isMemoryPath,
  listSections,
  makeFile,
  patchSection,
  readSection,
  type MemoryFile,
} from './files';
import { generateMap } from './map';
import { EmbeddingIndex, HashedEmbeddingModel, type EmbeddingModel } from './embeddings';
import { normalizeText } from '../engine/validator';

export type ToolTier = 'free' | 'validated' | 'gated' | 'forbidden';

/**
 * One act of the contract.
 *
 * An act with a `tool` is a call this layer answers. An act without one is
 * performed by the app itself: the plan is submitted by answering it, and
 * the class is proposed by the weekly review.
 */
export interface ToolContractEntry {
  /** The act, in the words the frozen prompt uses. */
  name: string;
  tier: ToolTier;
  /** The method in this layer, when the act is a call. */
  tool?: string;
}

/**
 * The tool contract.
 *
 * plan.md 14.4 — the four tiers, and what lives in each. The frozen prompt
 * writes this list out, so the list lives here, next to the tools
 * themselves: a tier the prompt names and the layer does not have is a tool
 * the model reaches for and the app refuses.
 */
export const TOOL_CONTRACT: ToolContractEntry[] = [
  { name: 'read a file', tier: 'free', tool: 'readFile' },
  { name: 'read the map', tier: 'free', tool: 'readMap' },
  { name: 'write a note to yourself', tier: 'free', tool: 'writeNote' },
  { name: 'patch a memory section', tier: 'free', tool: 'patchMemory' },
  { name: 'search memory by meaning', tier: 'free', tool: 'searchMemory' },
  { name: 'submit a plan', tier: 'validated' },
  { name: 'propose a stat', tier: 'validated', tool: 'proposeStat' },
  { name: 'propose a set', tier: 'validated', tool: 'proposeSet' },
  { name: 'propose a class', tier: 'validated' },
  { name: 'fire an interrupt', tier: 'gated', tool: 'fireInterrupt' },
  { name: 'reveal a hidden quest', tier: 'gated', tool: 'revealHiddenQuest' },
  { name: 'ask a question', tier: 'gated', tool: 'askQuestion' },
  { name: 'wake the model mid-day', tier: 'gated', tool: 'requestMidDayWake' },
  { name: 'change the class', tier: 'gated' },
  {
    name: 'edit core/, set XP, change odds, alter penalties, states, budgets or the safety floor',
    tier: 'forbidden',
    tool: 'forbidden',
  },
];

export interface ToolResult {
  ok: boolean;
  output?: string;
  error?: string;
  /** Set when the tool was rejected by a budget, cap or cooldown. */
  reason?: 'budget' | 'cooldown' | 'permission' | 'not-read' | 'bounds';
}

export interface ToolBudgets {
  nudgesUsed: number;
  interruptsUsed: number;
  questionsUsed: number;
  midDayWakesUsed: number;
}

export interface ToolLimits {
  maxNudges: number;
  maxInterrupts: number;
  maxQuestions: number;
  maxMidDayWakes: number;
}

/** The caps, from the one place that holds them. */
export const TOOL_LIMITS: ToolLimits = {
  maxNudges: DAY_BUDGET_LIMITS.nudges,
  maxInterrupts: DAY_BUDGET_LIMITS.interrupts,
  maxQuestions: DAY_BUDGET_LIMITS.questions,
  maxMidDayWakes: DAY_BUDGET_LIMITS.midDayWakes,
};

/** The files the validated tier may write, and only after they were read. */
export const STATS_FILE = 'world/stats.md';
export const CODEX_FILE = 'world/codex.md';

/** Which counter of the run each budget reads. */
const BUDGET_COUNTER: Record<BudgetKind, keyof ToolBudgets> = {
  nudges: 'nudgesUsed',
  interrupts: 'interruptsUsed',
  questions: 'questionsUsed',
  midDayWakes: 'midDayWakesUsed',
};

/** Which limit of the run each budget reads. */
const BUDGET_LIMIT: Record<BudgetKind, keyof ToolLimits> = {
  nudges: 'maxNudges',
  interrupts: 'maxInterrupts',
  questions: 'maxQuestions',
  midDayWakes: 'maxMidDayWakes',
};

export interface ToolState {
  files: MemoryFile[];
  budgets: ToolBudgets;
  limits: ToolLimits;
  /** Paths the AI has read this run. Key decisions require a prior read. */
  readPaths: Set<string>;
  /** Interrupt cooldowns, epoch ms. */
  interruptCooldowns: Record<string, number>;
  /**
   * The live day, when the tools act on it.
   *
   * plan.md 14.4: the gated tier spends against the day's budgets. With a
   * live day the tool layer and the stage share one ledger, so a gated call
   * can never approve something the engine would refuse. Without one the
   * run keeps its own counters, which is what the journal does.
   */
  live?: LiveBudget;
  /** The embedder used by the semantic search. The local one by default. */
  embedder?: EmbeddingModel;
}

export interface SearchHit {
  path: string;
  section: string;
  excerpt: string;
  score: number;
}

/** One indexed line of one section of one file. */
interface IndexEntry {
  path: string;
  section: string;
  excerpt: string;
  /** The text that was embedded: the heading and the line together. */
  text: string;
}

/**
 * The similarity floor for a search hit.
 *
 * The floor only removes the obvious noise. The real filter is the word
 * overlap below: the local embedder finds similarity by hashing words, so
 * two short texts that share nothing can still land close by accident.
 */
const SEARCH_THRESHOLD = 0.1;

/** How much of a line the search shows back. */
const EXCERPT_LIMIT = 320;

/**
 * Does the query and the text share a word that means something?
 *
 * plan.md 17: "Embeddings find similar, not true, so they suggest." A hit
 * that shares no word with the question is not a suggestion, it is a
 * collision, and it is dropped.
 */
function sharesWord(query: string, text: string): boolean {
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
function splitSections(file: MemoryFile): Array<{ heading: string; text: string }> {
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
 */
function contentLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.replace(/^[-*#>\s]+/, '').trim())
    .filter((line) => line.length > 0);
}

/** The first lines of a section, cut to a readable length. */
function excerptOf(text: string): string {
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
function hashText(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

const ok = (output: string): ToolResult => ({ ok: true, output });
const fail = (error: string, reason?: ToolResult['reason']): ToolResult =>
  reason ? { ok: false, error, reason } : { ok: false, error };

export class MemoryTools {
  readonly state: ToolState;

  /** The embedder, kept so the index and the query agree. */
  private embedder?: EmbeddingModel;
  private cachedIndex?: { embedding: EmbeddingIndex; entries: Map<string, IndexEntry> };
  private cachedFingerprint?: string;

  constructor(state: ToolState) {
    this.state = state;
    this.embedder = state.embedder;
  }

  /* ---------------- free ---------------- */

  /** Read a file, or one section of it. */
  readFile(path: string, section?: string): ToolResult {
    if (!isMemoryPath(path)) return fail(`"${path}" is not a memory file`, 'permission');
    const file = this.state.files.find((entry) => entry.path === path);
    if (!file) return fail(`No file at ${path}`);
    if (!section) {
      this.state.readPaths.add(path);
      return ok(file.body);
    }
    const body = readSection(file, section);
    if (!body) {
      const sections = listSections(file).join(', ');
      return fail(`No section "${section}" in ${path}. Sections: ${sections}`);
    }
    // The read happened, so the path counts as read.
    this.state.readPaths.add(path);
    return ok(body);
  }

  /** Write notes to self. */
  writeNote(path: string, body: string): ToolResult {
    if (!isMemoryPath(path)) return fail(`"${path}" is not a memory file`, 'permission');
    if (isCoreFile(path)) return fail('core/ is read-only', 'permission');
    const file = this.state.files.find((entry) => entry.path === path);
    if (!file) {
      const created = makeFile(path, body.split('\n')[0]?.trim() || path, body, Date.now());
      if (created.size > budgetFor(path)) return fail(`${path} exceeds its size budget`, 'bounds');
      this.state.files = [...this.state.files, created];
      return ok(`Created ${path}`);
    }
    const result = appendToFile(file, body);
    if (!result.ok) return fail(result.error, 'bounds');
    this.replaceFile(path, result.body);
    return ok(`Updated ${path}`);
  }

  /** Patch a section of a file. */
  patchMemory(path: string, heading: string, replacement: string): ToolResult {
    if (!isMemoryPath(path)) return fail(`"${path}" is not a memory file`, 'permission');
    if (isCoreFile(path)) return fail('core/ is read-only', 'permission');
    const file = this.state.files.find((entry) => entry.path === path);
    if (!file) return fail(`No file at ${path}`);
    const result = patchSection(file, heading, replacement);
    if (!result.ok) return fail(result.error, 'bounds');
    this.replaceFile(path, result.body);
    return ok(`Patched ${path} > ${heading}`);
  }

  /** The regenerated map. Never drifts because code regenerates it. */
  readMap(): ToolResult {
    return ok(generateMap(this.state.files).rendered);
  }

  /**
   * Semantic search over the files (plan.md 14.4, free tier).
   *
   * The index is built from the files themselves, so it can never drift from
   * what is on disk. It is rebuilt only when a file changes, and it is
   * rebuilt per line, so a hit names the file, the section and the line it
   * came from.
   *
   * A hit counts as a read: the excerpt has been seen, so a file that came
   * back from the search no longer needs a separate read before it can be
   * changed.
   */
  searchMemory(query: string, topK = 5): ToolResult {
    if (!query.trim()) return fail('Nothing to search for');
    // The number of hits is a number of hits. A negative one would ask the
    // index for everything but the last entry, and a huge one would pull the
    // whole memory into one answer.
    const limit = Math.max(1, Math.min(20, Math.floor(topK) || 1));
    const index = this.index();
    if (index.entries.size === 0) return ok('Memory is empty.');

    const vector = this.model().embedSync(query);
    // The candidates are widened, because the word filter runs after the
    // search: a real hit can sit below a collision that shares no word.
    const candidates = index.embedding.searchWithVector(vector, limit * 4, SEARCH_THRESHOLD);
    const hits = candidates
      .filter((hit) => {
        const entry = index.entries.get(hit.id);
        return entry ? sharesWord(query, entry.text) : false;
      })
      .slice(0, limit);
    if (hits.length === 0) return ok(`Nothing in memory matches "${query.trim()}".`);

    const lines = hits.map((hit) => {
      const entry = index.entries.get(hit.id);
      if (!entry) return '';
      this.state.readPaths.add(entry.path);
      return `${entry.path} > ${entry.section}\n${entry.excerpt}`;
    });
    return ok(lines.join('\n\n'));
  }

  /* ---------------- validated ---------------- */

  /**
   * Propose a new stat. Code checks bounds and requires a prior read of the
   * stats before they are changed.
   *
   * The read has to be of the file that is written. A read of the stats
   * followed by a write somewhere else is not read-before-write: it is a
   * read that was never used.
   */
  proposeStat(path: string, heading: string, replacement: string): ToolResult {
    if (isCoreFile(path)) return fail('core/ is read-only', 'permission');
    if (path !== STATS_FILE) {
      return fail(`Stats are proposed in ${STATS_FILE}, not ${path}`, 'permission');
    }
    if (!this.state.readPaths.has(STATS_FILE)) {
      return fail(`Read ${STATS_FILE} before changing the stats`, 'not-read');
    }
    return this.patchMemory(path, heading, replacement);
  }

  /** Propose a new set or codex entry. Requires a prior read of the codex. */
  proposeSet(path: string, heading: string, replacement: string): ToolResult {
    if (isCoreFile(path)) return fail('core/ is read-only', 'permission');
    if (path !== CODEX_FILE) {
      return fail(`Codex entries are proposed in ${CODEX_FILE}, not ${path}`, 'permission');
    }
    if (!this.state.readPaths.has(CODEX_FILE)) {
      return fail(`Read ${CODEX_FILE} before changing the codex`, 'not-read');
    }
    return this.patchMemory(path, heading, replacement);
  }

  /* ---------------- gated ---------------- */

  /**
   * Fire an interrupt. Budgets and cooldowns apply.
   *
   * With a live day the engine owns the cooldown: the interrupt carries it
   * and the world holds it, so the tool layer asks the world rather than
   * keeping a second copy. Without one the run keeps its own ledger, and
   * the ledger has to remember the cooldown it just handed out — otherwise
   * the same interrupt can be fired again the moment the budget allows.
   */
  fireInterrupt(interruptId: string, now: number, cooldownMinutes?: number): ToolResult {
    const live = this.state.live;
    const cooldownUntil = live
      ? (live.cooldownUntil(interruptId) ?? this.state.interruptCooldowns[interruptId])
      : this.state.interruptCooldowns[interruptId];
    if (cooldownUntil !== undefined && now < cooldownUntil) {
      return fail('This interrupt is still cooling down', 'cooldown');
    }
    if (!this.spend('interrupts')) {
      return fail('Interrupt budget spent for today', 'budget');
    }
    const minutes = Math.max(0, cooldownMinutes ?? INTERRUPT_RULES.declineCooldownMinutes);
    this.state.interruptCooldowns[interruptId] = now + minutes * 60_000;
    return ok(`Interrupt ${interruptId} fired`);
  }

  /** Reveal a hidden quest. Counts against the nudge budget. */
  revealHiddenQuest(questId: string): ToolResult {
    if (!this.spend('nudges')) {
      return fail('Nudge budget spent for today', 'budget');
    }
    return ok(`Hidden quest ${questId} revealed`);
  }

  /** Ask the user a question. Counts against the question cap. */
  askQuestion(cardId: string): ToolResult {
    if (!this.spend('questions')) {
      return fail('Question card budget spent for today', 'budget');
    }
    return ok(`Question card ${cardId} queued`);
  }

  /** A mid-day wake. Rare and budgeted. */
  requestMidDayWake(reason: string): ToolResult {
    if (!this.spend('midDayWakes')) {
      return fail('Mid-day wake budget spent for today', 'budget');
    }
    return ok(`Mid-day wake: ${reason}`);
  }

  /* ---------------- forbidden ---------------- */

  /**
   * The forbidden list is explicit so a rejection is legible to the model:
   * editing core/, setting XP directly, changing odds, altering penalties.
   */
  forbidden(action: string): ToolResult {
    return fail(`"${action}" is forbidden. The AI cannot change frozen rules.`, 'permission');
  }

  /* ---------------- internals ---------------- */

  /**
   * Spend one unit of a gated budget.
   *
   * The live day is the truth when there is one: the tool layer and the
   * stage share the ledger, so the two can never disagree about what the
   * day has left. Without a live day the run keeps its own counters.
   */
  private spend(kind: BudgetKind): boolean {
    const live = this.state.live;
    if (live) {
      if (live.spent()[kind] >= live.limits()[kind]) return false;
      return live.spend(kind);
    }
    const counter = BUDGET_COUNTER[kind];
    if (this.state.budgets[counter] >= this.state.limits[BUDGET_LIMIT[kind]]) return false;
    this.state.budgets[counter] += 1;
    return true;
  }

  /** The embedder the run uses. The local one unless another was given. */
  private model(): EmbeddingModel {
    if (!this.embedder) this.embedder = this.state.embedder ?? new HashedEmbeddingModel();
    return this.embedder;
  }

  /**
   * The search index over the files, rebuilt when a file changes.
   *
   * The fingerprint is the path, the size and a hash of the body of every
   * file. A patch that changes a line without changing the size still
   * changes the hash, so the index is rebuilt and never serves a stale
   * excerpt.
   */
  private index(): { embedding: EmbeddingIndex; entries: Map<string, IndexEntry> } {
    const fingerprint = this.state.files
      .map((file) => `${file.path}:${file.size}:${hashText(file.body)}`)
      .join('|');
    if (this.cachedIndex && this.cachedFingerprint === fingerprint) return this.cachedIndex;

    const model = this.model();
    const embedding = new EmbeddingIndex(model);
    const entries = new Map<string, IndexEntry>();

    for (const file of this.state.files) {
      const sections = splitSections(file);
      for (const section of sections) {
        const lines = contentLines(section.text);
        // A section with no lines of its own is still worth indexing: its
        // heading may be the only thing there is.
        const bodies = lines.length > 0 ? lines : [section.heading];
        bodies.forEach((line, index) => {
          const id = `${file.path}#${section.heading}#${index}`;
          // The heading travels with the line, so a question about a topic
          // finds the lines under it.
          const text = `${section.heading} ${line}`;
          embedding.add(id, model.embedSync(text));
          entries.set(id, {
            path: file.path,
            section: section.heading,
            excerpt: excerptOf(line),
            text,
          });
        });
      }
    }

    this.cachedFingerprint = fingerprint;
    this.cachedIndex = { embedding, entries };
    return this.cachedIndex;
  }

  private replaceFile(path: string, body: string): void {
    this.state.files = this.state.files.map((file) =>
      file.path === path
        ? { ...file, body, size: byteSize(body), updatedAt: new Date().toISOString() }
        : file,
    );
  }

  /** Files the AI has read this run. */
  readPaths(): string[] {
    return [...this.state.readPaths];
  }
}
