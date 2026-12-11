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

import type { AwakeningOutput } from '../engine/types';
import { AwakeningSchema } from '../engine/reviewSchema';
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
    if (!checked.success) {
      return {
        ok: false,
        error: `The distillation did not fit the profile shape: ${checked.error.issues
          .slice(0, 3)
          .map((issue) => `${issue.path.join('.') || 'output'}: ${issue.message}`)
          .join('; ')}`,
      };
    }
    return {
      ok: true,
      output: checked.data,
      usage: completion.usage,
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
