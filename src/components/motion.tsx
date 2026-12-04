/**
 * THE SYSTEM — the shared entrances.
 *
 * Source of truth: docs/design.md 8.3 ("Elements rise 16 to 24dp while
 * fading in. Stagger by 40 to 60ms, max 6 staggered items, total under
 * 600ms") and 11.2 ("It rises in line by line when it changes").
 *
 * The rise is a spatial spring and the fade is an effect fade: the motion
 * moves and settles, the appearance never overshoots. Under the system's
 * reduced-motion setting the spring jumps to its place and the fade still
 * plays, which is the replacement the design asks for.
 */

import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';

import { entranceRise } from '../theme/motion';
import { spring, type SpringToken } from '../theme/springs';
import { fade } from '../theme/transitions';
import { durations } from '../theme/tokens';
import type { TypeToken } from '../theme/typography';
import { Text } from './Text';

export interface RiseProps {
  children: React.ReactNode;
  /**
   * The entrance runs again when this changes.
   *
   * The System line changes its words as the day moves on, and the line has
   * to rise again when it does.
   */
  trigger?: string | number;
  /** How long the entrance waits before it starts. */
  delayMs?: number;
  /**
   * Which spring carries the entrance.
   *
   * design.md 8.1 — "Use the default speed for most motion, fast for small
   * elements, slow for large ones."
   */
  speed?: SpringToken;
  style?: StyleProp<ViewStyle>;
  /** The exit, when the element leaves the screen. */
  exiting?: React.ComponentProps<typeof Animated.View>['exiting'];
}

/**
 * The entrance every screen uses.
 *
 * design.md 8.3 — "Elements rise 16 to 24dp while fading in. Stagger by 40
 * to 60ms, max 6 staggered items, total under 600ms."
 *
 * The element comes up from twenty dp below and fades in as it settles. The
 * spring is the spatial one: the movement overshoots a little, the way the
 * rest of the app moves.
 *
 * The entrance is drawn here, on the app's side, rather than by the
 * platform's layout animations, and that is on purpose. The platform's
 * layout animations jump to their end value when the system asks for less
 * motion, and a jump is a cut. This one fades instead — a 200ms fade with
 * no movement — which is the replacement design.md 8.6 asks for.
 */
export function Rise({
  children,
  trigger,
  delayMs = 0,
  speed = 'spatial-default',
  style,
  exiting,
}: RiseProps): React.ReactElement {
  const lift = useSharedValue(entranceRise);
  const opacity = useSharedValue(0);

  useEffect(() => {
    lift.value = entranceRise;
    opacity.value = 0;
    lift.value = withDelay(delayMs, withSpring(0, spring(speed)));
    opacity.value = withDelay(delayMs, fade(1));
    // The trigger is the point of the effect: the same children, a new
    // moment, a new entrance.
  }, [delayMs, speed, trigger, lift, opacity]);

  const animated = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: lift.value }],
  }));

  // The animated style comes last: the entrance owns the opacity and the
  // movement, whatever the caller wrote in the style.
  return (
    <Animated.View style={[style, animated]} exiting={exiting}>
      {children}
    </Animated.View>
  );
}

/**
 * The System's line, and the line that rolls.
 *
 * design.md 11.2 — "One System line above it, in display-l, at most 10
 * words. It changes with state... It rises in line by line when it
 * changes."
 *
 * The old line fades out of the slot, and the new one rises into it. The
 * line is never cut: it dissolves, and the new words come up from below
 * with the same spring the rest of the app moves on.
 */
export interface RollingTextProps {
  text: string;
  variant?: TypeToken;
  color?: string;
  align?: 'left' | 'center';
  style?: StyleProp<ViewStyle>;
}

export function RollingText({
  text,
  variant = 'display-l',
  color,
  align = 'center',
  style,
}: RollingTextProps): React.ReactElement {
  const [shown, setShown] = useState(text);
  const lift = useSharedValue(entranceRise);
  const opacity = useSharedValue(0);
  const previous = useRef(text);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // The first line of the Space rises into its place when the screen opens.
  useEffect(() => {
    lift.value = withSpring(0, spring('spatial-default'));
    opacity.value = fade(1);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [lift, opacity]);

  useEffect(() => {
    if (previous.current === text) return;
    previous.current = text;
    // The old line leaves first. Then the new one comes up.
    opacity.value = fade(0, durations.reducedMotionMs);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setShown(text);
      lift.value = entranceRise;
      opacity.value = 0;
      lift.value = withSpring(0, spring('spatial-default'));
      opacity.value = fade(1);
    }, durations.reducedMotionMs);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [text, lift, opacity]);

  const animated = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: lift.value }],
  }));

  return (
    <View style={[styles.roll, style]}>
      <Animated.View style={animated}>
        <Text variant={variant} color={color} align={align}>
          {shown}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  roll: {
    // The slot is the line's place. The line rises into it and the old one
    // leaves through it.
    overflow: 'hidden',
  },
});
