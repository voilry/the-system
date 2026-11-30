/**
 * THE SYSTEM — Today.
 *
 * Source of truth: docs/design.md 15.2 (Today). The day's dungeon on one
 * screen. Floors are a vertical stack of shapes in reading order. No
 * connecting lines and no frames.
 */

import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button } from '../src/components/Button';
import { Glyph } from '../src/components/Glyph';
import { Dock, Screen } from '../src/components/Shell';
import { Text } from '../src/components/Text';
import { currentPlan } from '../src/domain/selectors';
import { useStore } from '../src/state/store';
import { colors, radii, spacing } from '../src/theme/tokens';
import type { Quest } from '../src/engine/types';

export default function TodayScreen(): React.ReactElement {
  const { state } = useStore();
  const now = Date.now();
  const plan = useMemo(() => currentPlan(state, now), [state, now]);

  const dungeon = plan?.dungeons[0];
  const quests = plan ? [...(dungeon?.floors ?? []), ...plan.quests] : [];

  const current = quests.find((quest) => {
    const runtime = state.questRuntimes[quest.id];
    return runtime?.state === 'accepted' || runtime?.state === 'in-progress';
  });
  const next = quests.find((quest) => state.questRuntimes[quest.id]?.state === 'offered');

  const actionQuest = current ?? next;

  if (!plan) {
    return (
      <Screen>
        <View style={styles.empty}>
          <Text variant="display-l" align="center">
            Nothing scheduled.
          </Text>
        </View>
        <Dock active="today" onSelect={(destination) => router.push(routeFor(destination))} />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <Text variant="display-m">{dungeon?.name ?? plan.focus}</Text>
          {dungeon ? (
            <Text variant="display-m" color={colors.ember}>
              {dungeon.rank}
            </Text>
          ) : null}
        </View>

        <View style={styles.floors}>
          {quests.map((quest, index) => (
            <Floor
              key={quest.id}
              quest={quest}
              index={index}
              state={state.questRuntimes[quest.id]?.state ?? 'offered'}
              isBoss={index === quests.length - 1 && (dungeon?.floors.length ?? 0) > 0}
              locked={Boolean(dungeon && index > 0 && state.dungeonRuntimes[dungeon.id]?.state === 'locked')}
              onPress={() => router.push({ pathname: '/quest', params: { questId: quest.id } })}
            />
          ))}
        </View>
      </ScrollView>

      <View style={styles.action}>
        {actionQuest ? (
          <Button
            label={current ? 'Resume' : 'Begin'}
            onPress={() => router.push({ pathname: '/quest', params: { questId: actionQuest.id } })}
            variant="primary"
          />
        ) : null}
      </View>

      <Dock active="today" onSelect={(destination) => router.push(routeFor(destination))} />
    </Screen>
  );
}

function Floor({
  quest,
  index,
  state,
  isBoss,
  locked,
  onPress,
}: {
  quest: Quest;
  index: number;
  state: string;
  isBoss: boolean;
  locked: boolean;
  onPress: () => void;
}): React.ReactElement {
  const cleared = state === 'completed' || state === 'partial';
  const current = state === 'accepted' || state === 'in-progress';

  const background = locked
    ? colors['surface-1']
    : cleared
      ? colors['sage-container']
      : isBoss
        ? colors['ember-container']
        : current
          ? colors.bone
          : colors['surface-2'];

  const textColor = current ? colors.ink : colors['text-1'];
  const secondary = current ? colors.ink : colors['text-2'];

  return (
    <Animated.View entering={FadeIn.duration(220).delay(index * 50)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${quest.title}${locked ? ', locked' : ''}`}
        disabled={locked}
        onPress={onPress}
        style={[
          styles.floor,
          {
            backgroundColor: background,
            borderRadius: radii['r-lg'],
            transform: [{ scale: current ? 1 : isBoss ? 1.04 : 0.96 }],
            opacity: cleared ? 0.9 : 1,
          },
        ]}
      >
        {cleared ? (
          <Glyph name="check" size={20} color={colors['on-sage-container']} />
        ) : locked ? (
          <Glyph name="lock" size={20} color={colors['text-3']} />
        ) : null}
        <View style={styles.floorText}>
          <Text variant="title" color={textColor}>
            {locked ? 'Locked floor' : quest.title}
          </Text>
          {!locked ? (
            <Text variant="caption" color={secondary}>
              {quest.target.value} {quest.target.unit} · {quest.timer.minutes} min
            </Text>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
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
    paddingBottom: spacing.x12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.x3,
    marginBottom: spacing.x8,
  },
  floors: {
    gap: spacing.x3,
  },
  floor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x4,
    padding: spacing.x6,
  },
  floorText: {
    flex: 1,
    gap: spacing.x1,
  },
  action: {
    paddingBottom: spacing.x2,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
