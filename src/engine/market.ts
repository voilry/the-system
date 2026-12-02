/**
 * THE SYSTEM — the market.
 *
 * Source of truth: docs/plan.md 9.5 (stock, prices within bounds, sinks keep
 * currency scarce) and 9.3 (shards are the sink for duplicates).
 *
 * Pure. Buying never grants anything that skips the work (plan.md 9.3).
 */

import { PRICE_BOUNDS } from './budgets';
import type { EconomyState, MarketStockItem } from './types';

export interface PurchaseResult {
  ok: boolean;
  economy: EconomyState;
  error?: string;
  /** Set when the item was a duplicate and converted to shards. */
  shardsGained?: number;
}

/**
 * Is the price of an item inside the range code allows?
 *
 * Every currency obeys the same range. Shards used to be exempt, and an
 * exempt currency could be priced at zero: a free shard exchange is a free
 * guaranteed pull every night, and the shards stop being a sink.
 *
 * The currency is part of the signature so a call reads as a question about
 * an item, not about a number, and so a per-currency scale can be added
 * without changing every caller.
 */
export function priceWithinBounds(
  price: number,
  _currency: MarketStockItem['currency'],
): boolean {
  return price >= PRICE_BOUNDS.min && price <= PRICE_BOUNDS.max;
}

/**
 * Buy an item. The market sells progress options, never loot that lets the
 * user skip the work.
 */
export function purchase(economy: EconomyState, item: MarketStockItem): PurchaseResult {
  if (!priceWithinBounds(item.price, item.currency)) {
    return { ok: false, economy, error: 'This price is outside the allowed range' };
  }

  switch (item.currency) {
    case 'gold': {
      if (economy.gold < item.price) return { ok: false, economy, error: 'Not enough gold' };
      // The banked gold follows the gold: a coin spent in the market is not
      // there to be cut by a missed day.
      return {
        ok: true,
        economy: { ...economy, gold: economy.gold - item.price, bankedGold: economy.gold - item.price },
      };
    }
    case 'keys': {
      if (economy.keys < item.price) return { ok: false, economy, error: 'Not enough keys' };
      return { ok: true, economy: { ...economy, keys: economy.keys - item.price } };
    }
    case 'shards': {
      if (economy.shards < item.price) return { ok: false, economy, error: 'Not enough shards' };
      return { ok: true, economy: { ...economy, shards: economy.shards - item.price } };
    }
    default:
      return { ok: false, economy, error: 'Unknown currency' };
  }
}

/** Apply the effect of a bought item to the economy where it applies. */
export function applyMarketEffect(economy: EconomyState, item: MarketStockItem): EconomyState {
  if (item.type === 'streak-shield') {
    return { ...economy, streakShields: economy.streakShields + 1 };
  }
  return economy;
}

/**
 * plan.md 9.5 — the shard exchange buys a guaranteed pick, which is the
 * sink for duplicate shards.
 */
export function shardExchangeCost(): number {
  return PRICE_BOUNDS.min;
}
