/**
 * THE SYSTEM — plan reveal.
 *
 * Source of truth: docs/design.md 15.7 (Plan reveal). The Core opens into an
 * arch, the dungeon name rises, one line of description and the number of
 * floors. Under 2.5 seconds and skippable.
 */

import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Button } from '../src/components/Button';
import { Core } from '../src/components/core/Core';
import { Glyph } from '../src/components/Glyph';
import { Text } from '../src/components/Text';
import { useStore } from '../src/state/store';
import { colors, spacing } from '../src/theme/tokens';

export default function PlanRevealScreen(): React.ReactElement {
  const { state } = useStore();
  const { width } = useWindowDimensions();

  const plan = useMemo(() => {
    const dates = Object.keys(state.plans).sort();
    const latest = dates[dates.length - 1];
    return latest ? state.plans[latest] : undefined;
  }, [state.plans]);

  const dungeon = plan?.dungeons[0];
  const floors = dungeon?.floors.length ?? plan?.quests.length ?? 0;

  return (
    <View style={styles.screen}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Skip"
        onPress={() => router.replace('/today')}
        style={styles.skip}
        hitSlop={12}
      >
        <Glyph name="close" size={24} color={colors['text-2']} />
      </Pressable>

      <View style={styles.body}>
        <Animated.View entering={FadeIn.duration(400)}>
          <Core
            state="close"
            rank={state.economy.rank}
            size={Math.round(width * 0.38)}
            accessibilityLabel="The plan is ready"
          />
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(320)} style={styles.copy}>
          <Text variant="display-l" align="center">
            {dungeon?.name ?? plan?.focus ?? 'Tomorrow'}
          </Text>
          <Text variant="body-l" color={colors['text-2']} align="center">
            {plan?.focus ?? ''}
          </Text>
          <Text variant="caption" color={colors['text-3']} align="center">
            {floors} floors
          </Text>
        </Animated.View>
      </View>

      <View style={styles.actions}>
        <Button label="Enter" onPress={() => router.replace('/today')} variant="primary" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.space,
    paddingHorizontal: spacing.x6,
    paddingTop: spacing.x12,
    paddingBottom: spacing.x12,
  },
  skip: {
    position: 'absolute',
    top: spacing.x12,
    right: spacing.x6,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x8,
  },
  copy: {
    alignItems: 'center',
    gap: spacing.x3,
  },
  actions: {
    paddingBottom: spacing.x4,
  },
});
