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
  ordinaryBroken: false,
  ordinaryReadBroken: false,
  memoryBroken: false,
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (key: string) => {
      if (devices.ordinaryReadBroken) throw new Error('the storage is not answering');
      return devices.ordinary.get(key) ?? null;
    }),
    setItem: vi.fn(async (key: string, value: string) => {
      if (devices.ordinaryBroken) throw new Error('the storage is full');
      if (devices.memoryBroken && key.endsWith('/memory/v1')) throw new Error('the storage is full');
      devices.ordinary.set(key, value);
    }),
    removeItem: vi.fn(async (key: string) => {
      devices.ordinary.delete(key);
    }),
    multiGet: vi.fn(async () => [...devices.ordinary.entries()]),
    multiSet: vi.fn(async (entries: Array<[string, string]>) => {
      if (devices.ordinaryBroken) throw new Error('the storage is full');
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

import { loadProviderSettings, loadWorld, saveProviderSettings, saveWorld } from '../src/state/persistence';
import { createWorld } from '../src/engine/world';
import { migrateDigest, migrateDigests } from '../src/engine/digest';
import { createMemoryFiles } from '../src/memory/files';

const PROVIDER_KEY = 'the-system/provider/v1';
const API_KEY_NAME = 'the_system_api_key';
const WORLD_KEY = 'the-system/world/v1';
const MEMORY_KEY = 'the-system/memory/v1';

describe('the world on the device', () => {
  beforeEach(() => {
    devices.ordinary.clear();
    devices.ordinaryBroken = false;
    devices.ordinaryReadBroken = false;
    devices.secure.clear();
    devices.secureBroken = false;
  });

  it('keeps the world when the memory cannot be read', async () => {
    // The memory and the world are two files. One of them being broken is
    // one broken thing, not the whole history: the days, the levels and the
    // plans live in the world.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    devices.ordinary.set(WORLD_KEY, JSON.stringify(world));
    devices.ordinary.set(MEMORY_KEY, '{ this is not json');

    const { bundle } = await loadWorld();

    expect(bundle).not.toBeNull();
    expect(bundle?.world.economy.level).toBe(world.economy.level);
    // The memory is seeded again rather than lost with the world.
    expect(bundle?.memory.length ?? 0).toBeGreaterThan(0);
  });

  it('keeps the world when the memory is not a list of files', async () => {
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    devices.ordinary.set(WORLD_KEY, JSON.stringify(world));
    devices.ordinary.set(MEMORY_KEY, JSON.stringify({ files: [] }));

    const { bundle } = await loadWorld();

    expect(bundle).not.toBeNull();
    expect(bundle?.memory.length ?? 0).toBeGreaterThan(0);
  });

  it('moves the old lines into the reading', async () => {
    // The System's picture of the user used to sit in the profile itself,
    // next to the user's own words. A world saved before that carries the
    // model's lines in the old places, and they are moved into the reading
    // on the way in — not lost, and not thrown away with the user's words.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    const old = {
      ...world,
      profile: {
        ...world.profile,
        letter: 'I want to run again.',
        goals: ['Run a 5k'],
        constraints: ['Works until six.'],
        works: ['Evening walks.'],
        fails: ['Early mornings.'],
        avoid: ['Anything before seven.'],
        observations: ['Responds better to afternoon sessions.'],
      },
    };
    devices.ordinary.set(WORLD_KEY, JSON.stringify(old));
    devices.ordinary.set(MEMORY_KEY, JSON.stringify([]));

    const { bundle } = await loadWorld();

    expect(bundle?.world.profile.reading?.constraints).toEqual(['Works until six.']);
    expect(bundle?.world.profile.reading?.works).toEqual(['Evening walks.']);
    expect(bundle?.world.profile.reading?.fails).toEqual(['Early mornings.']);
    expect(bundle?.world.profile.reading?.avoid).toEqual(['Anything before seven.']);
    expect(bundle?.world.profile.reading?.observations).toEqual([
      'Responds better to afternoon sessions.',
    ]);
    // The user's own words are where they were.
    expect(bundle?.world.profile.goals).toEqual(['Run a 5k']);
    expect(bundle?.world.profile.letter).toBe('I want to run again.');
  });

  it('starts fresh when the world cannot be read', async () => {
    // The save is there and it cannot be understood. The app starts fresh,
    // and it says so: a first run and a lost history are two different
    // things. The file is broken, so it may be replaced.
    devices.ordinary.set(WORLD_KEY, '{ this is not json');
    devices.ordinary.set(MEMORY_KEY, JSON.stringify([]));

    expect((await loadWorld()).status).toBe('corrupt');
  });

  it('keeps the file when the device will not answer', async () => {
    // The device refused the read. The file on the device may be perfectly
    // good, so the app must not write over it.
    devices.ordinaryReadBroken = true;

    expect((await loadWorld()).status).toBe('unreadable');
  });

  it('says when there was nothing to read', async () => {
    // A first run is not a lost history, and the row in Settings must not
    // say the save could not be read on a phone that has never been used.
    const result = await loadWorld();

    expect(result.status).toBe('empty');
    expect(result.bundle).toBeNull();
  });

  it('says when the world was read', async () => {
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    devices.ordinary.set(WORLD_KEY, JSON.stringify(world));

    const result = await loadWorld();

    expect(result.status).toBe('ok');
    expect(result.bundle?.world.economy.level).toBe(world.economy.level);
  });

  it('keeps the world when one field of it is broken', async () => {
    // One broken field is one broken field. A world whose stats came back
    // in the wrong shape used to cost the whole world: the levels, the
    // days and the money with it.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    world.economy.gold = 500;
    const broken = { ...world, stats: { not: 'a list' } } as unknown as typeof world;
    devices.ordinary.set(WORLD_KEY, JSON.stringify(broken));
    devices.ordinary.set(MEMORY_KEY, JSON.stringify([]));

    const { bundle } = await loadWorld();

    expect(bundle).not.toBeNull();
    expect(bundle?.world.economy.gold).toBe(500);
    expect(bundle?.world.stats).toEqual([]);
  });

  it('keeps the world when a day of it is broken', async () => {
    // A history that is not a list used to reach the code that reads the
    // days and crash there.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    const broken = { ...world, history: 'not a list' } as unknown as typeof world;
    devices.ordinary.set(WORLD_KEY, JSON.stringify(broken));

    const { bundle } = await loadWorld();

    expect(bundle).not.toBeNull();
    expect(bundle?.world.history).toEqual([]);
  });

  it('keeps the unlocks that were earned and never shown', async () => {
    // The window is a queue now. A world saved before the queue existed
    // carries one unlock, and it still has its moment waiting for it.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    const saved = {
      ...world,
      pendingUnlocks: [
        { kind: 'title', id: 't1', name: 'Dawn Runner', description: 'Ran before six.' },
        { kind: 'class', id: 'c1', name: 'Builder', description: 'Ships every week.' },
      ],
    };
    devices.ordinary.set(WORLD_KEY, JSON.stringify(saved));

    const { bundle } = await loadWorld();

    expect(bundle?.world.pendingUnlocks).toHaveLength(2);
    expect(bundle?.world.pendingUnlocks?.[1]?.kind).toBe('class');
  });

  it('reads the unlock of a world that was saved before the queue', async () => {
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    const saved = {
      ...world,
      pendingUnlock: { kind: 'title', id: 't1', name: 'Dawn Runner', description: 'Ran before six.' },
    };
    devices.ordinary.set(WORLD_KEY, JSON.stringify(saved));

    const { bundle } = await loadWorld();

    expect(bundle?.world.pendingUnlocks).toHaveLength(1);
    expect(bundle?.world.pendingUnlocks?.[0]?.name).toBe('Dawn Runner');
  });

  it('reads the title of a world that was saved before the window', async () => {
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    const saved = {
      ...world,
      pendingTitle: { id: 't1', name: 'Dawn Runner', description: 'Ran before six.', earnedAt: '2026-01-01' },
    };
    devices.ordinary.set(WORLD_KEY, JSON.stringify(saved));

    const { bundle } = await loadWorld();

    expect(bundle?.world.pendingUnlocks).toHaveLength(1);
    expect(bundle?.world.pendingUnlocks?.[0]?.kind).toBe('title');
  });

  it('renames the market effect that unlocks a dungeon', async () => {
    // The effect was called "unlock-chain" before the vocabulary of
    // plan.md 24 was applied to the code. A shelf saved under the old name
    // is renamed on the way in, so the world never holds an effect the code
    // cannot read.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    const saved = {
      ...world,
      marketStock: [
        {
          id: 'm1',
          name: 'Dungeon unlock',
          type: 'access-unlock',
          price: 100,
          currency: 'gold',
          description: 'Unlocks a dungeon.',
          effect: { type: 'unlock-chain', chainId: 'd1' },
        },
      ],
    };
    devices.ordinary.set(WORLD_KEY, JSON.stringify(saved));

    const { bundle } = await loadWorld();

    const effect = bundle?.world.marketStock[0]?.effect as
      | { type: string; dungeonId?: string; chainId?: string }
      | undefined;
    expect(effect?.type).toBe('unlock-dungeon');
    expect(effect?.dungeonId).toBe('d1');
    expect(effect?.chainId).toBeUndefined();
  });

  it('takes the planning flag out of a world that was saved with it', async () => {
    // "A call is in flight" is true only while this process is alive, so the
    // flag belongs to the app and not to the user's file. A world saved
    // before that still carries it, and it is dropped on the way in.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    const saved = { ...world, planning: true } as unknown as typeof world;
    devices.ordinary.set(WORLD_KEY, JSON.stringify(saved));

    const { bundle } = await loadWorld();

    expect(bundle).not.toBeNull();
    expect(Object.keys(bundle?.world ?? {})).not.toContain('planning');
  });

  it('keeps the token ledger of a world that was saved with it', async () => {
    // The budget has to survive a restart. A ledger that forgets what it
    // spent when the app is closed is not a budget.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    const saved = {
      ...world,
      tokens: {
        date: '2026-01-01',
        month: '2026-01',
        dayTokens: 4200,
        monthTokens: 42_000,
        calls: 5,
      },
    };
    devices.ordinary.set(WORLD_KEY, JSON.stringify(saved));

    const { bundle } = await loadWorld();

    expect(bundle?.world.tokens?.dayTokens).toBe(4200);
    expect(bundle?.world.tokens?.monthTokens).toBe(42_000);
    expect(bundle?.world.tokens?.calls).toBe(5);
  });

  it('drops a token ledger that is not one', async () => {
    // A ledger without a day is not a ledger: the counters mean nothing
    // against a day they do not belong to.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    const saved = {
      ...world,
      tokens: { date: 'yesterday', month: '2026', dayTokens: 4200, monthTokens: 42_000, calls: 5 },
    };
    devices.ordinary.set(WORLD_KEY, JSON.stringify(saved));

    const { bundle } = await loadWorld();

    expect(bundle?.world.tokens).toBeUndefined();
  });

  it('repairs a world that is broken in a way no version wrote', async () => {
    // A purse that went negative, a card queued twice and a day record
    // keyed wrongly: the world is put back together when it is read, so a
    // half-written file costs the field and not the history.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    world.economy.gold = 500;
    const broken = {
      ...world,
      economy: { ...world.economy, gold: -20, xp: -5 },
      questionQueue: ['c1', 'c1'],
      days: { ...world.days, 'not-a-date': { date: 'not-a-date', state: 'active' } },
    } as unknown as typeof world;
    devices.ordinary.set(WORLD_KEY, JSON.stringify(broken));

    const { bundle } = await loadWorld();

    expect(bundle).not.toBeNull();
    expect(bundle?.world.economy.gold).toBe(0);
    expect(bundle?.world.economy.xp).toBe(0);
    expect(bundle?.world.questionQueue).toEqual(['c1']);
    expect(bundle?.world.days['not-a-date']).toBeUndefined();
  });

  it('repairs a day that was written before the need tags existed', async () => {
    // plan.md 10.4 — the review checks the balance of the needs, and a day
    // written before the tag existed cannot say which need it served.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    world.history = [
      {
        date: '2026-01-01',
        dayType: 'normal',
        focus: 'A day.',
        daysMissed: 0,
        quests: [
          {
            questId: 'q1',
            title: 'Morning run',
            state: 'completed',
            predicted: 0.8,
            actual: 1,
          },
        ],
        dungeons: [],
        rewards: { xp: 40, gold: 20, keys: 1 },
        penalties: { xp: 0, gold: 0, rankDrop: false },
      },
    ] as unknown as typeof world.history;
    devices.ordinary.set(WORLD_KEY, JSON.stringify(world));

    const { bundle } = await loadWorld();

    expect(bundle?.world.history[0]?.focusNeed).toBe('unstated');
    expect(bundle?.world.history[0]?.quests[0]?.needTag).toBe('unstated');
  });

  it('keeps a memory file whose body went missing', async () => {
    // A file without a body is an empty body. The file stays, so the map
    // still advertises it, and the migration gives it the sections the code
    // writes to.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    devices.ordinary.set(WORLD_KEY, JSON.stringify(world));
    devices.ordinary.set(
      MEMORY_KEY,
      JSON.stringify([{ path: 'user/profile.md', description: 'Who the user is' }]),
    );

    const { bundle } = await loadWorld();

    const profile = bundle?.memory.find((file) => file.path === 'user/profile.md');
    expect(profile?.body).toContain('## goals');
    expect(profile?.size).toBe(profile?.body.length);
  });

  it('drops a memory file without a path', async () => {
    // A file without a path is not a file. It is dropped, and the rest of
    // the memory is untouched.
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    devices.ordinary.set(WORLD_KEY, JSON.stringify(world));
    devices.ordinary.set(
      MEMORY_KEY,
      JSON.stringify([
        { description: 'No path', body: 'text' },
        { path: 'user/profile.md', description: 'Who the user is', body: '## goals\n' },
      ]),
    );

    const { bundle } = await loadWorld();

    expect(bundle?.memory.some((file) => file.description === 'No path')).toBe(false);
    expect(bundle?.memory.some((file) => file.path === 'user/profile.md')).toBe(true);
  });
});

describe('the digests on the device', () => {
  it('drops a day without a date', () => {
    expect(migrateDigest({ focus: 'A day.' })).toBeNull();
  });

  it('keeps what a day wrote and fills in what it did not', () => {
    const digest = migrateDigest({
      date: '2026-01-01',
      dayType: 'normal',
      focus: 'A day.',
      quests: [{ questId: 'q1', title: 'Run', state: 'completed', predicted: 0.8, actual: 1 }],
      dungeons: [{ dungeonId: 'd1', name: 'The Hall', state: 'cleared', floorsCleared: 2, floorsTotal: 2 }],
      rewards: { xp: 40, gold: 20, keys: 1 },
      penalties: { xp: 5, gold: 0, rankDrop: false },
    });
    expect(digest?.date).toBe('2026-01-01');
    expect(digest?.focus).toBe('A day.');
    expect(digest?.focusNeed).toBe('unstated');
    expect(digest?.quests[0]?.needTag).toBe('unstated');
    expect(digest?.quests[0]?.state).toBe('completed');
    expect(digest?.dungeons[0]?.theme).toBe('');
    expect(digest?.rewards.xp).toBe(40);
  });

  it('reads a day whose state is not a state the engine owns', () => {
    const digest = migrateDigest({
      date: '2026-01-01',
      quests: [{ questId: 'q1', title: 'Run', state: 'invented' }],
      dungeons: [{ dungeonId: 'd1', name: 'The Hall', state: 'invented' }],
    });
    // A state code does not own is not applied. A day that cannot be read
    // as "not done" is read as "not done".
    expect(digest?.quests[0]?.state).toBe('declined');
    expect(digest?.dungeons[0]?.state).toBe('collapsed');
  });

  it('drops one broken day and keeps the rest of the history', () => {
    const digests = migrateDigests([
      { date: '2026-01-01', focus: 'One.' },
      { focus: 'No date.' },
      { date: '2026-01-03', focus: 'Three.' },
    ]);
    expect(digests.map((digest) => digest.date)).toEqual(['2026-01-01', '2026-01-03']);
  });
});

describe('the write to the device', () => {
  beforeEach(() => {
    devices.ordinary.clear();
    devices.ordinaryBroken = false;
    devices.memoryBroken = false;
  });

  it('says when the device took the write', async () => {
    const ok = await saveWorld(createWorld(new Date(2026, 0, 1, 7, 0).getTime()), createMemoryFiles(0));
    expect(ok).toBe(true);
  });

  it('says when the device refused the write', async () => {
    // The app keeps running when the write fails, so the failure has to be
    // said somewhere the user looks. Nothing is being written down.
    devices.ordinaryBroken = true;
    const ok = await saveWorld(createWorld(new Date(2026, 0, 1, 7, 0).getTime()), createMemoryFiles(0));
    expect(ok).toBe(false);
  });

  it('keeps the world when the mirror would not go down', async () => {
    // The world is the truth and the memory is its mirror. A mirror the
    // device would not take must not cost the user the days they cleared.
    devices.memoryBroken = true;
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    const ok = await saveWorld(world, createMemoryFiles(0));
    expect(ok).toBe(false);
    // The world is down. The app says the save failed, but the days are
    // still there when the app opens again.
    const loaded = await loadWorld();
    expect(loaded.status).toBe('ok');
    expect(loaded.bundle?.world.economy.level).toBe(world.economy.level);
  });
});

describe('the provider settings on the device', () => {
  beforeEach(() => {
    devices.ordinary.clear();
    devices.ordinaryBroken = false;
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

  it('takes the old plain key out of the ordinary store', async () => {
    // An older version kept the key next to the endpoint, in plain text.
    // The secure store answers now, so the old copy is thrown away: a
    // credential the user believes is in the keystore must not still be
    // lying in the app's files.
    devices.ordinary.set(
      PROVIDER_KEY,
      JSON.stringify({
        baseUrl: 'https://api.example.com/v1',
        model: 'a-model',
        apiKey: 'sk-old',
      }),
    );
    devices.secure.set(API_KEY_NAME, 'sk-test');

    const settings = await loadProviderSettings();

    expect(settings.apiKey).toBe('sk-test');
    expect(devices.ordinary.get(PROVIDER_KEY)).not.toContain('sk-old');
    expect(devices.ordinary.get(PROVIDER_KEY)).toContain('a-model');
  });

  it('keeps the old plain key when the secure store cannot be read', async () => {
    // A device that cannot reach the keystore cannot hold the key either.
    // The old copy is the only one there is, and it is left alone.
    devices.ordinary.set(
      PROVIDER_KEY,
      JSON.stringify({
        baseUrl: 'https://api.example.com/v1',
        model: 'a-model',
        apiKey: 'sk-old',
      }),
    );
    devices.secureBroken = true;

    const settings = await loadProviderSettings();

    expect(settings.apiKey).toBe('sk-old');
    expect(devices.ordinary.get(PROVIDER_KEY)).toContain('sk-old');
  });

  it('says when the device took the key', async () => {
    const ok = await saveProviderSettings({
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'sk-test',
      model: 'a-model',
      maxTokens: 4096,
      temperature: 0.8,
    });
    expect(ok).toBe(true);
  });

  it('says when the device refused the key', async () => {
    // A key that was not written down is not a key, and the user has to
    // hear it from the screen that asked for it.
    devices.secureBroken = true;
    const ok = await saveProviderSettings({
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'sk-test',
      model: 'a-model',
      maxTokens: 4096,
      temperature: 0.8,
    });
    expect(ok).toBe(false);
  });
});
