/**
 * THE SYSTEM — the native bridge, checked from the outside.
 *
 * Source of truth: docs/plan.md 16.1 (Android only: Usage Access, the
 * interrupt overlay, Health Connect, battery optimisation, exact alarms) and
 * docs/design.md 15.4 (the interrupt takeover).
 *
 * The Kotlin has never been compiled on the machine it was written on, and
 * the CI is the only compiler there is. A rule the compiler would catch is
 * still a rule, and it can be held by a test that reads the source: a
 * `const val` initialised with a call, a Kotlin class's getter read as a
 * property, a manifest that hides the Health Connect provider — these are
 * things a test can see and a reader cannot.
 *
 * The plugin is run, not read: the manifest and the Gradle file it writes
 * are the build's own inputs, and the build has to be the same every time it
 * is run.
 */

import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);

const ROOT = process.cwd();
const NATIVE_DIR = join(ROOT, 'native', 'system-native');

const kotlinSources = readdirSync(NATIVE_DIR)
  .filter((name) => name.endsWith('.kt'))
  .map((name) => ({ name, text: readFileSync(join(NATIVE_DIR, name), 'utf8') }));

const moduleSource = kotlinSources.find((entry) => entry.name === 'SystemNativeModule.kt');
const overlaySource = kotlinSources.find((entry) => entry.name === 'InterruptOverlay.kt');

/**
 * The code, with the comments taken out.
 *
 * The rules are about what the bridge does, not about what the source says
 * about it. A comment that mentions a forbidden name is not a use of it.
 */
function code(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
}

describe('the native sources', () => {
  it('are there to check', () => {
    expect(kotlinSources.length).toBeGreaterThanOrEqual(3);
    expect(moduleSource).toBeDefined();
    expect(overlaySource).toBeDefined();
  });

  it('are balanced', () => {
    // No compiler here: a brace that does not close is a file the compiler
    // refuses before it says anything useful about the rest of it.
    for (const source of kotlinSources) {
      const stripped = code(source.text)
        .replace(/"""[\s\S]*?"""/g, ' ')
        .replace(/"(?:[^"\\\n]|\\.)*"/g, ' ')
        .replace(/'(?:[^'\\\n]|\\.)*'/g, ' ');
      let braces = 0;
      let parens = 0;
      let brackets = 0;
      for (const character of stripped) {
        if (character === '{') braces += 1;
        else if (character === '}') braces -= 1;
        else if (character === '(') parens += 1;
        else if (character === ')') parens -= 1;
        else if (character === '[') brackets += 1;
        else if (character === ']') brackets -= 1;
        if (braces < 0 || parens < 0 || brackets < 0) break;
      }
      expect({ file: source.name, braces, parens, brackets }).toEqual({
        file: source.name,
        braces: 0,
        parens: 0,
        brackets: 0,
      });
    }
  });
});

describe('rule one: a const val is a constant expression', () => {
  it('holds no constant that is initialised with a call', () => {
    // Kotlin only allows a constant expression in a `const val`: a literal,
    // another constant, or arithmetic on them. A method call is not one, and
    // `0xFF100D0C.toInt()` is a call — the colour literals are the reason
    // this rule exists.
    for (const source of kotlinSources) {
      const offenders = code(source.text).match(/const\s+val\s+\w+\s*=\s*[^=\n]*\(/g);
      expect(offenders ?? []).toEqual([]);
    }
  });

  it('keeps the palette in the overlay', () => {
    const text = overlaySource?.text ?? '';
    expect(text).toContain('COLOR_SPACE');
    expect(text).toContain('COLOR_EMBER');
    expect(text).toContain('COLOR_CLAY');
  });
});

describe('rule two: a Kotlin getter is not a property', () => {
  it('reads the activity through the context', () => {
    // The base class declares `getCurrentActivity()` in Kotlin, and a Kotlin
    // function is not a property: `currentActivity` does not resolve. The
    // context's own getter does, because that class is Java.
    for (const source of kotlinSources) {
      const offenders = code(source.text).match(/(^|[^.\w])currentActivity\b/g);
      expect(offenders ?? []).toEqual([]);
    }
  });
});

describe('rule three: the decision names the interrupt on the screen', () => {
  it('carries the id out of the overlay', () => {
    const text = moduleSource?.text ?? '';
    // The overlay is kept between interrupts, so the callback cannot close
    // over the payload it was built with: the id has to travel with the
    // decision.
    expect(text).toMatch(/InterruptOverlay\(reactContext\)\s*\{\s*id,\s*decision\s*->/);
    expect(text).toContain('emitDecision(id, decision)');
    expect(text).not.toContain('emitDecision(data.id');
  });

  it('takes the id from the payload it is showing', () => {
    const text = overlaySource?.text ?? '';
    expect(text).toMatch(/currentId\s*=\s*payload\.id/);
    expect(text).toMatch(/onDecision\(id,\s*decision\)/);
  });
});

describe('rule four: the takeover is the whole screen', () => {
  it('paints the field on the window, not on the content', () => {
    const text = overlaySource?.text ?? '';
    const root = text.indexOf('return FrameLayout(context).apply {');
    const field = text.indexOf('setBackgroundColor(COLOR_SPACE)');
    expect(root).toBeGreaterThan(-1);
    expect(field).toBeGreaterThan(root);
  });

  it('marks the stakes as a loss', () => {
    // design.md 4.2 — clay is the only colour that means a loss. The stakes
    // under Decline are a loss, and the reward under Accept is not.
    const text = overlaySource?.text ?? '';
    expect(text).toMatch(/val stakes = line\([^)]*COLOR_CLAY/);
    expect(text).toMatch(/val reward = line\([^)]*COLOR_EMBER/);
  });
});

describe('rule five: the bridge reads the window it was given', () => {
  it('does not widen a window that is too short', () => {
    const text = moduleSource?.text ?? '';
    expect(text).not.toContain('coerceAtLeast(windowStart.toLong() + 60_000L)');
    expect(text).not.toContain('coerceAtLeast(startMillis + 60_000L)');
  });
});

describe('rule six: usage access is the user’s grant', () => {
  it('reads only the mode the device records as allowed', () => {
    // MODE_DEFAULT is the mode the device keeps when the user has not made
    // a decision. Reading it as a grant is how the app tells the user it
    // can see their day on a device where it cannot.
    const text = moduleSource?.text ?? '';
    expect(text).toContain('mode == AppOpsManager.MODE_ALLOWED');
    expect(text).not.toContain('AppOpsManager.MODE_DEFAULT');
  });
});

describe('rule seven: the plugin asks for what the bridge needs', () => {
  /**
   * The document Expo hands the mod.
   *
   * The manifest is one child of the document — `{ manifest: { … } }` — and
   * a test that pretends the document *is* the manifest passes while the
   * real build writes the permissions outside the `<manifest>` element, where
   * the android namespace is not in scope and the merger refuses to parse
   * the file. The shape here is the shape the build gets.
   */
  const DOCUMENT = () => ({
    manifest: {
      $: {
        'xmlns:android': 'http://schemas.android.com/apk/res/android',
        'xmlns:tools': 'http://schemas.android.com/tools',
      },
      'uses-permission': [] as { $?: { 'android:name'?: string } }[],
    },
  });

  it('makes the Health Connect provider visible', async () => {
    const plugin = require('../plugins/withSystemNative.js') as (
      config: Record<string, unknown>,
    ) => {
      mods: {
        android: {
          manifest: (config: {
            modResults: Record<string, unknown>;
            modRequest: Record<string, unknown>;
          }) => Promise<{ modResults: Record<string, unknown> }>;
          appBuildGradle: (config: {
            modResults: { contents: string; language: string };
            modRequest: Record<string, unknown>;
          }) => Promise<{ modResults: { contents: string } }>;
        };
      };
    };

    const config = plugin({ name: 'The System', slug: 'the-system' });
    const document = await config.mods.android.manifest({
      modResults: DOCUMENT(),
      modRequest: { platformProjectRoot: '/tmp/the-system', projectRoot: '/tmp/the-system' },
    });

    const manifest = document.modResults.manifest as {
      'uses-permission': { $?: { 'android:name'?: string } }[];
      queries?: { package?: { $?: { 'android:name'?: string } }[] }[];
    };

    const queries = manifest.queries ?? [];
    const names = queries.flatMap((entry) =>
      (entry.package ?? []).map((pkg) => pkg.$?.['android:name']),
    );
    expect(names).toContain('com.google.android.apps.healthdata');

    // The permissions the bridge needs are there too.
    const permissions = manifest['uses-permission'].map((entry) => entry.$?.['android:name']);
    expect(permissions).toContain('android.permission.PACKAGE_USAGE_STATS');
    expect(permissions).toContain('android.permission.health.READ_STEPS');
    expect(permissions).toContain('android.permission.health.READ_SLEEP');
  });

  it('writes inside the manifest and not beside it', async () => {
    // The bug that stopped the build: a permission written to the document
    // lands outside the `<manifest>` element, and the manifest merger cannot
    // parse the file. The android namespace is declared on the manifest, so
    // an `android:` attribute outside it is a prefix that is not bound.
    const plugin = require('../plugins/withSystemNative.js') as (
      config: Record<string, unknown>,
    ) => {
      mods: {
        android: {
          manifest: (config: {
            modResults: Record<string, unknown>;
            modRequest: Record<string, unknown>;
          }) => Promise<{ modResults: Record<string, unknown> }>;
        };
      };
    };

    const config = plugin({ name: 'The System', slug: 'the-system' });
    const document = await config.mods.android.manifest({
      modResults: DOCUMENT(),
      modRequest: { platformProjectRoot: '/tmp/the-system', projectRoot: '/tmp/the-system' },
    });

    // Nothing was added to the document itself.
    expect(document.modResults['uses-permission']).toBeUndefined();
    expect(document.modResults.queries).toBeUndefined();

    // Everything is inside the manifest.
    const manifest = document.modResults.manifest as Record<string, unknown>;
    expect(manifest['uses-permission']).toBeDefined();
    expect(manifest.queries).toBeDefined();
  });

  it('is the same every time it is run', async () => {
    const plugin = require('../plugins/withSystemNative.js') as (
      config: Record<string, unknown>,
    ) => {
      mods: {
        android: {
          manifest: (config: {
            modResults: Record<string, unknown>;
            modRequest: Record<string, unknown>;
          }) => Promise<{ modResults: Record<string, unknown> }>;
        };
      };
    };

    const config = plugin({ name: 'The System', slug: 'the-system' });
    const first = await config.mods.android.manifest({
      modResults: DOCUMENT(),
      modRequest: { platformProjectRoot: '/tmp/the-system', projectRoot: '/tmp/the-system' },
    });
    const second = await config.mods.android.manifest({
      modResults: first.modResults,
      modRequest: { platformRegisterRoot: '/tmp/the-system', projectRoot: '/tmp/the-system' },
    });

    expect(second.modResults.manifest).toEqual(first.modResults.manifest);
  });

  it('pins the coroutines the bridge calls', async () => {
    const plugin = require('../plugins/withSystemNative.js') as (
      config: Record<string, unknown>,
    ) => {
      mods: {
        android: {
          appBuildGradle: (config: {
            modResults: { contents: string; language: string };
            modRequest: Record<string, unknown>;
          }) => Promise<{ modResults: { contents: string } }>;
        };
      };
    };

    const config = plugin({ name: 'The System', slug: 'the-system' });
    const gradle = await config.mods.android.appBuildGradle({
      modResults: {
        language: 'groovy',
        contents: [
          'dependencies {',
          '    packagingOptions {',
          '    signingConfigs {',
          '        debug {',
          '    buildTypes {',
          '        release {',
          '            signingConfig signingConfigs.debug',
          '            def enableShrinkResources',
          '        }',
          '    }',
          '    // extraPackagerArgs = []',
          '}',
        ].join('\n'),
      },
      modRequest: { platformProjectRoot: '/tmp/the-system', projectRoot: '/tmp/the-system' },
    });

    const contents = gradle.modResults.contents;
    expect(contents).toContain('androidx.health.connect:connect-client');
    expect(contents).toContain('androidx.activity:activity');
    // The bridge calls runBlocking, and a transitive dependency is not on the
    // compile classpath of the code that calls it.
    expect(contents).toContain('kotlinx-coroutines-android');
    // Nothing is minified.
    expect(contents).not.toMatch(/^\s*extraPackagerArgs\s*=/m);
  });
});

/**
 * The workshop build.
 *
 * The dev build is the Expo development build: the launcher and the dev
 * menu, and the JavaScript served from the computer. It is a different app
 * from the one the user lives in, so it must not be able to replace it —
 * and it must not be able to write over the history the release app has.
 * The suffix gives it its own id, its own data and its own permissions, so
 * the two sit on the phone side by side.
 */
describe('rule nine: the workshop build is another app', () => {
  const plugin = require('../plugins/withSystemNative.js') as (
    config: Record<string, unknown>,
  ) => {
    mods: {
      android: {
        appBuildGradle: (config: {
          modResults: { contents: string; language: string };
          modRequest: Record<string, unknown>;
        }) => Promise<{ modResults: { contents: string } }>;
        dangerous: (
          config: {
            modResults: unknown;
            modRequest: { platformProjectRoot: string; projectRoot: string };
          },
        ) => Promise<unknown>;
      };
    };
  };

  const GRADLE = [
    'dependencies {',
    '    packagingOptions {',
    '    signingConfigs {',
    '        debug {',
    '    buildTypes {',
    '        debug {',
    '            signingConfig signingConfigs.debug',
    '        }',
    '        release {',
    '            signingConfig signingConfigs.debug',
    '            def enableShrinkResources',
    '        }',
    '    }',
    '}',
  ].join('\n');

  it('has its own id', async () => {
    const config = plugin({ name: 'The System', slug: 'the-system' });
    const gradle = await config.mods.android.appBuildGradle({
      modResults: { language: 'groovy', contents: GRADLE },
      modRequest: { platformProjectRoot: '/tmp/the-system', projectRoot: '/tmp/the-system' },
    });

    expect(gradle.modResults.contents).toContain('applicationIdSuffix ".dev"');
  });

  it('keeps its own id off the release build', async () => {
    // The suffix is in the debug variant only. The release app keeps the id
    // the user knows, and the release app is the one that holds the history.
    const config = plugin({ name: 'The System', slug: 'the-system' });
    const gradle = await config.mods.android.appBuildGradle({
      modResults: { language: 'groovy', contents: GRADLE },
      modRequest: { platformProjectRoot: '/tmp/the-system', projectRoot: '/tmp/the-system' },
    });

    const contents = gradle.modResults.contents;
    const buildTypes = contents.slice(contents.indexOf('buildTypes {'));
    const debugBlock = buildTypes.slice(0, buildTypes.indexOf('release {'));
    const releaseBlock = buildTypes.slice(buildTypes.indexOf('release {'));
    expect(debugBlock).toContain('applicationIdSuffix ".dev"');
    expect(releaseBlock).not.toContain('applicationIdSuffix');
  });

  it('says which app it is on the phone', async () => {
    // Two icons with the same name are how the wrong one gets opened, and
    // the dev build without Metro is an app that sits on the splash screen.
    const root = mkdtempSync(join(tmpdir(), 'the-system-dev-'));
    try {
      const config = plugin({ name: 'The System', slug: 'the-system' });
      await config.mods.android.dangerous({
        modResults: null,
        modRequest: { platformProjectRoot: root, projectRoot: root },
      });

      const strings = readFileSync(
        join(root, 'app', 'src', 'debug', 'res', 'values', 'strings.xml'),
        'utf8',
      );
      expect(strings).toContain('The System (dev)');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('is an Expo development build', () => {
    // The launcher is what makes a dev build a dev build: it opens the
    // project and serves the JavaScript from the computer.
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.['expo-dev-client']).toBeDefined();
  });
});

/**
 * The build the owner installs.
 *
 * The workflow hands out an APK and nothing else — no bundle, no `.aab`.
 * The default is the release APK: the whole app is inside it and it needs
 * no computer. The debug APK is the workshop build, and installed on its own
 * it sits on the splash screen waiting for Metro.
 */
describe('rule ten: the build hands out the APK the owner installs', () => {
  const workflow = readFileSync(join(ROOT, '.github', 'workflows', 'android-apk.yml'), 'utf8');

  it('builds an APK and nothing else', () => {
    expect(workflow).toContain('assembleRelease');
    expect(workflow).toContain('assembleDebug');
    // No app bundle, no iOS build, no cloud build.
    expect(workflow).not.toContain('bundleRelease');
    expect(workflow).not.toContain('assembleIos');
    expect(workflow).not.toContain('eas build');
  });

  it('defaults to the release APK', () => {
    expect(workflow).toMatch(/default:\s*release/);
  });

  it('runs only when it is asked for', () => {
    expect(workflow).toContain('workflow_dispatch');
    expect(workflow).not.toMatch(/^\s*push:/m);
    expect(workflow).not.toMatch(/^\s*pull_request:/m);
  });
});

describe('rule eight: the release build', () => {
  const appJson = JSON.parse(
    readFileSync(join(ROOT, 'app.json'), 'utf8'),
  ) as {
    expo: {
      plugins: (string | [string, Record<string, unknown>])[];
    };
  };

  const pluginSource = readFileSync(
    join(ROOT, 'plugins', 'withSystemNative.js'),
    'utf8',
  );

  const buildProperties = appJson.expo.plugins.find(
    (entry): entry is [string, Record<string, unknown>] =>
      Array.isArray(entry) && entry[0] === 'expo-build-properties',
  )?.[1] as { android?: Record<string, unknown> } | undefined;

  it('is arm64 only', () => {
    // The app is Android only and runs on the phones people carry. Four
    // architectures is four times the native build for one device.
    expect(buildProperties?.android?.buildArchs).toEqual(['arm64-v8a']);
  });

  it('is not minified', () => {
    // The owner looked at the gain and decided there was not one worth the
    // risk. R8 is off, the resource shrinker is off, and the JavaScript
    // bundle is left as the bundler writes it.
    expect(buildProperties?.android?.enableMinifyInReleaseBuilds).toBe(false);
  });

  it('has one owner for the minifier', () => {
    // The plugin wrote the same Gradle property once, and the last writer
    // won: the configuration said one thing and the build did another.
    expect(pluginSource).not.toContain('enableMinifyInReleaseBuilds');
    expect(pluginSource).not.toContain('enableShrinkResourcesInReleaseBuilds');
  });

  it('does not minify anything', () => {
    // No R8, no resource shrinking, no bundle minifier. Nothing in the
    // plugin renames a class, strips a class or rewrites the bundle.
    expect(pluginSource).not.toContain('-dontobfuscate');
    expect(pluginSource).not.toContain('proguard');
    expect(pluginSource).not.toContain('extraPackagerArgs');
  });
});
