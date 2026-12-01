/**
 * THE SYSTEM — the question card.
 *
 * Source of truth: docs/design.md 15.13 (Question card) and docs/plan.md 7.4.
 * A bottom sheet over Space. One question, the answer controls under it and
 * a quiet Skip. One tap answers, dismisses and files the answer.
 *
 * The reason the card carries is hidden: it says where the answer is filed,
 * not what the user is shown.
 */

import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Input, Sheet } from '../src/components/Forms';
import { Chip } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import { QUESTION_RULES } from '../src/engine/budgets';
import type { QuestionCard } from '../src/engine/types';
import { useStore } from '../src/state/store';
import { colors, radii, spacing } from '../src/theme/tokens';

export default function QuestionScreen(): React.ReactElement {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  const { state, actions } = useStore();
  const [text, setText] = useState('');
  const [multi, setMulti] = useState<string[]>([]);
  const [slider, setSlider] = useState<number | undefined>(undefined);
  const [ranking, setRanking] = useState<string[]>([]);

  const card = useMemo(() => {
    const dates = Object.keys(state.plans).sort().reverse();
    for (const date of dates) {
      const plan = state.plans[date];
      const found = plan?.questionCards.find((entry) => entry.id === cardId);
      if (found) return found;
      const sealed = plan?.sealed.find((entry) => entry.question?.id === cardId);
      if (sealed?.question) return sealed.question;
    }
    return undefined;
  }, [state.plans, cardId]);

  // The slider never leaves the bounds the card declares.
  const bounds = useMemo(() => {
    const min = card?.min ?? QUESTION_RULES.sliderMin;
    const max = card?.max ?? QUESTION_RULES.sliderMax;
    const step = card?.step && card.step > 0 ? card.step : 1;
    return { min, max: Math.max(min, max), step };
  }, [card]);

  const sliderValue = slider ?? bounds.min;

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

  const skip = () => {
    actions.skipQuestion(card.id);
    router.back();
  };

  const clampSlider = (value: number): number => {
    const stepped = Math.round(value / bounds.step) * bounds.step;
    const rounded = Math.round(stepped * 100) / 100;
    return Math.min(bounds.max, Math.max(bounds.min, rounded));
  };

  const nudgeSlider = (direction: 1 | -1) => {
    setSlider(clampSlider(sliderValue + direction * bounds.step));
  };

  const sliderPercent =
    bounds.max === bounds.min ? 0 : ((sliderValue - bounds.min) / (bounds.max - bounds.min)) * 100;

  const orderedOptions = card.options?.map((option) => option.id) ?? [];
  const rankingOrder = [
    ...ranking,
    ...orderedOptions.filter((id) => !ranking.includes(id)),
  ];

  return (
    <View style={styles.screen}>
      <Sheet visible onClose={skip}>
        <Animated.View entering={FadeIn.duration(220)} style={styles.body}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.promptScroll}>
            <Text variant="display-m">{card.prompt}</Text>
          </ScrollView>

          <View style={styles.controls}>
            {(card.type === 'single-choice' || card.type === 'multi-select') &&
              card.options?.map((option) => (
                <Pressable
                  key={option.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: card.type === 'multi-select' ? multi.includes(option.id) : false }}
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
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: multi.length === 0 }}
                disabled={multi.length === 0}
                onPress={() => answer(multi)}
                style={styles.option}
              >
                <Text variant="label" color={colors.ember}>
                  Answer
                </Text>
              </Pressable>
            ) : null}

            {card.type === 'slider' ? (
              <View style={styles.sliderBlock}>
                <View style={styles.sliderTrack}>
                  <View style={[styles.sliderFill, { width: `${Math.max(0, Math.min(100, sliderPercent))}%` }]} />
                </View>
                <View style={styles.sliderRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Lower"
                    disabled={sliderValue <= bounds.min}
                    onPress={() => nudgeSlider(-1)}
                  >
                    <Text variant="label" color={colors['text-2']}>
                      Lower
                    </Text>
                  </Pressable>
                  <Text variant="title">
                    {sliderValue}
                    {card.unit ? ` ${card.unit}` : ''}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Higher"
                    disabled={sliderValue >= bounds.max}
                    onPress={() => nudgeSlider(1)}
                  >
                    <Text variant="label" color={colors['text-2']}>
                      Higher
                    </Text>
                  </Pressable>
                </View>
                <Pressable accessibilityRole="button" onPress={() => answer(sliderValue)} style={styles.option}>
                  <Text variant="label" color={colors.ember}>
                    Answer
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {card.type === 'ranking' ? (
              <View style={styles.ranking}>
                {rankingOrder.map((id, index) => (
                  <Chip
                    key={id}
                    label={`${index + 1}. ${card.options?.find((option) => option.id === id)?.label ?? id}`}
                    onPress={() => setRanking([id, ...ranking.filter((entry) => entry !== id)])}
                  />
                ))}
                <Text variant="caption" color={colors['text-3']}>
                  Tap an item to move it to the top.
                </Text>
                <Pressable accessibilityRole="button" onPress={() => answer(rankingOrder)} style={styles.option}>
                  <Text variant="label" color={colors.ember}>
                    Answer
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {card.type === 'short-text' ? (
              <View style={styles.textBlock}>
                <Input label="Your answer" value={text} onChangeText={setText} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: text.trim().length === 0 }}
                  disabled={text.trim().length === 0}
                  onPress={() => answer(text.trim())}
                  style={styles.option}
                >
                  <Text variant="label" color={colors.ember}>
                    Answer
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <Pressable accessibilityRole="button" onPress={skip} style={styles.skip}>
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
  promptScroll: {
    paddingRight: spacing.x2,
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
