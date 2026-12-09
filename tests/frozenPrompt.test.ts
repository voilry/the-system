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

import { FROZEN_SYSTEM_PROMPT, SAFETY_FLOOR_PROMPT, systemPromptFor } from '../src/ai/prompts/frozen';
import { personaPromptSection } from '../src/ai/personas';
import { SAFETY_FLOOR } from '../src/engine/budgets';
import {
  DAY_TRANSITIONS,
  DUNGEON_TRANSITIONS,
  PLAN_TRANSITIONS,
  QUEST_TRANSITIONS,
} from '../src/engine/stateMachines';
import {
  DAY_TYPES,
  INTENSITY_MODES,
  USER_OVERRIDES,
  WORLD_PHASES,
} from '../src/engine/types';
import { MemoryTools, TOOL_CONTRACT } from '../src/memory/tools';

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

describe('the world rules in the frozen prompt', () => {
  it('carries the modes', () => {
    // plan.md 15 — the frozen prompt carries the modes and the states.
    expect(FROZEN_SYSTEM_PROMPT).toContain(INTENSITY_MODES.join(', '));
  });

  it('carries the states the code owns', () => {
    // The lists are read from the transition tables and the word lists, so
    // a state the engine gains is a state the prompt names.
    expect(FROZEN_SYSTEM_PROMPT).toContain(`Day: ${Object.keys(DAY_TRANSITIONS).join(', ')}.`);
    expect(FROZEN_SYSTEM_PROMPT).toContain(`Quest: ${Object.keys(QUEST_TRANSITIONS).join(', ')}.`);
    expect(FROZEN_SYSTEM_PROMPT).toContain(
      `Dungeon: ${Object.keys(DUNGEON_TRANSITIONS).join(', ')}.`,
    );
    expect(FROZEN_SYSTEM_PROMPT).toContain(`Plan: ${Object.keys(PLAN_TRANSITIONS).join(', ')}.`);
    expect(FROZEN_SYSTEM_PROMPT).toContain(`Day type: ${DAY_TYPES.join(', ')}.`);
    expect(FROZEN_SYSTEM_PROMPT).toContain(`User override: ${USER_OVERRIDES.join(', ')}.`);
    expect(FROZEN_SYSTEM_PROMPT).toContain(`World phase: ${WORLD_PHASES.join(', ')}.`);
  });

  it('carries the economy and the screens', () => {
    // plan.md 15 — the frozen prompt carries the frozen economy and the UI
    // primitives. Every string the model writes is shown on one of them.
    expect(FROZEN_SYSTEM_PROMPT).toContain('The economy is frozen');
    expect(FROZEN_SYSTEM_PROMPT).toContain('The screens the user can be shown:');
    expect(FROZEN_SYSTEM_PROMPT).toContain('the Space, the home screen');
  });
});

describe('the system prompt a call sends', () => {
  it('is the frozen prompt and the persona guide', () => {
    const system = systemPromptFor('cute');
    expect(system.startsWith(FROZEN_SYSTEM_PROMPT)).toBe(true);
    expect(system).toContain(personaPromptSection('cute'));
  });

  it('carries the voice, the rules and the examples of the persona', () => {
    // The three calls used to build the block three ways, so the review
    // had the voice alone and the awakening had no example to follow.
    const section = personaPromptSection('sarcastic');
    expect(section).toContain('# Persona style guide: Sarcastic');
    expect(section).toContain('Examples of the voice:');
    expect(section).toContain('- Deadpan. Never jokey. The joke is the flatness.');
  });

  it('gives every persona the same block', () => {
    for (const id of ['system', 'sarcastic', 'cute'] as const) {
      const system = systemPromptFor(id);
      expect(system).toContain(personaPromptSection(id));
      expect(system).toContain('States are owned by code');
    }
  });
});

describe('the tool contract', () => {
  /** The methods of the layer that are not tools. */
  const INTERNALS = new Set([
    'constructor',
    'spend',
    'model',
    'index',
    'replaceFile',
    'readPaths',
  ]);

  it('names every tool the layer has', () => {
    // The prompt is the contract the model reads. A tool the layer has and
    // the prompt does not name is a tool the model cannot ask for, and a
    // tool the prompt names and the layer does not have is a tool the model
    // will reach for and the app will refuse.
    const methods = Object.getOwnPropertyNames(MemoryTools.prototype).filter(
      (name) => !INTERNALS.has(name),
    );
    const named = TOOL_CONTRACT.filter((entry) => entry.tool).map((entry) => entry.tool);
    expect(new Set(named)).toEqual(new Set(methods));
  });

  it('names a method that exists', () => {
    for (const entry of TOOL_CONTRACT) {
      if (!entry.tool) continue;
      expect(typeof (MemoryTools.prototype as unknown as Record<string, unknown>)[entry.tool]).toBe(
        'function',
      );
    }
  });

  it('writes every act into the prompt', () => {
    for (const entry of TOOL_CONTRACT) {
      expect(FROZEN_SYSTEM_PROMPT).toContain(entry.name);
    }
  });

  it('keeps the tiers in the order the plan names them', () => {
    const free = FROZEN_SYSTEM_PROMPT.indexOf('Free:');
    const validated = FROZEN_SYSTEM_PROMPT.indexOf('Validated:');
    const gated = FROZEN_SYSTEM_PROMPT.indexOf('Gated:');
    const forbidden = FROZEN_SYSTEM_PROMPT.indexOf('Forbidden:');
    expect(free).toBeGreaterThan(0);
    expect(free).toBeLessThan(validated);
    expect(validated).toBeLessThan(gated);
    expect(gated).toBeLessThan(forbidden);
  });

  it('says what code checks at the validated tier', () => {
    // The validated tier needs a prior read of the file it changes. The
    // prompt used to say "the world bible", which no tool ever asked for.
    expect(FROZEN_SYSTEM_PROMPT).toContain(
      'a proposal is only accepted after the file it changes has been read',
    );
  });

  it('says how the gated acts happen', () => {
    // The gated acts are not calls the model makes at runtime: the app
    // issues them from the sealed content the model wrote into the plan.
    // The prompt used to say "budgets and cooldowns apply" and left the
    // model to imagine a tool call it could not make.
    expect(FROZEN_SYSTEM_PROMPT).toContain(
      'The app issues these from the sealed content you write into the plan',
    );
  });

  it('does not promise a read of a file no tool asks for', () => {
    expect(FROZEN_SYSTEM_PROMPT).not.toContain('prior read of the world bible');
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
