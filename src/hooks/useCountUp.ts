/**
 * A number that counts up instead of jumping.
 *
 * Source of truth: docs/design.md 8.3 ("Numbers count up with effects-default
 * easing when they change, and never jump").
 *
 * The delay lets a screen line the numbers up one after another, the way the
 * Complete Day ceremony shows its rewards.
 */

import { useEffect, useRef, useState } from 'react';

export function useCountUp(target: number, durationMs = 600, delayMs = 0): number {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  const frame = useRef<number | undefined>(undefined);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const run = () => {
      const start = performance.now();
      const origin = from.current;
      const delta = target - origin;

      if (delta === 0) {
        setValue(target);
        return;
      }

      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / durationMs);
        // Effects easing: decelerating, never overshooting.
        const eased = 1 - Math.pow(1 - t, 3);
        setValue(Math.round(origin + delta * eased));
        if (t < 1) {
          frame.current = requestAnimationFrame(tick);
        } else {
          from.current = target;
        }
      };

      frame.current = requestAnimationFrame(tick);
    };

    if (delayMs > 0) {
      timer = setTimeout(run, delayMs);
    } else {
      run();
    }

    return () => {
      if (timer !== undefined) clearTimeout(timer);
      if (frame.current !== undefined) cancelAnimationFrame(frame.current);
      from.current = target;
    };
  }, [target, durationMs, delayMs]);

  return value;
}
