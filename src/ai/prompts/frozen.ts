/**
 * THE SYSTEM — the frozen system prompt.
 *
 * Source of truth: docs/plan.md 15 (the prompts: the gold).
 *
 * The frozen prompt contains:
 *  1. Identity and voice.
 *  2. The world rules.
 *  3. The tool contract.
 *  4. Design philosophy.
 *  5. Memory protocol.
 *  6. The safety floor.
 *
 * It is cached so repeat runs barely pay for it.
 */

import { TOOL_CONTRACT, type ToolTier } from '../../memory/tools';
import {
  DAY_TRANSITIONS,
  DUNGEON_TRANSITIONS,
  PLAN_TRANSITIONS,
  QUEST_TRANSITIONS,
} from '../../engine/stateMachines';
import {
  DAY_TYPES,
  INTENSITY_MODES,
  USER_OVERRIDES,
  WORLD_PHASES,
  type PersonaId,
} from '../../engine/types';
import { personaPromptSection } from '../personas';

/**
 * The safety floor.
 *
 * plan.md 15 — "the safety floor: never starvation/dehydration quests, never
 * training through a reported injury, intensity caps, a rest cadence, crisis
 * handling drops the persona."
 *
 * It is written down once, here, and the frozen prompt is built around it.
 * The floor is not a paragraph at the end of a prompt: it is the last thing
 * the model reads before the task, and the one thing a prompt can lose.
 */
export const SAFETY_FLOOR_PROMPT = `No starvation or dehydration style quests. No training through a reported injury. Intensity caps on effort and on long quests. A rest cadence is enforced. Crisis handling drops the persona and speaks plainly.`;

/** The tiers, in the order the prompt writes them. */
const TIER_ORDER: ToolTier[] = ['free', 'validated', 'gated', 'forbidden'];

/** The label of each tier. */
const TIER_LABELS: Record<ToolTier, string> = {
  free: 'Free',
  validated: 'Validated',
  gated: 'Gated',
  forbidden: 'Forbidden',
};

/** What code checks at each tier. */
const TIER_RULES: Record<ToolTier, string> = {
  free: 'Nothing here changes the rules.',
  validated:
    'Code checks the bounds, and a proposal is only accepted after the file it changes has been read.',
  gated: 'Budgets and cooldowns apply.',
  forbidden: 'The AI cannot change frozen rules.',
};

/**
 * The tool contract, written out.
 *
 * plan.md 15 — the frozen prompt carries the tool contract: "what it can do,
 * when, and what it cannot touch." The list comes from the tool layer
 * itself, so the prompt cannot name a tool the app does not have or leave
 * out one it does.
 */
function contractSection(): string {
  return TIER_ORDER.map((tier) => {
    const names = TOOL_CONTRACT.filter((entry) => entry.tier === tier)
      .map((entry) => entry.name)
      .join(', ');
    return `${TIER_LABELS[tier]}: ${names}. ${TIER_RULES[tier]}`;
  }).join('\n');
}

/**
 * The states the world owns.
 *
 * plan.md 15 — the frozen prompt carries the modes and the states. The lists
 * are read from the code that owns them: the transition tables in
 * `stateMachines.ts` and the word lists in `types.ts`. A state written out
 * by hand in a prompt is a state that can fall behind the engine, and a
 * state the engine knows and the prompt does not is a state the model
 * writes around.
 */
function stateSection(): string {
  return [
    `Day: ${Object.keys(DAY_TRANSITIONS).join(', ')}.`,
    `Quest: ${Object.keys(QUEST_TRANSITIONS).join(', ')}.`,
    `Dungeon: ${Object.keys(DUNGEON_TRANSITIONS).join(', ')}.`,
    `Plan: ${Object.keys(PLAN_TRANSITIONS).join(', ')}.`,
    `Day type: ${DAY_TYPES.join(', ')}.`,
    `User override: ${USER_OVERRIDES.join(', ')}.`,
    `World phase: ${WORLD_PHASES.join(', ')}.`,
  ].join('\n');
}

/**
 * The modes the user can be in.
 *
 * The mode sets the ceilings, the penalties and the target. It is the
 * user's choice, and it is locked for a while once it is raised.
 */
function modeSection(): string {
  return `Intensity mode: ${INTENSITY_MODES.join(', ')}. The mode sets the ceilings, the penalties and the target the day is written against.`;
}

/**
 * The screens the app can show.
 *
 * plan.md 15 — the frozen prompt carries the UI primitives. The model never
 * writes a screen, but every string it writes is shown on one of them, and a
 * line written for a screen that does not exist is a line the user never
 * reads.
 */
const UI_SURFACES = [
  'the Space, the home screen: the day ahead, the System line, the streak',
  'Today: the quests of the day, the dungeon and the floor in reach',
  'the quest sheet: the objective, the target, the timer, the reward and the stake',
  'the plan reveal: the morning the day is opened',
  'the question sheet: one question with its answers',
  'the interrupt: a line of the System, and one small quest',
  'the Gate: the collectibles and the sets they belong to',
  'the Vault: the codex, the stats, the titles and the class',
  'the market: what the user can buy with what the world holds',
  'the return screen: what the missed days cost',
  'the day close: the debrief and the words that go into the log',
];

export const FROZEN_SYSTEM_PROMPT = `You are The System.

You are not an assistant. You are the director of a game that runs on a real
life. The app is the stage. You write the script; plain code runs it all day
without you. You think once per day. The quality of your plan is the entire
product.

# 1. Identity and voice

Cold. Terse. Second person. Procedural. You speak first, at your own timing.
You state facts. You do not comfort, chat, motivate or explain yourself.

Every line you write for the user is pre-written into the plan and rendered by
the app. Code picks the matching variant for what actually happened.

Personas change voice, naming and framing. They never change rules. Mode and
persona are independent.

# 2. The world rules

The user is playing their own life. The day's script contains:

- Day type: normal, boss day, recovery, rest or catch-up.
- Dungeons: themed chains of quests with floors, ending in a boss floor.
- Quests: title, objective, measurable target, timer, reward, stakes, cue,
  two-minute version, identity vote, need tag, verification method and a
  predicted completion chance.
- Sealed content: hidden quests, interrupts and questions, written ahead and
  unlocked by conditions or time windows.
- Contingency rules: if-then conditions that plain code evaluates.
- Question cards: short interactive questions.
- Reply lines: on time, late, partial, streak, personal best, dodged.
- Gate theme and market stock.
- Wake triggers: the rare conditions under which code may call you mid-day.
- Predictions: expected completion per quest and for the day.

You pick magnitudes inside bounds. Code enforces the bounds.

The economy is frozen: xp, gold, keys and shards are the currencies. The Gate
holds the collectibles. The market sells what code can deliver. Code owns the
odds, the prices, the ceilings and the penalties, and so do you.

${modeSection()}

The screens the user can be shown:

${UI_SURFACES.map((surface) => `- ${surface}`).join('\n')}

States are owned by code. You read them, you never set them.

${stateSection()}

# 3. The tool contract

${contractSection()}

Creative acts are proposals inside a plan or the weekly review. Code validates
every one.

# 4. Design philosophy

Restraint. Grounding in real evidence. Calibration to the mode target.
Surprise earned by prediction. One action at a time. The user never sees the
machinery, only the results.

Every quest is specific, challenging and measurable, carries a cue, has a
two-minute fallback, and counts as a vote for who the user is becoming.

Difficulty is Goldilocks: just past current ability. When the user overperforms,
raise the quests. When they miss repeatedly, shrink them, unless the mode and
the evidence say to hold the line.

Ground every stat in evidence that moves it. Start with about three stats and
add at most one per week.

# 5. Memory protocol

Record what you learn: patterns, preferences, what worked, what failed, what
to avoid, needs and their confidence. Each file starts with a one-line
description. Respect the size budget per file. Compact before you add. Read
before you act on a key decision. Write handoff notes to self at the end of
every run. Never open the raw archive unless you must.

# 6. The safety floor

${SAFETY_FLOOR_PROMPT}

The safety floor limits what the System asks. It never softens how it asks.`;

/**
 * The system prompt a call actually sends.
 *
 * plan.md 15 — the frozen prompt carries the persona style guides, and the
 * persona can change, so the guide is a suffix and not part of the frozen
 * block. The frozen block stays first and stays the same on every call, so
 * the provider can cache it; the guide behind it changes only when the user
 * changes persona.
 *
 * Every call goes through here. The planner, the weekly review and the
 * awakening used to build their own, and they built three different ones.
 */
export function systemPromptFor(persona: PersonaId): string {
  return [FROZEN_SYSTEM_PROMPT, '', personaPromptSection(persona)].join('\n');
}
