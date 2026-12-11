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
import { INTERRUPT_RULES } from '../engine/budgets';
import { countNoun } from '../engine/copy';
import { answerTopic } from '../engine/questions';
import { sanitizeText } from '../engine/sanitize';
import type { DayDigest, Plan, Signal } from '../engine/types';
import {
  compactPatterns,
  mergeNearDuplicates,
  parsePatternLine,
  trimSection,
} from './compact';
import { appendToSection, budgetFor, byteSize, type MemoryFile } from './files';
import { memoryTools, type MemoryTools } from './tools';

/**
 * The tool budgets are the engine's budgets.
 *
 * plan.md 13: the budgets are frozen and code-owned. They live in one place,
 * `DAY_BUDGET_LIMITS`, so the tool layer and the engine can never disagree
 * about how many interrupts a day is allowed. The tool layer reads them
 * through `TOOL_LIMITS`; the journal never spends one.
 */

/** The plan's own reason, for the decision log. */
function decisionLine(digest: DayDigest, decision?: string): string | undefined {
  if (!decision || decision.trim().length === 0) return undefined;
  return `- ${digest.date}: ${sanitizeText(decision)}`;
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
    .map((signal) => `- ${date} · ${signal.type} · ${sanitizeText(signal.reason)}`)
    .join('\n');
}

/** One line per quest, for the archive. */
function archiveLines(digest: DayDigest): string {
  const quests = digest.quests
    .map((quest) => {
      const actual = quest.state === 'completed' ? 'done' : quest.state === 'partial' ? 'half' : quest.state;
      const roll = quest.roll && quest.roll !== 'normal' ? ` (${quest.roll})` : '';
      return `- ${digest.date} · ${sanitizeText(quest.title)} · ${actual}${roll}`;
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
    `${digest.date} · ${digest.dayType} · ${sanitizeText(digest.focus)}`,
    `done ${done}, half ${half}, dropped ${missed}`,
    `+${digest.rewards.xp} xp, +${digest.rewards.gold} gold, +${countNoun(digest.rewards.keys, 'key')}`,
  ];
  if (digest.penalties.xp > 0 || digest.penalties.gold > 0) {
    parts.push(`stakes took ${digest.penalties.xp} xp and ${digest.penalties.gold} gold`);
  }
  if (digest.debrief?.note) parts.push(`note: ${sanitizeText(digest.debrief.note)}`);
  if (digest.debrief?.mood) parts.push(`mood: ${sanitizeText(digest.debrief.mood)}`);
  if (digest.label) parts.push(sanitizeText(digest.label));
  return `- ${parts.join(' · ')}`;
}

/** What the last week says about the way the user works. */
function patternLines(digest: DayDigest): string {
  const lines: string[] = [];
  const dropped = digest.quests.filter((quest) => quest.state === 'declined' || quest.state === 'expired');
  if (dropped.length > 0) {
    lines.push(
      `- ${digest.date}: dropped ${dropped.map((quest) => sanitizeText(quest.title)).join(', ')}`,
    );
  }
  const twoMinute = digest.quests.filter((quest) => quest.usedTwoMinute);
  if (twoMinute.length > 0) {
    lines.push(
      `- ${digest.date}: used the two-minute version ${countNoun(twoMinute.length, 'time')}`,
    );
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
  const tools = memoryTools(files, input.live);

  const schedule = [
    '## schedule',
    '',
    `- Complete Day: ${input.settings.completeDayTime}`,
    `- Wake time: ${input.settings.wakeTime}`,
    `- Plan length: ${countNoun(input.settings.planLengthDays, 'day')}`,
    `- Auto-run: ${input.settings.autoRun ? `on, at ${input.settings.autoRunTime}` : 'off'}`,
    `- Reveal: ${input.settings.revealPlanAt === 'morning' ? 'in the morning' : 'at the close'}`,
    `- Mode: ${input.mode}`,
    // The description of this file promises the quiet hours, so the file has
    // to carry them: the planner is told when the System may not speak, and
    // the page that says when the day runs is where it looks.
    `- Quiet hours: ${INTERRUPT_RULES.quietHours.start}–${INTERRUPT_RULES.quietHours.end}`,
  ].join('\n');
  tools.patchMemory('ops/schedule.md', 'schedule', schedule);

  // The stage holds what is on it now. A day that closed clears the live
  // plan, and the file that says what is on the stage has to say so too:
  // a file still listing yesterday's quests is a page the planner reads as
  // the day ahead.
  const quests = input.plan
    ? [...input.plan.dungeons.flatMap((dungeon) => dungeon.floors), ...input.plan.quests]
    : [];
  const active = [
    '## active',
    '',
    ...(quests.length > 0
      ? quests.map(
          (quest) => `- ${sanitizeText(quest.title)} · ${countNoun(quest.timer.minutes, 'minute')}`,
        )
      : ['- nothing on the stage']),
  ].join('\n');
  tools.patchMemory('quests/active.md', 'active', active);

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
  // The pattern file is a log too: one line per day, until the weekly
  // review rewrites it in the model's own words.
  { path: 'user/patterns.md', section: 'patterns', keep: 60 },
  // The identity votes: one line per cleared quest.
  { path: 'user/identity.md', section: 'identity', keep: 80 },
];

/**
 * Append a line to a section of a file.
 *
 * The logs the app writes grow one line at a time, and the line belongs to
 * the section the log is named after. Appending to the end of the file
 * instead would drop the line outside its section as soon as the file held
 * more than one, and a line outside its section is a line the section read
 * cannot find: the record of the day exists in the file and nowhere else.
 */
function appendLine(
  files: MemoryFile[],
  path: string,
  section: string,
  line: string,
): { ok: true; files: MemoryFile[] } | { ok: false; files: MemoryFile[]; missing: boolean } {
  const index = files.findIndex((file) => file.path === path);
  const file = index < 0 ? undefined : files[index];
  if (!file) return { ok: false, files, missing: true };
  const result = appendToSection(file, section, line);
  if (!result.ok) {
    // A file without the section is a missing heading. A file that is full
    // is a different problem, and the two are answered in different ways.
    return { ok: false, files, missing: result.error.startsWith('No section') };
  }
  const updatedAt = new Date().toISOString();
  const next = files.map((entry, position) =>
    position === index
      ? { ...entry, body: result.body, size: byteSize(result.body), updatedAt }
      : entry,
  );
  return { ok: true, files: next };
}

/**
 * Write one line into a log, making room first.
 *
 * The line goes into the section the log is named after, not at the end of
 * the file. A log file that holds one section today can hold two tomorrow,
 * and a line written past the section is a line the section read cannot
 * find: the record of the day exists in the file and nowhere else.
 *
 * The write is checked. A line that could not be written is the record of a
 * day that actually happened, so it is never dropped without a second
 * try: the log is trimmed and the line is written again.
 */
function writeLog(tools: MemoryTools, path: string, body: string): boolean {
  const limit = LOG_LIMITS.find((entry) => entry.path === path);

  const write = (): boolean => {
    if (limit) {
      const appended = appendLine(tools.state.files, path, limit.section, body);
      if (appended.ok) {
        tools.state.files = appended.files;
        return true;
      }
      // A file that is full is a different problem from a file without the
      // section. Only the first one is answered by trimming.
      if (!appended.missing) return false;
    }
    return tools.writeNote(path, body).ok;
  };

  if (write()) return true;
  if (!limit) return false;

  // The room is measured with the new line already in it, so the line that
  // is being written is the line that survives.
  const room = Math.max(0, budgetFor(path) - byteSize(body) - 1);
  tools.state.files = trimSection(tools.state.files, path, limit.section, limit.keep, room);
  if (write()) return true;

  // Still full. The oldest lines go, so the newest record survives.
  tools.state.files = trimSection(tools.state.files, path, limit.section, 5, room);
  return write();
}

/**
 * Where an answer is filed.
 *
 * plan.md 7.4: the card carries a hidden reason so the answer is filed to
 * the right memory location. The reason names the kind of thing the answer
 * is about, and code owns the mapping from that kind to a file: the AI
 * writes the content, the app decides where it belongs.
 *
 * Only two kinds are honoured. A goal goes to the goals file, which holds
 * the goals the user named and never gives one up. Everything else goes to
 * the answers log, which holds the learning.
 *
 * The kinds that were mapped to the profile file and the needs map are gone:
 * those files are the mirror of the world, and the app rewrites them from
 * the world. An answer filed there was wiped by the next write, so the
 * answer was read once and then lost.
 */
const ANSWER_TARGETS: Record<string, { path: string; section: string }> = {
  goal: { path: 'user/goals.md', section: 'goals' },
  goals: { path: 'user/goals.md', section: 'goals' },
  learning: { path: 'user/answers.md', section: 'answers' },
  pattern: { path: 'user/answers.md', section: 'answers' },
  answer: { path: 'user/answers.md', section: 'answers' },
};

/** The file and section an answer of this kind belongs to. */
export function answerTarget(kind: string): { path: string; section: string } {
  return ANSWER_TARGETS[kind.toLowerCase()] ?? { path: 'user/answers.md', section: 'answers' };
}

/** The file that exists to hold the answers. */
const ANSWER_LOG = 'user/answers.md';

/**
 * The files whose sections are the user's own words.
 *
 * The goals are not a log. The app does not get to drop a goal to make room
 * for an answer, so a section of this file is never trimmed: the line goes
 * elsewhere instead.
 */
const PRECIOUS_FILES = new Set(['user/goals.md']);

/**
 * Put one line into a file.
 *
 * A file that is a log gives up its oldest lines to make room. A file that
 * holds the user's own words refuses, and the caller files the line
 * somewhere else.
 */
function fileAnswer(
  files: MemoryFile[],
  target: { path: string; section: string },
  line: string,
): MemoryFile[] | undefined {
  const index = files.findIndex((file) => file.path === target.path);
  const file = index < 0 ? undefined : files[index];
  if (!file) return undefined;

  const first = appendToSection(file, target.section, line);
  if (first.ok) return stampFile(files, index, first.body);

  if (PRECIOUS_FILES.has(target.path)) return undefined;

  // The room is measured with the new line already in it, so the line that
  // is being written is the line that survives.
  const room = Math.max(0, budgetFor(target.path) - byteSize(line) - 1);
  for (const keep of [20, 5]) {
    const trimmed = trimSection(files, target.path, target.section, keep, room);
    const after = trimmed.find((entry) => entry.path === target.path);
    const next = after ? appendToSection(after, target.section, line) : undefined;
    if (next?.ok) return stampFile(trimmed, index, next.body);
  }
  return undefined;
}

/** The file says when it was written. */
function stampFile(files: MemoryFile[], index: number, body: string): MemoryFile[] {
  const stamp = new Date().toISOString();
  return files.map((entry, position) =>
    position === index ? { ...entry, body, size: byteSize(body), updatedAt: stamp } : entry,
  );
}

/**
 * plan.md 7.4 — the answer is filed to the right memory location.
 *
 * The line is the topic and what the user said. Nothing else: the answer
 * goes into the memory the planner reads the next night, so a question card
 * is not a conversation that ends in a void.
 *
 * The file the answer belongs to may be full. When it is, the answer goes to
 * the file that holds answers, and the oldest answers are the ones that go.
 * A goal is never dropped to make room for an answer.
 */
export function journalAnswer(
  files: MemoryFile[],
  card: { prompt: string; reason: string },
  label: string,
  at: number,
): MemoryFile[] {
  /**
   * The answer is one line.
   *
   * The field the user answers in can hold several lines, and the file the
   * answer is filed in is a list: one line is one answer. An answer that
   * breaks over two lines is two answers to the planner, and the second one
   * has no topic and no meaning. So the line breaks go and the words stay.
   */
  const text = sanitizeText(label);
  if (!text) return files;

  const { kind, topic } = answerTopic(card.reason);
  const target = answerTarget(kind);
  const line = `- ${sanitizeText(topic)}: ${text}`;

  const filed = fileAnswer(files, target, line);
  if (filed) {
    const stamp = new Date(at).toISOString();
    return filed.map((entry) =>
      entry.path === target.path ? { ...entry, updatedAt: stamp } : entry,
    );
  }

  // The file could not hold it. The answer still goes somewhere: the file
  // that exists to hold answers, where the oldest ones give up their room.
  if (target.path === ANSWER_LOG) return files;
  return fileAnswer(files, { path: ANSWER_LOG, section: 'answers' }, line) ?? files;
}

/**
 * plan.md 9.4 and 10.3 — the codex is the user's collection.
 *
 * The world owns the list: the Gate writes an entry into it every time the
 * user wins something. The file is rewritten with the whole list, so the
 * memory and the world can never disagree, and an entry never disappears
 * because a later plan wrote a smaller pool.
 *
 * The file has a budget. When the collection outgrows it, the oldest entries
 * go: the newest win is the one the next plan should read.
 */
const CODEX_FILE_ENTRIES = 40;

export function journalCodex(
  files: MemoryFile[],
  codex: Array<{ id: string; setId: string; name: string; description: string; rarity: string }>,
  sets: Array<{ id: string; name: string; theme: string }> = [],
  at: number = Date.now(),
): MemoryFile[] {
  const tools = memoryTools(files);

  const write = (entries: typeof codex): boolean => {
    const setLines = sets.map((set) => `- ${set.name} (${set.id}): ${set.theme}`);
    const entryLines = entries.map(
      (entry) => `- ${entry.setId} · ${entry.name} · ${entry.rarity} — ${entry.description}`,
    );
    const body = [
      '## sets',
      '',
      ...(setLines.length > 0 ? setLines : ['- no sets yet']),
      // The sub-heading is not a section of its own: the whole file is one
      // section, and a patch replaces it from the top.
      '',
      '### entries',
      '',
      ...(entryLines.length > 0 ? entryLines : ['- nothing won yet']),
    ].join('\n');
    return tools.patchMemory('world/codex.md', 'sets', body).ok;
  };

  if (write(codex.slice(-CODEX_FILE_ENTRIES))) return stamp(tools.state.files, at);
  // Still too big. The collection keeps the newest wins only.
  if (write(codex.slice(-10))) return stamp(tools.state.files, at);
  return files;
}

/** The file says when it was written, and the time is the one that was passed in. */
function stamp(files: MemoryFile[], at: number): MemoryFile[] {
  const updatedAt = new Date(at).toISOString();
  return files.map((file) =>
    file.path === 'world/codex.md' ? { ...file, updatedAt } : file,
  );
}

/**
 * Write one section, and make room if the file is full.
 *
 * The section is replaced whole: what is written can be read back, and the
 * file never grows a second copy of the same list.
 *
 * The list is never cut to fit. The goals, the constraints, the stats and
 * the titles are the user's own, and a file that cannot hold them all keeps
 * the ones it had rather than losing the oldest to make room for the
 * newest. The room is made elsewhere: the section that grows without a
 * bound gives it up first.
 */
function writeSection(
  tools: MemoryTools,
  path: string,
  section: string,
  lines: string[],
): boolean {
  const body = (items: string[]) =>
    [`## ${section}`, '', ...items.map((line) => `- ${line}`)].join('\n');
  return tools.patchMemory(path, section, body(lines)).ok;
}

/**
 * Make room in the profile file.
 *
 * The observations are the only section of the file that grows without a
 * bound, so they are the ones that give up their room — and only when the
 * file is nearly full. The goals, the constraints, the works, the fails and
 * the avoid list are the user's own words, and they are never cut.
 */
function makeRoomInProfile(tools: MemoryTools): void {
  const path = 'user/profile.md';
  const file = tools.state.files.find((entry) => entry.path === path);
  if (!file) return;
  const limit = budgetFor(path);
  if (file.size <= limit * 0.8) return;
  tools.state.files = trimSection(tools.state.files, path, 'observations', 20, limit * 0.8);
}

/**
 * plan.md 6.3 step 5 and 12.3 — the profile, the stats and the needs map are
 * written down.
 *
 * The world owns the truth about the user: the goals, what works, what
 * fails, what to avoid, the stats it invented and the needs map it learned.
 * The files are where that truth lives between the runs, and the map
 * advertises them to the planner every night.
 *
 * Before this, the three files were seeded and never written. The map said
 * "who the user is" and the page was empty, so a plan written against the
 * brain was written against a blank sheet.
 */
export function journalProfile(
  files: MemoryFile[],
  profile: {
    goals: string[];
    baseline: string;
    schedule: string;
    constraints: string[];
    works: string[];
    fails: string[];
    avoid: string[];
    observations: string[];
    needsMap: Array<{
      id: string;
      name: string;
      weight: number;
      confidence: number;
      evidence: string[];
    }>;
  },
  stats: Array<{ id: string; name: string; value: number; evidence: string; delta: number }>,
): MemoryFile[] {
  const tools = memoryTools(files);

  /**
   * One line, one record.
   *
   * The profile is a list of the user's own words, and the list is read a
   * line at a time. A line that breaks is two records, so the words go on
   * one line and the marks that are read but not seen go with them.
   */
  const line = (value: string): string => sanitizeText(value);

  // The room is made before the sections are written, so the goals and the
  // constraints do not lose their place to an observation.
  makeRoomInProfile(tools);

  writeSection(tools, 'user/profile.md', 'goals', profile.goals.map(line).filter(Boolean));
  writeSection(tools, 'user/profile.md', 'constraints', profile.constraints.map(line).filter(Boolean));
  writeSection(tools, 'user/profile.md', 'works', profile.works.map(line).filter(Boolean));
  writeSection(tools, 'user/profile.md', 'fails', profile.fails.map(line).filter(Boolean));
  writeSection(tools, 'user/profile.md', 'avoid', profile.avoid.map(line).filter(Boolean));
  writeSection(
    tools,
    'user/profile.md',
    'observations',
    profile.observations.map(line).filter(Boolean),
  );
  // The baseline and the schedule are one line each, not a list.
  writeSection(tools, 'user/profile.md', 'baseline', [line(profile.baseline)].filter(Boolean));
  writeSection(tools, 'user/profile.md', 'schedule', [line(profile.schedule)].filter(Boolean));

  writeSection(
    tools,
    'user/needs-map.md',
    'map',
    profile.needsMap.map(
      (area) =>
        `${sanitizeText(area.name)} (${sanitizeText(area.id)}): weight ${area.weight.toFixed(2)}, confidence ${area.confidence.toFixed(
          2,
        )}${area.evidence.length > 0 ? ` — ${area.evidence.map((item) => sanitizeText(item)).join('; ')}` : ''}`,
    ),
  );

  writeSection(
    tools,
    'world/stats.md',
    'stats',
    stats.map(
      (stat) =>
        `${sanitizeText(stat.name)}: ${stat.value}${stat.delta ? ` (${stat.delta > 0 ? '+' : ''}${stat.delta})` : ''} — ${sanitizeText(
          stat.evidence,
        )}`,
    ),
  );

  return tools.state.files;
}

/**
 * plan.md 12.3 — the world bible holds what the System invented, and why.
 *
 * The loot is the AI's own free column (plan.md 13): it fills the Gate pool
 * with items themed to this user's world. The file was seeded and never
 * written, so the page under "what was invented and why" was empty.
 *
 * A relic is written with its hint when it has one: the hint says what it
 * is earned by, which is the "why" the world bible keeps. The list is
 * bounded — the file has a budget, and a pool that outgrows it keeps the
 * relics that came first.
 */
export function journalLore(
  files: MemoryFile[],
  relics: Array<{ id: string; name: string; description: string; hint?: string }>,
): MemoryFile[] {
  const tools = memoryTools(files);

  const line = (value: string): string => sanitizeText(value);
  const setId = (id: string): string => id.split(':')[0] ?? id;

  writeSection(
    tools,
    'world/lore.md',
    'relics',
    relics.map((relic) => {
      const why = line(relic.hint ?? relic.description);
      return `${line(relic.name)} (${setId(relic.id)}) — ${why}`;
    }),
  );

  return tools.state.files;
}

/**
 * The votes the day cast.
 *
 * plan.md 11 — "Every action is a vote for who you are becoming. Each quest
 * carries an identity vote." The plan writes the vote for every quest, and
 * the vote was thrown away with the plan that carried it. A cleared quest is
 * a vote that was actually cast, so the day writes it down here.
 */
function identityLines(digest: DayDigest): string {
  const lines: string[] = [];
  for (const quest of digest.quests) {
    if (quest.state !== 'completed' && quest.state !== 'partial') continue;
    const vote = quest.identityVote?.trim();
    if (!vote) continue;
    lines.push(`- ${digest.date} · ${sanitizeText(quest.title)} — ${sanitizeText(vote)}`);
  }
  return lines.join('\n');
}

/**
 * The handoff line of a closed day.
 *
 * plan.md 12.3: "Every run ends with a line or two in notes to self, so the
 * next run starts with context without rereading history." The line used to
 * say how many quests were done, which is a number the summary already
 * holds. It says what happened instead: the focus of the day, what was
 * cleared, what was dropped and what the user said about it. That is the
 * context the next run cannot get anywhere else.
 */
function handoffLine(digest: DayDigest): string {
  const done = digest.quests
    .filter((quest) => quest.state === 'completed' || quest.state === 'partial')
    .map((quest) => quest.title);
  const dropped = digest.quests
    .filter((quest) => quest.state === 'declined' || quest.state === 'expired')
    .map((quest) => quest.title);

  const parts = [`focus ${sanitizeText(digest.focus)}`];
  if (done.length > 0) parts.push(`cleared ${done.map((title) => sanitizeText(title)).join(', ')}`);
  if (dropped.length > 0) {
    parts.push(`dropped ${dropped.map((title) => sanitizeText(title)).join(', ')}`);
  }
  if (digest.debrief?.mood) parts.push(`mood ${sanitizeText(digest.debrief.mood)}`);
  if (digest.debrief?.note) parts.push(`the user wrote "${sanitizeText(digest.debrief.note)}"`);

  return `- ${digest.date}: ${parts.join(' · ')}`;
}

/**
 * The handoff line of a plan that landed.
 *
 * plan.md 6.3 step 5: the run ends with a handoff. A planning run that
 * wrote a day and left no note was a run the next one could not pick up
 * from, so the day that was planned and the reason it was planned are
 * written down here.
 */
function planHandoffLine(plan: Plan): string {
  const quests = [...plan.dungeons.flatMap((dungeon) => dungeon.floors), ...plan.quests];
  const parts = [
    `${plan.fallback ? 'fallback day' : `planned ${countNoun(quests.length, 'quest')}`} around "${sanitizeText(plan.focus)}"`,
  ];
  const decision = plan.decision?.trim();
  if (decision) {
    const line = sanitizeText(decision);
    parts.push(line.length > 160 ? `${line.slice(0, 160).trimEnd()}…` : line);
  }
  return `- ${plan.date}: ${parts.join(' · ')}`;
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
  const tools = memoryTools(files);

  writeLog(tools, 'quests/history-summary.md', summaryLine(digest));
  writeLog(tools, 'quests/archive.md', archiveLines(digest));

  const patterns = patternLines(digest);
  if (patterns) {
    // The pattern file grows one line per day. It is compacted right away
    // so it never fills with the same observation in slightly different
    // words (plan.md 12.3 and 17).
    tools.state.files = compactPatterns(tools.state.files);
    // The line is written the way every other log is written: when the
    // file is full it is trimmed and the line is written again. A day that
    // happened is not lost because the file filled up.
    writeLog(tools, 'user/patterns.md', patterns);
  }

  // The identity votes. The user is becoming someone, and the record of
  // that is the whole point of the votes.
  const identity = identityLines(digest);
  if (identity) writeLog(tools, 'user/identity.md', identity);

  const note = handoffLine(digest);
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
 * Write the handoff of a planning run.
 *
 * plan.md 6.3 step 5: the run ends with a handoff, so the next run starts
 * with context. The day that was planned and the reason it was planned are
 * that context: the next night reads them without rereading the history.
 *
 * The line goes into the notes to self, next to the line the closed day
 * wrote, so the file reads as the story of the last few runs.
 */
export function journalPlan(files: MemoryFile[], plan: Plan): MemoryFile[] {
  const tools = memoryTools(files);

  writeLog(tools, 'scratch/notes-to-self.md', planHandoffLine(plan));

  return tools.state.files;
}

/**
 * Write the review's patterns into the pattern file.
 *
 * The patterns are the point of the review, so they are not lost to a full
 * file. The near-duplicates go first — the same merge the file uses for its
 * own lines — and if that is still too much, the list is cut down to the
 * patterns that came first.
 */
function writePatterns(tools: MemoryTools, patterns: string[]): boolean {
  const body = (lines: string[]) =>
    ['## patterns', '', ...lines.map((pattern) => `- ${sanitizeText(pattern)}`)].join('\n');

  if (tools.patchMemory('user/patterns.md', 'patterns', body(patterns)).ok) return true;

  const merged = mergeNearDuplicates(
    patterns
      .map((pattern) => parsePatternLine(pattern))
      .filter((entry): entry is { dates: string[]; text: string } => Boolean(entry)),
  ).map((entry) => entry.text);
  if (tools.patchMemory('user/patterns.md', 'patterns', body(merged)).ok) return true;

  // Still too big. The patterns that came first are the ones that stay.
  const kept = merged.slice(0, 20);
  return tools.patchMemory('user/patterns.md', 'patterns', body(kept)).ok;
}

/**
 * The titles and the class the user has earned.
 *
 * plan.md 12.2 — the classes and titles belong in the world bible. The file
 * was seeded and never written, so the planner read an empty page every
 * night.
 *
 * The list is cumulative: a title earned in March is still true in December,
 * so the section is rewritten with the whole list the world holds, never
 * with a handful of new ones.
 *
 * The world owns the list and this is the only writer of it: a title can
 * come from the Awakening, from a weekly review or from a set the user
 * finished, and the file says the same thing in every case.
 */
export function journalTitles(
  files: MemoryFile[],
  titles: Array<{ name: string; description: string }>,
  classEntry?: { name: string; description: string },
): MemoryFile[] {
  const tools = memoryTools(files);

  if (classEntry) {
    writeSection(tools, 'world/classes-titles.md', 'classes', [
      `${sanitizeText(classEntry.name)}: ${sanitizeText(classEntry.description)}`,
    ]);
  }
  if (titles.length > 0) {
    writeSection(
      tools,
      'world/classes-titles.md',
      'titles',
      titles.map(
        (title) => `${sanitizeText(title.name)}: ${sanitizeText(title.description)}`,
      ),
    );
  }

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
  const tools = memoryTools(files);

  if (review.patterns && review.patterns.length > 0) {
    writePatterns(tools, review.patterns);
  }
  // The logs are written the way the day writes them: the log is trimmed
  // first when it is full, so the review's record is never the line that
  // gets dropped.
  if (review.summary) {
    writeLog(tools, 'ops/decisions-log.md', `- review: ${sanitizeText(review.summary)}`);
  }
  if (review.handoff) {
    writeLog(tools, 'scratch/notes-to-self.md', `- review: ${sanitizeText(review.handoff)}`);
  }

  return tools.state.files;
}
