/**
 * THE SYSTEM — starter plans.
 *
 * Source of truth: docs/plan.md 18 ("Model unreachable: pre-generated fallback
 * content keeps the day running") and 6.3b ("Code runs a scaled-down version
 * of the previous plan so the world never goes dark").
 *
 * A starter plan is authored locally, shaped by the user's goals, persona and
 * mode. It always passes the validator, so the app is usable before a
 * provider is configured and whenever the model is unreachable.
 */

import { TIMER_BOUNDS } from './budgets';
import { STARTER_GATE_POOL } from './gatePool';
import { overrideRules } from './overrides';
import type {
  FallbackReason,
  PersonaId,
  Plan,
  Quest,
  Rank,
  ReplyLineSet,
  UserOverride,
} from './types';

const PERSONA_LINES: Record<PersonaId, ReplyLineSet> = {
  system: {
    onTime: 'Logged.',
    late: 'Late. Logged anyway.',
    partial: 'Half logged.',
    streak: 'Streak holds.',
    personalBest: 'Best yet.',
    dodged: 'Skipped. The stake applies.',
  },
  sarcastic: {
    onTime: 'Logged. Miracles happen.',
    late: 'Late. The clock had opinions.',
    partial: 'Half logged. Half not.',
    streak: 'Streak holds. Annoying, but true.',
    personalBest: 'New best. Put that in the record.',
    dodged: 'Skipped. It cost you.',
  },
  cute: {
    onTime: 'Logged! The dungeon smiles.',
    late: 'Late, but logged. We forgive you.',
    partial: 'Half logged. Half is still a win.',
    streak: 'Streak holds! Keep going.',
    personalBest: 'A new best! So proud.',
    dodged: 'Aww, skipped. That is minus xp.',
  },
};

const GOAL_TEMPLATES: Array<{ title: string; objective: string; unit: string; value: number; cue: string; vote: string }> = [
  {
    title: 'Move the body',
    objective: 'Walk far enough to count it.',
    unit: 'minutes',
    value: 20,
    cue: 'After your first glass of water.',
    vote: 'Someone who moves: vote cast.',
  },
  {
    title: 'Work the craft',
    objective: 'One focused block on the thing that matters.',
    unit: 'minutes',
    value: 25,
    cue: 'Phone face down. One block only.',
    vote: 'Someone who finishes: vote cast.',
  },
  {
    title: 'Close the loop',
    objective: 'Handle the small task you keep postponing.',
    unit: 'task',
    value: 1,
    cue: 'Before you open another app.',
    vote: 'Someone who finishes small things: vote cast.',
  },
  {
    title: 'Read it through',
    objective: 'Read without a screen in the other hand.',
    unit: 'pages',
    value: 10,
    cue: 'Sitting down, before the day gets loud.',
    vote: 'Someone who pays attention: vote cast.',
  },
  {
    title: 'Rest on purpose',
    objective: 'Lie down without a task attached to it.',
    unit: 'minutes',
    value: 15,
    cue: 'After the evening meal.',
    vote: 'Someone who can stop: vote cast.',
  },
];

function pickGoals(goals: string[], count: number): typeof GOAL_TEMPLATES {
  const shuffled = [...goals];
  const chosen: typeof GOAL_TEMPLATES = [];
  for (const goal of shuffled) {
    const template = GOAL_TEMPLATES.find(
      (entry) => !chosen.includes(entry) && entry.title.toLowerCase() !== goal.toLowerCase(),
    );
    if (template) chosen.push(template);
    if (chosen.length >= count) break;
  }
  for (const template of GOAL_TEMPLATES) {
    if (chosen.length >= count) break;
    if (!chosen.includes(template)) chosen.push(template);
  }
  return chosen;
}

export interface StarterPlanInput {
  date: string;
  goals: string[];
  persona: PersonaId;
  /** 'standard' | 'hard' | 'no-mercy'. */
  mode: 'standard' | 'hard' | 'no-mercy';
  /** Scales effort and rewards up or down. */
  intensity?: number;
  /**
   * The rank the user holds today.
   *
   * plan.md 7.2 — the rank of the dungeon follows the rank of the user, and
   * the letter beside the dungeon's name is on the screen. The starter day is
   * no different: a new user walks an E-rank dungeon, and the letter says so.
   */
  rank?: Rank;
  /**
   * The override the user set for the day.
   *
   * The starter plan is the day the app runs when no model is there, so it
   * has to honour the override too: a user who says "I am sick" gets a light
   * day from the local content as well, not only from the model.
   */
  override?: UserOverride;
  /**
   * Why the day is a fallback.
   *
   * The starter day is the day the app runs when the model could not write
   * one. The reason is carried so the screen can say which of the three
   * failures it was: the model was unreachable, the answer did not fit, or
   * the budget would not pay for the call.
   */
  fallbackReason?: FallbackReason;
}

/**
 * Build a plan that is guaranteed to pass the validator. It is the content
 * the world falls back to.
 */
export function buildStarterPlan(input: StarterPlanInput): Plan {
  const rules = overrideRules(input.override);
  const base = input.intensity ?? 1;
  // The override makes the day lighter: the effort shrinks with it. The
  // rewards do not shrink: an override is not a punishment.
  const effort = base * rules.effortFactor;
  // A lighter day is a shorter one: two floors instead of three, and no
  // quest outside the dungeon.
  const light = rules.effortFactor < 1;
  const lines = PERSONA_LINES[input.persona];

  const templates = pickGoals(input.goals, 3);
  const bossTemplate = templates[2] ?? GOAL_TEMPLATES[0]!;

  const minutesFor = (value: number, kind: 'start-within' | 'finish-by') =>
    Math.max(
      TIMER_BOUNDS[kind].min,
      Math.min(
        TIMER_BOUNDS[kind].max,
        Math.round((value * 1.5 + 10) * effort),
      ),
    );

  /**
   * The target follows the timer.
   *
   * A target of twenty minutes cannot sit inside a twelve minute timer: the
   * validator refuses it, and a starter plan that fails the validator is not
   * a starter plan.
   */
  const targetFor = (value: number, unit: string, minutes: number) =>
    unit.toLowerCase().includes('minute') ? Math.min(value, minutes) : value;

  const rewardFor = (baseReward: number) => ({
    xp: Math.max(5, Math.round(baseReward * base)),
    gold: Math.max(2, Math.round(baseReward * 0.5 * base)),
    keys: 1,
  });

  const floorOneMinutes = minutesFor(templates[0]?.value ?? 20, 'start-within');
  const floorOne = makeQuest({
    id: 'starter-f1',
    title: templates[0]?.title ?? 'Move the body',
    objective: templates[0]?.objective ?? 'Walk far enough to count it.',
    target: {
      value: targetFor(templates[0]?.value ?? 20, templates[0]?.unit ?? 'minutes', floorOneMinutes),
      unit: templates[0]?.unit ?? 'minutes',
    },
    timer: { kind: 'start-within', minutes: floorOneMinutes },
    reward: rewardFor(40),
    cue: templates[0]?.cue ?? 'After your first glass of water.',
    vote: templates[0]?.vote ?? 'Someone who moves: vote cast.',
    floorId: 'starter-d1',
    ...(rules.voidStakes ? { noStakes: true } : {}),
  });

  const floorTwoMinutes = minutesFor(templates[1]?.value ?? 25, 'finish-by');
  const floorTwo = makeQuest({
    id: 'starter-f2',
    title: templates[1]?.title ?? 'Work the craft',
    objective: templates[1]?.objective ?? 'One focused block on the thing that matters.',
    target: {
      value: targetFor(templates[1]?.value ?? 25, templates[1]?.unit ?? 'minutes', floorTwoMinutes),
      unit: templates[1]?.unit ?? 'minutes',
    },
    timer: { kind: 'finish-by', minutes: floorTwoMinutes, deadline: '21:00' },
    reward: rewardFor(50),
    cue: templates[1]?.cue ?? 'Phone face down. One block only.',
    vote: templates[1]?.vote ?? 'Someone who finishes: vote cast.',
    floorId: 'starter-d1',
    ...(rules.voidStakes ? { noStakes: true } : {}),
  });

  const bossMinutes = minutesFor(bossTemplate.value, 'finish-by');
  const boss = makeQuest({
    id: 'starter-b1',
    title: bossTemplate.title,
    objective: bossTemplate.objective,
    target: {
      value: targetFor(bossTemplate.value, bossTemplate.unit, bossMinutes),
      unit: bossTemplate.unit,
    },
    timer: { kind: 'finish-by', minutes: bossMinutes, deadline: '22:00' },
    reward: rewardFor(70),
    cue: bossTemplate.cue,
    vote: bossTemplate.vote,
    floorId: 'starter-d1',
    isBoss: true,
    ...(rules.voidStakes ? { noStakes: true } : {}),
  });

  const standaloneMinutes = minutesFor(15, 'start-within');
  const standalone = makeQuest({
    id: 'starter-s1',
    title: 'Put the phone down',
    objective: 'Fifteen minutes without the phone in your hand.',
    target: { value: targetFor(15, 'minutes', standaloneMinutes), unit: 'minutes' },
    timer: { kind: 'start-within', minutes: standaloneMinutes },
    reward: rewardFor(30),
    cue: 'When you sit down to eat.',
    vote: 'Someone who chooses: vote cast.',
    ...(rules.voidStakes ? { noStakes: true } : {}),
  });

  const floors = light ? [floorOne, boss] : [floorOne, floorTwo, boss];
  const outside = light ? [] : [standalone];
  const quests = [...floors, ...outside];

  const replyLines: Record<string, ReplyLineSet> = {};
  for (const quest of quests) replyLines[quest.id] = lines;

  const plan: Plan = {
    id: `starter-${input.date}`,
    date: input.date,
    dayType: light ? 'recovery' : 'normal',
    focus: light ? 'Two floors. That is enough.' : 'Three floors and one promise.',
    focusNeed: input.goals[0] ?? 'physiological',
    dungeons: [
      {
        id: 'starter-d1',
        name: 'The Long Hall',
        // The dungeon is ranked where the user stands.
        rank: input.rank ?? 'E',
        theme: 'the day ahead',
        reward: rewardFor(60),
        window: { start: '06:00', end: '22:00' },
        floors,
      },
    ],
    quests: outside,
    sealed: [],
    contingencies: [],
    questionCards: rules.suppressQuestions
      ? []
      : [
          {
            id: 'starter-q1',
            type: 'single-choice',
            prompt: 'How is the energy today?',
            options: [
              { id: 'high', label: 'High' },
              { id: 'even', label: 'Even' },
              { id: 'low', label: 'Low' },
            ],
            reason: 'learning: daily energy',
          },
        ],
    replyLines,
    gateTheme: 'Hall relics',
    gatePool: STARTER_GATE_POOL,
    marketStock: [
      {
        id: 'starter-m1',
        name: 'Streak shield',
        type: 'streak-shield',
        price: 400,
        currency: 'gold',
        description: 'Absorbs one missed day.',
        effect: { type: 'shield-missed-day' },
      },
      {
        id: 'starter-m2',
        name: 'Two-minute reroll',
        type: 'quest-reroll',
        price: 250,
        currency: 'gold',
        description: 'Swap a quest for its smaller version.',
        // The reroll names a quest of this day. A light day has fewer of
        // them, so the name follows the day.
        effect: { type: 'reroll-quest', questId: quests[0]?.id ?? 'starter-f1' },
      },
    ],
    wakeTriggers: [],
    predictions: { dayCompletion: 0.75 },
    // plan.md 18 — pre-generated content. The day says what it is.
    fallback: true,
    ...(input.fallbackReason ? { fallbackReason: input.fallbackReason } : {}),
    state: 'validated',
  };

  return plan;
}

/**
 * The title of the two-minute version.
 *
 * design.md 16.3 — a title is four words or fewer. "Two-minute" is worth
 * saying, but not at the cost of a title that breaks the rule: when the
 * quest's own title is already four words, the small version keeps it and
 * the clock says how small it is.
 */
function twoMinuteTitle(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean).map((word) => word.toLowerCase());
  if (words.length <= 3) return `Two-minute ${words.join(' ')}`;
  return words.join(' ');
}

function makeQuest(input: {
  id: string;
  title: string;
  objective: string;
  target: { value: number; unit: string };
  timer: Quest['timer'];
  reward: Quest['reward'];
  cue: string;
  vote: string;
  floorId?: string;
  isBoss?: boolean;
  /** An override voids the stakes, so the plan does not promise one. */
  noStakes?: boolean;
}): Quest {
  return {
    id: input.id,
    title: input.title,
    objective: input.objective,
    target: input.target,
    timer: input.timer,
    reward: input.reward,
    ...(input.noStakes
      ? {}
      : { stakes: { xp: Math.round(input.reward.xp * 0.25), gold: Math.round(input.reward.gold * 0.25), keys: 0 } }),
    cue: input.cue,
    twoMinute: {
      title: twoMinuteTitle(input.title),
      objective: 'Do the smallest version that still counts.',
      target: { value: 2, unit: 'minutes' },
    },
    identityVote: input.vote,
    needTag: 'physiological',
    verification: 'self-report',
    predictedCompletion: 0.78,
    ...(input.floorId ? { floorId: input.floorId } : {}),
    ...(input.isBoss ? { isBoss: true } : {}),
  };
}
