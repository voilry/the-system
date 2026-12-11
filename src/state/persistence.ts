/**
 * THE SYSTEM — persistence.
 *
 * Source of truth: docs/plan.md 16.1 (offline-first: the stored plan runs on
 * the device, completions log locally and sync later), 16.4 (privacy: the
 * user can see and toggle which signals are shared).
 *
 * The world state and the memory files are stored on device. The provider
 * API key lives in the secure store. Usage data never leaves the device in
 * raw form.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { createMemoryFiles, migrateMemory, repairMemory, type MemoryFile } from '../memory/files';
import type { ProviderSettings } from '../domain/settings';
import { STARTER_GATE_POOL } from '../engine/gatePool';
import { migrateDigests } from '../engine/digest';
import { repairWorld } from '../engine/invariants';
import { migratePlan, migratePlans } from '../engine/planBook';
import type { WorldReadStatus } from '../domain/hydration';
import { withDeadline } from '../services/deadline';
import { createWorld, type WorldState } from '../engine/world';

const WORLD_KEY = 'the-system/world/v1';
const MEMORY_KEY = 'the-system/memory/v1';
const PROVIDER_KEY = 'the-system/provider/v1';
const API_KEY_NAME = 'the_system_api_key';

export interface PersistedBundle {
  world: WorldState;
  memory: MemoryFile[];
}

/**
 * How the read of the world ended.
 *
 * The app has to know the difference between "there was nothing to read" and
 * "there was something and it could not be read": the first is a first run
 * and the second is a lost history, and the user is told which one it was.
 *
 * `timeout` is its own case. The file may be perfectly good — the read
 * simply did not come back in time — so the app does not write over it.
 * `corrupt` is the other side of the line: the file was there and it cannot
 * be understood, so it is replaced rather than kept for ever.
 */
export type LoadStatus = Exclude<WorldReadStatus, 'loading'>;

export interface LoadResult {
  /** The world and the memory, when the device gave them up. */
  bundle: PersistedBundle | null;
  /** Why the read ended the way it did. */
  status: LoadStatus;
}

/**
 * How long the device is given to hand the world back.
 *
 * The app cannot open on an empty world — the world is the user's history —
 * but it cannot sit on a black screen for ever either. The deadline is the
 * answer to both: the app opens with what it has, and says what it does not
 * have.
 */
export const LOAD_DEADLINE_MS = 8000;

/**
 * Read the world and the memory back.
 *
 * The read is bounded, and the answer says why it ended. The caller needs
 * both: the world to open the app on, and the reason to tell the user when
 * the world is not there.
 */
export async function loadWorld(): Promise<LoadResult> {
  return withDeadline<LoadResult>(readWorld(), LOAD_DEADLINE_MS, {
    bundle: null,
    status: 'timeout',
  });
}

async function readWorld(): Promise<LoadResult> {
  let worldRaw: string | null = null;
  let memoryRaw: string | null = null;
  try {
    const stored = await Promise.all([
      AsyncStorage.getItem(WORLD_KEY),
      AsyncStorage.getItem(MEMORY_KEY),
    ]);
    worldRaw = stored[0];
    memoryRaw = stored[1];
  } catch {
    // The device would not answer. There may be a world behind it, and the
    // app says so rather than pretending this was a first run.
    return { bundle: null, status: 'unreadable' };
  }
  if (!worldRaw) return { bundle: null, status: 'empty' };

  let world: WorldState;
  try {
    world = JSON.parse(worldRaw) as WorldState;
  } catch {
    // The stored world could not be read. The file is broken, and the app
    // starts fresh rather than ending on a broken screen. The file can be
    // replaced: nothing in it can be understood.
    return { bundle: null, status: 'corrupt' };
  }

  // The memory is read on its own. A memory that cannot be read is a lost
  // memory, not a lost world: the world holds the days, the levels, the
  // plans and the money. One broken file must not take the whole history
  // with it.
  let memory: MemoryFile[] = [];
  try {
    const parsed: unknown = memoryRaw ? JSON.parse(memoryRaw) : null;
    if (Array.isArray(parsed)) memory = repairMemory(parsed);
  } catch {
    memory = [];
  }
  if (memory.length === 0) memory = createMemoryFiles(Date.now());

  try {
    return { bundle: { world: migrate(world), memory: migrateMemory(memory) }, status: 'ok' };
  } catch {
    // The stored shape is not something this version can repair. The file is
    // broken, and the app starts fresh rather than ending on a broken
    // screen.
    return { bundle: null, status: 'corrupt' };
  }
}

/**
 * Write the world and the memory down.
 *
 * The answer is the truth about the write: a device that refused it is not
 * saving the user's day, and the app has to be able to say so instead of
 * losing the work in silence.
 *
 * The world and the memory are not written in one batch. The world is the
 * truth and the memory is its mirror, so a mirror the device would not take
 * must not cost the user the days they cleared: the world goes down first,
 * and the mirror follows. A mirror that failed is behind, and the next write
 * puts it right.
 */
export async function saveWorld(world: WorldState, memory: MemoryFile[]): Promise<boolean> {
  try {
    await AsyncStorage.setItem(WORLD_KEY, JSON.stringify(world));
  } catch {
    // Persistence is best effort. The app keeps working in memory.
    return false;
  }
  try {
    await AsyncStorage.setItem(MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // The days are down. The mirror is not, and the app says so.
    return false;
  }
  return true;
}

/**
 * The unlock queue, read back from the world.
 *
 * The window used to hold one unlock and, before that, one title. Both are
 * read into the queue: an unlock that was earned and never shown still has
 * its moment waiting for it.
 */
function migrateUnlocks(
  world: WorldState,
  legacyTitle: { id: string; name: string; description: string; earnedAt: string } | undefined,
): WorldState['pendingUnlocks'] {
  const saved = (world as WorldState & {
    pendingUnlock?: { kind: 'title' | 'class'; id: string; name: string; description: string };
  }).pendingUnlock;
  const queue: NonNullable<WorldState['pendingUnlocks']> = [];
  if (Array.isArray(world.pendingUnlocks)) {
    for (const entry of world.pendingUnlocks) {
      if (!entry || typeof entry.id !== 'string' || typeof entry.name !== 'string') continue;
      queue.push({
        kind: entry.kind === 'class' ? 'class' : 'title',
        id: entry.id,
        name: entry.name,
        description: typeof entry.description === 'string' ? entry.description : '',
      });
    }
  }
  if (queue.length === 0 && saved && typeof saved.id === 'string') {
    queue.push({
      kind: saved.kind === 'class' ? 'class' : 'title',
      id: saved.id,
      name: typeof saved.name === 'string' ? saved.name : '',
      description: typeof saved.description === 'string' ? saved.description : '',
    });
  }
  if (queue.length === 0 && legacyTitle) {
    queue.push({ kind: 'title', ...legacyTitle });
  }
  return queue.length > 0 ? queue : undefined;
}

/**
 * The shelf, read back from the world.
 *
 * The market effect that unlocks a dungeon was called "unlock-chain" before
 * the vocabulary of plan.md 24 was applied to the code. A shelf saved under
 * the old name is renamed here, so the world does not carry an effect the
 * type no longer knows.
 */
function migrateMarketStock(value: unknown): WorldState['marketStock'] {
  const items = asArray(value);
  return items.map((raw) => {
    const item = asRecord(raw);
    const effect = asRecord(item.effect);
    if (effect.type !== 'unlock-chain') return item as unknown as WorldState['marketStock'][number];
    const { chainId, ...rest } = effect;
    return {
      ...item,
      effect: {
        ...rest,
        type: 'unlock-dungeon',
        dungeonId: typeof chainId === 'string' ? chainId : '',
      },
    } as unknown as WorldState['marketStock'][number];
  });
}

/**
 * The token ledger, read back from the world.
 *
 * The ledger is the app's own record of what the model calls cost, so it is
 * read as carefully as the purse. A number that is not a number is zero, a
 * negative number is zero, and a ledger with no date is no ledger: the day
 * and the month counters are only meaningful against the day they belong to.
 */
function migrateTokens(value: unknown): WorldState['tokens'] {
  const record = asRecord(value);
  const date = typeof record.date === 'string' ? record.date : '';
  const month = typeof record.month === 'string' ? record.month : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  if (!/^\d{4}-\d{2}$/.test(month)) return undefined;
  const count = (raw: unknown): number =>
    typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
  return {
    date,
    month,
    dayTokens: count(record.dayTokens),
    monthTokens: count(record.monthTokens),
    calls: count(record.calls),
  };
}

/** Forward compatibility: fill in anything a newer version added. */
export function migrate(world: WorldState): WorldState {
  const base = createWorld();
  const savedProfile = asRecord(world.profile);
  /**
   * The System's picture of the user used to sit in the profile itself,
   * next to the user's own words.
   *
   * The two are apart now: the profile holds what the user said and the
   * reading holds what the model read out of it. A world saved before that
   * carries the model's lines in the old places, and they are moved into the
   * reading here — once, on the way in — so the lines the model wrote are
   * not lost and the user's own words are not thrown away with them.
   */
  const {
    constraints: legacyConstraints,
    works: legacyWorks,
    fails: legacyFails,
    avoid: legacyAvoid,
    observations: legacyObservations,
    ...savedProfileRest
  } = savedProfile;
  const legacyLetter = typeof savedProfileRest.letter === 'string' ? savedProfileRest.letter : '';
  const legacyReading = {
    letter: legacyLetter,
    goals: [],
    baseline: '',
    schedule: '',
    constraints: stringLines(legacyConstraints),
    works: stringLines(legacyWorks),
    fails: stringLines(legacyFails),
    avoid: stringLines(legacyAvoid),
    observations: stringLines(legacyObservations),
  };
  const readingHasLines =
    legacyReading.constraints.length > 0 ||
    legacyReading.works.length > 0 ||
    legacyReading.fails.length > 0 ||
    legacyReading.avoid.length > 0 ||
    legacyReading.observations.length > 0;
  // A world saved before the flag existed carries the proof that the
  // Awakening was finished: a letter, a plan, or a day that was lived. The
  // flag is filled in from that proof, so an old world does not wake up in
  // the Awakening again.
  const onboarded =
    typeof savedProfile.onboarded === 'boolean'
      ? savedProfile.onboarded === true
      : Boolean(savedProfile.letter) ||
        Object.keys(asRecord(world.plans)).length > 0 ||
        Object.keys(asRecord(world.days)).length > 0;
  // A world saved before the unlock window carried a title would lose the
  // title it was about to show. The old field is read once and renamed.
  const legacy = world as WorldState & {
    pendingTitle?: { id: string; name: string; description: string; earnedAt: string };
    /**
     * The planning flag used to live in the world.
     *
     * "A call is in flight" is true only while this process is alive, so the
     * flag belongs to the app. A world saved before that still carries the
     * field, and it is read once here and dropped: the user's file keeps
     * only the history the app still owns.
     */
    planning?: boolean;
  };
  // The planning flag is the app's own now. It is taken out of the saved
  // world before anything is copied out of it, so it does not stay in the
  // user's file forever.
  const { planning: _legacyPlanning, ...saved } = legacy;
  const merged: WorldState = {
    ...base,
    ...saved,
    profile: {
      ...base.profile,
      ...savedProfileRest,
      onboarded,
      goals: stringLines(savedProfileRest.goals),
      baseline: typeof savedProfileRest.baseline === 'string' ? savedProfileRest.baseline : '',
      schedule: typeof savedProfileRest.schedule === 'string' ? savedProfileRest.schedule : '',
      failures: typeof savedProfileRest.failures === 'string' ? savedProfileRest.failures : '',
      needsMap: asArray(savedProfileRest.needsMap) as WorldState['profile']['needsMap'],
      ...(readingHasLines ? { reading: legacyReading } : {}),
    },
    settings: { ...base.settings, ...asRecord(world.settings) },
    economy: { ...base.economy, ...asRecord(world.economy) },
    stats: asArray(world.stats).map((stat) => {
      const entry = asRecord(stat);
      return {
        ...entry,
        // A stat written before the delta and the history existed comes back
        // without them, and the screen shows "+undefined" for a delta.
        id: typeof entry.id === 'string' ? entry.id : 'stat',
        name: typeof entry.name === 'string' ? entry.name : 'Stat',
        value: typeof entry.value === 'number' ? entry.value : 0,
        evidence: typeof entry.evidence === 'string' ? entry.evidence : '',
        delta: typeof entry.delta === 'number' ? entry.delta : 0,
        history: Array.isArray(entry.history) ? entry.history : [],
      };
    }) as WorldState['stats'],
    titles: asArray(world.titles) as WorldState['titles'],
    codex: asArray(world.codex).map((entry) => {
      const item = asRecord(entry);
      return {
        ...item,
        id: typeof item.id === 'string' ? item.id : '',
        setId: typeof item.setId === 'string' ? item.setId : '',
        name: typeof item.name === 'string' ? item.name : '',
        description: typeof item.description === 'string' ? item.description : '',
        rarity: (['common', 'rare', 'epic', 'legendary'] as const).includes(
          item.rarity as 'common',
        )
          ? (item.rarity as 'common' | 'rare' | 'epic' | 'legendary')
          : 'common',
        glyph: typeof item.glyph === 'string' ? item.glyph : 'space',
      };
    }) as WorldState['codex'],
    codexSets: asArray(world.codexSets) as WorldState['codexSets'],
    // A world saved before the Gate had a pool gets the starter pool, so the
    // Gate is never dead after an update.
    gatePool: world.gatePool && world.gatePool.length > 0 ? world.gatePool : STARTER_GATE_POOL,
    marketStock: migrateMarketStock(world.marketStock),
    // The plans are read back as they were written, so a plan written before
    // a field existed comes back without it. The repair fills in what a
    // newer version added; a plan that cannot be repaired is dropped,
    // because a day without a date cannot be opened.
    plans: migratePlans(world.plans, asRecord(world.days) as WorldState['days']),
    days: asRecord(world.days) as WorldState['days'],
    questRuntimes: asRecord(world.questRuntimes) as WorldState['questRuntimes'],
    dungeonRuntimes: asRecord(world.dungeonRuntimes) as WorldState['dungeonRuntimes'],
    interrupts: asArray(world.interrupts) as WorldState['interrupts'],
    questionAnswers: asArray(world.questionAnswers) as WorldState['questionAnswers'],
    questionSkips: asArray(world.questionSkips) as WorldState['questionSkips'],
    questionQueue: asArray(world.questionQueue) as WorldState['questionQueue'],
    signals: asArray(world.signals) as WorldState['signals'],
    // The closed days are read back one by one. A day written before the
    // need tags existed comes back without them, and the weekly review
    // prints "need undefined" for every day of the week.
    history: migrateDigests(world.history),
    // A world saved before the mid-day wake budget existed gets the budget.
    midDayWakes: world.midDayWakes ?? 0,
    wakeTriggersFired: asArray(world.wakeTriggersFired) as WorldState['wakeTriggersFired'],
    // The unlock window, under its current name. It is a queue: a night can
    // earn more than one unlock, and each one gets its moment.
    //
    // A world saved before the queue existed carries a single unlock. It
    // becomes the first entry of the queue, and the world saved before that
    // carries the older title field.
    pendingUnlocks: migrateUnlocks(world, legacy.pendingTitle),
    // The last closed plan is a plan too. It is the raw material of the
    // scaled-down fallback, and it is read the same way.
    lastPlan: migratePlan(world.lastPlan, 'closed') ?? undefined,
    // The token ledger. A world saved before the budget existed has none,
    // and the first night after the update starts a fresh budget.
    tokens: migrateTokens(world.tokens),
  };
  // The active day points at a plan in the book. If that plan could not be
  // repaired it is not in the book any more, and the pointer would send the
  // Space looking for a day that is not there.
  if (merged.activePlanDate && !merged.plans[merged.activePlanDate]) {
    merged.activePlanDate = undefined;
  }
  /**
   * The world is repaired after it is read.
   *
   * The shape repairs above fill in what a newer version added. This one
   * puts the world back together when it is broken in a way that no version
   * wrote: a purse that went negative, a record keyed wrongly, a card
   * queued twice, a day record that does not match its key. A device that
   * was killed mid-write, or a file somebody edited by hand, leaves those
   * behind — and the app has to open anyway.
   */
  return repairWorld(merged);
}

/**
 * One broken field is one broken field.
 *
 * The world is read back from a JSON blob that the app wrote itself, so it
 * should be in the shape the app expects. A device that was killed mid-write,
 * a file that was edited by hand, or a version that wrote a field in another
 * shape can leave one field in a shape the code cannot read — and a single
 * unreadable field used to cost the whole world: the levels, the days, the
 * plans and the money with it.
 *
 * A collection that is not a list is an empty list. A map that is not a map
 * is an empty map. The field is lost; the world is not.
 */
function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * A list of lines, or an empty list.
 *
 * A field that is not a list of text is not a list of lines: it is dropped
 * rather than carried into the world in a shape the code cannot read.
 */
function stringLines(value: unknown): string[] {
  return asArray(value).filter((line): line is string => typeof line === 'string');
}

/**
 * Forward compatibility for the memory files.
 *
 * A file added in a later version was never in the saved bundle, so the
 * old install would have gone on without it. The seed files are added when
 * they are missing; the files the user already has are left alone.
 */
export { migrateMemory } from '../memory/files';

/* ------------------------------------------------------------------ *
 * Provider settings
 * ------------------------------------------------------------------ */

export const DEFAULT_PROVIDER: ProviderSettings = {
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4.1',
  maxTokens: 4096,
  temperature: 0.8,
};

/**
 * The provider settings.
 *
 * The endpoint and the model live in the ordinary store; the key lives in
 * the secure one. The two are read separately, because a device that cannot
 * reach the secure store is a device that cannot hold the key — it is not a
 * device that forgot the endpoint, and the settings it already has are worth
 * keeping.
 */
export async function loadProviderSettings(): Promise<ProviderSettings> {
  let stored: Partial<ProviderSettings> = {};
  try {
    const raw = await AsyncStorage.getItem(PROVIDER_KEY);
    stored = raw ? (JSON.parse(raw) as Partial<ProviderSettings>) : {};
  } catch {
    stored = {};
  }

  let apiKey = '';
  let secureReadable = true;
  try {
    apiKey = (await SecureStore.getItemAsync(API_KEY_NAME)) ?? '';
  } catch {
    // The key could not be read. The old copy is used if there is one, and
    // the endpoint and the model are still returned.
    secureReadable = false;
    apiKey = typeof stored.apiKey === 'string' ? stored.apiKey : '';
  }

  // An older version kept the key in the ordinary store, where it sat in
  // plain text next to the endpoint. The secure store answers now, so the
  // old copy is taken out of the ordinary store and thrown away: a
  // credential the user believes is in the keystore must not still be lying
  // in the app's files.
  if (secureReadable && typeof stored.apiKey === 'string' && stored.apiKey.length > 0) {
    const rest: Partial<ProviderSettings> = { ...stored };
    delete rest.apiKey;
    try {
      await AsyncStorage.setItem(PROVIDER_KEY, JSON.stringify(rest));
    } catch {
      // The device refused the write. The settings still work; the old copy
      // stays until the next save.
    }
    stored = rest;
  }

  return { ...DEFAULT_PROVIDER, ...stored, apiKey };
}

/**
 * Write the provider settings down.
 *
 * The answer is the truth about the write. A device that refused it is not
 * holding the key, and the user has to be told, because a credential that
 * was never saved is a credential that is not there tonight.
 */
export async function saveProviderSettings(settings: ProviderSettings): Promise<boolean> {
  try {
    const { apiKey, ...rest } = settings;
    await AsyncStorage.setItem(PROVIDER_KEY, JSON.stringify(rest));
    if (apiKey) {
      await SecureStore.setItemAsync(API_KEY_NAME, apiKey);
    } else {
      // The key was cleared. Leaving it in the secure store would keep a
      // credential the user believes they removed.
      await SecureStore.deleteItemAsync(API_KEY_NAME);
    }
    return true;
  } catch {
    // Best effort, and the answer says so.
    return false;
  }
}
