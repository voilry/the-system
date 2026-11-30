/**
 * THE SYSTEM — buttons.
 *
 * Source of truth: docs/design.md 13.1 (Button). One primary per screen.
 * Pressed scales to 0.96 with the spatial-fast spring plus a light haptic.
 * Disabled is 40% opacity and never scales.
 */

import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { pressScale, spring } from '../theme/springs';
import { colors, radii, sizes, spacing } from '../theme/tokens';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'system' | 'secondary' | 'quiet';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Larger target for the one primary action. */
  fullWidth?: boolean;
  accessibilityLabel?: string;
  haptics?: boolean;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  style,
  fullWidth = true,
  accessibilityLabel,
  haptics = true,
}: ButtonProps): React.ReactElement {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = () => {
    if (disabled) return;
    if (haptics) {
      void Haptics.impactAsync(
        variant === 'primary' || variant === 'system'
          ? Haptics.ImpactFeedbackStyle.Light
          : Haptics.ImpactFeedbackStyle.Light,
      );
    }
    onPress();
  };

  const tone = toneFor(variant);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={() => {
        scale.value = withSpring(pressScale, spring('spatial-fast'));
      }}
      onPressOut={() => {
        scale.value = withSpring(1, spring('spatial-fast'));
      }}
      onPress={handlePress}
    >
      <Animated.View
        style={[
          styles.base,
          variant === 'primary' && styles.primary,
          variant === 'system' && styles.system,
          variant === 'secondary' && styles.secondary,
          variant === 'quiet' && styles.quiet,
          fullWidth && styles.fullWidth,
          disabled && styles.disabled,
          animatedStyle,
          style,
        ]}
      >
        {variant === 'quiet' ? (
          <Text variant="label" color={tone.text} align="center">
            {label}
          </Text>
        ) : (
          <View style={styles.labelWrap}>
            <Text variant="label" color={tone.text}>
              {label}
            </Text>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

function toneFor(variant: ButtonVariant): { background: string; text: string } {
  switch (variant) {
    case 'primary':
      return { background: colors.bone, text: colors.ink };
    case 'system':
      return { background: colors.ember, text: colors.ink };
    case 'secondary':
      return { background: colors['surface-2'], text: colors['text-1'] };
    case 'quiet':
    default:
      return { background: 'transparent', text: colors['text-2'] };
  }
}

const styles = StyleSheet.create({
  base: {
    minHeight: sizes.touchMin,
    borderRadius: radii['r-full'],
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.x6,
  },
  fullWidth: {
    width: '100%',
  },
  primary: {
    height: sizes.primaryHeight,
  },
  system: {
    height: sizes.primaryHeight,
  },
  secondary: {
    height: sizes.secondaryHeight,
  },
  quiet: {
    height: sizes.touchMin,
    paddingHorizontal: spacing.x2,
  },
  disabled: {
    opacity: 0.4,
  },
  labelWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
