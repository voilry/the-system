/**
 * THE SYSTEM — plan reveal.
 *
 * Source of truth: docs/design.md 15.7 (Plan reveal). The Core opens into an
 * arch, the dungeon name rises, one line of description and the number of
 * floors. Under 2.5 seconds and skippable.
 */

import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Button } from '../src/components/Button';
import { Core } from '../src/components/core/Core';
import { Glyph } from '../src/components/Glyph';
import { Rise } from '../src/components/motion';
import { Text } from '../src/components/Text';
import { isLivePlan, revealPlan } from '../src/domain/selectors';
import { countNoun } from '../src/engine/copy';
import { markPlanRevealShown } from '../src/engine/world';
import { goToScreen } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, sizes, spacing } from '../src/theme/tokens';

/** design.md 15.7 — the whole beat is under two and a half seconds. */
const BEAT_MS = 2400;

export default function PlanRevealScreen(): React.ReactElement {
  const { state, update } = useStore();
  const { width } = useWindowDimensions();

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
    goToScreen(live ? '/today' : '/');
  }, [live]);

  const dungeon = plan?.dungeons[0];
  const floors = dungeon?.floors.length ?? 0;
  const quests = plan?.quests.length ?? 0;
  const countLabel = floors > 0 ? countNoun(floors, 'floor') : quests > 0 ? countNoun(quests, 'quest') : 'A quiet day';
  // The title is the dungeon name when there is one. Without a dungeon the
  // focus takes its place, and the line under it is left empty rather than
  // repeated. The focus is never empty: the plan is validated before it
  // reaches the world.
  const title = dungeon?.name ?? plan?.focus ?? '';
  const description = dungeon ? plan?.focus : undefined;

  // The beat plays itself. The button is there for anyone who wants it now.
  // There is nothing to play when there is no plan, so the screen waits.
  //
  // design.md 15.7 — "The whole beat is under 2.5 seconds and skippable."
  // The timer is held in a ref and is not owned by the render: the screen
  // writes the "shown" mark as it opens, and that write replaces the plan
  // object. An effect that owned the timer was rebuilt by the write, took
  // the timer back and — the mark already being set — set no new one, so
  // the beat waited for a tap the design does not ask for.
  const enterTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const enterRef = useRef(enter);
  enterRef.current = enter;

  useEffect(() => {
    if (!plan) return;
    if (enterTimer.current !== undefined) return;
    enterTimer.current = setTimeout(() => {
      enterTimer.current = undefined;
      enterRef.current();
    }, BEAT_MS);
  }, [plan, enter]);

  useEffect(() => {
    // The timer only dies with the screen.
    return () => {
      if (enterTimer.current !== undefined) {
        clearTimeout(enterTimer.current);
        enterTimer.current = undefined;
      }
    };
  }, []);

  // There is no plan to show. The screen says so plainly and gets out of
  // the way: it never invents a dungeon to fill the beat.
  if (!plan) {
    return (
      <View style={styles.screen}>
        <View style={styles.body}>
          <Rise speed="spatial-slow">
            <Core
              state="idle"
              rank={state.economy.rank}
              size={Math.round(width * sizes.coreWidthRatio)}
              accessibilityLabel="No plan"
            />
          </Rise>
          <Text variant="display-l" align="center">
            No plan yet.
          </Text>
          <Text variant="body-l" color={colors['text-2']} align="center">
            The next day is written when the day closes.
          </Text>
        </View>
        <View style={styles.actions}>
          <Button label="Back" onPress={() => goToScreen('/')} variant="primary" />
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
        <Glyph name="close" size={sizes.glyphGrid} color={colors['text-2']} />
      </Pressable>

      <View style={styles.body}>
        <Rise speed="spatial-slow">
          <Core
            state="close"
            rank={state.economy.rank}
            size={Math.round(width * sizes.coreWidthRatio)}
            accessibilityLabel="The plan is ready"
          />
        </Rise>

        <Rise style={styles.copy}>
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
        </Rise>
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
    backgroundColor: 'transparent',
    paddingHorizontal: spacing.x6,
    paddingTop: spacing.x12,
    paddingBottom: spacing.x12,
  },
  skip: {
    position: 'absolute',
    top: spacing.x12,
    right: spacing.x6,
    width: sizes.touchMin,
    height: sizes.touchMin,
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
