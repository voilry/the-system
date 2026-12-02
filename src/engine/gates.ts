/**
 * THE SYSTEM — Gates (summons).
 *
 * Source of truth: docs/plan.md 9.3 (gates: effort-only currency, code-owned
 * odds, visible pity, duplicates convert to shards), 9.4 (codex sets).
 *
 * Pure. The caller supplies the random source.
 */

import {
  GATE_ODDS,
  PITY_GUARANTEED_RARITY,
  PITY_THRESHOLD,
  SHARDS_PER_DUPLICATE,
} from './budgets';
import type { Rng } from './economy';
import type { CodexEntry, GatePoolItem, Rarity } from './types';

export type { GatePoolItem };

export interface GatePullResult {
  rarity: Rarity;
  item: GatePoolItem;
  duplicate: boolean;
  /** Shards gained when the pull was a duplicate. */
  shardsGained: number;
  /** New pity counter value. */
  pityCount: number;
  /** True when the pull was forced by pity. */
  pityTriggered: boolean;
}

const RARITY_ORDER: Rarity[] = ['common', 'rare', 'epic', 'legendary'];

/**
 * Draw a rarity. Code owns the odds and they are shown to the user.
 * Pity guarantees a rare-or-better after PITY_THRESHOLD pulls without one.
 */
export function drawRarity(rng: Rng = Math.random, pityCount = 0): { rarity: Rarity; pityTriggered: boolean } {
  if (pityCount >= PITY_THRESHOLD - 1) {
    return { rarity: PITY_GUARANTEED_RARITY, pityTriggered: true };
  }
  const roll = rng();
  let cumulative = 0;
  for (const rarity of RARITY_ORDER) {
    cumulative += GATE_ODDS[rarity];
    if (roll < cumulative) return { rarity, pityTriggered: false };
  }
  return { rarity: 'common', pityTriggered: false };
}

/**
 * Perform a pull. The pool is filled by the AI but the odds and the pity
 * counter belong to code.
 *
 * The drawn rarity is the ceiling, never the floor. If the pool does not hold
 * an item of the drawn rarity, the pull falls back to the richest rarity
 * that is at or below it, and the reveal reports the rarity that was
 * actually won.
 */
export function performPull(
  pool: GatePoolItem[],
  pityCount: number,
  rng: Rng = Math.random,
): GatePullResult | null {
  if (pool.length === 0) return null;

  const { rarity: drawn, pityTriggered } = drawRarity(rng, pityCount);
  const drawnIndex = RARITY_ORDER.indexOf(drawn);
  const candidates = pool.filter((item) => item.rarity === drawn);
  // The fallback is the richest rarity the pool holds at or below the drawn
  // one — not every rarity below it. A legendary draw against a pool of
  // commons and epics pays an epic; it does not roll a die between a common
  // and an epic.
  let usable = candidates;
  if (usable.length === 0) {
    const fallback = pool.filter((item) => RARITY_ORDER.indexOf(item.rarity) <= drawnIndex);
    const richest = fallback.reduce<GatePoolItem | undefined>(
      (best, item) =>
        !best || RARITY_ORDER.indexOf(item.rarity) > RARITY_ORDER.indexOf(best.rarity) ? item : best,
      undefined,
    );
    usable = richest ? fallback.filter((item) => item.rarity === richest.rarity) : [];
  }
  const item = usable[Math.floor(rng() * usable.length) % usable.length];
  if (!item) return null;

  const rarity = item.rarity;
  const isRareOrBetter = RARITY_ORDER.indexOf(rarity) >= RARITY_ORDER.indexOf('rare');
  const nextPity = isRareOrBetter ? 0 : pityCount + 1;

  return {
    rarity,
    item,
    duplicate: false,
    shardsGained: 0,
    pityCount: nextPity,
    pityTriggered,
  };
}

/**
 * Does the pool hold anything rare or better?
 *
 * The shard exchange promises a rare-or-better collectible, so the question
 * has to be answerable before the shards are spent.
 */
export function poolHasRareOrBetter(pool: GatePoolItem[]): boolean {
  const rareIndex = RARITY_ORDER.indexOf('rare');
  return pool.some((item) => RARITY_ORDER.indexOf(item.rarity) >= rareIndex);
}

/**
 * The shard exchange: a guaranteed pick of rare or better. Shards are the
 * sink for duplicates (plan.md 9.3).
 *
 * A pool with nothing rare in it gives nothing: the exchange promises a
 * rare-or-better collectible, and a common is not one. The market refuses
 * the purchase instead of taking the shards for a common.
 */
export function guaranteedPull(pool: GatePoolItem[], rng: Rng = Math.random): GatePullResult | null {
  if (!poolHasRareOrBetter(pool)) return null;
  const rich = pool.filter((item) => RARITY_ORDER.indexOf(item.rarity) >= RARITY_ORDER.indexOf('rare'));
  const item = rich[Math.floor(rng() * rich.length) % rich.length];
  if (!item) return null;
  return {
    rarity: item.rarity,
    item,
    duplicate: false,
    shardsGained: 0,
    pityCount: 0,
    pityTriggered: false,
  };
}

/** Duplicates convert to shards, which are spent in the shop. */
export function duplicateToShards(rarity: Rarity): number {
  return SHARDS_PER_DUPLICATE[rarity];
}

/** Convert a pool item into a codex entry. */
export function toCodexEntry(item: GatePoolItem, earnedAt: string): CodexEntry {
  return {
    id: item.id,
    setId: item.id.split(':')[0] ?? item.id,
    name: item.name,
    description: item.description,
    rarity: item.rarity,
    glyph: item.glyph,
    earnedAt,
  };
}

/** Pity progress, 0..1, for the quiet counter under a Gate reveal. */
export function pityProgress(pityCount: number): number {
  return Math.min(1, pityCount / PITY_THRESHOLD);
}
