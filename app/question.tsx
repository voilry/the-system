/**
 * THE SYSTEM — the question card.
 *
 * Source of truth: docs/design.md 15.13 (Question card) and docs/plan.md 7.4.
 * A bottom sheet over Space. One question, the answer controls under it and
 * a quiet Skip. One tap answers, dismisses and files the answer.
 */

import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Input, Sheet } from '../src/components/Forms';
import { Chip } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import type { QuestionCard } from '../src/engine/types';
import { useStore } from '../src/state/store';
import { colors, radii, spacing } from '../src/theme/tokens';

export default function QuestionScreen(): React.ReactElement {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  const { state, actions } = useStore();
  const [text, setText] = useState('');
  const [multi, setMulti] = useState<string[]>([]);
  const [slider, setSlider] = useState(50);
  const [ranking, setRanking] = useState<string[]>([]);

  const card = useMemo(() => {
    const dates = Object.keys(state.plans).sort();
    for (const date of dates.reverse()) {
      const plan = state.plans[date];
      const found = plan?.questionCards.find((entry) => entry.id === cardId);
      if (found) return found;
      const sealed = plan?.sealed.find((entry) => entry.question?.id === cardId);
      if (sealed?.question) return sealed.question;
    }
    return undefined;
  }, [state.plans, cardId]);

  if (!card) {
    return (
      <View style={styles.fallback}>
        <Text variant="display-l" align="center">
          Nothing to ask.
        </Text>
      </View>
    );
  }

  const answer = (value: string | string[] | number | Record<string, number>) => {
    actions.answerQuestion(card.id, value);
    router.back();
  };

  return (
    <View style={styles.screen}>
      <Sheet visible onClose={() => router.back()} title={card.reason.startsWith('learning') ? undefined : card.reason}>
        <Animated.View entering={FadeIn.duration(220)} style={styles.body}>
          <Text variant="display-m">{card.prompt}</Text>

          <View style={styles.controls}>
            {(card.type === 'single-choice' || card.type === 'multi-select') &&
              card.options?.map((option) => (
                <Pressable
                  key={option.id}
                  accessibilityRole="button"
                  onPress={() => {
                    if (card.type === 'multi-select') {
                      const next = multi.includes(option.id)
                        ? multi.filter((id) => id !== option.id)
                        : [...multi, option.id];
                      setMulti(next);
                      return;
                    }
                    answer(option.id);
                  }}
                  style={styles.option}
                >
                  <Text variant="body-l">{option.label}</Text>
                </Pressable>
              ))}

            {card.type === 'multi-select' ? (
              <Pressable accessibilityRole="button" onPress={() => answer(multi)} style={styles.option}>
                <Text variant="label" color={colors.ember}>
                  Answer
                </Text>
              </Pressable>
            ) : null}

            {card.type === 'slider' ? (
              <View style={styles.sliderBlock}>
                <View style={styles.sliderTrack}>
                  <View style={[styles.sliderFill, { width: `${slider}%` }]} />
                </View>
                <View style={styles.sliderRow}>
                  <Pressable accessibilityRole="button" onPress={() => setSlider(Math.max(0, slider - 10))}>
                    <Text variant="label" color={colors['text-2']}>
                      Lower
                    </Text>
                  </Pressable>
                  <Text variant="title">
                    {slider}
                    {card.unit ? ` ${card.unit}` : ''}
                  </Text>
                  <Pressable accessibilityRole="button" onPress={() => setSlider(Math.min(100, slider + 10))}>
                    <Text variant="label" color={colors['text-2']}>
                      Higher
                    </Text>
                  </Pressable>
                </View>
                <Pressable accessibilityRole="button" onPress={() => answer(slider)} style={styles.option}>
                  <Text variant="label" color={colors.ember}>
                    Answer
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {card.type === 'ranking' ? (
              <View style={styles.ranking}>
                {(ranking.length > 0 ? ranking : card.options?.map((option) => option.id) ?? []).map(
                  (id, index) => (
                    <Chip
                      key={id}
                      label={`${index + 1}. ${card.options?.find((option) => option.id === id)?.label ?? id}`}
                      onPress={() => {
                        const list = ranking.length > 0 ? ranking : card.options?.map((option) => option.id) ?? [];
                        setRanking(list.filter((entry) => entry !== id));
                      }}
                    />
                  ),
                )}
                <Pressable accessibilityRole="button" onPress={() => answer(ranking)} style={styles.option}>
                  <Text variant="label" color={colors.ember}>
                    Answer
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {card.type === 'short-text' ? (
              <View style={styles.textBlock}>
                <Input label="Your answer" value={text} onChangeText={setText} />
                <Pressable accessibilityRole="button" onPress={() => answer(text)} style={styles.option}>
                  <Text variant="label" color={colors.ember}>
                    Answer
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.skip}>
            <Text variant="label" color={colors['text-2']} align="center">
              Skip
            </Text>
          </Pressable>
        </Animated.View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  body: {
    gap: spacing.x6,
  },
  controls: {
    gap: spacing.x3,
  },
  option: {
    backgroundColor: colors['surface-2'],
    borderRadius: radii['r-full'],
    paddingHorizontal: spacing.x6,
    minHeight: 56,
    justifyContent: 'center',
  },
  sliderBlock: {
    gap: spacing.x4,
  },
  sliderTrack: {
    height: 12,
    borderRadius: radii['r-full'],
    backgroundColor: colors['surface-3'],
    overflow: 'hidden',
  },
  sliderFill: {
    height: '100%',
    backgroundColor: colors.ember,
  },
  sliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ranking: {
    gap: spacing.x2,
  },
  textBlock: {
    gap: spacing.x4,
  },
  skip: {
    minHeight: 48,
    justifyContent: 'center',
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
