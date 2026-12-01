/**
 * THE SYSTEM — the journal.
 *
 * Source of truth: docs/plan.md 6.3 step 5 ("Update memory. It patches the
 * profile, patterns, stats, codex and needs map, and writes handoff notes"),
 * 10.3 ("What it writes down") and 12.3 (section reads, patch writes, size
 * budgets).
 *
 * The world writes down what it saw. The planner reads the files back the
 * next night. Without this the brain has no memory and every plan starts
 * from nothing.
 *
 * Pure: the files go in, the files come out.
 */

import type { DayDigest } from '../engine/types';
import type { MemoryFile } from './files';
import { MemoryTools } from './tools';

const LIMITS = {
  maxNudges: 8,
  maxInterrupts: 2,
  maxQuestions: 3,
  maxMidDayWakes: 2,
};

/** One line per quest, for the archive. */
function archiveLines(digest: DayDigest): string {
  const quests = digest.quests
    .map((quest) => {
      const actual = quest.state === 'completed' ? 'done' : quest.state === 'partial' ? 'half' : quest.state;
      const roll = quest.roll && quest.roll !== 'normal' ? ` (${quest.roll})` : '';
      return `- ${digest.date} · ${quest.title} · ${actual}${roll}`;
    })
    .join('\n');
  return quests || `- ${digest.date} · nothing was offered`;
}

/** The compact line the planner reads most often. */
function summaryLine(digest: DayDigest): string {
  const done = digest.quests.filter((quest) => quest.state === 'completed').length;
  const half = digest.quests.filter((quest) => quest.state === 'partial').length;
  const missed = digest.quests.filter(
    (quest) => quest.state === 'declined' || quest.state === 'expired',
  ).length;
  const parts = [
    `${digest.date} · ${digest.dayType} · ${digest.focus}`,
    `done ${done}, half ${half}, dropped ${missed}`,
    `+${digest.rewards.xp} xp, +${digest.rewards.gold} gold, +${digest.rewards.keys} keys`,
  ];
  if (digest.penalties.xp > 0 || digest.penalties.gold > 0) {
    parts.push(`stakes took ${digest.penalties.xp} xp and ${digest.penalties.gold} gold`);
  }
  if (digest.debrief?.note) parts.push(`note: ${digest.debrief.note}`);
  if (digest.debrief?.mood) parts.push(`mood: ${digest.debrief.mood}`);
  if (digest.label) parts.push(digest.label);
  return `- ${parts.join(' · ')}`;
}

/** What the last week says about the way the user works. */
function patternLines(digest: DayDigest): string {
  const lines: string[] = [];
  const dropped = digest.quests.filter((quest) => quest.state === 'declined' || quest.state === 'expired');
  if (dropped.length > 0) {
    lines.push(`- ${digest.date}: dropped ${dropped.map((quest) => quest.title).join(', ')}`);
  }
  const twoMinute = digest.quests.filter((quest) => quest.usedTwoMinute);
  if (twoMinute.length > 0) {
    lines.push(`- ${digest.date}: used the two-minute version ${twoMinute.length} time(s)`);
  }
  if (digest.label) {
    lines.push(`- ${digest.date}: opened the day and did nothing in it`);
  }
  return lines.join('\n');
}

/**
 * Fold a closed day into the memory files.
 *
 * The tool layer enforces the budgets, so a long history compacts into the
 * summary file instead of growing forever.
 */
export function journalDay(files: MemoryFile[], digest: DayDigest): MemoryFile[] {
  const tools = new MemoryTools({
    files,
    budgets: { nudgesUsed: 0, interruptsUsed: 0, questionsUsed: 0, midDayWakesUsed: 0 },
    limits: LIMITS,
    readPaths: new Set<string>(),
    interruptCooldowns: {},
  });

  tools.writeNote('quests/history-summary.md', summaryLine(digest));
  tools.writeNote('quests/archive.md', archiveLines(digest));

  const patterns = patternLines(digest);
  if (patterns) tools.writeNote('user/patterns.md', patterns);

  const note = digest.debrief?.note
    ? `- ${digest.date}: the user wrote "${digest.debrief.note}"`
    : `- ${digest.date}: closed with ${digest.quests.filter((quest) => quest.state === 'completed').length} done`;
  tools.writeNote('scratch/notes-to-self.md', note);

  return tools.state.files;
}

/**
 * Fold a weekly review into the memory files. The model rewrites the
 * patterns; code writes them down.
 */
export function journalReview(
  files: MemoryFile[],
  review: {
    patterns?: string[];
    handoff?: string;
    summary?: string;
  },
): MemoryFile[] {
  const tools = new MemoryTools({
    files,
    budgets: { nudgesUsed: 0, interruptsUsed: 0, questionsUsed: 0, midDayWakesUsed: 0 },
    limits: LIMITS,
    readPaths: new Set<string>(),
    interruptCooldowns: {},
  });

  if (review.patterns && review.patterns.length > 0) {
    tools.patchMemory(
      'user/patterns.md',
      'patterns',
      ['## patterns', '', ...review.patterns.map((pattern) => `- ${pattern}`)].join('\n'),
    );
  }
  if (review.summary) tools.writeNote('ops/decisions-log.md', `- review: ${review.summary}`);
  if (review.handoff) tools.writeNote('scratch/notes-to-self.md', `- review: ${review.handoff}`);

  return tools.state.files;
}
