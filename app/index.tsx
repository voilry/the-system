/**
 * THE SYSTEM — Space.
 *
 * Source of truth: docs/design.md 11 (the Space). The Core, one System line,
 * one primary action and the dock. Nothing else. At least seventy percent of
 * the screen stays empty.
 */

import { Redirect, router, useIsFocused } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { Button } from '../src/components/Button';
import { Core } from '../src/components/core/Core';
import { useReducedMotion } from '../src/hooks/useReducedMotion';
import { Moment } from '../src/components/Moment';
import { Rise, RollingText } from '../src/components/motion';
import { ShapeCard } from '../src/components/Surfaces';
import { Dock, Screen } from '../src/components/Shell';
import { Text } from '../src/components/Text';
import { firstRunGoesToAwakening } from '../src/domain/flow';
import {
  closeRevealPlan,
  currentPlan,
  lastOpenDate,
  morningRevealPlan,
  spaceView,
} from '../src/domain/selectors';
import { dateKey } from '../src/engine/timers';
import { countNoun } from '../src/engine/copy';
import { isQuestLive } from '../src/engine/stateMachines';
import { clearShownUnlock, markPlanRevealShown } from '../src/engine/world';
import { goToDestination } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, sizes, spacing } from '../src/theme/tokens';
import { typeHeight } from '../src/theme/typography';

/**
 * How long after the day opens the Plan reveal still plays.
 *
 * The reveal belongs to the moment the plan goes live. It is not replayed
 * every time the app is opened, so a short window is enough.
 */
const REVEAL_WINDOW_MS = 10 * 60_000;

/**
 * How long the Space has to be in front of the user before the next
 * question card is asked.
 *
 * The cards are a queue, not a form. Three sheets in a row is a form with a
 * different name, and a card that waits forever is a card that is never
 * asked. So the first card of the visit is asked at once, and the next ones
 * arrive when the Space has been sitting in front of the user for a while.
 */
const CARD_DWELL_MS = 45_000;

export default function SpaceScreen(): React.ReactElement {
  const { state, actions, ready, update, loadStatus, planning } = useStore();
  const { width, fontScale } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const [context, setContext] = useState<string | undefined>(undefined);
  // The date the plan was last asked for. One attempt per day.
  const attemptedRef = useRef<string | undefined>(undefined);
  // The question card that was already shown, so it is never shown twice.
  const presentedRef = useRef<string | undefined>(undefined);
  // Whether the Space is the screen in front of the user. A card is never
  // pushed over another screen.
  const focused = useIsFocused();
  // The timer that takes the long-press line away again.
  const contextTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const now = Date.now();
  // The Space's line, its shape and its action are one answer, and the status
  // of the read of the world is part of it: a world the app could not read is
  // not a day with nothing in it. The planning flag is the app's own — a call
  // in flight is true only while this process is alive.
  const view = useMemo(
    () => spaceView(state, now, loadStatus, planning),
    [state, now, loadStatus, planning],
  );
  const plan = useMemo(() => currentPlan(state, now), [state, now]);
  const line = view.line;
  // The unlock that is waiting for its window. The queue plays one at a time:
  // a night that earned two unlocks plays two moments, one after the other.
  const unlock = state.pendingUnlocks?.[0];

  /**
   * The first run.
   *
   * There is no app before the user has woken up: the Space is the home of a
   * user the System knows, and a fresh install knows nothing yet. The
   * Awakening comes first, and the Space only appears once it is done.
   *
   * The move is a redirect and not an effect, so the Space is never painted
   * on a first run. An effect redirects after the first frame, and the frame
   * says "Nothing scheduled." — a line about a day that does not exist yet,
   * on the one morning the user has never seen the app.
   *
   * A world the app could not read is not a first run. The app knows
   * nothing about the user because it could not read anything, and the
   * Awakening would ask the user to say it all again.
   */
  const firstRun = ready && firstRunGoesToAwakening(state);

  useEffect(() => {
    if (!ready) return;
    if (firstRun) return;
    // The plan is asked for once per day. A second call would be a second
    // model request for the same day.
    const today = dateKey(new Date());
    if (attemptedRef.current === today) return;
    attemptedRef.current = today;
    void actions.ensureTodayPlan();
  }, [ready, firstRun, state.profile.onboarded, state.plans, actions]);

  // The plan reveal waits for morning, then plays once, when the day opens.
  //
  // design.md 15.5: "The Core pulses while the plan is generated. When
  // ready, the Plan reveal plays or waits for morning according to the
  // setting."
  //
  // The reveal belongs to a plan, not to a day: the same plan is shown at
  // the close of the night before and in the morning, and the mark has to
  // survive the day being opened. The screen is told which plan it shows,
  // so the mark and the picture can never disagree.
  useEffect(() => {
    if (!ready) return;
    const key = dateKey(new Date());
    const now = Date.now();

    if (state.settings.revealPlanAt === 'morning') {
      // In the morning the reveal plays for the day that has just opened.
      const live = morningRevealPlan(state, now);
      if (!live) return;
      const day = state.days[key];
      if (!day || day.openedAt === undefined) return;
      // The reveal plays once. The mark is on the plan, so a tick, a return
      // to the Space or a restart cannot put the user back in front of it.
      if (live.revealShownAt !== undefined) return;
      if (now - day.openedAt > REVEAL_WINDOW_MS) return;
      update((previous) => markPlanRevealShown(previous, live.date, now));
      router.replace({ pathname: '/plan-reveal', params: { date: live.date } });
      return;
    }

    // At the close the reveal plays for the plan that the close wrote. When
    // the close happened in the background, the user sees it the next time
    // the app is open.
    //
    // It waits for the close: while a day is still open, the reveal for the
    // day after it would come before the day it belongs to.
    if (lastOpenDate(state)) return;
    const waiting = closeRevealPlan(state, now);
    if (!waiting) return;
    update((previous) => markPlanRevealShown(previous, waiting.date, now));
    router.replace({ pathname: '/plan-reveal', params: { date: waiting.date } });
  }, [ready, state.days, state.plans, state.settings.revealPlanAt, update]);

  // A question card waits in the queue and is shown over Space. It never
  // covers a running quest.
  const queuedQuestion = state.questionQueue[0];
  const questRunning = useMemo(
    () =>
      Object.values(state.questRuntimes).some((runtime) => isQuestLive(runtime.state)),
    [state.questRuntimes],
  );

  useEffect(() => {
    // The card is asked over the Space, so the Space has to be the screen in
    // front of the user.
    if (!focused) return;
    if (!queuedQuestion) return;
    if (questRunning) return;
    if (presentedRef.current === queuedQuestion) return;
    // The first card of the visit is asked at once. The next one waits for
    // the Space to have been in front of the user for a while: the day must
    // not open with three sheets in a row, and the cards that are left must
    // still be asked.
    const wait = presentedRef.current === undefined ? 0 : CARD_DWELL_MS;
    const timer = setTimeout(() => {
      presentedRef.current = queuedQuestion;
      router.push({ pathname: '/question', params: { cardId: queuedQuestion } });
    }, wait);
    return () => clearTimeout(timer);
  }, [focused, queuedQuestion, questRunning]);

  const coreSize = Math.round(width * sizes.coreWidthRatio);

  const primary = useCallback(() => {
    if (view.action === 'close') {
      router.push('/complete-day');
      return;
    }
    if (view.action === 'reload') {
      // The device did not answer the first time. Ask it again.
      void actions.reloadWorld();
      return;
    }
    if (view.questId) {
      router.push({ pathname: '/quest', params: { questId: view.questId } });
      return;
    }
    if (view.action === 'begin' && plan) {
      goToDestination('today');
    }
  }, [view.action, view.questId, plan, actions]);

  const swipeUp = useMemo(
    () =>
      Gesture.Pan()
        .onEnd((event) => {
          if (event.translationY < -60 && Math.abs(event.translationY) > Math.abs(event.translationX)) {
            goToDestination('today');
          }
        }),
    [],
  );

  const showContext = useCallback(() => {
    const streak = state.economy.streak;
    setContext(streak > 0 ? `${countNoun(streak, 'day')} in a row` : 'No streak yet');
    // One timer at a time. A second long press started a second timer, and
    // the first one took the line away while the user was still reading it.
    if (contextTimer.current) clearTimeout(contextTimer.current);
    contextTimer.current = setTimeout(() => setContext(undefined), 2600);
  }, [state.economy.streak]);

  // The line goes away when the screen does.
  useEffect(() => {
    return () => {
      if (contextTimer.current) clearTimeout(contextTimer.current);
    };
  }, []);

  if (firstRun) return <Redirect href="/awakening" />;

  return (
    <Screen withDock={ready}>
      <View style={styles.captionSlot}>
        {view.caption ? (
          <Text variant="caption" color={colors['text-3']}>
            {view.caption}
          </Text>
        ) : null}
      </View>

      <View style={styles.center}>
        <RollingText
          text={line}
          style={[styles.lineSlot, { height: typeHeight('display-l', 2, fontScale) }]}
        />

        <GestureDetector gesture={swipeUp}>
          <View style={styles.coreSlot}>
            <Core
              state={view.coreState}
              rank={state.economy.rank}
              size={coreSize}
              progress={0}
              onPress={primary}
              onLongPress={showContext}
              reducedMotion={reducedMotion}
              accessibilityLabel={`${line} ${view.actionLabel || 'Space'}`}
            />
          </View>
        </GestureDetector>

        {context ? (
          <Rise trigger={context}>
            <Text variant="caption" color={colors['text-3']} align="center">
              {context}
            </Text>
          </Rise>
        ) : null}
      </View>

      <View style={styles.actionSlot}>
        {view.action !== 'none' ? (
          <Rise trigger={view.actionLabel}>
            <PrimaryAction
              label={view.actionLabel}
              onPress={primary}
            />
          </Rise>
        ) : null}
      </View>

      <Dock active="space" onSelect={goToDestination} />

      {/*
        plan.md 20 — the title-unlock window. The weekly review can earn a
        title or a class, and the unlock waits in the world until the user
        has seen it. The moment plays once: the mark is cleared when it ends.

        The window is a queue, so a night that earned two unlocks plays two
        moments. The key is the unlock itself: a new key remounts the moment,
        and the next unlock gets its own beat.
      */}
      <Moment
        key={unlock ? `${unlock.kind}:${unlock.id}` : 'none'}
        visible={Boolean(unlock)}
        importance="medium"
        haptic="success"
        onDone={() => update((previous) => clearShownUnlock(previous))}
      >
        <ShapeCard focal padding={spacing.x8} style={styles.titleCard}>
          <Text variant="caption" color={colors['text-2']}>
            {unlock?.kind === 'class' ? 'Class earned' : 'Title earned'}
          </Text>
          <Text variant="title">{unlock?.name}</Text>
          {unlock?.description ? (
            <Text variant="body" color={colors['text-2']}>
              {unlock.description}
            </Text>
          ) : null}
        </ShapeCard>
      </Moment>
    </Screen>
  );
}

function PrimaryAction({ label, onPress }: { label: string; onPress: () => void }): React.ReactElement {
  return <Button label={label} onPress={onPress} variant="primary" />;
}

const styles = StyleSheet.create({
  captionSlot: {
    minHeight: sizes.captionSlotHeight,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x6,
  },
  lineSlot: {
    maxWidth: sizes.lineMeasure,
    // The line has room for two lines whether it uses one or two, so the
    // Core never moves when the words change. The height is set from the
    // type scale and the system font size, so the second line is not cut
    // off at 130% (design.md 21.10).
    justifyContent: 'flex-end',
  },
  coreSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionSlot: {
    paddingBottom: spacing.x2,
  },
  titleCard: {
    gap: spacing.x2,
    alignItems: 'flex-start',
    minWidth: sizes.cardMinWidth,
  },
});
