/**
 * THE SYSTEM — the Codex.
 *
 * Source of truth: docs/design.md 15.9 (Codex). A grid of shapes per set.
 * Collected items are bone shapes with the item's glyph. Locked items are
 * surface-1 shapes with a darker silhouette inside: tone only, no outlines
 * and no question marks.
 */

import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Glyph } from '../src/components/Glyph';
import { Sheet } from '../src/components/Forms';
import { Text } from '../src/components/Text';
import { useStore } from '../src/state/store';
import { colors, radii, spacing } from '../src/theme/tokens';
import type { CodexEntry } from '../src/engine/types';

export default function CodexScreen(): React.ReactElement {
  const { state } = useStore();
  const [hint, setHint] = useState<CodexEntry | undefined>(undefined);

  const sets = useMemo(() => {
    const bySet = new Map<string, CodexEntry[]>();
    for (const entry of state.codex) {
      if (entry.hidden) continue;
      const list = bySet.get(entry.setId) ?? [];
      list.push(entry);
      bySet.set(entry.setId, list);
    }
    return [...bySet.entries()];
  }, [state.codex]);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          hitSlop={12}
          style={styles.back}
        >
          <Glyph name="back" size={24} color={colors['text-1']} />
        </Pressable>
        <Text variant="title">Codex</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {sets.map(([setId, entries], setIndex) => (
          <Animated.View key={setId} entering={FadeIn.duration(220).delay(setIndex * 60)} style={styles.set}>
            <Text variant="title">{setId}</Text>
            <View style={styles.grid}>
              {entries.map((entry) => (
                <Pressable
                  key={entry.id}
                  accessibilityRole="button"
                  accessibilityLabel={entry.name}
                  onPress={() => setHint(entry)}
                  style={styles.slot}
                >
                  <View style={styles.slotShape}>
                    <Glyph name={glyphFor(entry)} size={28} color={colors.ink} />
                  </View>
                  <Text variant="caption" color={colors['text-2']} numberOfLines={1}>
                    {entry.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Animated.View>
        ))}
      </ScrollView>

      <Sheet visible={Boolean(hint)} onClose={() => setHint(undefined)} title={hint?.name}>
        <Text variant="body-l">{hint?.description}</Text>
        <View style={styles.sheetSpacer} />
      </Sheet>
    </View>
  );
}

function glyphFor(entry: CodexEntry): 'space' | 'flame' | 'shard' | 'key' | 'xp' {
  switch (entry.rarity) {
    case 'legendary':
      return 'flame';
    case 'epic':
      return 'shard';
    case 'rare':
      return 'key';
    case 'common':
    default:
      return 'space';
  }
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.space,
    paddingTop: spacing.x12,
    paddingHorizontal: spacing.x6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x3,
    marginBottom: spacing.x6,
  },
  back: {
    width: 48,
    height: 48,
    justifyContent: 'center',
  },
  scroll: {
    gap: spacing.x8,
    paddingBottom: spacing.x12,
  },
  set: {
    gap: spacing.x4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.x4,
  },
  slot: {
    width: '30%',
    gap: spacing.x2,
  },
  slotShape: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radii['r-lg'],
    backgroundColor: colors.bone,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetSpacer: {
    height: spacing.x6,
  },
});
