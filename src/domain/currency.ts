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

export interface CurrencyAmounts {
  xp: number;
  gold: number;
  keys: number;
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
  if (amounts.xp > 0) parts.push(`${amounts.xp} xp`);
  if (amounts.gold > 0) parts.push(`${amounts.gold} gold`);
  if (amounts.keys > 0) parts.push(`${amounts.keys} ${amounts.keys === 1 ? 'key' : 'keys'}`);
  return parts.join(' · ');
}
