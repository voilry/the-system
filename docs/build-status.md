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
debug key so the pipeline always produces something installable. `minify`
and `shrinkResources` are off and `lint.checkReleaseBuilds` is false, because
the Usage Access permission is a special permission that the Android lint
checks do not understand, and R8 on a new React Native version is a common
source of release-day failures.

---

## 2. What is verified

| Check | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | Clean. |
| Engine | `npm test` | 507 tests, 26 files, all passing. |
| Bundle | `npx expo export --platform android` | Bundles, 2270 modules. |
| Config | `npx expo-doctor@latest` | 20/20 checks pass. |
| Native project | `npx expo prebuild --platform android --no-install` | Succeeds and is idempotent; the copied Kotlin matches the sources byte for byte. |
| CI, TypeScript | GitHub Actions, `checks` job | **Passing.** |
| CI, Gradle | GitHub Actions, `apk` job | **Failing.** See section 4. |
| On-device | Manual | Not yet run. No APK has ever installed. |

---

## 3. The three runs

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

---

## 4. The open issue

**The Gradle/Kotlin compiler output cannot be read from this machine.**

GitHub gates both the job log and the artifact download behind a signed-in
account, and there is no GitHub CLI or token on this machine. The API is
reachable but unauthenticated, and it is rate-limited to 60 requests an hour.

Three ways around it, all of them worth doing:

1. **Job annotations.** `::error::<message>` (no space) is a real GitHub
   annotation, and annotations are readable on a public repository without a
   login. The compiler errors are copied into them by the build step.
   *Partly applied — the syntax was fixed after run 3 and has not been
   verified yet.*
2. **The job summary.** `$GITHUB_STEP_SUMMARY` is rendered on the run page.
   The excerpt is written there as well.
3. **A log branch.** The build step pushes `build-debug.log` to a dedicated
   `ci-logs` branch with `GITHUB_TOKEN`, so the log can be read from
   `raw.githubusercontent.com` — no API quota, no login, no rate limit.
   *Not applied yet.*

---

## 5. What is probably wrong in the Kotlin

The Kotlin was written against the published AndroidX and React Native
references, and every API used was checked against the sources in
`node_modules` — but **no compiler has ever seen it**. These are the places
most likely to fail, in the order I would bet on them:

1. **`const val` with a colour literal.** `InterruptOverlay.kt` declares
   `private const val COLOR_SPACE = 0xFF100D0C.toInt()`. Kotlin allows
   primitive conversions inside a constant expression, so this should
   compile — but if it does not, the fix is `private val`.
2. **`Health Connect` suspend calls.** `client.readRecords(...)` is a
   suspend function and is called inside `runBlocking`. The coroutines
   library has to be on the compile classpath. It comes transitively from
   `expo-modules-core` as `api "kotlinx-coroutines-android:1.10.2"` — but
   `api` in a Gradle dependency of a *library* is only exposed to the
   consumer if the consumer resolves it. If `runBlocking` is unresolved,
   the fix is to add `implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")`
   to the plugin's dependency list.
3. **`ActivityResultContract` import.** `androidx.activity` is not a
   transitive dependency of Health Connect, so the plugin pins
   `androidx.activity:activity:1.9.3` explicitly. If the import fails, the
   version is too low for `ActivityResultContract`.
4. **`java.time`.** `Instant` and `Duration` are API 26+. `minSdkVersion`
   is 26 in the generated project, so this is fine — but only just.
5. **`PermissionController.createRequestPermissionResultContract()`.** This
   lives in `androidx.health.connect.client`, *not* in
   `androidx.health.connect.client.permission`. If the signature differs in
   1.1.0, the permission request will not compile.
6. **The `ReadableMap` payload.** `showInterruptOverlay(payload: ReadableMap, …)`
   matches the JS side. If the bridge rejects it at runtime rather than at
   compile time, the fallback path (the in-app route) covers it.
7. **The health window.** `readHealthSummary(windowStart, windowEnd)` now takes
   the same window as the usage digest, so a day that is settled late reports
   its own steps and sleep. The change mirrors `getUsageDigest` exactly:
   `Instant.ofEpochMilli` and `TimeRangeFilter.between` are the same calls the
   old code made, with the bounds passed in instead of computed from
   `Instant.now()`. `Duration` is still used for the sleep length, so the
   import stays.

Every one of these is a compile-time or runtime failure of the **bridge
only**. The rest of the app does not depend on any of it: every native call
degrades safely and the in-app interrupt route, the notifications and the
plain-code day loop all work without the Kotlin.

---

## 6. Next steps, in order

1. Apply the three log channels from section 4 and re-run the workflow.
2. Read the compiler error, fix the Kotlin, push, repeat. Expect one or two
   rounds. Each round is about three minutes with a warm Gradle cache.
3. When `assembleDebug` passes, confirm the debug APK installs on a real
   device: `adb install app-debug.apk`, then `npx expo start --dev-client`.
4. On the device: grant Usage Access, grant Health Connect, allow the
   overlay, then play one full day — awaken, plan, complete, return.
5. Run the pre-ship checklist (`docs/design.md` §21) on every screen at
   360×800 and 412×915, at 100% and 130% font scale, with reduced motion on.
6. Configure a provider endpoint in Settings, play three days end to end,
   then tune the numbers in `src/engine/budgets.ts`.
7. Sign and publish the release APK with a real keystore.

---

## 7. The local machine cannot build the APK

There is no JDK on this machine. `ANDROID_SDK_ROOT` points at
`C:\src\Android\sdk`, but the only Java runtime is the JRE bundled with
KeyStore Explorer, and a JDK download from Adoptium timed out after fifteen
minutes at roughly ten megabytes. **CI is the only place the Kotlin can be
compiled.** Everything that can be checked without a JDK is checked locally:
the TypeScript, the tests, the bundle, the config, and the prebuild.
