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
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button } from '../src/components/Button';
import { Glyph } from '../src/components/Glyph';
import { Numeral } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import { markMissedDays } from '../src/engine/world';
import { addDaysKey, dateKey } from '../src/engine/timers';
import { useStore } from '../src/state/store';
import { colors, spacing } from '../src/theme/tokens';

export default function ReturnScreen(): React.ReactElement {
  const { state, update, actions } = useStore();
  const [cost, setCost] = useState({ xp: 0, gold: 0, rankDrop: false });
  const [missedCount, setMissedCount] = useState(0);
  const [ready, setReady] = useState(false);

  const today = useMemo(() => dateKey(new Date()), []);

  useEffect(() => {
    const result = markMissedDays(state, today, Date.now());
    if (result.missed.length > 0) {
      update(() => result.state);
      setCost({ xp: result.xpLost, gold: result.goldLost, rankDrop: result.rankDrop });
      setMissedCount(result.missed.length);
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);

  const hasMissed = missedCount > 0;

  const handlePrimary = () => {
    if (hasMissed) {
      router.replace('/complete-day');
      return;
    }
    void actions.requestPlan(addDaysKey(today, 1));
    router.replace('/plan-reveal');
  };

  return (
    <View style={styles.screen}>
      <View style={styles.body}>
        <Animated.View entering={FadeIn.duration(260)} style={styles.headline}>
          <Text variant="display-l" align="center">
            {hasMissed ? `${missedCount} days missed.` : 'Day closed.'}
          </Text>
        </Animated.View>

        {hasMissed ? (
          <Animated.View entering={FadeIn.delay(120).duration(260)} style={styles.cost}>
            <Numeral value={cost.xp} unit="xp lost" tone="stakes" size="display-l" glyph="xp" />
            <Numeral value={cost.gold} unit="gold lost" tone="stakes" size="display-l" glyph="gold" />
          </Animated.View>
        ) : null}

        {hasMissed ? (
          <Text variant="body-l" color={colors['text-2']} align="center">
            One day closes. The rest are gone.
          </Text>
        ) : null}
      </View>

      <View style={styles.actions}>
        {ready ? (
          <Button
            label={hasMissed ? 'Close the day' : 'See the plan'}
            onPress={handlePrimary}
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
    backgroundColor: colors.space,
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
