/**
 * THE SYSTEM — You.
 *
 * Source of truth: docs/design.md 15.11 (You). The Core at the top with the
 * rank letter and level numeral beside it. Stats are a short vertical list.
 * Titles and history appear only when there is something to show.
 */

import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Core } from '../src/components/core/Core';
import { Glyph } from '../src/components/Glyph';
import { Rise } from '../src/components/motion';
import { Dock, Screen } from '../src/components/Shell';
import { Text } from '../src/components/Text';
import { levelProgress } from '../src/engine/economy';
import { formatDayKey } from '../src/engine/timers';
import { goToDestination } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, radii, sizes, spacing } from '../src/theme/tokens';

/** How many closed days the history shows. A week, not an archive. */
const HISTORY_LIMIT = 7;

export default function YouScreen(): React.ReactElement {
  const { state } = useStore();
  const { width } = useWindowDimensions();
  const progress = useMemo(() => levelProgress(state.economy.xp), [state.economy.xp]);

  // design.md 15.11 — history appears only when there is something to show.
  const days = useMemo(() => state.history.slice(-HISTORY_LIMIT).reverse(), [state.history]);

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <Rise style={styles.header}>
          <Core
            state="idle"
            rank={state.economy.rank}
            size={Math.round(width * sizes.coreWidthRatio)}
            // design.md 17 — the Core is one accessible element and its label
            // describes the state. The level's progress is part of that
            // state: the line under it is a caption, and a caption is not
            // what a screen reader reads out.
            //
            // design.md 22.3 — the rank is the Core's shape, not a badge or a
            // level bar, so there is no bar here. The words carry it.
            accessibilityLabel={`Rank ${state.economy.rank}, level ${state.economy.level}, ${progress.into} of ${progress.needed} xp`}
          />
          <View style={styles.headerText}>
            <Text variant="display-l" color={colors.ember}>
              {state.economy.rank}
            </Text>
            <Text variant="title">Level {state.economy.level}</Text>
            {state.profile.class ? (
              <Text variant="caption" color={colors['text-2']}>
                {state.profile.class.name}
              </Text>
            ) : null}
            <Text variant="caption" color={colors['text-2']}>
              {progress.into} of {progress.needed} xp
            </Text>
          </View>
        </Rise>

        {state.stats.length > 0 ? (
          <View style={styles.stats}>
            {state.stats.map((stat) => (
              <Pressable
                key={stat.id}
                accessibilityRole="button"
                accessibilityLabel={`${stat.name}, ${stat.value}. ${stat.evidence}`}
                onPress={() => router.push({ pathname: '/stat', params: { statId: stat.id } })}
                style={styles.statRow}
              >
                <View style={styles.statText}>
                  <Text variant="title">{stat.name}</Text>
                  <Text variant="caption" color={colors['text-2']}>
                    {stat.evidence}
                  </Text>
                </View>
                <Text variant="display-l">{stat.value}</Text>
                {stat.delta !== 0 ? (
                  <Text variant="label" color={stat.delta > 0 ? colors.ember : colors.clay}>
                    {stat.delta > 0 ? `+${stat.delta}` : stat.delta}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        ) : (
          // No stats yet. The line says what the System is waiting for, so
          // the gap reads as pending rather than broken.
          <Text variant="body" color={colors['text-2']}>
            Stats appear once there is evidence behind them.
          </Text>
        )}

        {state.titles.length > 0 ? (
          <View style={styles.titles}>
            {state.titles.map((title) => (
              <View key={title.id} style={styles.titleRow}>
                <Text variant="title">{title.name}</Text>
                <Text variant="caption" color={colors['text-2']}>
                  {title.description}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {days.length > 0 ? (
          <View style={styles.history}>
            {days.map((day) => {
              // A partial quest counts as cleared: the ceremony counts it
              // the same way, and the history must agree with it.
              const done = day.quests.filter(
                (quest) => quest.state === 'completed' || quest.state === 'partial',
              ).length;
              const total = day.quests.length;
              return (
                <View key={day.date} style={styles.historyRow}>
                  <View style={styles.historyText}>
                    <Text variant="title">{day.focus}</Text>
                    <Text variant="caption" color={colors['text-2']}>
                      {formatDayKey(day.date)}
                    </Text>
                  </View>
                  <Text variant="display-l">
                    {done}
                    <Text variant="display-l" color={colors['text-3']}>
                      /{total}
                    </Text>
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          onPress={() => router.push('/settings')}
          style={styles.settingsRow}
        >
          <Glyph name="settings" size={sizes.glyphGrid} color={colors['text-2']} />
          <Text variant="body" color={colors['text-2']}>
            Settings
          </Text>
        </Pressable>
      </ScrollView>

      <Dock active="you" onSelect={goToDestination} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    gap: spacing.x8,
    paddingBottom: spacing.x12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x6,
  },
  headerText: {
    gap: spacing.x1,
  },
  stats: {
    gap: spacing.x3,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x4,
    backgroundColor: colors['surface-1'],
    borderRadius: radii['r-lg'],
    padding: spacing.x4,
    // design.md 21.9 — the row is a touch target, so it says how tall it is.
    minHeight: sizes.touchMin,
  },
  statText: {
    flex: 1,
    gap: spacing.x1,
  },
  titles: {
    gap: spacing.x3,
  },
  titleRow: {
    backgroundColor: colors['surface-1'],
    borderRadius: radii['r-lg'],
    padding: spacing.x4,
    gap: spacing.x1,
  },
  history: {
    gap: spacing.x3,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x4,
    backgroundColor: colors['surface-1'],
    borderRadius: radii['r-lg'],
    padding: spacing.x4,
  },
  historyText: {
    flex: 1,
    gap: spacing.x1,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x3,
    minHeight: sizes.touchMin,
  },
});
