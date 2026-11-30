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

import type { DayDigest, Plan } from '../engine/types';
import { scaleDownPlan, validatePlan, type ValidationContext } from '../engine/validator';
import { consecutiveNonRestDays, type WorldState } from '../engine/world';
import { HashedEmbeddingModel, EmbeddingIndex } from '../memory/embeddings';
import { generateMap, renderSnapshot } from '../memory/map';
import { completePlan, extractJson, type CompletionResult, type ProviderSettings } from './client';
import { personaGuide } from './personas';
import { FROZEN_SYSTEM_PROMPT } from './prompts/frozen';
import { nightlyPlanningPrompt, weeklyReviewPrompt } from './prompts/tasks';

export const MAX_PLAN_RETRIES = 2;

export interface PlannerInput {
  state: WorldState;
  settings: ProviderSettings;
  /** The date being planned, "YYYY-MM-DD". */
  date: string;
  daysMissed: number;
  /** The digest of the day that was just closed. */
  digest?: DayDigest;
  /** Memory files, used for the map and the pre-digest retrieval. */
  memory?: { files: Parameters<typeof generateMap>[0]; notes: string[] };
  /** Past notes for retrieval, with their file paths. */
  pastNotes?: Array<{ path: string; text: string }>;
  signal?: AbortSignal;
}

export interface PlannerResult {
  ok: boolean;
  plan?: Plan;
  issues: string[];
  error?: string;
  usedFallback: boolean;
  usage?: CompletionResult['usage'];
  attempts: number;
}

/**
 * Pre-digest (plan.md 6.3 step 2). On-device helpers tag free text and
 * retrieve the few most relevant past notes. No network, no model.
 */
export function preDigest(
  notes: Array<{ path: string; text: string }>,
  digest: DayDigest | undefined,
  topK = 5,
): { tags: string[]; notes: Array<{ path: string; text: string }> } {
  const model = new HashedEmbeddingModel();
  const index = new EmbeddingIndex(model);
  for (const note of notes) index.add(note.path, model.embedSync(note.text));

  const freeText = [digest?.debrief?.note, digest?.label, digest?.focus]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .join(' ');

  const tags = tagFreeText(freeText);

  const query = freeText || (digest ? `${digest.dayType} ${digest.focus}` : '');
  const hits = query ? index.searchWithVector(model.embedSync(query), topK, 0.05) : [];

  return {
    tags,
    notes: hits
      .map((hit) => notes.find((note) => note.path === hit.id))
      .filter((note): note is { path: string; text: string } => Boolean(note)),
  };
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

function buildValidationContext(state: WorldState, digest?: DayDigest): ValidationContext {
  const recentQuestTexts = state.history
    .flatMap((entry) => entry.quests.map((quest) => quest.title))
    .slice(-30);

  const recentReplyTexts = Object.values(state.lastPlan?.replyLines ?? {})
    .flatMap((set) => Object.values(set))
    .slice(-30);

  const injuryReported = tagFreeText(
    [digest?.debrief?.note, ...state.profile.observations].filter(Boolean).join(' '),
  ).includes('injury');

  return {
    mode: state.profile.mode,
    recentQuestTexts,
    recentReplyTexts,
    injuryReported,
    consecutiveNonRestDays: consecutiveNonRestDays(state),
    sharedUsage: state.settings.sharedUsage,
    sharedHealth: state.settings.sharedHealth,
  };
}

/**
 * Run the nightly planning call. Returns a validated plan or the scaled-down
 * fallback.
 */
export async function planNextDay(input: PlannerInput): Promise<PlannerResult> {
  const { state, settings, date, daysMissed } = input;
  const context = buildValidationContext(state, input.digest);
  const guide = personaGuide(state.profile.persona);

  const map = input.memory ? generateMap(input.memory.files).rendered : '';
  const snapshot = renderSnapshot({
    level: state.economy.level,
    rank: state.economy.rank,
    streak: state.economy.streak,
    activeQuests: Object.values(state.questRuntimes).filter(
      (runtime) => runtime.state === 'accepted' || runtime.state === 'in-progress',
    ).length,
    whyThisRun: daysMissed > 0 ? `${daysMissed} days missed` : 'daily plan',
    time: new Date().toISOString(),
  });

  const pre = preDigest(input.pastNotes ?? [], input.digest);
  const recentTitles = state.history.flatMap((entry) => entry.quests.map((quest) => quest.title));

  const task = nightlyPlanningPrompt({
    date,
    mode: state.profile.mode,
    persona: state.profile.persona,
    ...(state.profile.needsMap.length > 0
      ? { focusNeed: state.profile.needsMap.slice().sort((a, b) => b.weight - a.weight)[0]?.name }
      : {}),
    daysMissed,
    recentQuestTitles: recentTitles,
    maxDailyEffortMinutes: 180,
  });

  const system = [
    FROZEN_SYSTEM_PROMPT,
    '',
    `# Persona style guide: ${guide.name}`,
    guide.voice,
    ...guide.rules.map((rule) => `- ${rule}`),
    '',
    'Examples of the voice:',
    ...guide.examples.map((example) => `- ${example}`),
  ].join('\n');

  const user = [
    '# Map',
    map || '(no memory files yet)',
    '',
    '# State snapshot',
    snapshot,
    '',
    '# Digest of the day that closed',
    input.digest ? JSON.stringify(input.digest, null, 2) : '(none, this is the first plan)',
    ...(pre.tags.length > 0 ? ['', '# On-device tags', pre.tags.join(', ')] : []),
    ...(pre.notes.length > 0
      ? ['', '# Relevant past notes', ...pre.notes.map((note) => `- ${note.path}: ${note.text}`)]
      : []),
    '',
    '# Profile',
    JSON.stringify(state.profile, null, 2),
    '',
    '# Task',
    task,
  ].join('\n');

  const issues: string[] = [];
  let attempts = 0;
  let lastError: string | undefined;

  while (attempts <= MAX_PLAN_RETRIES) {
    attempts += 1;
    let completion: CompletionResult;
    try {
      completion = await completePlan(
        settings,
        {
          system,
          messages: [
            {
              role: 'user',
              content:
                attempts === 1
                  ? user
                  : `${user}\n\n# Validation errors from your previous attempt\n${issues
                      .map((issue) => `- ${issue}`)
                      .join('\n')}\n\nFix these and return the full plan again.`,
            },
          ],
        },
        input.signal,
      );
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      break;
    }

    let parsed: unknown;
    try {
      parsed = extractJson(completion.text);
    } catch (error) {
      issues.push(error instanceof Error ? error.message : 'Unparseable response');
      continue;
    }

    const result = validatePlan(parsed, context);
    if (result.ok && result.plan) {
      return {
        ok: true,
        plan: result.plan,
        issues: result.issues.map((issue) => `${issue.path}: ${issue.message}`),
        usedFallback: false,
        usage: completion.usage,
        attempts,
      };
    }

    issues.push(...result.issues.map((issue) => `${issue.path}: ${issue.message}`));
  }

  // plan.md 6.3b — a scaled-down version of the previous plan keeps the day running.
  if (state.lastPlan) {
    const fallback = scaleDownPlan(state.lastPlan, state.profile.mode);
    const validated = validatePlan(fallback, context);
    if (validated.ok && validated.plan) {
      return {
        ok: true,
        plan: validated.plan,
        issues,
        error: lastError,
        usedFallback: true,
        attempts,
      };
    }
  }

  return {
    ok: false,
    issues,
    error: lastError ?? 'The plan could not be validated',
    usedFallback: false,
    attempts,
  };
}

export interface WeeklyReviewResult {
  ok: boolean;
  output?: Record<string, unknown>;
  error?: string;
}

/** Run the weekly review. A longer session that rewrites memory. */
export async function runWeeklyReview(input: {
  state: WorldState;
  settings: ProviderSettings;
  daysSinceReview: number;
  signal?: AbortSignal;
}): Promise<WeeklyReviewResult> {
  const guide = personaGuide(input.state.profile.persona);
  const system = [FROZEN_SYSTEM_PROMPT, `# Persona style guide: ${guide.name}`, guide.voice].join('\n');
  const user = weeklyReviewPrompt({
    mode: input.state.profile.mode,
    persona: input.state.profile.persona,
    daysSinceReview: input.daysSinceReview,
  });

  try {
    const completion = await completePlan(
      input.settings,
      { system, messages: [{ role: 'user', content: user }] },
      input.signal,
    );
    const parsed = extractJson(completion.text);
    return { ok: true, output: parsed as Record<string, unknown> };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
