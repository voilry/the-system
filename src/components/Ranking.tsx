/**
 * THE SYSTEM — the ranking answer.
 *
 * Source of truth: docs/design.md 13.6 ("Ranking answers use drag handles
 * that appear only while dragging"), 16.7 (no instructional text for obvious
 * actions) and 21 (touch targets).
 *
 * The rows are large pills. A row is dragged to reorder it, and the handle
 * only shows while the row is being dragged. A screen reader reorders the
 * same list with the increment and decrement actions, so the answer is never
 * unreachable.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

import { haptics } from '../services/haptics';
import { spring } from '../theme/springs';
import { colors, radii, spacing } from '../theme/tokens';
import { Glyph } from './Glyph';
import { Text } from './Text';

/** design.md 13.6 — the question chips are at least 56 tall. */
const ROW_HEIGHT = 56;
const ROW_GAP = spacing.x2;
const PITCH = ROW_HEIGHT + ROW_GAP;

export interface RankingOption {
  id: string;
  label: string;
}

export interface RankingProps {
  options: RankingOption[];
  /** The order the user has set so far. */
  value: string[];
  onChange: (order: string[]) => void;
}

export function Ranking({ options, value, onChange }: RankingProps): React.ReactElement {
  // The order is the user's order, and then the rest in the order the model
  // wrote them. Nothing is ever dropped.
  const order = useMemo(() => {
    const known = value.filter((id) => options.some((option) => option.id === id));
    const rest = options.map((option) => option.id).filter((id) => !known.includes(id));
    return [...known, ...rest];
  }, [options, value]);

  const [dragId, setDragId] = useState<string | undefined>(undefined);
  const dragY = useSharedValue(0);
  const startIndex = useRef(0);

  /**
   * The drag callbacks are stable.
   *
   * The gesture is built once per row. A gesture that is rebuilt when the
   * drag starts replaces the native handler under the finger that is holding
   * it, and the row can be left half-way down the list.
   */
  const begin = useCallback((id: string, index: number) => {
    startIndex.current = index;
    setDragId(id);
    haptics.selection();
  }, []);

  const end = useCallback(
    (id: string) => {
      const from = order.indexOf(id);
      const to = Math.max(
        0,
        Math.min(order.length - 1, startIndex.current + Math.round(dragY.value / PITCH)),
      );
      if (from >= 0 && from !== to) {
        const next = [...order];
        next.splice(from, 1);
        next.splice(to, 0, id);
        onChange(next);
      }
      dragY.value = withSpring(0, spring('spatial-fast'));
      setDragId(undefined);
    },
    [dragY, onChange, order],
  );

  /** Move a row one place up or down. The screen reader's way. */
  const move = useCallback(
    (id: string, delta: number) => {
      const from = order.indexOf(id);
      const to = Math.max(0, Math.min(order.length - 1, from + delta));
      if (from < 0 || from === to) return;
      const next = [...order];
      next.splice(from, 1);
      next.splice(to, 0, id);
      onChange(next);
      haptics.selection();
    },
    [onChange, order],
  );

  return (
    <View style={[styles.list, { height: Math.max(0, order.length * PITCH - ROW_GAP) }]}>
      {order.map((id, index) => (
        <RankRow
          key={id}
          id={id}
          label={options.find((option) => option.id === id)?.label ?? id}
          rank={index + 1}
          total={order.length}
          dragging={dragId === id}
          dragY={dragY}
          onBegin={begin}
          onEnd={end}
          onMove={move}
        />
      ))}
    </View>
  );
}

function RankRow({
  id,
  label,
  rank,
  total,
  dragging,
  dragY,
  onBegin,
  onEnd,
  onMove,
}: {
  id: string;
  label: string;
  rank: number;
  total: number;
  dragging: boolean;
  dragY: SharedValue<number>;
  onBegin: (id: string, index: number) => void;
  onEnd: (id: string) => void;
  onMove: (id: string, delta: number) => void;
}): React.ReactElement {
  const top = useSharedValue((rank - 1) * PITCH);

  useEffect(() => {
    top.value = withSpring((rank - 1) * PITCH, spring('spatial-default'));
  }, [rank, top]);

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .onStart(() => {
          runOnJS(onBegin)(id, rank - 1);
        })
        .onUpdate((event) => {
          dragY.value = event.translationY;
        })
        .onFinalize(() => {
          runOnJS(onEnd)(id);
        }),
    [id, rank, dragY, onBegin, onEnd],
  );

  const animatedStyle = useAnimatedStyle(() => ({
    // design.md 17 — "Animate transforms and opacity on the UI thread. No
    // layout-thrashing animations." The row's place and the drag are both a
    // movement, so both are a transform: the row never asks for a layout
    // while it is being dragged.
    transform: [{ translateY: top.value + (dragging ? dragY.value : 0) }],
  }));

  return (
    <Animated.View
      style={[styles.row, animatedStyle, dragging ? styles.rowDragging : null]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`${label}, ${rank} of ${total}`}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment') onMove(id, -1);
        if (event.nativeEvent.actionName === 'decrement') onMove(id, 1);
      }}
    >
      <GestureDetector gesture={gesture}>
        <Animated.View style={styles.inner}>
          <Animated.View style={[styles.handle, { opacity: dragging ? 1 : 0 }]} pointerEvents="none">
            <Glyph name="grip" size={20} color={colors['text-3']} />
          </Animated.View>
          <View style={styles.labelWrap}>
            {/* One line, always. The rows are laid out on a fixed pitch so
                the drag can be measured, so a label that wrapped would
                overlap the row below it (design.md 21.10, readable at 130%
                font scale). */}
            <Text variant="body-l" numberOfLines={1}>
              {label}
            </Text>
          </View>
          {/* The place is information, not decoration: it is read in the tone
              text is read in on this surface (design.md 17). */}
          <Text variant="title" color={colors['text-2']}>
            {rank}
          </Text>
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  list: {
    position: 'relative',
    width: '100%',
  },
  row: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: ROW_HEIGHT,
  },
  rowDragging: {
    zIndex: 10,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x3,
    height: ROW_HEIGHT,
    paddingHorizontal: spacing.x4,
    borderRadius: radii['r-full'],
    backgroundColor: colors['surface-2'],
  },
  handle: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelWrap: {
    flex: 1,
  },
});
