/**
 * THE SYSTEM — Complete Day.
 *
 * Source of truth: docs/design.md 15.5 (Complete Day, ceremony) and
 * docs/plan.md 5.2 (what Complete Day means and does not mean).
 *
 * The day is sealed. The tally counts up. The rewards are shown. An optional
 * debrief catches anything the phone could not verify. The plan is generated
 * while the Core pulses.
 */

import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button } from '../src/components/Button';
import { Core } from '../src/components/core/Core';
import { Input } from '../src/components/Forms';
import { Numeral } from '../src/components/Surfaces';
import { Chip } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import { useCountUp } from '../src/hooks/useCountUp';
import { currentPlan } from '../src/domain/selectors';
import { dateKey } from '../src/engine/timers';
import { useStore } from '../src/state/store';
import { colors, radii, spacing } from '../src/theme/tokens';

type Phase = 'closing' | 'tally' | 'rewards' | 'debrief' | 'planning';

const MOODS = ['sharp', 'flat', 'heavy', 'good'];

export default function CompleteDayScreen(): React.ReactElement {
  const { state, actions } = useStore();
  const { width } = useWindowDimensions();
  const [phase, setPhase] = useState<Phase>('closing');
  const [mood, setMood] = useState<string | undefined>(undefined);
  const [note, setNote] = useState('');

  const now = Date.now();
  const plan = useMemo(() => currentPlan(state, now), [state, now]);
  const quests = plan ? [...(plan.dungeons.flatMap((dungeon) => dungeon.floors)), ...plan.quests] : [];

  const done = quests.filter((quest) => {
    const runtime = state.questRuntimes[quest.id];
    return runtime?.state === 'completed' || runtime?.state === 'partial';
  }).length;
  const total = quests.length;

  const doneCount = useCountUp(phase === 'tally' ? done : 0, 700);
  const totalCount = useCountUp(phase === 'tally' ? total : 0, 700);

  const earned = useMemo(() => {
    let xp = 0;
    let gold = 0;
    let keys = 0;
    for (const quest of quests) {
      const runtime = state.questRuntimes[quest.id];
      if (!runtime || runtime.state !== 'completed') continue;
      const multiplier = runtime.roll === 'critical' ? 2.25 : runtime.roll === 'bonus' ? 1.5 : 1;
      xp += Math.round(quest.reward.xp * multiplier);
      gold += Math.round(quest.reward.gold * multiplier);
      keys += quest.reward.keys;
    }
    return { xp, gold, keys };
  }, [quests, state.questRuntimes]);

  const best = useMemo(() => {
    const rolls = quests
      .map((quest) => state.questRuntimes[quest.id]?.roll)
      .filter((roll): roll is NonNullable<typeof roll> => Boolean(roll));
    if (rolls.includes('critical')) return 'critical';
    if (rolls.includes('bonus')) return 'bonus';
    return 'normal';
  }, [quests, state.questRuntimes]);

  useEffect(() => {
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    timers.push(setTimeout(() => setPhase('tally'), 700));
    timers.push(setTimeout(() => setPhase('rewards'), 1600));
    timers.push(setTimeout(() => setPhase('debrief'), 2400));
    return () => timers.forEach(clearTimeout);
  }, []);

  const handleClose = async () => {
    const debrief = mood || note.trim() ? { ...(mood ? { mood } : {}), ...(note.trim() ? { note: note.trim() } : {}) } : undefined;
    await actions.closeDay(plan?.date ?? dateKey(new Date(now)), debrief);
    router.replace('/return');
  };

  const insight = useMemo(() => {
    if (done === 0) return 'A day with nothing cleared is still a day you showed up for.';
    if (done === total) return 'Everything cleared. The next plan will be harder.';
    return `${done} of ${total} cleared.`;
  }, [done, total]);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.screen}
    >
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {phase === 'closing' ? (
          <Animated.View entering={FadeIn.duration(400)} style={styles.closing}>
            <Core
              state="planning"
              rank={state.economy.rank}
              size={Math.round(width * 0.38)}
              accessibilityLabel="Day closed"
            />
            <Text variant="display-l" align="center">
              Day closed.
            </Text>
          </Animated.View>
        ) : null}

        {phase !== 'closing' ? (
          <View style={styles.body}>
            <View style={styles.tally}>
              <Numeral value={`${doneCount}/${totalCount}`} size="display-xl" align="center" />
              <Text variant="body-l" color={colors['text-2']} align="center">
                {insight}
              </Text>
            </View>

            {phase !== 'tally' ? (
              <Animated.View entering={FadeIn.duration(260)} style={styles.rewards}>
                <Numeral value={earned.xp} unit="xp" tone="reward" size="display-l" glyph="xp" />
                <Numeral value={earned.gold} unit="gold" tone="reward" size="display-l" glyph="gold" />
                <Numeral value={earned.keys} unit="keys" tone="reward" size="display-l" glyph="key" />
              </Animated.View>
            ) : null}

            {phase === 'debrief' || phase === 'planning' ? (
              <Animated.View entering={FadeIn.duration(260)} style={styles.debrief}>
                <View style={styles.moodRow}>
                  {MOODS.map((option) => (
                    <Chip
                      key={option}
                      label={option}
                      selected={mood === option}
                      onPress={() => setMood(option === mood ? undefined : option)}
                    />
                  ))}
                </View>
                <Input
                  label="Anything off-plan?"
                  value={note}
                  onChangeText={setNote}
                  multiline={false}
                  style={styles.note}
                />
              </Animated.View>
            ) : null}

            {phase === 'planning' ? (
              <Animated.View entering={FadeIn.duration(260)} style={styles.planning}>
                <Core
                  state="planning"
                  rank={state.economy.rank}
                  size={Math.round(width * 0.26)}
                  accessibilityLabel="Planning the next day"
                />
              </Animated.View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.actions}>
        {phase === 'debrief' || phase === 'planning' ? (
          <Button label="Close the day" onPress={handleClose} variant="primary" />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.space,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.x6,
    paddingTop: spacing.x16,
    paddingBottom: spacing.x8,
  },
  closing: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x6,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x8,
  },
  tally: {
    alignItems: 'center',
    gap: spacing.x3,
  },
  rewards: {
    alignItems: 'center',
    gap: spacing.x2,
  },
  debrief: {
    width: '100%',
    gap: spacing.x4,
  },
  moodRow: {
    flexDirection: 'row',
    gap: spacing.x2,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  note: {
    width: '100%',
  },
  planning: {
    alignItems: 'center',
  },
  actions: {
    paddingHorizontal: spacing.x6,
    paddingBottom: spacing.x12,
  },
});
