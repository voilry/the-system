/**
 * THE SYSTEM — moments.
 *
 * Source of truth: docs/design.md 8.5 (moment choreography). Every major
 * moment follows three beats: anticipation, burst, settle. Always
 * skippable with one tap, never longer than 2.5 seconds before the user can
 * act, and it scales with importance.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '../services/haptics';
import { fade } from '../theme/transitions';
import { spring } from '../theme/springs';
import { colors, durations, radii, sizes, spacing } from '../theme/tokens';
import { Glyph } from './Glyph';
import { useReducedMotion } from '../hooks/useReducedMotion';

export type MomentImportance = 'small' | 'medium' | 'large';

export interface MomentProps {
  visible: boolean;
  importance?: MomentImportance;
  /** Rendered during the settle beat. */
  children?: React.ReactNode;
  /** Colour of the burst bloom. */
  bloom?: string;
  /**
   * The haptic on the burst beat. A big moment is a success; a small one
   * can be a warning. The caller decides, because only the caller knows
   * what the moment means.
   *
   * `heavy-success` is design.md 9's "heavy impact, then success": the
   * reveals that are bigger than the event that caused them.
   */
  haptic?: 'success' | 'warning' | 'error' | 'heavy-success' | 'none';
  onDone?: () => void;
  /** Called when the user taps to skip. */
  onSkip?: () => void;
}

/**
 * The three beats.
 *
 * design.md 8.5 — "Anticipation (0.5 to 1.2s)... Burst... Settle" and
 * "quest complete (small, 400ms total)". The small moment is a short beat
 * and the big ones are long, but no moment runs past two and a half
 * seconds: the user is never held.
 */
const TIMING: Record<MomentImportance, { anticipation: number; burst: number; settle: number }> = {
  small: { anticipation: 150, burst: 100, settle: 150 },
  medium: { anticipation: 400, burst: 220, settle: 400 },
  large: { anticipation: 900, burst: 450, settle: 900 },
};

export function Moment({
  visible,
  importance = 'medium',
  children,
  bloom = colors.ember,
  haptic = importance === 'large' ? 'success' : 'warning',
  onDone,
  onSkip,
}: MomentProps): React.ReactElement | null {
  const [phase, setPhase] = useState<'anticipation' | 'burst' | 'settle' | 'done'>('anticipation');
  const dim = useSharedValue(0);
  const contract = useSharedValue(1);
  const bloomScale = useSharedValue(0);
  const settle = useSharedValue(0);
  const timing = TIMING[importance];
  const reducedMotion = useReducedMotion();

  /**
   * The callbacks are read through refs.
   *
   * The effect that runs the moment is not rebuilt when the caller passes a
   * new function, so a callback captured when the moment opened would be the
   * one it ends with — even when the caller has moved on and the new
   * callback is the one that knows what is true now.
   */
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const onSkipRef = useRef(onSkip);
  onSkipRef.current = onSkip;
  const hapticRef = useRef(haptic);
  hapticRef.current = haptic;

  /**
   * The timers, so a skip can take them back.
   *
   * A skip ends the moment at once. The timers that were still waiting would
   * otherwise fire later and end it a second time, and the caller would be
   * told twice about one moment.
   */
  const timers = useRef<{
    burst?: ReturnType<typeof setTimeout>;
    settle?: ReturnType<typeof setTimeout>;
    done?: ReturnType<typeof setTimeout>;
  }>({});

  const clearTimers = () => {
    clearTimeout(timers.current.burst);
    clearTimeout(timers.current.settle);
    clearTimeout(timers.current.done);
    timers.current = {};
  };

  useEffect(() => {
    if (!visible) {
      setPhase('done');
      dim.value = withTiming(0, { duration: 150 });
      contract.value = withTiming(1, { duration: 150 });
      bloomScale.value = withTiming(0, { duration: 150 });
      settle.value = withTiming(0, { duration: 150 });
      return undefined;
    }

    /**
     * The reduced-motion moment.
     *
     * design.md 8.6 — "no overshoot, no ambient loops, no bursts. Replace
     * motion with 200ms fades and a static glow." A burst is a flash of
     * colour and a jump of the scene; with the motion reduced, the moment
     * is the words and a fade, and it is over quickly.
     */
    if (reducedMotion) {
      setPhase('settle');
      dim.value = fade(0.42);
      contract.value = 1;
      bloomScale.value = 0;
      settle.value = fade(1);
      const kind = hapticRef.current;
      if (kind === 'heavy-success') haptics.heavySuccess();
      else if (kind !== 'none') haptics.notification(kind);
      const doneTimer = setTimeout(() => {
        setPhase('done');
        onDoneRef.current?.();
      }, durations.reducedMotionMs * 2);
      timers.current.done = doneTimer;
      return () => {
        clearTimeout(doneTimer);
        timers.current = {};
      };
    }

    setPhase('anticipation');
    dim.value = withTiming(0.42, { duration: timing.anticipation, easing: Easing.inOut(Easing.quad) });
    contract.value = withSpring(0.9, spring('spatial-default'));

    const burstTimer = setTimeout(() => {
      setPhase('burst');
      const kind = hapticRef.current;
      if (kind === 'heavy-success') haptics.heavySuccess();
      else if (kind !== 'none') haptics.notification(kind);
      bloomScale.value = withSpring(1, spring('spatial-fast'));
      contract.value = withSpring(1, spring('spatial-fast'));
    }, timing.anticipation);
    timers.current.burst = burstTimer;

    const settleTimer = setTimeout(() => {
      setPhase('settle');
      settle.value = withSpring(1, spring('effects-default'));
      dim.value = withTiming(0, { duration: timing.settle });
    }, timing.anticipation + timing.burst);
    timers.current.settle = settleTimer;

    const doneTimer = setTimeout(() => {
      setPhase('done');
      onDoneRef.current?.();
    }, timing.anticipation + timing.burst + timing.settle);
    timers.current.done = doneTimer;

    return () => {
      clearTimeout(burstTimer);
      clearTimeout(settleTimer);
      clearTimeout(doneTimer);
      timers.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, importance, reducedMotion]);

  const dimStyle = useAnimatedStyle(() => ({ opacity: dim.value }));
  const contractStyle = useAnimatedStyle(() => ({ transform: [{ scale: contract.value }] }));
  const bloomStyle = useAnimatedStyle(() => ({
    opacity: bloomScale.value * 0.5,
    transform: [{ scale: 0.6 + bloomScale.value * 0.9 }],
  }));
  const settleStyle = useAnimatedStyle(() => ({
    opacity: settle.value,
    transform: [{ translateY: (1 - settle.value) * 16 }],
  }));

  if (!visible || phase === 'done') return null;

  return (
    <View style={styles.overlay} pointerEvents="box-none">
      <Animated.View style={[styles.dim, dimStyle]} pointerEvents="none" />
      <Animated.View
        style={[styles.bloom, { backgroundColor: bloom }, bloomStyle]}
        pointerEvents="none"
      />
      <Animated.View style={[styles.center, contractStyle]} pointerEvents="none">
        <Animated.View style={settleStyle}>{children}</Animated.View>
      </Animated.View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Skip"
        style={styles.skip}
        onPress={() => {
          // The moment ends here and now. The timers that were still waiting
          // are taken back, so the caller is told once.
          clearTimers();
          setPhase('done');
          onSkipRef.current?.();
          onDoneRef.current?.();
        }}
      >
        <Glyph name="close" size={sizes.glyphSmall} color={colors['text-2']} />
      </Pressable>
    </View>
  );
}

const fill = {
  position: 'absolute' as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
};

const styles = StyleSheet.create({
  overlay: {
    ...fill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dim: {
    ...fill,
    backgroundColor: colors.space,
  },
  bloom: {
    position: 'absolute',
    width: sizes.momentCircle,
    height: sizes.momentCircle,
    borderRadius: sizes.momentCircle / 2,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  skip: {
    position: 'absolute',
    top: spacing.x12,
    right: spacing.x6,
    width: sizes.touchMin,
    height: sizes.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii['r-full'],
    backgroundColor: colors['surface-2'],
  },
});
