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

import {
  PLAN_LIMITS,
  TIMER_BOUNDS,
  REWARD_CEILINGS,
  STAKE_CEILINGS,
  DAILY_REWARD_MULTIPLIER,
  MARKET_BOUNDS,
  PRICE_BOUNDS,
  SAFETY_FLOOR,
  INTERRUPT_RULES,
  MODE_RULES,
  CLASS_CHANGE_RULES,
} from '../../engine/budgets';
import { effortCapMinutes, overrideRules } from '../../engine/overrides';
import { phaseNote } from '../../engine/taper';
import type { DayDigest, IntensityMode, PersonaId, Rank, UserOverride, WorldPhase } from '../../engine/types';

export function nightlyPlanningPrompt(options: {
  date: string;
  mode: IntensityMode;
  persona: PersonaId;
  focusNeed?: string;
  daysMissed: number;
  recentQuestTitles: string[];
  /**
   * plan.md 17 — the dungeons that ran recently.
   *
   * The anti-repetition rejects a dungeon that is too close to a recent one,
   * so the model is told which ones those are.
   */
  recentDungeonNames?: string[];
  maxDailyEffortMinutes: number;
  /** The user's override for the day, if one is on. */
  override?: UserOverride;
  /**
   * The day the override belongs to.
   *
   * plan.md 14.2 — an override lasts until the day it was set on closes, so
   * it shapes that day and not the day after it. A call that covers two days
   * has to say which of the two the override is about, or the model writes
   * two sick days.
   */
  overrideDate?: string;
  /**
   * plan.md 6.2 — the days this call covers. One or two, according to the
   * user's plan length setting.
   */
  dates?: string[];
  /**
   * plan.md 6.4 — a mid-day wake. The day is being rewritten, not written
   * for the first time.
   */
  rewrite?: boolean;
  /**
   * The day has not opened yet.
   *
   * The user set an override before the day went live. The day is still
   * waiting in the book, so the rewrite is the whole day: there is no work
   * to keep and no quest that has been started.
   */
  rewriteWholeDay?: boolean;
  /**
   * plan.md 7.2 — the rank the user holds.
   *
   * The dungeon's rank follows the user's, so the model is told where the
   * user stands before it writes the letter beside the dungeon's name.
   */
  userRank?: Rank;
  /**
   * Why the day changed.
   *
   * The reason is written by code: an override the user set, a trigger the
   * plan wrote, a request from the user. The model cannot see any of it on
   * its own, and a day rewritten without a reason is a day rewritten blind.
   */
  rewriteReason?: string;
  /**
   * plan.md 10.5 — how far off the last plans were.
   *
   * The model scored itself against the days that closed. The line says
   * how far off it was and in which direction, so the next day is written
   * against the evidence and not against the last guess.
   */
  calibration?: string;
  /**
   * plan.md 9.6 and 10.7 — the phase of the world.
   *
   * The game layer recedes as the habit solidifies, and the model writes
   * the day that goes with it.
   */
  phase?: WorldPhase;
  /**
   * plan.md 16.4 — the signals the user shares.
   *
   * The verification method of a quest is a promise code has to keep: a
   * quest verified by usage data cannot be written when Usage Access is not
   * shared, and the validator refuses it. The prompt teaches the methods
   * the day may use, so the model does not spend a night on a plan that is
   * refused before it is read.
   */
  sharedUsage?: boolean;
  sharedHealth?: boolean;
}): string {
  const ceilings = REWARD_CEILINGS[options.mode];
  const stakes = STAKE_CEILINGS[options.mode];
  // The day has a budget of its own, not only a per-quest one.
  const dailyCeiling = {
    xp: ceilings.xp * DAILY_REWARD_MULTIPLIER[options.mode],
    gold: ceilings.gold * DAILY_REWARD_MULTIPLIER[options.mode],
    keys: ceilings.keys * DAILY_REWARD_MULTIPLIER[options.mode],
  };
  const override = overrideRules(options.override);
  // The override belongs to one day. It lasts until that day closes, so it
  // shapes the day the user is living and not the day that comes after it.
  const overrideDate = options.overrideDate ?? options.date;
  // The prompt says what code will actually enforce, so the model writes
  // around the override instead of guessing at it.
  const overrideLine = options.override
    ? [
        `The user has set an override for ${overrideDate}: ${override.label.toLowerCase()}.`,
        override.voidStakes ? `Nothing is at stake on ${overrideDate}.` : '',
        override.suppressInterrupts ? `No interrupts and no hidden quests on ${overrideDate}.` : '',
        override.suppressQuestions ? `No question cards on ${overrideDate}.` : '',
        override.interruptNotBefore !== undefined
          ? `An interrupt may only happen after ${clockLabel(override.interruptNotBefore)}.`
          : '',
      ]
        .filter(Boolean)
        .join(' ')
    : '';
  const dates = options.dates && options.dates.length > 0 ? options.dates : [options.date];
  const multi = dates.length > 1;
  /**
   * The verification methods the day may use.
   *
   * The method is a promise code has to keep: a quest verified by usage data
   * needs Usage Access, and a quest verified by Health Connect needs Health
   * Connect. When the user has not shared the signal, the validator refuses
   * the quest and the night loses a plan. The prompt teaches the methods
   * that are open, so the model writes a day the world can run.
   */
  const verification = verificationMethods(options);
  /**
   * The effort cap of every day in the window.
   *
   * The cap belongs to code, so the prompt teaches the number code will
   * enforce. A day under an override gets the smaller cap; the other day of
   * a two-day answer is a normal day and gets the normal one.
   */
  const effortLines = dates.map((date) => {
    const cap =
      options.override && date === overrideDate
        ? effortCapMinutes(options.override)
        : options.maxDailyEffortMinutes;
    return `- Total daily effort on ${date} at most ${cap} minutes, sealed quests included.`;
  });
  const rewriteReason = options.rewriteReason?.trim() ?? '';
  const heading = options.rewrite
    ? options.rewriteWholeDay
      ? `The day changed${rewriteReason ? ` because ${rewriteReason}` : ''}. Write the whole day for ${options.date}.`
      : `The day changed${rewriteReason ? ` because ${rewriteReason}` : ''}. Rewrite the rest of ${options.date}.`
    : multi
      ? `Write the plans for ${dates.join(' and ')}.`
      : `Write tomorrow's plan for ${options.date}.`;
  /**
   * The shape of the answer.
   *
   * The shape is taught once, even when the answer holds two days. It used
   * to be taught twice — the whole template, once per date — and the second
   * copy was the same two thousand tokens with a different date in it. The
   * days differ in their date and nothing else, so the dates are listed and
   * the shape is written once.
   */
  const outputShape = multi
    ? `One JSON object with a "plans" array, one plan per date, in the order ${dates.join(', ')}.
No prose. No markdown fence.

Every plan in the array has this shape, with "date" set to the date of that plan:

${planTemplate('the date of that plan', verification)}

So:

{
  "plans": [
    { the shape above, with "date": "${dates[0]}" },
    { the shape above, with "date": "${dates[1] ?? dates[0]}" }
  ]
}`
    : `One JSON object matching the plan schema. No prose. No markdown fence.\n\n${planTemplate(options.date, verification)}`;
  return `${heading}

# Context

Intensity mode: ${options.mode}.
Persona: ${options.persona}.
Days missed: ${options.daysMissed}.
The mode's target completion for a day is ${MODE_RULES[options.mode].targetCompletion}. Write the day to land on that number, not above it and not below it.
${options.focusNeed ? `Focus need to lean into: ${options.focusNeed}.` : ''}
${overrideLine ? `${overrideLine}` : ''}
${options.recentQuestTitles.length > 0 ? `Recent quest titles. Do not repeat them: ${options.recentQuestTitles.slice(-12).join(' | ')}` : ''}
${options.recentDungeonNames && options.recentDungeonNames.length > 0 ? `Recent dungeon names. Do not repeat them: ${options.recentDungeonNames.slice(-8).join(' | ')}` : ''}
${options.rewrite && rewriteReason ? `The day changed because: ${rewriteReason}. Write the rest of the day around that.` : ''}
${options.phase ? `\nWorld phase: ${options.phase}. ${phaseNote(options.phase)}\n` : ''}
${options.calibration ? `\n# How far off you were\n\n${options.calibration}\n` : ''}

# Output

${outputShape}

# Bounds code will enforce

- One active dungeon. ${PLAN_LIMITS.minFloors} to ${PLAN_LIMITS.maxFloors} floors. The boss floor is last. The day carries one dungeon, and at most ${PLAN_LIMITS.maxStandaloneQuests} quests sit outside it.
- Every id in the day is its own. A quest, a sealed event, a card, a contingency rule, a wake trigger and a gate entry never share an id with anything else.
- An id is a machine key, not a title: letters, digits, dashes, underscores, dots and colons, and no spaces. Keep it short. Every string you write is one line: no line breaks anywhere in the plan.
- Every floor carries the id of the dungeon that holds it. A quest outside a dungeon carries no floor id, and neither does a sealed quest.
- The dungeon opens in its window and shuts at the end of it. The window has to cover every deadline inside it: a floor due at 21:00 cannot live in a dungeon that shuts at noon. A window opens and shuts at different times.
- The dungeon may carry an entry condition. It is a condition code can evaluate, written in the same vocabulary as the sealed conditions below, and the dungeon stays shut until it holds. Do not write a condition that waits for a floor of the dungeon itself: the dungeon would wait for its own door.
- The dungeon's reward is paid when the dungeon is cleared, on top of the reward of each floor. It is at most xp ${ceilings.xp}, gold ${ceilings.gold}, keys ${ceilings.keys}, and it counts against the daily budget.
${options.userRank ? `- The dungeon is ranked where the user stands. The user is ${options.userRank}. The dungeon may be one rank above that and no more.` : ''}
- At most ${PLAN_LIMITS.maxStandaloneQuests} quests outside a dungeon.
${effortLines.join('\n')}
- A sealed quest joins the day when its window opens, so its minutes are part of the total.
- Timer minutes between ${TIMER_BOUNDS['start-within'].min} and ${TIMER_BOUNDS['start-within'].max} for start-within, ${TIMER_BOUNDS['finish-by'].min} and ${TIMER_BOUNDS['finish-by'].max} for finish-by. A finish-by quest also carries a deadline clock time.
- A target in minutes never asks for more minutes than the timer holds.
- No quest of the day runs longer than ${SAFETY_FLOOR.maxSingleQuestMinutes} minutes, and at most ${SAFETY_FLOOR.maxHighIntensityQuestsPerDay} quests a day may be 45 minutes or longer. A hidden quest is a quest like any other: the same bounds apply to it.
- The safety floor reaches every quest the day carries, sealed ones included: no starvation or dehydration targets, and no training load while an injury is reported.
- At most ${SAFETY_FLOOR.maxConsecutiveNonRestDays} days in a row may be a normal day or a boss day. After that the day type is recovery, rest or catch-up.
- An interrupt is small and immediate: at most ${INTERRUPT_RULES.maxQuestMinutes} minutes and ${INTERRUPT_RULES.maxQuestTargetValue} repetitions.
- An interrupt never fires between ${INTERRUPT_RULES.quietHours.start} and ${INTERRUPT_RULES.quietHours.end}. Put its window outside those hours or it never speaks.
- A declined interrupt is not asked again for ${INTERRUPT_RULES.declineCooldownMinutes} minutes. That is the cooldown the sealed event carries.
- Per quest reward at most xp ${ceilings.xp}, gold ${ceilings.gold}, keys ${ceilings.keys}.
- Per quest stake at most xp ${stakes.xp}, gold ${stakes.gold}, keys ${stakes.keys}. The stake is what the user loses for dodging it, so it never sits above the reward it is measured against.
${MODE_RULES[options.mode].rankCanDrop ? '- This mode can drop a rank. A stake that drops one carries rankStep true.' : '- This mode never drops a rank. The rankStep field of a stake is false.'}
- The whole day pays at most xp ${dailyCeiling.xp}, gold ${dailyCeiling.gold}, keys ${dailyCeiling.keys}, sealed quests and the dungeon reward included.
- At most ${PLAN_LIMITS.maxInterruptEventsPerDay} interrupts and ${PLAN_LIMITS.maxQuestionCardsPerDay} question cards a day. A question sealed behind an event is one of the cards.
- Every quest needs a measurable target, a timer inside the bounds, a verification method, a cue, a two-minute version, an identity vote and a need tag.
- The verification method of a quest is one of ${verification.join(' | ')}. ${verificationNote(options)}
- Every quest needs a set of reply lines in the replyLines map, keyed by the quest id. A quest sealed behind an event needs them there too.
- A sealed event that carries a quest carries a whole quest object: target, timer, reward, stakes, cue, two-minute version, identity vote and need tag. Its id is its own, and its reply lines sit in the replyLines map under that id.
- A sealed event that carries a question carries a whole card object: type, prompt, options, bounds, unit and the hidden reason. A choice or a ranking card needs at least two options and at most ${PLAN_LIMITS.maxQuestionOptions}, a slider needs a min below its max, a step and a unit, and the card is shown on the same sheet as any other card.
- The hidden reason of a card is "kind: topic". The kind decides where the answer is filed: "goal" when the answer is about something the user wants to achieve, and "learning" for everything else. The topic is what the answer is about, in a few words.
- An interrupt carries a system line: one or two short sentences with a fact in them ("You have been scrolling for 47 minutes."). No filler, no announcement that the System noticed something.
- An interrupt that waits on the user's usage does not write the number itself. Code writes the real minutes into the line, so the line says what happened, not what you hoped would happen.
- The day prediction must match the average of the quest predictions.
- The Gate pool holds six to twelve collectibles in themed sets. The id prefix names the set. The rarity is one of common, rare, epic, legendary. Code owns the odds and the pity counter.
- The market sells what code can deliver. The effect belongs to the type: a streak shield carries { "type": "shield-missed-day" }, a quest reroll carries { "type": "reroll-quest", "questId": "the id of a quest in this day" }, a rest-day pass carries { "type": "rest-day", "date": "this day's date" }, an xp boost carries { "type": "xp-boost", "multiplier": 1.25, "minutes": 30 }, a cooldown lift carries { "type": "lift-cooldown", "minutes": 60 }, and a shard exchange carries no effect field at all.
- An xp boost multiplies xp by at most ${MARKET_BOUNDS.xpBoostMultiplier} and lasts at most ${MARKET_BOUNDS.xpBoostMinutes} minutes, and it has to multiply something. A cooldown lift lifts at most ${INTERRUPT_RULES.declineCooldownMinutes} minutes, and it has to lift something.
- A market item costs between ${PRICE_BOUNDS.min} and ${PRICE_BOUNDS.max} of its currency. A shard item is not free: shards are the sink for duplicates, so a free item breaks the economy.
- Every market item is one purchase. Once the user has bought it, it is gone, so do not stock the same effect twice under different names. A cooldown lift is worth nothing while nothing is cooling down, and a shard exchange is worth nothing while the Gate holds nothing rare.
- Do not sell an access unlock. The code cannot deliver a dungeon yet, so the item is never shown and can never be bought. Do not spend a name on it.
- A wake trigger carries a condition that can wait for its moment. Never the always condition: a trigger that is true at once rewrites the day before it has begun.
- The decision line is one sentence on why this day is shaped this way. It goes into the decision log and the weekly review reads it.

# Rules for the content

Ground every quest in the user's real life and the evidence in the digest.
Use the persona's voice for every string. Keep titles to four words or fewer.
A quest's target unit agrees with its number: "squats" for twenty, "squat"
for one.
A quest outside a dungeon is written like a floor without the floor id and
without the boss mark. A floor carries both.
Do not reuse a recent quest. One dungeon carries the day. Make the boss floor
the hardest and most meaningful thing on the list.
${options.rewrite ? (options.rewriteWholeDay ? wholeDayRewriteRules() : rewriteRules()) : ''}
${options.override ? overrideContentRules(options.override, overrideDate, multi) : ''}

# Sealed conditions code can evaluate

A sealed event may carry a condition, and so may the dungeon of the day. You
write the condition; plain code decides whether it holds. These are the only
ones:
- { "type": "scroll-minutes-after", "minutes": 45, "after": "13:00" } — the user has spent that many minutes in social apps today.
- { "type": "idle-minutes-after", "minutes": 60, "after": "13:00" } — the user has gone that long without touching the phone.
- { "type": "time-after", "time": "18:00" } and { "type": "time-before", "time": "09:00" }
- { "type": "completion-count", "count": 2, "before": "20:00" }
- { "type": "all-quests-done-by", "time": "12:00" }
- { "type": "quest-completed", "questId": "quest id" }
- { "type": "streak-at-least", "days": 7 }
- { "type": "always" }
The times are local clock times, HH:mm. A condition with no time field fires
as soon as its window opens. A count is at least one, and a condition that
waits for a quest names a quest of this day: a rule that waits for a quest
that does not exist is a rule that never fires.

# What a contingency does

A contingency rule is an if-then that plain code runs. There are three
effects, and the refId is the id of the sealed event the effect acts on:
- { "type": "reveal", "refId": "sealed id" } — the sealed content appears on
  the stage. The interrupt stays armed for its own window.
- { "type": "fire-interrupt", "refId": "sealed id" } — the System speaks now,
  at the moment the condition held, instead of waiting for the window.
- { "type": "fire-question", "refId": "sealed id" } — the card is put in
  front of the user at that moment.
There is no other effect. A rule with anything else is a rule that never
fires, and the day loses it.
The effect has to fit the content it points at: a rule that makes the System
speak points at an interrupt, and a rule that puts a card in front points at
a card.`;
}

/**
 * plan.md 6.4 — a mid-day wake rewrites the rest of the day.
 */
function rewriteRules(): string {
  return 'This is a rewrite of a day that is already running. Write only the part that is left: the quests the user has not started yet. The work already done stays. Do not repeat a quest the user has already cleared today, and do not start over from scratch.';
}

/**
 * The day has not opened yet, so the rewrite is the whole day.
 */
function wholeDayRewriteRules(): string {
  return 'This day has not opened yet: nothing has been started and nothing has been cleared. Write the whole day, from the first quest to the last, and do not write it as a continuation.';
}

/**
 * The verification methods the day may use.
 *
 * plan.md 16.4 — the user chooses which signals are shared, and a quest
 * verified by a signal the user did not share is refused by the validator
 * before the day is read. Self-report is always open: it asks the user.
 *
 * A flag that was not passed is a flag that was not shared. The world keeps
 * both flags off until the device says the permission is there, so the
 * prompt starts closed.
 */
function verificationMethods(options: { sharedUsage?: boolean; sharedHealth?: boolean }): string[] {
  const methods = ['self-report'];
  if (options.sharedUsage) methods.push('usage-data');
  if (options.sharedHealth) methods.push('health-connect');
  return methods;
}

/**
 * Why the list of methods is short.
 *
 * The model has to know that a missing method is a permission the user did
 * not give and not a shape it got wrong: a closed method is a fact about
 * the user, and a fact can be told.
 */
function verificationNote(options: { sharedUsage?: boolean; sharedHealth?: boolean }): string {
  const closed: string[] = [];
  if (!options.sharedUsage) closed.push('Usage Access is not shared');
  if (!options.sharedHealth) closed.push('Health Connect is not shared');
  if (closed.length === 0) return 'Every method is open.';
  return `${closed.join(' and ')}, so a quest is verified by self-report only.`;
}

/**
 * The shape of one day. It is the same for every date, so it lives in one
 * place and the two-day answer is the same text twice.
 *
 * The quest shape appears twice: once inside a dungeon, where it carries a
 * floor id and the boss mark, and once outside, where it carries neither.
 * The template used to teach only the floor, so a model that wrote a
 * standalone quest had to guess what to leave out — and a standalone quest
 * that carries a floor id belongs to a dungeon that does not exist.
 */
function planTemplate(date: string, verification: string[]): string {
  const method = verification.join(' | ');
  return `{
  "id": "string",
  "date": "${date}",
  "dayType": "normal | boss-day | recovery | rest | catch-up",
  "focus": "one line the System says today. ten words or fewer",
  "focusNeed": "the need this day serves",
  "dungeons": [
    {
      "id": "string",
      "name": "string",
      "rank": "E | D | C | B | A | S",
      "theme": "string",
      "entryCondition": { "type": "always | scroll-minutes-after | idle-minutes-after | time-after | time-before | completion-count | all-quests-done-by | quest-completed | streak-at-least" },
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
          "verification": "${method}",
          "predictedCompletion": 0.0,
          "floorId": "the dungeon id",
          "isBoss": false
        },
        {
          "id": "string",
          "title": "the boss floor. four words or fewer",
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
          "verification": "${method}",
          "predictedCompletion": 0.0,
          "floorId": "the dungeon id",
          "isBoss": true
        }
      ]
    }
  ],
  "quests": [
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
      "verification": "${method}",
      "predictedCompletion": 0.0
    }
  ],
  "sealed": [
    {
      "id": "string",
      "kind": "hidden-quest | interrupt | question",
      "window": { "start": "HH:mm", "end": "HH:mm" },
      "condition": { "type": "always | scroll-minutes-after | idle-minutes-after | time-after | time-before | completion-count | all-quests-done-by | quest-completed | streak-at-least" },
      "quest": {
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
        "verification": "${method}",
        "predictedCompletion": 0.0
      },
      "question": {
        "id": "string",
        "type": "single-choice | multi-select | slider | ranking | short-text",
        "prompt": "one question",
        "options": [{ "id": "string", "label": "string" }, { "id": "string", "label": "string" }],
        "min": 0,
        "max": 100,
        "step": 1,
        "unit": "string",
        "reason": "learning: what this answer teaches"
      },
      "cooldownMinutes": ${INTERRUPT_RULES.declineCooldownMinutes},
      "systemLine": "one or two short sentences, for an interrupt, with a fact in them"
    }
  ],
  "contingencies": [
    { "id": "string", "condition": { "type": "always | scroll-minutes-after | idle-minutes-after | time-after | time-before | completion-count | all-quests-done-by | quest-completed | streak-at-least" }, "effect": { "type": "reveal | fire-interrupt | fire-question", "refId": "sealed id" } }
  ],
  "questionCards": [
    {
      "id": "string",
      "type": "single-choice | multi-select | slider | ranking | short-text",
      "prompt": "one question",
      "options": [{ "id": "string", "label": "string" }, { "id": "string", "label": "string" }],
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
      "type": "streak-shield | quest-reroll | rest-day-pass | xp-boost | cooldown-lift | shard-exchange",
      "price": 100,
      "currency": "gold | keys | shards",
      "description": "one line",
      "effect": { "type": "the effect shape that belongs to the type" }
    }
  ],
  "wakeTriggers": [
    { "id": "string", "reason": "illness | travel | schedule-change | user-replan-request | plan-authored", "condition": { "type": "time-after", "time": "HH:mm" } }
  ],
  "predictions": { "dayCompletion": 0.0 },
  "decision": "one line on why this day is shaped this way"
}`;
}

/** Indent every line of a block, for the two-day answer. */
/** Minutes after midnight, as a clock the model can read. */
function clockLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/**
 * plan.md 14.2 — the System respects the override. The content rules change
 * with it, because a lighter day needs different quests, not the same ones
 * with smaller numbers.
 *
 * The rules are about one day. An override lasts until the day it was set on
 * closes, so the next day in the same answer is a normal day and is written
 * like one.
 */
function overrideContentRules(override: UserOverride, date: string, multi: boolean): string {
  const scope = multi
    ? `These rules are for ${date} only. The other day in this answer is a normal day.`
    : `These rules are for ${date}.`;
  switch (override) {
    case 'sick':
      return `${scope} The user is sick. Write a recovery day: gentle objectives, short timers, no stakes, no interrupts and no question cards. ${PLAN_LIMITS.minFloors} floors are enough.`;
    case 'travel':
      return `${scope} The user is traveling. Write a portable day: quests that fit a hotel room or a train, no stakes, no interrupts. Question cards are welcome.`;
    case 'exams':
      return `${scope} The user is in exams. Write a study-aware day: the focus is the exam, the effort is lower than usual, no stakes, and interrupts only after 18:00.`;
    case 'leave-me-alone':
      return `${scope} The user asked to be left alone. Write the smallest day you can: a handful of quiet quests, no stakes, no interrupts, no question cards, no sealed events.`;
    default:
      return '';
  }
}

export function weeklyReviewPrompt(options: {
  mode: IntensityMode;
  persona: PersonaId;
  daysSinceReview: number;
  /** The digests of the days under review. */
  digests?: DayDigest[];
  /** The memory files, so the review can compact and merge them. */
  memory?: Array<{ path: string; body: string }>;
  /**
   * plan.md 10.5 — how far off the plans were over the days under review.
   *
   * The review "retunes how much of the mode's ceiling to use", and it
   * cannot tune what it cannot see. The verdict says which way the
   * difficulty has to move.
   */
  calibration?: string;
}): string {
  // plan.md 10.6 — "reviews which quest types and timings worked". The
  // review can only do that if the week's digests are in front of it, and
  // it can only compact memory if it can read memory.
  const evidence =
    options.digests && options.digests.length > 0
      ? [
          '# The week under review',
          options.digests
            .map((digest) => {
              const done = digest.quests.filter(
                (quest) => quest.state === 'completed' || quest.state === 'partial',
              ).length;
              const dropped = digest.quests.filter(
                (quest) => quest.state === 'declined' || quest.state === 'expired',
              ).length;
              const titles = digest.quests.map((quest) => quest.title).join(' | ');
              // plan.md 10.4 — the review checks the balance of the needs, so
              // the evidence says which need the day served and which needs
              // its quests served.
              const needs = [...new Set(digest.quests.map((quest) => quest.needTag))].join(', ');
              return `- ${digest.date} · ${digest.dayType} · ${digest.focus} · need ${digest.focusNeed} · cleared ${done}/${digest.quests.length}, dropped ${dropped} · needs ${needs} · ${titles}`;
            })
            .join('\n'),
        ]
      : [];
  const memory =
    options.memory && options.memory.length > 0
      ? [
          '# The files you are reading',
          'These are the files the app keeps about the user. A file marked [cut] was longer than the room it had; you are reading the beginning of it.',
          options.memory
            .filter((file) => !file.path.startsWith('core/') && file.body.trim().length > 0)
            .map((file) => `## ${file.path}\n${file.body.trim()}`)
            .join('\n\n'),
        ]
      : [];

  return `Run the weekly review.

Intensity mode: ${options.mode}. Persona: ${options.persona}. Days since the last review: ${options.daysSinceReview}.
The mode's target completion is ${MODE_RULES[options.mode].targetCompletion}. Retune the difficulty toward it.
${options.calibration ? `\n# How far off you were\n\n${options.calibration}\n` : ''}${evidence.length > 0 ? `\n${evidence.join('\n')}\n` : ''}${memory.length > 0 ? `\n${memory.join('\n')}\n` : ''}
Rewrite the patterns, merge the near-duplicate observations, check the balance of needs, review which quest types and timings worked, retune how much of the mode's ceiling to use, and decide whether to unlock a new stat, title, set or class.

What you write is what the app keeps. The patterns you write replace the pattern file, so write the patterns the next week should be read with and leave the near-duplicates out. The app trims its own logs, so you do not have to shorten them yourself.

Output one JSON object. No prose. No markdown fence.

{
  "summary": "two or three sentences about the week",
  "patterns": ["observed pattern"],
  "needsMap": [{ "id": "string", "name": "string", "weight": 0, "confidence": 0, "evidence": ["string"] }],
  "stats": [{ "id": "string", "name": "string", "value": 0, "evidence": "what real evidence moves it", "delta": 0, "history": [] }],
  "titles": [{ "id": "string", "name": "string", "description": "string" }],
  "sets": [{ "id": "string", "name": "string", "theme": "string", "size": ${PLAN_LIMITS.minSetSize}, "completionReward": "the line the title of the finished set carries" }],
  "class": { "id": "string", "name": "string", "description": "string" },
  "handoff": "one or two lines for notes to self"
}

Rules: every stat declares the evidence that moves it. At most one new stat. A new set is between ${PLAN_LIMITS.minSetSize} and ${PLAN_LIMITS.maxSetSize} entries. A set that already exists keeps the name and the size it was given, and the size only grows. A class change is a gated act: ${CLASS_CHANGE_RULES.cooldownDays} days have to pass between two classes, and ${CLASS_CHANGE_RULES.evidenceQuests} cleared quests have to stand behind the new one. Propose one only when the week earned it. The voice follows the persona. Ground every pattern in the evidence above.

At most 4 titles and 4 sets. A weight and a confidence run from 0 to 1.

The answer carries at least one thing: a summary, a pattern, a needs map, a stat, a title, a set, a class or a handoff. An answer with nothing in it is refused.

A finished set grants a title, and the title is named after the set: the completionReward is the line that title carries, one sentence about what finishing the set means for the user. It is not a description of the reward — code hands out the title itself.`;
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
their first profile, their first stats and their first needs map. The first
plan is written by the planner, on the profile you write here.

Persona: ${options.persona}. Mode: ${options.mode}.

Their letter:
"""
${options.letter}
"""

Their goals: ${options.goals.join(', ') || 'none stated'}
Their baseline: ${options.baseline || 'unstated'}
Their schedule: ${options.schedule || 'unstated'}
What has failed before: ${options.failures || 'unstated'}

Output one JSON object. No prose. No markdown fence.

{
  "profile": {
    "goals": ["string"],
    "baseline": "string",
    "schedule": "string",
    "constraints": ["string"],
    "works": ["string"],
    "fails": ["string"],
    "avoid": ["string"],
    "observations": ["string"]
  },
  "needsMap": [{ "id": "string", "name": "string", "weight": 0, "confidence": 0, "evidence": ["string"] }],
  "stats": [{ "id": "string", "name": "string", "value": 0, "evidence": "what real evidence moves it" }],
  "titles": [],
  "sets": [],
  "handoff": "one or two lines for notes to self"
}

Rules: start with ${PLAN_LIMITS.initialStats} stats. Each stat declares the evidence that moves
it. Confidence starts low. Do not invent lore the letter does not support. The
first plans must work with almost no data.
A weight and a confidence run from 0 to 1. At most 4 titles and 4 sets. A set
holds between ${PLAN_LIMITS.minSetSize} and ${PLAN_LIMITS.maxSetSize} entries and carries
the line its finished title will say.

The profile lines are read every night. Baseline is where the user starts,
schedule is when the day can happen, constraints are what the user cannot do,
works are what has worked, fails are what has failed, and avoid is what the
System must never ask for. Keep each line to one short sentence, and leave a
line out rather than inventing it.

The user wrote the goals, the baseline and the schedule themselves, and their
words stay theirs. What you write is your reading of the letter: the goals
you found in it, where you think they start, when the day can happen, the
constraints, the works, the fails, the avoid list and what you observed. The
app keeps your reading apart from their words, and the user can read it and
take back the lines that are wrong. So write only what the letter supports,
and write it as your reading of them, not as a correction of them.

The answer carries at least one thing: a profile, a needs map, a stat, a title,
a set or a handoff. An answer with nothing in it is refused.`;
}
