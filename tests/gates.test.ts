import { describe, expect, it } from 'vitest';

import { GATE_ODDS, PITY_THRESHOLD } from '../src/engine/budgets';
import { mulberry32 } from '../src/engine/economy';
import { duplicateToShards, drawRarity, guaranteedPull, performPull, pityProgress, poolHasRareOrBetter } from '../src/engine/gates';
import { purchase } from '../src/engine/market';
import { createEconomy } from '../src/engine/economy';
import { mergeGatePool, poolRarities, setsFromPool, STARTER_GATE_POOL } from '../src/engine/gatePool';
import type { GatePoolItem } from '../src/engine/gates';

const pool: GatePoolItem[] = [
  { id: 'set1:common', name: 'Court cloth', description: 'Worn by the first dawn.', rarity: 'common', glyph: 'space' },
  { id: 'set1:rare', name: 'Baseline anklet', description: 'Fast feet remember.', rarity: 'rare', glyph: 'key' },
  { id: 'set1:epic', name: 'Scholar seal', description: 'A promise kept.', rarity: 'epic', glyph: 'shard' },
  { id: 'set1:legendary', name: 'Relic of the first dawn', description: 'You were there.', rarity: 'legendary', glyph: 'flame' },
];

describe('gates', () => {
  it('draws only known rarities', () => {
    const rng = mulberry32(11);
    for (let i = 0; i < 200; i += 1) {
      const { rarity } = drawRarity(rng, 0);
      expect(['common', 'rare', 'epic', 'legendary']).toContain(rarity);
    }
  });

  it('keeps legendary rare', () => {
    const rng = mulberry32(5);
    let legendary = 0;
    for (let i = 0; i < 5000; i += 1) {
      if (drawRarity(rng, 0).rarity === 'legendary') legendary += 1;
    }
    expect(legendary).toBeLessThan(150);
  });

  it('guarantees a rare at pity', () => {
    const { rarity, pityTriggered } = drawRarity(mulberry32(2), PITY_THRESHOLD - 1);
    expect(rarity).toBe('rare');
    expect(pityTriggered).toBe(true);
  });

  it('resets the pity counter after a rare pull', () => {
    const result = performPull(pool, PITY_THRESHOLD - 1, mulberry32(9));
    expect(result).not.toBeNull();
    expect(result?.rarity).toBe('rare');
    expect(result?.pityCount).toBe(0);
  });

  it('counts up the pity counter for a common pull', () => {
    const result = performPull(pool, 0, () => 0.5);
    expect(result?.rarity).toBe('common');
    expect(result?.pityCount).toBe(1);
  });

  it('converts a duplicate into shards', () => {
    expect(duplicateToShards('common')).toBe(5);
    expect(duplicateToShards('legendary')).toBe(100);
  });

  it('reports pity progress', () => {
    expect(pityProgress(0)).toBe(0);
    expect(pityProgress(PITY_THRESHOLD)).toBe(1);
  });

  it('exposes the odds that the user sees', () => {
    const total = Object.values(GATE_ODDS).reduce((sum, value) => sum + value, 0);
    expect(Math.round(total * 100) / 100).toBe(1);
  });

  it('falls back down when the pool has nothing at the drawn rarity', () => {
    // The pool holds only commons, so a legendary draw cannot be paid out.
    const commons = pool.filter((item) => item.rarity === 'common');
    const result = performPull(commons, 0, () => 0);
    expect(result).not.toBeNull();
    expect(result?.rarity).toBe('common');
    expect(result?.item.rarity).toBe('common');
  });

  it('never falls back above the drawn rarity', () => {
    // The pool has a common and a legendary but nothing in between. A rare
    // draw must not hand out the legendary.
    const gapped = pool.filter((item) => item.rarity === 'common' || item.rarity === 'legendary');
    const rolls = [0.8, 0.5];
    const result = performPull(gapped, 0, () => rolls.shift() ?? 0.5);
    expect(result?.rarity).toBe('common');
  });

  it('falls back to the richest rarity below the drawn one', () => {
    // The pool holds a common and an epic. A legendary draw cannot be paid
    // out, so it falls back to the richest rarity the pool holds — the
    // epic. Rolling a die between the common and the epic would make the
    // odds on the screen a lie.
    const thin = pool.filter((item) => item.rarity === 'common' || item.rarity === 'epic');
    // The first roll draws the legendary, the second picks the item. The old
    // code took the second roll against every rarity below the drawn one, so
    // it paid the common.
    const rolls = [0.999, 0.1];
    const result = performPull(thin, 0, () => rolls.shift() ?? 0.5);
    expect(result?.rarity).toBe('epic');
    expect(result?.item.rarity).toBe('epic');
  });

  it('gives nothing through the shard exchange when the pool is thin', () => {
    // The exchange promises a rare-or-better collectible. A pool of commons
    // cannot keep that promise, so it gives nothing at all.
    const commons = pool.filter((item) => item.rarity === 'common');
    expect(guaranteedPull(commons, () => 0)).toBeNull();
    expect(poolHasRareOrBetter(commons)).toBe(false);
    expect(poolHasRareOrBetter(pool)).toBe(true);
  });

  it('pulls nothing from an empty pool', () => {
    expect(performPull([], 0, () => 0.5)).toBeNull();
    expect(guaranteedPull([], () => 0.5)).toBeNull();
  });

  it('guarantees a rich item through the shard exchange', () => {
    const result = guaranteedPull(pool, () => 0);
    expect(result).not.toBeNull();
    expect(['rare', 'epic', 'legendary']).toContain(result?.rarity);
  });
});

describe('the gate pool', () => {
  it('never leaves the Gate empty', () => {
    expect(STARTER_GATE_POOL.length).toBeGreaterThanOrEqual(6);
    expect(poolRarities(STARTER_GATE_POOL)).toContain('legendary');
  });

  it('lets the planner win on a shared id', () => {
    const merged = mergeGatePool(STARTER_GATE_POOL, [
      { id: 'hall:ledger', name: 'Rewritten ledger', description: 'New text.', rarity: 'rare', glyph: 'today' },
    ]);
    const entry = merged.find((item) => item.id === 'hall:ledger');
    expect(entry?.name).toBe('Rewritten ledger');
    expect(merged.length).toBe(STARTER_GATE_POOL.length);
  });

  it('adds new entries on top of the starter pool', () => {
    const merged = mergeGatePool(STARTER_GATE_POOL, [
      { id: 'night:lamp', name: 'Night lamp', description: 'It burns at 3am.', rarity: 'epic', glyph: 'flame' },
    ]);
    expect(merged.length).toBe(STARTER_GATE_POOL.length + 1);
  });

  it('groups the pool into sets', () => {
    const sets = setsFromPool(STARTER_GATE_POOL);
    expect(sets.length).toBe(2);
    expect(sets.every((set) => set.size === 6)).toBe(true);
  });
});

describe('market', () => {
  it('spends gold', () => {
    const economy = { ...createEconomy(), gold: 500 };
    const result = purchase(economy, {
      id: 'm1',
      name: 'Streak shield',
      type: 'streak-shield',
      price: 200,
      currency: 'gold',
      description: 'Absorbs one missed day.',
    });
    expect(result.ok).toBe(true);
    expect(result.economy.gold).toBe(300);
  });

  it('refuses when the price is out of reach', () => {
    const economy = createEconomy();
    const result = purchase(economy, {
      id: 'm1',
      name: 'Streak shield',
      type: 'streak-shield',
      price: 200,
      currency: 'gold',
      description: 'Absorbs one missed day.',
    });
    expect(result.ok).toBe(false);
  });

  it('refuses a price outside the code bounds', () => {
    const economy = { ...createEconomy(), gold: 100000 };
    const result = purchase(economy, {
      id: 'm1',
      name: 'Streak shield',
      type: 'streak-shield',
      price: 99999,
      currency: 'gold',
      description: 'Absorbs one missed day.',
    });
    expect(result.ok).toBe(false);
  });

  it('refuses a free shard item', () => {
    // Shards are the sink for duplicates. A shard item that is exempt from
    // the price floor can be priced at zero, and a free shard exchange is a
    // free guaranteed pull every night.
    const economy = { ...createEconomy(), shards: 500 };
    const result = purchase(economy, {
      id: 'm2',
      name: 'Shard exchange',
      type: 'shard-exchange',
      price: 0,
      currency: 'shards',
      description: 'Trades shards for one rare or better collectible.',
    });
    expect(result.ok).toBe(false);
    expect(result.economy.shards).toBe(500);
  });

  it('spends shards inside the bounds', () => {
    const economy = { ...createEconomy(), shards: 500 };
    const result = purchase(economy, {
      id: 'm2',
      name: 'Shard exchange',
      type: 'shard-exchange',
      price: 200,
      currency: 'shards',
      description: 'Trades shards for one rare or better collectible.',
    });
    expect(result.ok).toBe(true);
    expect(result.economy.shards).toBe(300);
  });
});
