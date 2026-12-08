/**
 * THE SYSTEM — Vault.
 *
 * Source of truth: docs/design.md 12 (four destinations) and 15.9 to 15.10.
 * The Gate is the focal object. The codex and the market are one gesture away.
 */

import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '../src/components/Button';
import { Glyph } from '../src/components/Glyph';
import { Rise } from '../src/components/motion';
import { Dock, Screen } from '../src/components/Shell';
import { Numeral, ShapeCard } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import { amountLine } from '../src/domain/currency';
import { countNoun } from '../src/engine/copy';
import { goToDestination } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, radii, sizes, spacing } from '../src/theme/tokens';

export default function VaultScreen(): React.ReactElement {
  const { state } = useStore();
  const canOpen = state.economy.keys > 0;

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <Rise>
          <ShapeCard focal style={styles.gateCard}>
            <Text variant="title" color={colors.ink}>
              Gate
            </Text>
            <Numeral
              value={state.economy.keys}
              tone="reward"
              size="display-xl"
              glyph="key"
            />
            {/* The line only appears when it carries information: how to get
                a key. The numeral above already says how many there are. */}
            {canOpen ? null : (
              <Text variant="caption" color={colors['text-2']}>
                Keys come from cleared quests.
              </Text>
            )}
            <Button
              label="Open"
              onPress={() => router.push('/gate')}
              variant="system"
              disabled={!canOpen}
            />
          </ShapeCard>
        </Rise>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Codex, ${countNoun(state.codex.length, 'relic')} collected`}
          onPress={() => router.push('/codex')}
          style={styles.row}
        >
          <Glyph name="vault" size={sizes.glyphGrid} color={colors['text-1']} />
          <View style={styles.rowText}>
            <Text variant="title">Codex</Text>
            <Text variant="caption" color={colors['text-2']}>
              {countNoun(state.codex.length, 'relic')} collected
            </Text>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Market, ${amountLine(state.economy.shards, 'shard')}`}
          onPress={() => router.push('/market')}
          style={styles.row}
        >
          <Glyph name="shard" size={sizes.glyphGrid} color={colors['text-1']} />
          <View style={styles.rowText}>
            <Text variant="title">Market</Text>
            <Text variant="caption" color={colors['text-2']}>
              {amountLine(state.economy.shards, 'shard')}
            </Text>
          </View>
        </Pressable>
      </ScrollView>

      <Dock active="vault" onSelect={goToDestination} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    gap: spacing.x6,
    paddingBottom: spacing.x12,
  },
  gateCard: {
    gap: spacing.x4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x4,
    backgroundColor: colors['surface-1'],
    borderRadius: radii['r-lg'],
    padding: spacing.x6,
    // design.md 21.9 — the row is a touch target, so it says how tall it is.
    minHeight: sizes.touchMin,
  },
  rowText: {
    flex: 1,
    gap: spacing.x1,
  },
});
