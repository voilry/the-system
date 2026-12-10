/**
 * THE SYSTEM — day-scoped identifiers.
 *
 * The world keeps one runtime table for the quests of the day, one table for
 * the dungeons, one list for the interrupts, one queue for the question cards
 * and one list of spent wake triggers. An id is therefore a key in a shared
 * table, and the model is free to write "q1" in two days of the same plan
 * book. The starter plan does exactly that: every starter day reuses the
 * same quest ids.
 *
 * plan.md 6.2 (one or two days per plan) and 5.2 (the day is the unit of
 * truth) mean two days can sit in the book side by side. Their ids must not
 * collide, or one day's runtime overwrites the other's and the work of the
 * first day disappears.
 *
 * The rule is deliberately narrow. Only the ids that live inside a day are
 * scoped. The gate pool and the market stock are cross-day objects — the gate
 * remembers what it pulled and the market remembers what it sold — so their
 * ids are never touched.
 *
 * The renaming happens only where an id really collides, so a world with one
 * day keeps the ids the model wrote.
 */

import type { Plan, Quest } from './types';
import { MAX_ID_LENGTH } from './planSchema';

/**
 * An id that still fits inside the bound.
 *
 * The app's own renames — a fallback, a day-scoped copy — add a suffix to an
 * id the model wrote. The result has to stay inside the same bound the
 * schema holds the model to, or a plan the app renamed would fail the
 * validator the next time it is checked, and a renamed plan is checked: the
 * fallback of a night is built from the last plan and validated again.
 */
export function boundedId(base: string, suffix: string): string {
  const room = MAX_ID_LENGTH - suffix.length;
  const head = base.slice(0, Math.max(1, room)).replace(/[.~:_-]+$/, '');
  return `${head || 'plan'}${suffix}`;
}

/**
 * Every id that belongs to a single day and is used as a key in a shared
 * table.
 *
 * Gate pool items and market stock are deliberately absent: they are
 * cross-day objects.
 */
export function dayScopedIds(plan: Plan): Set<string> {
  const ids = new Set<string>();
  for (const dungeon of plan.dungeons) {
    ids.add(dungeon.id);
    for (const floor of dungeon.floors) ids.add(floor.id);
  }
  for (const quest of plan.quests) ids.add(quest.id);
  for (const event of plan.sealed) {
    ids.add(event.id);
    if (event.quest) ids.add(event.quest.id);
    if (event.question) ids.add(event.question.id);
  }
  for (const card of plan.questionCards) ids.add(card.id);
  for (const trigger of plan.wakeTriggers) ids.add(trigger.id);
  // A reply line is keyed by the quest it belongs to. A key without a quest
  // is dead weight, but it still has to stay out of the way.
  for (const questId of Object.keys(plan.replyLines)) ids.add(questId);
  return ids;
}

/** The ids used by every plan in the book, except the one on a given date. */
export function bookIds(plans: Record<string, Plan>, exceptDate?: string): Set<string> {
  const ids = new Set<string>();
  for (const [date, plan] of Object.entries(plans)) {
    if (date === exceptDate) continue;
    for (const id of dayScopedIds(plan)) ids.add(id);
  }
  return ids;
}

/**
 * Give a plan ids that no other day in the book uses.
 *
 * Only the ids that collide are renamed. Everything that points at them —
 * the reply lines, the contingency conditions, the market effects — moves
 * with them, so the plan stays internally consistent.
 */
export function uniquePlanIds(plan: Plan, used: ReadonlySet<string>): Plan {
  const collisions = new Set<string>();
  for (const id of dayScopedIds(plan)) {
    if (used.has(id)) collisions.add(id);
  }
  if (collisions.size === 0) return plan;

  const rename = new Map<string, string>();
  const taken = new Set<string>(used);
  // The plan's own ids are taken too: a rename must not land on an id the
  // plan already uses.
  for (const id of dayScopedIds(plan)) taken.add(id);

  for (const id of collisions) {
    let candidate = boundedId(id, `~${plan.date}`);
    let counter = 2;
    while (taken.has(candidate)) {
      candidate = boundedId(id, `~${plan.date}~${counter}`);
      counter += 1;
    }
    taken.add(candidate);
    rename.set(id, candidate);
  }

  const map = (id: string): string => rename.get(id) ?? id;

  const remapQuest = (quest: Quest): Quest => ({
    ...quest,
    id: map(quest.id),
    ...(quest.floorId !== undefined ? { floorId: map(quest.floorId) } : { floorId: undefined }),
  });

  const replyLines: Plan['replyLines'] = {};
  for (const [questId, set] of Object.entries(plan.replyLines)) {
    replyLines[map(questId)] = set;
  }

  const remapCondition = (
    condition: Plan['contingencies'][number]['condition'] | undefined,
  ): Plan['contingencies'][number]['condition'] | undefined => {
    if (!condition) return undefined;
    if (condition.type !== 'quest-completed') return condition;
    return { ...condition, questId: map(condition.questId) };
  };

  return {
    ...plan,
    dungeons: plan.dungeons.map((dungeon) => ({
      ...dungeon,
      id: map(dungeon.id),
      floors: dungeon.floors.map(remapQuest),
    })),
    quests: plan.quests.map(remapQuest),
    sealed: plan.sealed.map((event) => ({
      ...event,
      id: map(event.id),
      ...(event.quest ? { quest: remapQuest(event.quest) } : {}),
      ...(event.question ? { question: { ...event.question, id: map(event.question.id) } } : {}),
      ...(event.condition ? { condition: remapCondition(event.condition) } : {}),
    })),
    contingencies: plan.contingencies.map((rule) => ({
      ...rule,
      condition: remapCondition(rule.condition) ?? rule.condition,
      effect: { ...rule.effect, refId: map(rule.effect.refId) },
    })),
    questionCards: plan.questionCards.map((card) => ({ ...card, id: map(card.id) })),
    wakeTriggers: plan.wakeTriggers.map((trigger) => ({
      ...trigger,
      id: map(trigger.id),
      ...(trigger.condition ? { condition: remapCondition(trigger.condition) } : {}),
    })),
    marketStock: plan.marketStock.map((item) => ({
      ...item,
      ...(item.effect?.type === 'reroll-quest'
        ? { effect: { ...item.effect, questId: map(item.effect.questId) } }
        : {}),
    })),
    replyLines,
  };
}
