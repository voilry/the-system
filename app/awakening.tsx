/**
 * THE SYSTEM — the Awakening.
 *
 * Source of truth: docs/design.md 15.12 (Awakening) and docs/plan.md 10.1
 * (onboarding). One focus per screen, large type, large tappable pills, no
 * step dots. The Core slowly forming is the progress.
 *
 * The scenes: the opening, the cryptic assessment prompts, the letter, the
 * mode choice, the persona choice, the permission unlocks and the daily
 * rhythm — the Complete Day time, the plan length and whether auto-run is
 * on, which plan.md 10.1 asks for in the same breath.
 */

import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Button } from '../src/components/Button';
import { Core } from '../src/components/core/Core';
import { Input } from '../src/components/Forms';
import { Rise } from '../src/components/motion';
import { SelectableShape, RadioGroup } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import type { IntensityMode, PersonaId } from '../src/engine/types';
import {
  openUsageAccessSettings,
  requestHealthPermissions,
} from '../src/native';
import { useSignalSync } from '../src/hooks/useSignalSync';
import { goToScreen } from '../src/services/navigation';
import { useStore } from '../src/state/store';
import { colors, radii, sizes, spacing } from '../src/theme/tokens';

type Scene = 'opening' | 'assessment' | 'letter' | 'mode' | 'persona' | 'permissions' | 'close-time';

const SCENES: Scene[] = ['opening', 'assessment', 'letter', 'mode', 'persona', 'permissions', 'close-time'];

const MODES: Array<{ id: IntensityMode; name: string; detail: string }> = [
  { id: 'standard', name: 'Standard', detail: 'Around three quarters of quests cleared.' },
  { id: 'hard', name: 'Hard', detail: 'Around three fifths. Stakes bite.' },
  { id: 'no-mercy', name: 'No mercy', detail: 'Half. Your rank can fall.' },
];

const PERSONAS: Array<{ id: PersonaId; name: string; detail: string }> = [
  { id: 'system', name: 'The System', detail: 'Cold and procedural.' },
  { id: 'sarcastic', name: 'Sarcastic', detail: 'Dry. Mocks the situation, not you.' },
  { id: 'cute', name: 'Cute', detail: 'Warm. Dramatically sad about a skip.' },
];

const CLOSE_TIMES = ['20:00', '21:00', '22:00', '23:00'];

/** plan.md 6.2 — one or two days per plan. */
const PLAN_LENGTHS: Array<{ days: 1 | 2; name: string; detail: string }> = [
  { days: 1, name: 'One day', detail: 'I rewrite tomorrow every night.' },
  { days: 2, name: 'Two days', detail: 'One plan covers two days. The second waits for its date.' },
];

export default function AwakeningScreen(): React.ReactElement {
  const { state, actions } = useStore();
  const { width } = useWindowDimensions();

  // The permissions are granted outside the app. The unlocks follow them
  // when the app comes back.
  useSignalSync();

  const [sceneIndex, setSceneIndex] = useState(0);
  const [goals, setGoals] = useState('');
  const [baseline, setBaseline] = useState('');
  const [schedule, setSchedule] = useState('');
  const [failures, setFailures] = useState('');
  const [letter, setLetter] = useState('');
  const [mode, setMode] = useState<IntensityMode>('standard');
  const [persona, setPersona] = useState<PersonaId>('system');
  const [closeTime, setCloseTime] = useState('22:00');
  const [planLength, setPlanLength] = useState<1 | 2>(1);
  const [autoRun, setAutoRun] = useState(false);
  // A refused change stays open and says why. A tap that does nothing is
  // worse than no tap at all, and finishing the Awakening with a mode the
  // world does not hold is a lie the user finds in Settings.
  const [modeNote, setModeNote] = useState<string | undefined>(undefined);

  const scene = SCENES[sceneIndex] ?? 'opening';
  const coreSize = Math.round(width * (0.24 + sceneIndex * 0.02));

  const next = () => {
    if (sceneIndex < SCENES.length - 1) {
      setSceneIndex(sceneIndex + 1);
      return;
    }
    finish();
  };
  const finish = () => {
    // plan.md 8 — the lock-in starts here. Picking Hard or No Mercy in the
    // Awakening means the mode cannot be dropped for seven days, so the
    // choice goes through the locked action and not through the profile
    // patch. A refusal is asked for first: the Awakening stays open and
    // says why, the way the Settings sheet does.
    const result = actions.setMode(mode);
    if (!result.ok) {
      setModeNote(result.error);
      setSceneIndex(SCENES.indexOf('mode'));
      return;
    }
    actions.updateProfile({
      letter,
      // The first goal is one line. Settings edits the list from then on.
      goals: goals.trim() ? [goals.trim()] : [],
      baseline,
      schedule,
      failures,
      persona,
      onboarded: true,
    });
    actions.updateSettings({
      completeDayTime: closeTime,
      planLengthDays: planLength,
      autoRun,
      // The auto-run closes the day, so it belongs at the close time and not
      // before it.
      autoRunTime: closeTime,
    });
    goToScreen('/');
  };

  const header = (
    <View style={styles.header}>
      <Core
        state="idle"
        rank="E"
        size={coreSize}
        accessibilityLabel="The System is waking"
      />
    </View>
  );

  // design.md 15.12 — "The letter is a full-screen bone page with ink text
  // at body-l, no ruled lines, a soft caret in ember. The rest of the app
  // goes quiet around it."
  //
  // The letter is not a card on a dark scene. The page is the letter: bone
  // from edge to edge, the Core gone, and nothing on it but the words and
  // the way forward.
  if (scene === 'letter') {
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.letterScreen}
      >
        <ScrollView
          contentContainerStyle={styles.letterScroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text variant="title" color={colors.ink}>
            Write to me.
          </Text>
          <Input
            label="Who are you?"
            value={letter}
            onChangeText={setLetter}
            variant="letter-page"
            style={styles.letterField}
          />
        </ScrollView>
        <View style={styles.letterActions}>
          {/* The primary button is a bone pill, and a bone pill on a bone
              page is a button nobody can see. The accent carries it. */}
          <Button label="Continue" onPress={next} variant="system" />
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.screen}
    >
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {header}

        {scene === 'opening' ? (
          <Rise style={styles.pane}>
            <Text variant="display-l" align="center">
              Wake up.
            </Text>
            <Text variant="body-l" color={colors['text-2']} align="center">
              I will run your days. First I need to know you.
            </Text>
          </Rise>
        ) : null}

        {scene === 'assessment' ? (
          <Rise style={styles.pane}>
            <Text variant="display-m">Four questions.</Text>
            <Input
              label="What are you trying to change?"
              value={goals}
              onChangeText={setGoals}
              style={styles.field}
            />
            <Input
              label="Where are you now?"
              value={baseline}
              onChangeText={setBaseline}
              style={styles.field}
            />
            <Input
              label="What does your day look like?"
              value={schedule}
              onChangeText={setSchedule}
              style={styles.field}
            />
            <Input
              label="What has failed before?"
              value={failures}
              onChangeText={setFailures}
              style={styles.field}
            />
          </Rise>
        ) : null}

        {scene === 'mode' ? (
          <Rise style={styles.pane}>
            <Text variant="display-m">How hard do I push?</Text>
            <RadioGroup style={styles.times}>
              {MODES.map((option) => (
                <SelectableShape
                  key={option.id}
                  title={option.name}
                  detail={option.detail}
                  selected={mode === option.id}
                  onPress={() => {
                    setMode(option.id);
                    setModeNote(undefined);
                  }}
                />
              ))}
            </RadioGroup>
            {modeNote ? (
              <Text variant="caption" color={colors['text-2']}>
                {modeNote}
              </Text>
            ) : null}
          </Rise>
        ) : null}

        {scene === 'persona' ? (
          <Rise style={styles.pane}>
            <Text variant="display-m">Whose voice?</Text>
            <RadioGroup style={styles.times}>
              {PERSONAS.map((option) => (
                <SelectableShape
                  key={option.id}
                  title={option.name}
                  detail={option.detail}
                  selected={persona === option.id}
                  onPress={() => setPersona(option.id)}
                />
              ))}
            </RadioGroup>
          </Rise>
        ) : null}

        {scene === 'permissions' ? (
          <Rise style={styles.pane}>
            <Text variant="display-m">I can see more.</Text>
            <Unlock
              title="Sight"
              detail="Usage Access. I see which apps hold your attention."
              granted={state.settings.sharedUsage}
              onPress={async () => {
                await openUsageAccessSettings();
                actions.updateSettings({ usageOptOut: false });
                // The grant is read when the app comes back, not here: the
                // system settings have only just opened.
                void actions.syncSignals();
              }}
            />
            <Unlock
              title="Body"
              detail="Health Connect. Steps and sleep. Some quests verify themselves."
              granted={state.settings.sharedHealth}
              onPress={async () => {
                const granted = await requestHealthPermissions();
                actions.updateSettings({ sharedHealth: granted, healthOptOut: false });
              }}
            />
            <Text variant="caption" color={colors['text-3']}>
              Both are optional. Nothing is shared without you.
            </Text>
          </Rise>
        ) : null}

        {scene === 'close-time' ? (
          <Rise style={styles.pane}>
            <Text variant="display-m">How the day runs.</Text>
            <Text variant="body" color={colors['text-2']}>
              When does the day end?
            </Text>
            <RadioGroup style={styles.times}>
              {CLOSE_TIMES.map((time) => (
                <SelectableShape
                  key={time}
                  title={time}
                  detail="The day closes and I plan the next one."
                  selected={closeTime === time}
                  onPress={() => setCloseTime(time)}
                />
              ))}
            </RadioGroup>
            <Text variant="body" color={colors['text-2']}>
              How far ahead do I plan?
            </Text>
            <RadioGroup style={styles.times}>
              {PLAN_LENGTHS.map((option) => (
                <SelectableShape
                  key={option.days}
                  title={option.name}
                  detail={option.detail}
                  selected={planLength === option.days}
                  onPress={() => setPlanLength(option.days)}
                />
              ))}
            </RadioGroup>
            <Text variant="body" color={colors['text-2']}>
              Should I close the day myself?
            </Text>
            <RadioGroup style={styles.times}>
              <SelectableShape
                title="Yes"
                detail="I close it at the hour you chose and write the next day."
                selected={autoRun}
                onPress={() => setAutoRun(true)}
              />
              <SelectableShape
                title="No"
                detail="You close it. I wait for you."
                selected={!autoRun}
                onPress={() => setAutoRun(false)}
              />
            </RadioGroup>
          </Rise>
        ) : null}
      </ScrollView>

      <View style={styles.actions}>
        <Button label={sceneIndex === SCENES.length - 1 ? 'Wake up' : 'Continue'} onPress={next} variant="primary" />
      </View>
    </KeyboardAvoidingView>
  );
}

function Unlock({
  title,
  detail,
  granted,
  onPress,
}: {
  title: string;
  detail: string;
  /** Set when the permission has been granted. The card says so. */
  granted?: boolean;
  onPress: () => void;
}): React.ReactElement {
  return (
    // design.md 17 — the card is named, and its state is part of the name:
    // a permission that is granted is a different thing to tap.
    <PressableCard
      onPress={onPress}
      accessibilityLabel={granted ? `${title}. ${detail}. Granted` : `${title}. ${detail}`}
    >
      <View style={styles.unlockTitle}>
        <Text variant="title">{title}</Text>
        {granted ? (
          <Text variant="label" color={colors.sage}>
            Granted
          </Text>
        ) : null}
      </View>
      <Text variant="body" color={colors['text-2']}>
        {detail}
      </Text>
    </PressableCard>
  );
}

function PressableCard({
  children,
  onPress,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
}): React.ReactElement {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={styles.unlock}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.x6,
    paddingTop: spacing.x8,
    paddingBottom: spacing.x8,
    gap: spacing.x6,
  },
  header: {
    alignItems: 'center',
  },
  pane: {
    flex: 1,
    gap: spacing.x4,
  },
  field: {
    marginBottom: spacing.x2,
  },
  letterScreen: {
    flex: 1,
    backgroundColor: colors.bone,
  },
  letterScroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.x6,
    paddingTop: spacing.x8,
    paddingBottom: spacing.x8,
    gap: spacing.x6,
  },
  letterField: {
    flexGrow: 1,
  },
  letterActions: {
    paddingHorizontal: spacing.x6,
    paddingBottom: spacing.x8,
  },
  times: {
    gap: spacing.x3,
  },
  unlock: {
    backgroundColor: colors['surface-1'],
    borderRadius: radii['r-lg'],
    padding: spacing.x6,
    gap: spacing.x2,
    // design.md 21.9 — the row is a touch target, so it says how tall it is.
    minHeight: sizes.touchMin,
  },
  unlockTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.x3,
  },
  actions: {
    paddingHorizontal: spacing.x6,
    paddingBottom: spacing.x8,
  },
});
