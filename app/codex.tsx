/**
 * THE SYSTEM — the Codex.
 *
 * Source of truth: docs/design.md 15.9 (Codex). A grid of shapes per set.
 * Collected items are bone shapes with the item's glyph. Locked items are
 * surface-1 shapes with a darker silhouette inside: tone only, no outlines
 * and no question marks.
 *
 * The full grid is visible from the start. A locked entry shows its hint in
 * a small sheet, so the gaps are visible and worth playing towards.
 */

import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Glyph, type GlyphName } from '../src/components/Glyph';
import { Sheet } from '../src/components/Forms';
import { Text } from '../src/components/Text';
import { useStore } from '../src/state/store';
import { colors, radii, spacing } from '../src/theme/tokens';
import type { GatePoolItem } from '../src/engine/types';

const GLYPHS: GlyphName[] = ['space', 'today', 'vault', 'you', 'xp', 'gold', 'key', 'shard', 'flame'];

export default function CodexScreen(): React.ReactElement {
  const { state } = useStore();
  const [hint, setHint] = useState<GatePoolItem | undefined>(undefined);

  const earned = useMemo(() => new Set(state.codex.map((entry) => entry.id)), [state.codex]);

  // The sets the pool implies, in the order the pool lists them.
  const sets = useMemo(() => {
    const bySet = new Map<string, GatePoolItem[]>();
    for (const item of state.gatePool) {
      const setId = item.id.split(':')[0] ?? item.id;
      const list = bySet.get(setId) ?? [];
      list.push(item);
      bySet.set(setId, list);
    }
    return [...bySet.entries()];
  }, [state.gatePool]);

  const total = state.gatePool.length;
  const collected = state.gatePool.filter((item) => earned.has(item.id)).length;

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
        <Text variant="caption" color={colors['text-3']}>
          {collected} of {total}
        </Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {sets.map(([setId, items], setIndex) => (
          <Animated.View key={setId} entering={FadeIn.duration(220).delay(setIndex * 60)} style={styles.set}>
            <Text variant="title">{setName(setId, state.codexSets)}</Text>
            <View style={styles.grid}>
              {items.map((item) => {
                const isEarned = earned.has(item.id);
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={isEarned ? item.name : 'Locked entry'}
                    onPress={() => setHint(item)}
                    style={styles.slot}
                  >
                    <View style={[styles.slotShape, isEarned ? styles.slotEarned : styles.slotLocked]}>
                      <Glyph
                        name={isEarned ? glyphFor(item) : 'lock'}
                        size={28}
                        color={isEarned ? colors.ink : colors['text-3']}
                      />
                    </View>
                    <Text variant="caption" color={colors['text-2']} numberOfLines={1}>
                      {isEarned ? item.name : 'Locked'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        ))}
      </ScrollView>

      <Sheet visible={Boolean(hint)} onClose={() => setHint(undefined)} title={hint?.name}>
        <Text variant="body-l">{hint?.description}</Text>
        {hint && !earned.has(hint.id) ? (
          <Text variant="caption" color={colors['text-2']}>
            {hint.hint ?? 'Still locked.'}
          </Text>
        ) : null}
        <View style={styles.sheetSpacer} />
      </Sheet>
    </View>
  );
}

function setName(setId: string, sets: { id: string; name: string }[]): string {
  const known = sets.find((entry) => entry.id === setId);
  if (known) return known.name;
  return setId.charAt(0).toUpperCase() + setId.slice(1);
}

function glyphFor(item: GatePoolItem): GlyphName {
  const candidate = item.glyph as GlyphName;
  return GLYPHS.includes(candidate) ? candidate : 'space';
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotEarned: {
    backgroundColor: colors.bone,
  },
  slotLocked: {
    backgroundColor: colors['surface-1'],
  },
  sheetSpacer: {
    height: spacing.x6,
  },
});
