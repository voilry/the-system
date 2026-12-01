# agent.md

THE SYSTEM — Android app in Expo (React Native, TypeScript, development build).
This file is the working ledger. It is read at the start of every session and
updated after every meaningful step.

---

## 1. Project summary

THE SYSTEM is a gamified Android app that is the visible face of an AI brain.
The AI is the director, the plan is the script, the app is the stage. The AI
thinks once per day and writes a validated plan; plain TypeScript on the phone
runs that plan all day, offline.

Three pillars from `docs/plan.md`: **personal** (the AI authors the stats,
quests, titles and lore for one person), **alive** (the System speaks first,
springs hidden quests, asks questions, remembers), **efficient** (one strong
model call per day, everything else is cheap code).

**Stack**

- Expo SDK 58, React Native 0.88.1, React 19.3, TypeScript 6 (strict).
- Expo Router for navigation. React Native Reanimated 4 (springs),
  Gesture Handler, Shopify React Native Skia (the Core), react-native-svg.
- `expo-haptics`, `expo-font` with `@expo-google-fonts/bricolage-grotesque`
  and `@expo-google-fonts/figtree`, `expo-notifications`, `expo-secure-store`,
  `@react-native-async-storage/async-storage`.
- `zod` for the plan schema. `vitest` for the pure engine tests.
- Android only. No web, no iOS target.
- A custom Kotlin module, `SystemNative`, for Usage Access, Health Connect,
  the overlay interrupt, the overlay permission and the battery-optimisation
  exemption. The sources live in `native/system-native/`.

**How to run**

```
npm install
npm start            # Metro, expects a development build on the device
npm run android      # prebuild, then build and install on a device
npm run typecheck    # tsc --noEmit
npm test             # vitest run
```

**How to build the APK (no EAS, no server, no account)**

```
npx expo prebuild --platform android   # generates android/ from app.json
```

Push to GitHub and run `.github/workflows/android-apk.yml`. The workflow runs
the same prebuild, then Gradle, and publishes a debug APK and a release APK
as build artifacts. The release APK is signed with the keystore in the
repository secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD`); without them it falls back to the debug key so the
pipeline always produces something installable.

**Source of truth**

- `docs/plan.md` — what the app is, how it behaves, the rules, the engine, the
  economy, the data. It wins on all behaviour and logic.
- `docs/design.md` — look, type, colour, motion, components, screens. It wins
  on everything visual.
- `docs/build-status.md` — the APK pipeline: what was built, what broke, what
  is still unknown about the Kotlin, and the order to fix it in.

Where either document marks something *(proposed)* or lists it under open
decisions, the stated lean is the default. Each lean is recorded in section 5
(Decisions log).

---

## 2. File map

Every file, with a one-line purpose.

### Root

| Path | Purpose |
|---|---|
| `agent.md` | This ledger: summary, file map, tracker, decisions, blockers, next steps. |
| `package.json` | Dependencies and scripts. |
| `package-lock.json` | The resolved dependency tree. |
| `app.json` | Expo config: Android package, permissions, plugins, dark theme. |
| `tsconfig.json` | Strict TypeScript config with the `@/*` path alias. |
| `babel.config.js` | `babel-preset-expo`, which wires the Reanimated worklets plugin. |
| `vitest.config.ts` | Node-environment test runner for the pure engine. |
| `.gitignore` | Ignores node_modules, the generated `android/`, build output, secrets. |
| `.gitattributes` | Normalises the line endings to LF so the generated Android project is identical on every machine. |
| `assets/` | The icon, the splash image and the Android adaptive icons. |
| `index.ts` | Not used. `expo-router/entry` is the entry point. |

### `docs/`

| Path | Purpose |
|---|---|
| `docs/plan.md` | The behaviour source of truth: the idea, the engine, the economy, the data. |
| `docs/design.md` | The visual source of truth: colour, type, motion, components, screens. |
| `docs/build-status.md` | The APK pipeline: the three CI runs, the open log-visibility issue, the likely Kotlin failures, the fix order. |
| `docs/bugs.md` | The living bug log. Every finding from the audit, with the symptom, the root cause, the fix and the verification. |

### `app/` — routes (Expo Router)

| Path | Purpose |
|---|---|
| `app/_layout.tsx` | Root layout: fonts, splash hold, providers, stack. |
| `app/index.tsx` | Space (home): the Core, one System line, one action, the dock. |
| `app/today.tsx` | Today: the day's dungeon and its floors. |
| `app/vault.tsx` | Vault: the Gate focal card, codex and market entries. |
| `app/you.tsx` | You: the Core, rank, level, stats, titles, settings row. |
| `app/awakening.tsx` | Onboarding scenes: opening, prompts, letter, mode, persona, unlocks, close time. |
| `app/quest.tsx` | Quest window: target as hero numeral, timer, cue, stakes, reward. |
| `app/interrupt.tsx` | Interrupt takeover: accept or decline with visible stakes. |
| `app/complete-day.tsx` | Complete Day ceremony: tally, rewards, insight, optional debrief. |
| `app/return.tsx` | Return screen after a gap: missed-day tally and cost. |
| `app/plan-reveal.tsx` | Plan reveal: the Core opens into an arch. |
| `app/gate.tsx` | Gate: press-and-hold pull, reveal, pity counter and odds. |
| `app/codex.tsx` | Codex: collected and locked shapes per set. |
| `app/market.tsx` | Market: Gates and Shop tabs, two-column stock, buy sheet. |
| `app/question.tsx` | Question card: five input types over a bottom sheet. |
| `app/settings.tsx` | Settings: a plain list of the settings that exist and matter. |
| `app/stat.tsx` | One stat: evidence line and a soft trend line. |

### `src/theme/` — design tokens (design.md 4–8)

| Path | Purpose |
|---|---|
| `src/theme/tokens.ts` | Colour, spacing, radius, component sizes, rarity colours. |
| `src/theme/springs.ts` | Material 3 Expressive spring tokens and the ratio→damping conversion. |
| `src/theme/typography.ts` | Font families, files, the type scale. |
| `src/theme/index.ts` | Re-exports the theme. |

### `src/engine/` — the pure, testable brain-side rules

| Path | Purpose |
|---|---|
| `src/engine/types.ts` | Plan, quest, dungeon, runtime and digest types. |
| `src/engine/budgets.ts` | Code-owned tuning numbers: limits, ceilings, odds, modes, safety floor. |
| `src/engine/planSchema.ts` | The zod shape of a plan. The contract between brain and stage. |
| `src/engine/validator.ts` | Bounds, budgets, safety floor, anti-repetition, scaled-down fallback. |
| `src/engine/economy.ts` | XP curve, levels, ranks, rolls, rewards, penalties, streak. |
| `src/engine/stateMachines.ts` | Quest, dungeon, day and plan transition tables. |
| `src/engine/timers.ts` | Clock helpers, local date keys, quiet hours, expiry, date and week keys. |
| `src/engine/gates.ts` | Rarity odds, pity, duplicates to shards, the guaranteed shard-exchange pull. |
| `src/engine/gatePool.ts` | The starter Gate pool, the merge with the AI's pool, and the codex sets the pool implies. |
| `src/engine/market.ts` | Prices, purchases and market effects. |
| `src/engine/digest.ts` | The day digest compiled for the planner. |
| `src/engine/starterPlan.ts` | The locally authored plan used when no model is reachable. |
| `src/engine/world.ts` | The world state and the day loop: plan lifecycle, quests, dungeons, interrupts, close, return, economy actions. |

### `src/ai/` — the brain

| Path | Purpose |
|---|---|
| `src/ai/personas.ts` | The three persona style guides. |
| `src/ai/client.ts` | OpenAI-compatible client, JSON-schema mode, JSON extraction. |
| `src/ai/planner.ts` | The nightly planning flow: pre-digest, prompt, validate, retry, fallback. Weekly review. |
| `src/ai/prompts/frozen.ts` | The frozen system prompt and the safety floor block. |
| `src/ai/prompts/tasks.ts` | The nightly planning, weekly review and awakening task prompts. |

### `src/memory/` — the file-based memory

| Path | Purpose |
|---|---|
| `src/memory/files.ts` | File model, size budgets, section reads, patch writes, the seed folder. |
| `src/memory/map.ts` | The regenerated MAP and the tiny state snapshot. |
| `src/memory/tools.ts` | The tool layer with permission tiers, budgets and read-before-write. |
| `src/memory/journal.ts` | Folds a closed day and a weekly review into the memory files. |
| `src/memory/embeddings.ts` | The embedder, the cosine index and the rebuildable sidecar. |

### `src/state/` — app state and persistence

| Path | Purpose |
|---|---|
| `src/state/store.tsx` | React store over the pure engine, with actions and persistence. |
| `src/state/persistence.ts` | AsyncStorage persistence of the world and memory; SecureStore for the API key. |

### `src/services/` — the IO around the engine

| Path | Purpose |
|---|---|
| `src/services/notifications.ts` | Channels, the morning notice, the open-day notice, the interrupt notice, tap handling. |
| `src/services/scheduler.ts` | The background auto-run task that closes and plans the night. |
| `src/services/signals.ts` | Reads the usage and health digests when the day closes. |
| `src/services/interrupts.ts` | Delivers an interrupt: native overlay, then route, then notification. |

### `src/components/` — the design system

| Path | Purpose |
|---|---|
| `src/components/Text.tsx` | Typography component and the System line. |
| `src/components/Button.tsx` | Primary, system, secondary and quiet buttons with press springs and haptics. |
| `src/components/Surfaces.tsx` | Chip, shape card, numeral, progress, switch, notice, selectable shape. |
| `src/components/Forms.tsx` | Input and bottom sheet. |
| `src/components/Shell.tsx` | The screen shell and the floating dock. |
| `src/components/Glyph.tsx` | Solid filled SVG glyphs. |
| `src/components/Moment.tsx` | The three-beat moment choreography. |
| `src/components/core/Core.tsx` | The Core: Skia morph, breathing, liquid fill, interaction. |
| `src/components/core/geometry.ts` | Sampled outlines per rank and the point interpolation. |

### `src/domain/`, `src/hooks/`, `src/native/`

| Path | Purpose |
|---|---|
| `src/domain/selectors.ts` | Pure view models: the Space line, the primary action, the close state. |
| `src/hooks/useCountUp.ts` | The count-up used by the ceremony numerals. |
| `src/hooks/useAppLifecycle.ts` | Notifications, auto-run, expiry, missed days, interrupt delivery. |
| `src/native/index.ts` | The typed bridge to the Kotlin `SystemNative` module. |

### `native/` — the Android bridge (Kotlin)

| Path | Purpose |
|---|---|
| `native/system-native/SystemNativeModule.kt` | Usage Access, Health Connect, overlay, battery exemption, the usage digest. |
| `native/system-native/SystemNativePackage.kt` | The React Native package registration. |
| `native/system-native/InterruptOverlay.kt` | The native overlay interrupt, drawn with the design tokens. |

### `plugins/`

| Path | Purpose |
|---|---|
| `plugins/withSystemNative.js` | The Expo config plugin: permissions, Gradle dependencies, release signing, lint gate, package registration, and the copy of `native/system-native/` into the generated project. |

### `tests/`

| Path | Purpose |
|---|---|
| `tests/fixtures.ts` | A valid plan and a minimal world for the tests. |
| `tests/validator.test.ts` | Schema, bounds, budgets, safety floor, anti-repetition, fallback. |
| `tests/economy.test.ts` | Level curve, ranks, rolls, reward payouts, penalty caps, streak. |
| `tests/stateMachines.test.ts` | Legal and illegal transitions for every machine. |
| `tests/world.test.ts` | The day loop, the return flow, sealed events, the question queue, the floor lock, the Gate, the market and the weekly review. |
| `tests/gates.test.ts` | Odds, pity, duplicates, the rarity fallback, the guaranteed pull, the pool merge, market purchases and price bounds. |
| `tests/timers.test.ts` | Quiet hours, expiry, date and week keys, the digest. |
| `tests/memory.test.ts` | Files, the map, the tool tiers, embeddings, the pre-digest and the journal. |
| `tests/starterPlan.test.ts` | The starter plan always passes the validator. |

### CI

| Path | Purpose |
|---|---|
| `.github/workflows/android-apk.yml` | Type check, engine tests, prebuild, and the debug and release APKs. |

---

## 3. Requirement tracker

Status: **todo**, **in progress**, **done**, **deviated**.

### `docs/plan.md`

| Section | Status | Notes |
|---|---|---|
| 1. The idea in one page | done | Product framing; implemented as the director/script/stage split. |
| 2. Where the idea came from | done | Tone and gap are expressed through the persona and the cold System voice. |
| 3. Director, script, stage | done | `src/ai/planner.ts` is the director; `Plan` is the script; `src/engine/world.ts` is the stage. |
| 4. A day in the life | done | The example flow is the Space → Today → Quest → interrupt → Complete Day loop. |
| 5.1 The loop | done | `activatePlan` → play → `closeDay` → plan → `activatePlan`. |
| 5.2 What Complete Day means | done | `closeDay` seals the day; the tally is per quest; the debrief is optional free text. |
| 5.3 Day states | done | `planned → active → closed`, plus `missed` in `stateMachines.ts`. |
| 5.4 Auto-run and notifications | done | The daily notices are scheduled; the background task closes the day at or after the auto-run time, journals it and plans the next one, falling back to the starter plan if the provider is unreachable; the battery exemption is offered in Settings. Best effort by design. |
| 5.5 Missed days and return flow | done | `markMissedDays`, `app/return.tsx`, one planning call with `days_missed`. |
| 6.1 What a plan contains | done | Every field is in `src/engine/types.ts` and the zod schema. |
| 6.2 Plan length | done | `settings.planLengthDays` is a user setting (one or two days). |
| 6.3 The nightly planning flow | done | Digest → pre-digest → prompt → validate → retry → fallback, in `src/ai/planner.ts`. |
| 6.3b If the planning call fails | done | `scaleDownPlan` runs the lighter version of the previous plan; `buildStarterPlan` covers the first run. |
| 6.4 Mid-day AI wakes | done | `WakeTrigger` types and the tool-layer budget. |
| 6.5 Random-time behaviour | done | Sealed events carry a window; code rolls the exact moment inside it. |
| 7.1 Quests | done | Full anatomy, eight states, two timer kinds, quiet-hour pausing, three verification methods. |
| 7.2 Dungeons | done | 2–5 floors, boss last, one active dungeon, collapse and reopen. The floor lock lives in the engine, so a locked floor cannot be accepted or started by any path. |
| 7.3 Hidden, event and interrupt quests | done | Sealed events, contingencies, interrupt cap, decline cooldown, quiet hours, native overlay delivery. |
| 7.4 Question cards | done | Five input types, hidden learning reason, daily cap, a real delivery path: the plan's cards are queued on activation, the Space shows them over the top, and a skipped card is never asked again. |
| 7.5 Stats, ranks, classes and titles | done | Ranks from the code curve; stat evidence is declared; at most one stat per week is enforced by the cap. |
| 7.6 Personas and voice | done | The System, Sarcastic and Cute; style guides in `core/personas/`. |
| 8. Intensity modes | done | Three modes, seven-day lock-in when lowering, percentage losses with weekly caps, streak shields. |
| 9.1 The five reward layers | done | Instant roll, visible stats, Gate loot, access unlocks, insight line on close. |
| 9.2 Gacha aimed at effort | done | Keys only from completed quests; the roll lands after the work. |
| 9.3 Gates | done | Code-owned odds, visible pity, duplicates to shards, no real money. A pull falls back *down* the rarity ladder, never above the drawn rarity. |
| 9.4 Collectibles and the codex | done | Sets, locked silhouettes, hints, rarity tiers. A code-owned starter pool is the floor so the Gate is never dead; the AI's pool is merged over it. **Deviation** — logged in section 5. |
| 9.5 The market | done | Stock, price bounds, shard sink, light utilities only. Every sold item is actually delivered by code: streak shield, quest reroll, rest-day pass, xp boost, cooldown lift and the shard exchange. `access-unlock` is rejected because nothing can deliver it. |
| 9.6 The taper | done | World phases and the game-layer frequency multiplier in `budgets.ts`. |
| 10.1 Onboarding: the Awakening | done | Seven scenes, the letter, mode, persona, permission unlocks. |
| 10.2 What the System learns from | done | Letter, answers, completions, timings, debrief, usage, health, predictions. |
| 10.3 What it writes down | done | The `user/`, `world/` and `ops/` folders with per-file budgets. The closed day is written down by `src/memory/journal.ts`, so the next plan reads the history back. |
| 10.4 The needs map | done | Weighted areas with confidence and evidence. |
| 10.5 Prediction versus actual | done | Per-quest and per-day predictions are scored in the digest. |
| 10.6 The weekly review | done | `runWeeklyReview` in `src/ai/planner.ts`, wired into the store: it runs once a week, `applyWeeklyReview` owns the limits and `journalReview` writes the result down. |
| 10.7 World phases | done | `worldPhaseFor` and the taper multipliers. |
| 11. The self-improvement foundation | done | Goals plus feedback, self-monitoring, cues, two-minute versions, identity votes, calibrated difficulty. |
| 12. The brain: memory and files | done | Folders, file budgets, MAP, section reads, patch writes, handoff notes, read-before-write, read-only `core/`. |
| 13. Frozen versus free | done | The frozen list is enforced in code: bounds, odds, states, budgets, safety floor, tool tiers. |
| 14.1 Signals | done | Every signal type is emitted by the engine. |
| 14.2 States | done | All state enums match the document. |
| 14.3 Budgets | done | Nudges, interrupts, questions, mid-day wakes, quiet hours, rest cadence. |
| 14.4 Tool permission tiers | done | Free, validated, gated and forbidden, enforced in `src/memory/tools.ts`. |
| 15. The prompts | done | Frozen prompt plus the three task prompts. |
| 16.1 Android only | done | Usage Access, overlay, exact alarms, Health Connect, battery exemption, offline-first. |
| 16.2 The AI stack | done | OpenAI-compatible endpoint, JSON-schema mode, caching of the frozen prompt, one call per day. |
| 16.3 Small on-device models as stagehands | deviated | The pre-digest uses a deterministic local hashing embedder, not a learned small model. It is offline and free, but it is not a MiniLM. Logged in section 5. |
| 16.4 Privacy | done | Digests only, on-device usage summaries, explicit signal toggles. |
| 17. Embeddings | deviated | The full embedding pipeline exists (index, cosine search, rebuildable sidecar) but ships a hashed bag-of-words model instead of a downloaded ONNX MiniLM. Logged in section 5. |
| 18. Failure handling | done | Retry, fallback, tool rejection, missed days, unreachable model, killed auto-run, map drift. |
| 19. Risks | done | Addressed by the corresponding implementation. |
| 20. Screens and UI grammar | done | Every listed window exists and renders from the fixed component set. |
| 21. Parked and out of scope | done | Nothing from the parked list was built. |
| 22. Open decisions | done | Each lean is implemented and logged in section 5. |
| 23. Validation and build order | in progress | The build order was followed. The hand-simulated chat prototype of step 0 was not run: it needs a human to judge plan quality. |
| 24. Glossary | done | The terms are used consistently in the code. |

### `docs/design.md`

| Section | Status | Notes |
|---|---|---|
| 1. Design intent | done | One living thing per screen, motion with weight, restraint. |
| 2. References taken | done | Warm near-black, bone, solid soft shapes, one accent, big type. |
| 3. The laws | done | No borders, no all caps, one focal point, 40% empty, fills not frames, dark only, springs everywhere. |
| 4. Colour | done | The exact palette in `tokens.ts`; clay only for stakes. |
| 5. Typography | done | Bricolage Grotesque and Figtree, the exact scale, sentence case. |
| 6. Shape and surfaces | done | Pebble, pill, arch, circle; the radius scale; tone-based elevation. |
| 7. Space and layout | done | Base unit 4, 24dp margins, edge-to-edge, 48/56dp targets. |
| 8. Motion | done | The spring token table, press scale, entrances, exits, reduced motion. |
| 9. Haptics and sound | done | Haptics on by default with the documented mapping; sound off by default. |
| 10. The Core | done | Skia morph by interpolated points, liquid fill, breathing, rank forms, tap and hold. |
| 11. The Space | done | Core, one line, one action, the dock, one optional caption. |
| 12. Navigation | done | Four destinations in a floating dock; details open as sheets or takeovers. |
| 13. Components | done | Button, chip, shape card, sheet, input, question chips, numeral, progress, notice, switch. |
| 14. Iconography | done | Solid filled glyphs, 24dp grid, no emoji. |
| 15.1 Space | done | `app/index.tsx`. |
| 15.2 Today | done | `app/today.tsx`. |
| 15.3 Quest | done | `app/quest.tsx`. |
| 15.4 Interrupt | done | `app/interrupt.tsx` plus the native overlay. |
| 15.5 Complete Day | done | `app/complete-day.tsx`. |
| 15.6 Return | done | `app/return.tsx`. |
| 15.7 Plan reveal | done | `app/plan-reveal.tsx`. |
| 15.8 Gate | done | `app/gate.tsx`. |
| 15.9 Codex | done | `app/codex.tsx`. |
| 15.10 Market | done | `app/market.tsx`. |
| 15.11 You | done | `app/you.tsx` and `app/stat.tsx`. |
| 15.12 Awakening | done | `app/awakening.tsx`. |
| 15.13 Question card | done | `app/question.tsx`. |
| 15.14 Settings | done | `app/settings.tsx`. |
| 16. Copy and text rules | done | Audited in the selectors and the screens: short, sentence case, no filler. No uppercase strings remain. |
| 17. Accessibility and performance | done | Contrast-safe tokens, 48/56dp targets, reduced motion, screen-reader labels on the Core and the floors. |
| 18. Personas and the UI | done | Copy changes, structure does not. |
| 19. Expo implementation notes | done | The exact stack from the document, installed with `npx expo install`. |
| 20. Anti-patterns | done | Audited screen by screen. No borders, no dividers, no uppercase, one accent per screen. |
| 21. Pre-ship checklist | in progress | Static passes are done (focal point, emptiness, border, case, text, colour, shape, thumb, contrast). The on-device pass at 130% font scale and reduced motion is still open. |
| 22. Taste decisions | done | Bricolage + Figtree, ember, rank by Core form, four-destination dock, dark only, sound off, floors top to bottom, lowercase xp. |

---

## 4. Decisions log

Choices the documents did not specify, or where a lean was needed.

| # | Decision | Why |
|---|---|---|
| 1 | Plan reveal timing: generate at close, reveal at the morning wake time. | The stated lean in plan.md 22.1. `settings.revealPlanAt` keeps it switchable. |
| 2 | The close-window note is included and optional. | The stated lean in plan.md 22.2. It feeds the debrief and the pre-digest tags. |
| 3 | Loot uses fixed reward types with AI flavour. | The stated lean in plan.md 22.3. `MarketItemType` and `Rarity` are frozen types. |
| 4 | Collectibles are earned from a mix, with final set entries guaranteed by pity. | The stated lean in plan.md 22.4. Pity guarantees a rare or better after ten pulls. |
| 5 | The needs map stays hidden except where it becomes an insight. | plan.md 22.5 left it open. The map drives planning silently; the insight line is the only visible surface. |
| 6 | The persona roster ships as The System, Sarcastic and Cute. | plan.md 22.6. The guides live in `core/personas/` and are read-only. |
| 7 | The first release steers the user toward one or two goals. | The lean in plan.md 22.7 is undecided, so the Awakening asks for goals and the plan keeps `focusNeed` narrow. |
| 8 | Tuning numbers start at the proposed values. | plan.md 22.8. All of them live in `src/engine/budgets.ts` so one edit retunes them. |
| 9 | The embedding model is a deterministic local hashing embedder, not a downloaded MiniLM. | plan.md 17 asks for tens-of-megabytes models. Shipping one adds a multi-megabyte download and an ONNX runtime before there is any data to embed. The `EmbeddingModel` interface is the seam: drop in an ONNX model and re-embed. **Deviation.** |
| 10 | The embedding index is stored in AsyncStorage as JSON, not SQLite. | plan.md 17 says a few thousand vectors in SQLite. JSON keeps the index inside the existing persistence layer for v1; the index stays rebuildable from the files either way. **Deviation.** |
| 11 | XP is never spent. Levels are derived from the cumulative pool. | The plan has no XP sink, so a spent-XP model would invent a mechanic. Penalties cut the banked overflow above the current level floor, which is what "a slice of banked XP is cut" means without one. |
| 12 | A `finish-by` timer carries both a duration and an `HH:mm` deadline. | The plan names two timer types but not their encoding. A single number cannot express both "45 minutes" and "by 21:00". |
| 13 | The boss floor is the last floor; the `isBoss` flag is optional. | plan.md 7.2 says a dungeon ends in a boss floor. The validator enforces that a flagged boss is last and treats an unflagged last floor as the boss. |
| 14 | The day prediction is compared with the average quest prediction, and the mode target only warns. | plan.md 10.5 calibrates over time; rejecting a plan for a single off-target day would starve the user of content. |
| 15 | A streak shield absorbs the missed-day loss entirely. | plan.md 8 calls it a market item that absorbs one missed day. Absorbing the whole loss is the clearest reading. |
| 16 | The plan is generated by the app when the provider is configured; without a provider the app runs on a pre-authored starter plan. | The product needs a working day even with no model reachable, and plan.md 18 requires pre-generated fallback content. `src/engine/starterPlan.ts` is that content. |
| 17 | Interrupt overlays are delivered by the native overlay when the permission is granted, and by a full-screen React route otherwise. | plan.md 7.3 allows either. The native path is the stronger effect; the route is the fallback. |
| 18 | Persona changes apply from the next plan. | The stated lean in plan.md 7.6. |
| 19 | Mode lock-in is seven days and blocks only a downgrade. | plan.md 8. Going up is always instant. |
| 20 | `core/` is read-only at the tool level, enforced in `src/memory/tools.ts`. | plan.md 12.3 and 14.4. |
| 21 | The native Kotlin sources live in `native/system-native/`, not in `android/`. | `expo prebuild` clears the `android/` directory whenever the configuration changes, which silently deleted hand-written native code. The config plugin copies the sources into the generated project, so prebuild stays idempotent. |
| 22 | `android/` is generated, never committed. | Expo's continuous native generation model. The CI runs the same prebuild the developer runs, so the two can never drift. `expo-doctor` also stops warning about unsynced config. |
| 23 | `babel-preset-expo` is an explicit dev dependency. | Expo 58 nests it under `expo/node_modules`, so Babel could not resolve it from `babel.config.js` and the bundle failed with "Cannot find module 'babel-preset-expo'". This was a hard startup failure. |
| 24 | Health Connect covers steps and sleep only. | plan.md 16.1 asks for the signal; exercise sessions add a third record type and a third permission for little planning value in v1. The shape of the bridge leaves room for more. |
| 25 | The release build is not minified and lint does not gate it. | The Usage Access permission is a special permission that the Android lint checks do not understand, and R8 on a new React Native version is a common source of release-day failures. A larger APK that installs is worth more than a smaller one that does not. |
| 26 | The release APK falls back to the debug signing key when no keystore is configured. | The pipeline always produces an installable artifact. A real keystore only changes the signature, not the build. |
| 27 | Every day key is a local calendar date, never a UTC date. | The day loop runs on the user's wall clock: the plan is revealed at their wake time and the day closes at their Complete Day time. `new Date().toISOString().slice(0, 10)` returns the UTC date, which is the wrong day for every user whose offset is not zero. `dateKey` and `addDaysKey` in `src/engine/timers.ts` are the only way to make a day key now. |
| 28 | `Profile.onboarded` records that the Awakening finished. | The first-run check used "the letter is empty", but the letter can be cleared later in Settings, which sent the user back to onboarding. A flag separates "has never been through the Awakening" from "has no letter". |
| 29 | The Kotlin package extends `BaseReactPackage`, not `ReactPackage`. | React Native 0.88 in bridgeless mode only calls `createNativeModules` when legacy interop is enabled. A plain `ReactPackage` is never asked for its modules, so the bridge would resolve to null at runtime. `BaseReactPackage.getModule` is the lazy path the New Architecture uses. |
| 30 | Reduced motion is a global setting, not a per-screen one. | `ReducedMotionConfig` with `ReduceMotion.System` sits in the root layout, so every Reanimated animation in the app respects the system setting. The Core keeps its own check because Skia draws outside Reanimated. |
| 31 | The Gate pool has a code-owned floor under the AI's pool. | plan.md 9.3 gives the loot to the AI, but an AI-written pool means the Gate and the Codex are dead on day one and after every provider failure. `STARTER_GATE_POOL` (twelve items, two sets of six) is merged under the AI's items, and the AI wins on a shared id. **Deviation.** |
| 32 | A pull falls back down the rarity ladder, never above the draw. | The obvious fallback — take any item from the pool — would hand out a legendary at common odds. The rarity reported is the rarity that was actually won, so the reveal and the pity counter stay honest. |
| 33 | `access-unlock` is rejected by the validator and never sold. | It is a listed market type with no implementation: buying it would take the currency and change nothing. The validator now checks that the code can deliver every effect it accepts. |
| 34 | The store keeps a synchronous mirror of the world. | An action must act on what the user can see right now, not on the last rendered state. The mirror is advanced inside `update` rather than in an effect, so two actions in one tick compose and an action can read its own result. |
| 35 | The floor lock, the reveal path and the market effects all live in the engine. | A rule that only the UI enforces is a rule the user can break. The UI reads the engine's answer so the two can never disagree. |
| 36 | A skipped question card is remembered for the day. | Only the answer was recorded, so a sealed event later in the day queued the same card again. `WorldState.questionSkips` clears when the next plan goes live. |
| 37 | The auto-run worker respects `settings.autoRunTime` and falls back to the starter plan. | The worker used to close the day the first time the system woke the app, and it left the next day dark when the provider was unreachable. Both are fixed; Complete Day remains the manual fallback. |
| 38 | The plan is generated at close and revealed at the morning wake time. | The stated lean in plan.md 22.1, already implemented as `settings.revealPlanAt`. Kept as a decision because it shapes the whole night flow. |

---

## 5. Open questions and blockers

1. **The Kotlin has never been compiled.** There is no JDK on this machine, and
   the Android SDK alone cannot build the app. The first GitHub Actions run is
   the first compile of `native/system-native/`. Expect to fix compile errors
   there; the API calls were checked against the published AndroidX reference,
   not against a compiler. The bridge was reviewed against the React Native
   0.88 sources in `node_modules` for the package API and the
   `ActivityEventListener` signature, but a compiler is still the judge.
   **The full record is in `docs/build-status.md`.**
2. **The build output cannot be read from this machine.** GitHub gates the
   job log and the artifact download behind a signed-in account. The
   unauthenticated API works but is rate-limited. The fix is to publish the
   log where it can be read without a login: job annotations with the correct
   `::error::` syntax, the job summary, and a `ci-logs` branch. Only the
   first of the three is done.
3. **The plan quality prototype (plan.md 23, step 0) has not been run.** It
   needs a human to play five to seven fake days against the planner and judge
   whether the plans adapt, avoid repetition and feel personal. The engine
   supports it; the judgement does not belong to the agent.
4. **No provider endpoint is configured by default.** The planner needs a
   base URL, model and API key in Settings. Without one, the app runs on the
   starter plan.
5. **Health Connect is implemented but untested on a device.** The permission
   flow and the read path are written; the verification pass is still open.
6. **Auto-run is best-effort by design.** Some manufacturers kill the
   background job. Complete Day always works.

### What is verified, and how

| Check | Command | Last result |
|---|---|---|
| Types | `npm run typecheck` | Clean. |
| Engine | `npm test` | 136 tests, 8 files, all passing. |
| Bundle | `npx expo export --platform android` | Bundles, 2270 modules. (Last run before the audit pass; re-run pending.) |
| Config | `npx expo-doctor@latest` | 20/20 checks pass. |
| Native project | `npx expo prebuild --platform android --no-install` | Succeeds and is idempotent; the Kotlin copies match the sources. |
| Kotlin compile | GitHub Actions | **Ran and failed.** The `apk` job reaches `assembleDebug` and fails on the first Kotlin compile. The compiler output is not readable from this machine — see `docs/build-status.md`. |
| On-device pass | Manual | **Not yet run.** |

---

## 6. Next steps

1. **The APK build is on hold at the user's request.** The current issues are
   written down in `docs/build-status.md`: the three CI runs, the
   log-visibility problem, the six most likely Kotlin failures, and the order
   to fix them in. The `::error::` annotation syntax is already corrected in
   the workflow; the log branch and the job summary are not.
2. **The audit pass continues.** The engine, the store, the AI layer, the
   memory layer, the services and every screen have been read and fixed.
   `docs/bugs.md` holds the full list. What is left is a second reading of
   the screens for copy and layout against design.md §16 and §21, and the
   on-device pass.
3. On the device, once an APK exists: grant Usage Access, grant Health
   Connect, allow the overlay, then play one full day — awaken, plan,
   complete, return.
4. Run the pre-ship checklist (design.md 21) on every screen on a mid-range
   Android at 360×800 and 412×915, with the system font scale at 100% and
   130%, and with reduced motion on.
5. Configure a provider endpoint and play three days end to end, then tune
   the numbers in `src/engine/budgets.ts`.
6. Sign and publish the release APK with a real keystore.
