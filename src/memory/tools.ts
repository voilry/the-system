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
  budgetFor,
  byteSize,
  isCoreFile,
  listSections,
  makeFile,
  patchSection,
  readSection,
  type MemoryFile,
} from './files';
import { generateMap } from './map';

export type ToolTier = 'free' | 'validated' | 'gated' | 'forbidden';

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
}

export interface SearchHit {
  path: string;
  section: string;
  excerpt: string;
  score: number;
}

const ok = (output: string): ToolResult => ({ ok: true, output });
const fail = (error: string, reason?: ToolResult['reason']): ToolResult =>
  reason ? { ok: false, error, reason } : { ok: false, error };

export class MemoryTools {
  readonly state: ToolState;

  constructor(state: ToolState) {
    this.state = state;
  }

  /* ---------------- free ---------------- */

  /** Read a file, or one section of it. */
  readFile(path: string, section?: string): ToolResult {
    const file = this.state.files.find((entry) => entry.path === path);
    if (!file) return fail(`No file at ${path}`);
    this.state.readPaths.add(path);
    if (!section) return ok(file.body);
    const body = readSection(file, section);
    if (!body) {
      const sections = listSections(file).join(', ');
      return fail(`No section "${section}" in ${path}. Sections: ${sections}`);
    }
    return ok(body);
  }

  /** Write notes to self. */
  writeNote(path: string, body: string): ToolResult {
    if (isCoreFile(path)) return fail('core/ is read-only', 'permission');
    const file = this.state.files.find((entry) => entry.path === path);
    if (!file) {
      const created = makeFile(path, body.split('\n')[0] ?? path, body, Date.now());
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

  /* ---------------- validated ---------------- */

  /**
   * Propose a new stat. Code checks bounds and requires a prior read of the
   * world bible.
   */
  proposeStat(path: string, heading: string, replacement: string): ToolResult {
    if (isCoreFile(path)) return fail('core/ is read-only', 'permission');
    if (!this.state.readPaths.has('world/stats.md')) {
      return fail('Read world/stats.md before changing the stats', 'not-read');
    }
    return this.patchMemory(path, heading, replacement);
  }

  /** Propose a new set or codex entry. Requires a prior read of the codex. */
  proposeSet(path: string, heading: string, replacement: string): ToolResult {
    if (isCoreFile(path)) return fail('core/ is read-only', 'permission');
    if (!this.state.readPaths.has('world/codex.md')) {
      return fail('Read world/codex.md before changing the codex', 'not-read');
    }
    return this.patchMemory(path, heading, replacement);
  }

  /* ---------------- gated ---------------- */

  /** Fire an interrupt. Budgets and cooldowns apply. */
  fireInterrupt(interruptId: string, now: number): ToolResult {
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
