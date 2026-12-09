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
  type BudgetKind,
  type LiveBudget,
} from '../engine/budgets';
import {
  appendToFile,
  appendToSection,
  budgetFor,
  byteSize,
  firstSection,
  isCoreFile,
  isMemoryPath,
  listSections,
  makeFile,
  patchSection,
  readSection,
  sectionContent,
  type MemoryFile,
} from './files';
import { generateMap } from './map';
import type { EmbeddingModel } from './embeddings';
import { MemorySearch } from './search';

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
  reason?: 'budget' | 'cooldown' | 'duplicate' | 'permission' | 'not-read' | 'bounds';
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

/**
 * A tool layer over a set of files.
 *
 * The layer needs a ledger, a set of limits and a record of what has been
 * read. Every caller wants the same empty ones, and the journal wrote the
 * same five lines eight times. The ledger a run starts with is empty: the
 * budgets of a day are the engine's, and the reads are the run's own.
 */
export function memoryTools(files: MemoryFile[], live?: LiveBudget): MemoryTools {
  return new MemoryTools({
    files,
    budgets: { nudgesUsed: 0, interruptsUsed: 0, questionsUsed: 0, midDayWakesUsed: 0 },
    limits: TOOL_LIMITS,
    readPaths: new Set<string>(),
    fired: {},
    ...(live ? { live } : {}),
  });
}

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
  /**
   * The interrupts this run has already fired, epoch ms.
   *
   * The world's cooldown is the decline cooldown: the user said no, and the
   * System does not ask again until it passes. Firing an interrupt is not a
   * decline, so firing does not start one. This ledger is a different
   * thing — it is what this run has already spent — and it is here so the
   * same interrupt cannot be fired twice out of one budget.
   */
  fired: Record<string, number>;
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

const ok = (output: string): ToolResult => ({ ok: true, output });
const fail = (error: string, reason?: ToolResult['reason']): ToolResult =>
  reason ? { ok: false, error, reason } : { ok: false, error };

export class MemoryTools {
  readonly state: ToolState;

  /** The one retrieval rule, shared with the planner's pre-digest. */
  private readonly search: MemorySearch;

  constructor(state: ToolState) {
    this.state = state;
    this.search = new MemorySearch(state.embedder);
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
    if (body === undefined) {
      const sections = listSections(file).join(', ');
      return fail(`No section "${section}" in ${path}. Sections: ${sections}`);
    }
    // The read happened, so the path counts as read.
    this.state.readPaths.add(path);
    // A section that is there and holds nothing is not a section that is
    // missing. The seeded files are full of empty sections — the profile
    // has eight — and a model told they do not exist writes a second copy
    // of the heading.
    if (sectionContent(file, section)?.length === 0) {
      return ok(`The section "${section}" in ${path} is empty.`);
    }
    return ok(body);
  }

  /**
   * Write notes to self.
   *
   * The line goes into a section of the file. A file with more than one
   * section has a last one, and a line appended to the end of the body
   * lands inside it: a note about the user's goals ends up under the
   * schedule of their day, where a section read cannot find it.
   */
  writeNote(path: string, body: string, section?: string): ToolResult {
    if (!isMemoryPath(path)) return fail(`"${path}" is not a memory file`, 'permission');
    if (isCoreFile(path)) return fail('core/ is read-only', 'permission');
    const file = this.state.files.find((entry) => entry.path === path);
    if (!file) {
      const created = makeFile(path, body.split('\n')[0]?.trim() || path, body, Date.now());
      if (created.size > budgetFor(path)) return fail(`${path} exceeds its size budget`, 'bounds');
      this.state.files = [...this.state.files, created];
      return ok(`Created ${path}`);
    }
    // The named section, or the first one. A file with no section at all
    // holds flat notes, and the line goes to the end of it.
    const target = section ?? firstSection(file);
    if (target !== undefined) {
      const result = appendToSection(file, target, body);
      if (!result.ok) return fail(result.error, 'bounds');
      this.replaceFile(path, result.body);
      return ok(`Updated ${path} > ${target}`);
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
    const hits = this.search.search(this.state.files, query, topK);
    if (hits.length === 0) return ok(`Nothing in memory matches "${query.trim()}".`);

    const lines = hits.map((hit) => {
      this.state.readPaths.add(hit.path);
      return `${hit.path} > ${hit.section}\n${hit.text}`;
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
   * The cooldown is the decline cooldown. The user said no, and the System
   * does not ask again until it passes: the world holds that moment, and
   * the tool layer asks the world rather than keeping a second copy. The
   * number of minutes is the interrupt's own, written by the plan.
   *
   * Firing is not a decline. The tool used to hand out a cooldown of its
   * own when it fired, so an interrupt that had merely spoken silenced the
   * System for four hours — the opposite of what the user asked for.
   *
   * What the run remembers is what it has already fired, so one interrupt
   * cannot be spoken twice out of one budget.
   */
  fireInterrupt(interruptId: string, now: number): ToolResult {
    const cooling = this.state.live?.cooldownUntil(interruptId);
    if (cooling !== undefined && now < cooling) {
      return fail('This interrupt is still cooling down', 'cooldown');
    }
    if (this.state.fired[interruptId] !== undefined) {
      return fail(`Interrupt ${interruptId} has already fired`, 'duplicate');
    }
    if (!this.spend('interrupts')) {
      return fail('Interrupt budget spent for today', 'budget');
    }
    this.state.fired[interruptId] = now;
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

  /**
   * Write a file back after a change.
   *
   * The search index is keyed on the content of the files, so it rebuilds
   * itself the next time it is asked: a patch that changes a line without
   * changing the size still changes the hash, so the index is never stale.
   */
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
