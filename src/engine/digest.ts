/**
 * THE SYSTEM — the day digest.
 *
 * Source of truth: docs/plan.md 6.3 step 1 ("Digest built. Code compiles the
 * day: per-quest outcomes and timings, predictions versus actuals, the usage
 * digest (only if permitted), the user's debrief inputs, and days_missed"),
 * 5.5 (return flow) and 16.4 (the planner sees a summarized digest, never a
 * raw app list).
 */

import type {
  DayDigest,
  DayRuntime,
  DayType,
  DebriefInput,
  DungeonRuntime,
  DungeonState,
  HealthDigest,
  Plan,
  QuestRuntime,
  QuestState,
  RollTier,
  UsageDigest,
} from './types';
import {
  DAY_TYPES as DAY_TYPE_LIST,
  DUNGEON_STATES as DUNGEON_STATE_LIST,
  QUEST_STATES as QUEST_STATE_LIST,
} from './types';
import { sanitizeText } from './sanitize';

export interface DigestInput {
  plan: Plan;
  day: DayRuntime;
  quests: QuestRuntime[];
  dungeons: DungeonRuntime[];
  debrief?: DebriefInput;
  usage?: UsageDigest;
  health?: HealthDigest;
  daysMissed: number;
  rewards: { xp: number; gold: number; keys: number };
  penalties: { xp: number; gold: number; rankDrop: boolean };
  /** Set when the day was opened but produced no activity at all. */
  label?: string;
}

export function buildDayDigest(input: DigestInput): DayDigest {
  // The lookup covers the sealed content too. A revealed interrupt is a
  // quest the day held, so the digest has to be able to name it — the raw
  // id would tell the planner nothing.
  const questById = new Map(
    [
      ...input.plan.dungeons.flatMap((dungeon) => dungeon.floors),
      ...input.plan.quests,
      ...input.plan.sealed.flatMap((event) => (event.quest ? [event.quest] : [])),
    ].map((quest) => [quest.id, quest]),
  );

  const quests = input.quests.map((runtime) => {
    const quest = questById.get(runtime.questId);
    const actual = runtime.state === 'completed' ? 1 : runtime.state === 'partial' ? 0.5 : 0;
    return {
      questId: runtime.questId,
      /**
       * The digest is written down and read back.
       *
       * Every file the day is filed into is line-based: one line is one
       * record, and the search index reads them a line at a time. So the
       * words the digest carries are one line each, whatever wrote them —
       * the plan, the user's own note, or a day that was opened and did
       * nothing in it.
       */
      title: sanitizeText(quest?.title ?? runtime.questId),
      // plan.md 10.4 — the review checks the balance of the needs, so the
      // digest has to say which need each quest served.
      needTag: sanitizeText(quest?.needTag ?? 'unstated'),
      // plan.md 11 — the vote the quest casts for who the user is becoming.
      // The digest is the record of the day, so the vote belongs here.
      ...(quest?.identityVote ? { identityVote: sanitizeText(quest.identityVote) } : {}),
      state: runtime.state,
      predicted: quest?.predictedCompletion ?? 0,
      actual,
      startedAt: runtime.startedAt,
      completedAt: runtime.completedAt,
      usedTwoMinute: runtime.usedTwoMinute,
      roll: runtime.roll,
    };
  });

  const dungeons = input.dungeons.map((runtime) => {
    const dungeon = input.plan.dungeons.find((entry) => entry.id === runtime.dungeonId);
    return {
      dungeonId: runtime.dungeonId,
      name: sanitizeText(dungeon?.name ?? runtime.dungeonId),
      // The theme travels with the name: the dungeon and what it was about.
      theme: sanitizeText(dungeon?.theme ?? ''),
      state: runtime.state,
      floorsCleared: runtime.currentFloorIndex,
      floorsTotal: dungeon?.floors.length ?? 0,
    };
  });

  const digest: DayDigest = {
    date: input.plan.date,
    dayType: input.plan.dayType,
    focus: sanitizeText(input.plan.focus),
    focusNeed: sanitizeText(input.plan.focusNeed),
    daysMissed: input.daysMissed,
    quests,
    dungeons,
    rewards: input.rewards,
    penalties: input.penalties,
  };

  if (input.debrief) {
    digest.debrief = {
      ...(input.debrief.note !== undefined ? { note: sanitizeText(input.debrief.note) } : {}),
      ...(input.debrief.mood !== undefined ? { mood: sanitizeText(input.debrief.mood) } : {}),
    };
  }
  if (input.usage) digest.usage = input.usage;
  if (input.health) digest.health = input.health;
  if (input.label) digest.label = sanitizeText(input.label);

  return digest;
}

/**
 * plan.md 5.5 edge case — a day the user opened but did nothing in is
 * labelled so the AI does not read it as strong evidence about ability.
 * A quest that was only offered, and then expired at close, is not activity.
 * A quest that was dodged is: the user made a choice about it, and the
 * System wrote that choice down.
 */
export function dayLabel(
  quests: QuestRuntime[],
  day: DayRuntime,
): string | undefined {
  const anyActivity = quests.some(
    (runtime) =>
      (runtime.state !== 'offered' && runtime.state !== 'rerolled') ||
      (runtime.declines ?? 0) > 0,
  );
  if (!anyActivity && day.openedAt) return 'opened, no activity';
  return undefined;
}

/* ------------------------------------------------------------------ *
 * Reading a stored digest back
 * ------------------------------------------------------------------ */

/**
 * The words the reader checks a stored value against.
 *
 * The day types and the states are written down once, in `types.ts`, and read
 * from there: a state the engine gains is a state this reader accepts, and a
 * copy of the list here was a list that could fall behind the engine.
 */
const DAY_TYPES: DayType[] = [...DAY_TYPE_LIST];
const QUEST_STATES: QuestState[] = [...QUEST_STATE_LIST];
const DUNGEON_STATES: DungeonState[] = [...DUNGEON_STATE_LIST];
const ROLL_TIERS: RollTier[] = ['normal', 'bonus', 'critical'];

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * A piece of text from a stored digest.
 *
 * The digest is written down and read back, and the files it is filed into
 * are line-based. So the text is put on one line here, whatever wrote it: a
 * save from an older version, or a file that was written by something else.
 */
function asText(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || value.length === 0) return fallback;
  return sanitizeText(value) || fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asOneOf<T extends string>(value: unknown, allowed: T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/**
 * Repair a digest that was stored by an older version of the app.
 *
 * The world is saved as JSON and read back exactly as it was written. A
 * digest written before the need tags existed comes back without them, and
 * the weekly review prints "need undefined" for every day of the week — the
 * review cannot check the balance of the needs when the days do not say
 * which need they served.
 *
 * The repair fills in what a newer version added and keeps everything the
 * older version wrote. A digest without a date is not a day, and it is
 * dropped: a history entry the planner cannot place is worse than no entry.
 */
export function migrateDigest(raw: unknown): DayDigest | null {
  const digest = asObject(raw);
  const date = digest.date;
  if (typeof date !== 'string' || date.length === 0) return null;

  const quests = asArray(digest.quests).map((value) => {
    const quest = asObject(value);
    return {
      questId: asText(quest.questId, 'unknown'),
      title: asText(quest.title, 'unknown'),
      // The need a quest served. A digest written before the tag existed
      // says "unstated" rather than nothing: the review can see that the
      // day did not say, and it does not read the gap as a need.
      needTag: asText(quest.needTag, 'unstated'),
      // The vote the quest cast. A day written before the votes were kept
      // comes back without them, and the file says so rather than pretending.
      ...(typeof quest.identityVote === 'string' && quest.identityVote.trim().length > 0
        ? { identityVote: sanitizeText(quest.identityVote) }
        : {}),
      state: asOneOf(quest.state, QUEST_STATES, 'declined'),
      predicted: asNumber(quest.predicted, 0),
      actual: asNumber(quest.actual, 0),
      ...(typeof quest.startedAt === 'number' ? { startedAt: quest.startedAt } : {}),
      ...(typeof quest.completedAt === 'number' ? { completedAt: quest.completedAt } : {}),
      ...(typeof quest.usedTwoMinute === 'boolean' ? { usedTwoMinute: quest.usedTwoMinute } : {}),
      ...(quest.roll !== undefined
        ? { roll: asOneOf(quest.roll, ROLL_TIERS, 'normal') }
        : {}),
    };
  });

  const dungeons = asArray(digest.dungeons).map((value) => {
    const dungeon = asObject(value);
    return {
      dungeonId: asText(dungeon.dungeonId, 'unknown'),
      name: asText(dungeon.name, 'unknown'),
      // The theme travels with the name: the dungeon and what it was about.
      theme: typeof dungeon.theme === 'string' ? sanitizeText(dungeon.theme) : '',
      state: asOneOf(dungeon.state, DUNGEON_STATES, 'collapsed'),
      floorsCleared: asNumber(dungeon.floorsCleared, 0),
      floorsTotal: asNumber(dungeon.floorsTotal, 0),
    };
  });

  const rewards = asObject(digest.rewards);
  const penalties = asObject(digest.penalties);

  const repaired: DayDigest = {
    date,
    dayType: asOneOf(digest.dayType, DAY_TYPES, 'normal'),
    focus: asText(digest.focus, ''),
    focusNeed: asText(digest.focusNeed, 'unstated'),
    daysMissed: asNumber(digest.daysMissed, 0),
    quests,
    dungeons,
    rewards: {
      xp: asNumber(rewards.xp, 0),
      gold: asNumber(rewards.gold, 0),
      keys: asNumber(rewards.keys, 0),
    },
    penalties: {
      xp: asNumber(penalties.xp, 0),
      gold: asNumber(penalties.gold, 0),
      rankDrop: penalties.rankDrop === true,
    },
  };

  if (digest.debrief && typeof digest.debrief === 'object') {
    const debrief = digest.debrief as DebriefInput;
    repaired.debrief = {
      ...(typeof debrief.note === 'string' ? { note: sanitizeText(debrief.note) } : {}),
      ...(typeof debrief.mood === 'string' ? { mood: sanitizeText(debrief.mood) } : {}),
    };
  }
  if (digest.usage && typeof digest.usage === 'object') {
    repaired.usage = digest.usage as UsageDigest;
  }
  if (digest.health && typeof digest.health === 'object') {
    repaired.health = digest.health as HealthDigest;
  }
  if (typeof digest.label === 'string') repaired.label = sanitizeText(digest.label);

  return repaired;
}

/**
 * Repair every digest the world holds.
 *
 * A day without a date is dropped. A day that cannot be read is one broken
 * day, not a broken history.
 */
export function migrateDigests(raw: unknown): DayDigest[] {
  const out: DayDigest[] = [];
  for (const value of asArray(raw)) {
    const digest = migrateDigest(value);
    if (digest) out.push(digest);
  }
  return out;
}
