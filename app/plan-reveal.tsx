/**
 * THE SYSTEM — plan reveal.
 *
 * Source of truth: docs/design.md 15.7 (Plan reveal). The Core opens into an
 * arch, the dungeon name rises, one line of description and the number of
 * floors. Under 2.5 seconds and skippable.
 */

import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { Button } from '../src/components/Button';
import { Core } from '../src/components/core/Core';
import { Glyph } from '../src/components/Glyph';
import { Text } from '../src/components/Text';
import { isLivePlan, revealPlan } from '../src/domain/selectors';
import { markPlanRevealShown } from '../src/engine/world';
import { useStore } from '../src/state/store';
import { colors, spacing } from '../src/theme/tokens';

/** design.md 15.7 — the whole beat is under two and a half seconds. */
const BEAT_MS = 2400;

export default function PlanRevealScreen(): React.ReactElement {
  const { state, update } = useStore();
  const { width } = useWindowDimensions();
  const entered = useRef(false);

  // The screen is told which plan it shows. The one that sent the user here
  // and the one that is marked as shown have to be the same plan, so the
  // date travels with the navigation.
  const params = useLocalSearchParams<{ date?: string | string[] }>();
  const requested = Array.isArray(params.date) ? params.date[0] : params.date;

  const now = Date.now();
  // The plan the user is about to live: today's when it has just gone live,
  // tomorrow's when the plan was written at the close of the night before.
  const plan = useMemo(() => {
    if (requested) {
      const wanted = state.plans[requested];
      if (wanted) return wanted;
    }
    return revealPlan(state, now);
  }, [requested, state, now]);

  // The reveal plays once for a plan. The mark is on the plan, so a tick, a
  // return to the Space or a restart cannot put the user back in front of it.
  useEffect(() => {
    if (!plan) return;
    update((previous) => markPlanRevealShown(previous, plan.date, Date.now()));
  }, [plan, update]);

  // A plan that is still waiting for its date has nothing on the stage yet.
  // Entering goes back to the Space, where the System waits with the user.
  const live = plan ? isLivePlan(plan) : false;
  const enter = useCallback(() => {
    router.replace(live ? '/today' : '/');
  }, [live]);

  const dungeon = plan?.dungeons[0];
  const floors = dungeon?.floors.length ?? 0;
  const quests = plan?.quests.length ?? 0;
  const countLabel = floors > 0 ? `${floors} floors` : quests > 0 ? `${quests} quests` : 'A quiet day';
  // The title is the dungeon name when there is one. Without a dungeon the
  // focus takes its place, and the line under it is left empty rather than
  // repeated. The focus is never empty: the plan is validated before it
  // reaches the world.
  const title = dungeon?.name ?? plan?.focus ?? '';
  const description = dungeon ? plan?.focus : undefined;

  // The beat plays itself. The button is there for anyone who wants it now.
  // There is nothing to play when there is no plan, so the screen waits.
  useEffect(() => {
    if (!plan) return;
    if (entered.current) return;
    entered.current = true;
    const timer = setTimeout(enter, BEAT_MS);
    return () => clearTimeout(timer);
  }, [enter, plan]);

  // There is no plan to show. The screen says so plainly and gets out of
  // the way: it never invents a dungeon to fill the beat.
  if (!plan) {
    return (
      <View style={styles.screen}>
        <View style={styles.body}>
          <Animated.View entering={FadeIn.duration(400)}>
            <Core
              state="idle"
              rank={state.economy.rank}
              size={Math.round(width * 0.38)}
              accessibilityLabel="No plan"
            />
          </Animated.View>
          <Text variant="display-l" align="center">
            No plan yet.
          </Text>
          <Text variant="body-l" color={colors['text-2']} align="center">
            The next day is written when the day closes.
          </Text>
        </View>
        <View style={styles.actions}>
          <Button label="Back" onPress={() => router.replace('/')} variant="primary" />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Skip"
        onPress={enter}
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
            {title}
          </Text>
          {description ? (
            <Text variant="body-l" color={colors['text-2']} align="center">
              {description}
            </Text>
          ) : null}
          <Text variant="caption" color={colors['text-3']} align="center">
            {countLabel}
          </Text>
        </Animated.View>
      </View>

      <View style={styles.actions}>
        <Button label="Enter" onPress={enter} variant="primary" />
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
