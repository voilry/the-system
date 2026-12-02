/**
 * THE SYSTEM — inputs and sheets.
 *
 * Source of truth: docs/design.md 13.5 (Input) and 13.4 (Sheet).
 * Filled surfaces, no borders, a caret that turns ember on focus.
 */

import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { spring } from '../theme/springs';
import { colors, radii, sizes, spacing } from '../theme/tokens';
import { type as typeScale } from '../theme/typography';
import { Glyph } from './Glyph';
import { Text } from './Text';

export interface InputProps extends Omit<TextInputProps, 'style'> {
  label: string;
  /** The letter field is a large bone surface with ink text. */
  variant?: 'standard' | 'letter';
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<ViewStyle>;
}

export function Input({
  label,
  variant = 'standard',
  style,
  inputStyle,
  ...rest
}: InputProps): React.ReactElement {
  const [focused, setFocused] = useState(false);
  // Whether the field holds something. A controlled field is read from its
  // value; an uncontrolled one is remembered as it is typed.
  const [edited, setEdited] = useState(false);
  const lift = useSharedValue(0);

  const controlled = typeof rest.value === 'string' ? rest.value.length > 0 : Boolean(rest.value);
  const hasValue = controlled || edited;

  const animatedLabel = useAnimatedStyle(() => ({
    transform: [{ translateY: -lift.value * 14 }],
    opacity: 1 - lift.value * 0.25,
  }));

  const handleFocus = () => {
    setFocused(true);
    lift.value = withSpring(1, spring('effects-fast'));
  };

  const handleBlur = () => {
    setFocused(false);
    // The label stays out of the way when the field holds something. A
    // label that falls back onto the text is a label that hides what the
    // user wrote.
    lift.value = withSpring(hasValue ? 1 : 0, spring('effects-fast'));
  };

  const handleChangeText = (text: string) => {
    setEdited(text.length > 0);
    rest.onChangeText?.(text);
  };

  const isLetter = variant === 'letter';

  return (
    <View
      style={[
        styles.inputWrap,
        {
          backgroundColor: isLetter
            ? colors.bone
            : focused
              ? colors['surface-3']
              : colors['surface-2'],
          borderRadius: isLetter ? radii['r-lg'] : radii['r-md'],
        },
        style,
      ]}
    >
      <Animated.View
        style={[styles.inputLabel, animatedLabel]}
        // The floating label is a picture of the label. The field itself
        // carries the name, so a screen reader reads it once.
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text variant="caption" color={isLetter ? colors.ink : colors['text-2']}>
          {label}
        </Text>
      </Animated.View>
      <TextInput
        {...rest}
        // The field has to say what it is. A field with no name is a field
        // a screen reader cannot describe.
        accessibilityLabel={rest.accessibilityLabel ?? label}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onChangeText={handleChangeText}
        multiline={rest.multiline ?? isLetter}
        placeholderTextColor={colors['text-3']}
        selectionColor={colors.ember}
        cursorColor={colors.ember}
        style={[
          styles.input,
          {
            color: isLetter ? colors.ink : colors['text-1'],
            minHeight: isLetter ? 180 : sizes.secondaryHeight,
            textAlignVertical: isLetter ? 'top' : 'center',
          },
          inputStyle,
        ]}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * Sheet
 * ------------------------------------------------------------------ */

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** A top-left close or back action. */
  onBack?: () => void;
  title?: string;
}

export function Sheet({ visible, onClose, children, onBack, title }: SheetProps): React.ReactElement {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* The gesture root lives inside the modal as well. A sheet that
          holds a drag needs its own root, or the gesture never sees the
          touch. */}
      <GestureHandlerRootView style={styles.backdrop}>
        <Pressable style={styles.backdropFill} onPress={onClose} accessibilityLabel="Close" />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetWrapper}
          pointerEvents="box-none"
        >
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              {onBack ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                  onPress={onBack}
                  hitSlop={12}
                  style={styles.sheetButton}
                >
                  <Glyph name="back" size={24} color={colors['text-1']} />
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  onPress={onClose}
                  hitSlop={12}
                  style={styles.sheetButton}
                >
                  <Glyph name="close" size={24} color={colors['text-1']} />
                </Pressable>
              )}
              {title ? (
                <Text variant="caption" color={colors['text-2']} style={styles.sheetTitle}>
                  {title}
                </Text>
              ) : null}
            </View>
            {children}
          </View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  inputWrap: {
    paddingHorizontal: spacing.x4,
    paddingTop: spacing.x4,
    justifyContent: 'center',
  },
  inputLabel: {
    position: 'absolute',
    top: spacing.x4,
    left: spacing.x4,
  },
  input: {
    // design.md 5 — the field is set in the body size, the same size the
    // type scale gives the text around it.
    fontFamily: typeScale.body.fontFamily,
    fontSize: typeScale.body.fontSize,
    lineHeight: typeScale.body.lineHeight,
    paddingTop: spacing.x2,
    paddingBottom: spacing.x3,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.scrim,
  },
  backdropFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheetWrapper: {
    width: '100%',
  },
  sheet: {
    backgroundColor: colors['surface-1'],
    borderTopLeftRadius: radii['r-xl'],
    borderTopRightRadius: radii['r-xl'],
    paddingHorizontal: spacing.x6,
    paddingBottom: spacing.x12,
    paddingTop: spacing.x4,
    shadowColor: colors.shadow,
    shadowOpacity: 0.4,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: -8 },
    elevation: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x3,
    marginBottom: spacing.x4,
    minHeight: sizes.touchMin,
  },
  sheetButton: {
    width: sizes.touchMin,
    height: sizes.touchMin,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  sheetTitle: {
    flex: 1,
  },
});
