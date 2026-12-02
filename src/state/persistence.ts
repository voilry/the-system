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

import { createMemoryFiles, migrateMemory, type MemoryFile } from '../memory/files';
import type { ProviderSettings } from '../ai/client';
import { STARTER_GATE_POOL } from '../engine/gatePool';
import { migratePlan, migratePlans } from '../engine/planBook';
import { createWorld, type WorldState } from '../engine/world';

const WORLD_KEY = 'the-system/world/v1';
const MEMORY_KEY = 'the-system/memory/v1';
const PROVIDER_KEY = 'the-system/provider/v1';
const API_KEY_NAME = 'the_system_api_key';

export interface PersistedBundle {
  world: WorldState;
  memory: MemoryFile[];
}

export async function loadWorld(): Promise<PersistedBundle | null> {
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
    return null;
  }
  if (!worldRaw) return null;

  let world: WorldState;
  try {
    world = JSON.parse(worldRaw) as WorldState;
  } catch {
    // The stored world could not be read. The app starts fresh rather than
    // ending on a broken screen.
    return null;
  }

  // The memory is read on its own. A memory that cannot be read is a lost
  // memory, not a lost world: the world holds the days, the levels, the
  // plans and the money. One broken file must not take the whole history
  // with it.
  let memory: MemoryFile[] = [];
  try {
    const parsed: unknown = memoryRaw ? JSON.parse(memoryRaw) : null;
    if (Array.isArray(parsed)) memory = parsed as MemoryFile[];
  } catch {
    memory = [];
  }
  if (memory.length === 0) memory = createMemoryFiles(Date.now());

  try {
    return { world: migrate(world), memory: migrateMemory(memory) };
  } catch {
    // The stored shape is not something this version can repair. The app
    // starts fresh rather than ending on a broken screen.
    return null;
  }
}

export async function saveWorld(world: WorldState, memory: MemoryFile[]): Promise<void> {
  try {
    await AsyncStorage.multiSet([
      [WORLD_KEY, JSON.stringify(world)],
      [MEMORY_KEY, JSON.stringify(memory)],
    ]);
  } catch {
    // Persistence is best effort. The app keeps working in memory.
  }
}

export async function clearWorld(): Promise<void> {
  await AsyncStorage.multiRemove([WORLD_KEY, MEMORY_KEY]);
}

/** Forward compatibility: fill in anything a newer version added. */
export function migrate(world: WorldState): WorldState {
  const base = createWorld();
  // A world saved before the unlock window carried a title would lose the
  // title it was about to show. The old field is read once and renamed.
  const legacy = world as WorldState & {
    pendingTitle?: { id: string; name: string; description: string; earnedAt: string };
  };
  const merged: WorldState = {
    ...base,
    ...world,
    profile: { ...base.profile, ...world.profile },
    settings: { ...base.settings, ...world.settings },
    economy: { ...base.economy, ...world.economy },
    stats: (world.stats ?? []).map((stat) => ({
      ...stat,
      // A stat written before the delta and the history existed comes back
      // without them, and the screen shows "+undefined" for a delta.
      delta: typeof stat.delta === 'number' ? stat.delta : 0,
      history: Array.isArray(stat.history) ? stat.history : [],
    })),
    titles: world.titles ?? [],
    codex: world.codex ?? [],
    codexSets: world.codexSets ?? [],
    // A world saved before the Gate had a pool gets the starter pool, so the
    // Gate is never dead after an update.
    gatePool: world.gatePool && world.gatePool.length > 0 ? world.gatePool : STARTER_GATE_POOL,
    marketStock: world.marketStock ?? [],
    // The plans are read back as they were written, so a plan written before
    // a field existed comes back without it. The repair fills in what a
    // newer version added; a plan that cannot be repaired is dropped,
    // because a day without a date cannot be opened.
    plans: migratePlans(world.plans, world.days ?? {}),
    days: world.days ?? {},
    questRuntimes: world.questRuntimes ?? {},
    dungeonRuntimes: world.dungeonRuntimes ?? {},
    interrupts: world.interrupts ?? [],
    questionAnswers: world.questionAnswers ?? [],
    questionSkips: world.questionSkips ?? [],
    questionQueue: world.questionQueue ?? [],
    signals: world.signals ?? [],
    history: world.history ?? [],
    // A planning call cannot outlive the process. A world saved while one
    // was in flight comes back as "not planning", or the Space would wait
    // for an answer that is never coming.
    planning: false,
    // A world saved before the mid-day wake budget existed gets the budget.
    midDayWakes: world.midDayWakes ?? 0,
    wakeTriggersFired: world.wakeTriggersFired ?? [],
    // The unlock window, under its current name.
    pendingUnlock:
      world.pendingUnlock ??
      (legacy.pendingTitle ? { kind: 'title' as const, ...legacy.pendingTitle } : undefined),
    // The last closed plan is a plan too. It is the raw material of the
    // scaled-down fallback, and it is read the same way.
    lastPlan: migratePlan(world.lastPlan, 'closed') ?? undefined,
  };
  // The active day points at a plan in the book. If that plan could not be
  // repaired it is not in the book any more, and the pointer would send the
  // Space looking for a day that is not there.
  if (merged.activePlanDate && !merged.plans[merged.activePlanDate]) {
    merged.activePlanDate = undefined;
  }
  return merged;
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
  try {
    apiKey = (await SecureStore.getItemAsync(API_KEY_NAME)) ?? '';
  } catch {
    // The key could not be read. The old copy is used if there is one, and
    // the endpoint and the model are still returned.
    apiKey = stored.apiKey ?? '';
  }

  return { ...DEFAULT_PROVIDER, ...stored, apiKey };
}

export async function saveProviderSettings(settings: ProviderSettings): Promise<void> {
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
  } catch {
    // Best effort.
  }
}
