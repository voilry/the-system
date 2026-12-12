# The Android build: current state and open issues

A working record of the APK pipeline: what was built, what broke, what is
still unknown, and what to do next. The app code itself is healthy — this
file is only about turning the source into an installable APK.

**Repository:** `https://github.com/voilry/the-system` (branch `main`)
**Pipeline:** `.github/workflows/android-apk.yml`
**Source of truth for behaviour:** `docs/plan.md` — **for the look:** `docs/design.md`

---

## 1. How the build works

There is no EAS and no cloud build. The APK is built by GitHub Actions on an
Ubuntu runner, in two jobs:

1. **`checks`** — `npm ci`, `npm run typecheck`, `npm test`. Pure TypeScript.
2. **`apk`** — `npm ci`, `npx expo prebuild --platform android --no-install`,
   then `cd android && ./gradlew assembleDebug` and `assembleRelease`. The
   debug and release APKs are uploaded as artifacts.

**The build is manual.** The workflow triggers on `workflow_dispatch` only:
nothing is built by a push or a pull request, and a runner is spent only
when someone asks for an APK from the Actions page. The dispatch takes a
`target` input:

| `target` | What it builds | When |
|---|---|---|
| `release` (default) | `assembleRelease` only | **The one to install.** The whole app is inside the APK — the JavaScript is bundled and compiled to Hermes bytecode — so it runs on the phone with no computer and no Metro. |
| `debug` | `assembleDebug` only | The workshop build: it carries **no JavaScript** and loads the code from Metro on the machine while you work. Installed on its own, it sits on the splash screen forever. |
| `both` | Both, and both artifacts | The two in one run. |

There is no bundle in this workflow: the output is always an APK. No `.aab`,
no iOS, no EAS, no cloud build.

**The two builds are two apps.** The debug build is `com.thesystem.app.dev`
and is called "The System (dev)" on the phone; the release build is
`com.thesystem.app` and is called "The System". They install side by side
and keep their own data, so a test build never touches the history of the
app the owner lives in.

**A permission granted to one is not granted to the other.** The overlay and
the Usage Access grant belong to the app that asks for them, so the
workshop build has to be given the overlay in the system settings on its
own. That is the price of the two apps living side by side, and it is the
right way round: the app the owner lives in keeps the permission it was
given, and a test build cannot take it away.

The `checks` job runs on every dispatch, whatever the target, so nothing
reaches Gradle with a type error or a failing engine test.

**The Node version is not a free choice.** `expo@58` declares
`engines.node: "^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0"`. Node 20 was
outside that range and is unsupported; the workflow runs on Node 22, the
lowest supported line.

The native project is **generated, never committed**. `android/` is in
`.gitignore`. `plugins/withSystemNative.js` injects the permissions, the
Gradle dependencies, the release signing config, the lint gate, the package
registration, and copies the Kotlin from `native/system-native/` into the
generated tree. `npx expo prebuild` is therefore the single source of truth
for the native project, and CI runs exactly the same command the developer
runs.

**Release signing.** The release APK is signed with the keystore in the
repository secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD`). Without them the release build falls back to the
debug key so the pipeline always produces something installable.

**The workshop build is another app.** The debug variant carries
`applicationIdSuffix ".dev"` and names itself "The System (dev)". So the two
sit on the phone side by side: the workshop build has its own data, its own
permissions and its own history, and it can never replace the app the owner
lives in or write over the days that app has lived. The release build keeps
the id `com.thesystem.app` and the name "The System".

**The workshop build is an Expo development build.** `expo-dev-client` is a
dependency, so the debug APK carries the launcher and the dev menu and can
be opened with `npx expo start --dev-client`. Both the launcher and the dev
menu are stubs in the release variant (`disableInRelease` source sets), so
nothing of the workshop reaches the shipped APK.

The app's own bridge is in both builds — that is why the native code is
ours and not a module — and the Kotlin package is the same in both, because
the suffix changes the id the phone knows the app by, not the package the
code lives in.

**The release build is arm64 only, and it is not minified.**
`expo-build-properties` in `app.json` owns both settings:
`android.buildArchs: ["arm64-v8a"]` and
`android.enableMinifyInReleaseBuilds: false`. The app is Android only and
runs on the phones people carry, so four architectures in the APK is four
times the native build for one device — and one time, not four.

**Nothing is minified.** R8 does not run on the dex, the resource shrinker is
off, and the JavaScript bundle is left as the bundler writes it. The owner
looked at the gain and decided it was not worth it: minification is the one
part of the build that can change what runs, and the size it saves is a small
slice of an APK whose bulk is native libraries and a Hermes bundle that
minification does not touch.

The plugin therefore writes no ProGuard rules and no bundler flags at all.
The generated `proguard-rules.pro` is the template's own.

**What the size is made of**, so that the numbers are not a surprise: the
native libraries (Hermes, React Native, Skia, Expo) are the bulk of the APK,
and arm64 only is what cuts those by three quarters; the JavaScript bundle
is compiled to Hermes bytecode; the resources and the dex are exactly as the
tools wrote them.

`lint.checkReleaseBuilds` is false, because the Usage Access permission is a
special permission that the Android lint checks do not understand.

---

## 2. What is verified

| Check | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | Clean. The script carries `--noUnusedLocals --noUnusedParameters`, so CI and the local machine ask the same question. |
| Engine | `npm test` | 1576 tests, 79 files, all passing. |
| Bundle | `npx expo export --platform android` | Bundles, 2270 modules. **Not re-run on the current machine** — a Metro bundle is memory-hungry and this box has four gigabytes; the check belongs on GitHub. |
| Config | `npx expo-doctor@latest` | 20/20 checks pass. |
| Native project | `npx expo prebuild --platform android --no-install` | Succeeds and is idempotent; the copied Kotlin matches the sources byte for byte, the manifest parses with one root key, the ProGuard file is the template's own, and the Gradle properties say `arm64-v8a` and `enableMinifyInReleaseBuilds=false`. |
| CI, TypeScript | GitHub Actions, `checks` job | **Passing** when it last ran. It now runs only on a dispatch. |
| CI, Gradle | GitHub Actions, `apk` job | **Passing** for `assembleDebug` (2026-12-11) — the Kotlin compiles. The release variant has not been built yet. |
| On-device | Manual | Not yet run. No APK has ever installed. |

**The background is a Skia canvas and a generated PNG tile.**
`assets/grain.png` is written by `scripts/generate-grain.mjs` and bundled by
Metro as an ordinary asset. Nothing native changed for it, so the prebuild
and the Gradle build are unaffected; the bundle check is the one that has to
carry it, and the tile has to survive the packaging as a PNG.

**Pass 62 did not touch the native project either.** The record of
the user is TypeScript: the profile, the reading, the prompt and the Settings
sheet. No Kotlin moved, no permission changed and the manifest did not, so
the only new risk on the Gradle side is none. The Kotlin changes the next
dispatch has to carry are still the ones from pass 30 and pass 43.

**The Kotlin changed in pass 30, and CI is the only compiler here.**
Four lines of `native/system-native/` moved: the sleep is measured in
milliseconds instead of with `Duration.toMinutes()` (Android only has that
from API 29, and the app runs from API 26), the health records are clipped
to the day they belong to, the usage digest credits the app that was in the
foreground, and the takeover's second choice is a surface instead of an
outline. None of it needs a new dependency and none of it touches the
manifest, so the risk is a compile error and nothing else — but a compile
error is exactly what this machine cannot see. **The next dispatch has to
come before the next device pass.**

**Pass 43 changed the Kotlin again, and this time the compiler has to be
the judge.** Two lines that could not compile at all were fixed — a `const
val` initialised with a call, and a Kotlin getter read as a property — and
the bridge's behaviour was corrected in seven more places (see section 5.3).
The manifest gained the Health Connect provider's `<queries>` entry and the
Gradle file gained the coroutines the bridge calls, so the next prebuild
produces a different native project than the last one did.

**Pass 44 did not touch the native project.** Everything in it is TypeScript:
the override's reach, the two-day answer, the market's shelf and the day that
has not opened yet. The next prebuild produces the same native project as
the last one, and the risk is the same one the last dispatch carried.

**Pass 45 did not touch the native project either.** It is the quest window
and the rules around it: the clock, the reward, the smaller version and the
line the System says. All of it is TypeScript, and the next prebuild
produces the same native project as the last one.

**Pass 46 did not touch the native project either.** It is the flow between
the screens: the stage under all of them, the stack behind the back gesture,
the tap that starts the app and the days that are missed while the app is
alive. All of it is TypeScript, and the next prebuild produces the same
native project as the last one.

**Pass 47 did not touch the native project either.** It is the copy: the
rules of design.md §16, the currency, the market's lines, the override's
lines, the button labels and the insight at the close of the day. All of it
is TypeScript, and the next prebuild produces the same native project as
the last one.

**Pass 48 did not touch the native project either.** It is the vocabulary:
the app, the engine, the schema and the prompt now say "dungeon" where they
said "chain", and the shelf on the device is renamed as it is read back. All
of it is TypeScript, and the next prebuild produces the same native project
as the last one.

**Pass 49 did not touch the native project either.** It is the pre-ship
checklist: the measurements the app draws moved into the token table, the
focal card became one component, and `tests/preShip.test.ts` asks
design.md §21's questions of every screen on every build. All of it is
TypeScript, and the next prebuild produces the same native project as the
last one. The one thing it cannot do is answer the questions that need a
thumb — the emptiness, the focal point on the glass and the sixty frames a
second — so those still wait for the device.

**Pass 50 did not touch the native project either.** It is the conformance
pass: the plan's own state machine is run by the engine, the plan state
`reviewed` is reached by the weekly review, the four rules that had two
homes have one, the quest states are read through the engine's own
helpers, and `tests/conformance.test.ts` reads every source and names
anything exported that nothing reads. The Settings screen reads the bridge
and says "Not in this build" when there is no bridge, but the bridge itself
and the Kotlin are exactly as pass 43 left them. The next prebuild produces
the same native project as the last one.

**Pass 51 did not touch the native project either.** It is the app's
account of itself: the permission rows are read again whenever the app
comes back to the front, the Goals row counts what it cannot fit, every
value the Settings screen shows lives in one pure module, the consent for
the usage and the health signals follows the device in both directions, and
a refused mode change keeps the Awakening open and says why. The bridge
is read more often, not differently — the same calls, on a new trigger. The
next prebuild produces the same native project as the last one.

**Pass 52 did not touch the native project either.** It is the System's
voice: the number and the noun it says are written by one rule in
`src/engine/copy.ts`, the day's line names floors and quests separately,
and a scan of the sources fails on a number in front of a plural noun. All
of it is TypeScript, and the next prebuild produces the same native project
as the last one.

**Pass 53 did not touch the native project either.** It is the verbs: the
actions the store offers now answer whether they happened, the rules they
act on live in one pure module, the user's override bends the day whether
or not a model is configured, and the close reads the device only after the
engine agrees to close the day. All of it is TypeScript, and the next
prebuild produces the same native project as the last one.

**Pass 54 did not touch the native project either.** It is the numbers: what
a quest paid is read from the purse, the unit of a target is put back into
its number, every count in the app is written by one rule with a noun that
agrees, a cost of nothing is not drawn, and the numeral and the market's
price are one accessible element each. All of it is TypeScript, and the next
prebuild produces the same native project as the last one.

**Pass 55 did not touch the native project either.** It is the hydration and
the states: the app is held on the splash until the world has been read, the
read of the world is bounded and its outcome is named, a world the app could
not read is never written over, the day machinery waits for a world that
belongs to the user, the first run is a redirect, and the Space can ask the
device again. The one thing it adds at the device's edge is a bounded read
of the ordinary store, which is the same AsyncStorage the app already uses.
All of it is TypeScript, and the next prebuild produces the same native
project as the last one.

**Pass 56 did not touch the native project either.** It is the sealed
content: the interrupts, the hidden quests, the cards and the rules that
fire them. The cooldown after a decline is read where every interrupt is
decided, one event is charged against the day once, an interrupt whose
quest ran out of time closes with it, and the sealed content of a day that
is over does not fire on the next day. All of it is TypeScript, and the next
prebuild produces the same native project as the last one.

**Pass 57 did not touch the native project either.** It is the prompts: the
frozen block, the three task prompts and the plan template. The prompt
teaches the verification methods the user has opened, the template teaches
the standalone quest and a dungeon the validator accepts, the seven rules the
validator enforces are taught, the three calls share one persona block, and
the review and the Awakening forbid prose. All of it is TypeScript, and the
next prebuild produces the same native project as the last one.

**Pass 58 did not touch the native project either.** It is the memory: the
files on the device, the tool layer, the journal that writes them and the
store that keeps them. The tool layer's cooldown means the world's decline
cooldown now, a note is filed inside a section of its file, the world goes
down before the mirror does, the core files are written out of the code that
owns them, a full file never cuts the user's own words, and the prompt says
how the gated acts happen. All of it is TypeScript, and the next prebuild
produces the same native project as the last one.

**Pass 59 did not touch the native project either.** It is the architecture:
the layers of the app are now a test (`tests/architecture.test.ts`), the engine
owns its own vocabulary — the rarities and every list of states — and the
theme, the domain and the AI layer each name only what they own. The world no
longer carries the flag that says a planning call is in flight, and the
background worker writes only when it has something to say. All of it is
TypeScript, and the next prebuild produces the same native project as the last
one.

**Pass 60 did not touch the native project either.** It is the text the model
writes: one sanitiser in the engine puts it on one line and takes out the
marks that are read but not seen, the ids have a shape, every issue leaves on
one line, and a stored plan and a stored digest are cleaned on the way in. All
of it is TypeScript, and the next prebuild produces the same native project as
the last one.

**Pass 61 did not touch the native project either.** It is the shape the model
is asked for: the plan, the set of plans, the weekly review and the Awakening
are four answers, and each is now built from the schema that checks it. The
bounds of the review's free text reach the provider, the keywords a provider
may refuse are dropped on the way out, and the rule that refuses an empty
answer is in the prompts as well as in the schemas. All of it is TypeScript,
and the next prebuild produces the same native project as the last one.

---

## 3. The runs

### Run 1 — the workflow file was rejected before it started

```
Invalid workflow file: .github/workflows/android-apk.yml#L1
(Line: 69, Col: 13): Unrecognized named-value: 'secrets'.
Located at position 1 within expression: secrets.ANDROID_KEYSTORE_BASE64 != ''
```

**Cause.** The `secrets` context is not available in `jobs.<job_id>.steps.if`.
GitHub only exposes it to job-level conditions, `env`, `with` and `run`.

**Fix.** The secret is mapped into the step `env` and the condition reads the
environment instead:

```yaml
- name: Decode the signing keystore
  if: ${{ env.ANDROID_KEYSTORE_BASE64 != '' }}
  env:
    ANDROID_KEYSTORE_BASE64: ${{ secrets.ANDROID_KEYSTORE_BASE64 }}
```

### Run 2 — the build ran and the Kotlin compile failed

The `checks` job passed. The `apk` job reached `assembleDebug` and failed
there. The failure was the **first ever compile of `native/system-native/`**.
The only annotation was `Process completed with exit code 1.` — the actual
compiler output was in the job log, which GitHub will not show without a
signed-in account.

### Run 3 — the errors were still not visible

The workflow was changed to copy the compiler errors into the job annotations
and to upload the build log as an artifact. The run failed again in 3m15s
(the Gradle cache was warm by then), but the annotations were empty because
the workflow command was written as `::error ::message`. GitHub wants
`::error::message`; the stray space makes it an unknown command.

The `build-logs` artifact was produced (8.9 KB) but downloading an artifact
also requires authentication, even on a public repository.

### Run 4 — the errors were read, and the build was never the Kotlin's fault

The full log of run 3 was read. The build did not fail on the Kotlin at all:
it failed one task earlier, on the manifest.

```
Execution failed for task ':app:processDebugMainManifest'.
> com.android.manifmerger.ManifestMerger2$MergeFailureException:
  Error parsing android/app/src/main/AndroidManifest.xml

Caused by: org.xml.sax.SAXParseException; lineNumber: 43; columnNumber: 111;
The prefix "android" for attribute "android:name" associated with an element
type "uses-permission" is not bound.
```

The plugin wrote the three permissions and the Health Connect `<queries>`
entry **outside** the `<manifest>` element, because the manifest mod hands
over the whole document and the plugin wrote to the document. The `android`
namespace is declared on the manifest, so an `android:` attribute outside it
is a prefix that is not bound.

**Fixed.** The manifest edits are a pure function of the manifest element now
(`applyManifest`), and the test asks where the permissions ended up instead
of asking the plugin about the object the test invented (B-715, B-716). The
generated manifest was read back after `npx expo prebuild` and parses with
one root key.

**What this means.** The Kotlin had still never been compiled: the manifest
task runs before it. The next dispatch is the first one that reaches the
Kotlin.

### Run 5 — the build passed

The manifest fix worked. The `apk` job ran `assembleDebug` to completion on
2026-12-11: **the Kotlin compiled**. `native/system-native/*.kt` — the Usage
Access read, the Health Connect read, the overlay, the permissions — has been
through a real compiler for the first time, and the debug APK was produced.

**What this closes.** The longest-standing unknown of the whole project: the
bridge was written by hand, checked against the published AndroidX artifacts
and against the React Native sources in `node_modules`, and never compiled.
It compiles.

**What it does not close.** The release variant has still never been built, and
a release variant is a different build: the JavaScript is bundled and compiled
to Hermes bytecode during the Gradle run, and the signing block is used. The
release APK is also the one the owner installs — the debug APK carries no
JavaScript and sits on the splash screen without Metro — so the next dispatch
is `target: release`.

The Kotlin is not yet *exercised*: a compiler is not a phone. The Health
Connect flow, the overlay, the exact-alarm permission and the usage digest are
still unverified on hardware.

### Run 6 — the workshop build became a real development build

The owner installed the debug APK and it sat on the splash screen: the debug
build carries no JavaScript and was waiting for Metro that was not there.
The owner asked for an Expo development build instead, and the debug APK
became one.

**What changed.** `expo-dev-client` is a dependency, so the debug APK
carries the launcher and the dev menu and is opened with `npx expo start
--dev-client`. The debug variant also got its own id
(`com.thesystem.app.dev`) and its own name on the phone ("The System
(dev)"), so the workshop build can never replace the app the owner lives
in or write over its history. The workflow's default target moved to
`release`, which is the APK that is actually installed.

**What it does not change.** The release APK. The launcher and the dev menu
are stubs in the release variant (`disableInRelease` source sets), so
nothing of the workshop reaches the shipped build.

---

## 4. The open issue

**The Gradle/Kotlin compiler output could not be read from outside the
account that owns the repository.** *(Historical: the build has since passed,
so nothing is hidden today. The wiring below is what made it possible to see
the failures that got here.)*

GitHub gates both the job log and the artifact download behind a signed-in
account. The API is reachable but unauthenticated, and it is rate-limited to
60 requests an hour.

Two of the three ways around it are now in place, and they are the two that
need no privilege:

1. **Job annotations.** `::error::<message>` (no space) is a real GitHub
   annotation, and annotations are readable on a public repository without a
   login. The compiler errors are copied into them by the build step.
   *Applied, and the syntax is fixed.*
2. **The job summary.** `$GITHUB_STEP_SUMMARY` is rendered on the run page.
   The same excerpt is written there, with the whole error block rather
   than the thirty lines the annotations carry. *Applied.*

   Both are written by `.github/scripts/report-gradle-errors.sh`, so the
   debug and the release build cannot drift apart, and the script can be
   run against a saved log without a runner.

3. **A log branch — deliberately not done.** The build step could push
   `build-debug.log` to a dedicated `ci-logs` branch with `GITHUB_TOKEN`, so
   the log could be read from `raw.githubusercontent.com` with no API quota
   and no login. It needs `permissions: contents: write`, and the `apk` job
   runs `npm ci` and Gradle, so it executes third-party code. A token that
   can write to the repository is a much larger prize than one log file,
   and the summary already carries the errors. The workflow keeps
   `permissions: contents: read`.

**What this means for the next build.** Dispatch the workflow with
`target: debug`, open the run page, and read the error block in the job
summary. If the summary is not enough, the full log is still in the
`build-logs` artifact for anyone signed in.

---

## 5. What is probably wrong in the Kotlin

**Pass 43 read the Kotlin line by line, against the React Native 0.88
sources in `node_modules` and the Android APIs it uses.** Two of the lines
could not compile at all, and they are fixed now. What is left is the list
of what a compiler might still refuse.

### 5.1 The two that could not compile — both fixed

```kotlin
private const val COLOR_SPACE = 0xFF100D0C.toInt()
val activity = currentActivity
```

**The colour constants.** A `const val` takes a constant expression — a
literal, another constant, arithmetic on them — and `.toInt()` is a method
call. `0xFF100D0C` is a Long literal (it does not fit in an Int), so the
conversion cannot be folded away. The earlier note in this file guessed that
Kotlin allowed primitive conversions inside a constant expression; it does
not. There were six of these, one per colour.

**The activity.** `ReactContextBaseJavaModule.getCurrentActivity()` is
declared **in Kotlin** in React Native 0.88, and a Kotlin function is not a
property: the synthetic property access Kotlin offers for Java getters does
not apply. `currentActivity` did not resolve. The context's own getter does,
because `ReactContext` is still Java — which is how React Native's own
modules read it (`reactApplicationContext.getCurrentActivity()`).

### 5.2 What is now known, and what a compiler might still refuse

**The Health Connect API was checked against the published artifact.** The
jar `androidx.health.connect:connect-client:1.1.0` was downloaded and its
class files read: `PermissionController.createRequestPermissionResultContract()`
exists with the no-argument overload and returns
`ActivityResultContract<Set<String>, Set<String>>`; `PermissionController`,
`HealthConnectClient.permissionController` and `HealthPermission` carry **no**
experimental marker, so no `-opt-in` flag is needed; `readRecords` returns
`ReadRecordsResponse` and its `records` property is the list the bridge
sums over; `ReadRecordsRequest` takes a `KClass` and its parameters are
named `recordType` and `timeRangeFilter`, as the bridge names them; and
`HealthPermission.getReadPermission` takes a `KClass` too. The bridge's
Health Connect code is right for this version.

The React Native API was checked the same way, against the sources in
`node_modules`: `ActivityEventListener` is a Kotlin interface with
`onActivityResult(activity, requestCode, resultCode, data: Intent?)` and a
default `onUserLeaveHint`, which is what the bridge overrides;
`ReactModuleInfo` has a six-argument constructor and the bridge's six
arguments bind to it; `ReactModuleInfoProvider` is a `fun interface`, so
the lambda the bridge passes is a valid implementation; `ReactContext` is
still Java, so `reactContext.currentActivity` is a property; and
`BaseJavaModule.invalidate()` is a public Java method the bridge may
override.

The Kotlin was written against the published AndroidX and React Native
references — but **no compiler has ever seen it**. These are the places most
likely to fail:

1. **`Health Connect` suspend calls.** `client.readRecords(...)` is a
   suspend function and is called inside `runBlocking`. The coroutines
   library has to be on the compile classpath. It came in transitively
   through `expo-modules-core` (as an `api` dependency), and it is now
   pinned by the config plugin as well, so the bridge does not rest on
   another library's dependency graph.
2. **`ActivityResultContract` import.** `androidx.activity` is not a
   transitive dependency of Health Connect, so the plugin pins
   `androidx.activity:activity:1.9.3` explicitly. If the import fails, the
   version is too low for `ActivityResultContract`.
3. **`java.time`.** `Instant` and `Duration` are API 26+. `minSdkVersion`
   is 26 in the generated project, so this is fine — but only just.
4. **`PermissionController.createRequestPermissionResultContract()`.** This
   lives in `androidx.health.connect.client`, *not* in
   `androidx.health.connect.client.permission`. If the signature differs in
   1.1.0, the permission request will not compile.
5. **The `ReadableMap` payload.** `showInterruptOverlay(payload: ReadableMap, …)`
   matches the JS side. If the bridge rejects it at runtime rather than at
   compile time, the fallback path (the in-app route) covers it.
6. **The health window.** `readHealthSummary(windowStart, windowEnd)` now takes
   the same window as the usage digest, so a day that is settled late reports
   its own steps and sleep. The change mirrors `getUsageDigest` exactly:
   `Instant.ofEpochMilli` and `TimeRangeFilter.between` are the same calls the
   old code made, with the bounds passed in instead of computed from
   `Instant.now()`. `Duration` is still used for the sleep length, so the
   import stays.

### 5.3 What the pass changed that a compiler cannot see

The compile is the small part of the bridge. The bigger part is what the
bridge does, and it was wrong in ways only a reader could find:

- the takeover answered for the **first interrupt it ever showed**, because
  its callback closed over the first payload;
- the takeover was a **band**, not a takeover: the dark field was on the
  content instead of on the window, so the app behind it showed through;
- the stakes were painted in the quiet text tone, and design.md §4.2 says
  clay is the only colour that means a loss;
- Usage Access was read as **granted** when the user had not granted it,
  because `MODE_DEFAULT` — the mode the device keeps when the user has made
  no decision — was accepted as a grant;
- the manifest never asked for the **Health Connect provider**, which
  package visibility filtering hides on Android 14 and later, so the health
  signal quietly never worked;
- the window the bridge read was **not the window it was given**: a window
  shorter than a minute was widened to a minute;
- the app asked **two questions at once**: a second takeover replaced the
  first, and the first was never answered.

The findings and their fixes are in `docs/bugs.md` (B-517…B-529), and the
rules a compiler would catch are held by `tests/nativeSource.test.ts`.

Every one of these is a compile-time or runtime failure of the **bridge
only**. The rest of the app does not depend on any of it: every native call
degrades safely and the in-app interrupt route, the notifications and the
plain-code day loop all work without the Kotlin.

---

## 6. Next steps, in order

1. **The Kotlin compiles.** `assembleDebug` passed on GitHub Actions on
   2026-12-11 — the first run of `native/system-native/*.kt` through a real
   compiler. The bridge is no longer unverified.
2. Dispatch the workflow with `target: release` (the default). The release
   APK is the one to install: the whole app is inside it and it needs no
   computer. If it fails, the compiler error is in the job summary — read it
   there, or paste the `build-release.log` artifact here.
3. `adb install app-release.apk`, open it, and play one full day: the
   Awakening, the endpoint in Settings, the plan, a quest, Complete Day.
4. On the device: grant Usage Access, grant Health Connect, allow the
   overlay, then play one full day — awaken, plan, complete, return.
5. Run the pre-ship checklist (`docs/design.md` §21) on every screen at
   360×800 and 412×915, at 100% and 130% font scale, with reduced motion on.
6. Configure a provider endpoint in Settings, play three days end to end,
   then tune the numbers in `src/engine/budgets.ts`.
7. Sign and publish the release APK with a real keystore.

**The debug build is the workshop, not the product.** It carries no
JavaScript: it loads the code from Metro on the machine while you work.
It is an Expo development build — it carries the launcher and the dev menu —
so the commands are:

```bash
adb install app-debug.apk
adb reverse tcp:8081 tcp:8081    # the phone's localhost:8081 → the machine
npx expo start --dev-client      # the launcher opens the project
```

Installed on its own, with no Metro behind it, it sits on the splash screen
for ever. That is what a workshop build does, not a fault. The release APK
has everything inside it and needs no computer at all. The two are separate
apps on the phone: "The System (dev)" and "The System".

---

## 7. The local machine cannot build the APK

The machine the project is worked on is **Arch Linux ARM64 under proot**
on an Android phone: root already, no systemd, four gigabytes of RAM. It
has **no JDK and no Android SDK**, and `ANDROID_HOME` is not set.
`command -v java` finds nothing.

**CI is the only place the Kotlin can be compiled**, and that is the right
arrangement here: a JDK plus the Android SDK plus Gradle would be a large
install on a small ARM box, and the Android build tools are x86 binaries
that would have to run under emulation. Nothing heavy is installed to
change this.

Everything that can be checked without a JDK is checked locally: the
TypeScript, the tests, the config, and the prebuild. The bundle check
(`npx expo export --platform android`) is left to a machine with memory to
spare.
