/**
 * THE SYSTEM — inputs and sheets.
 *
 * Source of truth: docs/design.md 13.5 (Input) and 13.4 (Sheet).
 * Filled surfaces, no borders, a caret that turns ember on focus.
 */

import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { exitMs } from '../theme/motion';
import { spring } from '../theme/springs';
import { colors, radii, shadow, sizes, spacing } from '../theme/tokens';
import { type as typeScale, labelTravel } from '../theme/typography';
import { Glyph } from './Glyph';
import { Text } from './Text';

/**
 * The field.
 */
export interface InputProps extends Omit<TextInputProps, 'style'> {
  label: string;
  /**
   * The letter field is a large bone surface with ink text.
   *
   * `letter` is the card the letter sits in — a bone panel on a dark
   * surface. `letter-page` is the same field with no panel at all, for the
   * full-screen bone page of the Awakening (design.md 15.12), where the
   * letter is the page and nothing else is.
   */
  variant?: 'standard' | 'letter' | 'letter-page';
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<ViewStyle>;
}

/**
 * The field.
 *
 * design.md 13.5 — "Filled surface-2, r-md, 56 tall (multi-line grows). No
 * border. Focus lightens to surface-3 and the caret turns ember. The label
 * is the placeholder text and shrinks upward on focus. The letter field is
 * a large bone surface with ink text and no ruled lines."
 *
 * The field is 56 tall and the label lives inside it. At rest the label
 * stands where the text will stand, which is what a placeholder is; on
 * focus it shrinks and moves up to the top edge and the text takes the
 * middle. The label is the placeholder, so the field is never nameless and
 * never says what it is twice.
 *
 * The letter field is different on purpose: its label is a heading, not a
 * placeholder, and it stays where it is.
 */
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
  // The system font size. The field grows with it, so the text never has to
  // fight the label for the same 56 dp.
  const { fontScale } = useWindowDimensions();

  const controlled = typeof rest.value === 'string' ? rest.value.length > 0 : Boolean(rest.value);
  const hasValue = controlled || edited;

  const isLetter = variant === 'letter';
  const isLetterPage = variant === 'letter-page';
  // Both letter shapes are ink on bone. The page has no card around it; the
  // card is a bone panel on a dark surface.
  const onBone = isLetter || isLetterPage;
  // The letter's label is a heading. Only the ordinary field floats.
  const floating = !onBone;

  // The field is 56 tall and grows with the system font size. A container's
  // height is in dp and does not scale by itself, so the field is sized here
  // instead of being clipped (design.md 21.10).
  const fieldHeight = Math.max(sizes.inputHeight, sizes.inputHeight * fontScale);

  const lift = useSharedValue(floating && hasValue ? 1 : 0);
  const travel = labelTravel(fontScale);

  const animatedLabel = useAnimatedStyle(() => ({
    transform: [{ translateY: -lift.value * travel }, { scale: 1 - lift.value * 0.2 }],
    // design.md 17 — the label is the placeholder text, so it is text: it
    // has to reach the contrast body text needs on the field's own surface.
    // It brightens when the field is focused, the way the caret does.
    color: interpolateColor(lift.value, [0, 1], [colors['text-2'], colors['text-1']]),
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

  return (
    <View
      style={[
        styles.inputWrap,
        floating ? styles.inputWrapFloating : styles.inputWrapLetter,
        {
          backgroundColor: isLetterPage
            ? 'transparent'
            : isLetter
              ? colors.bone
              : focused
                ? colors['surface-3']
                : colors['surface-2'],
          borderRadius: isLetterPage ? 0 : isLetter ? radii['r-lg'] : radii['r-md'],
          paddingHorizontal: isLetterPage ? 0 : spacing.x4,
          paddingTop: isLetterPage ? 0 : isLetter ? spacing.x4 : 0,
        },
        floating ? { minHeight: fieldHeight } : null,
        style,
      ]}
    >
      {floating ? (
        <Animated.View
          style={styles.floatingLabel}
          pointerEvents="none"
          // The floating label is a picture of the label. The field itself
          // carries the name, so a screen reader reads it once.
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Animated.Text style={[styles.floatingLabelText, animatedLabel]}>{label}</Animated.Text>
        </Animated.View>
      ) : (
        <View style={styles.inputLabel}>
          <Text variant="caption" color={onBone ? colors.ink : colors['text-2']}>
            {label}
          </Text>
        </View>
      )}
      <TextInput
        {...rest}
        // The field has to say what it is. A field with no name is a field
        // a screen reader cannot describe.
        accessibilityLabel={rest.accessibilityLabel ?? label}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onChangeText={handleChangeText}
        multiline={rest.multiline ?? onBone}
        // The placeholder is text, so it is read at the tone text is read
        // at. On the letter's bone panel the dark ink is the readable one.
        placeholderTextColor={onBone ? colors.ink : colors['text-2']}
        selectionColor={colors.ember}
        cursorColor={colors.ember}
        style={[
          styles.input,
          {
            // design.md 15.12 — the letter is set at body-l. Everything else
            // is set in the body size, the same size the type scale gives
            // the text around it.
            fontFamily: onBone ? typeScale['body-l'].fontFamily : typeScale.body.fontFamily,
            fontSize: onBone ? typeScale['body-l'].fontSize : typeScale.body.fontSize,
            lineHeight: onBone ? typeScale['body-l'].lineHeight : typeScale.body.lineHeight,
            color: onBone ? colors.ink : colors['text-1'],
            // design.md 13.5 — the field is 56 tall and grows when it holds
            // more than one line. It also grows with the system font size,
            // so the text is never cut off.
            minHeight: isLetter ? 180 : isLetterPage ? 220 : fieldHeight,
            textAlignVertical: onBone ? 'top' : 'center',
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
  /**
   * The body scrolls.
   *
   * A sheet is anchored to the bottom of the screen and grows upwards. A
   * body that is taller than the screen would push its own actions off the
   * top, and the user would be left with a sheet they cannot answer and
   * cannot dismiss. A sheet that scrolls keeps every control reachable.
   */
  scroll?: boolean;
  /**
   * What the close action is called.
   *
   * design.md 17 — the name of a control says what it does. A sheet that
   * skips a question is not "Close", it is "Skip".
   */
  closeLabel?: string;
}

/**
 * The sheet.
 *
 * design.md 13.4 — "Bottom sheet, surface-1, top corners r-xl, a soft
 * shadow. Drag handle only if the sheet is draggable. Opens with
 * spatial-default. Dismiss by drag down or an explicit action."
 *
 * The sheet opens by rising into place on the spatial-default spring, and
 * it leaves by the same road, quicker and without a bounce. The old code
 * let the platform fade the whole modal in: a hard fade of a card that is
 * supposed to rise.
 */
export function Sheet({
  visible,
  onClose,
  children,
  onBack,
  title,
  scroll,
  closeLabel = 'Close',
}: SheetProps): React.ReactElement {
  // The modal is only taken off the screen once the sheet has left it.
  const [shown, setShown] = useState(visible);
  const lift = useSharedValue(visible ? 0 : 1);
  const scrim = useSharedValue(visible ? 1 : 0);
  const { height } = useWindowDimensions();

  useEffect(() => {
    if (visible) {
      setShown(true);
      lift.value = 1;
      scrim.value = 0;
      lift.value = withSpring(0, spring('spatial-default'));
      scrim.value = withSpring(1, spring('effects-default'));
      return undefined;
    }
    // The sheet leaves: it goes down and the scrim goes with it.
    lift.value = withTiming(1, { duration: exitMs });
    scrim.value = withTiming(0, { duration: exitMs });
    const timer = setTimeout(() => setShown(false), exitMs);
    return () => clearTimeout(timer);
  }, [visible, lift, scrim]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: lift.value * Math.min(height * 0.3, 320) }],
  }));

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: scrim.value,
  }));

  return (
    <Modal visible={shown} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {/* The gesture root lives inside the modal as well. A sheet that
          holds a drag needs its own root, or the gesture never sees the
          touch. */}
      <GestureHandlerRootView style={styles.backdrop}>
        <Animated.View style={[styles.scrim, scrimStyle]} pointerEvents="none" />
        {/*
          The scrim is a tap target for the finger and nothing else. It
          covers the whole screen, so a screen reader that walked into it
          would find one enormous invisible "Close" button and nothing
          else. It is not read; the sheet's own close action is (design.md
          17).
        */}
        <Pressable
          style={styles.backdropFill}
          onPress={onClose}
          accessible={false}
          importantForAccessibility="no"
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetWrapper}
          pointerEvents="box-none"
        >
          <Animated.View style={[styles.sheet, sheetStyle]}>
            <View style={styles.sheetHeader}>
              {onBack ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                  onPress={onBack}
                  hitSlop={12}
                  style={styles.sheetButton}
                >
                  <Glyph name="back" size={sizes.glyphGrid} color={colors['text-1']} />
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={closeLabel}
                  onPress={onClose}
                  hitSlop={12}
                  style={styles.sheetButton}
                >
                  <Glyph name="close" size={sizes.glyphGrid} color={colors['text-1']} />
                </Pressable>
              )}
              {title ? (
                <Text variant="caption" color={colors['text-2']} style={styles.sheetTitle}>
                  {title}
                </Text>
              ) : null}
            </View>
            {scroll ? (
              <ScrollView
                style={styles.sheetScroll}
                contentContainerStyle={styles.sheetScrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {children}
              </ScrollView>
            ) : (
              children
            )}
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  inputWrap: {
    justifyContent: 'center',
  },
  inputWrapFloating: {
    // design.md 13.5 — the field is 56 tall and the label lives inside it.
    minHeight: sizes.inputHeight,
  },
  inputWrapLetter: {
    paddingHorizontal: spacing.x4,
    paddingTop: spacing.x4,
  },
  floatingLabel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: spacing.x4,
    right: spacing.x4,
    justifyContent: 'center',
  },
  floatingLabelText: {
    fontFamily: typeScale.caption.fontFamily,
    fontSize: typeScale.caption.fontSize,
    lineHeight: typeScale.caption.lineHeight,
    letterSpacing: typeScale.caption.letterSpacing,
  },
  inputLabel: {
    marginBottom: spacing.x2,
  },
  input: {
    // design.md 5 — the field is set in the body size, the same size the
    // type scale gives the text around it.
    fontFamily: typeScale.body.fontFamily,
    fontSize: typeScale.body.fontSize,
    lineHeight: typeScale.body.lineHeight,
    paddingVertical: 0,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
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
    // A sheet grows upwards from the bottom of the screen. It stops at the
    // screen: a body taller than this would push its own actions out of
    // reach and leave the user in a sheet they cannot answer.
    maxHeight: '92%',
    shadowColor: colors.shadow,
    shadowOpacity: shadow.sheet.opacity,
    shadowRadius: shadow.sheet.blur,
    shadowOffset: { width: 0, height: shadow.sheet.offsetY },
    elevation: shadow.sheet.elevation,
  },
  sheetScroll: {
    // The scrolling body takes the room the sheet has and no more.
    flexGrow: 0,
    flexShrink: 1,
  },
  sheetScrollContent: {
    paddingBottom: spacing.x2,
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
