/**
 * THE SYSTEM — the theme's barrel.
 *
 * The barrel is what the app imports: `import { colors, springs } from
 * '../theme'`. It is a convenience, and a convenience can hide a missing
 * export behind a name that does not exist until the day it is used.
 *
 * The barrel has to carry everything the parts carry. Nothing may be lost
 * on the way through, and nothing may be added that the parts do not have.
 */

import { describe, expect, it, vi } from 'vitest';

// The barrel carries the transitions, and the transitions reach for
// Reanimated. The animation library is not a rule, and the rules are what
// this test is about.
vi.mock('react-native-reanimated', () => ({
  FadeOut: { duration: () => ({}) },
  ReduceMotion: { Never: 'never', System: 'system' },
  withTiming: (value: unknown) => value,
  withSpring: (value: unknown) => value,
  useSharedValue: (value: unknown) => ({ value }),
  useAnimatedStyle: () => ({}),
  interpolateColor: () => '',
}));

import * as barrel from '../src/theme';
import * as motion from '../src/theme/motion';
import * as springs from '../src/theme/springs';
import * as tokens from '../src/theme/tokens';
import * as transitions from '../src/theme/transitions';
import * as typography from '../src/theme/typography';

describe('the theme barrel', () => {
  it('carries the tokens', () => {
    for (const key of Object.keys(tokens)) {
      expect(barrel).toHaveProperty(key);
    }
  });

  it('carries the springs', () => {
    for (const key of Object.keys(springs)) {
      expect(barrel).toHaveProperty(key);
    }
  });

  it('carries the motion rules', () => {
    for (const key of Object.keys(motion)) {
      expect(barrel).toHaveProperty(key);
    }
  });

  it('carries the transitions', () => {
    for (const key of Object.keys(transitions)) {
      expect(barrel).toHaveProperty(key);
    }
  });

  it('carries the typography', () => {
    for (const key of Object.keys(typography)) {
      expect(barrel).toHaveProperty(key);
    }
  });

  it('names the same things the parts name', () => {
    const parts = new Set([
      ...Object.keys(tokens),
      ...Object.keys(springs),
      ...Object.keys(motion),
      ...Object.keys(transitions),
      ...Object.keys(typography),
    ]);
    for (const key of Object.keys(barrel)) {
      expect(parts.has(key)).toBe(true);
    }
  });
});
