/**
 * THE SYSTEM — the quest window.
 *
 * Source of truth: docs/design.md 15.3 (Quest). A full-screen sheet. The
 * target is the hero numeral, the cue is a single line, stakes and reward
 * are one chip each, and the two-minute version is always available.
 */

import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button } from '../src/components/Button';
import { Core } from '../src/components/core/Core';
import { Glyph } from '../src/components/Glyph';
import { Moment } from '../src/components/Moment';
import { Chip, Numeral } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import { currentPlan } from '../src/domain/selectors';
import { formatClock, remainingMinutes } from '../src/engine/timers';
import { isFloorLocked, planQuests } from '../src/engine/world';
import { useStore } from '../src/state/store';
import { colors, radii, spacing } from '../src/theme/tokens';

export default function QuestScreen(): React.ReactElement {
  const { questId } = useLocalSearchParams<{ questId: string }>();
  const { state, actions } = useStore();
  const { width } = useWindowDimensions();
  const [now, setNow] = useState(Date.now());
  const [celebrate, setCelebrate] = useState(false);

  const plan = useMemo(() => currentPlan(state, now), [state, now]);
  const quest = useMemo(
    () => (plan ? planQuests(plan).find((entry) => entry.id === questId) : undefined),
    [plan, questId],
  );
  const dungeon = useMemo(
    () => plan?.dungeons.find((entry) => entry.id === quest?.floorId),
    [plan, quest?.floorId],
  );
  const runtime = quest ? state.questRuntimes[quest.id] : undefined;

  useEffect(() => {
    const handle = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(handle);
  }, []);

  if (!quest) {
    return (
      <View style={styles.fallback}>
        <Text variant="display-l" align="center">
          This quest is gone.
        </Text>
        <Button label="Back" onPress={() => router.back()} variant="secondary" />
      </View>
    );
  }

  const running = runtime?.state === 'in-progress';
  const done = runtime?.state === 'completed' || runtime?.state === 'partial';
  const closed = runtime?.state === 'declined' || runtime?.state === 'expired';
  const locked = isFloorLocked(state, quest);
  const remaining = runtime ? remainingMinutes(runtime, now) : quest.timer.minutes;
  const progress = running && runtime?.expiresAt ? 1 - remaining / quest.timer.minutes : 0;

  // One step at a time. Accepting and starting in the same tap started the
  // timer before the user had read the quest.
  const primaryLabel = done
    ? 'Done'
    : closed
      ? 'Done'
      : running
        ? 'Done'
        : runtime?.state === 'accepted'
          ? 'Start'
          : 'Accept';

  const handlePrimary = () => {
    if (done || closed) {
      router.back();
      return;
    }
    if (running) {
      actions.completeQuest(quest.id);
      setCelebrate(true);
      return;
    }
    if (runtime?.state === 'accepted') {
      actions.startQuest(quest.id);
      return;
    }
    actions.acceptQuest(quest.id);
  };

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
        <Text variant="caption" color={colors['text-2']}>
          {dungeon?.name ?? 'Quest'}
        </Text>
      </View>

      <Animated.View entering={FadeIn.duration(260)} style={styles.body}>
        <Text variant="display-m" align="center">
          {quest.title}
        </Text>

        <View style={styles.hero}>
          <Core
            state={running ? 'quest' : 'idle'}
            rank={state.economy.rank}
            size={Math.round(width * 0.38)}
            progress={Math.max(0, Math.min(1, progress))}
            accessibilityLabel={`Quest in progress, ${remaining} minutes left`}
          />
          <Numeral
            value={quest.target.value}
            unit={quest.target.unit}
            size="display-xl"
            align="center"
          />
          <Text variant="label" color={colors['text-2']} align="center">
            {running ? formatClock(remaining * 60) : `${quest.timer.minutes} min`}
          </Text>
        </View>

        <Text variant="body" color={colors['text-2']} align="center">
          {quest.cue}
        </Text>

        <View style={styles.chips}>
          {quest.reward.xp + quest.reward.gold + quest.reward.keys > 0 ? (
            <Chip
              label={`${quest.reward.xp} xp · ${quest.reward.gold} gold · ${quest.reward.keys} keys`}
              tone="reward"
              glyph="xp"
            />
          ) : null}
          {quest.stakes ? (
            <Chip
              label={`${quest.stakes.xp} xp · ${quest.stakes.gold} gold`}
              tone="stakes"
            />
          ) : null}
        </View>
      </Animated.View>

      <View style={styles.actions}>
        {locked && !running && !done ? (
          <Text variant="caption" color={colors['text-3']} align="center">
            The floor above has to be cleared first.
          </Text>
        ) : null}
        <Button
          label={primaryLabel}
          onPress={handlePrimary}
          disabled={locked && !running && !done}
          variant="primary"
        />
        {!running && !done && !closed ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => actions.useTwoMinuteVersion(quest.id)}
            style={styles.twoMinute}
          >
            <Text variant="label" color={colors['text-2']} align="center">
              Two-minute version
            </Text>
          </Pressable>
        ) : null}
      </View>

      <Moment
        visible={celebrate}
        importance="small"
        bloom={colors.sage}
        onDone={() => {
          setCelebrate(false);
          router.back();
        }}
      >
        <View style={styles.celebration}>
          <Text variant="display-m" align="center" color={colors.bone}>
            Quest complete
          </Text>
          <Numeral value={quest.reward.xp} unit="xp" tone="reward" size="display-l" align="center" glyph="xp" />
        </View>
      </Moment>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.space,
    paddingTop: spacing.x12,
    paddingBottom: spacing.x12,
    paddingHorizontal: spacing.x6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x3,
  },
  back: {
    width: 48,
    height: 48,
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x6,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.x3,
  },
  chips: {
    flexDirection: 'row',
    gap: spacing.x2,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  actions: {
    gap: spacing.x2,
  },
  twoMinute: {
    minHeight: 48,
    justifyContent: 'center',
  },
  celebration: {
    alignItems: 'center',
    gap: spacing.x4,
    backgroundColor: colors['surface-1'],
    borderRadius: radii['r-xl'],
    padding: spacing.x8,
  },
  fallback: {
    flex: 1,
    backgroundColor: colors.space,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x6,
    padding: spacing.x6,
  },
});
