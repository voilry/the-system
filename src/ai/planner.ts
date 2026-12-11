/**
 * THE SYSTEM — the planner.
 *
 * Source of truth: docs/plan.md 6.3 (the nightly planning flow) and 6.3b
 * (if the planning call fails), 18 (failure handling).
 *
 * Flow: digest built, pre-digest on device, planner reads, score the day,
 * update memory, draft the plan, validate, set wake triggers and log
 * decisions. Failures are bounced back with specific errors for a limited
 * number of retries, then a scaled-down version of the previous plan runs so
 * the world never goes dark.
 */

import type {
  DayDigest,
  FallbackReason,
  Plan,
  TokenSpend,
  UsageDigest,
  UserOverride,
  WeeklyReviewOutput,
} from '../engine/types';
import { calibrate } from '../engine/calibration';
import { USAGE_SIGNAL_RULES, PLAN_LIMITS } from '../engine/budgets';
import { completedSets } from '../engine/gates';
import { countNoun } from '../engine/copy';
import { similarDayLines, similarDays, type SimilarDay } from '../engine/similarDays';
import { flattenLine } from '../engine/sanitize';
import { WeeklyReviewSchema } from '../engine/reviewSchema';
import { scaleDownPlan, validatePlan, type ValidationContext } from '../engine/validator';
import {
  addSpend,
  canAfford,
  estimateCallTokens,
  NO_SPEND,
  spendOf,
  spendLedger,
  tokenLedger,
} from '../engine/tokens';
import {
  consecutiveNonRestDays,
  profileBaseline,
  profileGoals,
  profileReading,
  profileSchedule,
  type WorldState,
} from '../engine/world';
import { generateMap, renderSnapshot } from '../memory/map';
import { MemorySearch, type MemorySnippet } from '../memory/search';
import type { MemoryFile } from '../memory/files';
import { recentAnswers } from '../engine/questions';
import { AIError, completePlan, completeStructured, extractJson, type CompletionResult } from './client';
import { weeklyReviewShape } from './shapes';
import type { ProviderSettings } from '../domain/settings';
import { isTransientStatus } from './providerCompat';
import { systemPromptFor } from './prompts/frozen';
import { nightlyPlanningPrompt, weeklyReviewPrompt } from './prompts/tasks';

export const MAX_PLAN_RETRIES = 2;

/**
 * How many times a call that never arrived is tried.
 *
 * A dropped connection is worth one more try, not three: the user is
 * waiting, and three dead calls are three dead minutes.
 */
const MAX_TRANSPORT_ATTEMPTS = 2;

/**
 * How many codex entries the prompt carries.
 *
 * The collection grows for months. The prompt only needs the recent wins,
 * and a prompt that grows without bound is a prompt that costs more and
 * says less.
 */
const CODEX_PROMPT_ENTRIES = 12;

/**
 * How many sets the prompt carries.
 *
 * plan.md 12.3 — the world bible holds "the stats, sets and rules the AI
 * invented, and why. This prevents renaming, forgetting and contradiction."
 * A set the user may still earn has to be there, because the plan may lean
 * on it and because a set the model renames is a contradiction. A set that
 * was finished months ago is history: the title it paid is already in the
 * world, and the model does not need its theme to write tomorrow's day.
 *
 * The unfinished sets come first, and the finished ones fill the rest of the
 * room. The sets used to go out in full, which meant the prompt grew by a
 * line every time the model named a new one, for months.
 */
const SET_PROMPT_ENTRIES = 12;

/**
 * How many lines of the model's own reading the prompt carries.
 *
 * The reading is the model's notes on the user: what works, what fails, what
 * to avoid, what it has noticed. The lines are written one at a time, over
 * months, so the list grows without bound. The recent ones are the ones the
 * day is written against — the last thing the model noticed is the thing it
 * is thinking with — and the rest is in the memory files, where the model
 * can read it when it matters.
 */
const READING_PROMPT_LINES = 8;

export interface PlannerInput {
  state: WorldState;
  settings: ProviderSettings;
  /** The date being planned, "YYYY-MM-DD". */
  date: string;
  /**
   * plan.md 6.2 — the days this call covers. One or two, according to the
   * user's plan length setting.
   */
  dates?: string[];
  daysMissed: number;
  /** The digest of the day that was just closed. */
  digest?: DayDigest;
  /** Memory files, used for the map and the pre-digest retrieval. */
  memory?: { files: MemoryFile[] };
  /**
   * plan.md 6.4 — a mid-day wake. The day is being rewritten, not written
   * for the first time.
   */
  rewrite?: boolean;
  /**
   * The day being rewritten has not opened yet.
   *
   * The user set an override before the day went live. The day is still
   * waiting in the book, so the rewrite is the whole day: nothing has been
   * started and nothing has been cleared.
   */
  rewriteWholeDay?: boolean;
  /**
   * The user's override for the day being written, if one is on.
   *
   * plan.md 14.2 — an override lasts until the day it was set on closes, so
   * it shapes that day and not the day after it. The caller decides which
   * day the override belongs to: the planner is given the date it is writing
   * and the rules that go with it, so it never has to read the clock itself
   * to work out what day it is.
   */
  override?: UserOverride;
  /**
   * Why the day is being rewritten.
   *
   * The reason is the whole point of the wake: the user is ill, the schedule
   * moved, the plan itself asked for it. A rewrite without a reason is a
   * rewrite the model has to guess at.
   */
  rewriteReason?: string;
  /**
   * What the last plan was warned about.
   *
   * The validator's warnings do not block a day, so they would never reach
   * the model on their own. They are carried into the next call, where they
   * are the first thing the prompt asks the model to put right.
   */
  notes?: string[];
  /**
   * The clock, epoch ms.
   *
   * The token budget belongs to a day and to a month, so the planner has to
   * know which day it is. The caller owns the clock — the app, not the
   * planner — and the planner never reads one itself.
   */
  now?: number;
  signal?: AbortSignal;
}

export interface PlannerResult {
  ok: boolean;
  /** The first day of the plan. */
  plan?: Plan;
  /** Every day the call produced, in order. */
  plans?: Plan[];
  issues: string[];
  /**
   * What the validator warned about in the plan that was accepted.
   *
   * A warning does not block the day, but it is not thrown away either: the
   * next plan is written with these notes in front of the model, so the
   * thing the code noticed is the thing the model is asked to fix.
   */
  notes?: string[];
  error?: string;
  usedFallback: boolean;
  /**
   * The call was cancelled by the app.
   *
   * A cancelled call is not a failed plan. The day stays as it is: no
   * fallback, no starter plan, nothing written over what the user already
   * has.
   */
  cancelled?: boolean;
  usage?: CompletionResult['usage'];
  /**
   * What the session cost.
   *
   * plan.md 14.3 — the token budget. The session may have made more than one
   * call, and the budget counts all of them.
   */
  spent?: TokenSpend;
  /**
   * The budget said no.
   *
   * plan.md 14.3: "When a budget is spent, tool calls fail with a clear
   * message and the AI adapts." The message is here, and the day falls back
   * to the plan the world already has.
   */
  budgetRefused?: string;
  /**
   * Why the night did not write the day.
   *
   * The three reasons are the three ways a night fails: the model could not
   * be reached, the answer did not fit the day, and the budget would not pay
   * for the call. The planner is the one that knows which one it was, so it
   * says so here and the day says it on the screen.
   */
  reason?: FallbackReason;
  attempts: number;
}

/**
 * Is this failure worth another call?
 *
 * plan.md 18 — "Planning call fails or returns garbage: retry with specific
 * validation errors a limited number of times, then run a scaled-down
 * version of the previous plan."
 *
 * A busy provider, a broken gateway and a dropped connection are worth
 * another call: they are the failures that come and go. A refused key and a
 * model that does not exist are the same answer twice, and the night should
 * not spend three waits to learn that.
 */
function isWorthRetrying(error: unknown): boolean {
  if (error instanceof AIError) {
    // A timeout has no status: the provider never answered, and the next
    // call may find it awake.
    if (error.status === undefined) return true;
    return isTransientStatus(error.status);
  }
  // A network error that is not an AIError: the connection failed.
  return true;
}

/**
 * How many identity votes the prompt carries.
 *
 * The file holds every vote the user has cast. The prompt needs the recent
 * ones — the story so far — and not the whole history: a prompt that grows
 * without bound costs more and says less.
 */
const IDENTITY_PROMPT_LINES = 12;

/**
 * The votes the user has cast.
 *
 * plan.md 11 — every action is a vote for who the user is becoming. The
 * cleared quests write their vote into `user/identity.md`, one line each,
 * and the prompt carries the recent ones: the model writes a vote for every
 * quest it plans, and it writes them in the same story when it can see how
 * the story went.
 */
export function identityVotes(files: MemoryFile[]): string[] {
  const file = files.find((entry) => entry.path === 'user/identity.md');
  if (!file) return [];
  return file.body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('- '))
    .slice(-IDENTITY_PROMPT_LINES)
    .map((line) => line.slice(2).trim())
    .filter((line) => line.length > 0);
}

/**
 * The notes to self, and how many of them the prompt carries.
 *
 * plan.md 12.3: "Every run ends with a line or two in notes to self, so the
 * next run starts with context without rereading history." The file is
 * small and the lines are short, so the recent ones are enough.
 */
const HANDOFF_PROMPT_LINES = 12;

/**
 * The handoff the last runs left behind.
 *
 * The lines are read in order, oldest first, so the prompt reads like the
 * story it is: what the last day was, what the last night planned.
 */
export function handoffNotes(files: MemoryFile[], limit = HANDOFF_PROMPT_LINES): string[] {
  const file = files.find((entry) => entry.path === 'scratch/notes-to-self.md');
  if (!file) return [];
  return file.body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('- '))
    .slice(-Math.max(1, limit))
    .map((line) => line.slice(2).trim())
    .filter((line) => line.length > 0);
}

/**
 * The retrieval the pre-digest uses.
 *
 * One instance, so the index is built once and reused while the files do
 * not change. The rule itself lives in `MemorySearch`: the tool the AI calls
 * and the pre-digest the planner runs draw from the same pool, with the
 * same word gate and the same floor.
 */
const retrieval = new MemorySearch();

/**
 * Pre-digest (plan.md 6.3 step 2). On-device helpers tag free text and
 * retrieve the few most relevant past notes. No network, no model.
 *
 * The retrieval returns snippets, not files: plan.md 17.1 calls it "the
 * biggest token saver", and a whole file handed over for one line of it is
 * the opposite of that.
 */
export function preDigest(
  files: MemoryFile[],
  digest: DayDigest | undefined,
  topK = 5,
): { tags: string[]; notes: MemorySnippet[] } {
  const freeText = [digest?.debrief?.note, digest?.label, digest?.focus]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .join(' ');

  const tags = tagFreeText(freeText);
  // The mood the user tapped is a controlled vocabulary, so it is mapped
  // rather than matched. A word the user chose on purpose is a signal, and
  // the tags are where the code's own reading of the day lives.
  const mood = moodTag(digest?.debrief?.mood);
  if (mood && !tags.includes(mood)) tags.push(mood);
  // plan.md 6.3 step 2 — the usage patterns are tagged too, against the
  // same thresholds the signals use. The numbers are code's, so the tag and
  // the signal cannot disagree about what counts as heavy scrolling.
  for (const tag of usageTags(digest?.usage)) {
    if (!tags.includes(tag)) tags.push(tag);
  }

  const query = freeText || (digest ? `${digest.dayType} ${digest.focus}` : '');
  const notes = query ? retrieval.search(files, query, topK) : [];

  return { tags, notes };
}

/**
 * The tags the usage of the day carries.
 *
 * plan.md 6.3 step 2 names "38 min social scroll" as a thing the pre-digest
 * tags. The thresholds are the ones the signals use, so the tag and the
 * signal are the same reading of the same number.
 */
export function usageTags(usage: UsageDigest | undefined): string[] {
  if (!usage || !usage.granted) return [];
  const tags: string[] = [];
  if (usage.socialMinutes >= USAGE_SIGNAL_RULES.scrollMinutes) tags.push('heavy-scrolling');
  if (usage.longestIdleMinutes >= USAGE_SIGNAL_RULES.idleMinutes) tags.push('idle');
  return tags;
}

const TAG_RULES: Array<{ tag: string; patterns: RegExp }> = [
  { tag: 'injury', patterns: /\b(knee|ankle|shoulder|wrist|back|hip|pain|ache|hurt|injury|injured|sore)\b/i },
  { tag: 'low-energy', patterns: /\b(tired|exhausted|sleepy|no energy|drained|burnt out)\b/i },
  { tag: 'stress', patterns: /\b(stressed|anxious|overwhelmed|deadline|exam|panic)\b/i },
  { tag: 'illness', patterns: /\b(sick|fever|cold|flu|nauseous|migraine)\b/i },
  { tag: 'positive-mood', patterns: /\b(great|good|strong|proud|happy|calm)\b/i },
  { tag: 'busy', patterns: /\b(busy|travell?ing|work trip|family|deadline|packed)\b/i },
];

/** Tag free text offline so contingency rules can react with no network. */
export function tagFreeText(text: string): string[] {
  if (!text.trim()) return [];
  const tags: string[] = [];
  for (const rule of TAG_RULES) {
    if (rule.patterns.test(text)) tags.push(rule.tag);
  }
  return tags;
}

/**
 * The mood chips, and what they mean.
 *
 * The chips are a closed set, so the mapping is written down rather than
 * guessed at by a pattern: a pattern would read "sharp pain" as a good mood.
 * The four words are the four answers the Complete Day screen offers, and
 * the tags are the ones the rest of the app already understands.
 */
const MOOD_TAGS: Record<string, string> = {
  sharp: 'positive-mood',
  good: 'positive-mood',
  flat: 'low-energy',
  heavy: 'low-energy',
};

/** The tag a tapped mood carries, if it is one the app knows. */
export function moodTag(mood: string | undefined): string | undefined {
  if (!mood) return undefined;
  return MOOD_TAGS[mood.trim().toLowerCase()];
}

function buildValidationContext(
  state: WorldState,
  digest: DayDigest | undefined,
  override: WorldState['settings']['override'],
): ValidationContext {
  const recentQuestTexts = state.history
    .flatMap((entry) => entry.quests.map((quest) => quest.title))
    .slice(-30);

  // plan.md 17 — the dungeon is checked against the recent ones too.
  const recentDungeons = state.history
    .flatMap((entry) =>
      entry.dungeons.map((dungeon) => ({ name: dungeon.name, theme: dungeon.theme ?? '' })),
    )
    .slice(-14);

  const recentReplyTexts = Object.values(state.lastPlan?.replyLines ?? {})
    .flatMap((set) => Object.values(set))
    .slice(-30);

  const injuryReported = tagFreeText(
    [digest?.debrief?.note, ...profileReading(state.profile).observations].filter(Boolean).join(' '),
  ).includes('injury');

  return {
    mode: state.profile.mode,
    recentQuestTexts,
    recentDungeons,
    recentReplyTexts,
    injuryReported,
    consecutiveNonRestDays: consecutiveNonRestDays(state),
    sharedUsage: state.settings.sharedUsage,
    sharedHealth: state.settings.sharedHealth,
    override,
    // plan.md 7.2 — the dungeon is ranked where the user stands.
    userRank: state.economy.rank,
    // design.md 16.10 — the copy rules know whose voice they are judging.
    persona: state.profile.persona,
  };
}

/**
 * The model may answer with one plan, with a list of plans, or with a
 * wrapper object. All three shapes are read the same way.
 */
export function planCandidates(parsed: unknown): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    const plans = (parsed as { plans?: unknown }).plans;
    if (Array.isArray(plans)) return plans;
  }
  return [parsed];
}

/**
 * The date a candidate claims, before it is validated.
 *
 * The plan book is keyed by date, so a plan for a day nobody asked for is a
 * day the world never agreed to live. The date is read here so the right
 * candidate can be found for each day of the request.
 */
export function candidateDate(candidate: unknown): string | undefined {
  if (!candidate || typeof candidate !== 'object') return undefined;
  const date = (candidate as { date?: unknown }).date;
  return typeof date === 'string' ? date : undefined;
}

/**
 * The user message of the nightly call.
 *
 * It is built from parts, and the parts are the things the plan is written
 * from: the map of the memory, the state, the digest of the day that closed,
 * what the device worked out on its own, the profile, what the user said,
 * what the user has won, and the task.
 *
 * It is a pure function so the prompt can be read in a test. A prompt that
 * cannot be read cannot be checked.
 *
 * The retry is a shorter message. A retry answers "these are the errors in
 * the plan you just wrote", and none of the errors are about the memory map,
 * the identity votes or the collection: they are about the shape of the day.
 * So the retry carries the parts that shape a day and leaves the rest out,
 * which is the difference between paying for the whole world twice and
 * paying for the day twice.
 */
export interface PlanningPromptParts {
  map: string;
  snapshot: string;
  digest?: DayDigest;
  pre: { tags: string[]; notes: MemorySnippet[] };
  /**
   * plan.md 12.3 — the handoff the last runs left behind.
   *
   * The notes to self are what the next run starts from, so they are in the
   * prompt on their own: a run that read its own history would cost the
   * same tokens the handoff exists to save.
   */
  handoff: string[];
  /**
   * plan.md 6.3 step 2 and 17.6 — the past days that look like this one.
   *
   * The days that resemble the day that closed are the evidence about what
   * this user does on a day like this one, and they are worth more to the
   * planner than the average of the last fortnight.
   */
  similar: SimilarDay[];
  profile: ModelProfile;
  /**
   * plan.md 6.3 step 5 and 7.5 — the stats the System invented for this user.
   *
   * The stats are the visible record of the user's progress, and the plan is
   * written from what the System knows about the user. A day written without
   * them is a day written without the progress that came before it.
   */
  stats: Array<{ name: string; value: number; evidence: string; delta: number }>;
  answers: Array<{ date: string; prompt: string; answer: string; reason: string }>;
  codex: Array<{ setId: string; name: string; rarity: string; description: string }>;
  /**
   * plan.md 12.3 — the world bible.
   *
   * "The stats, sets and rules the AI invented, and why. This prevents
   * renaming, forgetting and contradiction." A set the System named is a set
   * the next night has to know: its name, its theme, how many entries it
   * holds and what it pays when it is finished.
   */
  sets: Array<{ id: string; name: string; theme: string; size: number; completionReward: string }>;
  /**
   * The names of the sets that were not detailed.
   *
   * The prompt carries the sets that still matter in full and the rest by
   * name. A model that was shown a set's name does not invent a second set
   * with the same name.
   */
  setNames?: string[];
  /**
   * plan.md 11 — the votes the user has cast.
   *
   * Every quest carries an identity vote, and the cleared ones are written
   * down. The model reads them so the votes it writes continue the same
   * story instead of starting a new one every night.
   */
  identity: string[];
  /** What the last plan was warned about. */
  notes?: string[];
  task: string;
}

/**
 * The profile the model reads.
 *
 * The world holds the app's bookkeeping as well as the user's own words: the
 * id, the moments it was created and distilled, the mode lock, the flag that
 * says the Awakening is over. None of it means anything to a model that
 * writes a day, and all of it was going out with every night — twice over
 * for the persona and the mode, which the prompt already carries. The prompt
 * carries the profile the model reads and nothing else.
 */
export interface ModelProfile {
  letter: string;
  goals: string[];
  baseline: string;
  schedule: string;
  failures: string;
  constraints: string[];
  works: string[];
  fails: string[];
  avoid: string[];
  observations: string[];
  needsMap: WorldState['profile']['needsMap'];
}

/** The profile, as the model reads it. */
export function profileForModel(profile: WorldState['profile']): ModelProfile {
  const reading = profileReading(profile);
  /**
   * The reading is written one line at a time, for months.
   *
   * The recent lines are the ones the day is written against — the last
   * thing the model noticed is the thing it is thinking with — and the rest
   * is in the memory files, where it can be read when it matters.
   */
  const recent = (lines: string[]): string[] => lines.slice(-READING_PROMPT_LINES);
  return {
    letter: profile.letter,
    goals: profileGoals(profile),
    baseline: profileBaseline(profile),
    schedule: profileSchedule(profile),
    failures: profile.failures,
    constraints: recent(reading.constraints),
    works: recent(reading.works),
    fails: recent(reading.fails),
    avoid: recent(reading.avoid),
    observations: recent(reading.observations),
    needsMap: profile.needsMap,
  };
}

/**
 * The sets the prompt carries.
 *
 * plan.md 12.3 — the world bible prevents "renaming, forgetting and
 * contradiction". A set the user may still earn is carried in full, because
 * the plan may lean on it and because a set the model renames is a
 * contradiction. A set that was finished is carried by name only: the title
 * it paid is already in the world, and the model does not need its theme to
 * write tomorrow's day.
 *
 * The sets used to go out in full, which meant the prompt grew by a line
 * every time the model named a new one, for months, and the night grew more
 * expensive without the user ever knowing.
 */
export function setsForPrompt(
  sets: Array<{ id: string; name: string; theme: string; size: number; completionReward: string }>,
  finished: string[],
): {
  detailed: Array<{ id: string; name: string; theme: string; size: number; completionReward: string }>;
  names: string[];
} {
  const done = new Set(finished);
  const open = sets.filter((set) => !done.has(set.id));
  const closed = sets.filter((set) => done.has(set.id));
  const detailed = open.slice(-SET_PROMPT_ENTRIES);
  const room = Math.max(0, SET_PROMPT_ENTRIES - detailed.length);
  // `slice(-0)` is `slice(0)`, which is the whole list. A room of zero has
  // to be caught before the slice, or every finished set comes back.
  const named = room > 0 ? closed.slice(-room) : [];
  // The names of the sets that were not detailed, so the model does not
  // rename a set it was not shown.
  const shown = new Set([...detailed, ...named].map((set) => set.id));
  const names = sets
    .filter((set) => !shown.has(set.id))
    .map((set) => set.name)
    .filter((name) => name.trim().length > 0)
    .slice(-SET_PROMPT_ENTRIES * 3);
  return { detailed: [...detailed, ...named], names };
}

/**
 * The user message of the nightly call.
 *
 * `retry` asks for the shorter message. A retry answers "these are the
 * errors in the plan you just wrote", and none of the errors are about the
 * memory map, the identity votes, the collection or the world bible: they
 * are about the shape of the day. So the retry carries the parts that shape
 * a day — the state, the digest, the profile, the stats, the answers, the
 * notes and the task — and leaves the rest out.
 *
 * That is the difference between paying for the whole world twice and paying
 * for the day twice, and it is the difference plan.md 16.2 is about.
 */
export function buildPlanningUserPrompt(
  parts: PlanningPromptParts,
  options?: { retry?: boolean },
): string {
  const retry = options?.retry === true;
  return [
    ...(retry
      ? []
      : [
          '# Map',
          parts.map || '(no memory files yet)',
          '',
        ]),
    '# State snapshot',
    parts.snapshot,
    '',
    '# Digest of the day that closed',
    parts.digest ? JSON.stringify(parts.digest, null, 2) : '(none, this is the first plan)',
    ...(parts.pre.tags.length > 0 ? ['', '# On-device tags', parts.pre.tags.join(', ')] : []),
    ...(!retry && parts.pre.notes.length > 0
      ? [
          '',
          '# Relevant past notes',
          ...parts.pre.notes.map((note) => `- ${note.path} > ${note.section}: ${note.text}`),
        ]
      : []),
    // plan.md 12.3 — the handoff. What the last runs left behind, so this
    // run starts from that instead of from the whole history.
    ...(!retry && parts.handoff.length > 0
      ? [
          '',
          '# Handoff from the last runs',
          'What the previous runs left for you. Continue from here.',
          ...parts.handoff.map((line) => `- ${line}`),
        ]
      : []),
    // plan.md 6.3 step 2 and 17.6 — the days that look like the one that
    // closed. They are the evidence about what this user does on a day like
    // this one.
    ...(!retry && parts.similar.length > 0
      ? [
          '',
          '# Days like this one',
          'Past days that looked like the one that closed. What came of them is evidence.',
          ...similarDayLines(parts.similar),
        ]
      : []),
    '',
    '# Profile',
    JSON.stringify(parts.profile, null, 2),
    // plan.md 7.5 — the stats are the progress the user can see, and each one
    // declares the evidence that moves it. The plan is written from them.
    ...(parts.stats.length > 0
      ? [
          '',
          '# Stats',
          ...parts.stats.map(
            (stat) =>
              `- ${stat.name}: ${stat.value}${stat.delta ? ` (${stat.delta > 0 ? '+' : ''}${stat.delta})` : ''} — ${stat.evidence}`,
          ),
        ]
      : []),
    // plan.md 7.4 — the answer the user gave is stored, and it feeds the
    // plan. These are the lines the question cards produced.
    ...(parts.answers.length > 0
      ? [
          '',
          '# Answers the user gave',
          ...parts.answers.map(
            (note) => `- ${note.date} · ${note.prompt} → ${note.answer} (${note.reason})`,
          ),
        ]
      : []),
    // plan.md 11 — the votes the user has cast. The day is written against
    // the person these votes are making.
    ...(!retry && parts.identity.length > 0
      ? [
          '',
          '# Who the user is becoming',
          'The votes their cleared quests cast. Keep writing in this direction.',
          ...parts.identity.map((line) => `- ${line}`),
        ]
      : []),
    // plan.md 9.4 — the codex is the user's collection. The plan may lean
    // on what the user has already won, so the model is told what it is.
    ...(!retry && parts.codex.length > 0
      ? [
          '',
          '# What the user has won',
          ...parts.codex
            .slice(-CODEX_PROMPT_ENTRIES)
            .map((entry) => `- ${entry.setId} · ${entry.name} · ${entry.rarity} — ${entry.description}`),
        ]
      : []),
    // plan.md 12.3 — the sets the System invented are in the world bible, so
    // a later night cannot rename one or contradict its own rules.
    //
    // The completion reward is the line the finished set's title carries.
    // The title itself is code's, so the reward has to be a line the title
    // can say and not a sentence about a title that does not exist yet.
    ...(!retry && parts.sets.length > 0
      ? [
          '',
          '# The sets',
          ...parts.sets.map(
            (set) =>
              `- ${set.name} (${set.id}) · ${set.size} entries · ${set.theme} · grants the title: ${set.completionReward}`,
          ),
        ]
      : []),
    // The sets that were not detailed, by name. A model that was shown a
    // name does not invent a second set with the same name.
    ...(!retry && (parts.setNames?.length ?? 0) > 0
      ? [
          '',
          '# Other sets that exist',
          'These exist already. Do not rename them and do not make another one with the same name.',
          (parts.setNames ?? []).join(' · '),
        ]
      : []),
    // The warnings the validator raised on the last plan. They did not stop
    // the day, but they are the code's opinion of the last plan and the next
    // one is written with them in view.
    ...(parts.notes && parts.notes.length > 0
      ? [
          '',
          '# Notes on the last plan',
          'Code noticed these last night. They did not stop the day, but the next plan should not have them.',
          ...parts.notes.map((note) => `- ${note}`),
        ]
      : []),
    '',
    '# Task',
    parts.task,
  ].join('\n');
}

/**
 * Run the nightly planning call. Returns a validated plan or the scaled-down
 * fallback.
 */
export async function planNextDay(input: PlannerInput): Promise<PlannerResult> {
  const { state, settings, date, daysMissed } = input;
  /**
   * The override belongs to the day it was set on.
   *
   * It lasts until that day closes, so it shapes the day the user is living:
   * a mid-day rewrite, or the plan for today. A request for a later day is
   * written without it, because tomorrow is a new day and the override is
   * about to be cleared. A two-day request that starts today carries the
   * override for the first day only: the second day is a normal day, and it
   * is judged by the normal rules.
   */
  const override = input.override;
  const context = buildValidationContext(state, input.digest, override);
  // plan.md 15 — every call starts from the frozen prompt and the persona
  // guide, assembled in one place so the three calls cannot drift apart.
  const system = systemPromptFor(state.profile.persona);
  // plan.md 6.2 — one or two days per plan.
  const dates = input.dates && input.dates.length > 0 ? input.dates : [date];
  // The clock the whole call is judged by. The snapshot says what time it
  // is, the ledger says what day it is, and both say the same day.
  const clock = new Date(input.now ?? Date.now());

  const map = input.memory ? generateMap(input.memory.files).rendered : '';
  const snapshot = renderSnapshot({
    level: state.economy.level,
    rank: state.economy.rank,
    streak: state.economy.streak,
    activeQuests: Object.values(state.questRuntimes).filter(
      (runtime) => runtime.state === 'accepted' || runtime.state === 'in-progress',
    ).length,
    whyThisRun: daysMissed > 0 ? `${countNoun(daysMissed, 'day')} missed` : 'daily plan',
    time: clock.toISOString(),
    ...(state.settings.override ? { override: state.settings.override } : {}),
  });

  const pre = preDigest(input.memory?.files ?? [], input.digest);
  const handoff = handoffNotes(input.memory?.files ?? []);
  // plan.md 6.3 step 2 — the days that look like the one that closed. The
  // day being planned is not known yet, so the last day is what the planner
  // knows the shape of.
  const similar = similarDays(state.history, input.digest ?? state.history[state.history.length - 1]);
  const recentTitles = state.history.flatMap((entry) => entry.quests.map((quest) => quest.title));
  // The dungeons that ran recently. The anti-repetition rejects a repeat,
  // so the model is told which ones those are.
  const recentDungeonNames = state.history.flatMap((entry) => entry.dungeons.map((dungeon) => dungeon.name));
  // plan.md 7.4 — the answers the user gave to the question cards.
  const answers = recentAnswers(state);

  // plan.md 10.5 — the model scores itself against the days that closed.
  // The verdict goes into the prompt, so the next day is written against the
  // evidence and not against the last guess.
  const calibration = calibrate(state.history, state.profile.mode);

  const task = nightlyPlanningPrompt({
    date,
    mode: state.profile.mode,
    persona: state.profile.persona,
    ...(state.profile.needsMap.length > 0
      ? { focusNeed: state.profile.needsMap.slice().sort((a, b) => b.weight - a.weight)[0]?.name }
      : {}),
    daysMissed,
    recentQuestTitles: recentTitles,
    ...(recentDungeonNames.length > 0 ? { recentDungeonNames } : {}),
    // The effort cap of a normal day. The prompt works out the smaller cap
    // of the day an override belongs to, so the two days of a two-day
    // answer are each told the number code will enforce for them.
    maxDailyEffortMinutes: PLAN_LIMITS.maxDailyEffortMinutes,
    ...(override ? { override, overrideDate: date } : {}),
    dates,
    ...(input.rewrite ? { rewrite: true } : {}),
    ...(input.rewrite && input.rewriteWholeDay ? { rewriteWholeDay: true } : {}),
    ...(input.rewrite && input.rewriteReason ? { rewriteReason: input.rewriteReason } : {}),
    ...(calibration ? { calibration: calibration.line } : {}),
    phase: state.profile.worldPhase,
    // plan.md 7.2 — the dungeon is ranked where the user stands.
    userRank: state.economy.rank,
    // plan.md 16.4 — the signals the user shares decide which verification
    // methods the day may use.
    sharedUsage: state.settings.sharedUsage,
    sharedHealth: state.settings.sharedHealth,
  });

  const parts: PlanningPromptParts = {
    map,
    snapshot,
    ...(input.digest ? { digest: input.digest } : {}),
    pre,
    handoff,
    similar,
    profile: profileForModel(state.profile),
    stats: state.stats.map((stat) => ({
      name: stat.name,
      value: stat.value,
      evidence: stat.evidence,
      delta: stat.delta,
    })),
    answers,
    identity: identityVotes(input.memory?.files ?? []),
    codex: state.codex,
    ...(() => {
      const chosen = setsForPrompt(
        state.codexSets.map((set) => ({
          id: set.id,
          name: set.name,
          theme: set.theme,
          size: set.size,
          completionReward: set.completionReward,
        })),
        completedSets(state.codex, state.gatePool, state.codexSets),
      );
      return { sets: chosen.detailed, setNames: chosen.names };
    })(),
    ...(input.notes && input.notes.length > 0 ? { notes: input.notes } : {}),
    task,
  };

  const user = buildPlanningUserPrompt(parts);
  // The retry is the shorter message, so it is built once and used for every
  // attempt after the first.
  const retryUser = buildPlanningUserPrompt(parts, { retry: true });

  const issues: string[] = [];
  const notes: string[] = [];
  let attempts = 0;
  let lastError: string | undefined;
  // The errors of the attempt before this one. They go back to the model so
  // the next answer fixes what the last one got wrong. Only the last
  // attempt: the errors before it were about a plan that no longer exists,
  // and asking the model to fix something it already fixed is noise.
  let carriedIssues: string[] = [];
  // How many calls have not arrived. The answer that never came is tried
  // again once, and then the night falls back to the previous day.
  let transportAttempts = 0;
  // plan.md 14.3 — the token budget. The ledger is the world's own record
  // of the spend, and the night spends against it as it goes.
  let ledger = tokenLedger(state, clock);
  // What the session has cost so far.
  let spent: TokenSpend = NO_SPEND;
  // The budget said no. The message is the reason the day falls back.
  let budgetRefused: string | undefined;

  while (attempts <= MAX_PLAN_RETRIES) {
    attempts += 1;
    // The errors of this attempt alone. They become the errors of the next
    // attempt, and they are the only ones that do.
    const attemptIssues: string[] = [];
    // The warnings of a plan that was thrown away are thrown away with it.
    // Only the plan that was accepted has something to say about the next
    // night.
    const attemptNotes: string[] = [];
    const note = (message: string) => {
      /**
       * A note is one line.
       *
       * The notes are the app's words about the model's answer, and they are
       * rendered as a list in the next prompt. A note that carries a line
       * break becomes two list items, and a note that carries a heading
       * becomes a section of the prompt the model was never given. So the
       * note is flattened here, once, whatever it was built from.
       */
      const line = flattenLine(message);
      attemptIssues.push(line);
      issues.push(line);
    };
    const retry =
      carriedIssues.length > 0
        ? `\n\n# Validation errors from your previous attempt\n${carriedIssues
            .map((issue) => `- ${issue}`)
            .join('\n')}\n\nFix these and return the full plan again.`
        : '';
    /**
     * The budget, asked before the call.
     *
     * plan.md 14.3 — the token budget is code's, and a call that does not fit
     * is not made. The estimate is the size of the request that is about to
     * go out, so the first attempt is judged on the full prompt and the
     * retries on the shorter one.
     */
    const request = attempts === 1 ? user : `${retryUser}${retry}`;
    const affordable = canAfford(
      ledger,
      estimateCallTokens(system, request, settings.maxTokens),
    );
    if (!affordable.ok) {
      budgetRefused = affordable.reason ?? 'The budget is spent';
      break;
    }
    let completion: CompletionResult;
    try {
      completion = await completePlan(
        settings,
        {
          system,
          messages: [
            {
              role: 'user',
              content: request,
            },
          ],
        },
        input.signal,
        dates.length,
      );
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      // A cancelled call is not a failed plan. The day is left exactly as it
      // is: no fallback, no starter plan.
      if (error instanceof AIError && error.cancelled) {
        return {
          ok: false,
          issues,
          error: lastError,
          usedFallback: false,
          cancelled: true,
          spent,
          attempts,
        };
      }
      // A refusal is the same refusal twice. A blip may not be.
      if (!isWorthRetrying(error)) break;
      transportAttempts += 1;
      if (transportAttempts >= MAX_TRANSPORT_ATTEMPTS) break;
      // The attempt is spent. The next one is the same call again, and the
      // budget is the same budget: the night never makes more calls than it
      // was allowed to.
      continue;
    }

    // The call is paid for. The spend goes on the ledger before the answer
    // is read, so a call that answered with nonsense still counts: the
    // provider charged for it either way.
    const callSpend = spendOf(
      completion.usage,
      estimateCallTokens(system, request, settings.maxTokens),
    );
    spent = addSpend(spent, callSpend);
    ledger = spendLedger(ledger, callSpend);

    let parsed: unknown;
    try {
      parsed = extractJson(completion.text);
    } catch (error) {
      note(error instanceof Error ? error.message : 'Unparseable response');
      carriedIssues = attemptIssues;
      continue;
    }

    // The answer is one plan, or a list of them when the plan is two days
    // long. Both shapes are read the same way.
    const candidates = planCandidates(parsed);
    const validated: Plan[] = [];
    let failed = false;
    // The dungeons the days of this call already carry. The second day of a
    // two-day plan is written against the first one, so the anti-repetition
    // sees them too.
    const writtenDungeons: Array<{ name: string; theme?: string }> = [];

    for (const expectedDate of dates) {
      // The plan for the day that was asked for. A candidate for another day
      // is ignored: the plan book is keyed by date, and a day nobody asked
      // for is a day the world never agreed to live.
      const matching = candidates.find((entry) => candidateDate(entry) === expectedDate);
      // A single answer is taken as it is, so a model that writes the wrong
      // date is told what is wrong with it.
      const candidate = matching ?? (candidates.length === 1 ? candidates[0] : undefined);
      if (!candidate) {
        failed = true;
        note(`date: there is no plan for ${expectedDate}`);
        continue;
      }
      // The day the candidate claims is read before the candidate is judged.
      // A plan written for another day is told so first: that is the root of
      // the problem, and the rules of this day would only bury it.
      const claimed = candidateDate(candidate);
      if (claimed && claimed !== expectedDate) {
        failed = true;
        note(`date: the plan is for ${claimed}, not ${expectedDate}`);
        continue;
      }
      // The override belongs to the day it was set on. It lasts until that
      // day closes, so it shapes the day the user is living and not the day
      // that comes after it: the second day of a two-day answer is a normal
      // day, and it is judged by the normal rules. A normal second day under
      // a sick day's cap is refused, and the night loses its plan.
      const dayContext = expectedDate === date ? context : { ...context, override: undefined };
      const result = validatePlan(candidate, { ...dayContext, writtenDungeons });
      if (!result.ok || !result.plan) {
        failed = true;
        for (const issue of result.issues) {
          note(`${issue.path}: ${issue.message}`);
        }
        continue;
      }
      if (result.plan.date !== expectedDate) {
        failed = true;
        note(`date: the plan is for ${result.plan.date}, not ${expectedDate}`);
        continue;
      }
      // The warnings of a plan that was accepted. They do not block the day,
      // and they are not thrown away either.
      attemptNotes.push(
        ...result.issues
          .filter((issue) => issue.severity === 'warning')
          .map((issue) => flattenLine(`${issue.path}: ${issue.message}`)),
      );
      validated.push(result.plan);
      for (const dungeon of result.plan.dungeons) {
        writtenDungeons.push({ name: dungeon.name, theme: dungeon.theme });
      }
    }

    // The errors of this attempt are what the next answer has to fix.
    carriedIssues = attemptIssues;

    if (!failed && validated.length > 0) {
      notes.push(...attemptNotes);
      return {
        ok: true,
        plan: validated[0],
        plans: validated,
        issues: issues.map((issue) => `${issue}`),
        ...(notes.length > 0 ? { notes } : {}),
        usedFallback: false,
        usage: completion.usage,
        spent,
        attempts,
      };
    }
  }

  // plan.md 6.3b — a scaled-down version of the previous plan keeps the day running.
  // A rewrite has no fallback: if the model cannot rewrite the day, the day
  // simply stays as it is.
  if (state.lastPlan && !input.rewrite) {
    const fallback = scaleDownPlan(state.lastPlan, state.profile.mode, override);
    /**
     * The fallback is yesterday's day, made lighter.
     *
     * The anti-repetition is about the model's new content: the same dungeon
     * twice in a row is the failure the plan is written against. The
     * fallback repeats yesterday's day on purpose — it exists so the world
     * does not go dark — so it is checked against the rules that are about
     * the day's shape and not against the ones that are about novelty.
     */
    const validated = validatePlan(fallback, {
      ...context,
      recentQuestTexts: [],
      recentDungeons: [],
      writtenDungeons: [],
      recentReplyTexts: [],
    });
    if (validated.ok && validated.plan) {
      // The fallback covers the first day only. The second day is planned by
      // the next call, or by the starter plan.
      // The day says why it is a fallback. "The model could not be
      // reached" and "the budget was spent" are different facts, and a user
      // who knows which one it was can do something about it.
      const fallbackPlan = {
        ...validated.plan,
        date: dates[0] ?? date,
        fallback: true,
        fallbackReason: budgetRefused ? ('budget' as const) : ('invalid' as const),
      };
      return {
        ok: true,
        plan: fallbackPlan,
        plans: [fallbackPlan],
        issues,
        ...(validated.issues.some((issue) => issue.severity === 'warning')
          ? {
              notes: validated.issues
                .filter((issue) => issue.severity === 'warning')
                .map((issue) => flattenLine(`${issue.path}: ${issue.message}`)),
            }
          : {}),
        error: lastError,
        usedFallback: true,
        spent,
        ...(budgetRefused ? { budgetRefused } : {}),
        // The reason is known here and nowhere else: the budget said no, or
        // the answer did not fit the day.
        reason: budgetRefused ? ('budget' as const) : ('invalid' as const),
        attempts,
      };
    }
  }

  return {
    ok: false,
    issues,
    error: lastError ?? (budgetRefused ?? 'The plan could not be validated'),
    usedFallback: false,
    spent,
    ...(budgetRefused ? { budgetRefused } : {}),
    // Three ways a night fails, and the planner is the one that knows which
    // one it was: the budget said no, the call never came back, or the
    // answer did not fit the day.
    reason: budgetRefused
      ? ('budget' as const)
      : lastError
        ? ('unreachable' as const)
        : ('invalid' as const),
    attempts,
  };
}

export interface WeeklyReviewResult {
  ok: boolean;
  /**
   * What the review handed back.
   *
   * The shape is the one the schema owns, so the answer the app accepts and
   * the type the engine reads are the same thing. The review used to be
   * handed on as an untyped bag of fields and cast at the far end, which
   * hid every difference between the two.
   */
  output?: WeeklyReviewOutput;
  error?: string;
  /**
   * The model answered.
   *
   * A review the model answered is a review that ran, even if the answer
   * did not fit the shape. A review the model never heard of is a call that
   * failed, and a failed call must not consume the review.
   */
  reached?: boolean;
  /**
   * The days the review actually looked at.
   *
   * plan.md 14.2 — a plan moves to `reviewed` when the weekly review has
   * read it. The days are named here, where the digests were chosen, so
   * the world marks exactly the plans the model saw.
   */
  dates?: string[];
  /** What the review cost. plan.md 14.3 — the token budget. */
  spent?: TokenSpend;
  /**
   * The budget said no.
   *
   * The review stays due. A week that could not be afforded is a week the
   * review runs in later, not a week that is lost.
   */
  budgetRefused?: string;
}

/** Run the weekly review. A longer session that rewrites memory. */
export async function runWeeklyReview(input: {
  state: WorldState;
  settings: ProviderSettings;
  daysSinceReview: number;
  /** The memory files, so the review can compact and merge them. */
  memory?: Array<{ path: string; body: string }>;
  /** The clock, epoch ms. The budget belongs to a day and to a month. */
  now?: number;
  signal?: AbortSignal;
}): Promise<WeeklyReviewResult> {
  const system = systemPromptFor(input.state.profile.persona);
  // The digests of the days under review. The review is meant to look at
  // which quest types and timings worked, so it has to see them.
  const digests = input.state.history.slice(-7);
  // plan.md 10.5 — the review retunes the difficulty, and it cannot tune
  // what it cannot see. The verdict goes in with the evidence.
  const calibration = calibrate(digests, input.state.profile.mode);
  const user = weeklyReviewPrompt({
    mode: input.state.profile.mode,
    persona: input.state.profile.persona,
    daysSinceReview: input.daysSinceReview,
    digests,
    ...(input.memory ? { memory: input.memory } : {}),
    ...(calibration ? { calibration: calibration.line } : {}),
  });

  /**
   * The budget, asked before the call.
   *
   * The review is one call a week, and it is the largest one: it reads the
   * memory and the week's digests. It spends against the same budget as the
   * night, because a week that cannot be afforded is a week the review does
   * not happen in — and the review stays due, so it runs on a day that can.
   */
  const clock = new Date(input.now ?? Date.now());
  const affordable = canAfford(
    tokenLedger(input.state, clock),
    estimateCallTokens(system, user, input.settings.maxTokens),
  );
  if (!affordable.ok) {
    return {
      ok: false,
      error: affordable.reason ?? 'The budget is spent',
      budgetRefused: affordable.reason ?? 'The budget is spent',
    };
  }

  try {
    // The review is not a plan. It is asked for in its own shape, so a
    // provider that follows the schema answers with a review and not with
    // dungeons.
    const completion = await completeStructured(
      input.settings,
      { system, messages: [{ role: 'user', content: user }] },
      weeklyReviewShape(),
      input.signal,
    );
    const parsed = extractJson(completion.text);
    // plan.md 13 and 17 — code owns the limits. An answer that breaks them
    // is a failed review, not a broken world.
    const checked = WeeklyReviewSchema.safeParse(parsed);
    if (!checked.success) {
      return {
        ok: false,
        error: `The review did not fit its shape: ${checked.error.issues
          .slice(0, 3)
          .map((issue) => `${issue.path.join('.') || 'output'}: ${issue.message}`)
          .join('; ')}`,
        // The model answered. The review ran; the answer was wrong.
        reached: true,
        spent: spendOf(
          completion.usage,
          estimateCallTokens(system, user, input.settings.maxTokens),
        ),
      };
    }
    return {
      ok: true,
      output: checked.data,
      reached: true,
      dates: digests.map((digest) => digest.date),
      spent: spendOf(
        completion.usage,
        estimateCallTokens(system, user, input.settings.maxTokens),
      ),
    };
  } catch (error) {
    // The model was never reached, or it refused the request. The review is
    // still due.
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
