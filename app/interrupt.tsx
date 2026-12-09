/**
 * THE SYSTEM — the interrupt takeover.
 *
 * Source of truth: docs/design.md 15.4 (Interrupt). The most dramatic screen
 * in the app, used rarely. The screen dims, a ripple expands from the
 * centre, the Core blooms. The stillness is the threat: no red alarm
 * styling, no flashing, no countdown shouting.
 */

import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Button } from '../src/components/Button';
import { Core } from '../src/components/core/Core';
import { Rise } from '../src/components/motion';
import { CurrencyChip } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import { planForSealedEvent } from '../src/domain/selectors';
import { systemLineFor } from '../src/domain/lines';
import { questStakesFor } from '../src/engine/economy';
import { dateKey } from '../src/engine/timers';
import { usageFactsFor } from '../src/engine/world';
import { haptics } from '../src/services/haptics';
import { leaveScreen } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, sizes, spacing } from '../src/theme/tokens';

export default function InterruptScreen(): React.ReactElement {
  const { interruptId } = useLocalSearchParams<{ interruptId: string }>();
  const { state, actions } = useStore();
  const { width } = useWindowDimensions();

  const interrupt = useMemo(
    () => state.interrupts.find((entry) => entry.id === interruptId),
    [state.interrupts, interruptId],
  );
  // The interrupt belongs to a day. With a two-day plan book, the newest
  // plan is not necessarily the one that fired it, so the event is looked
  // for in every plan the world holds.
  const plan = useMemo(() => planForSealedEvent(state, interruptId), [state, interruptId]);
  const event = useMemo(() => {
    return plan?.sealed.find((entry) => entry.id === interruptId);
  }, [plan, interruptId]);
  const quest = event?.quest;
  // design.md 15.4 — the System line carries a fact. The plan writes it;
  // code derives it from the condition when the plan did not.
  // The usage facts belong to one day, so a stale reading cannot put
  // yesterday's minutes in today's line.
  const facts = usageFactsFor(state, dateKey(new Date()));
  const systemLine = systemLineFor(event, facts, plan);

  const ripple = useSharedValue(0);

  // The interrupt can be opened from a notification when the app was dead,
  // so there may be nothing to go back to. The Space is the way home.
  const leave = useCallback(() => {
    leaveScreen('/');
  }, []);

  /**
   * design.md 9 — "Interrupt arrival | Warning notification".
   *
   * The warning belongs to an interrupt that is waiting for an answer. A
   * screen opened from a stale notification, where the interrupt was already
   * answered elsewhere, is not an arrival: it must not sound like one.
   */
  useEffect(() => {
    if (!interrupt || interrupt.state !== 'shown') return;
    haptics.notification('warning');
    ripple.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) });
  }, [interrupt, ripple]);

  const rippleStyle = useAnimatedStyle(() => ({
    opacity: (1 - ripple.value) * 0.35,
    transform: [{ scale: 0.3 + ripple.value * 1.6 }],
  }));

  const bloomStyle = useAnimatedStyle(() => ({
    opacity: ripple.value * 0.14,
  }));

  /**
   * What the screen has to say.
   *
   * The takeover is only a choice while the interrupt is waiting for one. An
   * interrupt that was already answered keeps its runtime in the world, so
   * the screen has to read the state and not the mere presence: a screen
   * that offers Accept and Decline for an interrupt the user already
   * declined is a lie, and the taps do nothing.
   */
  const answered = interrupt?.state ?? 'gone';

  // The interrupt is gone: it was declined elsewhere, or the notification was
  // stale. The screen still has to let the user out.
  if (!interrupt || answered !== 'shown') {
    const copy =
      answered === 'accepted'
        ? 'The quest is on your list.'
        : answered === 'declined'
          ? 'You said no.'
          : answered === 'expired'
            ? 'Too late for that one.'
            : answered === 'armed'
              ? 'The System has not asked yet.'
              : 'Nothing to interrupt.';
    return (
      <View style={styles.screen}>
        <View style={styles.body}>
          <Text variant="display-l" align="center">
            {copy}
          </Text>
          <Button
            label={answered === 'accepted' ? 'Today' : 'Back'}
            onPress={() => leaveScreen(answered === 'accepted' ? '/today' : '/')}
            variant="secondary"
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Animated.View style={[styles.bloom, bloomStyle]} pointerEvents="none" />
      <Animated.View style={[styles.ripple, rippleStyle]} pointerEvents="none" />

      <View style={styles.body}>
        <Rise speed="spatial-slow" style={styles.coreSlot}>
          <Core
            state="interrupt"
            rank={state.economy.rank}
            size={Math.round(width * 0.42)}
            // design.md 17 — the Core is one accessible element and its label
            // describes the state, not the shape it is in. "Interrupt" names
            // the picture; this names what is happening.
            accessibilityLabel="The System is interrupting. A quest is waiting for an answer."
          />
        </Rise>

        <Text variant="display-l" align="center">
          {systemLine}
        </Text>

        {quest ? (
          <Text variant="body-l" color={colors['text-2']} align="center">
            {quest.objective}
          </Text>
        ) : null}

        <View style={styles.actions}>
          <View style={styles.actionBlock}>
            <Button
              label="Accept"
              onPress={() => {
                actions.acceptInterrupt(interrupt.id);
                leave();
              }}
              variant="system"
            />
            {quest ? <CurrencyChip amounts={quest.reward} tone="reward" /> : null}
          </View>

          <View style={styles.actionBlock}>
            <Button
              label="Decline"
              onPress={() => {
                actions.declineInterrupt(interrupt.id);
                leave();
              }}
              variant="secondary"
            />
            {quest?.stakes ? (
              // The stake as the mode sees it: the number that would actually
              // be taken if the interrupt is declined.
              <CurrencyChip amounts={questStakesFor(quest.stakes, state.profile.mode)} tone="stakes" />
            ) : null}
          </View>
        </View>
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
  bloom: {
    position: 'absolute',
    top: '18%',
    alignSelf: 'center',
    width: sizes.takeoverBloom,
    height: sizes.takeoverBloom,
    borderRadius: sizes.takeoverBloom / 2,
    backgroundColor: colors.bone,
  },
  ripple: {
    position: 'absolute',
    top: '26%',
    alignSelf: 'center',
    width: sizes.takeoverRipple,
    height: sizes.takeoverRipple,
    borderRadius: sizes.takeoverRipple / 2,
    backgroundColor: colors.ember,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x6,
  },
  coreSlot: {
    marginBottom: spacing.x4,
  },
  actions: {
    width: '100%',
    gap: spacing.x6,
    marginTop: spacing.x8,
  },
  actionBlock: {
    gap: spacing.x2,
    alignItems: 'center',
  },
});
