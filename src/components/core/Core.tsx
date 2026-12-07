/**
 * THE SYSTEM — the Core.
 *
 * Source of truth: docs/design.md 10 (the Core). One living thing: a soft
 * organic bone form that morphs with rank, breathes, carries a liquid ember
 * fill while a quest runs, opens into an arch when the day is ready to close
 * and blooms to take over when an interrupt arrives.
 *
 * Interaction: tap does the primary thing for the current state. Press and
 * hold contracts the form and reveals one quiet line of context.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import {
  Canvas,
  Fill,
  Group,
  LinearGradient,
  Path,
  Rect,
  Skia,
  usePathValue,
  vec,
} from '@shopify/react-native-skia';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import type { Rank } from '../../engine/types';
import { useAmbientPhase } from '../../hooks/useAmbientPhase';
import { haptics } from '../../services/haptics';
import { ambientWave, coreGlowIntensity, type CoreLook } from '../../theme/motion';
import { pressScale, spring } from '../../theme/springs';
import { colors, sizes } from '../../theme/tokens';
import { Glow } from '../Glow';
import {
  currentPoints,
  sampleShape,
  shapeForRank,
  type CoreShape,
} from './geometry';

export type CoreState = CoreLook;

export interface CoreProps {
  state: CoreState;
  rank: Rank;
  size: number;
  /** 0..1, how much ember liquid has risen inside the form. */
  progress?: number;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel: string;
  reducedMotion?: boolean;
}

/**
 * Build a closed smooth path from sampled points using Catmull-Rom to cubic
 * Bezier conversion. Runs as a worklet so the morph happens on the UI thread.
 */
function buildPath(
  builder: {
    moveTo: (x: number, y: number) => unknown;
    cubicTo: (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => unknown;
    close: () => unknown;
  },
  points: number[],
  size: number,
): void {
  'worklet';
  const count = Math.floor(points.length / 2);
  if (count < 4) return;
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * sizes.corePointRadius;

  const px = (index: number) => cx + (points[((index % count) + count) % count * 2] ?? 0) * radius;
  const py = (index: number) => cy + (points[((index % count) + count) % count * 2 + 1] ?? 0) * radius;

  builder.moveTo(px(0), py(0));
  for (let i = 0; i < count; i += 1) {
    const p0x = px(i - 1);
    const p0y = py(i - 1);
    const p1x = px(i);
    const p1y = py(i);
    const p2x = px(i + 1);
    const p2y = py(i + 1);
    const p3x = px(i + 2);
    const p3y = py(i + 2);
    const c1x = p1x + (p2x - p0x) / 6;
    const c1y = p1y + (p2y - p0y) / 6;
    const c2x = p2x - (p3x - p1x) / 6;
    const c2y = p2y - (p3y - p1y) / 6;
    builder.cubicTo(c1x, c1y, c2x, c2y, p2x, p2y);
  }
  builder.close();
}

export function Core({
  state,
  rank,
  size,
  progress = 0,
  onPress,
  onLongPress,
  accessibilityLabel,
  reducedMotion = false,
}: CoreProps): React.ReactElement {
  const shape = useMemo<CoreShape>(() => {
    if (state === 'close') return 'arch';
    return shapeForRank(rank);
  }, [state, rank]);

  const initialPoints = useMemo(() => sampleShape(shape), [shape]);

  const from = useSharedValue<number[]>(initialPoints);
  const to = useSharedValue<number[]>(initialPoints);
  const morph = useSharedValue(1);

  const squash = useSharedValue(1);
  const liquid = useSharedValue(progress);

  const previousShape = useRef(shape);
  const previousMorph = useRef(1);

  /**
   * Whether the Core is in front of the user.
   *
   * design.md 8.4 — "Ambient motion pauses when the app is backgrounded or
   * the screen is not focused." design.md 10 — "Pause when not focused."
   *
   * A Core that keeps breathing behind another screen, or behind the home
   * screen of the phone, is motion nobody can see and the battery pays for.
   */
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(() => AppState.currentState === 'active');

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      setForeground(status === 'active');
    });
    return () => subscription.remove();
  }, []);

  const awake = focused && foreground;

  // Breathing. The Core breathes with a scale change of 3% or less.
  //
  // design.md 10 — a boss day breathes slower and wider, a planning Core
  // pulses faster, and a resting Core does not breathe at all.
  const breatheCycleMs = state === 'boss' ? 9000 : state === 'planning' ? 4200 : 7600;

  /**
   * Whether the Core breathes.
   *
   * The breathing stops where the user cannot see it: behind another
   * screen, behind the home screen of the phone, and under the system's
   * reduced-motion setting. The form holds still instead of moving where
   * nobody is looking.
   */
  const breathing = awake && !reducedMotion && state !== 'resting' && state !== 'closing';

  // design.md 17 — the ambient layer moves at thirty frames a second, not at
  // whatever the display runs at. The Core shares the clock with the
  // background grain.
  const breathePhase = useAmbientPhase({ cycleMs: breatheCycleMs, active: breathing });

  /**
   * How much the Core is drawn in.
   *
   * design.md 15.5 — "The Core contracts, the scene dims." The day is
   * ending: the Core draws in and holds. It does not breathe, because a
   * breathing Core is a day that is still running.
   */
  const restScale = useSharedValue(1);

  /**
   * How much of the breath is in.
   *
   * It fades in and out over a fifth of a second, so the Core swells and
   * settles instead of snapping between sizes.
   */
  const breathAmount = useSharedValue(0);

  const breathe = useDerivedValue(() => {
    'worklet';
    const wave = ambientWave(breathePhase.value);
    return restScale.value * (1 + 0.03 * wave * breathAmount.value);
  });

  // Morph by interpolating sampled outlines, never by crossfading.
  useEffect(() => {
    if (previousShape.current === shape) return;
    const start = currentPoints(from.value, to.value, previousMorph.current);
    from.value = start;
    to.value = sampleShape(shape);
    morph.value = 0;
    previousShape.current = shape;
    previousMorph.current = 0;
    // Reduced motion: the form changes shape at once instead of morphing.
    morph.value = reducedMotion ? 1 : withSpring(1, spring('spatial-default'));
  }, [shape, from, to, morph, reducedMotion]);

  useEffect(() => {
    // The day is ending: the Core draws in and holds. It comes back out the
    // same way it went in.
    restScale.value =
      state === 'closing'
        ? withSpring(0.9, spring('spatial-default'))
        : withSpring(1, spring('spatial-default'));
  }, [restScale, state]);

  useEffect(() => {
    // The breath comes in and goes out softly. It starts at the bottom of
    // its cycle, so the Core swells from where it was rather than jumping.
    if (breathing) breathePhase.value = 0;
    breathAmount.value = withTiming(breathing ? 1 : 0, { duration: 200 });
  }, [breathing, breathePhase, breathAmount]);

  // The liquid fill is a state change too. It rises instantly when the
  // motion is reduced.
  useEffect(() => {
    liquid.value = reducedMotion ? progress : withTiming(progress, { duration: 400 });
  }, [progress, liquid, reducedMotion]);

  const points = useDerivedValue(() => {
    'worklet';
    const a = from.value;
    const b = to.value;
    const t = morph.value;
    const length = Math.min(a.length, b.length);
    const out = new Array<number>(length);
    for (let i = 0; i < length; i += 1) {
      const fromValue = a[i] ?? 0;
      const toValue = b[i] ?? 0;
      out[i] = fromValue + (toValue - fromValue) * t;
    }
    return out;
  });

  const initPath = useMemo(() => {
    const builder = Skia.PathBuilder.Make();
    buildPath(builder as never, initialPoints, size);
    return builder.build();
  }, [initialPoints, size]);

  const path = usePathValue((builder) => {
    'worklet';
    buildPath(builder as never, points.value, size);
  }, initPath);

  const liquidPath = usePathValue((builder) => {
    'worklet';
    const flat = points.value;
    const count = Math.floor(flat.length / 2);
    if (count < 4) return;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size * sizes.corePointRadius;
    const top = size * (1 - liquid.value);

    const px = (index: number) => cx + (flat[((index % count) + count) % count * 2] ?? 0) * radius;
    const py = (index: number) => cy + (flat[((index % count) + count) % count * 2 + 1] ?? 0) * radius;

    builder.moveTo(px(0), top);
    for (let i = 1; i < count; i += 1) builder.lineTo(px(i), py(i));
    builder.lineTo(px(count - 1), top);
    builder.close();
  }, initPath);

  const breatheStyle = useAnimatedStyle(() => ({
    transform: [{ scale: breathe.value * squash.value }],
  }));

  /**
   * The glow behind the Core.
   *
   * design.md 4.4 — "an optional very soft ember radial glow behind the
   * Core at 6 to 12% opacity". The Core knows its own state, so the Core
   * knows how much glow it carries: about 6% while it idles, about 12% on
   * a boss day, and none when the user is resting.
   */
  const glowSize = Math.round(size * 2.2);
  const glow = (
    <Glow
      intensity={coreGlowIntensity(state)}
      size={glowSize}
      offset={-Math.round((glowSize - size) / 2)}
    />
  );

  const canvas = (
    <Canvas style={StyleSheet.absoluteFill}>
      <Path path={path} color={colors.bone} />
      <Group clip={path}>
        <Rect x={0} y={0} width={size} height={size}>
          <Fill>
            <LinearGradient
              start={vec(0, 0)}
              end={vec(size, size)}
              colors={[colors.bone, colors['bone-dim']]}
            />
          </Fill>
        </Rect>
        <Path path={liquidPath} color={colors.ember} />
      </Group>
    </Canvas>
  );

  // The Core is a button only where it is the primary action: the Space.
  // Everywhere else it is a picture of the System, and it says so — an
  // element that announces itself as a button and does nothing when it is
  // pressed is a lie the screen reader has to tell. A decorative Core does
  // not answer a press either, so it does not pretend to be pressable.
  if (!onPress) {
    return (
      <View style={[styles.wrap, { width: size, height: size }]}>
        {glow}
        <Animated.View
          accessible
          accessibilityRole="image"
          accessibilityLabel={accessibilityLabel}
          style={[styles.wrap, { width: size, height: size }, breatheStyle]}
        >
          {canvas}
        </Animated.View>
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => {
        squash.value = withSpring(pressScale, spring('spatial-fast'));
        haptics.impact();
      }}
      onPressOut={() => {
        squash.value = withSpring(1, spring('spatial-fast'));
      }}
      delayLongPress={420}
    >
      <View style={[styles.wrap, { width: size, height: size }]}>
        {glow}
        <Animated.View style={[styles.wrap, { width: size, height: size }, breatheStyle]}>
          {canvas}
        </Animated.View>
      </View>
    </Pressable>
  );
}

/** A hook that reports the system's reduce-motion setting. */
export { useReducedMotion } from '../../hooks/useReducedMotion';

export type { SharedValue };

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
