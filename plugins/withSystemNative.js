const fs = require('fs');
const path = require('path');

const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withMainApplication,
} = require('expo/config-plugins');

/**
 * THE SYSTEM — native wiring.
 *
 * The app needs three things that Expo does not provide out of the box:
 *
 *   1. the Usage Access permission, so the System can see which apps hold
 *      the user's attention (docs/plan.md 16.1),
 *   2. the Health Connect read permissions for steps and sleep,
 *   3. the Health Connect client library and the AndroidX activity library
 *      that its permission contract lives in.
 *
 * The native bridge itself lives in native/system-native/. It is copied into
 * the generated Android project by this plugin, because `expo prebuild` wipes
 * the android directory when the configuration changes.
 *
 * This plugin keeps `expo prebuild` idempotent: running it again produces
 * the same native project.
 */

const SOURCE_DIR = path.join(__dirname, '..', 'native', 'system-native');

const PERMISSIONS = [
  'android.permission.PACKAGE_USAGE_STATS',
  'android.permission.health.READ_STEPS',
  'android.permission.health.READ_SLEEP',
];

const GRADLE_DEPENDENCIES = [
  'androidx.health.connect:connect-client:1.1.0',
  'androidx.activity:activity:1.9.3',
  // The bridge calls runBlocking, and the Health Connect client only brings
  // the coroutines in through the app's own dependencies. A library's
  // transitive dependency is not on the compile classpath of the code that
  // calls it, so the one the bridge uses is named here.
  'org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2',
];

/**
 * The Health Connect provider.
 *
 * On Android 14 and later Health Connect is an app, and package visibility
 * filtering hides it from an app that has not asked for it by name. Without
 * this the client reports "not available" on most modern phones, and the
 * health signal quietly never works.
 */
const HEALTH_CONNECT_PACKAGE = 'com.google.android.apps.healthdata';

/**
 * The manifest edits, as a pure function of the manifest element.
 *
 * The manifest mod hands over the whole document — `{ manifest: { … } }` —
 * and the manifest is one child of it. A permission written to the document
 * instead of to the manifest lands *outside* the `<manifest>` element, where
 * the `android` namespace is not in scope: the merger then refuses to parse
 * the file, and the build stops before a line of Kotlin is compiled.
 *
 * The function is exported so a test can ask where the permissions went.
 */
function applyManifest(manifest) {
  const existing = new Set(
    (manifest['uses-permission'] || []).map((entry) => entry.$ && entry.$['android:name']),
  );
  const list = manifest['uses-permission'] || [];
  for (const name of PERMISSIONS) {
    if (existing.has(name)) continue;
    list.push({
      $: {
        'android:name': name,
        'tools:ignore': 'ProtectedPermissions',
      },
    });
  }
  manifest['uses-permission'] = list;

  // The Health Connect provider has to be visible to the app. The package
  // goes into the `<queries>` the manifest already has, so there is one
  // `<queries>` element and not two.
  const queries = manifest.queries || [];
  const holder = queries[0] || {};
  const packages = holder.package || [];
  const visible = packages.some(
    (pkg) => pkg.$ && pkg.$['android:name'] === HEALTH_CONNECT_PACKAGE,
  );
  if (!visible) {
    packages.push({ $: { 'android:name': HEALTH_CONNECT_PACKAGE } });
  }
  holder.package = packages;
  queries[0] = holder;
  manifest.queries = queries;

  return manifest;
}

const withSystemNative = (config) => {
  config = withAndroidManifest(config, (cfg) => {
    const root = cfg.modResults;
    if (!root || !root.manifest) return cfg;
    applyManifest(root.manifest);
    return cfg;
  });

  config = withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') return cfg;
    let contents = cfg.modResults.contents;

    if (!contents.includes('connect-client')) {
      const lines = GRADLE_DEPENDENCIES.map(
        (dependency) => `    implementation("${dependency}")`,
      ).join('\n');
      contents = contents.replace(
        'dependencies {',
        `dependencies {\n    // Health Connect. docs/plan.md 16.1 — steps and sleep verify quests.\n${lines}`,
      );
    }

    // The JavaScript bundle is minified in the release build.
    //
    // React Native asks the bundler not to minify when Hermes is on, and
    // Hermes' own bytecode is compact — but the bundle is the app's own
    // source, and minifying it before Hermes compiles it is a plain size
    // win with no risk to it. The source map is still written, so a stack
    // trace from a release build still reads.
    if (!/^\s*extraPackagerArgs\s*=/m.test(contents)) {
      contents = contents.replace(
        '    // extraPackagerArgs = []',
        '    extraPackagerArgs = ["--minify", "true"]',
      );
    }

    // The release build must not fail on lint: the Usage Access permission is
    // a special permission that the lint checks do not understand.
    if (!contents.includes('checkReleaseBuilds')) {
      contents = contents.replace(
        '    packagingOptions {',
        '    lint {\n        checkReleaseBuilds false\n    }\n    packagingOptions {',
      );
    }

    // Release signing. The keystore is supplied by the CI through Gradle
    // properties. Without them the release build falls back to the debug key
    // so that the pipeline always produces an installable APK.
    if (!contents.includes('THE_SYSTEM_STORE_FILE')) {
      contents = contents.replace(
        '    signingConfigs {\n        debug {',
        `    signingConfigs {
        release {
            if (project.hasProperty('THE_SYSTEM_STORE_FILE')) {
                storeFile file(THE_SYSTEM_STORE_FILE)
                storePassword THE_SYSTEM_STORE_PASSWORD
                keyAlias THE_SYSTEM_STORE_ALIAS
                keyPassword THE_SYSTEM_KEY_PASSWORD
            }
        }
        debug {`,
      );
      contents = contents.replace(
        '            signingConfig signingConfigs.debug\n            def enableShrinkResources',
        "            signingConfig project.hasProperty('THE_SYSTEM_STORE_FILE') ? signingConfigs.release : signingConfigs.debug\n            def enableShrinkResources",
      );
    }

    cfg.modResults.contents = contents;
    return cfg;
  });

  // The minifier and the resource shrinker are not set here.
  //
  // They were, and they were set to false: this plugin wrote the Gradle
  // property and `expo-build-properties` wrote the same one, and the last
  // writer won. Two owners for one setting is how a build ends up doing the
  // opposite of what the configuration says. The setting has one home now —
  // `expo-build-properties` in app.json — and this plugin keeps its hands
  // off it.

  config = withMainApplication(config, (cfg) => {
    if (cfg.modResults.language !== 'kt') return cfg;
    const marker = 'PackageList(this).packages.apply {';
    if (cfg.modResults.contents.includes('SystemNativePackage()')) return cfg;
    cfg.modResults.contents = cfg.modResults.contents.replace(
      marker,
      `${marker}\n          // Added by plugins/withSystemNative.js\n          add(SystemNativePackage())`,
    );
    return cfg;
  });

  // The native bridge is copied into the generated project. The sources live
  // outside android/ because prebuild clears that directory when the
  // configuration changes.
  config = withDangerousMod(config, [
    'android',
    (cfg) => {
      const target = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'thesystem',
        'app',
      );
      fs.mkdirSync(target, { recursive: true });
      for (const file of fs.readdirSync(SOURCE_DIR)) {
        if (!file.endsWith('.kt')) continue;
        fs.copyFileSync(path.join(SOURCE_DIR, file), path.join(target, file));
      }
      writeProguardRules(cfg.modRequest.platformProjectRoot);
      return cfg;
    },
  ]);

  return config;
};

/**
 * The keep rules for the bridge.
 *
 * The release build is minified, and R8 renames what it cannot see. The
 * module's class name is written into the module registry as a string, so a
 * renamed class is a module the registry cannot find, and the bridge is
 * silently absent from the app.
 *
 * The names are kept, but the code is still minified: R8 removes everything
 * the app does not use, which is where the size is, and it leaves every name
 * alone. A rename is the only half of minification that can break a
 * function without an error, and the bridge is three files whose absence
 * nobody would notice until the interrupt stopped arriving.
 */
const PROGUARD_RULES = `
# The names are not changed. R8 still removes the code the app does not use,
# which is the size; a renamed class is a bridge the module registry cannot
# find, and that failure is silent.
-dontobfuscate

# The System's bridge. The module's class name is written into the module
# registry as a string, so R8 must not rename it, and its methods are called
# from JavaScript by name.
-keep class com.thesystem.app.SystemNativeModule { *; }
-keep class com.thesystem.app.SystemNativePackage { *; }
`;

/**
 * Add the keep rules to the generated ProGuard file.
 *
 * The file belongs to the template, so the rules are appended once and the
 * marker tells the next prebuild that they are already there.
 */
function writeProguardRules(platformProjectRoot) {
  const file = path.join(platformProjectRoot, 'app', 'proguard-rules.pro');
  if (!fs.existsSync(file)) return;
  const contents = fs.readFileSync(file, 'utf8');
  if (contents.includes('-dontobfuscate')) return;
  fs.writeFileSync(file, `${contents.trimEnd()}\n${PROGUARD_RULES}`);
}

module.exports = withSystemNative;
module.exports.applyManifest = applyManifest;
