/**
 * THE SYSTEM — the persona block that goes into a prompt.
 *
 * Source of truth: docs/plan.md 15 ("the frozen system prompt ... persona
 * style guides") and 7.6 (personas).
 *
 * The guides themselves live in `src/engine/personas.ts`, because they are
 * rules and not calls: the memory layer carries the same words on the
 * device. This module is the one place that turns a guide into the block a
 * model reads.
 */

import { personaGuide } from '../engine/personas';
import type { PersonaId } from '../engine/types';

/**
 * The persona block that goes into the system prompt.
 *
 * plan.md 15 — the frozen prompt carries the persona style guides. The guide
 * is written once here, and every call that speaks to the model uses this
 * one block: the planner, the weekly review and the awakening.
 *
 * The three used to assemble it three ways. The planner had the voice, the
 * rules and the examples; the awakening had the voice and the rules; the
 * review had the voice alone. So the review wrote patterns in a voice it had
 * been given the tone of but not the rules of, and the awakening had never
 * seen an example of the voice it was writing in. One block, three calls.
 */
export function personaPromptSection(id: PersonaId): string {
  const guide = personaGuide(id);
  return [
    `# Persona style guide: ${guide.name}`,
    guide.voice,
    ...guide.rules.map((rule) => `- ${rule}`),
    '',
    'Examples of the voice:',
    ...guide.examples.map((example) => `- ${example}`),
  ].join('\n');
}
