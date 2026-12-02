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

import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button } from '../src/components/Button';
import { Input, Sheet } from '../src/components/Forms';
import { Ranking } from '../src/components/Ranking';
import { SliderAnswer } from '../src/components/SliderAnswer';
import { Text } from '../src/components/Text';
import { QUESTION_RULES } from '../src/engine/budgets';
import { findQuestionCard } from '../src/engine/questions';
import { leaveScreen } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, radii, spacing } from '../src/theme/tokens';

export default function QuestionScreen(): React.ReactElement {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  const { state, actions } = useStore();
  const [text, setText] = useState('');
  const [multi, setMulti] = useState<string[]>([]);
  const [slider, setSlider] = useState<number | undefined>(undefined);
  const [ranking, setRanking] = useState<string[]>([]);

  const card = useMemo(() => findQuestionCard(state, cardId), [state, cardId]);

  // The slider never leaves the bounds the card declares.
  const bounds = useMemo(() => {
    const min = card?.min ?? QUESTION_RULES.sliderMin;
    const max = card?.max ?? QUESTION_RULES.sliderMax;
    const step = card?.step && card.step > 0 ? card.step : 1;
    return { min, max: Math.max(min, max), step };
  }, [card]);

  const sliderValue = slider ?? bounds.min;

  if (!card) {
    // The card is gone: it was answered somewhere else, or the day moved on.
    // The screen still has to let the user out.
    return (
      <View style={styles.fallback}>
        <Text variant="display-l" align="center">
          Nothing to ask.
        </Text>
        <Button label="Close" onPress={() => leaveScreen('/')} variant="secondary" />
      </View>
    );
  }

  const answer = (value: string | string[] | number | Record<string, number>) => {
    actions.answerQuestion(card.id, value);
    leaveScreen('/');
  };

  const skip = () => {
    actions.skipQuestion(card.id);
    leaveScreen('/');
  };

  const orderedOptions = card.options?.map((option) => option.id) ?? [];
  const rankingOrder = [
    ...ranking,
    ...orderedOptions.filter((id) => !ranking.includes(id)),
  ];
  // A ranking is a record of ids and their places, so the places are part
  // of the answer and not just the order of the list.
  const rankingAnswer: Record<string, number> = {};
  rankingOrder.forEach((id, index) => {
    rankingAnswer[id] = index + 1;
  });

  return (
    <View style={styles.screen}>
      <Sheet visible onClose={skip}>
        <Animated.View entering={FadeIn.duration(220)} style={styles.body}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.promptScroll}>
            <Text variant="display-m">{card.prompt}</Text>
          </ScrollView>

          <View style={styles.controls}>
            {(card.type === 'single-choice' || card.type === 'multi-select') &&
              card.options?.map((option) => {
                // A multi-select has to show what has been picked. The
                // shape changes tone, so the choice is visible before the
                // answer is filed.
                const selected = card.type === 'multi-select' && multi.includes(option.id);
                return (
                  <Pressable
                    key={option.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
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
                    style={[styles.option, selected && styles.optionSelected]}
                  >
                    <Text variant="body-l" color={selected ? colors.ink : colors['text-1']}>
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}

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
                <SliderAnswer
                  min={bounds.min}
                  max={bounds.max}
                  step={bounds.step}
                  value={sliderValue}
                  {...(card.unit ? { unit: card.unit } : {})}
                  onChange={setSlider}
                />
                <Pressable accessibilityRole="button" onPress={() => answer(sliderValue)} style={styles.option}>
                  <Text variant="label" color={colors.ember}>
                    Answer
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {card.type === 'ranking' ? (
              <View style={styles.ranking}>
                <Ranking
                  options={card.options ?? []}
                  value={ranking}
                  onChange={setRanking}
                />
                <Pressable accessibilityRole="button" onPress={() => answer(rankingAnswer)} style={styles.option}>
                  <Text variant="label" color={colors.ember}>
                    Answer
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {card.type === 'short-text' ? (
              <View style={styles.textBlock}>
                <Input
                  label="Your answer"
                  value={text}
                  onChangeText={setText}
                  // The answer is filed into a file with a budget of its own,
                  // so the field stops where the file stops.
                  maxLength={QUESTION_RULES.maxTextLength}
                  multiline
                />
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
  optionSelected: {
    backgroundColor: colors.bone,
  },
  sliderBlock: {
    gap: spacing.x4,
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
