/**
 * THE SYSTEM — the system's reduce-motion setting.
 *
 * Source of truth: docs/design.md 8.6 ("When the system reduce-motion
 * setting is on: no overshoot, no ambient loops, no bursts. Replace motion
 * with 200ms fades and a static glow.").
 *
 * The setting is read once and kept current. Every part of the app that
 * moves asks this question, so the answer has to be the same everywhere:
 * the Core, the moments, the background.
 */

import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduced(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReduced(enabled);
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}
