/**
 * THE SYSTEM — the ambient clock.
 *
 * Source of truth: docs/design.md 17 — "Cap ambient layers at 30fps if
 * needed" — and 8.4 ("The background glow and grain drift extremely slowly,
 * with cycles of 12 to 20 seconds. Ambient motion pauses when the app is
 * backgrounded or the screen is not focused.").
 *
 * The ambient layers are the background grain and the Core's breathing. Both
 * move on their own, all the time, and neither is ever asked to. They share
 * one clock: a phase that runs at thirty frames a second, stops when the
 * user cannot see it, and picks up where it left off when they come back.
 */

import { useEffect } from 'react';
import {
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { AMBIENT_FRAME_MS, ambientPhase } from '../theme/motion';

export interface AmbientPhaseOptions {
  /** How long one full cycle takes. */
  cycleMs: number;
  /** Whether the layer is moving. */
  active: boolean;
}

/**
 * A phase that runs at thirty frames a second.
 *
 * The clock is read from the frame callback, not from a timer: the callback
 * runs on the UI thread, and the shared value it writes is the only thing
 * that reaches the view. The phase is advanced in capped steps, so a phone
 * that draws at 120 hertz still moves the layer thirty times a second.
 *
 * The phase is never reset. A layer that is paused keeps its place in the
 * cycle, so the user comes back to the same drift they left.
 */
export function useAmbientPhase({ cycleMs, active }: AmbientPhaseOptions): SharedValue<number> {
  const phase = useSharedValue(0);
  // The cycle length lives in a shared value so the frame callback never has
  // to be rebuilt when the Core changes its breath.
  const cycle = useSharedValue(cycleMs);
  // The time the clock has banked since the last capped frame.
  const elapsed = useSharedValue(0);

  useEffect(() => {
    cycle.value = cycleMs;
  }, [cycle, cycleMs]);

  const callback = useFrameCallback((frame) => {
    'worklet';
    const delta = frame.timeSincePreviousFrame ?? 0;
    elapsed.value += delta;
    if (elapsed.value < AMBIENT_FRAME_MS) return;
    const step = elapsed.value;
    elapsed.value = 0;
    phase.value = ambientPhase(phase.value, step, cycle.value);
  });

  useEffect(() => {
    callback.setActive(active);
  }, [active, callback]);

  return phase;
}
