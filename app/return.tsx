/**
 * THE SYSTEM — Return.
 *
 * Source of truth: docs/plan.md 5.5 (missed days and the return flow) and
 * docs/design.md 15.6 (Return). Quiet, with no drama. The facts, the cost,
 * then the one Complete Day window.
 */

import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '../src/components/Button';
import { Rise } from '../src/components/motion';
import { Numeral } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import { markMissedDays } from '../src/engine/world';
import { goToScreen } from '../src/services/navigation';
import { dateKey, formatDayKey, nextDayKey } from '../src/engine/timers';
import { countNoun } from '../src/engine/copy';
import { lastOpenDate } from '../src/domain/selectors';
import { useStore } from '../src/state/store';
import { colors, spacing } from '../src/theme/tokens';

export default function ReturnScreen(): React.ReactElement {
  const { state, update, actions } = useStore();
  const [ready, setReady] = useState(false);
  const [planning, setPlanning] = useState(false);

  const today = useMemo(() => dateKey(new Date()), []);

  // Marking is idempotent: the lifecycle may have done it already. The
  // tally is kept in the world so the facts survive the navigation.
  //
  // The updater runs against the live world, not against the state this
  // render closed over: the lifecycle marks the days as soon as the app
  // opens, and a stale copy would undo whatever landed in between.
  useEffect(() => {
    update((previous) => markMissedDays(previous, today).state);
    setReady(true);
  }, [today, update]);

  const tally = state.missedTally;
  const missedCount = tally?.dates.length ?? 0;
  const hasMissed = missedCount > 0;
  // What the missed days actually cost. A shield absorbed the loss, so the
  // cost can be nothing even though days were missed.
  const cost = useMemo(
    () => ({ xp: tally?.xpLost ?? 0, gold: tally?.goldLost ?? 0 }),
    [tally?.xpLost, tally?.goldLost],
  );

  // The day the Complete Day window applies to. Saying which day it is
  // tells the user what they are about to close, without scolding.
  //
  // There may be no such day. The user closed their last day and then was
  // away, so the days after it were missed and there is nothing left open.
  // The screen must not offer to close a day that was not opened.
  const closingDate = lastOpenDate(state);
  const canClose = closingDate !== undefined;

  const handlePrimary = async () => {
    if (canClose) {
      router.replace('/complete-day');
      return;
    }
    // The plan is written for the day after the day that was closed. A day
    // closed in the past — the user was away — does not bring yesterday
    // back: the next day is today.
    const closedDate = state.lastPlan?.date ?? today;
    const next = nextDayKey(closedDate, today);
    setPlanning(true);
    await actions.requestPlan(next);
    setPlanning(false);
    // The reveal waits for morning when the setting says so. The plan is
    // in the book; the Space shows it when the day opens.
    if (state.settings.revealPlanAt === 'close') {
      router.replace({ pathname: '/plan-reveal', params: { date: next } });
      return;
    }
    goToScreen('/');
  };

  return (
    <View style={styles.screen}>
      <View style={styles.body}>
        {ready ? (
          <Rise style={styles.headline}>
            {/*
              design.md 17 — the line changes while the screen waits for the
              plan, and a screen reader has to hear it when it changes.
            */}
            <View accessible accessibilityLiveRegion="polite" accessibilityRole="text">
              <Text variant="display-l" align="center">
                {planning ? 'Planning.' : hasMissed ? `${countNoun(missedCount, 'day')} missed.` : 'The next day.'}
              </Text>
            </View>
          </Rise>
        ) : null}

        {ready && hasMissed && cost ? (
          <Rise style={styles.cost}>
            {/*
              A cost of nothing is not shown. A shield the user bought held
              the loss, and a numeral that says zero is a number that carries
              no information (design.md 16.6).
            */}
            {cost.xp > 0 ? (
              <Numeral value={cost.xp} unit="xp lost" tone="stakes" size="display-l" glyph="xp" />
            ) : null}
            {cost.gold > 0 ? (
              <Numeral value={cost.gold} unit="gold lost" tone="stakes" size="display-l" glyph="gold" />
            ) : null}
          </Rise>
        ) : null}

        {ready && closingDate ? (
          <Text variant="body-l" color={colors['text-2']} align="center">
            {formatDayKey(closingDate)} closes.
          </Text>
        ) : null}

        {ready && tally?.shielded ? (
          // A shield the user bought has to be visible when it works.
          <Text variant="caption" color={colors.sage} align="center">
            {countNoun(tally.shielded, 'shield')} held the streak.
          </Text>
        ) : null}
      </View>

      <View style={styles.actions}>
        {ready ? (
          <Button
            label={canClose ? 'Close' : 'Next day'}
            onPress={() => void handlePrimary()}
            disabled={planning}
            variant="primary"
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
    paddingHorizontal: spacing.x6,
    paddingTop: spacing.x16,
    paddingBottom: spacing.x12,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x6,
  },
  headline: {
    alignItems: 'center',
  },
  cost: {
    alignItems: 'center',
    gap: spacing.x2,
  },
  actions: {
    paddingBottom: spacing.x6,
  },
});
