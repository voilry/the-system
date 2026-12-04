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
 */

import { describe, expect, it } from 'vitest';

import {
  clampToBounds,
  moveBy,
  moveInOrder,
  rankingOrder,
  sliderBounds,
  sliderPercent,
  valueAtRatio,
  type RankedOption,
  type SliderBounds,
} from '../src/domain/answers';

const OPTIONS: RankedOption[] = [
  { id: 'a', label: 'Run' },
  { id: 'b', label: 'Read' },
  { id: 'c', label: 'Lift' },
];

describe('the order of a ranking', () => {
  it('is the order the user set', () => {
    expect(rankingOrder(OPTIONS, ['c', 'a', 'b'])).toEqual(['c', 'a', 'b']);
  });

  it('keeps the options the user has not placed yet', () => {
    // Nothing is ever dropped: an option that is not in the user's order
    // still has a place, at the end, in the order the model wrote it.
    expect(rankingOrder(OPTIONS, ['b'])).toEqual(['b', 'a', 'c']);
  });

  it('drops an id that is not an option', () => {
    // A row with no label is a row with nothing to say.
    expect(rankingOrder(OPTIONS, ['z', 'a'])).toEqual(['a', 'b', 'c']);
  });

  it('is the written order when the user has set none', () => {
    expect(rankingOrder(OPTIONS, [])).toEqual(['a', 'b', 'c']);
  });

  it('never repeats an option', () => {
    expect(rankingOrder(OPTIONS, ['a', 'a', 'b'])).toEqual(['a', 'b', 'c']);
  });

  it('is empty when there are no options', () => {
    expect(rankingOrder([], ['a'])).toEqual([]);
  });
});

describe('moving a row', () => {
  it('puts it where it was dropped', () => {
    expect(moveInOrder(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
    expect(moveInOrder(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a']);
  });

  it('puts it last when it was dragged past the end', () => {
    expect(moveInOrder(['a', 'b', 'c'], 'a', 99)).toEqual(['b', 'c', 'a']);
  });

  it('puts it first when it was dragged above the top', () => {
    expect(moveInOrder(['a', 'b', 'c'], 'c', -5)).toEqual(['c', 'a', 'b']);
  });

  it('leaves the order alone when the row is already there', () => {
    expect(moveInOrder(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'b', 'c']);
  });

  it('leaves the order alone for a row that is not in it', () => {
    expect(moveInOrder(['a', 'b', 'c'], 'z', 0)).toEqual(['a', 'b', 'c']);
  });

  it('does not change the order it was given', () => {
    const order = ['a', 'b', 'c'];
    moveInOrder(order, 'a', 2);
    expect(order).toEqual(['a', 'b', 'c']);
  });
});

describe('moving a row one place', () => {
  it('goes up and down', () => {
    expect(moveBy(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveBy(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
  });

  it('stays at the top and at the bottom', () => {
    expect(moveBy(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(moveBy(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c']);
  });

  it('does nothing for a row that is not in the order', () => {
    expect(moveBy(['a', 'b', 'c'], 'z', 1)).toEqual(['a', 'b', 'c']);
  });
});

describe('the bounds of a slider', () => {
  it('are what the card declares', () => {
    expect(sliderBounds(0, 10, 2)).toEqual({ min: 0, max: 10, step: 2 });
  });

  it('put the maximum above the minimum even when the card is wrong', () => {
    // A card that declares its maximum below its minimum would divide by
    // zero and snap to itself.
    expect(sliderBounds(10, 2, 1)).toEqual({ min: 10, max: 10, step: 1 });
  });

  it('turn a step of zero into a step of one', () => {
    expect(sliderBounds(0, 10, 0).step).toBe(1);
    expect(sliderBounds(0, 10, -3).step).toBe(1);
  });
});

describe('the value of a slider', () => {
  const bounds: SliderBounds = { min: 0, max: 10, step: 2 };

  it('snaps to the step', () => {
    expect(clampToBounds(3, bounds)).toBe(4);
    expect(clampToBounds(3.4, bounds)).toBe(4);
    expect(clampToBounds(3.6, bounds)).toBe(4);
    expect(clampToBounds(5, bounds)).toBe(6);
  });

  it('never leaves the bounds', () => {
    expect(clampToBounds(-4, bounds)).toBe(0);
    expect(clampToBounds(40, bounds)).toBe(10);
  });

  it('keeps two decimals at most', () => {
    const thirds = { min: 0, max: 1, step: 0.1 };
    expect(clampToBounds(0.333, thirds)).toBe(0.3);
  });

  it('is the number the user can see', () => {
    // A value that sits between two steps is a value the user never chose.
    expect(clampToBounds(4.9, bounds)).toBe(4);
  });
});

describe('where the value sits on the track', () => {
  const bounds: SliderBounds = { min: 0, max: 10, step: 1 };

  it('is the ratio between the ends', () => {
    expect(sliderPercent(0, bounds)).toBe(0);
    expect(sliderPercent(5, bounds)).toBe(0.5);
    expect(sliderPercent(10, bounds)).toBe(1);
  });

  it('is empty for a slider with one value', () => {
    // There is no track to move along.
    expect(sliderPercent(3, { min: 3, max: 3, step: 1 })).toBe(0);
  });

  it('holds a value that is out of bounds inside the track', () => {
    expect(sliderPercent(-5, bounds)).toBe(0);
    expect(sliderPercent(50, bounds)).toBe(1);
  });
});

describe('a touch on the track', () => {
  const bounds: SliderBounds = { min: 0, max: 10, step: 1 };

  it('means the value under the finger', () => {
    // The value snaps to the step as well: a track of ten steps over ten
    // units cannot hold a half.
    expect(valueAtRatio(0.25, bounds)).toBe(3);
    expect(valueAtRatio(0.25, { min: 0, max: 10, step: 0.5 })).toBe(2.5);
  });

  it('lands on the end when the finger slides off the pill', () => {
    // A finger that slides off the pill did not ask for a number outside
    // the card.
    expect(valueAtRatio(-1, bounds)).toBe(0);
    expect(valueAtRatio(2, bounds)).toBe(10);
  });

  it('snaps to the step as well', () => {
    expect(valueAtRatio(0.3, { min: 0, max: 10, step: 2 })).toBe(4);
  });
});
