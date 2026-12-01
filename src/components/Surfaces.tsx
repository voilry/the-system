/**
 * THE SYSTEM — chips, shape cards, numerals, progress, switches and notices.
 *
 * Source of truth: docs/design.md 13.2 (Chip), 13.3 (Shape card),
 * 13.7 (Numeral), 13.8 (Progress), 13.9 (Notice), 13.10 (Switch and
 * selection).
 *
 * Fills, not frames. No borders anywhere.
 */

import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '../services/haptics';
import { pressScale, spring } from '../theme/springs';
import { colors, radii, sizes, spacing } from '../theme/tokens';
import { Glyph, type GlyphName } from './Glyph';
import { Text } from './Text';

/* ------------------------------------------------------------------ *
 * Chip
 * ------------------------------------------------------------------ */

export type ChipTone = 'neutral' | 'selected' | 'stakes' | 'reward' | 'rarity';

export interface ChipProps {
  label: string;
  tone?: ChipTone;
  onPress?: () => void;
  selected?: boolean;
  glyph?: GlyphName;
  style?: StyleProp<ViewStyle>;
}

export function Chip({
  label,
  tone = 'neutral',
  onPress,
  selected = false,
  glyph,
  style,
}: ChipProps): React.ReactElement {
  const palette = chipTone(tone, selected);
  const content = (
    <View style={[styles.chip, { backgroundColor: palette.background }, style]}>
      {glyph ? <Glyph name={glyph} size={16} color={palette.text} /> : null}
      <Text variant="label" color={palette.text}>
        {label}
      </Text>
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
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

function chipTone(tone: ChipTone, selected: boolean): { background: string; text: string } {
  if (selected) return { background: colors.bone, text: colors.ink };
  switch (tone) {
    case 'stakes':
      return { background: colors['clay-container'], text: colors['on-clay-container'] };
    case 'reward':
      return { background: colors['ember-container'], text: colors['on-ember-container'] };
    case 'rarity':
      return { background: colors['surface-3'], text: colors['text-1'] };
    case 'selected':
    case 'neutral':
    default:
      return { background: colors['surface-2'], text: colors['text-1'] };
  }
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

export function CurrencyChip({ amounts, tone = 'reward' }: CurrencyChipProps): React.ReactElement | null {
  const parts = (
    [
      { glyph: 'xp', value: amounts.xp },
      { glyph: 'gold', value: amounts.gold },
      { glyph: 'key', value: amounts.keys },
    ] as Array<{ glyph: GlyphName; value: number }>
  ).filter((part) => part.value > 0);

  if (parts.length === 0) return null;

  const palette =
    tone === 'stakes'
      ? { background: colors['clay-container'], text: colors['on-clay-container'] }
      : { background: colors['ember-container'], text: colors['on-ember-container'] };

  return (
    <View
      style={[styles.chip, { backgroundColor: palette.background }]}
      accessibilityLabel={parts
        .map((part) => `${part.value} ${part.glyph === 'xp' ? 'xp' : part.glyph}`)
        .join(', ')}
    >
      {parts.map((part) => (
        <View key={part.glyph} style={styles.currency}>
          <Glyph name={part.glyph} size={16} color={palette.text} />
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
  const background = tone ?? (focal ? 'bone' : 'surface-1');
  const resolved = colors[background];
  const textColor = background === 'bone' ? colors.ink : colors['text-1'];

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: resolved,
          borderRadius: focal ? radii['r-xl'] : radii['r-lg'],
          padding,
        },
        style,
      ]}
    >
      <View style={textColor ? undefined : undefined}>{children}</View>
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
  const color =
    tone === 'reward' ? colors.ember : tone === 'stakes' ? colors.clay : colors['text-1'];

  return (
    <View style={[styles.numeralRow, align === 'center' && styles.numeralCenter]}>
      {glyph ? <Glyph name={glyph} size={size === 'display-xl' ? 28 : 22} color={color} /> : null}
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

export interface ProgressProps {
  /** 0..1 */
  value: number;
  tone?: 'ember' | 'sage' | 'bone';
  height?: number;
  style?: StyleProp<ViewStyle>;
}

export function Progress({
  value,
  tone = 'ember',
  height = sizes.progressTrack,
  style,
}: ProgressProps): React.ReactElement {
  const clamped = Math.max(0, Math.min(1, value));
  const width = useSharedValue(clamped);

  useEffect(() => {
    width.value = withTiming(clamped, { duration: 220 });
  }, [clamped, width]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: `${width.value * 100}%`,
  }));

  const fill = tone === 'sage' ? colors.sage : tone === 'bone' ? colors.bone : colors.ember;

  return (
    <View style={[styles.track, { height, borderRadius: radii['r-full'] }, style]}>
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

export function Switch({ value, onChange, accessibilityLabel }: SwitchProps): React.ReactElement {
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    progress.value = withSpring(value ? 1 : 0, spring('spatial-fast'));
  }, [value, progress]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: progress.value > 0.5 ? colors.ember : colors['surface-3'],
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
}

export function Notice({ message, tone = 'reward', visible }: NoticeProps): React.ReactElement | null {
  const opacity = useSharedValue(0);
  const translate = useSharedValue(-12);

  useEffect(() => {
    if (visible) {
      opacity.value = withSpring(1, spring('effects-fast'));
      translate.value = withSpring(0, spring('spatial-default'));
      const timer = setTimeout(() => {
        opacity.value = withTiming(0, { duration: 200 });
        translate.value = withTiming(-12, { duration: 200 });
      }, 2500);
      return () => clearTimeout(timer);
    }
    opacity.value = withTiming(0, { duration: 200 });
    translate.value = withTiming(-12, { duration: 200 });
    return undefined;
  }, [visible, opacity, translate]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translate.value }],
  }));

  if (!visible) return null;

  const background =
    tone === 'reward' ? colors['ember-container'] : tone === 'stakes' ? colors['clay-container'] : colors['surface-2'];
  const text =
    tone === 'reward' ? colors['on-ember-container'] : tone === 'stakes' ? colors['on-clay-container'] : colors['text-1'];

  return (
    <Animated.View style={[styles.notice, { backgroundColor: background }, animatedStyle]} pointerEvents="none">
      <Text variant="label" color={text}>
        {message}
      </Text>
    </Animated.View>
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

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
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
        style={[
          styles.selectable,
          { backgroundColor: selected ? colors.bone : colors['surface-2'] },
          animatedStyle,
        ]}
      >
        <Text variant="title" color={selected ? colors.ink : colors['text-1']}>
          {title}
        </Text>
        <Text variant="body" color={selected ? colors.ink : colors['text-2']}>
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
    height: 34,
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
    marginBottom: 2,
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
    padding: 3,
    justifyContent: 'center',
  },
  switchThumb: {
    width: sizes.switchHeight - 6,
    height: sizes.switchHeight - 6,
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
