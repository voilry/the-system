/**
 * THE SYSTEM — the motion rules.
 *
 * Source of truth: docs/design.md 8 (motion), 8.3 (behaviors), 8.6 (reduced
 * motion) and 10 (the Core).
 *
 * These are the rules the app moves by, written down without a renderer
 * beside them: how long an exit is, how far a stagger waits, how much glow
 * the Core carries. The animated helpers that carry the rules out live in
 * transitions.ts.
 */

import { entranceRise, exitDurationRatio } from './springs';
import { durations } from './tokens';

/**
 * 8.3 — "Exits are quicker than entrances (about 70% of the time) and
 * never bounce."
 */
export const exitMs = Math.round(durations.defaultMs * exitDurationRatio);

/**
 * The Core's looks.
 *
 * The shape of the Core, not the world: the same names the Core has always
 * had, kept here so the motion rules can answer for it without reaching
 * into a component.
 */
export type CoreLook =
  | 'idle'
  | 'quest'
  | 'boss'
  | 'close'
  | 'closing'
  | 'interrupt'
  | 'resting'
  | 'planning';

/** 4.4 — "a very soft ember radial glow behind the Core at 6 to 12% opacity". */
export const GLOW_IDLE = 0.06;
export const GLOW_BOSS = 0.12;

/**
 * How much glow the Core carries.
 *
 * design.md 10 — "Idle | Slow breathing, soft ember glow behind it at
 * about 6%", "Boss day | Larger, slower breathing, glow at about 12%",
 * "Resting or override | Dimmed, no glow, no breathing".
 *
 * The planning Core pulses, so its glow tightens and loosens with it; the
 * intensity is the idle one and the pulse does the rest.
 */
export function coreGlowIntensity(state: CoreLook): number {
  switch (state) {
    case 'boss':
      return GLOW_BOSS;
    case 'resting':
      return 0;
    default:
      return GLOW_IDLE;
  }
}

/**
 * How long the nth item waits before it enters.
 *
 * design.md 8.3 — "Stagger by 40 to 60ms, max 6 staggered items, total
 * under 600ms." Past the sixth item the wait stops: a long list arrives
 * together instead of the last item arriving a second after the rest.
 */
export function staggerDelay(index: number, stepMs: number = durations.entranceStaggerMs): number {
  const capped = Math.min(Math.max(index, 0), durations.maxStaggeredItems - 1);
  return capped * stepMs;
}

/* ------------------------------------------------------------------ *
 * Ambient motion
 * ------------------------------------------------------------------ */

/**
 * design.md 17 — "Cap ambient layers at 30fps if needed."
 *
 * The background and the Core are ambient: they move on their own, all the
 * time, and nobody asked them to. On a phone that runs at 120 hertz, an
 * uncapped ambient layer asks the compositor to move a full-screen texture
 * twice as often as the eye can see. The cap is the rule, and it is here so
 * both ambient layers answer to the same one.
 */
export const AMBIENT_FPS = 30;

/** How long one ambient frame is. */
export const AMBIENT_FRAME_MS = 1000 / AMBIENT_FPS;

/**
 * The longest step an ambient layer may take in one frame.
 *
 * The clock stops when the app goes to the background, and the first frame
 * after it comes back can be seconds later. A layer that answered that gap
 * would jump across the screen; the step is capped so it moves on as if the
 * app had never left.
 */
export const AMBIENT_MAX_STEP_MS = 100;

/**
 * The ambient clock: one phase, one cycle.
 *
 * The phase runs from 0 to 1 over the cycle and wraps around. It is never
 * reset: a layer that is paused in the middle of its cycle picks up where it
 * left off when the user comes back, so the grain does not jump and the Core
 * does not jolt.
 *
 * @param phase the phase now, 0..1.
 * @param deltaMs how much time passed.
 * @param cycleMs how long one full cycle takes.
 */
export function ambientPhase(phase: number, deltaMs: number, cycleMs: number): number {
  'worklet';
  if (cycleMs <= 0) return phase;
  const step = Math.min(Math.max(deltaMs, 0), AMBIENT_MAX_STEP_MS);
  const next = phase + step / cycleMs;
  if (next < 1) return next;
  return next - Math.floor(next);
}

/**
 * The easing a number counts up with.
 *
 * design.md 8.3 — "Numbers count up with effects-default easing when they
 * change, and never jump."
 *
 * It is a cubic deceleration: fast at the start, slow at the end, and it
 * never goes past the number it is heading for. The effects springs are the
 * same idea in the spring form; this is the same idea in the number form.
 *
 * @param t how far along the count is, 0..1.
 */
export function effectsEase(t: number): number {
  'worklet';
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

/**
 * Where the layer is in its cycle: 0 at the start, 1 in the middle, 0 at
 * the end.
 *
 * A cosine, so the turn is smooth and the value at the wrap is the value at
 * the start. The grain never jumps when the cycle turns over, and the Core
 * swells and settles instead of ticking.
 */
export function ambientWave(phase: number): number {
  'worklet';
  return (1 - Math.cos(phase * 2 * Math.PI)) / 2;
}

export { entranceRise };
