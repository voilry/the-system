/**
 * THE SYSTEM — Space.
 *
 * Source of truth: docs/design.md 11 (the Space). The Core, one System line,
 * one primary action and the dock. Nothing else. At least seventy percent of
 * the screen stays empty.
 */

import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Button } from '../src/components/Button';
import { Core, useReduceMotion } from '../src/components/core/Core';
import { Dock, Screen } from '../src/components/Shell';
import { Text } from '../src/components/Text';
import { currentPlan, spaceView } from '../src/domain/selectors';
import { useAppLifecycle } from '../src/hooks/useAppLifecycle';
import { useStore } from '../src/state/store';
import { colors, spacing } from '../src/theme/tokens';

export default function SpaceScreen(): React.ReactElement {
  const { state, actions, ready } = useStore();
  const { width } = useWindowDimensions();
  const reducedMotion = useReduceMotion();
  const [context, setContext] = useState<string | undefined>(undefined);
  const requestedRef = useRef(false);

  useAppLifecycle();

  const now = Date.now();
  const view = useMemo(() => spaceView(state, now), [state, now]);
  const plan = useMemo(() => currentPlan(state, now), [state, now]);

  // First run: the System wakes before it can plan.
  useEffect(() => {
    if (!ready) return;
    if (!state.profile.onboarded && Object.keys(state.plans).length === 0) {
      router.replace('/awakening');
      return;
    }
    // The plan is asked for once. A second call would be a second model
    // request for the same day.
    if (requestedRef.current) return;
    requestedRef.current = true;
    void actions.ensureTodayPlan();
  }, [ready, state.profile.onboarded, state.plans, actions]);

  const coreSize = Math.round(width * 0.38);

  const primary = useCallback(() => {
    if (view.action === 'close') {
      router.push('/complete-day');
      return;
    }
    if (view.questId) {
      router.push({ pathname: '/quest', params: { questId: view.questId } });
      return;
    }
    if (view.action === 'begin' && plan) {
      router.push('/today');
    }
  }, [view.action, view.questId, plan]);

  const swipeUp = useMemo(
    () =>
      Gesture.Pan()
        .onEnd((event) => {
          if (event.translationY < -60 && Math.abs(event.translationY) > Math.abs(event.translationX)) {
            router.push('/today');
          }
        }),
    [],
  );

  const showContext = useCallback(() => {
    const streak = state.economy.streak;
    setContext(streak > 0 ? `${streak} days in a row` : 'No streak yet');
    setTimeout(() => setContext(undefined), 2600);
  }, [state.economy.streak]);

  return (
    <Screen glow={view.coreState !== 'resting'}>
      <View style={styles.captionSlot}>
        {view.caption ? (
          <Text variant="caption" color={colors['text-3']}>
            {view.caption}
          </Text>
        ) : null}
      </View>

      <View style={styles.center}>
        <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(150)} style={styles.lineSlot}>
          <Text variant="display-l" align="center">
            {view.line}
          </Text>
        </Animated.View>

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
              accessibilityLabel={`${view.line} ${view.actionLabel || 'Space'}`}
            />
          </View>
        </GestureDetector>

        {context ? (
          <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(150)}>
            <Text variant="caption" color={colors['text-3']} align="center">
              {context}
            </Text>
          </Animated.View>
        ) : null}
      </View>

      <View style={styles.actionSlot}>
        {view.action !== 'none' ? (
          <Animated.View entering={FadeIn.duration(220)}>
            <PrimaryAction
              label={view.actionLabel}
              onPress={primary}
            />
          </Animated.View>
        ) : null}
      </View>

      <Dock active="space" onSelect={(destination) => router.push(routeFor(destination))} />
    </Screen>
  );
}

function PrimaryAction({ label, onPress }: { label: string; onPress: () => void }): React.ReactElement {
  return <Button label={label} onPress={onPress} variant="primary" />;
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
  captionSlot: {
    minHeight: 20,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x6,
  },
  lineSlot: {
    maxWidth: 320,
  },
  coreSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionSlot: {
    paddingBottom: spacing.x2,
  },
});
