/**
 * THE SYSTEM — Settings.
 *
 * Source of truth: docs/design.md 15.14 (Settings). A plain list. Each row
 * is a label and a value, grouped by space, not by dividers. No icons. Only
 * settings that exist and matter.
 */

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { isLocalEndpoint, providerReady, type ProviderSettings } from '../src/ai/client';
import { hostOf, isCleartextEndpoint, isUsableBaseUrl } from '../src/ai/providerCompat';
import { Button } from '../src/components/Button';
import { Glyph } from '../src/components/Glyph';
import { Input, Sheet } from '../src/components/Forms';
import { Notice, SelectableShape, Switch, RadioGroup } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import { OVERRIDE_CHOICES, overrideLabel } from '../src/engine/overrides';
import type { IntensityMode, PersonaId } from '../src/engine/types';
import {
  isBatteryOptimizationExempt,
  isOverlayGranted,
  nativeAvailable,
  openOverlaySettings,
  openUsageAccessSettings,
  requestBatteryOptimizationExemption,
  requestHealthPermissions,
} from '../src/native';
import { useSignalSync } from '../src/hooks/useSignalSync';
import { leaveScreen } from '../src/services/navigation';
import { exactAlarmGranted, requestExactAlarmPermission } from '../src/services/notifications';
import { isAutoRunRegistered, setAutoRun } from '../src/services/scheduler';
import { useStore } from '../src/state/store';
import { colors, radii, sizes, spacing } from '../src/theme/tokens';

const MODES: Array<{ id: IntensityMode; name: string }> = [
  { id: 'standard', name: 'Standard' },
  { id: 'hard', name: 'Hard' },
  { id: 'no-mercy', name: 'No mercy' },
];

const PERSONAS: Array<{ id: PersonaId; name: string }> = [
  { id: 'system', name: 'The System' },
  { id: 'sarcastic', name: 'Sarcastic' },
  { id: 'cute', name: 'Cute' },
];

const CLOSE_TIMES = ['20:00', '21:00', '22:00', '23:00'];
const WAKE_TIMES = ['06:00', '07:00', '08:00', '09:00'];
const AUTO_RUN_TIMES = ['21:00', '22:00', '23:00', '00:00'];

export default function SettingsScreen(): React.ReactElement {
  const { state, actions, provider, setProvider, ready, saveFailed } = useStore();
  const [letterOpen, setLetterOpen] = useState(false);
  const [letter, setLetter] = useState(state.profile.letter);
  const [goalsText, setGoalsText] = useState(state.profile.goals.join('\n'));
  const [modeOpen, setModeOpen] = useState(false);
  const [modeNote, setModeNote] = useState<string | undefined>(undefined);
  const [personaOpen, setPersonaOpen] = useState(false);
  const [closeTimeOpen, setCloseTimeOpen] = useState(false);
  const [wakeTimeOpen, setWakeTimeOpen] = useState(false);
  const [autoRunTimeOpen, setAutoRunTimeOpen] = useState(false);
  const [planLengthOpen, setPlanLengthOpen] = useState(false);
  const [revealOpen, setRevealOpen] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [apiKey, setApiKey] = useState(provider.apiKey);
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl);
  const [model, setModel] = useState(provider.model);
  const [overlayGranted, setOverlayGranted] = useState(false);
  const [batteryExempt, setBatteryExempt] = useState(false);
  // Whether the notices may be delivered on time. Android holds them back
  // without the permission, and the screen says so rather than promising a
  // notice at six that arrives at noon.
  const [exactAlarms, setExactAlarms] = useState(false);
  // The answer to the last save. A key that was not written down has to be
  // said, because a credential the user believes is saved is not saved.
  const [providerNote, setProviderNote] = useState<{
    message: string;
    tone: 'reward' | 'neutral';
  } | undefined>(undefined);
  // Whether the background worker is really registered. The switch shows the
  // setting; this is the truth. A device that refused the registration still
  // says "auto-run is on", and the day never closes on its own.
  const [autoRunLive, setAutoRunLive] = useState(false);
  // The provider settings live in the secure store and load with the app.
  // The fields start from the loaded values, not from the defaults: a Save
  // pressed before the load finished would write an empty key over a real
  // one, and the key would be gone.
  const [providerLoaded, setProviderLoaded] = useState(false);

  // What the user has typed. The line under the fields reports this, not the
  // saved settings: a form that reports yesterday's answer is a form the
  // user cannot trust.
  const pendingProvider: ProviderSettings = { ...provider, baseUrl, model, apiKey };

  React.useEffect(() => {
    if (!ready || providerLoaded) return;
    setApiKey(provider.apiKey);
    setBaseUrl(provider.baseUrl);
    setModel(provider.model);
    setProviderLoaded(true);
  }, [ready, providerLoaded, provider]);

  // The permissions are granted outside the app. The switches follow them
  // when the app comes back.
  useSignalSync();

  // The native permissions are the truth. The switches follow them.
  const refreshNative = async () => {
    setOverlayGranted(await isOverlayGranted());
    setBatteryExempt(await isBatteryOptimizationExempt());
  };

  const refreshAutoRun = async () => {
    setAutoRunLive(await isAutoRunRegistered());
  };

  const refreshExactAlarms = async () => {
    setExactAlarms(await exactAlarmGranted());
  };

  React.useEffect(() => {
    void refreshNative();
    void refreshAutoRun();
    void refreshExactAlarms();
  }, []);

  const enableUsage = async (next: boolean) => {
    if (!next) {
      // The user said no here. The app does not turn it back on by itself,
      // even if the system permission is still granted.
      actions.updateSettings({ sharedUsage: false, usageOptOut: true });
      return;
    }
    await openUsageAccessSettings();
    actions.updateSettings({ usageOptOut: false });
    // The grant is read when the app comes back, not here: the system
    // settings have only just opened.
    void actions.syncSignals();
  };

  const enableHealth = async (next: boolean) => {
    if (!next) {
      actions.updateSettings({ sharedHealth: false, healthOptOut: true });
      return;
    }
    actions.updateSettings({ healthOptOut: false });
    const granted = await requestHealthPermissions();
    actions.updateSettings({ sharedHealth: granted });
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => leaveScreen('/you')}
          hitSlop={12}
          style={styles.back}
        >
          <Glyph name="back" size={sizes.glyphGrid} color={colors['text-1']} />
        </Pressable>
        <Text variant="title">Settings</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.group}>
          <Text variant="caption" color={colors['text-3']}>
            You
          </Text>
          <Row label="Letter" value={state.profile.letter ? 'Written' : 'Empty'} onPress={() => setLetterOpen(true)} />
          <Row label="Goals" value={state.profile.goals.join(', ') || 'None'} onPress={() => setGoalsOpen(true)} />
          <Row
            label="Mode"
            value={MODES.find((entry) => entry.id === state.profile.mode)?.name ?? 'Standard'}
            onPress={() => setModeOpen(true)}
          />
          <Row
            label="Persona"
            value={PERSONAS.find((entry) => entry.id === state.profile.persona)?.name ?? 'The System'}
            onPress={() => setPersonaOpen(true)}
          />
        </View>

        <View style={styles.group}>
          <Text variant="caption" color={colors['text-3']}>
            The day
          </Text>
          <Row
            label="Plan length"
            value={state.settings.planLengthDays === 2 ? 'Two days' : 'One day'}
            onPress={() => setPlanLengthOpen(true)}
          />
          <Row
            label="Complete Day"
            value={state.settings.completeDayTime}
            onPress={() => setCloseTimeOpen(true)}
          />
          <Row
            label="Morning"
            value={state.settings.wakeTime}
            onPress={() => setWakeTimeOpen(true)}
          />
          <Row
            label="Plan reveal"
            value={state.settings.revealPlanAt === 'close' ? 'At the close' : 'In the morning'}
            onPress={() => setRevealOpen(true)}
          />
          <ToggleRow
            label="Auto-run"
            detail={
              state.settings.autoRun
                ? autoRunLive
                  ? 'The day closes without you.'
                  : 'The worker could not start.'
                : 'You close the day yourself.'
            }
            value={state.settings.autoRun}
            onChange={(next) => {
              actions.updateSettings({ autoRun: next });
              // The worker is registered here, where the user asked for it,
              // and the screen is told the answer. The lifecycle does the
              // same thing on its own; both calls are harmless.
              void setAutoRun(next).then(() => refreshAutoRun());
            }}
          />
          <Row
            label="Auto-run time"
            value={state.settings.autoRunTime}
            onPress={() => setAutoRunTimeOpen(true)}
          />
          <ToggleRow
            label="Notices"
            detail="The morning plan and the open-day reminder."
            value={state.settings.notifications}
            onChange={(next) => {
              actions.updateSettings({ notifications: next });
              // The notices have to arrive on time to be worth anything: the
              // plan is revealed in the morning. The permission is asked for
              // here, where the user turned the notices on.
              if (next) {
                void requestExactAlarmPermission().then(refreshExactAlarms);
              }
            }}
          />
          <Row
            label="Exact alarms"
            value={exactAlarms ? 'Granted' : 'Not granted'}
            onPress={async () => {
              await requestExactAlarmPermission();
              await refreshExactAlarms();
            }}
          />
          <Row
            label="Battery exemption"
            value={batteryExempt ? 'Granted' : 'Not granted'}
            onPress={async () => {
              await requestBatteryOptimizationExemption();
              await refreshNative();
            }}
          />
        </View>

        <View style={styles.group}>
          <Text variant="caption" color={colors['text-3']}>
            Override
          </Text>
          <Row
            label="Rules of today"
            value={overrideLabel(state.settings.override)}
            onPress={() => setOverrideOpen(true)}
          />
          {state.settings.override ? (
            <Text variant="caption" color={colors['text-3']}>
              {/* The override's own words. One line for every override was
                  wrong for two of them: exams keeps the interrupts for the
                  evening and travel keeps the questions. */}
              {OVERRIDE_CHOICES.find((choice) => choice.id === state.settings.override)?.detail}
            </Text>
          ) : null}
        </View>

        <View style={styles.group}>
          <Text variant="caption" color={colors['text-3']}>
            Signals
          </Text>
          <ToggleRow
            label="Usage Access"
            detail="Which apps hold your attention."
            value={state.settings.sharedUsage}
            onChange={(next) => void enableUsage(next)}
          />
          <ToggleRow
            label="Health Connect"
            detail="Steps and sleep."
            value={state.settings.sharedHealth}
            onChange={(next) => void enableHealth(next)}
          />
          <Row
            label="Interrupt overlay"
            value={
              !nativeAvailable
                ? 'Not in this build'
                : overlayGranted
                  ? 'Granted'
                  : 'Not granted'
            }
            onPress={
              nativeAvailable
                ? async () => {
                    await openOverlaySettings();
                    await refreshNative();
                  }
                : undefined
            }
          />
          {!nativeAvailable ? (
            <Text variant="body" color={colors['text-2']}>
              This build carries no Android bridge. The signals and the overlay are not in it.
            </Text>
          ) : null}
        </View>

        <View style={styles.group}>
          <Text variant="caption" color={colors['text-3']}>
            Feel
          </Text>
          <ToggleRow
            label="Haptics"
            detail="The feel of a press, a reveal, a clear."
            value={state.settings.haptics}
            onChange={(next) => actions.updateSettings({ haptics: next })}
          />
        </View>

        <View style={styles.group}>
          <Text variant="caption" color={colors['text-3']}>
            Storage
          </Text>
          <Row label="This device" value={saveFailed ? 'Not saving' : 'Saving'} />
          {saveFailed ? (
            <Text variant="body" color={colors['text-1']}>
              The device refused the last write. Nothing is being written down.
            </Text>
          ) : null}
        </View>

        <View style={styles.group}>
          <Text variant="caption" color={colors['text-3']}>
            Planner
          </Text>
          <Input
            label="Endpoint"
            value={baseUrl}
            onChangeText={setBaseUrl}
            // An address is not a sentence: the keyboard must not help the
            // user with it.
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
          />
          <Input
            label="Model"
            value={model}
            onChangeText={setModel}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
          />
          <Input
            label="API key"
            value={apiKey}
            onChangeText={setApiKey}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            // A credential is not something the keyboard should offer to
            // remember, fill in or learn.
            autoComplete="off"
            textContentType="none"
            importantForAutofill="no"
          />
          {isLocalEndpoint(baseUrl) ? (
            <Text variant="caption" color={colors['text-3']}>
              A model on this machine needs no key.
            </Text>
          ) : null}
          {baseUrl.trim().length > 0 && !isUsableBaseUrl(baseUrl) ? (
            // The endpoint is not an address. Saying so here is better than
            // saying it at six in the morning, when the plan does not come.
            <Text variant="caption" color={colors['text-3']}>
              That is not an address the app can call.
            </Text>
          ) : null}
          {isCleartextEndpoint(baseUrl) ? (
            // plan.md 16.4 — the letter, the goals and the day's digest go
            // to the provider every night. On a plain connection to somebody
            // else's computer they would be on the wire in the clear, so the
            // app refuses to send them.
            <Text variant="caption" color={colors['text-3']}>
              That endpoint is not encrypted. The app will not send your letter to it.
            </Text>
          ) : null}
          {hostOf(baseUrl).length > 0 && isUsableBaseUrl(baseUrl) ? (
            // The user can see where the day goes. Trust is the product.
            <Text variant="caption" color={colors['text-3']}>
              Your letter, your goals and the day go to {hostOf(baseUrl)}.
            </Text>
          ) : null}
          <Text variant="caption" color={colors['text-3']}>
            {/* What the user has typed, not what was saved: the line must
                answer the form in front of them. */}
            {providerReady(pendingProvider)
              ? `${pendingProvider.model} writes the day.`
              : 'No model yet. A starter day runs until one is set.'}
          </Text>
          <Button
            label="Save"
            onPress={() => {
              void setProvider(pendingProvider).then((ok) => {
                setProviderNote(
                  ok
                    ? { message: 'Saved.', tone: 'reward' }
                    : { message: 'The device refused the write.', tone: 'neutral' },
                );
              });
            }}
            variant="secondary"
          />
        </View>
      </ScrollView>

      <Notice
        message={providerNote?.message ?? ''}
        tone={providerNote?.tone}
        visible={providerNote !== undefined}
        onGone={() => setProviderNote(undefined)}
      />

      <Sheet visible={letterOpen} onClose={() => setLetterOpen(false)} title="Letter">
        <Input label="Who are you?" value={letter} onChangeText={setLetter} variant="letter" />
        <View style={styles.sheetSpacer} />
        <Button
          label="Save"
          onPress={() => {
            // plan.md 10.1 — "The user can rewrite it every few months,
            // since people change." A new letter is read again.
            actions.updateProfile({ letter, distilledAt: undefined });
            setLetterOpen(false);
          }}
          variant="primary"
        />
        <View style={styles.sheetSpacer} />
      </Sheet>

      <Sheet visible={closeTimeOpen} onClose={() => setCloseTimeOpen(false)} title="Complete Day">
        <RadioGroup>
          {CLOSE_TIMES.map((time) => (
            <SelectableShape
              key={time}
              title={time}
              detail="The day closes and the next one is planned."
              selected={state.settings.completeDayTime === time}
              onPress={() => {
                actions.updateSettings({ completeDayTime: time });
                setCloseTimeOpen(false);
              }}
            />
          ))}
        </RadioGroup>
        <View style={styles.sheetSpacer} />
      </Sheet>

      <Sheet visible={wakeTimeOpen} onClose={() => setWakeTimeOpen(false)} title="Morning">
        <RadioGroup>
          {WAKE_TIMES.map((time) => (
            <SelectableShape
              key={time}
              title={time}
              detail="The day starts and the plan is revealed."
              selected={state.settings.wakeTime === time}
              onPress={() => {
                actions.updateSettings({ wakeTime: time });
                setWakeTimeOpen(false);
              }}
            />
          ))}
        </RadioGroup>
        <View style={styles.sheetSpacer} />
      </Sheet>

      <Sheet visible={autoRunTimeOpen} onClose={() => setAutoRunTimeOpen(false)} title="Auto-run time">
        <RadioGroup>
          {AUTO_RUN_TIMES.map((time) => (
            <SelectableShape
              key={time}
              title={time}
              detail="The day closes on its own at this time."
              selected={state.settings.autoRunTime === time}
              onPress={() => {
                actions.updateSettings({ autoRunTime: time });
                setAutoRunTimeOpen(false);
              }}
            />
          ))}
        </RadioGroup>
        <View style={styles.sheetSpacer} />
      </Sheet>

      <Sheet visible={planLengthOpen} onClose={() => setPlanLengthOpen(false)} title="Plan length">
        <RadioGroup>
          <SelectableShape
            title="One day"
            detail="A new plan every night. The System reacts faster."
            selected={state.settings.planLengthDays === 1}
            onPress={() => {
              actions.updateSettings({ planLengthDays: 1 });
              setPlanLengthOpen(false);
            }}
          />
          <SelectableShape
            title="Two days"
            detail="One plan covers two days. The second day is written ahead."
            selected={state.settings.planLengthDays === 2}
            onPress={() => {
              actions.updateSettings({ planLengthDays: 2 });
              setPlanLengthOpen(false);
            }}
          />
        </RadioGroup>
        <View style={styles.sheetSpacer} />
      </Sheet>

      <Sheet visible={revealOpen} onClose={() => setRevealOpen(false)} title="Plan reveal">
        <RadioGroup>
          <SelectableShape
            title="In the morning"
            detail="The new day is shown when you wake up."
            selected={state.settings.revealPlanAt !== 'close'}
            onPress={() => {
              actions.updateSettings({ revealPlanAt: 'morning' });
              setRevealOpen(false);
            }}
          />
          <SelectableShape
            title="At the close"
            detail="The new day is shown at the end of the night before."
            selected={state.settings.revealPlanAt === 'close'}
            onPress={() => {
              actions.updateSettings({ revealPlanAt: 'close' });
              setRevealOpen(false);
            }}
          />
        </RadioGroup>
        <View style={styles.sheetSpacer} />
      </Sheet>

      <Sheet visible={goalsOpen} onClose={() => setGoalsOpen(false)} title="Goals">
        <Input
          label="What are you after?"
          value={goalsText}
          onChangeText={setGoalsText}
          variant="letter"
        />
        <Text variant="caption" color={colors['text-3']}>
          One goal per line.
        </Text>
        <View style={styles.sheetSpacer} />
        <Button
          label="Save"
          onPress={() => {
            actions.updateProfile({ goals: goalsText.split('\n').map((goal) => goal.trim()).filter(Boolean) });
            setGoalsOpen(false);
          }}
          variant="primary"
        />
        <View style={styles.sheetSpacer} />
      </Sheet>

      <Sheet visible={modeOpen} onClose={() => setModeOpen(false)} title="Mode">
        <RadioGroup>
          {MODES.map((option) => (
            <SelectableShape
              key={option.id}
              title={option.name}
              detail="Going up is instant. Hard modes lock for seven days."
              selected={state.profile.mode === option.id}
              onPress={() => {
                const result = actions.setMode(option.id);
                // A refused change stays open and says why. A tap that does
                // nothing is worse than no tap at all.
                if (result.ok) {
                  setModeOpen(false);
                  setModeNote(undefined);
                  return;
                }
                setModeNote(result.error);
              }}
            />
          ))}
        </RadioGroup>
        {modeNote ? (
          <Text variant="caption" color={colors['text-2']} style={styles.modeNote}>
            {modeNote}
          </Text>
        ) : null}
        <View style={styles.sheetSpacer} />
      </Sheet>

      <Sheet visible={personaOpen} onClose={() => setPersonaOpen(false)} title="Persona">
        <RadioGroup>
          {PERSONAS.map((option) => (
            <SelectableShape
              key={option.id}
              title={option.name}
              detail="A switch applies from the next plan."
              selected={state.profile.persona === option.id}
              onPress={() => {
                actions.setPersona(option.id);
                setPersonaOpen(false);
              }}
            />
          ))}
        </RadioGroup>
        <View style={styles.sheetSpacer} />
      </Sheet>

      <Sheet visible={overrideOpen} onClose={() => setOverrideOpen(false)} title="Rules of today">
        <RadioGroup>
          <SelectableShape
            title="None"
            detail="The usual rules apply."
            selected={!state.settings.override}
            onPress={() => {
              actions.setOverride(undefined);
              setOverrideOpen(false);
            }}
          />
          {OVERRIDE_CHOICES.map((choice) => (
            <SelectableShape
              key={choice.id}
              title={choice.name}
              detail={choice.detail}
              selected={state.settings.override === choice.id}
              onPress={() => {
                actions.setOverride(choice.id);
                setOverrideOpen(false);
              }}
            />
          ))}
        </RadioGroup>
        <View style={styles.sheetSpacer} />
      </Sheet>
    </View>
  );
}

function Row({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress?: () => void;
}): React.ReactElement {
  const content = (
    <View style={styles.row}>
      <Text variant="body-l">{label}</Text>
      <Text variant="body" color={colors['text-2']} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      onPress={onPress}
    >
      {content}
    </Pressable>
  );
}

function ToggleRow({
  label,
  detail,
  value,
  onChange,
}: {
  label: string;
  detail?: string;
  value: boolean;
  onChange: (next: boolean) => void;
}): React.ReactElement {
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleText}>
        <Text variant="body-l">{label}</Text>
        {detail ? (
          <Text variant="caption" color={colors['text-2']}>
            {detail}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onChange={onChange}
        accessibilityLabel={detail ? `${label}. ${detail}` : label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'transparent',
    paddingTop: spacing.x12,
    paddingHorizontal: spacing.x6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x3,
    marginBottom: spacing.x6,
  },
  back: {
    width: sizes.touchMin,
    height: sizes.touchMin,
    justifyContent: 'center',
  },
  scroll: {
    gap: spacing.x8,
    paddingBottom: spacing.x12,
  },
  group: {
    gap: spacing.x3,
  },
  row: {
    minHeight: sizes.secondaryHeight,
    justifyContent: 'center',
    gap: spacing.x1,
    backgroundColor: colors['surface-1'],
    borderRadius: radii['r-md'],
    paddingHorizontal: spacing.x4,
    paddingVertical: spacing.x3,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.x4,
    backgroundColor: colors['surface-1'],
    borderRadius: radii['r-md'],
    paddingHorizontal: spacing.x4,
    paddingVertical: spacing.x3,
    minHeight: sizes.secondaryHeight,
  },
  toggleText: {
    flex: 1,
    gap: spacing.x1,
  },
  sheetSpacer: {
    height: spacing.x4,
  },
  modeNote: {
    paddingHorizontal: spacing.x4,
    paddingTop: spacing.x2,
  },
});
