/**
 * THE SYSTEM — the starter Gate pool.
 *
 * Source of truth: docs/plan.md 9.3 ("The AI fills the loot pool with items
 * themed to that user's world") and 9.4 (sets of six to twelve items).
 *
 * The AI owns the loot, but the world must never be empty: the Gate is the
 * one place where a day of effort turns into something visible, and a Gate
 * with no pool is a dead screen. This code-owned pool is the floor. When the
 * planner writes its own pool, those items are merged in on top of it.
 *
 * The odds, the pity counter and the caps stay in code (gates.ts).
 */

import type { CodexSet, GatePoolItem } from './types';

/**
 * Two sets of six. Ids are prefixed with the set id because the codex reads
 * the set from the id.
 */
export const STARTER_GATE_POOL: GatePoolItem[] = [
  {
    id: 'hall:ledger',
    name: 'Ledger of Hours',
    description: 'A record of every hour you actually kept. It does not care what you planned.',
    rarity: 'common',
    glyph: 'today',
    hint: 'Earned by closing a day.',
  },
  {
    id: 'hall:token',
    name: 'Counter Token',
    description: 'Spent once per completed floor. The counter no longer runs in your head.',
    rarity: 'common',
    glyph: 'shard',
    hint: 'Earned by clearing a floor.',
  },
  {
    id: 'hall:quiet',
    name: 'Quiet Mark',
    description: 'Proof that you sat down and did nothing on purpose.',
    rarity: 'common',
    glyph: 'space',
    hint: 'Earned by taking a rest day.',
  },
  {
    id: 'hall:seal',
    name: 'Seal of the Second Hour',
    description: 'Earned for the days you started before the world woke up.',
    rarity: 'rare',
    glyph: 'vault',
    hint: 'Earned by finishing a quest in the early morning.',
  },
  {
    id: 'hall:mirror',
    name: 'Hall Mirror',
    description: 'It shows the version of you that finished what was asked.',
    rarity: 'rare',
    glyph: 'you',
    hint: 'Earned by keeping a streak alive.',
  },
  {
    id: 'hall:standard',
    name: 'Standard of the Long Haul',
    description: 'Carried only by someone who kept going after the hard floor.',
    rarity: 'epic',
    glyph: 'flame',
    hint: 'Earned by clearing a boss floor.',
  },
  {
    id: 'vault:keyring',
    name: 'Keyring of Small Doors',
    description: 'Every key is a door you opened that you used to walk past.',
    rarity: 'common',
    glyph: 'key',
    hint: 'Earned by opening a Gate.',
  },
  {
    id: 'vault:receipt',
    name: 'Receipt of the First Errand',
    description: 'Proof of the first thing you did today that nobody asked you to do.',
    rarity: 'common',
    glyph: 'gold',
    hint: 'Earned by doing something off plan.',
  },
  {
    id: 'vault:token',
    name: 'Counterweight',
    description: 'A weight for the days the plan was heavier than the life.',
    rarity: 'common',
    glyph: 'shard',
    hint: 'Earned by using the two-minute version.',
  },
  {
    id: 'vault:charter',
    name: 'Charter of the Second Attempt',
    description: 'The version that came back after failing once.',
    rarity: 'rare',
    glyph: 'today',
    hint: 'Earned by returning after missed days.',
  },
  {
    id: 'vault:core',
    name: 'Core of the Set Hours',
    description: 'It is warm. It remembers the temperature of the room.',
    rarity: 'epic',
    glyph: 'flame',
    hint: 'Earned by finishing a full set.',
  },
  {
    id: 'vault:ascendant',
    name: 'Ascendant Sigil',
    description: 'The System does not explain this one. It simply hands it over.',
    rarity: 'legendary',
    glyph: 'xp',
    hint: 'Earned by the longest streak you have ever held.',
  },
];

const RARITY_ORDER: GatePoolItem['rarity'][] = ['common', 'rare', 'epic', 'legendary'];

/**
 * Merge the AI pool into the starter pool. The AI wins on a shared id, so a
 * re-themed item replaces the old one instead of duplicating it.
 */
export function mergeGatePool(existing: GatePoolItem[], incoming: GatePoolItem[]): GatePoolItem[] {
  const merged = new Map<string, GatePoolItem>();
  for (const item of existing) merged.set(item.id, item);
  for (const item of incoming) merged.set(item.id, item);
  return [...merged.values()].sort(
    (a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity) || a.id.localeCompare(b.id),
  );
}

/** The rarest rarity the pool holds, used to warn when a pool is thin. */
export function poolRarities(pool: GatePoolItem[]): GatePoolItem['rarity'][] {
  const seen = new Set<GatePoolItem['rarity']>();
  for (const item of pool) seen.add(item.rarity);
  return RARITY_ORDER.filter((rarity) => seen.has(rarity));
}

/**
 * The codex sets the pool implies. A set is the group of items that share an
 * id prefix, and the full grid is visible from the start.
 */
export function setsFromPool(pool: GatePoolItem[]): CodexSet[] {
  const groups = new Map<string, GatePoolItem[]>();
  for (const item of pool) {
    const setId = item.id.split(':')[0] ?? item.id;
    const list = groups.get(setId) ?? [];
    list.push(item);
    groups.set(setId, list);
  }

  return [...groups.entries()].map(([id, items]) => {
    const name = id.charAt(0).toUpperCase() + id.slice(1);
    return {
      id,
      name,
      theme: 'relics of the days you kept',
      size: items.length,
      // The line the finished set's title carries. The review may replace it
      // with its own words, but it always has to be a line the title can say.
      completionReward: `Every entry of ${name} is yours. The set is complete.`,
    };
  });
}

/**
 * Merge a set the AI named into a set the world already knows.
 *
 * plan.md 12.3: the world bible holds the sets "to prevent renaming,
 * forgetting and contradiction". So an authored name stays, a size only
 * grows (a smaller one would let a set of six be "finished" at three and
 * pay its title early), and the completion line may be sharpened but never
 * emptied.
 */
export function mergeCodexSet(existing: CodexSet, incoming: CodexSet): CodexSet {
  return {
    ...existing,
    name: existing.authored ? existing.name : incoming.name,
    theme: existing.authored ? existing.theme : incoming.theme,
    size: Math.max(existing.size, incoming.size),
    completionReward: incoming.completionReward.trim() || existing.completionReward,
    // A set with a name of its own is authored from here on.
    authored: existing.authored === true || incoming.name.trim().length > 0,
  };
}

/**
 * Merge the sets the pool implies into the sets the world already knows.
 *
 * The weekly review may award a set with a name and a theme of its own
 * (plan.md 9.4). The pool changes every night, and a set that the review
 * awarded must survive that change — so the pool only ever adds and resizes,
 * and an authored name is never overwritten.
 */
export function mergeCodexSets(existing: CodexSet[], pool: GatePoolItem[]): CodexSet[] {
  const derived = setsFromPool(pool);
  const merged = new Map<string, CodexSet>();
  for (const set of existing) merged.set(set.id, set);
  for (const set of derived) {
    const known = merged.get(set.id);
    // The name and the theme belong to the world; the size follows the pool
    // — but only upwards.
    //
    // The size is the set's contract: how many entries the set has. The
    // pool is only what is up for grabs tonight, and a night may hold fewer
    // entries of a set than the set has. A size that shrank with the pool
    // would let a set of six be "finished" at three, and the completion
    // reward would be paid early.
    merged.set(set.id, known ? { ...known, size: Math.max(known.size, set.size) } : set);
  }
  return [...merged.values()];
}
