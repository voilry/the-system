/**
 * THE SYSTEM — chips, shape cards, numerals, progress, switches and notices.
 *
 * Source of truth: docs/design.md 13.2 (Chip), 13.3 (Shape card),
 * 13.7 (Numeral), 13.8 (Progress), 13.9 (Notice), 13.10 (Switch and
 * selection).
 *
 * Fills, not frames. No borders anywhere.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { haptics } from '../services/haptics';
import { amountLine, type CurrencyUnit } from '../domain/currency';
import {
  chipTone,
  currencyTone,
  noticeTone,
  numeralTone,
  progressTone,
  selectableTone,
  shapeCardTone,
  type ChipTone,
} from '../theme/surfaces';
import { fade } from '../theme/transitions';
import { pressScale, spring } from '../theme/springs';
import { colors, durations, radii, sizes, spacing } from '../theme/tokens';
import { Glyph, type GlyphName } from './Glyph';
import { Text } from './Text';

/* ------------------------------------------------------------------ *
 * Chip
 * ------------------------------------------------------------------ */

export type { ChipTone } from '../theme/surfaces';

/**
 * How the chip is announced.
 *
 * A chip that picks one of several things is a radio; a chip that turns
 * something on is a checkbox. A screen reader says "selected" for a button,
 * which is not the same word as "checked", and design.md 17 asks for the
 * state to be described rather than decorated.
 */
export type ChipRole = 'button' | 'radio' | 'checkbox';

export interface ChipProps {
  label: string;
  tone?: ChipTone;
  onPress?: () => void;
  selected?: boolean;
  glyph?: GlyphName;
  /** How the chip is announced. */
  role?: ChipRole;
  style?: StyleProp<ViewStyle>;
}

export function Chip({
  label,
  tone = 'neutral',
  onPress,
  selected = false,
  glyph,
  role = 'button',
  style,
}: ChipProps): React.ReactElement {
  const palette = chipTone(tone, selected);
  const content = (
    <View style={[styles.chip, { backgroundColor: palette.background }, style]}>
      {glyph ? <Glyph name={glyph} size={sizes.glyphMicro} color={palette.text} /> : null}
      <Text variant="label" color={palette.text}>
        {label}
      </Text>
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'button' ? { selected } : { checked: selected }}
      // The chip is a small pill, but a tap target is never smaller than
      // 48dp (design.md 17). The hit area grows; the pill does not.
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
    >
      {content}
    </Pressable>
  );
}

/* ------------------------------------------------------------------ *
 * Currency chip
 * ------------------------------------------------------------------ */

/**
 * One chip, one currency set.
 *
 * design.md 15.3: the reward is one ember-container chip and the stakes
 * are one clay-container chip. Section 16.9: currency uses its glyph and
 * its lowercase name. The chip shows a glyph beside each number, so the
 * number is never a bare figure.
 */
export interface CurrencyChipProps {
  amounts: { xp: number; gold: number; keys: number };
  tone?: 'reward' | 'stakes';
}

/** The unit a glyph stands for, so the spoken form says "keys" and not "key". */
function unitOfGlyph(glyph: GlyphName): CurrencyUnit {
  if (glyph === 'xp') return 'xp';
  if (glyph === 'gold') return 'gold';
  return 'key';
}

export function CurrencyChip({ amounts, tone = 'reward' }: CurrencyChipProps): React.ReactElement | null {
  const parts = (
    [
      { glyph: 'xp', value: amounts.xp },
      { glyph: 'gold', value: amounts.gold },
      { glyph: 'key', value: amounts.keys },
    ] as Array<{ glyph: GlyphName; value: number }>
  ).filter((part) => part.value > 0);

  if (parts.length === 0) return null;

  const palette = currencyTone(tone);

  return (
    <View
      style={[styles.chip, { backgroundColor: palette.background }]}
      accessibilityLabel={parts
        .map((part) => amountLine(part.value, unitOfGlyph(part.glyph)))
        .join(', ')}
    >
      {parts.map((part) => (
        <View key={part.glyph} style={styles.currency}>
          <Glyph name={part.glyph} size={sizes.glyphMicro} color={palette.text} />
          <Text variant="label" color={palette.text}>
            {part.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * Shape card
 * ------------------------------------------------------------------ */

export interface ShapeCardProps {
  children: React.ReactNode;
  /** A focal card is bone with ink text and the largest radius. */
  focal?: boolean;
  tone?: 'surface-1' | 'surface-2' | 'surface-3' | 'bone' | 'ember-container' | 'sage-container';
  style?: StyleProp<ViewStyle>;
  padding?: number;
}

export function ShapeCard({
  children,
  focal = false,
  tone,
  style,
  padding = spacing.x6,
}: ShapeCardProps): React.ReactElement {
  const card = shapeCardTone(focal, tone);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: card.background,
          borderRadius: card.radius,
          padding,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * Numeral
 * ------------------------------------------------------------------ */

export interface NumeralProps {
  value: string | number;
  unit?: string;
  tone?: 'neutral' | 'reward' | 'stakes';
  size?: 'display-xl' | 'display-l';
  align?: 'left' | 'center';
  glyph?: GlyphName;
}

export function Numeral({
  value,
  unit,
  tone = 'neutral',
  size = 'display-xl',
  align = 'left',
  glyph,
}: NumeralProps): React.ReactElement {
  const color = numeralTone(tone);

  return (
    <View
      style={[styles.numeralRow, align === 'center' && styles.numeralCenter]}
      // design.md 17 — the number and its unit are one thing to a screen
      // reader. Left apart, they are read apart: a figure, then a word.
      accessible={Boolean(unit)}
      accessibilityLabel={unit ? `${value} ${unit}` : undefined}
    >
      {glyph ? <Glyph name={glyph} size={size === 'display-xl' ? sizes.glyphHero : sizes.glyphMedium} color={color} /> : null}
      <Text variant={size} color={color} align={align}>
        {value}
      </Text>
      {unit ? (
        <Text variant="label" color={colors['text-2']} style={styles.unit}>
          {unit}
        </Text>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * Progress (a thick pill track, never a hairline)
 * ------------------------------------------------------------------ */

/**
 * Progress is a fill, not a line.
 *
 * design.md 13.8 — "Progress is shown as the fill level of a shape ... or
 * as a thick pill track at least 12dp tall. Never a hairline bar."
 *
 * The fill moves with a spring. design.md 8 — "The approach follows
 * Material 3 Expressive: spring physics, not tweened curves" — and the
 * spring that is used is the calm one, because a bar that overshoots its
 * own value is lying about the value.
 */
export interface ProgressProps {
  /** 0..1 */
  value: number;
  tone?: 'ember' | 'sage' | 'bone';
  height?: number;
  style?: StyleProp<ViewStyle>;
  /**
   * What the bar is showing.
   *
   * design.md 17 — a screen-reader label describes the state. A bar with no
   * name is a shape.
   */
  accessibilityLabel?: string;
}

export function Progress({
  value,
  tone = 'ember',
  height = sizes.progressTrack,
  style,
  accessibilityLabel,
}: ProgressProps): React.ReactElement {
  const clamped = Math.max(0, Math.min(1, value));
  const width = useSharedValue(clamped);

  useEffect(() => {
    width.value = withSpring(clamped, spring('spatial-calm'));
  }, [clamped, width]);

  const animatedStyle = useAnimatedStyle(() => ({
    // The fill is resized rather than scaled, because the design asks for a
    // pill: a scaled pill would squash its own round end. The bar is twelve
    // deep and it moves only when the number it shows moves, so the layout
    // it asks for is the smallest one in the app (design.md 13.8).
    width: `${width.value * 100}%`,
  }));

  const fill = progressTone(tone);

  return (
    <View
      style={[styles.track, { height, borderRadius: radii['r-full'] }, style]}
      // design.md 17 — the bar tells a screen reader how far along it is.
      accessible={Boolean(accessibilityLabel)}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
    >
      <Animated.View
        style={[styles.trackFill, { backgroundColor: fill, borderRadius: radii['r-full'] }, animatedStyle]}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * Switch
 * ------------------------------------------------------------------ */

export interface SwitchProps {
  value: boolean;
  onChange: (next: boolean) => void;
  accessibilityLabel?: string;
}

/**
 * The switch.
 *
 * design.md 13.10 — "Large pill switch (52 by 32), bone thumb, ember track
 * when on."
 *
 * The track changes colour with the same spring that moves the thumb. A
 * track that flips from one colour to the other halfway through the move
 * is a switch that blinks; a track that changes as it travels is a switch
 * that turns.
 */
export function Switch({ value, onChange, accessibilityLabel }: SwitchProps): React.ReactElement {
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    progress.value = withSpring(value ? 1 : 0, spring('spatial-fast'));
  }, [value, progress]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [colors['surface-3'], colors.ember],
    ),
  }));

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * 20 }],
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={accessibilityLabel}
      // The track is a small pill, but the tap target is not (design.md 17).
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      onPress={() => {
        haptics.selection();
        onChange(!value);
      }}
    >
      <Animated.View style={[styles.switchTrack, trackStyle]}>
        <Animated.View style={[styles.switchThumb, thumbStyle]} />
      </Animated.View>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ *
 * Notice
 * ------------------------------------------------------------------ */

export interface NoticeProps {
  message: string;
  tone?: 'reward' | 'stakes' | 'neutral';
  visible: boolean;
  /** Called once the notice has left. */
  onGone?: () => void;
}

/**
 * A small floating pill at the top.
 *
 * design.md 13.9 — "A small floating pill at the top that rises in, holds
 * 2.5 seconds and leaves. It never blocks input."
 *
 * The notice leaves on its own. It is not a line of text that stays on the
 * screen until something else happens: it rises in, it holds, and it goes.
 * The leave is a fade, not a cut — the old code took the notice off the
 * screen the moment the parent said so, and the user never saw it go.
 */
export function Notice({
  message,
  tone = 'reward',
  visible,
  onGone,
}: NoticeProps): React.ReactElement | null {
  const opacity = useSharedValue(0);
  const translate = useSharedValue(-12);
  const [mounted, setMounted] = useState(false);
  const timers = useRef<{
    hold?: ReturnType<typeof setTimeout>;
    leave?: ReturnType<typeof setTimeout>;
  }>({});
  const onGoneRef = useRef(onGone);
  onGoneRef.current = onGone;
  // Whether the notice was ever on the screen. A notice that was never
  // shown has nothing to report when it leaves.
  const shownRef = useRef(false);
  // Whether the notice is on the screen right now. The ref is what the
  // effect reads: the state is what the screen draws, and reading the
  // state here would run the effect again every time the notice moved.
  const mountedRef = useRef(false);

  useEffect(() => {
    const clear = () => {
      clearTimeout(timers.current.hold);
      clearTimeout(timers.current.leave);
      timers.current = {};
    };

    const leave = () => {
      opacity.value = fade(0, durations.reducedMotionMs);
      translate.value = fade(-12, durations.reducedMotionMs);
      timers.current.leave = setTimeout(() => {
        mountedRef.current = false;
        setMounted(false);
        if (shownRef.current) onGoneRef.current?.();
      }, durations.reducedMotionMs + 40);
    };

    if (!visible) {
      // The notice leaves: it fades and slides away, and then it is gone.
      clear();
      if (mountedRef.current) leave();
      return clear;
    }

    clear();
    mountedRef.current = true;
    setMounted(true);
    shownRef.current = true;
    opacity.value = withSpring(1, spring('effects-fast'));
    translate.value = withSpring(0, spring('spatial-default'));

    // It holds, and then it goes.
    timers.current.hold = setTimeout(leave, durations.noticeHoldMs);

    return clear;
  }, [visible, message, opacity, translate]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translate.value }],
  }));

  if (!mounted) return null;

  const palette = noticeTone(tone);

  return (
    <Animated.View
      style={[styles.notice, { backgroundColor: palette.background }, animatedStyle]}
      pointerEvents="none"
      // design.md 17 — a screen reader has to hear it. The notice is the
      // only thing that says the purchase went through, and a confirmation
      // nobody hears is not a confirmation.
      accessibilityLiveRegion="polite"
      accessibilityRole="text"
      accessible
    >
      <Text variant="label" color={palette.text}>
        {message}
      </Text>
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ *
 * Radio group
 * ------------------------------------------------------------------ */

/**
 * A set of choices where only one can be picked.
 *
 * design.md 17 — a screen reader says "one of three" when the choices are
 * a group, and it only knows that from the parent. A column of radios with
 * no group around it is a column of radios that could all be on.
 */
export interface RadioGroupProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function RadioGroup({ children, style }: RadioGroupProps): React.ReactElement {
  return (
    <View accessibilityRole="radiogroup" style={style}>
      {children}
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * Selectable shape (used for mode and persona choices)
 * ------------------------------------------------------------------ */

export interface SelectableShapeProps {
  title: string;
  detail: string;
  selected: boolean;
  onPress: () => void;
}

export function SelectableShape({
  title,
  detail,
  selected,
  onPress,
}: SelectableShapeProps): React.ReactElement {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const palette = selectableTone(selected);

  return (
    <Pressable
      accessibilityRole="radio"
      // design.md 17 — a radio says "checked". "Selected" is the word a
      // button uses, and this is one of several, not a thing that is on.
      accessibilityState={{ checked: selected }}
      onPressIn={() => {
        scale.value = withSpring(pressScale, spring('spatial-fast'));
      }}
      onPressOut={() => {
        scale.value = withSpring(1, spring('spatial-fast'));
      }}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
    >
      <Animated.View
        style={[styles.selectable, { backgroundColor: palette.background }, animatedStyle]}
      >
        <Text variant="title" color={palette.title}>
          {title}
        </Text>
        <Text variant="body" color={palette.detail}>
          {detail}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x2,
    paddingHorizontal: spacing.x3,
    // design.md 21.10 — the label scales with the system font size, so the
    // chip grows instead of cutting the label off at 130%.
    minHeight: sizes.chipHeight,
    paddingVertical: spacing.x1,
    borderRadius: radii['r-full'],
  },
  currency: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x1,
  },
  card: {
    overflow: 'hidden',
  },
  numeralRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.x2,
  },
  numeralCenter: {
    justifyContent: 'center',
  },
  unit: {
    marginBottom: sizes.numeralUnitNudge,
  },
  track: {
    width: '100%',
    backgroundColor: colors['surface-3'],
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
  },
  switchTrack: {
    width: sizes.switchWidth,
    height: sizes.switchHeight,
    borderRadius: radii['r-full'],
    padding: sizes.switchInset,
    justifyContent: 'center',
  },
  switchThumb: {
    width: sizes.switchHeight - sizes.switchInset * 2,
    height: sizes.switchHeight - sizes.switchInset * 2,
    borderRadius: radii['r-full'],
    backgroundColor: colors.bone,
  },
  notice: {
    position: 'absolute',
    top: spacing.x12,
    alignSelf: 'center',
    paddingHorizontal: spacing.x4,
    paddingVertical: spacing.x3,
    borderRadius: radii['r-full'],
  },
  selectable: {
    borderRadius: radii['r-lg'],
    padding: spacing.x6,
    gap: spacing.x2,
  },
});
