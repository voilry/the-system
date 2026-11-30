import { describe, expect, it } from 'vitest';

import { GATE_ODDS, PITY_THRESHOLD } from '../src/engine/budgets';
import { mulberry32 } from '../src/engine/economy';
import { duplicateToShards, drawRarity, performPull, pityProgress } from '../src/engine/gates';
import { purchase } from '../src/engine/market';
import { createEconomy } from '../src/engine/economy';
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
});
