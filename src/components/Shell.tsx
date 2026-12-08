/**
 * THE SYSTEM — the screen shell and the dock.
 *
 * Source of truth: docs/design.md 4.4 (the background: a vertical gradient
 * from space-lift to space, an optional soft ember radial glow behind the
 * Core, a faint film grain at 3 to 4% opacity, nothing else),
 * 7 (edge-to-edge, 24dp margins) and 12 (the dock).
 */

import React, { useEffect, useRef } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { dockMovesTo } from '../domain/flow';
import { type DockDestination } from '../domain/routes';
import { useStore } from '../state/store';
import { onTouch } from '../services/touch';
import { fade } from '../theme/transitions';
import { colors, margins, radii, shadow, sizes, spacing } from '../theme/tokens';
import { Glyph, type GlyphName } from './Glyph';
import { Text } from './Text';

export { DOCK_DESTINATIONS, routeFor, type DockDestination } from '../domain/routes';

export interface ScreenProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Extra bottom padding so the dock never covers content. */
  withDock?: boolean;
}

export function Screen({ children, style, withDock = true }: ScreenProps): React.ReactElement {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.screen, style]}>
      <View
        style={[
          styles.content,
          {
            paddingTop: insets.top + spacing.x4,
            paddingBottom: withDock ? insets.bottom + sizes.dockHeight + spacing.x8 : insets.bottom + spacing.x6,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * Dock
 * ------------------------------------------------------------------ */

export interface DockProps {
  active: DockDestination;
  onSelect: (destination: DockDestination) => void;
}

const DOCK_ITEMS: Array<{ id: DockDestination; glyph: GlyphName; label: string }> = [
  { id: 'space', glyph: 'space', label: 'Space' },
  { id: 'today', glyph: 'today', label: 'Today' },
  { id: 'vault', glyph: 'vault', label: 'Vault' },
  { id: 'you', glyph: 'you', label: 'You' },
];

export function Dock({ active, onSelect }: DockProps): React.ReactElement | null {
  const insets = useSafeAreaInsets();
  const opacity = useSharedValue(1);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The dock is the way to the other screens. When the app could not read
  // the world, the other screens have nothing true to show — an empty shelf,
  // a level of one, a day that was never planned — and a door to them is a
  // door to a lie. So the dock is not drawn.
  const { ready } = useStore();

  const wake = () => {
    // The dock is already awake most of the time. Starting a fade that goes
    // from one to one is work for nothing, and a touch bus hears every touch
    // the app gets (design.md 17 — no work on the JS thread that the screen
    // does not need).
    if (opacity.value < 1) opacity.value = fade(1, 160);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      opacity.value = fade(0.3, 400);
    }, 3000);
  };

  useEffect(() => {
    wake();
    // A touch anywhere in the app brings the dock back. It faded because
    // the user walked away from it; the user is here now.
    const stop = onTouch(wake);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  if (!ready) return null;

  return (
    <Animated.View
      style={[styles.dockWrapper, { bottom: insets.bottom + spacing.x4 }, animatedStyle]}
      pointerEvents="box-none"
    >
      <View style={styles.dock}>
        {DOCK_ITEMS.map((item) => {
          const selected = item.id === active;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={item.label}
              onPress={() => {
                wake();
                // The screen is already here. Pushing it again would stack a
                // second copy of the same screen behind the back gesture.
                if (!dockMovesTo(item.id, active)) return;
                onSelect(item.id);
              }}
              style={styles.dockItem}
              hitSlop={6}
            >
              <View style={[styles.dockGlyphWrap, selected && styles.dockGlyphSelected]}>
                <Glyph name={item.glyph} size={sizes.glyphMedium} color={selected ? colors.ink : colors['text-2']} />
              </View>
              {selected ? (
                <Text variant="caption" color={colors['text-1']}>
                  {item.label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  content: {
    flex: 1,
    paddingHorizontal: margins.horizontal,
  },
  dockWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x6,
    backgroundColor: colors['surface-2'],
    borderRadius: radii['r-full'],
    paddingHorizontal: spacing.x6,
    // design.md 21.10 — the label of the selected destination scales with
    // the system font size, so the dock grows instead of clipping it.
    minHeight: sizes.dockHeight,
    shadowColor: colors.shadow,
    shadowOpacity: shadow.dock.opacity,
    shadowRadius: shadow.dock.blur,
    shadowOffset: { width: 0, height: shadow.dock.offsetY },
    elevation: shadow.dock.elevation,
  },
  dockItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x2,
    minHeight: sizes.dockHeight,
  },
  dockGlyphWrap: {
    width: sizes.dockGlyph,
    height: sizes.dockGlyphHeight,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii['r-full'],
  },
  dockGlyphSelected: {
    backgroundColor: colors.bone,
  },
});
