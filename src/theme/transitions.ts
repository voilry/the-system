/**
 * THE SYSTEM — the transitions.
 *
 * Source of truth: docs/design.md 8 (motion), 8.3 (behaviors) and 8.6
 * (reduced motion).
 *
 * The rules the app moves by live in motion.ts. This module carries them
 * out: the fade, the exit, and the entrance the screens use.
 */

import { FadeOut, ReduceMotion, withTiming } from 'react-native-reanimated';

import { entranceRise, exitMs } from './motion';
import { durations } from './tokens';

/**
 * A fade that plays even when the system asks for less motion.
 *
 * design.md 8.6 — "When the system reduce-motion setting is on: no
 * overshoot, no ambient loops, no bursts. Replace motion with 200ms fades
 * and a static glow."
 *
 * Reanimated's reduced-motion mode jumps straight to the end value. That
 * takes the motion away, and it takes the fade with it. A fade carries no
 * vestibular risk — it is the replacement the design asks for — so it plays
 * even when the rest of the motion does not.
 */
export function fade(value: number, durationMs: number = durations.reducedMotionMs) {
  return withTiming(value, { duration: durationMs, reduceMotion: ReduceMotion.Never });
}

/**
 * The exit every screen uses.
 *
 * design.md 8.3 — "Exits are quicker than entrances (about 70% of the time)
 * and never bounce." The element fades out where it stands: the screen is
 * calm on the way out as well.
 */
export function leave(durationMs = exitMs) {
  return FadeOut.duration(durationMs);
}

export { entranceRise };
