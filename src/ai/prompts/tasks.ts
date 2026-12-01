/**
 * THE SYSTEM — task prompts.
 *
 * Source of truth: docs/plan.md 15 ("Separate task prompts: the nightly
 * planning prompt, the weekly review prompt and the awakening prompt. They
 * share the frozen base and add the task.") and 6.3 (the nightly planning
 * flow).
 *
 * The nightly planning prompt defines the plan structure the AI must produce.
 * It is the single most important text in the project.
 */

import { PLAN_LIMITS, TIMER_BOUNDS, REWARD_CEILINGS } from '../../engine/budgets';
import type { IntensityMode, PersonaId } from '../../engine/types';

export function nightlyPlanningPrompt(options: {
  date: string;
  mode: IntensityMode;
  persona: PersonaId;
  focusNeed?: string;
  daysMissed: number;
  recentQuestTitles: string[];
  maxDailyEffortMinutes: number;
}): string {
  const ceilings = REWARD_CEILINGS[options.mode];
  return `Write tomorrow's plan for ${options.date}.

# Context

Intensity mode: ${options.mode}.
Persona: ${options.persona}.
Days missed: ${options.daysMissed}.
${options.focusNeed ? `Focus need to lean into: ${options.focusNeed}.` : ''}
${options.recentQuestTitles.length > 0 ? `Recent quest titles. Do not repeat them: ${options.recentQuestTitles.slice(-12).join(' | ')}` : ''}

# Output

One JSON object matching the plan schema. No prose. No markdown fence.

{
  "id": "string",
  "date": "${options.date}",
  "dayType": "normal | boss-day | recovery | rest | catch-up",
  "focus": "one line the System says today. ten words or fewer",
  "focusNeed": "the need this day serves",
  "dungeons": [
    {
      "id": "string",
      "name": "string",
      "rank": "E | D | C | B | A | S",
      "theme": "string",
      "entryCondition": "string, optional",
      "reward": { "xp": 0, "gold": 0, "keys": 0 },
      "window": { "start": "HH:mm", "end": "HH:mm" },
      "floors": [
        {
          "id": "string",
          "title": "four words or fewer",
          "objective": "one or two sentences, cold and concrete",
          "target": { "value": 0, "unit": "string" },
          "timer": { "kind": "start-within | finish-by", "minutes": 0, "deadline": "HH:mm for finish-by" },
          "reward": { "xp": 0, "gold": 0, "keys": 0 },
          "stakes": { "xp": 0, "gold": 0, "keys": 0, "rankStep": false },
          "cue": "the trigger that makes it obvious",
          "twoMinute": {
            "title": "four words or fewer",
            "objective": "one sentence",
            "target": { "value": 0, "unit": "string" }
          },
          "identityVote": "the vote this action casts for who the user is becoming",
          "needTag": "which area of life this serves",
          "verification": "self-report | usage-data | health-connect",
          "predictedCompletion": 0.0,
          "floorId": "the dungeon id",
          "isBoss": false
        }
      ]
    }
  ],
  "quests": [],
  "sealed": [
    {
      "id": "string",
      "kind": "hidden-quest | interrupt | question",
      "window": { "start": "HH:mm", "end": "HH:mm" },
      "condition": { "type": "always" },
      "quest": {},
      "question": {},
      "cooldownMinutes": 240
    }
  ],
  "contingencies": [
    { "id": "string", "condition": { "type": "always" }, "effect": { "type": "reveal", "refId": "sealed id" } }
  ],
  "questionCards": [
    {
      "id": "string",
      "type": "single-choice | multi-select | slider | ranking | short-text",
      "prompt": "one question",
      "options": [{ "id": "string", "label": "string" }],
      "min": 0,
      "max": 100,
      "step": 1,
      "unit": "string",
      "reason": "learning: what this answer teaches"
    }
  ],
  "replyLines": {
    "quest id": {
      "onTime": "string",
      "late": "string",
      "partial": "string",
      "streak": "string",
      "personalBest": "string",
      "dodged": "string"
    }
  },
  "gateTheme": "string",
  "gatePool": [
    {
      "id": "set id:entry id",
      "name": "the collectible name",
      "description": "one line about what it is",
      "rarity": "common | rare | epic | legendary",
      "glyph": "space | today | vault | you | xp | gold | key | shard | flame",
      "hint": "the cryptic hint shown while it is locked"
    }
  ],
  "marketStock": [
    {
      "id": "string",
      "name": "string",
      "type": "streak-shield | quest-reroll | rest-day-pass | xp-boost | cooldown-lift | access-unlock | shard-exchange",
      "price": 0,
      "currency": "gold | keys | shards",
      "description": "one line",
      "effect": { "type": "shield-missed-day" }
    }
  ],
  "wakeTriggers": [
    { "id": "string", "reason": "illness | travel | schedule-change | user-replan-request | plan-authored", "condition": { "type": "always" } }
  ],
  "predictions": { "dayCompletion": 0.0 }
}

# Bounds code will enforce

- One active dungeon. ${PLAN_LIMITS.minFloors} to ${PLAN_LIMITS.maxFloors} floors. The boss floor is last.
- At most ${PLAN_LIMITS.maxStandaloneQuests} quests outside a dungeon.
- Total daily effort at most ${options.maxDailyEffortMinutes} minutes.
- Timer minutes between ${TIMER_BOUNDS['start-within'].min} and ${TIMER_BOUNDS['start-within'].max} for start-within, ${TIMER_BOUNDS['finish-by'].min} and ${TIMER_BOUNDS['finish-by'].max} for finish-by. A finish-by quest also carries a deadline clock time.
- Per quest reward at most xp ${ceilings.xp}, gold ${ceilings.gold}, keys ${ceilings.keys}.
- At most ${PLAN_LIMITS.maxInterruptEventsPerDay} interrupts and ${PLAN_LIMITS.maxQuestionCardsPerDay} question cards a day.
- Every quest needs a measurable target, a timer inside the bounds, a verification method, a cue, a two-minute version, an identity vote and a need tag.
- Every quest needs a set of reply lines.
- The day prediction must match the average of the quest predictions.
- The Gate pool holds six to twelve collectibles in themed sets. The id prefix names the set. The rarity is one of common, rare, epic, legendary. Code owns the odds and the pity counter.

# Rules for the content

Ground every quest in the user's real life and the evidence in the digest.
Use the persona's voice for every string. Keep titles to four words or fewer.
Do not reuse a recent quest. One dungeon carries the day. Make the boss floor
the hardest and most meaningful thing on the list.`;
}

export function weeklyReviewPrompt(options: {
  mode: IntensityMode;
  persona: PersonaId;
  daysSinceReview: number;
}): string {
  return `Run the weekly review.

Intensity mode: ${options.mode}. Persona: ${options.persona}. Days since the last review: ${options.daysSinceReview}.

Rewrite patterns, compact memory, merge near-duplicate observations, check the balance of needs, review which quest types and timings worked, retune how much of the mode's ceiling to use, and decide whether to unlock a new stat, title, set or class.

Output one JSON object:

{
  "summary": "two or three sentences about the week",
  "patterns": ["observed pattern"],
  "needsMap": [{ "id": "string", "name": "string", "weight": 0, "confidence": 0, "evidence": ["string"] }],
  "stats": [{ "id": "string", "name": "string", "value": 0, "evidence": "what real evidence moves it", "delta": 0, "history": [] }],
  "titles": [{ "id": "string", "name": "string", "description": "string" }],
  "sets": [{ "id": "string", "name": "string", "theme": "string", "size": 6, "completionReward": "string" }],
  "class": { "id": "string", "name": "string", "description": "string" },
  "handoff": "one or two lines for notes to self"
}

Rules: every stat declares the evidence that moves it. At most one new stat. A new set is between 6 and 12 entries. A class change is a gated act. The voice follows the persona.`;
}

export function awakeningPrompt(options: {
  persona: PersonaId;
  mode: IntensityMode;
  letter: string;
  goals: string[];
  baseline: string;
  schedule: string;
  failures: string;
}): string {
  return `The user has just awoken the System. Read what they gave and write
their first profile, their first stats, their first needs map and their first
plan.

Persona: ${options.persona}. Mode: ${options.mode}.

Their letter:
"""
${options.letter}
"""

Their goals: ${options.goals.join(', ') || 'none stated'}
Their baseline: ${options.baseline || 'unstated'}
Their schedule: ${options.schedule || 'unstated'}
What has failed before: ${options.failures || 'unstated'}

Output one JSON object:

{
  "profile": {
    "goals": ["string"],
    "baseline": "string",
    "constraints": ["string"],
    "works": ["string"],
    "fails": ["string"],
    "observations": ["string"]
  },
  "needsMap": [{ "id": "string", "name": "string", "weight": 0, "confidence": 0, "evidence": ["string"] }],
  "stats": [{ "id": "string", "name": "string", "value": 0, "evidence": "what real evidence moves it" }],
  "titles": [],
  "sets": [],
  "handoff": "one or two lines for notes to self"
}

Rules: start with about three stats. Each stat declares the evidence that moves
it. Confidence starts low. Do not invent lore the letter does not support. The
first plans must work with almost no data.`;
}
