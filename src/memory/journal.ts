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

import type { LiveBudget } from '../engine/budgets';
import type { DayDigest, Plan, Signal } from '../engine/types';
import { compactPatterns, trimSection } from './compact';
import { budgetFor, type MemoryFile } from './files';
import { MemoryTools, TOOL_LIMITS } from './tools';

/**
 * The tool budgets are the engine's budgets.
 *
 * plan.md 13: the budgets are frozen and code-owned. They live in one place,
 * `DAY_BUDGET_LIMITS`, so the tool layer and the engine can never disagree
 * about how many interrupts a day is allowed.
 */
const LIMITS = TOOL_LIMITS;

/** The plan's own reason, for the decision log. */
function decisionLine(digest: DayDigest, decision?: string): string | undefined {
  if (!decision || decision.trim().length === 0) return undefined;
  return `- ${digest.date}: ${decision.trim()}`;
}

/**
 * plan.md 14.1 — the event log of the signals the System saw.
 *
 * The signals are the reason a run happened. They are kept in the world
 * state, and they are written down here so the next night the planner can
 * read what the day actually looked like.
 */
function eventLines(signals: Signal[], date: string): string {
  if (signals.length === 0) return '';
  return signals
    .map((signal) => `- ${date} · ${signal.type} · ${signal.reason}`)
    .join('\n');
}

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
 * Fold the live world into the memory files.
 *
 * plan.md 12.2 gives the folders two files that describe what is happening
 * right now: `ops/schedule.md` and `quests/active.md`. They were seeded and
 * never written, so the planner read two empty files.
 *
 * Both are rewritten, not appended: they hold the current truth, not a
 * history.
 */
export function journalWorld(
  files: MemoryFile[],
  input: {
    settings: {
      completeDayTime: string;
      wakeTime: string;
      planLengthDays: number;
      autoRun: boolean;
      autoRunTime: string;
      revealPlanAt: string;
    };
    mode: string;
    plan?: Plan;
    /**
     * The live day, when the journal runs inside a live session.
     *
     * The tool layer then spends the same ledger the engine spends, so the
     * two can never disagree about what the day has left.
     */
    live?: LiveBudget;
  },
): MemoryFile[] {
  const tools = new MemoryTools({
    files,
    budgets: { nudgesUsed: 0, interruptsUsed: 0, questionsUsed: 0, midDayWakesUsed: 0 },
    limits: LIMITS,
    readPaths: new Set<string>(),
    interruptCooldowns: {},
    ...(input.live ? { live: input.live } : {}),
  });

  const schedule = [
    '## schedule',
    '',
    `- Complete Day: ${input.settings.completeDayTime}`,
    `- Wake time: ${input.settings.wakeTime}`,
    `- Plan length: ${input.settings.planLengthDays} day(s)`,
    `- Auto-run: ${input.settings.autoRun ? `on, at ${input.settings.autoRunTime}` : 'off'}`,
    `- Reveal: ${input.settings.revealPlanAt === 'morning' ? 'in the morning' : 'at the close'}`,
    `- Mode: ${input.mode}`,
  ].join('\n');
  tools.patchMemory('ops/schedule.md', 'schedule', schedule);

  if (input.plan) {
    const quests = [...input.plan.dungeons.flatMap((dungeon) => dungeon.floors), ...input.plan.quests];
    const active = [
      '## active',
      '',
      ...(quests.length > 0
        ? quests.map((quest) => `- ${quest.title} · ${quest.timer.minutes} min`)
        : ['- nothing on the stage']),
    ].join('\n');
    tools.patchMemory('quests/active.md', 'active', active);
  }

  return tools.state.files;
}

/**
 * The log limits.
 *
 * Every file the app writes on its own is a log that only grows. A log
 * that fills its budget refuses every new line, and the day that was
 * closed is lost with it. Each log is trimmed to the number of lines the
 * planner actually reads; the raw history lives in the archive.
 */
const LOG_LIMITS: Array<{ path: string; section: string; keep: number }> = [
  // The summary is what the planner reads. The archive holds the rest.
  { path: 'quests/history-summary.md', section: 'summary', keep: 30 },
  { path: 'quests/archive.md', section: 'archive', keep: 300 },
  { path: 'ops/events.md', section: 'events', keep: 200 },
  { path: 'ops/decisions-log.md', section: 'decisions', keep: 120 },
  { path: 'scratch/notes-to-self.md', section: 'notes', keep: 60 },
];

/**
 * Write one line into a log, making room first.
 *
 * The write is checked. A line that could not be written is the record of
 * a day that actually happened, so it is never dropped without a second
 * try: the log is trimmed and the line is written again.
 */
function writeLog(tools: MemoryTools, path: string, body: string): boolean {
  const first = tools.writeNote(path, body);
  if (first.ok) return true;

  const limit = LOG_LIMITS.find((entry) => entry.path === path);
  if (!limit) return false;

  tools.state.files = trimSection(
    tools.state.files,
    path,
    limit.section,
    limit.keep,
    budgetFor(path),
  );
  if (tools.writeNote(path, body).ok) return true;

  // Still full. The oldest lines go, so the newest record survives.
  tools.state.files = trimSection(tools.state.files, path, limit.section, 5, budgetFor(path));
  return tools.writeNote(path, body).ok;
}

/**
 * Fold a closed day into the memory files.
 *
 * The tool layer enforces the budgets, so a long history compacts into the
 * summary file instead of growing forever.
 */
export function journalDay(
  files: MemoryFile[],
  digest: DayDigest,
  options: { decision?: string; signals?: Signal[] } = {},
): MemoryFile[] {
  const tools = new MemoryTools({
    files,
    budgets: { nudgesUsed: 0, interruptsUsed: 0, questionsUsed: 0, midDayWakesUsed: 0 },
    limits: LIMITS,
    readPaths: new Set<string>(),
    interruptCooldowns: {},
  });

  writeLog(tools, 'quests/history-summary.md', summaryLine(digest));
  writeLog(tools, 'quests/archive.md', archiveLines(digest));

  const patterns = patternLines(digest);
  if (patterns) {
    // The pattern file grows one line per day. It is compacted right away
    // so it never fills with the same observation in slightly different
    // words (plan.md 12.3 and 17).
    tools.state.files = compactPatterns(tools.state.files);
    tools.writeNote('user/patterns.md', patterns);
  }

  const note = digest.debrief?.note
    ? `- ${digest.date}: the user wrote "${digest.debrief.note}"`
    : `- ${digest.date}: closed with ${digest.quests.filter((quest) => quest.state === 'completed').length} done`;
  writeLog(tools, 'scratch/notes-to-self.md', note);

  // plan.md 6.3 step 8 and 12.3 — the decision log. The plan's own reason
  // for what it planned, in one line.
  const decision = decisionLine(digest, options.decision);
  if (decision) writeLog(tools, 'ops/decisions-log.md', decision);

  // plan.md 14.1 — the event log. What the System saw, and why each run
  // happened.
  const events = eventLines(options.signals ?? [], digest.date);
  if (events) writeLog(tools, 'ops/events.md', events);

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
    titles?: Array<{ id: string; name: string; description: string }>;
    class?: { id: string; name: string; description: string };
  },
  // The earned classes and titles are cumulative: a title earned in March is
  // still true in December. The section is therefore rewritten with the whole
  // list the world holds, never with the review's own handful, or the second
  // review would erase the first.
  earned?: {
    titles?: Array<{ name: string; description: string }>;
    class?: { name: string; description: string };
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

  // plan.md 12.2 — the classes and titles the user has earned belong in the
  // world bible. The file was seeded and never written, so the planner read
  // an empty page every night.
  //
  // The world's own list is the truth. The review only proposes, and the
  // list it proposes is already merged into the world by the time the
  // journal runs, so the two can never disagree.
  const titles: Array<{ name: string; description: string }> = earned?.titles ?? review.titles ?? [];
  const classEntry: { name: string; description: string } | undefined =
    earned?.class ?? review.class;
  if (classEntry) {
    tools.patchMemory(
      'world/classes-titles.md',
      'classes',
      ['## classes', '', `- ${classEntry.name}: ${classEntry.description}`].join('\n'),
    );
  }
  if (titles.length > 0) {
    tools.patchMemory(
      'world/classes-titles.md',
      'titles',
      [
        '## titles',
        '',
        ...titles.map((title) => `- ${title.name}: ${title.description}`),
      ].join('\n'),
    );
  }

  return tools.state.files;
}
