/**
 * THE SYSTEM — what the Settings screen says.
 *
 * Source of truth: docs/design.md 15.14 (Settings: "a plain list, each row
 * a label and a value") and §16 (copy: every string carries information).
 *
 * The rows on that screen are the app's account of itself: what it has
 * written, what it may read, what it will do on its own. A row that says
 * "Granted" when the user has not granted it, or "Not granted" after they
 * have, is a lie the user can see.
 *
 * The values are written here rather than in the view so that they can be
 * asked about. The screen draws what this module says; the test asks the
 * same module the questions the row must answer.
 */

import { overrideLabel } from '../engine/overrides';
import { countNoun } from '../engine/copy';
import { recordSize } from './profile';
import { storageNote, storageWord, type WorldReadStatus } from './hydration';
import type { IntensityMode, PersonaId } from '../engine/types';
import type { WorldState } from '../engine/world';

/**
 * The planner settings the user types in.
 *
 * The shape belongs here and not to the AI client: the endpoint, the model
 * and the key are the user's settings, and the client is one of the things
 * that reads them. The client used to declare the shape, so the module that
 * says what the Settings screen shows had to reach into the model layer for
 * the very thing it was about.
 */
export interface ProviderSettings {
  /** Base URL of an OpenAI-compatible endpoint. */
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Maximum tokens for the completion. */
  maxTokens: number;
  temperature: number;
}

/** The modes the Settings screen offers, with the names it shows. */
export const MODE_CHOICES: Array<{ id: IntensityMode; name: string }> = [
  { id: 'standard', name: 'Standard' },
  { id: 'hard', name: 'Hard' },
  { id: 'no-mercy', name: 'No mercy' },
];

/** The personas the Settings screen offers, with the names it shows. */
export const PERSONA_CHOICES: Array<{ id: PersonaId; name: string }> = [
  { id: 'system', name: 'The System' },
  { id: 'sarcastic', name: 'Sarcastic' },
  { id: 'cute', name: 'Cute' },
];

/**
 * What the device told the screen.
 *
 * The permissions live outside the app, so they are read from the device
 * and are only as true as the last read. The screen re-reads them when the
 * app comes back to the front; until then they are the answer it was given.
 */
export interface SettingsFacts {
  state: WorldState;
  /** The interrupt overlay permission. */
  overlayGranted: boolean;
  /** The battery optimisation exemption. */
  batteryExempt: boolean;
  /** The exact-alarm permission. */
  exactAlarms: boolean;
  /** Whether the background worker is really registered. */
  autoRunLive: boolean;
  /** Whether the device refused the last write. */
  saveFailed: boolean;
  /**
   * How the read of the world ended.
   *
   * The row is about what the app is doing with the user's history, so it
   * has to say when the history could not be read: a first run and a lost
   * save are two different things, and the app starts fresh in both.
   */
  loadStatus: WorldReadStatus;
  /** Whether the Android bridge is in this build at all. */
  nativeAvailable: boolean;
}

/** The words every row on the screen shows. */
export interface SettingsSummary {
  letter: string;
  goals: string;
  /** How much the System has written down about the user. */
  record: string;
  mode: string;
  persona: string;
  planLength: string;
  reveal: string;
  /** The rules of today: the override the user has set. */
  override: string;
  /** The line under the auto-run switch. */
  autoRunDetail: string;
  exactAlarms: string;
  batteryExemption: string;
  overlay: string;
  storage: string;
  /** The line under the storage row, when there is something to say. */
  storageNote?: string;
  /** The line under the signals group, when the build has no bridge. */
  bridgeNote?: string;
}

/**
 * The goals, counted.
 *
 * The row is one line and the value is truncated, so a list joined with
 * commas is unreadable the moment there is more than one goal — the row
 * claims to show the goals and shows a fragment. The count is what a row
 * can honestly carry; the words themselves are in the sheet behind it.
 *
 * The count is written in figures, like every other number the app writes:
 * "1 goal", "2 goals". The row used to say "One goal" for one and "3
 * goals" for three, so the same value had two spellings.
 */
export function goalsValue(goals: string[]): string {
  if (goals.length === 0) return 'None';
  return countNoun(goals.length, 'goal');
}

/**
 * The whole screen's account of itself.
 *
 * Every value is read from the state or from the device, never from a
 * literal that could fall out of step with either.
 */
export function settingsSummary(facts: SettingsFacts): SettingsSummary {
  const { state } = facts;

  const letter = state.profile.letter.trim().length > 0 ? 'Written' : 'Empty';
  const goals = goalsValue(state.profile.goals);
  /**
   * What the System has written down about the user.
   *
   * The row is one line, and a count is what a row can honestly carry. The
   * words are in the sheet behind it, where the user can read them and take
   * back the ones that are wrong.
   */
  const recordLines = recordSize(state.profile);
  const record = recordLines > 0 ? countNoun(recordLines, 'line') : 'Nothing yet';
  const mode =
    MODE_CHOICES.find((entry) => entry.id === state.profile.mode)?.name ?? 'Standard';
  const persona =
    PERSONA_CHOICES.find((entry) => entry.id === state.profile.persona)?.name ?? 'The System';
  const planLength = countNoun(state.settings.planLengthDays, 'day');
  const reveal = state.settings.revealPlanAt === 'close' ? 'At the close' : 'In the morning';

  /**
   * The worker says what it is doing.
   *
   * The switch is the setting; the line under it is the truth about it. A
   * worker that could not start says so, because a switch that says "on"
   * while the day never closes on its own is a promise the app cannot keep.
   */
  const autoRunDetail = !state.settings.autoRun
    ? 'You close the day yourself.'
    : facts.autoRunLive
      ? 'The day closes without you.'
      : 'The worker could not start.';

  const exactAlarms = facts.exactAlarms ? 'Granted' : 'Not granted';
  const batteryExemption = facts.batteryExempt ? 'Granted' : 'Not granted';

  /**
   * The overlay.
   *
   * A build with no Android bridge cannot hold the permission at all, so
   * it does not say "Not granted" and it does not offer a tap that leads
   * to a settings screen the app is not on.
   */
  const overlay = !facts.nativeAvailable
    ? 'Not in this build'
    : facts.overlayGranted
      ? 'Granted'
      : 'Not granted';

  /**
   * What the app is doing with the user's history.
   *
   * A write the device refused and a read that did not come back are two
   * different failures, and the app is not writing anything down in either
   * of them. A save that could not be understood is the third: the app
   * started fresh, and the user has to be told that their history was not
   * there.
   */
  const storage = storageWord(facts.loadStatus, facts.saveFailed);
  const note = storageNote(facts.loadStatus, facts.saveFailed);

  return {
    letter,
    goals,
    record,
    mode,
    persona,
    planLength,
    reveal,
    override: overrideLabel(state.settings.override),
    autoRunDetail,
    exactAlarms,
    batteryExemption,
    overlay,
    storage,
    ...(note ? { storageNote: note } : {}),
    ...(facts.nativeAvailable
      ? {}
      : { bridgeNote: 'This build carries no Android bridge. The signals and the overlay are not in it.' }),
  };
}

/**
 * The planner settings the app keeps after a write.
 *
 * The settings in memory must be the settings on the device. A device that
 * refused the write kept the old ones, so the app puts the old ones back: an
 * app that keeps talking to an endpoint that will not be there after a
 * restart is worse than an app that says the write failed.
 */
export function providerAfterWrite(
  previous: ProviderSettings,
  next: ProviderSettings,
  ok: boolean,
): ProviderSettings {
  return ok ? next : previous;
}
