/**
 * THE SYSTEM — the Core's glow.
 *
 * Source of truth: docs/design.md 4.4 — "an optional very soft ember
 * radial glow behind the Core at 6 to 12% opacity" — and 10, where each
 * state of the Core carries its own glow: about 6% while it idles, about
 * 12% on a boss day, and none at all when the user is resting or has asked
 * to be left alone.
 *
 * The glow is a radial gradient, not a disc. A disc has an edge, and an
 * edge on a background is a shape the user can see; a gradient has a fall
 * off, and that is what "very soft" means.
 */

import React, { useId } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { colors } from '../theme/tokens';

export interface GlowProps {
  /** 0 for no glow at all. */
  intensity: number;
  /** The width and height of the glow. */
  size: number;
  /** How far the glow reaches outside the Core's own box. */
  offset: number;
}

export function Glow({ intensity, size, offset }: GlowProps): React.ReactElement | null {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  if (intensity <= 0 || size <= 0) return null;

  const radius = size / 2;

  return (
    <Svg
      width={size}
      height={size}
      style={[styles.glow, { top: offset, left: offset }]}
      pointerEvents="none"
    >
      <Defs>
        <RadialGradient id={`glow-${id}`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={colors.ember} stopOpacity={1} />
          <Stop offset="0.45" stopColor={colors.ember} stopOpacity={0.28} />
          <Stop offset="1" stopColor={colors.ember} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={radius} cy={radius} r={radius} fill={`url(#glow-${id})`} opacity={intensity} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  glow: {
    position: 'absolute',
  },
});
