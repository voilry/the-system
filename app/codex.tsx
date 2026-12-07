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

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Glyph, type GlyphName } from '../src/components/Glyph';
import { Sheet } from '../src/components/Forms';
import { Rise } from '../src/components/motion';
import { Text } from '../src/components/Text';
import { leaveScreen } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, radii, sizes, spacing } from '../src/theme/tokens';
import { staggerDelay } from '../src/theme/motion';
import { leave } from '../src/theme/transitions';
import type { Rarity } from '../src/engine/types';

/** One cell of the grid: a pool item or an entry the user already won. */
interface CodexSlot {
  id: string;
  name: string;
  description: string;
  rarity: Rarity;
  glyph: string;
  hint?: string;
}

const GLYPHS: GlyphName[] = ['space', 'today', 'vault', 'you', 'xp', 'gold', 'key', 'shard', 'flame'];

export default function CodexScreen(): React.ReactElement {
  const { state } = useStore();
  const [hint, setHint] = useState<CodexSlot | undefined>(undefined);

  const earned = useMemo(() => new Set(state.codex.map((entry) => entry.id)), [state.codex]);

  // The sets the pool implies, in the order the pool lists them.
  //
  // The collection is the truth and the pool is only what is up for grabs
  // now: a later plan can write a smaller pool, and an item the user has
  // already won must not vanish because of it. The entries the pool no
  // longer holds are shown as earned items of their own.
  const sets = useMemo(() => {
    const bySet = new Map<string, CodexSlot[]>();
    for (const item of state.gatePool) {
      const setId = item.id.split(':')[0] ?? item.id;
      const list = bySet.get(setId) ?? [];
      list.push({ id: item.id, name: item.name, description: item.description, rarity: item.rarity, glyph: item.glyph, hint: item.hint });
      bySet.set(setId, list);
    }
    for (const entry of state.codex) {
      if (bySet.has(entry.setId) && bySet.get(entry.setId)?.some((slot) => slot.id === entry.id)) continue;
      const list = bySet.get(entry.setId) ?? [];
      list.push({
        id: entry.id,
        name: entry.name,
        description: entry.description,
        rarity: entry.rarity,
        glyph: entry.glyph,
      });
      bySet.set(entry.setId, list);
    }
    return [...bySet.entries()];
  }, [state.gatePool, state.codex]);

  // design.md 15.9 — set completion is shown by how full the grid is, not
  // by a count in the header and not by a progress bar.

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => leaveScreen('/vault')}
          hitSlop={12}
          style={styles.back}
        >
          <Glyph name="back" size={sizes.glyphGrid} color={colors['text-1']} />
        </Pressable>
        <Text variant="title">Codex</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {sets.length === 0 ? (
          // design.md 21 — no dead ends. A collection with nothing in it
          // still says what it is and where the entries come from.
          <View style={styles.empty}>
            <Text variant="title">Nothing collected yet</Text>
            <Text variant="body" color={colors['text-2']}>
              The Gate opens sets. Clear quests to fill them.
            </Text>
          </View>
        ) : null}
        {sets.map(([setId, items], setIndex) => (
          <Rise
            key={setId}
            delayMs={staggerDelay(setIndex, 60)}
            exiting={leave()}
            style={styles.set}
          >
            <Text variant="title">{setName(setId, state.codexSets)}</Text>
            <View style={styles.grid}>
              {items.map((item) => {
                const isEarned = earned.has(item.id);
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={isEarned ? item.name : `${item.name}, locked`}
                    onPress={() => setHint(item)}
                    style={styles.slot}
                  >
                    <View style={[styles.slotShape, isEarned ? styles.slotEarned : styles.slotLocked]}>
                      {/* design.md 15.9 — a locked entry is the item's own
                          shape in a darker tone: tone only, no outline and no
                          question mark. The shape is what the player is
                          chasing, so it is shown from the start. */}
                      <Glyph
                        name={glyphFor(item)}
                        size={sizes.glyphHero}
                        color={isEarned ? colors.ink : colors['text-3']}
                      />
                    </View>
                    <Text
                      variant="caption"
                      color={isEarned ? colors['text-2'] : colors['text-3']}
                      numberOfLines={1}
                    >
                      {item.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Rise>
        ))}
      </ScrollView>

      <Sheet visible={Boolean(hint)} onClose={() => setHint(undefined)} title={hint?.name}>
        {hint && earned.has(hint.id) ? (
          <>
            <Text variant="body-l">{hint.description}</Text>
            <Text variant="caption" color={colors['text-2']}>
              {hint.rarity}
            </Text>
          </>
        ) : (
          // design.md 15.9 — a locked entry shows its hint. The description
          // is the reward; it waits until the entry is earned.
          <Text variant="body-l">{hint?.hint ?? 'Still locked.'}</Text>
        )}
        <View style={styles.sheetSpacer} />
      </Sheet>
    </View>
  );
}

function setName(setId: string, sets: { id: string; name: string }[]): string {
  const known = sets.find((entry) => entry.id === setId);
  if (known) return known.name;
  // A set id that the world has no name for still reads as a sentence.
  const words = setId.split('-').filter(Boolean);
  const first = words[0] ?? setId;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

function glyphFor(item: { glyph: string }): GlyphName {
  const candidate = item.glyph as GlyphName;
  return GLYPHS.includes(candidate) ? candidate : 'space';
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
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
    width: sizes.touchMin,
    height: sizes.touchMin,
    justifyContent: 'center',
  },
  scroll: {
    gap: spacing.x8,
    paddingBottom: spacing.x12,
  },
  set: {
    gap: spacing.x4,
  },
  empty: {
    gap: spacing.x3,
    paddingVertical: spacing.x8,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.x4,
  },
  slot: {
    width: '30%',
    gap: spacing.x2,
    // design.md 21.9 — the cell is a touch target, so it says how tall it is.
    minHeight: sizes.touchMin,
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
