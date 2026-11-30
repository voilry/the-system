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

export interface ToolState {
  files: MemoryFile[];
  budgets: ToolBudgets;
  limits: ToolLimits;
  /** Paths the AI has read this run. Key decisions require a prior read. */
  readPaths: Set<string>;
  /** Interrupt cooldowns, epoch ms. */
  interruptCooldowns: Record<string, number>;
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
    if (this.state.budgets.interruptsUsed >= this.state.limits.maxInterrupts) {
      return fail('Interrupt budget spent for today', 'budget');
    }
    const cooldownUntil = this.state.interruptCooldowns[interruptId];
    if (cooldownUntil !== undefined && now < cooldownUntil) {
      return fail('This interrupt is still cooling down', 'cooldown');
    }
    this.state.budgets.interruptsUsed += 1;
    return ok(`Interrupt ${interruptId} fired`);
  }

  /** Reveal a hidden quest. Counts against the nudge budget. */
  revealHiddenQuest(questId: string): ToolResult {
    if (this.state.budgets.nudgesUsed >= this.state.limits.maxNudges) {
      return fail('Nudge budget spent for today', 'budget');
    }
    this.state.budgets.nudgesUsed += 1;
    return ok(`Hidden quest ${questId} revealed`);
  }

  /** Ask the user a question. Counts against the question cap. */
  askQuestion(cardId: string): ToolResult {
    if (this.state.budgets.questionsUsed >= this.state.limits.maxQuestions) {
      return fail('Question card budget spent for today', 'budget');
    }
    this.state.budgets.questionsUsed += 1;
    return ok(`Question card ${cardId} queued`);
  }

  /** A mid-day wake. Rare and budgeted. */
  requestMidDayWake(reason: string): ToolResult {
    if (this.state.budgets.midDayWakesUsed >= this.state.limits.maxMidDayWakes) {
      return fail('Mid-day wake budget spent for today', 'budget');
    }
    this.state.budgets.midDayWakesUsed += 1;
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
