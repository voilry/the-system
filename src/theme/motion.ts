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

export { entranceRise };
