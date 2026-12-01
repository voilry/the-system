/**
 * THE SYSTEM — Vault.
 *
 * Source of truth: docs/design.md 12 (four destinations) and 15.9 to 15.10.
 * The Gate is the focal object. The codex and the market are one gesture away.
 */

import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button } from '../src/components/Button';
import { Glyph } from '../src/components/Glyph';
import { Dock, Screen } from '../src/components/Shell';
import { Numeral } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import { useStore } from '../src/state/store';
import { colors, radii, spacing } from '../src/theme/tokens';

export default function VaultScreen(): React.ReactElement {
  const { state } = useStore();
  const canOpen = state.economy.keys > 0;

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <Animated.View entering={FadeIn.duration(240)} style={styles.gateCard}>
          <Text variant="title" color={colors.ink}>
            Gate
          </Text>
          <Numeral
            value={state.economy.keys}
            tone="reward"
            size="display-xl"
            glyph="key"
          />
          <Text variant="caption" color={colors['text-2']}>
            {canOpen ? 'One key opens the Gate.' : 'Keys arrive with the days.'}
          </Text>
          <Button
            label="Open"
            onPress={() => router.push('/gate')}
            variant="system"
            disabled={!canOpen}
          />
        </Animated.View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Codex, ${state.codex.length} collected`}
          onPress={() => router.push('/codex')}
          style={styles.row}
        >
          <Glyph name="vault" size={24} color={colors['text-1']} />
          <View style={styles.rowText}>
            <Text variant="title">Codex</Text>
            <Text variant="caption" color={colors['text-2']}>
              {state.codex.length} collected
            </Text>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Market, ${state.economy.shards} shards`}
          onPress={() => router.push('/market')}
          style={styles.row}
        >
          <Glyph name="shard" size={24} color={colors['text-1']} />
          <View style={styles.rowText}>
            <Text variant="title">Market</Text>
            <Text variant="caption" color={colors['text-2']}>
              {state.economy.shards} shards
            </Text>
          </View>
        </Pressable>
      </ScrollView>

      <Dock active="vault" onSelect={(destination) => router.push(routeFor(destination))} />
    </Screen>
  );
}

export function routeFor(destination: 'space' | 'today' | 'vault' | 'you'): string {
  switch (destination) {
    case 'today':
      return '/today';
    case 'vault':
      return '/vault';
    case 'you':
      return '/you';
    case 'space':
    default:
      return '/';
  }
}

const styles = StyleSheet.create({
  scroll: {
    gap: spacing.x6,
    paddingBottom: spacing.x12,
  },
  gateCard: {
    backgroundColor: colors.bone,
    borderRadius: radii['r-xl'],
    padding: spacing.x6,
    gap: spacing.x4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x4,
    backgroundColor: colors['surface-1'],
    borderRadius: radii['r-lg'],
    padding: spacing.x6,
  },
  rowText: {
    flex: 1,
    gap: spacing.x1,
  },
});
