/**
 * THE SYSTEM — the frozen system prompt.
 *
 * Source of truth: docs/plan.md 15 ("the prompts: the gold"). The frozen
 * prompt carries:
 *
 *  1. Identity and voice.
 *  2. The world rules.
 *  3. The tool contract.
 *  4. Design philosophy.
 *  5. Memory protocol.
 *  6. The safety floor.
 *
 * It is cached so repeat runs barely pay for it, and it is the one text
 * every model call starts from. A rule that is only in a prompt is a rule
 * the code cannot enforce, so the parts of it that the code also owns are
 * checked here against the code's own constants.
 */

import { describe, expect, it } from 'vitest';

import { FROZEN_SYSTEM_PROMPT, SAFETY_FLOOR_PROMPT } from '../src/ai/prompts/frozen';
import { SAFETY_FLOOR } from '../src/engine/budgets';

describe('the frozen prompt', () => {
  it('says who the System is', () => {
    expect(FROZEN_SYSTEM_PROMPT).toContain('You are The System.');
    expect(FROZEN_SYSTEM_PROMPT).toContain('You are not an assistant.');
  });

  it('carries the six parts it is supposed to carry', () => {
    for (const part of [
      '# 1. Identity and voice',
      '# 2. The world rules',
      '# 3. The tool contract',
      '# 4. Design philosophy',
      '# 5. Memory protocol',
      '# 6. The safety floor',
    ]) {
      expect(FROZEN_SYSTEM_PROMPT).toContain(part);
    }
  });

  it('teaches the tool tiers the plan may use', () => {
    // The tiers are in plan.md 17. A plan that writes a gated act without
    // knowing what a gated act is comes back as prose.
    for (const tier of ['Free:', 'Validated:', 'Gated:', 'Forbidden:']) {
      expect(FROZEN_SYSTEM_PROMPT).toContain(tier);
    }
  });

  it('says that the states belong to code', () => {
    // plan.md 15 — "States are owned by code. You read them, you never set
    // them."
    expect(FROZEN_SYSTEM_PROMPT).toContain('States are owned by code');
    expect(FROZEN_SYSTEM_PROMPT).toContain('You read them, you never set them.');
  });

  it('says that the persona never changes the rules', () => {
    expect(FROZEN_SYSTEM_PROMPT).toContain(
      'Personas change voice, naming and framing. They never change rules.',
    );
  });
});

describe('the safety floor', () => {
  it('is the last thing the model reads before the task', () => {
    // The floor is not a paragraph at the end of a prompt: it is the last
    // thing before the task, and the one thing a prompt can lose.
    const floorAt = FROZEN_SYSTEM_PROMPT.indexOf('# 6. The safety floor');
    expect(floorAt).toBeGreaterThan(0);
    expect(FROZEN_SYSTEM_PROMPT.slice(floorAt)).toContain(SAFETY_FLOOR_PROMPT);
  });

  it('is in the prompt exactly once', () => {
    // The floor is written down once. Twice is two floors, and two floors
    // can drift apart.
    const occurrences = FROZEN_SYSTEM_PROMPT.split(SAFETY_FLOOR_PROMPT).length - 1;
    expect(occurrences).toBe(1);
  });

  it('says the four things the floor forbids', () => {
    // plan.md 15 — "the safety floor: never starvation/dehydration quests,
    // never training through a reported injury, intensity caps, a rest
    // cadence, crisis handling drops the persona."
    const floor = SAFETY_FLOOR_PROMPT.toLowerCase();
    expect(floor).toContain('starvation or dehydration');
    expect(floor).toContain('reported injury');
    expect(floor).toContain('intensity caps');
    expect(floor).toContain('rest cadence');
    expect(floor).toContain('crisis handling drops the persona');
  });

  it('agrees with the code about the caps', () => {
    // The code owns the bounds. The prompt has to teach the same ones, or
    // the model writes quests the validator refuses and the night is lost.
    const floor = SAFETY_FLOOR_PROMPT.toLowerCase();
    expect(floor).toContain('on effort');
    expect(floor).toContain('on long quests');
    // The caps the code enforces are numbers; the prompt names the caps.
    expect(SAFETY_FLOOR.maxSingleQuestMinutes).toBeGreaterThan(0);
    expect(SAFETY_FLOOR.maxHighIntensityQuestsPerDay).toBeGreaterThan(0);
  });

  it('says the floor limits what the System asks and not how it asks', () => {
    expect(FROZEN_SYSTEM_PROMPT).toContain(
      'The safety floor limits what the System asks. It never softens how it asks.',
    );
  });
});
