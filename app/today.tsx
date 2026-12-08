/**
 * THE SYSTEM — Today.
 *
 * Source of truth: docs/design.md 15.2 (Today). The day's dungeon on one
 * screen. Floors are a vertical stack of shapes in reading order. No
 * connecting lines and no frames.
 *
 * A floor beyond the current one is locked, the boss floor is the last floor
 * and the largest, and a sealed quest stays invisible until it triggers.
 */

import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { providerReady } from '../src/ai/client';
import { Button } from '../src/components/Button';
import { Glyph } from '../src/components/Glyph';
import { Rise } from '../src/components/motion';
import { Dock, Screen } from '../src/components/Shell';
import { Text } from '../src/components/Text';
import { beforeWakeTime, currentPlan, lastOpenDate } from '../src/domain/selectors';
import { dungeonGateLine } from '../src/domain/lines';
import { dateKey, formatTimeOfDay, questTimerLabel } from '../src/engine/timers';
import { targetUnit } from '../src/engine/copy';
import { dungeonBroken, dungeonWaitReason, isFloorLocked, bossFloorId } from '../src/engine/world';
import { goToDestination, goToScreen } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, opacity, radii, sizes, spacing } from '../src/theme/tokens';
import { staggerDelay } from '../src/theme/motion';
import { leave } from '../src/theme/transitions';
import type { Quest, QuestState } from '../src/engine/types';
import { isQuestDone, isQuestLive } from '../src/engine/stateMachines';

export default function TodayScreen(): React.ReactElement {
  const { state, provider } = useStore();
  const now = Date.now();
  const plan = useMemo(() => currentPlan(state, now), [state, now]);

  const dungeon = plan?.dungeons[0];

  const floors = dungeon?.floors ?? [];

  // plan.md 7.2 — a dungeon that broke mid-day says so. The floors under it
  // are closed, and the screen does not pretend the day is still a dungeon.
  const broken = dungeon ? dungeonBroken(state, dungeon.floors[0]) : false;

  // plan.md 7.2 — a dungeon that is shut says why. The reason is the
  // engine's: the window it belongs to, or the moment it waits for.
  const gate = useMemo(
    () => (dungeon ? dungeonGateLine(dungeon, dungeonWaitReason(state, dungeon, now), now) : undefined),
    [dungeon, state, now],
  );

  // The boss floor is the engine's answer: the flagged one, or the last
  // floor when none is flagged. The screen asks, so the biggest floor on
  // the screen is the floor the engine will clear the dungeon on.
  const bossId = useMemo(() => (dungeon ? bossFloorId(dungeon) : undefined), [dungeon]);

  // Sealed quests are invisible until they are revealed.
  const revealed = useMemo(() => {
    if (!plan) return [] as Quest[];
    return plan.sealed
      .filter((event) => event.quest && state.questRuntimes[event.quest.id])
      .map((event) => event.quest as Quest);
  }, [plan, state.questRuntimes]);

  const standalone = plan?.quests ?? [];
  const quests = useMemo(() => [...floors, ...standalone, ...revealed], [floors, standalone, revealed]);

  // The engine owns the lock. The screen reads it so the two can never
  // disagree about which floor is open.
  //
  // A floor the user dodged is finished with, not closed: the engine locks
  // the floors under a broken dungeon, and the dodged floor itself is neither
  // open nor locked. The screen asks about that one on its own.
  const isLocked = (quest: Quest): boolean => {
    if (!dungeon || !quest.floorId) return false;
    if (state.questRuntimes[quest.id]?.state === 'declined') return false;
    return isFloorLocked(state, quest, now);
  };

  const current = quests.find((quest) => {
    const runtimeState = state.questRuntimes[quest.id]?.state;
    return runtimeState ? isQuestLive(runtimeState) : false;
  });
  const next = quests.find((quest) => {
    if (current?.id === quest.id) return false;
    if (state.questRuntimes[quest.id]?.state !== 'offered') return false;
    return !isLocked(quest);
  });

  const actionQuest = current ?? next;

  if (!plan) {
    // The day can have no live plan and still have something true to say:
    // the plan is written and waiting for the wake time, or an older day is
    // still open and has to be closed first. "No plan today" would be a lie
    // in both cases.
    const held = Boolean(state.plans[dateKey(new Date(now))]);
    const line = held && beforeWakeTime(state, now)
      ? 'The plan waits for morning.'
      : lastOpenDate(state)
        ? 'A day is still open.'
        : 'No plan today.';
    return (
      <Screen>
        <View style={styles.empty}>
          <Text variant="display-l" align="center">
            {line}
          </Text>
          <Button label="Back" onPress={() => goToScreen('/')} variant="secondary" />
        </View>
        <Dock active="today" onSelect={goToDestination} />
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

        {plan.fallback ? (
          // design.md 16.11 — say what happened and what is being done about
          // it. No placeholder tone, no apology.
          <Text variant="caption" color={colors['text-2']}>
            {providerReady(provider)
              ? "Couldn't plan the day. Using a lighter version."
              : 'No model set up. A starter day runs today.'}
          </Text>
        ) : null}

        {broken ? (
          // The dungeon collapsed. One line, no scolding: the facts are enough.
          <Text variant="caption" color={colors.clay}>
            The dungeon collapsed.
          </Text>
        ) : null}

        {gate ? (
          // The dungeon is shut for now. The screen says when it opens, or
          // what it is waiting for, so the lock is not a mystery.
          <Text variant="caption" color={colors['text-2']}>
            {gate}
          </Text>
        ) : null}

        {plan.amendedAt ? (
          // The day was rewritten mid-flight. The user should know that the
          // plan in front of them is not the one they woke up to.
          <Text variant="caption" color={colors['text-2']}>
            Rewritten at {formatTimeOfDay(plan.amendedAt)}.
          </Text>
        ) : null}

        <View style={styles.floors}>
          {quests.map((quest, index) => (
            <Floor
              key={quest.id}
              quest={quest}
              index={index}
              state={state.questRuntimes[quest.id]?.state ?? 'offered'}
              // The two-minute version is the quest the user is living now,
              // so the row says what the row is about.
              small={state.questRuntimes[quest.id]?.usedTwoMinute === true}
              isBoss={quest.id === bossId}
              locked={isLocked(quest)}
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

      <Dock active="today" onSelect={goToDestination} />
    </Screen>
  );
}

function Floor({
  quest,
  index,
  state,
  small,
  isBoss,
  locked,
  onPress,
}: {
  quest: Quest;
  index: number;
  state: QuestState;
  small: boolean;
  isBoss: boolean;
  locked: boolean;
  onPress: () => void;
}): React.ReactElement {
  const cleared = isQuestDone(state);
  const current = isQuestLive(state);
  // A dodged floor is not cleared and not locked: it is done with. The
  // caption says so, because the shape alone cannot.
  const dodged = state === 'declined';
  // A quest that ran out of time is not cleared either. It cost the user
  // the stake, so the screen says it, rather than showing an untouched
  // floor as if it were still waiting.
  const expired = state === 'expired';
  // The two-minute version is the quest the user is living now: it has its
  // own title, its own target and its own clock.
  const title = small ? quest.twoMinute.title : quest.title;
  const target = small ? quest.twoMinute.target : quest.target;
  const timer = small ? '2 min' : questTimerLabel(quest);
  // The unit agrees with the number: "1 squat" and "20 squats".
  const unit = targetUnit(target.value, target.unit);

  const background = locked
    ? colors['surface-1']
    : cleared
      ? colors['sage-container']
      : isBoss
        ? colors['ember-container']
        : current
          ? colors.bone
          : dodged || expired
            ? colors['surface-1']
            : colors['surface-2'];

  const textColor = current ? colors.ink : colors['text-1'];
  const secondary = current ? colors.ink : colors['text-2'];

  const scale = cleared ? 0.94 : current ? 1 : isBoss ? 1.06 : 0.97;

  // design.md 17 — a screen-reader label describes the state, not the shape.
  const spoken = locked
    ? `${title}, locked`
    : cleared
      ? `${title}, cleared`
      : current
        ? `${title}, in progress, ${timer}`
        : dodged
          ? `${title}, dodged`
          : expired
            ? `${title}, expired`
            : `${title}, ${timer}`;

  return (
    <Rise delayMs={staggerDelay(index)} exiting={leave()}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityState={{ disabled: locked }}
        disabled={locked}
        onPress={onPress}
        style={[
          styles.floor,
          {
            backgroundColor: background,
            borderRadius: radii['r-lg'],
            transform: [{ scale }],
            opacity: cleared ? opacity.cleared : dodged || expired ? opacity.missed : 1,
          },
        ]}
      >
        {cleared ? (
          <Glyph name="check" size={sizes.glyphSmall} color={colors['on-sage-container']} />
        ) : locked ? (
          <Glyph name="lock" size={sizes.glyphSmall} color={colors['text-3']} />
        ) : null}
        <View style={styles.floorText}>
          {/* The title of a locked floor stays visible. The lock glyph says
              the floor is closed; the plan should still be readable. */}
          <Text variant="title" color={locked ? colors['text-2'] : textColor}>
            {title}
          </Text>
          {!locked && !dodged && !expired ? (
            <Text variant="caption" color={secondary}>
              {target.value} {unit} · {timer}
            </Text>
          ) : dodged ? (
            <Text variant="caption" color={colors['text-3']}>
              Dodged.
            </Text>
          ) : expired ? (
            <Text variant="caption" color={colors['text-3']}>
              Expired.
            </Text>
          ) : (
            <Text variant="caption" color={colors['text-3']}>
              {target.value} {unit}
            </Text>
          )}
        </View>
      </Pressable>
    </Rise>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: spacing.x12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.x3,
    marginBottom: spacing.x2,
  },
  floors: {
    gap: spacing.x3,
  },
  floor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x4,
    padding: spacing.x6,
    // design.md 21.9 — the row is a touch target, so it says how tall it is.
    minHeight: sizes.touchMin,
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
    gap: spacing.x6,
  },
});
