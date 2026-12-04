/**
 * THE SYSTEM — the slider answer.
 *
 * Source of truth: docs/design.md 13.6 ("Slider answers use a thick pill
 * track with a `bone` thumb and an `ember` fill") and 21 (touch targets).
 *
 * The thumb is dragged. The value snaps to the step the card declares and
 * never leaves the bounds. The stepper beside it is the same answer without
 * a drag, so the card is usable with a screen reader and with one thumb.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptics } from '../services/haptics';
import { spring } from '../theme/springs';
import { colors, radii, spacing } from '../theme/tokens';
import { Text } from './Text';

/** design.md 13.6 — a thick pill track. */
const TRACK_HEIGHT = 12;
const THUMB = 28;
/** design.md 21 — 48dp minimum touch target. */
const TOUCH_HEIGHT = 48;

export interface SliderAnswerProps {
  min: number;
  max: number;
  step: number;
  value: number;
  unit?: string;
  onChange: (value: number) => void;
  /**
   * The user touched the slider.
   *
   * The value alone does not say whether the user chose it. A slider that
   * sits at its minimum and is never touched still has a value, and a card
   * that files that value files an answer nobody gave. This fires on any
   * touch, even one that leaves the value where it was.
   */
  onInteract?: () => void;
}

export function SliderAnswer({
  min,
  max,
  step,
  value,
  unit,
  onChange,
  onInteract,
}: SliderAnswerProps): React.ReactElement {
  const [width, setWidth] = useState(0);
  const bounds = useMemo(
    () => ({ min, max: Math.max(min, max), step: step > 0 ? step : 1 }),
    [min, max, step],
  );

  /** The value never leaves the bounds and always sits on a step. */
  const clamp = useCallback(
    (raw: number): number => {
      const stepped = Math.round(raw / bounds.step) * bounds.step;
      const rounded = Math.round(stepped * 100) / 100;
      return Math.min(bounds.max, Math.max(bounds.min, rounded));
    },
    [bounds],
  );

  const percent =
    bounds.max === bounds.min ? 0 : (clamp(value) - bounds.min) / (bounds.max - bounds.min);

  // The thumb springs to its place. Every state change is a spring
  // (design.md 10), and the reduced motion setting is honoured by
  // Reanimated itself.
  const position = useSharedValue(percent);
  useEffect(() => {
    position.value = withSpring(percent, spring('spatial-fast'));
  }, [percent, position]);

  /**
   * The value and the callback are read through refs.
   *
   * The gesture is built once. A gesture that is rebuilt every time the value
   * changes is rebuilt in the middle of a drag — once per finger movement —
   * and the native handler is replaced under the finger that is holding it.
   */
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onInteractRef = useRef(onInteract);
  onInteractRef.current = onInteract;

  const apply = useCallback(
    (raw: number) => {
      const next = clamp(raw);
      if (next !== valueRef.current) onChangeRef.current(next);
    },
    [clamp],
  );

  /** A touch on the track sets the value where the finger landed. */
  const applyX = useCallback(
    (x: number) => {
      if (width <= 0) return;
      const ratio = Math.max(0, Math.min(1, x / width));
      apply(bounds.min + ratio * (bounds.max - bounds.min));
    },
    [apply, bounds.max, bounds.min, width],
  );

  /** The finger went down on the slider: the user is here. */
  const beginAt = useCallback(
    (x: number) => {
      onInteractRef.current?.();
      applyX(x);
    },
    [applyX],
  );

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .onBegin((event) => {
          runOnJS(beginAt)(event.x);
        })
        .onUpdate((event) => {
          runOnJS(applyX)(event.x);
        }),
    [applyX, beginAt],
  );

  const nudge = useCallback(
    (direction: 1 | -1) => {
      // The touch counts even when the stepper is already at its end: the
      // user pressed it, and the value they see is the one they mean.
      onInteractRef.current?.();
      const next = clamp(valueRef.current + direction * bounds.step);
      if (next !== valueRef.current) {
        onChangeRef.current(next);
        haptics.selection();
      }
    },
    [bounds.step, clamp],
  );

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: position.value * Math.max(0, width) - THUMB / 2 }],
  }));

  /**
   * The fill moves with the thumb.
   *
   * The fill is the same value the thumb is showing. A fill that snaps to
   * the new value while the thumb is still travelling is a bar that says
   * one thing and a thumb that says another.
   *
   * design.md 17 — "Animate transforms and opacity on the UI thread. No
   * layout-thrashing animations." The fill is scaled from the left rather
   * than resized, so the track does not lay itself out again on every frame
   * of the drag. The track clips the fill, so the rounded end of the track
   * is what the user sees.
   */
  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.max(0, Math.min(1, position.value)) }],
  }));

  const handleLayout = (event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
  };

  return (
    <View style={styles.block}>
      <GestureDetector gesture={gesture}>
        <View
          style={styles.touchArea}
          onLayout={handleLayout}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={unit ? `${value} ${unit}` : String(value)}
          accessibilityValue={{ min: bounds.min, max: bounds.max, now: clamp(value) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === 'increment') nudge(1);
            if (event.nativeEvent.actionName === 'decrement') nudge(-1);
          }}
        >
          <View style={styles.track}>
            <Animated.View style={[styles.fill, fillStyle]} />
          </View>
          <Animated.View style={[styles.thumb, thumbStyle]} pointerEvents="none" />
        </View>
      </GestureDetector>

      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Lower"
          disabled={clamp(value) <= bounds.min}
          onPress={() => nudge(-1)}
          style={styles.stepper}
        >
          <Text variant="label" color={colors['text-2']}>
            Lower
          </Text>
        </Pressable>
        <Text variant="title">
          {clamp(value)}
          {unit ? ` ${unit}` : ''}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Higher"
          disabled={clamp(value) >= bounds.max}
          onPress={() => nudge(1)}
          style={styles.stepper}
        >
          <Text variant="label" color={colors['text-2']}>
            Higher
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing.x4,
  },
  touchArea: {
    height: TOUCH_HEIGHT,
    justifyContent: 'center',
  },
  track: {
    height: TRACK_HEIGHT,
    borderRadius: radii['r-full'],
    backgroundColor: colors['surface-3'],
    overflow: 'hidden',
  },
  fill: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.ember,
    // The fill is scaled from the left, so it has to start at the left.
    transformOrigin: 'left center',
  },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: colors.bone,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepper: {
    minHeight: 48,
    minWidth: 72,
    justifyContent: 'center',
  },
});
