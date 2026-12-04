/**
 * THE SYSTEM — the answers.
 *
 * Source of truth: docs/design.md 13.6 ("Ranking answers use drag handles
 * that appear only while dragging", "Slider answers use a thick pill track
 * with a `bone` thumb and an `ember` fill") and 16 (the card files the
 * answer the user gave).
 *
 * A ranking and a slider are two components, but the rules behind them are
 * one set of rules: an order that never loses an option, and a value that
 * never leaves its bounds and always sits on the step the card declares.
 *
 * They live here, without a renderer beside them, because they are rules
 * rather than views. The components draw what these decide.
 */

export interface RankedOption {
  id: string;
  label: string;
}

/**
 * The order the list is shown in.
 *
 * The user's order first, then the rest in the order the model wrote them.
 * Nothing is ever dropped: an option that is not in the user's order still
 * has a place, and an id that is in the order but not in the options is
 * dropped, because a row with no label is a row with nothing to say.
 *
 * An id that is in the user's order twice appears once. A row that is on
 * the screen twice is a row the user cannot move without moving two rows.
 */
export function rankingOrder(options: RankedOption[], value: string[]): string[] {
  const ids = options.map((option) => option.id);
  const known: string[] = [];
  for (const id of value) {
    if (ids.includes(id) && !known.includes(id)) known.push(id);
  }
  const rest = ids.filter((id) => !known.includes(id));
  return [...known, ...rest];
}

/**
 * Move a row to a place in the order.
 *
 * The place is clamped to the ends of the list, so a drag past the last row
 * puts it last and a drag above the first puts it first. A row that is not
 * in the order is left alone: there is nothing to move.
 */
export function moveInOrder(order: string[], id: string, to: number): string[] {
  const from = order.indexOf(id);
  if (from < 0) return [...order];
  const target = Math.max(0, Math.min(order.length - 1, to));
  if (from === target) return [...order];
  const next = [...order];
  next.splice(from, 1);
  next.splice(to === from ? from : target, 0, id);
  return next;
}

/**
 * Move a row one place up or down.
 *
 * This is the screen reader's way, and the way the stepper works. A row at
 * the top cannot go higher and a row at the bottom cannot go lower, so the
 * order comes back the same.
 */
export function moveBy(order: string[], id: string, delta: number): string[] {
  const from = order.indexOf(id);
  if (from < 0) return [...order];
  return moveInOrder(order, id, from + delta);
}

export interface SliderBounds {
  min: number;
  max: number;
  step: number;
}

/**
 * The bounds of a slider, made safe.
 *
 * A card that declares its maximum below its minimum, or a step of zero,
 * would divide by zero or snap to itself. The bounds become the smallest
 * honest thing they can be: one value, one step.
 */
export function sliderBounds(min: number, max: number, step: number): SliderBounds {
  return {
    min,
    max: Math.max(min, max),
    step: step > 0 ? step : 1,
  };
}

/**
 * Snap a value to the step and hold it inside the bounds.
 *
 * The value the card files is the value the user can see. A value that sits
 * between two steps, or past the end of the track, is a value the user never
 * chose.
 */
export function clampToBounds(raw: number, bounds: SliderBounds): number {
  const stepped = Math.round(raw / bounds.step) * bounds.step;
  const rounded = Math.round(stepped * 100) / 100;
  return Math.min(bounds.max, Math.max(bounds.min, rounded));
}

/**
 * Where the value sits on the track, as a ratio.
 *
 * A slider with one value has no track to move along, so it is empty: the
 * thumb sits at the left and the fill is nothing.
 */
export function sliderPercent(value: number, bounds: SliderBounds): number {
  if (bounds.max === bounds.min) return 0;
  const clamped = clampToBounds(value, bounds);
  const ratio = (clamped - bounds.min) / (bounds.max - bounds.min);
  return Math.max(0, Math.min(1, ratio));
}

/**
 * The value a touch at a place on the track means.
 *
 * The place is a ratio of the track's width. A touch past either end lands
 * on the end of the track, because a finger that slides off the pill did
 * not ask for a number outside the card.
 */
export function valueAtRatio(ratio: number, bounds: SliderBounds): number {
  const clamped = Math.max(0, Math.min(1, ratio));
  return clampToBounds(bounds.min + clamped * (bounds.max - bounds.min), bounds);
}
