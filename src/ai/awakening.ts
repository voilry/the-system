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
import { completePlan, extractJson, type CompletionResult, type ProviderSettings } from './client';
import { personaGuide } from './personas';
import { FROZEN_SYSTEM_PROMPT } from './prompts/frozen';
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
  const guide = personaGuide(state.profile.persona);

  const system = [
    FROZEN_SYSTEM_PROMPT,
    '',
    `# Persona style guide: ${guide.name}`,
    guide.voice,
    ...guide.rules.map((rule) => `- ${rule}`),
  ].join('\n');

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
    const completion = await completePlan(
      settings,
      { system, messages: [{ role: 'user', content: user }] },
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
      output: checked.data as AwakeningOutput,
      usage: completion.usage,
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
