/**
 * THE SYSTEM — what the app knows before it opens.
 *
 * Source of truth: docs/plan.md 16.1 (the app is offline-first: the world
 * and the memory are stored on the device and the stored plan runs without a
 * model call) and docs/design.md 15.11 (the Space never shows a state the
 * app did not read).
 *
 * The world is the user's history. A screen that draws before the world has
 * been read draws a state that was never true: an empty shelf, a level of
 * one, a line that says nothing is scheduled. The app is held on the splash
 * until the read ends, and these are the questions about what the read means
 * and what the app may do with it.
 *
 * The rules live in `src/domain/hydration.ts` so they can be asked about.
 * The rest of this file reads the sources, because a splash that is held for
 * the fonts and not for the world is invisible to every other kind of test.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  missingWorldLine,
  storageNote,
  storageWord,
  worldIsPresent,
  type WorldReadStatus,
} from '../src/domain/hydration';
import { spaceView } from '../src/domain/selectors';
import { createWorld } from '../src/engine/world';

const ROOT = process.cwd();

function sourceOf(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8');
}

const ALL: WorldReadStatus[] = ['loading', 'ok', 'empty', 'corrupt', 'unreadable', 'timeout'];

describe('the world the app opens on', () => {
  it('is the user’s world after a read, a first run and a broken file', () => {
    // A first run has an empty world and it is the user's world: there is
    // nothing to lose. A broken file has an empty world and it is the user's
    // world too: nothing in the file could be kept.
    expect(worldIsPresent('ok')).toBe(true);
    expect(worldIsPresent('empty')).toBe(true);
    expect(worldIsPresent('corrupt')).toBe(true);
  });

  it('is not the user’s world when the device would not answer', () => {
    // The file on the device may be perfectly good. The app is running on
    // nothing, and the day machinery waits.
    expect(worldIsPresent('unreadable')).toBe(false);
    expect(worldIsPresent('timeout')).toBe(false);
    expect(worldIsPresent('loading')).toBe(false);
  });

  it('says so on the Space when the world is not there', () => {
    expect(missingWorldLine('timeout')).toBe('The app could not read its save.');
    expect(missingWorldLine('unreadable')).toBe('The app could not read its save.');
  });

  it('says nothing when the world is there', () => {
    // A world the app has is not a story the Space has to tell about itself.
    expect(missingWorldLine('ok')).toBeUndefined();
    expect(missingWorldLine('empty')).toBeUndefined();
    expect(missingWorldLine('corrupt')).toBeUndefined();
    expect(missingWorldLine('loading')).toBeUndefined();
  });
});

describe('the Space when the world is not there', () => {
  const state = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
  const now = new Date(2026, 0, 1, 9, 0).getTime();

  it('does not say nothing is scheduled', () => {
    // "Nothing scheduled." is a lie when the app simply cannot see the day:
    // the day is scheduled, the app did not read it.
    const view = spaceView(state, now, 'timeout');

    expect(view.line).toBe('The app could not read its save.');
    expect(view.line).not.toBe('Nothing scheduled.');
  });

  it('offers the one thing that can be done about it', () => {
    const view = spaceView(state, now, 'unreadable');

    expect(view.action).toBe('reload');
    expect(view.actionLabel).toBe('Try again');
  });

  it('says nothing about the world when there is one', () => {
    const view = spaceView(state, now, 'ok');

    expect(view.action).not.toBe('reload');
    expect(view.line).not.toContain('could not read');
  });
});

describe('the storage row in Settings', () => {
  it('says it is saving when it is', () => {
    expect(storageWord('ok', false)).toBe('Saving');
    expect(storageWord('empty', false)).toBe('Saving');
    expect(storageWord('corrupt', false)).toBe('Saving');
  });

  it('says it is not saving when it is not', () => {
    // A row that says "Saving" when nothing is being saved is a promise the
    // app cannot keep.
    expect(storageWord('timeout', false)).toBe('Not saving');
    expect(storageWord('unreadable', false)).toBe('Not saving');
    expect(storageWord('ok', true)).toBe('Not saving');
  });

  it('says why the save was lost', () => {
    expect(storageNote('corrupt', false)).toContain('started fresh');
    expect(storageNote('timeout', false)).toContain('could not read');
    expect(storageNote('ok', true)).toContain('refused');
    expect(storageNote('ok', false)).toBeUndefined();
  });
});

describe('the app opens on the world that is on the device', () => {
  it('holds the splash until the world has been read', () => {
    // The splash was held for the fonts. A screen that renders before the
    // world is read shows "Nothing scheduled." and an empty shelf, and then
    // the real world arrives under the user's eyes.
    const layout = sourceOf('app/_layout.tsx');

    expect(layout).toContain('onWorldReady');
    expect(layout).toContain('const ready = fontsReady && worldReady;');
    // The stack is not drawn until both are ready.
    expect(layout).toMatch(/\{ready \? \(\s*<Stack/);
  });

  it('tells the store when the world is there', () => {
    const layout = sourceOf('app/_layout.tsx');
    const store = sourceOf('src/state/store.tsx');

    expect(layout).toContain('<StoreProvider onWorldReady={onWorldReady}>');
    expect(store).toContain('onWorldReadyRef.current?.();');
  });

  it('refuses a write before the world has been read', () => {
    // A write against the empty world is thrown away when the real one
    // lands, and it would be written over the user's history.
    const store = sourceOf('src/state/store.tsx');

    expect(store).toMatch(/const update = useCallback[\s\S]{0,400}if \(!hydrated\.current\) return;/);
    expect(store).toMatch(/const commit = useCallback[\s\S]{0,200}if \(!hydrated\.current\) return false;/);
  });

  it('does not write over a world it could not read', () => {
    // The save only runs when the world in memory is the user's.
    const store = sourceOf('src/state/store.tsx');

    expect(store).toMatch(/useEffect\(\(\) => \{\s*if \(!ready\) return;\s*const handle = setTimeout/);
    expect(store).toContain('hydrated.current = worldIsPresent(result.status);');
  });

  it('asks the device again when it did not answer', () => {
    const store = sourceOf('src/state/store.tsx');
    const reload = store.slice(store.indexOf('reloadWorld: async () => {'));

    expect(reload).toContain('const result = await loadWorld();');
    expect(reload).toContain('hydrated.current = true;');
    expect(reload).toContain('setReady(true);');
  });
});

describe('the dock', () => {
  it('is not drawn when the world is not there', () => {
    // The dock is the way to the other screens. An empty shelf, a level of
    // one and a day that was never planned are all lies, and a door to them
    // is a door to a lie.
    const shell = sourceOf('src/components/Shell.tsx');

    expect(shell).toContain('const { ready } = useStore();');
    expect(shell).toContain('if (!ready) return null;');
  });
});

describe('the first run', () => {
  it('opens on the Awakening and not on the Space', () => {
    // The Space is the home of a user the System knows. A fresh install
    // knows nothing yet, and the frame that says "Nothing scheduled." is a
    // line about a day that does not exist.
    const space = sourceOf('app/index.tsx');

    expect(space).toContain('<Redirect href="/awakening" />');
    expect(space).not.toMatch(/router\.replace\('\/awakening'\)/);
  });

  it('is not a first run when the world could not be read', () => {
    // The app knows nothing about the user because it could not read
    // anything, and the Awakening would ask the user to say it all again.
    const space = sourceOf('app/index.tsx');

    expect(space).toContain('const firstRun = ready && firstRunGoesToAwakening(state);');
  });
});

describe('the read of the world', () => {
  it('is bounded', () => {
    // A device that never answers must not keep the app on the splash for
    // ever.
    const persistence = sourceOf('src/state/persistence.ts');

    expect(persistence).toContain('LOAD_DEADLINE_MS');
    expect(persistence).toMatch(/withDeadline<LoadResult>\(readWorld\(\), LOAD_DEADLINE_MS/);
  });

  it('is separate from the read of the provider settings', () => {
    // The provider settings live in the keystore, which is slower than the
    // ordinary store and is not needed to open the app.
    const store = sourceOf('src/state/store.tsx');

    expect(store).not.toMatch(/Promise\.all\(\[loadWorld\(\), loadProviderSettings\(\)\]\)/);
    expect(store).toContain('loadProviderSettings().then');
  });

  it('keeps the planner settings behind their own flag', () => {
    // A Save pressed before the settings were read would write an empty key
    // over a real one.
    const store = sourceOf('src/state/store.tsx');

    expect(store).toContain('providerRead: boolean;');
    expect(store).toContain('setProviderRead(true);');
  });
});

describe('the statuses', () => {
  it('are all named', () => {
    // A status that is not in the list is a status the app does not know
    // what to do with.
    for (const status of ALL) {
      expect(typeof worldIsPresent(status)).toBe('boolean');
    }
  });
});
