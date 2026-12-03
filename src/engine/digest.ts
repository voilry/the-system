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
  DebriefInput,
  DungeonRuntime,
  HealthDigest,
  Plan,
  QuestRuntime,
  UsageDigest,
} from './types';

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
      title: quest?.title ?? runtime.questId,
      // plan.md 10.4 — the review checks the balance of the needs, so the
      // digest has to say which need each quest served.
      needTag: quest?.needTag ?? 'unstated',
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
      name: dungeon?.name ?? runtime.dungeonId,
      // The theme travels with the name: the chain and what it was about.
      theme: dungeon?.theme ?? '',
      state: runtime.state,
      floorsCleared: runtime.currentFloorIndex,
      floorsTotal: dungeon?.floors.length ?? 0,
    };
  });

  const digest: DayDigest = {
    date: input.plan.date,
    dayType: input.plan.dayType,
    focus: input.plan.focus,
    focusNeed: input.plan.focusNeed,
    daysMissed: input.daysMissed,
    quests,
    dungeons,
    rewards: input.rewards,
    penalties: input.penalties,
  };

  if (input.debrief) digest.debrief = input.debrief;
  if (input.usage) digest.usage = input.usage;
  if (input.health) digest.health = input.health;
  if (input.label) digest.label = input.label;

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
