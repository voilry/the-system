/**
 * THE SYSTEM — currency in plain text.
 *
 * Source of truth: docs/design.md 16.9 — currency uses its glyph and its
 * lowercase name. The chip shows a glyph beside each number, so the number
 * is never a bare figure.
 *
 * The overlay and the notification cannot show a glyph, so they show the
 * name instead: "40 xp · 20 gold · 1 key". The same numbers, written the
 * only way plain text can write them.
 */

import { pluralNoun } from '../engine/copy';

export interface CurrencyAmounts {
  xp: number;
  gold: number;
  keys: number;
}

/** The units the app writes a currency in. */
export type CurrencyUnit = 'xp' | 'gold' | 'key' | 'shard';

/**
 * The unit a currency is written in.
 *
 * The market's own type says "keys" and "shards", because that is the name
 * of the field it is stored in. The app writes them in the singular: one
 * key, four keys.
 */
export function unitOf(currency: 'gold' | 'keys' | 'shards'): CurrencyUnit {
  if (currency === 'keys') return 'key';
  if (currency === 'shards') return 'shard';
  return 'gold';
}

/**
 * The unit with its number of things.
 *
 * "one key" and not "one keys": the plural is the only thing that changes
 * with the number. The rule is the app's one rule for a noun and its
 * number, so the currency and the System's lines cannot disagree.
 */
export function unitWord(count: number, unit: CurrencyUnit): string {
  if (unit === 'xp' || unit === 'gold') return unit;
  return pluralNoun(count, unit);
}

/** The unit and the number together: "1 key", "4 keys", "20 gold". */
export function amountLine(count: number, unit: CurrencyUnit): string {
  return `${count} ${unitWord(count, unit)}`;
}

/**
 * The unit in its plural form.
 *
 * "Not enough keys" says the unit, not the price: the price is on the
 * shelf already.
 */
export function pluralWord(unit: CurrencyUnit): string {
  return unitWord(2, unit);
}

/**
 * The line for a set of amounts.
 *
 * The zeroes are left out: a stake of no gold is not a stake of zero gold,
 * it is no gold. An empty line means there was nothing to show.
 */
export function currencyLine(amounts: CurrencyAmounts | undefined): string {
  if (!amounts) return '';
  const parts: string[] = [];
  if (amounts.xp > 0) parts.push(amountLine(amounts.xp, 'xp'));
  if (amounts.gold > 0) parts.push(amountLine(amounts.gold, 'gold'));
  if (amounts.keys > 0) parts.push(amountLine(amounts.keys, 'key'));
  return parts.join(' · ');
}
