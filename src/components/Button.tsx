/**
 * THE SYSTEM — buttons.
 *
 * Source of truth: docs/design.md 13.1 (Button). One primary per screen.
 * Pressed scales to 0.96 with the spatial-fast spring plus a light haptic,
 * and darkens one tone. Disabled is 40% opacity and never scales.
 */

import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptics as hapticService } from '../services/haptics';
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
  // How dark the button is while it is held down. The button darkens one
  // tone on the press, the way a surface does.
  const shade = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const shadeStyle = useAnimatedStyle(() => ({
    // One tone down: the veil takes a fraction of the fill away, the way
    // a surface darkens when it is held.
    opacity: shade.value * 0.14,
  }));

  const handlePress = () => {
    if (disabled) return;
    if (haptics) {
      // A button press is a light impact, whatever the variant.
      hapticService.impact();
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
        shade.value = withSpring(1, spring('effects-fast'));
      }}
      onPressOut={() => {
        scale.value = withSpring(1, spring('spatial-fast'));
        shade.value = withSpring(0, spring('effects-fast'));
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
        {variant === 'quiet' ? null : (
          // The darkening is a veil over the fill, so every tone darkens
          // the same amount: the bone pill, the ember pill and the quiet
          // surface alike.
          <Animated.View style={[styles.shade, shadeStyle]} pointerEvents="none" />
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
    // design.md 21.10 — the label scales with the system font size, so the
    // button has room for the label at any size. A fixed height would cut
    // the label off at 130%.
    paddingVertical: spacing.x2,
    overflow: 'hidden',
  },
  fullWidth: {
    width: '100%',
  },
  primary: {
    minHeight: sizes.primaryHeight,
  },
  system: {
    minHeight: sizes.primaryHeight,
  },
  secondary: {
    minHeight: sizes.secondaryHeight,
  },
  quiet: {
    minHeight: sizes.touchMin,
    paddingHorizontal: spacing.x2,
  },
  disabled: {
    opacity: 0.4,
  },
  labelWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  shade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.shadow,
  },
});
