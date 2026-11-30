/**
 * THE SYSTEM — Settings.
 *
 * Source of truth: docs/design.md 15.14 (Settings). A plain list. Each row
 * is a label and a value, grouped by space, not by dividers. No icons. Only
 * settings that exist and matter.
 */

import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '../src/components/Button';
import { Glyph } from '../src/components/Glyph';
import { Input, Sheet } from '../src/components/Forms';
import { SelectableShape, Switch } from '../src/components/Surfaces';
import { Text } from '../src/components/Text';
import type { IntensityMode, PersonaId } from '../src/engine/types';
import {
  isBatteryOptimizationExempt,
  isOverlayGranted,
  isUsageAccessGranted,
  openOverlaySettings,
  openUsageAccessSettings,
  requestBatteryOptimizationExemption,
  requestHealthPermissions,
} from '../src/native';
import { useStore } from '../src/state/store';
import { colors, radii, spacing } from '../src/theme/tokens';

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

export default function SettingsScreen(): React.ReactElement {
  const { state, actions, provider, setProvider } = useStore();
  const [letterOpen, setLetterOpen] = useState(false);
  const [letter, setLetter] = useState(state.profile.letter);
  const [modeOpen, setModeOpen] = useState(false);
  const [personaOpen, setPersonaOpen] = useState(false);
  const [closeTimeOpen, setCloseTimeOpen] = useState(false);
  const [apiKey, setApiKey] = useState(provider.apiKey);
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl);
  const [model, setModel] = useState(provider.model);
  const [overlayGranted, setOverlayGranted] = useState(false);
  const [batteryExempt, setBatteryExempt] = useState(false);

  // The native permissions are the truth. The switches follow them.
  const refreshNative = async () => {
    setOverlayGranted(await isOverlayGranted());
    setBatteryExempt(await isBatteryOptimizationExempt());
  };

  React.useEffect(() => {
    void refreshNative();
  }, []);

  const enableUsage = async (next: boolean) => {
    if (!next) {
      actions.updateSettings({ sharedUsage: false });
      return;
    }
    await openUsageAccessSettings();
    const granted = await isUsageAccessGranted();
    actions.updateSettings({ sharedUsage: granted });
  };

  const enableHealth = async (next: boolean) => {
    if (!next) {
      actions.updateSettings({ sharedHealth: false });
      return;
    }
    const granted = await requestHealthPermissions();
    actions.updateSettings({ sharedHealth: granted });
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          hitSlop={12}
          style={styles.back}
        >
          <Glyph name="back" size={24} color={colors['text-1']} />
        </Pressable>
        <Text variant="title">Settings</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.group}>
          <Text variant="caption" color={colors['text-3']}>
            You
          </Text>
          <Row label="Letter" value={state.profile.letter ? 'Written' : 'Empty'} onPress={() => setLetterOpen(true)} />
          <Row label="Goals" value={state.profile.goals.join(', ') || 'None'} />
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
          <Row label="Plan length" value={state.settings.planLengthDays === 2 ? 'Two days' : 'One day'} />
          <Row
            label="Complete Day"
            value={state.settings.completeDayTime}
            onPress={() => setCloseTimeOpen(true)}
          />
          <ToggleRow
            label="Auto-run"
            detail="Close the day without opening the app."
            value={state.settings.autoRun}
            onChange={(next) => actions.updateSettings({ autoRun: next })}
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
            value={overlayGranted ? 'Granted' : 'Not granted'}
            onPress={async () => {
              await openOverlaySettings();
              await refreshNative();
            }}
          />
        </View>

        <View style={styles.group}>
          <Text variant="caption" color={colors['text-3']}>
            Feel
          </Text>
          <ToggleRow
            label="Haptics"
            value={state.settings.haptics}
            onChange={(next) => actions.updateSettings({ haptics: next })}
          />
          <ToggleRow
            label="Sound"
            value={state.settings.sound}
            onChange={(next) => actions.updateSettings({ sound: next })}
          />
        </View>

        <View style={styles.group}>
          <Text variant="caption" color={colors['text-3']}>
            Planner
          </Text>
          <Input label="Endpoint" value={baseUrl} onChangeText={setBaseUrl} />
          <Input label="Model" value={model} onChangeText={setModel} />
          <Input label="Api key" value={apiKey} onChangeText={setApiKey} secureTextEntry />
          <Button
            label="Save"
            onPress={() => setProvider({ ...provider, baseUrl, model, apiKey })}
            variant="secondary"
          />
        </View>
      </ScrollView>

      <Sheet visible={letterOpen} onClose={() => setLetterOpen(false)} title="Letter">
        <Input label="Who are you?" value={letter} onChangeText={setLetter} variant="letter" />
        <View style={styles.sheetSpacer} />
        <Button
          label="Save"
          onPress={() => {
            actions.updateProfile({ letter });
            setLetterOpen(false);
          }}
          variant="primary"
        />
        <View style={styles.sheetSpacer} />
      </Sheet>

      <Sheet visible={closeTimeOpen} onClose={() => setCloseTimeOpen(false)} title="Complete Day">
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
        <View style={styles.sheetSpacer} />
      </Sheet>

      <Sheet visible={modeOpen} onClose={() => setModeOpen(false)} title="Mode">        {MODES.map((option) => (
          <SelectableShape
            key={option.id}
            title={option.name}
            detail="Going up is instant. Hard modes lock for seven days."
            selected={state.profile.mode === option.id}
            onPress={() => {
              actions.setMode(option.id);
              setModeOpen(false);
            }}
          />
        ))}
        <View style={styles.sheetSpacer} />
      </Sheet>

      <Sheet visible={personaOpen} onClose={() => setPersonaOpen(false)} title="Persona">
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
      <Text variant="body" color={colors['text-2']}>
        {value}
      </Text>
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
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
      <Switch value={value} onChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.space,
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
    width: 48,
    height: 48,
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
    minHeight: 52,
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
    minHeight: 56,
  },
  toggleText: {
    flex: 1,
    gap: spacing.x1,
  },
  sheetSpacer: {
    height: spacing.x4,
  },
});
