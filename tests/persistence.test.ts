/**
 * THE SYSTEM — what survives on the device.
 *
 * Source of truth: docs/plan.md 16.1 (the app is offline-first: the world
 * and the memory are stored on the device) and 16.4 (the user can see and
 * toggle what is shared).
 *
 * The world, the memory and the provider settings are written down. The API
 * key lives in the secure store. The two are read separately, because a
 * device that cannot reach the secure store is a device that cannot hold the
 * key — it is not a device that forgot the endpoint.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const devices = vi.hoisted(() => ({
  ordinary: new Map<string, string>(),
  secure: new Map<string, string>(),
  secureBroken: false,
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (key: string) => devices.ordinary.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      devices.ordinary.set(key, value);
    }),
    removeItem: vi.fn(async (key: string) => {
      devices.ordinary.delete(key);
    }),
    multiGet: vi.fn(async () => [...devices.ordinary.entries()]),
    multiSet: vi.fn(async (entries: Array<[string, string]>) => {
      for (const [key, value] of entries) devices.ordinary.set(key, value);
    }),
    multiRemove: vi.fn(async (keys: string[]) => {
      for (const key of keys) devices.ordinary.delete(key);
    }),
  },
}));

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async (key: string) => {
    if (devices.secureBroken) throw new Error('the keystore is not available');
    return devices.secure.get(key) ?? null;
  }),
  setItemAsync: vi.fn(async (key: string, value: string) => {
    if (devices.secureBroken) throw new Error('the keystore is not available');
    devices.secure.set(key, value);
  }),
  deleteItemAsync: vi.fn(async (key: string) => {
    if (devices.secureBroken) throw new Error('the keystore is not available');
    devices.secure.delete(key);
  }),
}));

import { loadProviderSettings, loadWorld, saveProviderSettings } from '../src/state/persistence';
import { createWorld } from '../src/engine/world';

const PROVIDER_KEY = 'the-system/provider/v1';
const API_KEY_NAME = 'the_system_api_key';
const WORLD_KEY = 'the-system/world/v1';
const MEMORY_KEY = 'the-system/memory/v1';

describe('the world on the device', () => {
  beforeEach(() => {
    devices.ordinary.clear();
    devices.secure.clear();
    devices.secureBroken = false;
  });

  it('keeps the world when the memory cannot be read', async () => {
    // The memory and the world are two files. One of them being broken is
    // one broken thing, not the whole history: the days, the levels and the
    // plans live in the world.
    const world = createWorld(Date.UTC(2026, 0, 1, 7, 0));
    devices.ordinary.set(WORLD_KEY, JSON.stringify(world));
    devices.ordinary.set(MEMORY_KEY, '{ this is not json');

    const bundle = await loadWorld();

    expect(bundle).not.toBeNull();
    expect(bundle?.world.economy.level).toBe(world.economy.level);
    // The memory is seeded again rather than lost with the world.
    expect(bundle?.memory.length ?? 0).toBeGreaterThan(0);
  });

  it('keeps the world when the memory is not a list of files', async () => {
    const world = createWorld(Date.UTC(2026, 0, 1, 7, 0));
    devices.ordinary.set(WORLD_KEY, JSON.stringify(world));
    devices.ordinary.set(MEMORY_KEY, JSON.stringify({ files: [] }));

    const bundle = await loadWorld();

    expect(bundle).not.toBeNull();
    expect(bundle?.memory.length ?? 0).toBeGreaterThan(0);
  });

  it('starts fresh when the world cannot be read', async () => {
    devices.ordinary.set(WORLD_KEY, '{ this is not json');
    devices.ordinary.set(MEMORY_KEY, JSON.stringify([]));

    expect(await loadWorld()).toBeNull();
  });
});

describe('the provider settings on the device', () => {
  beforeEach(() => {
    devices.ordinary.clear();
    devices.secure.clear();
    devices.secureBroken = false;
  });

  it('keeps the endpoint and the model when the secure store is unreachable', async () => {
    // The user pointed the app at a model and gave it a key. A device that
    // cannot read the key must not throw the endpoint away as well: the
    // settings are worth more than the credential.
    devices.ordinary.set(
      PROVIDER_KEY,
      JSON.stringify({ baseUrl: 'http://localhost:11434/v1', model: 'a-local-model' }),
    );
    devices.secure.set(API_KEY_NAME, 'sk-test');
    devices.secureBroken = true;

    const settings = await loadProviderSettings();

    expect(settings.baseUrl).toBe('http://localhost:11434/v1');
    expect(settings.model).toBe('a-local-model');
    // The key could not be read, so there is none.
    expect(settings.apiKey).toBe('');
  });

  it('keeps the endpoint and the model when the ordinary store is empty', async () => {
    devices.secure.set(API_KEY_NAME, 'sk-test');

    const settings = await loadProviderSettings();

    expect(settings.baseUrl).toBe('https://api.openai.com/v1');
    expect(settings.apiKey).toBe('sk-test');
  });

  it('takes the key out of the secure store when it is cleared', async () => {
    await saveProviderSettings({
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'sk-test',
      model: 'a-model',
      maxTokens: 4096,
      temperature: 0.8,
    });
    expect(devices.secure.get(API_KEY_NAME)).toBe('sk-test');

    await saveProviderSettings({
      baseUrl: 'https://api.example.com/v1',
      apiKey: '',
      model: 'a-model',
      maxTokens: 4096,
      temperature: 0.8,
    });

    // A credential the user believes they removed must not stay behind.
    expect(devices.secure.has(API_KEY_NAME)).toBe(false);
    // The endpoint is not a credential and stays where it is.
    expect(devices.ordinary.get(PROVIDER_KEY)).toContain('a-model');
  });
});
