/**
 * THE SYSTEM — the awakening distillation.
 *
 * Source of truth: docs/plan.md 10.1 ("The letter. A custom window where the
 * user writes a short letter about themselves. Free text carries what no form
 * can. The AI distills it into the profile and archives the original."),
 * 10.3 ("What it writes down"), 10.4 (the needs map) and 7.5 ("Stats are
 * AI-created and per-user").
 *
 * One model call, once, after the Awakening. The model reads the letter and
 * the answers and writes down what it learned. Code owns the limits.
 *
 * Pure: the model is the only thing that talks to the network, and the
 * result is a plain object the engine can apply.
 */

import type { AwakeningOutput, TokenSpend } from '../engine/types';
import { AwakeningSchema } from '../engine/reviewSchema';
import { canAfford, estimateCallTokens, spendOf, tokenLedger } from '../engine/tokens';
import type { WorldState } from '../engine/world';
import { completeStructured, extractJson, type CompletionResult } from './client';
import { awakeningShape } from './shapes';
import type { ProviderSettings } from '../domain/settings';
import { systemPromptFor } from './prompts/frozen';
import { awakeningPrompt } from './prompts/tasks';

export interface AwakeningResult {
  ok: boolean;
  output?: AwakeningOutput;
  error?: string;
  usage?: CompletionResult['usage'];
  /** What the distillation cost. plan.md 14.3 — the token budget. */
  spent?: TokenSpend;
  /**
   * The budget said no.
   *
   * The distillation happens once, and a distillation that could not be
   * afforded is a distillation that happens later. The letter the user
   * wrote is kept either way.
   */
  budgetRefused?: string;
}

/**
 * Run the distillation.
 *
 * There is no fallback here: a failed distillation leaves the profile as the
 * user wrote it. The raw profile is already usable — the distillation only
 * adds the model's reading of it.
 *
 * The model reads the letter and what the user told the System during the
 * Awakening — the goals, the baseline, the schedule and what has failed
 * before. The question cards come later: they are written by a plan, and a
 * plan is written after the profile is read.
 */
export async function runAwakening(input: {
  state: WorldState;
  settings: ProviderSettings;
  /** The clock, epoch ms. The budget belongs to a day and to a month. */
  now?: number;
  signal?: AbortSignal;
}): Promise<AwakeningResult> {
  const { state, settings } = input;

  // plan.md 15 — every call starts from the frozen prompt and the persona
  // guide, assembled in one place so the three calls cannot drift apart.
  const system = systemPromptFor(state.profile.persona);

  const user = awakeningPrompt({
    persona: state.profile.persona,
    mode: state.profile.mode,
    letter: state.profile.letter,
    goals: state.profile.goals,
    baseline: state.profile.baseline,
    schedule: state.profile.schedule,
    failures: state.profile.failures,
  });

  /**
   * The budget, asked before the call.
   *
   * The distillation is one call, and it is the first one the user ever sees
   * the cost of. It spends against the same budget as every other call.
   */
  const clock = new Date(input.now ?? Date.now());
  const affordable = canAfford(
    tokenLedger(state, clock),
    estimateCallTokens(system, user, settings.maxTokens),
  );
  if (!affordable.ok) {
    return {
      ok: false,
      error: affordable.reason ?? 'The budget is spent',
      budgetRefused: affordable.reason ?? 'The budget is spent',
    };
  }

  try {
    // The distillation is not a plan. It is asked for in its own shape, so a
    // provider that follows the schema answers with a profile and not with
    // dungeons.
    const completion = await completeStructured(
      settings,
      { system, messages: [{ role: 'user', content: user }] },
      awakeningShape(),
      input.signal,
    );
    const parsed = extractJson(completion.text);
    // plan.md 13 and 17 — code owns the limits. An answer that breaks them
    // is a failed call, not a broken profile.
    const checked = AwakeningSchema.safeParse(parsed);
    const spent = spendOf(
      completion.usage,
      estimateCallTokens(system, user, settings.maxTokens),
    );
    if (!checked.success) {
      return {
        ok: false,
        error: `The distillation did not fit the profile shape: ${checked.error.issues
          .slice(0, 3)
          .map((issue) => `${issue.path.join('.') || 'output'}: ${issue.message}`)
          .join('; ')}`,
        spent,
      };
    }
    return {
      ok: true,
      output: checked.data,
      usage: completion.usage,
      spent,
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
