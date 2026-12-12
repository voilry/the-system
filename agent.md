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
| `assets/` | The icon, the splash image, the Android adaptive icons and `grain.png`, the generated background grain tile. |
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
| `app/index.tsx` | Space (home): the Core, one System line, one action, the dock, one question card per visit. |
| `app/today.tsx` | Today: the day's dungeon and its floors. The boss floor is the engine's answer, not a copy of it. |
| `app/vault.tsx` | Vault: the Gate focal card, codex and market entries. |
| `app/you.tsx` | You: the Core, rank, level, stats, titles, settings row. |
| `app/awakening.tsx` | Onboarding scenes: opening, prompts, letter, mode, persona, unlocks, close time. |
| `app/quest.tsx` | Quest window: target as hero numeral, timer, cue, stakes, reward. The completion moment is told whether the rank moved or a boss was cleared, and it is felt differently when it was. |
| `app/interrupt.tsx` | Interrupt takeover: accept or decline with visible stakes. |
| `app/complete-day.tsx` | Complete Day ceremony: tally, rewards, insight, optional debrief. |
| `app/return.tsx` | Return screen after a gap: missed-day tally and cost. |
| `app/plan-reveal.tsx` | Plan reveal: the Core opens into an arch. |
| `app/gate.tsx` | Gate: press-and-hold pull, reveal, pity counter and odds. The hold ticks while it is held and stops when it opens; the reveal is as big as the rarity it won. |
| `app/codex.tsx` | Codex: collected and locked shapes per set. |
| `app/market.tsx` | Market: Gates and Shop tabs, two-column stock, buy sheet. A reroll names the quest it will swap. |
| `app/question.tsx` | Question card: five input types over a bottom sheet. A ranking is filed with its places. |
| `app/settings.tsx` | Settings: a plain list of the settings that exist and matter. It also carries the record: a row for what the System has written down about the user, and a sheet behind it where every line of that picture can be read and taken back, with the needs map and its confidence beside them. |
| `app/stat.tsx` | One stat: evidence line and a soft trend line. |

### `src/theme/` — design tokens (design.md 4–8)

| Path | Purpose |
|---|---|
| `src/theme/tokens.ts` | Colour, spacing, radius, component sizes, rarity colours, the two shadows the floating surfaces cast and the opacities the design names. Since pass 49 this is the one home for every measurement the app draws: a metric, an alpha or a shadow written anywhere else is a second home for a value the design already gave. |
| `src/theme/springs.ts` | Material 3 Expressive spring tokens and the ratio→damping conversion. |
| `src/theme/typography.ts` | The type scale and the two rules that follow from it: the room a block of text needs at the current system font size, and how far a floating label travels. Plus the face a piece of text is drawn in. Pure, so a test can hold it. |
| `src/theme/fontFiles.ts` | The font files themselves, each from the package that ships it. The rules and the assets are apart, so the scale can be checked by a test. |
| `src/theme/fonts.ts` | Whether the web fonts are ready. The text asks this and uses the system sans when they are not (design.md 5.3). |
| `src/theme/contrast.ts` | The contrast arithmetic and the rules of design.md 17: the relative luminance, the ratio, the surfaces every tone is allowed on, and the container and ink pairs that carry their own text. |
| `src/theme/motion.ts` | The motion rules: the rise distance, the exit length, the stagger cap, the Core's glow, the count-up easing, and the ambient clock — the thirty-frame cap and the phase the background and the Core share. No renderer beside them, so the rules can be tested. |
| `src/theme/surfaces.ts` | The tone rules: what a chip, a notice, a numeral, a card, a selected shape, a button and a progress bar are painted in. The clay law (only stakes may be clay) and the bone law live here, so they can be checked instead of trusted. |
| `src/theme/transitions.ts` | The transitions: the fade that plays even under reduced motion, and the exit every screen uses. |
| `src/theme/index.ts` | Re-exports the theme. The test reads every part and asks the barrel for the same names, so nothing can be lost on the way through. |

### `src/engine/` — the pure, testable brain-side rules

| Path | Purpose |
|---|---|
| `src/engine/types.ts` | Plan, quest, dungeon, runtime and digest types. It also holds the one contract between a contingency rule and the sealed content it acts on: `effectCanActOn` is read by the validator and by the engine, so a rule cannot be accepted by one and dropped by the other. **Every word the app uses is written down here as a value**, and the types are derived from them: the day types, the overrides, the phases, the modes, the personas, the rarities and the states of the day, the quest, the dungeon, the plan and the interrupt. The readers that check a stored value, the tables of transitions, the repair and the frozen prompt all read these lists, so a state the engine gains cannot fall behind in one place. The rarity tiers are the engine's own: the theme reads the list and has to paint every tier, and the compiler says so if one is missing. |
| `src/engine/budgets.ts` | Code-owned tuning numbers: limits, ceilings, odds, modes, safety floor. The level curve is a function with a ceiling, not a table: the cost of a level grows by 1.35 and stops at a million XP, so the totals stay exact and the levels never stop counting. The class rules live here too: a week between two classes and ten cleared quests behind the new one. The market's effect bounds live here as well, so the prompt that teaches them and the validator that enforces them read the same number. The safety floor's words live here as well, so the frozen prompt and the core file on the device say the same thing. **The model's own budget lives here too**: what one call may cost, what one night may cost, what one month may cost, and how many calls a night may make. The numbers are the size of the request the app actually makes — a full night measures about eleven thousand tokens — so the ceiling fits a real night and refuses a prompt that has grown into a wall. |
| `src/engine/planSchema.ts` | The zod shape of a plan. The contract between brain and stage. The marks code owns are not in it: the plan's state, the fallback flag, the moment the day was amended and the reveal mark are stripped from the model's answer, because a model that writes them would set the app's own state. The dungeon's entry condition is one of the conditions code can evaluate, so the field the model writes is the field the engine runs. **The ids have a shape**: an id is a key in the engine's tables and part of the path of every issue, so it is held to sixty-four characters of letters, digits, dashes, underscores, dots and colons, and every id that points at one is held to the same rule. |
| `src/engine/sanitize.ts` | **What the app does with text it cannot trust.** The model writes text the app renders, files and reads back, so it is put on one line before it is any of those things: the control characters and the line breaks go, the marks that are read but not seen go, and the runs of whitespace become one space. A body keeps its lines and loses the breaks inside them, a note is one line and is cut at a character boundary, and a walk over an answer the app has not looked at yet counts what it changed. Pure, so a test can ask what it does to a string. |
| `src/engine/validator.ts` | Bounds, budgets, safety floor, anti-repetition, scaled-down fallback. The question card checks live in one place and run over the plan's cards and the cards inside sealed events. The per-quest rules run over **every** quest the day carries, visible or sealed: a sealed quest is a quest like any other once its event fires. The effort cap is read from `effortCapMinutes`, so the override moves it in code and not only in the prompt. The dungeon is checked like the quest (plan.md 17): a dungeon that already ran, or one that is too close to a recent one, is refused. Every table the engine keys by an id is checked for a repeated id, every condition is checked for a clock, a count and a quest that exists, and the dungeon is checked as a dungeon: its floors belong to it, its window covers its deadlines, its reward sits inside the ceiling and the daily budget, and its rank is no more than one step above the user's own. The copy rules run first, so every check below judges the copy the user will actually read; the notes they leave reach the next night capped at six. **The text is put on one line before the schema sees it**, so a title cannot break the screen or the memory file it is filed in, and **every issue leaves on one line**, so a note that travels into the next prompt cannot become a section of it. The keys of the reply lines are held to the rule the ids are held to. |
| `src/engine/copy.ts` | The copy rules of design.md 16: what a piece of copy may be, what it breaks, and how it is put back. One walk over every string the user can read, so the checks and the repairs cannot drift: a shouted word is put in sentence case, the currency's name is put in lower case, a title's function words are lowered, and an exclamation mark in the System's voice becomes a full stop. Nothing is cut — a title that is too long is a warning for the next night. It also owns how a number and its noun are written: the plural, the verb that agrees with it, and the unit of a target put back into the number it belongs to, from a short table of the units the app knows. |
| `src/engine/economy.ts` | XP curve, levels, ranks, rolls, rewards, penalties, streak. The level maths reads the curve, not a table, so a level past the old hundred-level cap still counts and the XP floor keeps rising with it. A rank drop is taken from where the rank is now, so every missed day drops one step and a drop is only given back by levelling up. The weekly room only moves forward: a loss that is priced late is charged against the room that is left and never opens it. |
| `src/engine/stateMachines.ts` | Quest, dungeon, day and plan transition tables. |
| `src/engine/timers.ts` | Clock helpers, local date keys, quiet hours measured to the minute, expiry, the awake time left, date and week keys, the morning a notice is about. A "finish by" deadline is read on the day the quest belongs to, so it cannot roll over into the next day, and a day key can be asked for the week it falls in, so a missed day is priced in its own week. It also owns what a day and a clock are: `isDateKey` knows that "2026-02-30" has the right shape and is not a day, and `minutesOfDay` reads the local clock of a moment, which is what every window is measured against. |
| `src/engine/gates.ts` | Rarity odds, pity, duplicates to shards, the fallback to the richest rarity below the drawn one, the guaranteed shard-exchange pull, and the set that is open: a new set unlocks only after the last one is finished (plan.md 9.4). The exchange never draws a collectible the user already has, and a finished set is one the collection can name. |
| `src/engine/gatePool.ts` | The starter Gate pool, the merge with the AI's pool, and the codex sets the pool implies. A set's size is its contract: the merge only ever grows it, so a night that holds fewer entries of a set cannot make the set "finished" early. `mergeCodexSet` is the one rule for a set the AI named: the size grows, the line is never emptied and an authored name is not up for renaming. |
| `src/engine/overrides.ts` | The user overrides: what each one voids, holds back or quiets, what the planner writes around it, and the effort cap the override moves (`effortCapMinutes`). |
| `src/engine/planIds.ts` | The day-scoped identifiers: which ids belong to one day, and the renaming that keeps two days in the book from sharing one runtime table. The app's own renames — a fallback, a day-scoped copy, a reroll — stay inside the bound the schema holds the model to, so a renamed plan still passes the validator the next time it is checked. |
| `src/engine/planBook.ts` | The plan book: how a day written ahead of time waits for its date, how the days a request did not answer are filled in, how a day that has not opened yet is replaced by a rewrite, and how a plan stored by an older build is repaired when it is read back. A stored plan is put back on one line as it is read, so a save written before the app cleaned its own text cannot carry a line break into the screen or into the memory. An override belongs to the day it was set on, so the starter plan of a later day is a normal day. |
| `src/engine/market.ts` | Prices and purchases: the price bounds and the purse. What a bought item *does* belongs to the world, because an item can change the day, the quests and the collection — not just the purse. |
| `src/engine/digest.ts` | The day digest compiled for the planner. It carries the need the day served and the need each quest served, so the weekly review can check the balance of the needs (plan.md 10.4), and the dungeon theme, so the anti-repetition can compare the dungeon (plan.md 17). It also reads a stored day back: a day written by an older build is repaired, not dropped. **The words it carries are one line each** — the title, the focus, the vote, the user's own note — because the files it is filed into are line-based and a line that breaks is two records. |
| `src/engine/calibration.ts` | Scores the last fourteen closed days against the mode's target and writes the verdict the planner reads. |
| `src/engine/similarDays.ts` | The past days that look like the day that closed (plan.md 6.3 step 2, 17.6): the words of the focus and the titles of the quests, with the need and the kind of day as the rest of the score. Pure, so the evidence the planner reads can be held by a test. |
| `src/engine/taper.ts` | The world phases and the fading of the game layer (plan.md 9.6, 10.7). |
| `src/engine/reviewSchema.ts` | The shapes the weekly review and the Awakening hand back, with the bounds code owns (plan.md 10.1, 10.6, 13, 17). Both answers have to carry something: an empty answer is a call that did not happen, not a review that learned nothing. The text in them is put on one line before it is checked, so a pattern or a piece of evidence cannot break the file it is filed in or the prompt it is read back into. |
| `src/engine/starterPlan.ts` | The locally authored plan used when no model is reachable. It honours the override: a light day, no question card where the override holds the questions back, and no stake where the stake is voided. Its dungeon is ranked where the user stands, so the letter beside the dungeon's name means what it says on the first day as well as on the hundredth. |
| `src/engine/questions.ts` | The question cards: which card an id belongs to, what the user picked, and the hidden reason that says where the answer is filed. A ranking keeps its places; a limit of zero asks for nothing. |
| `src/engine/world.ts` | The world state and the day loop: plan lifecycle, quests, dungeons, interrupts, close, return, the mid-day rewrite, economy actions, the shelf of the market. It owns the boss floor rule and the day that is being closed, and every state it writes goes through the state machine. A day goes live once and is closed once: the engine refuses the second of either, because the digest is the record and the work of a live day is the user's. The weekly review adds at most one new stat a week (plan.md 7.5) and the Awakening at most three (plan.md 7.5). A class change is gated: a week between two classes and ten cleared quests behind the new one. The unlock window is a queue: every earned title or class gets its moment, and a finished set grants a title of its own. The engine reads no clock of its own: every event is stamped with the clock the caller passed, the streak follows the days rather than the order of the calls, and a quest accepted after its deadline is over rather than on the clock. The dungeon has a door: its window and the entry condition it waits for, and the engine says which of the two is holding it. A cleared dungeon pays its own reward, and one that was half walked pays nothing. The shelf goes down with the day that stocked it, and a pass for a day that is over is refused before the coins are taken. `lightenDay` is the day bending around an override with no model behind it: the shape of the day is code, so the code scales it down. What a quest paid is asked of the engine, never re-derived by a screen: the purse is the record, and the record is reconstructed from the reward, the roll and the half payment when an older day did not keep one. |
| `src/engine/invariants.ts` | The world's rules about itself: whether a world is still a world, and the repair that puts a broken one back together. Pure, so a test can ask after every step of a day. The migration repairs the world as it reads it. Every word it checks the world against is read from `src/engine/types.ts`, so the checker cannot fall behind the engine it checks. |
| `src/engine/tokens.ts` | **The token ledger.** What a call is worth (a character count divided by four, because there is no tokenizer on the phone), what is left of the day's, the night's and the month's budget, and the recording of what a call really cost. The ledger lives in the world, so a budget survives a restart. A provider that reports no usage is counted by the estimate instead: a call that costs nothing in the ledger would let a night spend without end. |
| `src/engine/personas.ts` | The three persona style guides — the System, the sarcastic one and the cute one. They are rules and not calls, so they live in the engine: the memory layer seeds the same guides onto the device as core files, and it reads them from here rather than from the module that talks to the model. |

### `src/ai/` — the brain

| Path | Purpose |
|---|---|
| `src/ai/personas.ts` | The one block that carries a persona guide into a system prompt. The planner, the weekly review and the Awakening used to assemble it three ways; they all read it here now. The guides themselves live in `src/engine/personas.ts`, because they are rules and not calls. |
| `src/ai/client.ts` | OpenAI-compatible client, JSON extraction, and the rule for when there is a model to talk to. The deadline covers the whole exchange, and a call that was cancelled before it started does not start. The request is sent in the shape the provider takes: a refusal that names a parameter buys one more shape, inside the same deadline. The shape of the planner settings is not declared here: it belongs to the domain that owns the user's settings, and the client reads it from there. There are two doors: `completeStructured` sends a shape of its own, and `completePlan` is the plan's door built on top of it. |
| `src/ai/shapes.ts` | The shapes the app asks the model for: `plan`, `plan-set`, `weekly-review` and `awakening`. Each is built from the schema that checks the answer, so the shape the provider is given and the shape the app accepts cannot drift apart. The plan's shape is built from the input side of its schema and the review's from the output side: the plan has a field the model may leave out, and the review's free text carries its bounds on the output side. The keywords a provider may refuse — `$schema` and `default` — are dropped on the way out, and a field that is *named* `default` is not the keyword and stays. |
| `src/ai/providerCompat.ts` | What a provider will accept, away from the network: the endpoint as the user typed it, the refusal it sent back, what the app learned about it, which hosts are the user's own, and whether the connection is encrypted. The rules are pure, so they are tested without a server. |
| `src/ai/planner.ts` | The nightly planning flow: pre-digest, prompt, validate, retry, fallback. The prompt is a pure function of its parts, so it can be read in a test. The two-day plan set. The mid-day rewrite, which carries the reason it happened. The weekly review. The on-device tags, including the mood the user tapped and the usage patterns of the day. The override is applied to the day it was set on: a plan for tomorrow is written without it, and in a two-day answer only the first day carries it — the second day is a normal day and is judged by the normal rules. The planner is given the override by its caller, so it never reads the phone's clock to work out which day it is writing. The prompt carries the stats the System invented, and the dungeon that ran recently, so the day is written from the progress that came before it. The votes the user has cast are in it too, so the model writes the next day in the same story. The handoff the last runs left behind is in it, and the past days that look like the one that closed: the two are what lets a run start from the last run instead of from the whole history. The system prompt is the one the other two calls use, and the prompt is told which signals the user shares, so a quest is never verified by a signal the user did not open. **The notes that travel into the next prompt are one line each**, so an issue that names something the model wrote cannot become a section of the prompt the model was never given. **The review is asked for in its own shape**, so a provider that follows the schema answers with a review and not with dungeons; and the answer it hands back is the type the engine reads, with no cast in between. **Pass 63 gave the night a budget and made the prompt stop growing.** Every call is asked before it is made — the nightly plan, the weekly review and the distillation — and the answer that comes back is counted on the world's ledger. A call that does not fit is not made: the day falls back and says which of the three failures it was. The prompt is bounded: the sets that still matter are carried in full and the rest are named, the reading carries eight lines a group, and the retry asks for a fix without paying for the whole world again. **Pass 62 made the profile that leaves the phone the profile the model reads.** The prompt was handed the world's own profile object: the id, the timestamps, the flags, the mode and the persona, every night. `profileForModel` builds the profile the model reads, and the bookkeeping stays on the device. |
| `src/ai/awakening.ts` | The awakening distillation: one call that reads the letter and writes down the profile, the needs map and the first stats. It starts from the same system prompt as the other two calls, and it is asked for in its own shape — a provider that follows the schema answers with a profile and not with a dungeon. |
| `src/ai/prompts/frozen.ts` | The frozen system prompt. The tool contract is written out of the tool layer's own list, so the prompt and the app cannot disagree about what the model may do. The states are written out of the transition tables and the word lists the code owns, and the modes, the economy and the screens are named, so the prompt carries the six things plan.md §15 asks it to carry. The safety floor's words live in the engine's own table of numbers and are re-exported here, so the prompt and the file on the device say the same thing. The gated tier says how the gated acts happen: the app issues them from the sealed content the model writes into the plan, under the day's budgets and the cooldowns. `systemPromptFor` puts the persona guide behind the frozen block: the persona can change, and the frozen block has to stay the same on every call for the provider to cache it. |
| `src/ai/prompts/tasks.ts` | The nightly planning, weekly review and awakening task prompts. Every shape the schema accepts is taught here, and every number comes from the engine's own table. The dungeon's entry condition is taught as the condition object the schema takes, and the prompt says where the user stands, so the rank the model writes is the rank the validator allows. An override names the day it belongs to, and the effort cap is taught per day, so the two days of a two-day answer are each told the number code will enforce for them. The verification methods are the ones the user has opened: a quest verified by a signal the user did not share is refused by the validator, so the prompt teaches the closed signal as a fact. The template teaches the standalone quest as well as the floor, because a quest outside a dungeon copied from a floor belongs to a dungeon that does not exist. **The shape of an id is taught too** — short, plain and without spaces — and the strings of the plan are one line each, so the model is not left to guess either. **The rule that refuses an empty answer is taught too**: the schema refuses a review or a distillation that carries nothing, and a rule the model cannot see is a rule it cannot follow. |

### `src/memory/` — the file-based memory

| Path | Purpose |
|---|---|
| `src/memory/files.ts` | File model, size budgets, section reads, patch writes, the seed folder, the repair that reads the stored files back, and the migration that adds a file a later version introduced — and a section one later version introduced inside a file that already exists. Every file starts with its one-line description header (plan.md 12.3), so a file that is read on its own says what it is, and the header is kept in step with the description. `user/identity.md` holds the votes the user's cleared quests cast. A section read says which one it is: a section that is not there and a section that holds nothing are two answers, and `readSection` returns `undefined` for the first and an empty string for the second. The seeded core files are written out of the code that owns them — the persona guide of a persona is the guide the prompt sends, and the safety floor is the floor the prompt carries — so no file on the device points at a page the model cannot open. **What is written into a file is cleaned on the way in**: a body keeps its lines and loses the marks that are read but not seen inside them, so a file that is read a line at a time stays a file of records. |
| `src/memory/map.ts` | The regenerated MAP and the tiny state snapshot. |
| `src/memory/search.ts` | The one retrieval rule: the tool the AI calls and the pre-digest the planner runs draw from the same pool, with the same floor and the same word gate. A hit is a line, not a file (plan.md 17.1). The raw archive and the frozen core are out of the pool: the archive is what the summary stands for, and the rules are already in the frozen prompt. |
| `src/memory/tools.ts` | The tool layer with permission tiers, budgets and read-before-write. The gated tier spends the live day's ledger, and the cooldown it reads is the world's decline cooldown — the tool layer does not hand out a silence of its own. What the run remembers is what it has already fired, so one interrupt cannot be spoken twice out of one budget. The free tier can search the memory by meaning. A note is filed inside a section of its file, not past the last one. `TOOL_CONTRACT` is the contract the frozen prompt writes out, so the prompt cannot name a tool the app does not have. `memoryTools(files)` builds a tool layer over a set of files, so the journal and the store do not each write the same five lines of tool state. |
| `src/memory/journal.ts` | Folds a closed day, the live world, the profile, the needs map, the stats, the lore, a question answer, a Gate pull and a weekly review into the memory files. The logs roll over instead of filling up: every log the app writes on its own is trimmed so the newest line always goes in, and the line goes into the section the log is named after. The handoff is written twice: the day close writes what happened, and a planning run writes the day it planned and the reason — so the next run starts from there (plan.md 12.3). The identity votes of the cleared quests go into `user/identity.md`. The titles and the class have one writer — `journalTitles` — so a title from the Awakening, from a weekly review and from a finished set all land in the same place. The user's own words are never cut to make room: the list is the record, and the room comes from the section that grows without a bound. The schedule carries the quiet hours its own description promises, and the stage is written either way — the quests that are on it, or the line that says nothing is. **Every record it writes is one line**: the words it interpolates are put on one line before they are written, so a title with a line break in it cannot become a second record in the user's own memory, and an answer the user typed over two lines is filed as one answer. **Pass 62 filed an answer only where it will survive.** The filing map pointed at the profile file and the needs map, which are the mirror of the world and are rewritten from it, so an answer filed there was wiped by the next write. Only the goals file and the answers log receive answers now. |
| `src/memory/embeddings.ts` | The embedder, the cosine index and the rebuildable sidecar. The search can look inside a known set of ids. |
| `src/memory/compact.ts` | Memory compaction: merges near-duplicate observations and trims the logs that would otherwise fill. |
| `src/memory/review.ts` | What the weekly review is given to read: the files it needs, in the order it needs them, and the whole bounded. The raw archive and the frozen core are out — the archive is what the summary stands for, and the rules are already in the frozen prompt. A file that does not fit is cut, and the cut says so. |

### `src/state/` — app state and persistence

| Path | Purpose |
|---|---|
| `src/state/store.tsx` | React store over the pure engine, with actions and persistence. The quest actions answer with what the quest did to the rank, computed from the live world. It writes the world down when the app goes to the background, so a debounced save the platform cancelled does not cost the session. The planning calls go through the queue, so two callers never buy two model calls for the same day. One clock stamps every write the store makes. The override is the user's own word: with no model behind it the day is scaled down by the engine, and with one the day is rewritten — including a day that is still waiting in the book, which is replaced rather than amended. Every day that lands is handed off, the starter ones included. **The planning flag belongs to the app and not to the world**: "a call is in flight" is true only while this process is alive, so the store keeps it in a counter and the user's saved file is not rewritten twice a night to say that the app is busy. **Pass 62 gave the user the record and the review a bound.** The store can rewrite the letter and can take back one line of the System's picture of the user, and the review is given the files it needs and not the whole brain. |
| `src/state/persistence.ts` | AsyncStorage persistence of the world and memory; SecureStore for the API key; the migration that repairs a world — and the plans and the days inside it — written by an older build. The world and the memory are read on their own, so one broken file is one broken file, and every collection inside the world is read defensively, so one broken field is one broken field. The shelf is renamed as it is read, so a world saved under an older name for the market effect comes back holding a shape the code can read. A field the app no longer owns — the planning flag — is taken out on the way in, so it does not stay in the user's file forever. The write answers: a device that refused it is said out loud. The world goes down before the mirror does, so a mirror the device would not take cannot cost the user the days they cleared. **Pass 62 moved the model's lines into the reading on the way in.** The picture the app keeps on the user used to sit in the profile itself; a save written before the move carried the model's lines in the old places, and the read took the saved profile as it came. The migration takes them out and puts them in the reading, once, and the user's own words are left where they were. The ordinary store never holds the key: the plain copy an older build left there is taken out and thrown away. **Pass 62 moved the model's lines into the reading on the way in.** The picture the app keeps on the user used to sit in the profile itself; a save written before the move carried the model's lines in the old places, and the read took the saved profile as it came. The migration takes them out and puts them in the reading, once, and the user's own words are left where they were. |
| `src/state/planQueue.ts` | The planning queue: one model call at a time, and one call per day. A request for a day that is already being written joins that call. Pure, so the rule can be held by a test. |

### `src/services/` — the IO around the engine

| Path | Purpose |
|---|---|
| `src/services/notifications.ts` | Channels, the morning notice, the open-day notice, the interrupt notice, tap handling. The channels are private, so the lock screen shows the app's name and not the System's line, and the exact-alarm permission is asked for where the notices are turned on. |
| `src/services/haptics.ts` | The one place a haptic is fired. Owns the on/off preference so the Settings switch is honest, and the heavy-success beat of design.md 9. |
| `src/services/scheduler.ts` | The background auto-run task that closes and plans the night. It writes in two phases: the close goes down before the model is asked anything, and the plans are staged into the world read again afterwards, so a killed task never costs a day and the app's own work is never thrown away. Every day of the window is handed off, the starter ones included. The worker writes only when it has something to say: the path that finds the auto-run time has not come writes nothing at all, and the days the user was away are marked on the world that is on the device now, not on the copy the task started with. The app owns the file; the worker is a guest in it. The worker's night is a night like any other: what it cost is written on the world it reads again after the call, and so are the notes of the plan it wrote, which used to be written on the copy the task started with and thrown away. |
| `src/services/signals.ts` | Reads the usage and health digests when the day closes. The usage window is the day itself. The reads are bounded: a bridge that does not answer must not keep the user on the Complete Day screen. |
| `src/services/interrupts.ts` | Delivers an interrupt: native overlay, then route, with the notification beside the route and never in front of it. The overlay and the notification are bounded, so a device that does not answer cannot swallow the interrupt. |
| `src/services/deadline.ts` | The bounded wait: every device call the day depends on is given a deadline and a fallback. A promise that never settles is not an error, and the day must not wait for one. |
| `src/services/navigation.ts` | The three ways the app moves. The way out of a screen: back when there is history, the Space when there is not. The dock: a destination is a peer, not a history, so it is pushed as a singular route and the stack holds one copy of it. The end of a flow: the ceremony, the return and the reveal land on a screen without leaving a trail behind the back gesture. |
| `src/services/touch.ts` | The touch bus: every touch in the app, so the dock can hear the user come back to the screen. |

### `src/components/` — the design system

| Path | Purpose |
|---|---|
| `src/components/Text.tsx` | Typography component and the System line. |
| `src/components/Button.tsx` | Primary, system, secondary and quiet buttons with press springs and haptics. |
| `src/components/Surfaces.tsx` | Chip, currency chip, shape card, numeral, progress, switch, notice, selectable shape. |
| `src/components/Forms.tsx` | Input and bottom sheet. The sheet carries its own gesture root. The field carries its own accessible name; the floating label is a picture of it. |
| `src/components/Ranking.tsx` | The ranking answer: 56-pixel pills, drag to reorder, the handle only while dragging. |
| `src/components/SliderAnswer.tsx` | The slider answer: a thick pill track, a bone thumb, drag to set the value. |
| `src/components/Shell.tsx` | The screen shell and the floating dock. The dock owns the route map and listens to the touch bus. |
| `src/components/Background.tsx` | The background: one Skia canvas with the gradient and the tiled grain, drifting slowly and pausing when the app goes away. |
| `src/components/Glow.tsx` | The soft ember glow behind the Core: a radial gradient, not a disc. |
| `src/components/motion.tsx` | The shared entrances: the rise every screen uses, and the System line that rolls when it changes. |
| `src/components/Glyph.tsx` | Solid filled SVG glyphs. |
| `src/components/Moment.tsx` | The three-beat moment choreography. It ends once: the callbacks are read through refs, and a skip takes the timers back. It owns the haptic of the moment, so no screen plays one of its own. |
| `src/components/core/Core.tsx` | The Core: Skia morph, breathing, liquid fill, interaction. A button on the Space, a picture of the System everywhere else. |
| `src/components/core/geometry.ts` | Sampled outlines per rank and the point interpolation. |

### `src/domain/`, `src/hooks/`, `src/native/`

| Path | Purpose |
|---|---|
| `src/domain/selectors.ts` | Pure view models: the Space line, the primary action, the close state, the plan on show, the plan the reveal shows, which floor of a dungeon is the boss, whether a plan waits in the book or goes on the stage, and which interrupt the System asks next — one question at a time. The shape of the Core is read from the theme's own list of looks, so the rules of a screen do not depend on the drawing of the Core, and the planning flag is passed in rather than read out of the world: a call in flight is true only while this process is alive. |
| `src/domain/planning.ts` | The questions the store asks before it calls the model: may this day be planned, may this day be rewritten, how many wakes the day has spent, and which days one call covers. Pure, so the rules the app acts on are held by tests. A day that is waiting for today may be rewritten — the user reports illness before the day opens — and a day that waits for tomorrow may not. |
| `src/domain/replies.ts` | The reply-line picker: which pre-written line the System says after a quest ends. |
| `src/domain/lines.ts` | The System's own lines: the interrupt line, written by the plan or derived from the condition, and the line that says why a dungeon is shut — the hour it opens, or the moment it waits for. |
| `src/domain/currency.ts` | The amounts in plain text, for the overlay and the notification: "40 xp · 20 gold · 1 key". It also writes the unit, so the number and the word beside it always agree: one key, four keys, and the chip a screen reader hears says the same thing the screen shows. |
| `src/domain/insight.ts` | The line at the close of the day: the two-hour window the user's work actually gets done in, counted from the hours the quests finished. The tally on the screen already says how many floors were cleared, so the line is only there when it has a fact to add. Pure, so the line can be held by a test. |
| `src/domain/answers.ts` | The rules behind the two answer cards: the ranking's order (nothing lost, nothing twice) and the slider's bounds (never off the track, always on the step). Pure, so the cards can be tested without a renderer. |
| `src/domain/routes.ts` | The route behind each dock destination. The dock is the same on every screen, so the mapping lives in one place and not four times over in four screens. |
| `src/domain/flow.ts` | The rules of the flow between screens: the first run goes to the Awakening, the dock does not move to the screen it is already on, and a tapped notice only opens a screen while the interrupt it points at is still waiting. Pure, so the flow can be held by tests. |
| `src/domain/hydration.ts` | What the app knows before it opens: how the read of the world ended, whether the world in memory belongs to the user, the line the Space shows when it does not, and what the storage row says. Pure, so the rules the app opens on can be held by tests. |
| `src/domain/settings.ts` | What the Settings screen says about the app: what it has written, the goals it counts, the size of the record it keeps on the user, the mode and the persona it is running, the plan it will write and when it will show it, what the worker is doing, the three permissions the device granted, whether the last write was refused, and which planner settings the app keeps after a refused write. The shape of the planner settings is declared here too — the endpoint, the model, the key and the two numbers — because they are the user's settings and not the client's business. Pure, so every value the screen shows can be held by a test. |
| `src/domain/lines.ts` | The System's own lines: the line the takeover opens with, the reason a dungeon is shut, and the shape of the day ("3 floors and 1 quest today."). The numbers and the nouns are written by the house rule in `src/engine/copy.ts`, so a line cannot say one thing with its number and another with its noun. |
| `src/domain/profile.ts` | The record of the user: the user's own words and the System's reading of them, put side by side for the planner, for the files and for the screen that shows them. It is where the two are merged for the prompt and where the record is grouped for the sheet, so the screen and the planner cannot disagree about what the app knows. Pure, so the rules of the record can be held by tests. |
| `src/domain/usage.ts` | What the model's calls have cost, in the words the Settings screen says: today's spend, the month's spend, the calls, what is left tonight and what is left this month, and the three ceilings. The numbers are written by one rule — figures, with the noun in agreement — so the sheet has no arithmetic in it and the wording can be held by a test. A budget the user cannot see is a budget the user cannot trust. |
| `src/domain/verbs.ts` | The decisions the verbs make before they act: whether the day can still be closed, whether an answer to a card is a new one, and what the user's override does to the day. Pure, so the rules the screens act on are held by tests instead of being written inside the store where nothing could ask about them. |
| `src/hooks/useCountUp.ts` | The count-up used by the ceremony numerals. Takes a delay so the rewards line up one after another. |
| `src/hooks/useAmbientPhase.ts` | The ambient clock: one phase, thirty frames a second, stopped when the user cannot see it and never reset. The background grain and the Core's breathing share it. |
| `src/hooks/useReducedMotion.ts` | The one reader of the system's reduce-motion setting. The Core, the moment and the background all answer it here. |
| `src/hooks/useAppLifecycle.ts` | Notifications, auto-run, expiry, missed days, interrupt delivery, the wake triggers. The System asks one question at a time: while an interrupt it already asked is still waiting for its answer, it does not ask another one. **The stage belongs to the app.** It is mounted by the root layout, above the navigator, so it runs on every screen and survives the ones the app replaces. |
| `src/hooks/useAppForeground.ts` | The one way to be told that the app is in front of the user again. A permission can be granted or revoked in the system settings while the app is in the background, so anything the screen shows about the device is read again on this transition. |
| `src/hooks/useSignalSync.ts` | Reads the system permissions when the app comes back to the foreground. |
| `src/native/index.ts` | The typed bridge to the Kotlin `SystemNative` module. Every call degrades safely, and every wait is bounded: the Health Connect question is given a minute, so a screen that never comes back does not leave the switch waiting. |

### `native/` — the Android bridge (Kotlin)

| Path | Purpose |
|---|---|
| `native/system-native/SystemNativeModule.kt` | Usage Access, Health Connect, overlay, battery exemption, the usage digest. The takeover's decision names the interrupt on the screen, so an answer can only ever belong to the question the user was asked. The usage grant is the user's decision and nothing else, and the bridge reads the window it was given. |
| `native/system-native/SystemNativePackage.kt` | The React Native package registration. |
| `native/system-native/InterruptOverlay.kt` | The native overlay interrupt, drawn with the design tokens. A takeover, not a card: the field is the whole window, and the consequence sits under its own choice. |

### `plugins/`

| Path | Purpose |
|---|---|
| `plugins/withSystemNative.js` | The Expo config plugin: permissions, the Health Connect provider's visibility, the Gradle dependencies the bridge itself calls, release signing, lint gate, package registration, the copy of `native/system-native/` into the generated project. **The manifest edits are a pure function of the manifest element** (`applyManifest`), because the manifest mod hands over the whole *document* and the manifest is one child of it: a permission written to the document lands outside the `<manifest>` element, where the `android` namespace is not in scope and the merger refuses to parse the file. The minifier is not written here at all — `expo-build-properties` owns it, and a test says the plugin must not mention it. Nothing is minified: R8 does not run, the resource shrinker is off, and the bundle is left as the bundler writes it, so the plugin writes no ProGuard rules and no bundler flags either. The plugin also gives the workshop build its own id (`applicationIdSuffix ".dev"` in the debug variant) and its own name on the phone ("The System (dev)", written into the debug source set), so the debug APK can never replace the app the owner lives in or write over its history. |

### `tests/`

| Path | Purpose |
|---|---|
| `tests/record.test.ts` | The record of the user: the user's words and the System's reading kept apart, the letter that was rewritten and the reading that grew old, the line the user took back, the profile that leaves the phone, and the week of memory the review is given. |
| `tests/fixtures.ts` | A valid plan, a full plan with a dungeon, hidden content, an interrupt, cards, a shelf and a Gate pool, and a minimal world for the tests. |
| `tests/contract.test.ts` | The boundary between the model and the app: the schema and the types agree field for field (checked by the compiler), the marks code owns are stripped, the answers have to carry something, and the identity votes reach the memory and the next prompt. |
| `tests/planning.test.ts` | The planning guards, the planning queue and the bounded wait: what the app asks the model, when it may ask, and how many calls one day may buy. |
| `tests/invariants.test.ts` | The world's rules about itself: every rule broken on purpose, and the rule that catches it named. Plus the repair that puts a broken world back together. |
| `tests/fuzz.test.ts` | A day and a week driven at random with a fixed seed, and the world asked after every action whether it is still a world. |
| `tests/validator.test.ts` | Schema, bounds, budgets, safety floor, anti-repetition, fallback. |
| `tests/economy.test.ts` | Level curve, ranks, rolls, reward payouts, penalty caps, streak. |
| `tests/stateMachines.test.ts` | Legal and illegal transitions for every machine. |
| `tests/world.test.ts` | The day loop, the return flow, sealed events, the question queue, the floor lock, the user overrides, the mid-day rewrite, the Gate, the market and the weekly review. |
| `tests/quest.test.ts` | The quest window's rules on their own: what the clock decides, and what the two-minute version is worth. |
| `tests/dungeon.test.ts` | The dungeon: its window, its entry condition, its rank and its reward — the fields plan.md 7.2 gives the dungeon and the engine now runs. |
| `tests/gates.test.ts` | Odds, pity, duplicates, the rarity fallback, the guaranteed pull, the pool merge, market purchases and price bounds. |
| `tests/timers.test.ts` | Quiet hours measured to the minute, expiry, the awake time left, date and week keys, the plan window, the digest. |
| `src/memory.test.ts` | Files, the map, the tool tiers, embeddings, the pre-digest, the handoff, the logs and the journal. |
| `tests/similarDays.test.ts` | The past days that look like the one that closed: the finder, the floor, and the line the prompt carries. |
| `tests/selectors.test.ts` | The view models: the current plan, the next plan, the Space line, the close state. |
| `tests/awakening.test.ts` | The awakening distillation: the profile, the needs map, the stats, the titles and their bounds. |
| `tests/sealed.test.ts` | The sealed quests: the reveal, the lifecycle, the payout, the stakes and the merge of a rewritten day. |
| `tests/starterPlan.test.ts` | The starter plan always passes the validator. |
| `tests/planIds.test.ts` | The day-scoped ids: two days in one book, the renaming, and the live ids a rewrite may not take over. |
| `tests/digest.test.ts` | The day digest (the sealed quest, the removed quest) and the weekly-review prompt (the week, the memory). |
| `tests/replies.test.ts` | The reply-line picker: every variant, and the quest that has not ended. |
| `tests/budgets.test.ts` | The ledger of the live day: the caps, the hidden quest, the rewrite and the gated tool tier. |
| `tests/planBook.test.ts` | The plan book: a day that waits for its date, a day that stays in the book, and a stored plan that is repaired when it is read back. |
| `tests/provider.test.ts` | The provider: when there is a model to talk to, and which endpoints need no key. |
| `tests/dodges.test.ts` | The dodge: the stake, the returned quest, the broken dungeon and the collapse. |
| `tests/codex.test.ts` | The Gate and the collection: the stamp on a win, the filing, the budget, the prompt and the opt-out. |
| `tests/questions.test.ts` | The question cards: the label of an answer, the hidden reason, the filing and what the planner reads. |
| `tests/calibration.test.ts` | The calibration verdict the planner and the review read. |
| `tests/taper.test.ts` | The world phases and the fading of the game layer. |
| `tests/reviewSchema.test.ts` | The shapes the review and the Awakening have to answer in. |
| `tests/scheduler.test.ts` | The auto-run worker: the close, the fallback when the model is down, and the setting that stops it. |
| `tests/persistence.test.ts` | What survives on the device: the provider settings, the key, and a secure store that cannot be reached. |
| `tests/planner.test.ts` | The nightly call: which plan belongs to which day, what the retry prompt carries, and what a thrown-away attempt leaves behind. |
| `tests/prompts.test.ts` | The seam between the prompts and the schemas: every contingency effect, every card type, every bound the code enforces is taught, the number in the prompt is the number in the engine, and the three prompts name the same fields their schemas name — so a prompt and a schema cannot drift apart without the test naming it. |
| `tests/providerCompat.test.ts` | The provider rules: the endpoint as the user typed it, the local model, the refusal that names a parameter, and what the app remembers between calls. |
| `tests/providerShapes.test.ts` | The shapes a request can be sent in: the token limit moves, the structured-output mode goes away, the temperature goes away, and a refusal that is not about a shape is not retried. |
| `tests/motion.test.ts` | The motion rules: the stagger stops after six items, the exit is quicker than the entrance, and the Core carries the glow its state asks for. |
| `tests/touch.test.ts` | The touch bus: every listener hears, a listener that walked away stops hearing, and one broken listener does not silence the others. |
| `tests/contrast.test.ts` | The palette against design.md 17: every tone on every surface it is allowed on, the containers that carry their own text, and the ink on bone and ember. |
| `tests/fontScale.test.ts` | The type scale: nothing below twelve, the room a block of text needs at 130%, and the floating label's travel. |
| `tests/answers.test.ts` | The rules behind the answer cards: the ranking's order and the slider's bounds. |
| `tests/routes.test.ts` | The routes behind the dock: every place goes to its own screen, and an unknown place goes to the Space. |
| `tests/springs.test.ts` | The spring table: the ratio becomes the damping coefficient, the spatial springs overshoot, and the effects springs never do. |
| `tests/surfaces.test.ts` | The tone rules: only the stakes may be clay, a selected shape is bone and ink, and a chip's text is never the colour of its own fill. |
| `tests/coreGeometry.test.ts` | The Core's geometry: the shape a rank wears, the sampled outline, and the morph that never crosses over the shape it is heading for. |
| `tests/overrides.test.ts` | The user overrides: what each one rules out, the effort ceiling, and the line in Settings that has to agree with the rules. |
| `tests/lines.test.ts` | The System's own lines: the derived line, the plan's line, the real number when the phone knows it, and the amounts in plain text. |
| `tests/personas.test.ts` | The personas: every guide has a voice, a rule and examples, and none of them attacks the person. |
| `tests/frozenPrompt.test.ts` | The frozen prompt: its six parts, the tool tiers, and the safety floor — written once and last. |
| `tests/awakeningModel.test.ts` | The distillation's model side: the call, the answer, and the failed calls that leave the profile as the user wrote it. |
| `tests/notifications.test.ts` | The notices: the private channels, the morning and the closing notices, the exact-alarm question, and the tapped notice that opens the right screen. |
| `tests/native.test.ts` | The bridge: every call with the native module, every call without it, and every call the device refuses. |
| `tests/nativeSource.test.ts` | The native bridge, checked from the outside: the rules a compiler would catch in the Kotlin, and the plugin run for what it writes into the manifest and the Gradle file. |
| `tests/haptics.test.ts` | The haptics: the switch that actually stops them, and the heavy impact that is followed by a success. |
| `tests/interrupts.test.ts` | The takeover: the lines it shows and the three delivery paths — the overlay, the screen, the notification. |
| `tests/signals.test.ts` | The signals: the usage and the health digest, read only when the user shared them, and carrying no package names. |
| `tests/navigation.test.ts` | The way out of a screen, including the screen that was opened with no history behind it. |
| `tests/flow.test.ts` | The rules of the flow between screens: the first run, the dock and the tapped notice. |
| `tests/fonts.test.ts` | The font mode: settled once, never moving back. |
| `tests/fontFiles.test.ts` | The font map against the type scale: every family has a file, every file is one the scale names. |
| `tests/themeBarrel.test.ts` | The theme's barrel: nothing lost on the way through, nothing added that the parts do not have. |
| `tests/designLaws.test.ts` | The design's laws, read against the sources: no border, no shouted label, no emoji, no console, and every glyph that is named is drawn. |
| `tests/copy.test.ts` | The copy rules of design.md 16: the checks, the repairs, the plan walk and the validator's handling of the persona. Plus the app's own copy, read from the sources: no exclamation mark, no placeholder tone, and no button of three words. |
| `tests/terminology.test.ts` | The words themselves: the app, the engine and the prompt speak of dungeons and not of chains, the prompt and the screen are checked against each other, the names that are proper keep their capitals, and the market effect that unlocks a dungeon is written with the name of the thing it unlocks. |
| `tests/progression.test.ts` | The economy and the progression: the unlock window as a queue, the bought boost on a partial quest, the shard exchange that never sells an owned collectible, the market that asks before it offers, the streak shield's one rule, and the title a finished set grants. |
| `tests/preShip.test.ts` | The pre-ship checklist, read against the sources: the radius scale, the touch floor, the metrics and the alphas that come from the table, one accent per screen, clay only for stakes, one primary action, the primary action out of the scrolling body, one focal card, no spring numbers outside the theme, the ambient layers that pause, and the moment that stays under two and a half seconds. |
| `tests/conformance.test.ts` | The last sweep: the plan's own state machine — the table the engine now runs — the week the review read, the plan that waits for its date, and the dead-export audit that reads every source and names anything exported that nothing reads. |
| `tests/settings.test.ts` | What the Settings screen says about the app: what it has written, the goals it counts, the mode and the persona, the plan and the reveal, the worker's line, the three permissions the device granted, the build without the bridge, and the refused write. |
| `tests/signalsConsent.test.ts` | The consent that follows the device: a grant turns a signal on, a revocation turns it off and drops the facts the app was holding, an opt-out survives a grant, and the world is returned unchanged when nothing moved. |
| `tests/voice.test.ts` | The System's voice: the number and the noun agree with each other, the day is named in floors and in quests, the interrupt's lines and the shut dungeon's line agree with what they count, and a scan of every source the app writes — the screens and the memory files — fails on a number in front of a plural noun, on the "noun(s)" form and on a plural written by hand. |
| `tests/verbs.test.ts` | The verbs: the override bends the day with a model and without one, the code floor is not a wake of the model, the day can close only once, and an answer to a card is new only the first time. |
| `tests/numbers.test.ts` | The numbers: what a quest paid and what the day's tally says about it, the unit of a target put back into its number, the streak the Space names, the count the Vault names, the handoff the planner reads, and the screens read from the source so the number and its noun cannot drift apart again. |
| `tests/hydration.test.ts` | What the app knows before it opens: the status of the read of the world, whether the world in memory belongs to the user, the line and the action the Space shows without it, the storage row's word, and the sources read for the splash that is held for the world, the write that is refused before it, the dock that is not drawn and the first run that never paints the Space. |
| `tests/architecture.test.ts` | **The layers of the app, written down as a rule.** The engine is a leaf and imports nothing that draws, talks to a device or talks to a model. The theme may read the engine; the domain may read the engine and the theme; the memory may read the engine; the AI may read all four. The state layer is reached through one named door per layer — the store for the screens and the hooks, the file for the worker — so nothing else writes the world behind the app's back. Every source file is read on every run, an import that crosses a line the app did not allow fails the test, and the imports are checked for cycles. Each of the three checks was verified against a deliberate crossing. |
| `tests/words.test.ts` | The lists the engine owns, compared against the tables that use them: every state the transition tables know is a state the engine owns, every state they can reach is one it owns, and the theme carries exactly the tiers the engine rolls — a tier the engine gains has to be painted. |
| `tests/untrustedText.test.ts` | **What the app does with text it cannot trust.** The sanitiser: the line breaks, the marks that are read but not seen, the runs of whitespace, the note that is cut at a character boundary, and the walk that counts what it changed. The ids: the space, the line break and the length are refused, the names the app writes itself are kept, and the plan still converts to the schema the provider is sent. The validator: a title with a line break in it comes back on one line, and every issue leaves on one line. The memory: a title with a line break in it is one record, an answer over two lines is one answer, and a line the model wrote is clean. The saved world: a stored plan and a stored digest come back with their text on one line. |
| `tests/modelShape.test.ts` | **The shape each call is asked for.** The planner asks for a plan and for a set of plans, the review asks for a review and the Awakening for a distillation — and the review's shape carries the review's fields and not the plan's. The shapes are the ones the schemas own, they carry the bounds the app enforces, and they carry no keyword a provider may refuse. |

### `scripts/`

| Path | Purpose |
|---|---|
| `scripts/generate-grain.mjs` | Writes the background grain tile. A fixed seed, a hand-rolled PNG encoder, so the file is the same on every build and can be regenerated at any time. |

### CI

| Path | Purpose |
|---|---|
| `.github/workflows/android-apk.yml` | Type check, engine tests, prebuild, and the debug and release APKs. Runs on `workflow_dispatch` only, with a `target` input: `debug`, `release` or `both`. |
| `.github/scripts/report-gradle-errors.sh` | Pulls the Kotlin and Gradle errors out of a build log, so the reason for a failure can be read from the job annotations and the job summary without a sign-in. Shared by the debug and the release build. |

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
| 5.1 The loop | done | `activatePlan` → play → `closeDay` → plan → the plan waits in the book for its date. A plan written for a later day is staged, not activated: the day opens when the user comes back for it. |
| 5.2 What Complete Day means | done | `closeDay` seals the day; the tally is per quest; the debrief is optional free text. The screen never claims the day is closed before the button that closes it has been pressed. **Pass 35 held the close.** A day is closed once: the close refuses a day that is already closed, because the digest is the record the planner and the review read and a second close wrote the day down twice. A day also goes live once — going live again would hand the day fresh runtimes and throw away the work the user had done. **Pass 53 held the ceremony to the close.** The device is read only after the engine agrees that the day can close, and the action answers whether it closed: a screen that ran its tally and its rewards for a day that was not closed was running a ceremony for nothing. |
| 5.3 Day states | done | `planned → active → closed`, plus `missed` in `stateMachines.ts`. Unfinished quests expire at the close and the stakes apply, but a floor the System kept locked expires without a stake: it does not bill for a door it kept closed. **Pass 35 held the transition.** The engine refuses to open a day that is already live or already closed, and refuses to close a day twice: going live again would hand the day fresh runtimes and throw away the work the user had done, and closing twice would write the day's digest down twice. |
| 5.4 Auto-run and notifications | done | The daily notices are scheduled; the background task closes the day at or after the auto-run time, journals it and plans the next one, falling back to the starter plan if the provider is unreachable; the battery exemption is offered in Settings. Best effort by design. The worker settles the day the user actually left open, not the calendar day. It reads the auto-run setting before it closes anything, it writes the world down even when the model call fails, and Settings says whether the worker is really registered. The morning notice is armed only while the morning it announces has a plan behind it, so the first thing the user reads is never a lie, and the notices can be turned off in Settings: the setting takes the scheduled notices back. **Pass 36 held the promise down.** The worker writes in two phases: the close goes down before the model is asked anything, so a background task killed mid-call cannot cost a day, and the plans are staged into the world read again afterwards, so whatever the app wrote while the model was thinking is not thrown away. |
| 5.5 Missed days and return flow | done | **Pass 46 made the return reach the app.** The days are marked whenever the app comes back to the front, not only when it is launched: an app that was left open and then put in the background for a week used to keep those days as though they were still ahead, and the Return screen never opened. `markMissedDays`, `app/return.tsx`, one planning call with `days_missed`. A day that was never opened is missed even when a plan was written for it, because a written plan does not open the day. A day closed in the past does not plan for a day in the past: the next day the user can live is today. **Pass 40 held the streak to the days.** A day closed after a later day was already missed does not raise the streak — the miss broke it, and a close cannot give it back — while a miss a streak shield absorbed leaves the streak standing, which is what the shield bought. **Pass 54 held the screen to the open day.** The Return screen decided from the missed days whether to offer a close, so a user who had closed their last day and was then away was offered a ceremony for a day that was never opened; it reads the day that is open now. And a cost of nothing is not drawn: a shield that held the loss said so, instead of two zeroes in the colour that means a loss. |
| 6.1 What a plan contains | done | Every field is in `src/engine/types.ts` and the zod schema. **Pass 37 held the two together.** The schema and the types now agree field for field, and the compiler says so: a field the model can write and the engine cannot read is a field that means nothing, and a field the engine reads and the model cannot write is a mark the app owns. The marks the app owns — the plan's state, the fallback flag, the moment the day was amended, the reveal mark, the mark that says a market item was bought — are not in the schema, so the model cannot set them. **Pass 41 found the last field that meant nothing.** The chain's entry condition was a line of prose in the schema and a sentence in the prompt; it is a condition object now, the shape the engine runs, and a chain that waits for a quest that does not exist is refused. **Pass 60 gave the ids a shape.** An id is a key in the engine's tables and part of the path of every issue the validator reports, so it is held to sixty-four characters of letters, digits, dashes, underscores, dots and colons — and every id that points at one is held to the same rule. A bad id is refused rather than renamed, because an id is named in a dozen places and one renamed id is one broken reference; the prompt teaches the rule so the model is not left to guess it. |
| 6.2 Plan length | done | `settings.planLengthDays` is a user setting (one or two days). The planner asks for one or two days, the answer carries a list, and the second day waits for its date. The days are matched by the date each plan claims, and a day the model did not write is filled in by the starter plan, so the book always holds every day of the request — in the app and in the background worker alike, because one function fills the window for both. Two days can sit in the book at once, so their ids are kept apart by `src/engine/planIds.ts`, and the book itself is `src/engine/planBook.ts`. **Pass 36 held the calls.** One model call at a time, and one call per day: the tick asks for today's plan every thirty seconds, and a request for a day that is already being written joins that call instead of queueing a second one, so a slow model cannot make the queue grow faster than it drains. **Pass 44 held the second day.** The second day of a two-day answer is a normal day: the override, the effort cap and the starter plan of a later day all stop at the day the override belongs to. Every day of the window is handed off, the starter ones included, so the next run knows about the day that waits in the book. **Deviation** — logged in section 5. |
| 6.3 The nightly planning flow | done | Digest → pre-digest → prompt → validate → retry → fallback, in `src/ai/planner.ts`. The digest names every quest the day held, sealed content included. The plan carries the decision line and the journal writes it into `ops/decisions-log.md`. The warnings the validator raised on the last plan travel with the world and are handed to the next prompt. The prompt teaches every market effect shape the schema accepts, so a stock the code can honour survives the night, and every contingency effect the engine runs. The days are matched by the date the plan claims, not by the position of the answer, and the retry prompt carries the errors of the attempt it is fixing. The stats the System invented are in the prompt, with the evidence that moves them, and the dungeons that ran recently are in it, so the model writes the day from the progress that came before it. **Pass 42 gave the step its two halves.** The pre-digest retrieves snippets and not whole files, out of one pool the tool the AI calls also uses, and the usage patterns of the day are tagged against the thresholds the signals use. The prompt carries the handoff the last runs left behind and the past days that look like the one that closed: the two are what lets a run start from the last run instead of from the whole history. |
| 6.3b If the planning call fails | done | `scaleDownPlan` runs the lighter version of the previous plan; `buildStarterPlan` covers the first run. The fallback carries the average of its own quest predictions and the stakes of the mode it is built for, so it passes the validator it exists to satisfy: the target follows the timer, the scale factor follows the effort cap of the day it runs in, and the sealed content is scaled and reserved with it. A mid-day rewrite has no fallback: the day stays as it is. **Pass 37 kept the old day out of the new one.** The fallback is a new plan for a new day, so it does not inherit the marks of the day it was built from: the reveal mark and the amended mark are dropped, and a fallback day shows its reveal like any other day. **Pass 42 left a trace of it.** A day that ran as a fallback says so in the handoff, so the next run knows the day before it was not the model's own plan. |
| 6.4 Mid-day AI wakes | done | The plan's wake triggers are evaluated by the same condition evaluator the contingency rules use. A trigger rewrites the rest of the day once, inside the budget, and the plan becomes `amended`. The user can also wake the System by setting an override. **Pass 35 held the rewrite.** The rewrite is namespaced against the book, so it cannot write its quests over another day's quests; it spends the day's own wake budget, so the third rewrite of a day is refused by the engine and not only by the screen; and it never asks a card the user already skipped. **Pass 44 held the day that has not opened.** A day that is still waiting in the book for today may be rewritten — the user reports illness before the day opens, and there is nothing to keep and everything to write — and it is *replaced* in the book rather than amended, because there is no live day to amend. The prompt says which of the two it is writing: the whole day, or the rest of it. **Pass 53 held the wake to what it is.** The budget in §14.3 is on the mid-day *AI* wakes, so the code's own scale-down of the day around an override does not spend one: the day bends first and always, and the model's rewrite is a refinement on top of it. The wake is the model's, and the day answers the user's word whether or not the model ever speaks. |
| 6.5 Random-time behaviour | done | Sealed events carry a window; code rolls the exact moment inside it. **Pass 56 held the day to the content.** The sealed content belongs to the day it was written for: a day that was never closed stays open in the world, and its interrupts no longer cut into the next day — the window is a time of day, so yesterday's 13:00 window was open again today. And the content that fires is written down: a sealed event that fires writes a signal with the event and its reason, so the day is recorded as it was and the planner can read what the day actually looked like. |
| 7.1 Quests | done | Full anatomy, eight states, two timer kinds, quiet-hour pausing, three verification methods. A finish-by quest shows its deadline, not its length, and the two-minute version has its own two-minute clock. A quest can be dodged: the quest screen offers the way out of a quest without doing it, the stakes are on the screen first, and the engine records what the dodge actually cost. The price of a dodge is one number, owned by the engine: what the mode takes of the written stake, raised by the dodges so far. The celebration shows what the quest actually paid, after the roll and the boost. The quiet hours are measured against the span and not to the hour, so a window that starts inside the night gets exactly the minutes it was promised, and the time left on the screen is the awake time that is left. **Pass 37 gave the identity vote a home.** Every quest carries one, and it was written every night and dropped: the digest keeps it now, the journal writes the cleared quests' votes into `user/identity.md`, and the next prompt carries them, so the votes continue the same story. The sealed flag that nothing read is gone from the schema and from the type: the runtime's `sealed` is the one that is real. **Pass 40 gave each clock its own day.** A "finish by" deadline belongs to the quest's own day, so a quest accepted after its deadline is over rather than on the clock into tomorrow, and the run carries the kind of clock it is on, so the two-minute version's two awake minutes are counted on the two-minute clock rather than on the clock the plan wrote. **Pass 45 gave the clock the last word.** The timer was enforced by a tick that ran elsewhere, so the engine's answer depended on when the app happened to notice: a quest whose time had run out could still be completed for the full reward in the half-minute before the tick reached it. The clock decides now, in the engine, at the moment of the action — a quest past its deadline cannot be completed, half-completed or started, and it expires the same way the tick would have expired it. And the two-minute version was priced: it is worth a quarter of the reward and carries no stake, because the market says so in as many words and the fallback is the same swap. **Pass 54 held the payout to the purse.** The quest window kept its own copy of the payment rules and the copy had lost the roll, so the window and the ceremony could show two numbers for one quest. What a quest paid is asked of the engine now, and the target's unit is put back into its number, so the hero numeral cannot say "1 squats". |
| 7.2 Dungeons | done | 2–5 floors, boss last, one active dungeon, collapse and reopen. The floor lock lives in the engine, so a locked floor cannot be accepted or started by any path. The dungeon's own states run: taking a floor enters the dungeon, clearing a floor moves it on, the boss floor is entered as `boss` and clearing it ends the dungeon. A dungeon that is broken by a dodge, or that was not cleared when the day closed, collapses — and the digest says so, so the planner can reopen it smaller. **Pass 41 made the dungeon a dungeon.** Every field the section gives the dungeon now means something: the floors belong to the dungeon that holds them, the window covers the dungeon's deadlines and holds the door, the entry condition is a condition code can evaluate and the dungeon waits for it, the rank follows the user's own, and the reward is paid when the dungeon is cleared — inside the ceiling of the mode and inside the day's budget. A dungeon that is shut says why. **Pass 48 gave it the glossary's name.** The app, the engine and the prompt all spoke of "the chain" while the glossary in plan.md §24 calls the thing a dungeon and design.md §21.8 asks for terms that match it. The screen, the engine, the schema and the prompt now say dungeon, and the old name cannot come back: `tests/terminology.test.ts` reads every source. |
| 7.3 Hidden, event and interrupt quests | done | Sealed events, contingencies, interrupt cap, decline cooldown, quiet hours, native overlay delivery. A sealed quest is a quest like any other once it is revealed: it can be accepted, run, completed and paid, and it counts in the day it belongs to. It is also bounded like any other quest: the safety floor, the timer bounds, the anti-repetition and the copy rules reach it, so a hidden quest cannot ask for twenty reps while an injury is reported. All three kinds of sealed event fire on their own schedule when they have no rule. The usage conditions — scrolling and idling — are evaluated against the real minutes the phone read, and the System line names the real number. Quiet hours hold every path that fires an interrupt, including the one a contingency rule triggers. **Pass 36 held the delivery.** The overlay and the notification are bounded: a device that does not answer falls back to the takeover route, which is the path that always works. **Pass 43 held the question.** The System asks one question at a time: while an interrupt it already asked is still waiting for its answer, it does not ask another one. The takeover's answer names the interrupt that is on the screen, so an answer can only ever belong to the question the user was asked. **Pass 56 held the rules that had two answers.** The cooldown after a decline was written onto the interrupt and read by nothing, so the System kept speaking while the user was still saying no; one event could charge the day twice, because the rule path asked a set that lived for one call while the world held the truth; a reveal of an interrupt charged the interrupt budget and put the interrupt back into the armed state, so a spoken interrupt could speak again; and an interrupt whose quest ran out of time kept offering a choice that could not be taken. The three effects are three paths now, each event is charged once, the cooldown is read where every interrupt is decided, and the expiry of the quest closes the interrupt that brought it. |
| 7.4 Question cards | done | Five input types, hidden learning reason, daily cap, a real delivery path: the plan's cards are queued on activation, the Space shows them over the top, and a skipped card is never asked again. A card that was already waiting survives a rewrite. One card is asked at a time: the cards are live UI, not a form, and the day does not open with three sheets in a row. The next card waits for the Space to have been in front of the user for a while, and a card is never pushed over another screen, so the queue is drained without a stack and without a card that is never asked. A sealed question is a card like any other and is checked the same way. The answer is not a dead end: it is filed in the memory at the location its hidden reason names, and the last answers are given to the planner, so the next day is written from what the user said. A ranking is filed with its places, so the order the user set survives into the memory and into the next plan. A written answer is capped by code, because the file it is filed into has a budget of its own. The day an answer belongs to is the user's local day, like every other day in the app. **Pass 53 held the memory to the world.** The engine refuses a second answer to a card and the memory filed one anyway, so the planner read a user who had answered twice. The answer is read back out of the world and filed only when the world took a new one. **Pass 56 held the rewrite to the queue.** A card the Space was about to ask was silently taken away by a rewrite that had nothing to do with it: the queue holds the day's own cards and the sealed ones, and only the sealed ones were kept. The day's own waiting cards stay waiting, and they stay in the plan too — a card in the queue but not in the plan is a card the question screen cannot open. |
| 7.5 Stats, ranks, classes and titles | done | Ranks from the code curve; stat evidence is declared; at most one stat per week is enforced by the cap and by the code that applies the review: the review may move every stat it names, but it may only introduce one. The first stats come from the awakening distillation, so they exist from day one. Classes are earned through behavior: the weekly review may award one, the unlock window opens once, and the world bible keeps the list. **Pass 38 made the window a queue.** A night that earns two unlocks plays two moments, and an unlock that arrives while another one is waiting is kept instead of dropped. A finished set grants a title of its own, so the collection ends in something. **Pass 39 held the rules that were only words.** The Awakening may introduce three stats and no more — the one distillation that starts the world was the one that could invent fifteen — and a class change is a gated act: a week between two classes and ten cleared quests behind the new one, with the refusal recorded as a signal. The level curve keeps counting past the old cap, so the XP floor a penalty cannot cut through keeps rising with the level. |
| 7.6 Personas and voice | done | The System, Sarcastic and Cute; style guides in `core/personas/`. The pre-written reply lines (plan.md 6.1) are picked and shown when a quest ends: on time, late, partial, streak, personal best or dodged. **Pass 45 gave the late line a screen.** The moment a quest ended was read from the clock at the time it was asked, so a quest cleared on time was called late once the deadline had passed; it is read from the world now — the two moments the world recorded, compared with each other. And a quest that ran out of time says the line the plan wrote for that moment, which used to be dead weight in every plan. **Pass 47 gave the voice a house style.** Every string the model writes is put into the style design.md §16 describes and checked against it: a shouted word goes back to sentence case, "XP" goes back to "xp", an exclamation mark in the System's voice becomes a full stop, and the other personas keep theirs. The persona is part of the validation, so the rules know whose voice they are judging. |
| 8. Intensity modes | done | Three modes, seven-day lock-in when lowering, percentage losses with weekly caps, streak shields. The lock-in starts with the choice in the Awakening. The mode owns what a dodge means: Standard notes it, Hard calls it out and raises the stake, No Mercy raises the stake and hands the same quest back until it is cleared. A sealed quest carries the ceilings of the mode like any other quest, and a fallback built for the mode carries its stake ceilings too. A rank that a penalty dropped stays dropped until the user levels up: a consequence the next quest undoes is not a consequence, and every missed day drops one step rather than the first one being given back by the next. The safety floor reaches every quest of the day, sealed ones included, and the prompt teaches the numbers it holds. **Pass 38 gave the shield one rule.** The rule lived in the engine and in the world, and only the world's copy ran: the missed day is priced in one place now, and the loss itself knows nothing about shields. **Pass 40 priced the loss in its own week.** A day missed in one week and noticed in another is charged against the week it fell in, so the weekly cap protects the week it was meant to protect; and a loss priced late never opens the week, so it cannot undo the room the next loss has. |
| 9.1 The five reward layers | done | Instant roll, visible stats, Gate loot, access unlocks, insight line on close. **Pass 38 paid the fifth one.** A bought xp boost reaches a partial quest as well as a complete one: the market says "multiplies xp by 1.5 for 60 minutes", and a quest that is half done inside that window is xp the boost touches. **Pass 47 made the fifth one an insight.** The line at the close of the day said "Nothing cleared." or "Everything cleared." — the tally above it already says how many floors were cleared, which is the label design.md §16.6 forbids. The line is now the hour the user's work actually gets done in, counted from the hours the quests finished: "Best focus window this week: 7 to 9am." |
| 9.2 Gacha aimed at effort | done | Keys only from completed quests; the roll lands after the work. |
| 9.3 Gates | done | Code-owned odds, visible pity, duplicates to shards, no real money. A pull falls back *down* the rarity ladder, never above the drawn rarity, and it falls back to the richest rarity below it and not to a bag of everything below it — the odds on the screen are the odds the user gets. The pull is recorded with the time it happened, the win is written into `world/codex.md`, and the Gate can be opened with a screen reader as well as by holding the pill. **Pass 59 gave the tiers an owner.** The rarity list was a type borrowed from the theme's colour map, so the engine's vocabulary was typed by the presentation layer. The tiers are the engine's own now, and the theme has to paint every one of them — the compiler says so if a tier is added and not drawn. |
| 9.4 Collectibles and the codex | done | Sets, locked silhouettes, hints, rarity tiers. A code-owned starter pool is the floor so the Gate is never dead; the AI's pool is merged over it. A set the weekly review awarded survives the nightly plan. The collection is the truth and the pool is only what is up for grabs: an item the user won never leaves the Codex. The recent wins and the sets they belong to go into the nightly prompt. One set is open at a time: a new set unlocks only after the last one is finished, and the shard exchange draws from the set the user is working on. **Pass 38 paid the completion reward.** "Finishing a set grants a title, a rank-up trial or a new quest chain" was written in the review's output every week and granted nothing: finishing a set was worth nothing. A finished set now grants a title — the keeper of the set, carrying the line the review wrote for it — and the title waits for the unlock window like every other unlock. **Pass 39 merged the sets instead of replacing them.** The size of a set is its contract and only grows, the line its title carries is never emptied, and a set the AI named is not renamed by a later review. |
| 9.5 The market | done | Stock, price bounds, shard sink, light utilities only. Every sold item is actually delivered by code: streak shield, quest reroll, rest-day pass, xp boost, cooldown lift and the shard exchange. `access-unlock` is rejected because nothing can deliver it. The coins are only spent when there is something to hand over, and the validator refuses a reroll or a pass that names a day the plan does not have. Every currency obeys the same price range, shards included: a shard item that is exempt from the floor can be free, and a free shard exchange is a free guaranteed pull. The prompt teaches the range, so the model does not write a price the code refuses. The shelf is a shelf, not a catalogue: a bought item is gone, the mark survives a rewrite of the day, and the coins are never taken for the same thing twice. A lift with nothing to lift and an exchange with nothing rare to give are refused before the purchase. A rest day withdraws the unfinished quests through the state machine, so a quest that was already over stays over. **Pass 38 held the market to its own rule.** The exchange never sells a collectible the user already has — a duplicate came back as fewer shards than the exchange cost — and the sheet asks the engine before it offers a Buy, so an item the code cannot deliver says why instead of being refused after the money was offered. A boost that multiplies nothing is refused by the validator and not sold. **Pass 44 held the shelf to the day.** The shelf goes down with the day that stocked it, so the market is empty until the next plan stocks it, and a pass for a day that is over is refused before the coins are taken. **Pass 47 made the shelf speak plainly.** A purchase said "Bought.", the shard trade said "The Gate gave something up." and the one item the code cannot deliver said "Not available yet." Each line now says what the user got or why the app cannot do it, and the price is written by the same module that writes every other currency, so the number and the unit agree. **Pass 54 gave the price a voice.** The price was a figure and a glyph, and the glyph says nothing to a screen reader, so the sheet now reads "120 gold" as one thing. |
| 9.6 The taper | done | The world phases and the game-layer frequency multiplier live in `budgets.ts` and `taper.ts`. The phase moves when a day closes and when a day is missed, and it scales the odds of the bonus and the critical roll, so the game layer fades as the habit solidifies. The planner is told the phase. |
| 10.1 Onboarding: the Awakening | done | Seven scenes, the letter, mode, persona, permission unlocks, and the daily rhythm: the Complete Day time, the plan length and auto-run. The letter is distilled into the profile by one model call (`src/ai/awakening.ts`), run as soon as a provider is configured. The prompt asks for every profile line the engine reads, including the schedule. **Pass 37 made the distillation mean something.** The answer has to carry something: an empty answer is a call that did not happen, not a distillation that learned nothing, and the engine does not stamp the "distilled" mark for an answer that taught it nothing — so the letter is read again when the model is able to answer. **Pass 61 asked for it in its own shape.** The distillation was sent with the plan's JSON schema, so a provider that follows the schema answered with dungeons and quests and the profile never fitted its own shape; it is asked for in the shape of the profile now, with the bounds the app enforces, and the rule that refuses an empty answer is in the prompt as well as in the schema. **Pass 62 made the letter and the reading two things.** The model read the letter once and wrote its lines into the profile beside the user's own words, so a letter rewritten every few months left a picture of the person the user used to be, and the model overwrote a baseline the user had typed. The reading is now its own record and carries the letter it was made from; the profile holds what the user said. A reading of a letter the user has replaced is marked as old, the letter is read again when there is a model to read it with, and the user's own words never move. |
| 10.2 What the System learns from | done | Letter, answers, completions, timings, debrief, usage, health, predictions. The question-card answers are filed in the memory and given to the planner, so what the user said is part of what the next day is written from. The mood the user taps at the close is read too: it is a controlled vocabulary, so it is mapped to the tags the contingency rules and the prompt already use. |
| 10.3 What it writes down | done | The `user/`, `world/` and `ops/` folders with per-file budgets. The closed day is written down by `src/memory/journal.ts`, so the next plan reads the history back. The profile carries the goals, the constraints, what works, what fails and what to avoid. The codex is written down as well, so the collection the user is building is in the memory the next plan reads. The profile, the needs map and the stats are written down too: the world owns the truth about the user, and a page under a description that is empty is a lie the planner reads. The identity votes are written down as well: `user/identity.md` holds the vote of every cleared quest, and the next prompt carries the recent ones. **Pass 62 made the record visible and correctable.** The profile the app keeps on the user was written for the planner and never shown: the constraints, what works, what fails, what to avoid, the observations and the needs map were on the device and nowhere else. Settings carries the row now, and the sheet behind it holds every line the model wrote, each one with a button that takes it back. The needs map is shown as what it is — a guess, with its weight, its confidence and its evidence. |
| 10.4 The needs map | done | Weighted areas with confidence and evidence, written by the awakening distillation and rewritten by the weekly review. The days carry the need they served, so the review can check the balance of the needs instead of asserting it. **Pass 62 surfaced it.** The section leaves open whether the needs view is shown; it is shown in the record, with its weight, its confidence and the evidence behind each area, because a map of the user that the user cannot see is a map the user cannot argue with. |
| 10.5 Prediction versus actual | done | Per-quest and per-day predictions are scored in the digest, and the closed days are scored against the mode's target in `src/engine/calibration.ts`. The nightly plan and the weekly review both get the verdict. The verdict is written from the last fourteen days: a month of failing days and a fortnight of holding the target score the fortnight, because the verdict is about the current form. |
| 10.6 The weekly review | done | `runWeeklyReview` in `src/ai/planner.ts`, wired into the store: it runs once a week, `applyWeeklyReview` owns the limits and `journalReview` writes the result down. The review is given the week's digests and the memory files, because "reviews which quest types and timings worked" needs the evidence. The review's own record is written the way the day's is written: the log makes room first, and the patterns are merged and cut down rather than dropped when they do not fit. A review that never reached the model does not consume the week, and a review that carries nothing is a failed call rather than a week spent on an empty answer. **Pass 50 gave the week a mark.** The plan state `reviewed` was in plan.md §14.2, in the type and in the table, and nothing ever reached it: the review read the week's days and left their plans closed for ever. The review names the days it looked at and the engine moves those plans through the table, so the week a plan belongs to is visible to the world. **Pass 61 asked for the review in its own shape.** The review was sent with the plan's JSON schema, so a provider that follows the schema answered with a plan and the review failed on every such provider; the review is asked for in the shape of the review now, and the answer it hands back is the type the engine reads, with no cast in between. |
| 10.7 World phases | done | `phaseForDays` and the taper multipliers in `src/engine/taper.ts`. The phase is written into the profile when a day goes live, when a day closes and when a day is missed. |
| 11. The self-improvement foundation | done | Goals plus feedback, self-monitoring, cues, two-minute versions, identity votes, calibrated difficulty. |
| 12. The brain: memory and files | done | Folders, file budgets, MAP, section reads, patch writes, handoff notes, read-before-write, read-only `core/`. A patch replaces the whole section, so what is written can be read back, and the logs roll over instead of filling up and dropping a closed day — every log the app writes on its own is trimmed so the newest line always goes in, the pattern file included. `src/memory/compact.ts` merges near-duplicate observations and trims the logs. A path that walks out of the memory is refused at the tool level, so the model cannot write outside the folders the brain is made of. The world bible is written: the stats, the sets, the classes and titles, and the lore are on their pages, and the migration adds a section a later version introduced to a file that already exists. **Pass 39 made the bible hold.** The bible exists to prevent renaming, forgetting and contradiction, so a set the AI named is not renamed by a later review, and a set's size only grows. **Pass 42 made the notes worth writing.** The handoff was written and never read; it is read now and carried in the prompt, the line carries what happened instead of a count, and a planning run writes one too. Every file starts with its one-line description header, as the section asks, so a file read on its own says what it is. A log line goes into the section the log is named after, and a full log keeps its sixty lines instead of falling to five. **Pass 58 held the memory to what it says.** The user's own words are the one thing the brain does not own, and the writer cut them to make room for an answer — the goals, the constraints, what works, what fails and what to avoid were truncated to fit. The list is never cut now; the room comes from the section that grows without a bound, and an answer that does not fit its file goes to the file that exists to hold answers. A section read says which one it is — a section that is not there and a section that holds nothing are two answers. A note is filed inside a section of its file, not past the last one. The stage is written either way: the quests that are on it, or the line that says nothing is. And the core files are written out of the code that owns them, so no file on the device points at a page the model cannot open. **Pass 60 made a record one line.** The files are read a line at a time, so a title with a line break in it became two records in the user's own memory — one of them written in the app's voice. Every record the app writes is now one line: the words are put on one line before they are written, and the file layer cleans whatever is written into it. **Pass 62 made the review read only what it needs.** The review was handed every file the app had, whole — the raw archive of forty kilobytes, the codex, the lore, the whole event log. The ten files that matter come first now, each has room, and the week stops when its room is gone; a file that does not fit is cut and says so. And an answer is filed only where it will survive: the profile file and the needs map are the mirror of the world and are rewritten from it, so an answer filed there was wiped by the next write. |
| 13. Frozen versus free | done | The frozen list is enforced in code: bounds, odds, states, budgets, safety floor, tool tiers. A mid-day rewrite cannot push the day over the interrupt or question budget. A rule the engine cannot run is not in the schema, and a number the prompt teaches comes from the engine's own table. **Pass 56 held the rule and the content together.** A contingency could point at a quest of the day or at a card of the day: the validator accepted it, the engine looked among the sealed events, found nothing and dropped the rule — a rule that looks complete and does nothing. The reference must name sealed content, and the effect must be able to act on it, and the contract lives in one place both read. |
| 14.1 Signals | done | Every signal type has a producer now, and the day's signals are written into `ops/events.md` when the day closes. The app opening, the health summary, the review coming due and the user's own note are recorded with a reason for the run; `idle_detected` and `scroll_threshold_hit` are computed by code from the usage, once, at the crossing. **Pass 40 gave the signals the caller's clock.** The engine stamps an event with the time the call that caused it carried, so an event is filed under the day it happened in even when the call that closed the day started the minute before. **Pass 56 gave the sealed content a signal.** The moment the System spoke was written down nowhere: the day closed with no record that an interrupt had fired, so the planner could not read what the day actually looked like — and the memory is what makes "you have been idle for 47 minutes" land. A sealed event that fires writes a signal with the event, its kind and the reason. |
| 14.2 States | done | All state enums match the document. The user overrides exist and the System respects them: the stakes are void, the interrupts and questions are held back, the notices stop and the planner writes a lighter day — and the engine holds the lighter day to the same cap it teaches, the local starter plan honours it too, and an override shapes the day it was set on rather than the day after it. The review and the Awakening have schemas, so an answer that breaks the bounds is a failed call rather than a broken world. **Pass 44 held the override to its day.** It lasts until the day it was set on closes, so in a two-day answer only the first day carries it: the prompt names the day, the effort cap is taught per day, the validator judges each day by its own rules, and the starter plan of a later day is a normal day. And it reaches the shape of the day even with no model behind it: `lightenDay` scales the day down itself, so a user who says they are sick is answered with a smaller day whether or not a model is configured. **Pass 50 ran the tables.** The day, the quest and the plan each have a table of where they may go, and the plan's table was the only one the engine wrote around: the plan's new state was written by hand in three places, so a closed plan could be put back on the stage. The engine asks the table now, and every table has a test that asks it the same question. **Pass 50 also made the table honest.** Two rows of §14.2 were words rather than states — the user's state and the System's own mode — and they are carried by the signals the phone reads and by the facts the System is made of, so the types are gone and the comment says where the states live. **Pass 53 made the override the same with or without a model.** The code scaled the day down only on the branch where no model was configured, so a model that failed left the user with the full day they had said they could not do. The floor runs always now, and it is not a wake of the model. **Pass 59 wrote every state down once.** The lists of the day, the quest, the dungeon, the plan and the interrupt states — and the day types, the overrides, the phases, the modes, the personas and the rarities — are values in `src/engine/types.ts`, and the types are derived from them. The readers that check a stored day, a stored plan and the shape of the world read those lists instead of keeping private copies: a state the engine gained was read in three places as a state the app did not have. One test now compares the lists with the tables of transitions, so a word cannot fall behind in one place. |
| 14.3 Budgets | done | Nudges, interrupts, questions, mid-day wakes, quiet hours, rest cadence. The day keeps a ledger of what it has spent (`WorldState.budget`), and the caps live in one place, `DAY_BUDGET_LIMITS`. A budget that is spent stays spent, whatever the plan asked for. **Pass 58 held the two ledgers to one.** The tool layer spent the live day's ledger, and it also kept a cooldown of its own — which meant a spoken interrupt silenced the System for four hours, as though the user had declined it. The cooldown is the world's decline cooldown and only the world holds it; what the run remembers is what it has already fired, so one interrupt cannot be spoken twice out of one budget. **Pass 63 added the model's ledger.** The budget the section names was never written: nothing counted what a night cost and nothing stopped a prompt that grew with the world. The ledger is the world's own record — so it survives a restart — and every call is asked before it is made. A call that does not fit is not made, and the day falls back and says why, because "the model could not be reached" and "the budget was spent" are different facts. |
| 14.4 Tool permission tiers | done | Free, validated, gated and forbidden, enforced in `src/memory/tools.ts`. The gated tier spends the live day's ledger, so the tool layer and the stage cannot disagree about what the day has left. The free tier can search the memory by meaning and answers with snippets; a hit counts as a read. The validated tier writes the file it names and only after that file was read. **Pass 39 made the contract one thing.** The tiers are written in the frozen prompt out of the tool layer's own list, so the prompt cannot name a tool the app does not have or leave one out; and the class change is a real gate now, with a cooldown and a count of the work behind it. **Pass 58 said how the gated acts happen.** The contract listed the gated acts as calls the model could make; the app issues them from the sealed content the model writes into the plan, under the day's budgets and the cooldowns. The prompt says so, so a model reading the contract does not reach for a call the app does not take. |
| 15. The prompts | done | Frozen prompt plus the three task prompts. Every shape the schema accepts is taught, and every bound in a prompt is read from the engine's own table, so the text and the code cannot drift apart. `tests/prompts.test.ts` holds the seam. **Pass 39 held the frozen one.** The tool contract is written out of the code, and the prompts teach the gates the engine enforces: the class change needs a week and ten cleared quests, a set keeps the size and the name it was given, and the Awakening starts with three stats. **Pass 57 read the prompts against the code.** The prompt taught verification methods the user had not shared, so every plan that verified a quest with usage data was refused before it was read; the template taught no standalone quest, so a quest outside a dungeon copied from a floor belonged to a dungeon that does not exist; the template's dungeon had one floor, where the code wants two; the sealed card had no slider bounds; the decline cooldown was a literal beside the rule that owns it. The prompt taught no rest cadence, no quiet hours, no mode target, no rank rule, no unique ids, no waking trigger and no contingency fit — seven rules the validator refuses a plan over. The three calls built the persona block three ways, so the review had the voice without the rules and the Awakening had no example to follow; and the review and the Awakening did not forbid prose, so a paragraph of it failed the call. The frozen prompt now carries the modes, the states, the economy and the screens that §15 names, read out of the code's own tables. **Pass 60 taught the shape of an id and the one-line rule.** The prompt is the only place the model can be told what an id may look like, and a note that travels back into it must be one line — so an issue that names something the model wrote cannot open a section of the prompt the model was never given. **Pass 61 taught the rule that refuses an empty answer.** The schema refuses a review or a distillation that carries nothing, and the model was never told; both prompts say it now. And the three prompts name the same fields their schemas name, so a prompt and a schema cannot drift apart without a test naming it. |
| 16.1 Android only | done | Usage Access, overlay, exact alarms, Health Connect, battery exemption, offline-first. A tapped notice is followed only while the interrupt it points at is still waiting for an answer, and a notice is acted on once: the stored response is cleared when it is used. **Pass 46 made the cold-start tap safe.** The read of the stored response belongs to the stage and not to the listener, so a read that was in flight when the listener was rebuilt was not thrown away with the response it had already cleared. The world is read back through a migration that repairs the plans inside it, so a day written by an older build opens instead of crashing. The world and the memory are read on their own: one broken note file does not cost the user their levels, their days and their money — and neither does one broken field inside the world. The world is written down when the app goes to the background, so the last change of a session is not lost to a debounce the platform cancelled. The bridge runs on the phones the app supports: the sleep is measured in milliseconds, because the minutes method arrived in Java 9 and the app runs from API 26. A record that reaches over the edge of the day is clipped to the day, so a night of sleep is not counted twice, and the app that was in the foreground keeps its minutes. **Pass 35 repaired the world as it was read.** A world that is broken in a way no version wrote — a negative purse, a record keyed wrongly, a card queued twice — is put back together when it is loaded, so a half-written file costs the field and not the history. **Pass 43 read the bridge itself.** The Kotlin had never been compiled and had never been read line by line: two of its lines could not compile at all (a `const val` initialised with a call, and a Kotlin getter read as a property), the grant for Usage Access was read as granted when the user had not granted it, the Health Connect provider was invisible to the app on Android 14 and later, the coroutines the bridge calls rested on another library's transitive dependency, the takeover answered for the wrong interrupt, and the window it read was not the window it was given. **Pass 55 made the app open on the world that is on the device.** The splash was held for the fonts and let go before the world came back, so every screen but the Space drew against the empty world: Nothing scheduled, an empty shelf, level 1, a zero tally. The store tells the layout when the world has been read, and the layout waits. The read is bounded, and its outcome is named: a first run, a broken file, a device that would not answer and a read that did not come back are four different things, and the last two are never written over. **The build pass made the two APKs two apps.** The debug build is the workshop and the release build is the product, and they shared one application id — so a test build could replace the app the owner lives in and write over the days it had lived. The debug variant now carries its own id (`com.thesystem.app.dev`) and its own name on the phone ("The System (dev)"), and the release APK is the one the workflow builds by default. |
| 16.2 The AI stack | done | OpenAI-compatible endpoint, JSON-schema mode, caching of the frozen prompt, one call per day. A model on the user's own machine needs no key, so "is there a model" and "is there an API key" are two questions. The call has a deadline that covers the whole exchange, headers and body alike: a provider that answers and then goes quiet is given up on at ninety seconds. A call that was cancelled before it started does not start. A mid-day rewrite carries the reason it happened, so the model writes the day around what changed instead of guessing. The mode is used where the provider supports it: a refusal that names the token field, the structured-output mode or the temperature buys one more shape, inside the same deadline, and the lesson is kept for the session. The endpoint is read as the user wrote it, scheme and all. **Pass 61 gave every call its own shape.** The plan, the set of plans, the weekly review and the Awakening are four answers, and they were all sent as one: a provider that follows the schema answers in the shape it was given, so the review and the distillation never fitted the shapes the app checks them against. The shapes are built from the schemas that check the answers, so the shape the provider is given and the shape the app accepts cannot drift apart, and the keywords a provider may refuse are dropped on the way out. **Pass 63 kept the promise.** The section promises that one call per day lands around cents a month, and nothing measured it. The request is measured before it is made — the frozen prompt, the user message and the most the answer may be — against a ceiling that is code's. The prompt no longer grows with the world: the sets that still matter are carried in full and the rest are named, the reading carries eight lines a group, the two-day answer teaches its shape once instead of twice, and the retry asks for a fix without paying for the whole world again. Settings shows what the calls have cost, because a promise about money that the user cannot see is a promise about somebody else's bill. |
| 16.3 Small on-device models as stagehands | deviated | The pre-digest uses a deterministic local hashing embedder, not a learned small model. It is offline and free, but it is not a MiniLM. Logged in section 5. |
| 16.4 Privacy | done | Digests only, on-device usage summaries, explicit signal toggles. The usage digest is read when the app comes back to the foreground and only when the user shared the signal; nothing is collected in the background, and no app list ever crosses the bridge. Turning the signal off takes the numbers the app already read with it. **Pass 51 made the consent follow the device.** The switches were turned on by the app and never turned off: the permission could be revoked in the system settings and the app went on reading the signal and keeping the numbers. One engine function is now the only writer of the two flags — a grant turns a signal on unless the user opted out of it here, and a revocation turns it off and drops the facts that went with the consent. **Pass 33 held the promise down.** The backup is off, so the letter, the goals and the days stay on the phone that holds them; the key lives in the secure store and the plain copy an older build left in the app's files is thrown away; a remote endpoint has to be https, and the bearer token never goes on a plain connection; the Settings screen names the host the day goes to; the notices are private, so the lock screen shows the app's name and not the System's line. **Pass 57 made the consent reach the prompt.** A signal the user did not share was still offered to the model as a way to verify a quest, and the plan was refused for using it. The prompt now teaches the methods that are open and names the signal that is closed. **Pass 60 made the model's own text harmless.** The text the model writes is put on one line before it is rendered, filed or read back, and the marks that are read but not seen are taken out — so a title cannot smuggle a record into the user's own memory, and the words the planner reads back are the words the user sees. |
| 17. Embeddings | deviated | The full embedding pipeline exists (index, cosine search, rebuildable sidecar) but ships a hashed bag-of-words model instead of a downloaded ONNX MiniLM. The search works off it: the index is per line, the fingerprint is a hash of the body, and a hit has to share a word with the question. Logged in section 5. The anti-repetition this section describes is complete: the quest and the dungeon are both embedded, and code rejects a new one that is too close to a recent one. **Pass 42 made the first item mean what it says.** "Gets 5 snippets instead of whole files" is what the planner gets now, and what the tool gets: one retrieval rule, one pool, one floor and one word gate, shared by both. The raw archive and the frozen core are out of the pool, because the summary stands for the archive and the prompt stands for the core. The similar past days the section names are found by `src/engine/similarDays.ts` and carried in the prompt as the evidence they are. |
| 18. Failure handling | done | Retry, fallback, tool rejection, missed days, unreachable model, killed auto-run, map drift. A failure that comes and go is tried again inside the budget the night already had; a refusal is not, because it is the same refusal twice. A call the app cancelled is not a failure: the day is left as it is, with no fallback over it. A weekly review that never reached the model stays due. |
| 19. Risks | done | Addressed by the corresponding implementation. |
| 20. Screens and UI grammar | done | Every listed window exists and renders from the fixed component set. The title-unlock window opens on the Space when the weekly review earns a title, and the title waits in the state until the user has seen it. **Pass 38 made it a queue.** The unlocks earned in one night play one after the other, and the moment is keyed by the unlock so each one gets its own beat. |
| 21. Parked and out of scope | done | Nothing from the parked list was built. |
| 22. Open decisions | done | Each lean is implemented and logged in section 5. |
| 23. Validation and build order | in progress | The build order was followed. The hand-simulated chat prototype of step 0 was not run: it needs a human to judge plan quality. The code itself is held by 1528 tests in 78 files. **The Android build stopped at the manifest, not at the Kotlin** — the permissions were written outside the `<manifest>` element, and the manifest merger could not parse the file. Fixed, and the test now asks where the permissions ended up instead of asking the plugin about a document the test invented. The release build is now arm64-only and minified. |
| 24. Glossary | done | The terms are used consistently in the code. |

### `docs/design.md`

| Section | Status | Notes |
|---|---|---|
| 1. Design intent | done | One living thing per screen, motion with weight, restraint. |
| 2. References taken | done | Warm near-black, bone, solid soft shapes, one accent, big type. |
| 3. The laws | done | No borders, no all caps, one focal point, 40% empty, fills not frames, dark only, springs everywhere. The native takeover obeys them too: its second choice is a surface, not an outline. **Pass 34 made the laws holdable.** `tests/designLaws.test.ts` reads every source file in `src/` and `app/` and refuses a border, an uppercase transform, a shouted label in any string, an emoji and a console line. A law that is only in a document is a law that lasts until the next edit; this one is in the test suite. |
| 4. Colour | done | The exact palette in `tokens.ts`; clay only for stakes. The background is the design's background: a vertical gradient from space-lift to space, a faint film grain at 3.5%, and a soft ember radial glow behind the Core at 6 to 12%. |
| 5. Typography | done | Bricolage Grotesque and Figtree, the exact scale, sentence case. The font map comes from the font packages' own modules, so the scale and the files can be checked against each other by a test (`tests/fontFiles.test.ts`). |
| 6. Shape and surfaces | done | Pebble, pill, arch, circle; the radius scale; tone-based elevation. |
| 7. Space and layout | done | Base unit 4, 24dp margins, edge-to-edge, 48/56dp targets. |
| 8. Motion | done | The spring token table, press scale, entrances, exits, reduced motion. Every entrance is drawn by the app, so it rises while it fades and a reduced-motion user gets a fade instead of a cut. The progress fill and the switch track move on springs. The ambient motion — the Core's breathing and the background's drift — stops when the app is backgrounded or the system asks for less motion. |
| 9. Haptics and sound | done | Haptics on by default with the documented mapping, all routed through `src/services/haptics.ts` so the Settings switch works. The table is followed line by line now: one player per event (the moment owns the haptic of the moment), a heavy impact then a success for a rank up, a cleared boss and a rare-or-better reveal, a ticking hold at the Gate, a warning only when an interrupt is actually waiting. Sound is optional in v1: the app ships silent and offers no toggle. **Deviation** — logged in section 5. |
| 10. The Core | done | Skia morph by interpolated points, liquid fill, breathing, rank forms, tap and hold. The Core is a button only on the Space, where it is the primary action; everywhere else it is a picture of the System that says what it is and does not pretend to be pressable. It carries its own glow — 6% while it idles, 12% on a boss day, none when the user is resting — and it breathes only while it is in front of the user. |
| 11. The Space | done | Core, one line, one action, the dock, one optional caption. The line rolls when it changes, and the dock comes back on any touch in the app, not only on a touch of the dock itself. |
| 12. Navigation | done | Four destinations in a floating dock; details open as sheets or takeovers. **Pass 46 gave the dock a stack.** The four destinations are peers, so the dock does not leave a trail of the ones it visited: a destination is in the stack once, and the back gesture still reverses the last move. The end of a flow lands on its screen without a second copy of it behind the back gesture — the ceremony used to leave the Space twice, and pressing back showed it again. |
| 13. Components | done | Button, chip, shape card, sheet, input, question chips, numeral, progress, notice, switch. A pressed button scales and darkens one tone. The progress fill is sprung. The switch track changes colour as the thumb travels. The field is 56 tall and its label is the placeholder, shrinking upward on focus. The sheet rises into place on the spatial-default spring. The notice rises in, holds two and a half seconds and leaves. The ranking and the slider answers are their own components: 56-pixel pills, a dragged thumb on a thick track, and a fill that moves with the thumb. |
| 14. Iconography | done | Solid filled glyphs, 24dp grid, no emoji. The set is checked both ways: a glyph named in the union and not drawn is a blank button, and a drawn glyph that is not named is dead code. |
| 15.1 Space | done | `app/index.tsx`. One line, one action, one quiet extra. The action is always the one that matters: a running quest, an accepted one, an offered one, the close of a day that is ready — and the close of a day the user left open, which is the only way out when the new day's plan is waiting. Before the wake time, with the plan written and held for the morning, the Space says it is waiting for the morning instead of saying that nothing is scheduled. |
| 15.2 Today | done | `app/today.tsx`. The floors, the sealed quests that were revealed, an honest line when the day runs on pre-written content, and a line when the day was rewritten mid-flight. A floor's screen-reader label carries its state. The empty state names the state it is in: a plan waiting for the morning, a day still open, or no plan at all. The biggest floor is the one the engine will clear the dungeon on — the screen asks the engine, so the two cannot disagree. **Pass 41 gave the shut dungeon a reason.** The line under the dungeon's name says when it opens, or what it is waiting for, and the reason comes from the engine rather than from the view. **Pass 48 named it.** The screen said "The chain broke here." and "The chain opens at 06:00." — the glossary's own word for the thing the day is built around is a dungeon, so that is what the screen says now. |
| 15.3 Quest | done | `app/quest.tsx`. The target, the timer and the title follow the quest: a finish-by quest shows its deadline, and the two-minute version shows the small target and the secondary pill. The header names the dungeon and the floor, the chips show every currency that is paid, and the completion Moment carries the pre-written reply line and exactly what was paid. A half-done quest has its own ending. The completion is felt for what it was: a plain success for a quest done, a heavy impact and then a success when the rank moved or a boss floor was cleared. **Pass 45 held the screen to the world.** Every hook sits above the early return, so the window cannot crash when the quest disappears; the countdown ticks from the moment the quest is taken on and not from the moment it is started; the clock that runs out is the engine's expiry and the System says the line it wrote for that moment; and the reward chip shows what the purse will really get — a quarter for the two-minute version, and no stake beside it. |
| 15.4 Interrupt | done | `app/interrupt.tsx` plus the native overlay. Both read the plan that actually holds the interrupt, and both show a System line that carries a fact — written by the plan, or derived from the condition. Both quote the same amounts, written by one formatter. The takeover is a choice only while the interrupt is waiting for one. **Pass 43 made the overlay the same screen.** The native takeover is a takeover and not a band: the field is the whole window. The consequence sits under its own choice, and the stakes are clay there as they are in the app, because clay is the only colour that means a loss. The answer it sends back names the interrupt that is on the screen. |
| 15.5 Complete Day | done | `app/complete-day.tsx`. The ceremony counts the quests the day held, sealed content included, and it never strands the user. **Pass 46 gave it a clean ending.** The day is closed, the plan is written and the next day is on the screen — and the back gesture does not walk the user through the ceremony a second time to get there. The three reward numerals count up one after another and they count what the purse really paid. The tally counts up once and stays: the number of the day does not fall back to zero when the rewards appear. The Core contracts while the day ends and pulses while the plan is written, and the first line says what is true at that moment. The mood the user taps is a signal the next night reads: it is mapped to the tags the planner already understands. **Pass 47 gave the insight a fact.** The line under the tally no longer restates the tally: it is the hour the user's work gets done in. |
| 15.6 Return | done | `app/return.tsx`. The facts, the cost, and the day that closes. **Pass 46 made the return reach the app.** Coming back is not the same as launching: an app that stayed alive in the background across the gap marks the days it missed and opens the Return screen, and a day that was already marked is not a candidate twice. |
| 15.7 Plan reveal | done | `app/plan-reveal.tsx`. **Pass 46 made the beat end by itself.** The screen writes the "shown" mark onto the plan as it opens, and that write was rebuilding the effect that owned the timer: the beat waited for a tap the design does not ask for. The timer is held outside the render now, and the beat plays itself in 2.4 seconds and shows the plan that is about to run — today's in the morning, tomorrow's at the close of the night before. The screen is told which plan it shows, so the mark and the picture cannot disagree. It plays once per plan: the plan records that it has played, and the mark survives the day opening. Enter opens Today only when the plan is live. When the book holds more than one day, the reveal shows the earliest day ahead, never the last one in the book. |
| 15.8 Gate | done | `app/gate.tsx`. The hold is the gate, the odds and the pity counter are always visible, and an empty pool says so — and the pill stops saying "Keep holding" when the pull gave nothing. The hold ticks while it is held and stops when the Gate opens, so the build is felt without buzzing under the reveal. The reveal is as big as the rarity it won: a common pull gets the short beat and says nothing, a rare-or-better one gets the heavy beat. |
| 15.9 Codex | done | `app/codex.tsx`. The full grid from the start: a locked entry is the item's own shape in a darker tone, and its sheet shows the hint. |
| 15.10 Market | done | `app/market.tsx`. Each item has its own shape, an unaffordable item is dimmed but can still be opened, and the buy sheet repeats the price once. A purchase the code cannot deliver is refused with a line, and the coins stay in the purse. A reroll names the quest it is about to swap, because "one open quest" is not something to spend money on. The empty shelf says what is true: the market restocks with the next plan, and it does. **Pass 47 made the shelf's words true.** A purchase says what the user got, the item the code cannot deliver says so, and the price is written by the same module that writes every other currency. |
| 15.11 You | done | `app/you.tsx` and `app/stat.tsx`. The Core, the stats, the titles and the last seven closed days. | **Pass 55 made the app open on the truth.** The screen was one of the ones that drew the empty world before the device had answered: level 1, a zero tally, no titles. The splash is now held until the world is read, so the first thing the user sees is their own history, and a world the app could not read is never drawn as an empty one. |
| 15.12 Awakening | done | `app/awakening.tsx`. The permission unlocks read the real grant state when the app comes back, and say "Granted" when the signal is on. |
| 15.13 Question card | done | `app/question.tsx`. Five input types. A multi-select shows what has been picked. The ranking is dragged to reorder, with the handle only while dragging and the increment/decrement actions for a screen reader. The slider has a bone thumb on a thick track and can be dragged. |
| 15.14 Settings | done | `app/settings.tsx`. Letter, goals, mode, persona, plan length, Complete Day time, morning time, the Plan reveal timing, auto-run and its time, the notices, the battery exemption, the shared signals, the override, haptics and the planner endpoint. The sound row is the one omission: v1 ships silent, so a sound toggle would be a control with nothing behind it. The override's note is the override's own description, because one line for all four was wrong for two of them. One status row is not in the design's list of settings, and it earns its place: the device's answer to the write. A refused write means the day is not being written down, and the user has to be told somewhere they look. **Pass 50 told the truth about the bridge.** The overlay row read "Not granted" and opened Android's overlay settings — in a build with no native module the app is not in that list, so the row was a promise the app could not keep. The row now says "Not in this build", offers no tap, and says under the group that the signals and the overlay are not in this build. **Pass 51 made the rows true.** The three permission rows were read once, when the screen opened, and never again: the user granted the overlay in the system settings and came back to a row that still said "Not granted". Everything the device answers is read again the moment the app is in front of the user again. The Goals row showed the goals joined with commas in a line that truncates, so it now counts them. **Pass 55 made the storage row true.** The row said Saving while the app was running on a world it had not read and was writing nothing down, and it said Saving when the device had refused the last write. It follows the world and the write now, and it says why underneath. And every value the screen shows lives in one pure module, so the app's account of itself can be held by a test. A refused mode change now keeps the Awakening open on the mode scene and says why, instead of the world holding a mode the user never chose. **Pass 62 made the record visible.** The app kept a picture of the user and the user could not see it: the constraints, what works, what fails, what to avoid, the observations and the needs map were on the device and nowhere else. The screen carries the row and the sheet behind it now, each line of the System's picture with a button that takes it back. The sheet is a plain list of lines, in the same shapes as the rest of the app, and the row is a label and a value like every other row. |
| 16. Copy and text rules | done | Audited screen by screen: short, sentence case, no filler. No uppercase strings remain. The lines that only restated the content were cut, and the ones that carried no information were replaced with the fact they were hiding: the tally does not repeat itself, the stat sheet invents no evidence, the Vault prints no slogan and the Codex header prints no count. A shouted label is now refused by the source test as well as by the audit. **Pass 47 made the rules holdable.** The copy the model writes was only checked in two fields, and even there only warned, so a shouting plan shipped. `src/engine/copy.ts` now holds the rules, the checks and the repairs, and walks every string the user can read: the reply lines, the System lines of the sealed events, the question prompts, the Gate items, the shelf, the two-minute titles, the chain names. The copy is put back rather than refused — a shouted word, a shouted currency and an exclamation mark in the System's voice are fixed, and the note tells the next night what the model wrote. The currency agrees with its number everywhere it is written, the buttons are one or two words, the System's own lines no longer talk about the System in the third person, and the Close Day insight is a fact about the user's week instead of a second copy of the tally. `tests/copy.test.ts` reads the app's own sources for the tone rules. **Pass 48 held the words to the glossary.** design.md §21.8 asks for terms that match the concept doc's glossary, and the copy pass fixed the copy it had read without a rule for the words themselves. The app, the engine and the prompt now speak of dungeons, and the names that are proper — the Gate, the Codex — keep their capitals: `tests/terminology.test.ts` reads every source for both. **Pass 54 held the numbers to their nouns.** Every number the user reads is held by the world and written by one rule: the unit of a target is put back into its number, the counts of one and two are figures as well, the Codex row names what it counts, and a cost of nothing is not drawn at all. The scan reads the views as well as the literals, because a view writes its text the other way round, and it fails on a number in front of a plural noun, on the "noun(s)" form and on a plural written by hand. |
| 17. Accessibility and performance | done | Contrast-safe tokens, 48/56dp targets, reduced motion, screen-reader labels that describe the state on the Core, the floors and every interactive row. **Pass 31 measured the rule instead of claiming it.** The palette is held by `tests/contrast.test.ts`: every tone passes on every surface the design allows it on, and `text-3` is refused on the two surfaces where it cannot. The quiet tone was moved to `#8A8277` because the old one measured 4.45:1 on `surface-1`. Every fixed height that held text became a `minHeight`, the field and the Space's line slot are sized from the type scale and the system font size, the choices are wrapped in a `RadioGroup`, the options are radios and checkboxes rather than buttons, the progress bar carries a name and a value, the notice and the planning status are polite live regions, and the sheet's scrim is out of the accessibility tree. **Pass 32 read the performance half.** The ambient layers share one clock at thirty frames a second, the background's drift no longer shrinks every time the app comes back, the ranking and the slider move by transform instead of by layout, the dock does not restart a fade that cannot change anything, and the quest's countdown is a real clock with seconds in it. **Pass 54 gave the numbers a voice.** A numeral is one accessible element — the figure and its unit are read as one thing — and the market's price is one too, because the glyph beside it says nothing to a screen reader. |
| 18. Personas and the UI | done | Copy changes, structure does not. |
| 19. Expo implementation notes | done | The exact stack from the document, installed with `npx expo install`. |
| 20. Anti-patterns | done | Audited screen by screen. No borders, no dividers, no uppercase, one accent per screen. |
| 21. Pre-ship checklist | in progress | Static passes are done, screen by screen: focal point, emptiness, border, case, text, colour, shape, thumb, contrast. **Pass 49 ran the checklist.** The twelve questions now live in a test that reads the sources, because a border, a hand-written radius, a second accent or a primary action that scrolls away are in the code and not on the screen. `tests/preShip.test.ts` asks the questions a source can answer: the radius scale, the touch floor, the metrics and the alphas that come from the table, one accent per screen, clay only for stakes, one primary action, the primary action out of the scrolling body, one focal card, no spring numbers outside the theme, the ambient layers that pause, and the moment that stays under two and a half seconds. The sweep underneath it moved every measurement the app draws into `src/theme/tokens.ts` — twenty-four files, twenty-five new tokens, the two shadows and the five alphas — and gave the focal card one component instead of three hand-rolled copies. The on-device pass at 130% font scale and reduced motion is still open. |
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
| 25 | The release build is not minified and lint does not gate it. | The Usage Access permission is a special permission that the Android lint checks do not understand, and R8 on a new React Native version is a common source of release-day failures. A larger APK that installs is worth more than a smaller one that does not. **Superseded on the minifier by decision 515** — the owner asked for a minified release, and the risk was carried by the keep rules and by a device pass. **And superseded again by decision 519**: the minifier is off, so the original decision stands as it was. The lint gate stands either way. |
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
| 39 | v1 ships silent and the Settings screen has no sound toggle. | design.md §9 says sound is optional and off by default in v1. A switch that turns on nothing is a placeholder, and the brief forbids placeholders. `settings.sound` stays in the world state so a later version can honour it. **Deviation** from design.md §15.14. |
| 40 | Every haptic goes through `src/services/haptics.ts`. | The components are decoupled from the store, so the preference needs one home. The service is the only file that imports `expo-haptics`, which is what makes the Settings switch honest. |
| 41 | A completion has a 90-second deadline. | A provider that accepts the connection and then goes quiet would otherwise leave the planning call pending forever and the day would never start. |
| 42 | The auto-run worker respects `settings.autoRunTime`. | The worker used to close the day the first time the system woke the app, which could be hours before the chosen time. |
| 43 | The override rules live in one module. | plan.md 14.2 says the System must respect the user's override. If each path asked its own question, the stakes, the interrupts and the planner would disagree. `src/engine/overrides.ts` is the single answer. |
| 44 | An override lasts until the day closes. | An override is a statement about today. It clears when the day is sealed, so a forgotten "sick" cannot quietly rewrite the whole week. |
| 45 | The two-day answer is a `plans` array. | The shape of a day does not change; only the envelope around it. A single-day answer stays a single object, so a provider that only knows one shape still works. |
| 46 | A day that was written ahead of time goes live by itself. | The plan book holds a plan for tomorrow. On that date the app activates it: the quests are offered and the day opens. Nothing asks the model again. |
| 47 | The mid-day rewrite replaces the quests that were never taken up. | The work already done stays. The settled quests stay in the plan so the tally and the digest stay honest, and the running quest keeps running. The plan becomes `amended` — the state plan.md 14.2 already had for this. |
| 48 | A mid-day rewrite has no fallback. | If the model cannot rewrite the day, the day stays as it is. Running a scaled-down plan over a day that is already half done would be worse than doing nothing. |
| 49 | A wake trigger cannot be always true. | A trigger that fires the moment the day goes live would rewrite the day immediately and again the next tick. The validator rejects it. |
| 50 | The plan reveal plays itself in 2.4 seconds. | design.md 15.7 says the whole beat is under two and a half seconds. The Enter button stays for anyone who wants it now. |
| 51 | The plan carries its own reason. | plan.md 6.3 step 8 and 12.3 ask for a decision log. The note lives on the plan, so the journal can write it down when the day closes. The validator warns when it is missing and never rejects the day for it. |
| 52 | The day history shows the last seven days. | design.md 15.11 says history appears on the You screen. A week is a meaningful window and keeps the screen's emptiness; a full archive belongs in a future screen, not on this one. |
| 53 | The awakening distillation waits for a model. | plan.md 10.1 wants the letter read by the AI. There is usually no provider configured at the end of the Awakening, so the call runs the moment one exists. The mark on the profile keeps it to one call, and a rewritten letter clears the mark. |
| 54 | The awakening distillation never empties the user's words. | The letter, the goals, the baseline and the schedule are the user's. The model may add to them; it may not replace them with nothing. |
| 55 | A stat without evidence is dropped. | plan.md 7.5: "Every stat must declare what real evidence moves it, so growth is earned and never arbitrary." A stat the System never measured is not shown. |
| 56 | The onboarding asks for the schedule, the plan length and auto-run. | plan.md 10.1 lists them in the initial setup. The last scene became the daily rhythm. The auto-run time is set to the close time, because the auto-run closes the day. |
| 57 | The planning state is a count, not a flag. | The nightly plan and a mid-day rewrite can be in flight together. A flag would be cleared by whichever finished first. |
| 58 | The rewrites are chained. | A wake that arrived while another wake was running used to be swallowed. Now it waits its turn, and the budget is checked again when it runs. |
| 59 | A persisted world never comes back "planning". | A planning call cannot outlive the process. A world saved mid-call comes back as not planning, or the Space waits forever. |
| 60 | The tool budgets read `PLAN_LIMITS`. | plan.md 13: the budgets are frozen and code-owned. One place holds the numbers, so the tool layer and the engine cannot disagree. |
| 61 | The ranking is dragged, not tapped. | design.md 13.6 asks for a drag handle that appears only while dragging. A drag alone would be unreachable with a screen reader, so the row also carries the increment and decrement actions. No caption explains it: design.md 16.7 forbids instructional text. |
| 62 | The sheet carries its own gesture root. | A drag inside a React Native `Modal` never sees the touch without one. The root layout's root is not enough for a modal. |
| 63 | A sealed quest is a quest like any other. | plan.md 6.5 hides the content until it triggers, and says nothing about what happens after. Once the System speaks, the quest has to be real: accepted, run, paid, counted. The seal is about visibility, not about being outside the world. |
| 64 | The day holds one list of quests. | `dayQuests` is the single answer: the plan's quests and the sealed quests that were revealed. The tally, the rewards, the stakes, the expiry and the Space all read it, so they cannot disagree about what the day held. |
| 65 | A rewrite merges the sealed content, it does not replace it. | The sealed content of a day is its history. A declined interrupt stays declined, and the day's budgets still hold after the rewrite. |
| 66 | The two-minute version has its own clock. | The point of the small door is that it is small. It keeps the state machine: accepted, then running, with two minutes on the clock. |
| 67 | The Space has one focus. | A running quest, then an accepted one, then an offered one. The accepted quest used to be unreachable from the Space, which is where the user looks first. |
| 68 | The slider has a thumb. | design.md 13.6 says so. The stepper stays beside it, because it is the same answer without a drag. |
| 69 | The background plan reads the memory. | The auto-run is the same planner with the same files. A plan written in the background without the user's own words is a stranger's plan. |
| 70 | The pre-digest retrieves the user's notes. | plan.md 6.3 step 2 asks for the few most relevant past notes. The notes are derived from the memory files; the frozen core is left out, because it is not the user's history. |
| 71 | A notification target is built in one place. | An interrupt carries its id into the route, and a tap that cold-started the app is read from the last response — when it is recent. |
| 72 | A day that is written ahead of time waits in the book; it does not open the day. | plan.md 5.2 calls the day the unit of truth. Activating tomorrow's plan at ten in the evening made the day look lived in before the user touched it, and it broke the missed-day count, because the last opened day was tomorrow. |
| 73 | The ids of a day are renamed only when they collide. | The world keeps one runtime table. Namespacing every id broke 36 tests and moved the cross-day gate pool and market stock, which must keep their ids. Renaming only the collision keeps the model's own ids in every single-day world. |
| 74 | The gate pool and the market stock are never namespaced. | The gate remembers what it pulled and the market remembers what it sold. Their ids are cross-day objects and a rename would break the codex sets and the stock. |
| 75 | The live ids of a day are reserved against a rewrite. | A revealed sealed quest is live. A rewrite that reused its id would take over its runtime, so the id is reserved the same way the carried quests' ids are. |
| 76 | The Plan reveal plays when the plan goes live, not only at the close. | design.md 15.5: the reveal "plays or waits for morning according to the setting". With the default setting it never played at all. The Space plays it in the moment the day opens, once. |
| 77 | The plan on show is a selector, not "the newest plan". | The reveal has two moments: the close, where the plan just written is on show, and the morning, where today's is. One selector served both and showed the wrong day. |
| 78 | Entering a reveal opens Today only when the plan is live. | In the evening the plan for tomorrow is still waiting for its date, so Today held nothing and the user landed on "Nothing scheduled." after pressing Enter. |
| 79 | A plan written the night before waits for the wake time. | The wake time is when the plan is revealed. The day went live the moment the app was opened, at any hour. The lifecycle tick opens it when the time comes, so it also opens when the app was already open. |
| 80 | The fallback is a property of the plan, not of the world. | The world flag was cleared the moment the plan went live and no screen ever read it. The plan carries the mark, so the day can say what it is: "Couldn't plan the day. Using a lighter version." |
| 81 | The day digest names every quest the day held. | A revealed sealed quest is a quest like any other (decision 63), so the digest has to be able to name it, and a quest the rewrite took off the table has to be gone from it. |
| 82 | The reply line is chosen by code, from the plan's own lines. | plan.md 6.1 asks for the six variants per quest. Code picks the one that matches what happened, so the tone is the persona's and the choice is never the model's at the moment of truth. |
| 83 | The day keeps a ledger of what it has spent. | plan.md 14.3 gives the day a physics. A cap that is only checked when the plan is written is not a cap: the sealed content, the rewrites and the questions the user is shown all spend from the same budget. The ledger is the last word. |
| 84 | The caps live in one place, `DAY_BUDGET_LIMITS`. | The validator, the engine and the tool layer all need the same numbers. Three copies of the same literal is how a retune goes wrong. |
| 85 | The gated tool tier spends the live day. | plan.md 14.4 puts the interrupts, the hidden quests and the mid-day wakes in the gated tier. The tool layer and the stage share one ledger, so a gated call cannot approve something the engine would refuse. Without a live day the run keeps its own counters, which is what the journal does. |
| 86 | A rewrite is given the day's remaining room, not its own. | A rewrite is not a new day. It is the same day with new content, so the cards the user has already seen and the cards still waiting count against the cap. |
| 87 | The plan book is one pure module. | The store and the background worker both write days into the book, and they had already drifted once. The rule is now in `src/engine/planBook.ts` and is tested on its own. |
| 88 | The reveal is marked on the day. | The reveal belongs to the moment the plan goes live. A fact about the day belongs to the day, where it survives a restart and cannot be replayed by a tick or a navigation. |
| 89 | A rewrite stamps the moment it changed the day. | The user comes back to a plan they have never seen. Without a timestamp, nothing tells them the System changed it while they were away. |
| 90 | "Is there a model" and "is there an API key" are two questions. | The app speaks the OpenAI shape, and a model running on the user's own machine answers without a bearer token. Treating the key as the test refused a model the app could have used. |
| 91 | The dock owns the route map, and it ignores the tab it is already on. | The map was copied into four screens, and pressing the current tab stacked a second copy of the screen behind the back gesture. |
| 92 | A locked codex entry shows its own shape in a darker tone. | design.md 15.9 asks for a darker silhouette, not a padlock. The full grid is visible from the start so the player can see what they are chasing. |
| 93 | The count-up takes a delay. | design.md 15.5 asks for the three reward numerals to count up one after another. A counter that cannot wait cannot line them up. |
| 94 | The first goal is one line. | The Awakening captures a goal, not a list. Settings owns the list from then on, one goal per line, so the same field is never parsed two ways. |
| 95 | The free tier can search the memory. | plan.md 14.4 promises it and 17.1 calls retrieval the biggest token saver. Without it the planner read whole files to find one line. The index is built from the files themselves, so it cannot drift. |
| 96 | The search is built per line, not per section. | A two-word question against a section of a dozen lines was diluted by everything around it. A line is the size of a question. The section heading travels with the line so a question about a topic still finds it. |
| 97 | A search hit has to share a word with the question. | The local embedder hashes words into 256 buckets, so two short texts that share nothing can land close by accident. The embedding ranks the candidates; the word decides which of them are real. |
| 98 | The index is cached by a hash of the body, not by the size. | A patch that changed a line without changing the length of the file left the cache valid and the search answered with a line that was no longer there. |
| 99 | The similarity check looks inside the candidate set. | "Is this candidate too close?" and "what is most similar?" are two questions. The old answer compared the candidate against the top of the whole index, which three unrelated notes could push it out of. |
| 100 | A patch replaces the whole section. | The replacement may or may not carry its own heading. Keeping the old heading and appending the replacement wrote the heading twice, and the section that had just been written could not be read back. |
| 101 | The logs roll over. | The logs are appended to and the append refuses to write over the budget, so a full log dropped the record of a closed day without a word. Each log has a line count, and the oldest lines are trimmed when it is reached. |
| 102 | The interrupt's System line is part of the plan. | design.md 15.4 wants a fact, not a mood. The plan writes the line; when it does not, code derives one from the condition. The hardcoded "The System saw that." is gone. |
| 103 | The reward chip shows every currency that is paid. | A reward is xp, gold and keys. One glyph for three currencies told the user the wrong number. |
| 104 | The permission is read when the app comes back. | Usage Access and Health Connect are granted in the system settings, outside the app. Asking straight after opening them always answered "no". The consent and the permission are separate: a signal the user turned off stays off. |
| 105 | A streak shield absorbs the missed day in code. | The Market sold an item that did nothing. The shield is spent by `markMissedDays`, the streak survives, and the Return screen says how many shields held it. |
| 106 | The cooldown lift lifts the cooldown by its minutes. | The item promised a number of minutes and the code cleared the whole cooldown. The Market sheet now says exactly what each item does. |
| 107 | The day keeps the facts and drops the decoration. | The Complete Day line repeated the tally, the stat sheet invented an evidence source, the Vault printed a slogan and the Codex header printed a count the design says not to print. |
| 108 | The locked floor keeps its title. | The lock glyph already says the floor is closed. A plan the user cannot read ahead of time is a plan they cannot plan around. |
| 109 | One permission read is in flight at a time. | The Space and the Settings screen both listen for the foreground. The store shares one read, so the native call happens once. |
| 110 | The search threshold is measured, not guessed. | The local embedder puts a reworded observation between 0.6 and 1.0 and two unrelated ones near zero. The thresholds in the code say so, so the next reader does not have to re-derive them. |
| 111 | The reveal is told which plan it shows. | The Space, Complete Day and Return all send the user to the same screen. If each of them picked a plan on its own, the screen and the mark could disagree and a reveal would be lost or repeated. The date travels with the navigation. |
| 112 | The reveal plays once per plan, not once per day. | The mark belongs to the plan. The day record is rewritten when the day opens, so a mark kept there was lost the moment the day started. |
| 113 | One close, one reveal. | At the close the reveal shows the plan for the day after the day that was closed. The plan for the day after that waits for its own close. |
| 114 | The day waits for the wake time, whoever wrote the plan. | The morning setting holds the day until the user is there for it. The rule lives in one helper, so the model's plan, the starter plan and the plan written in the background all behave the same. |
| 115 | A missed day does not come back. | The next day the user can live is today when the day that was closed is in the past. The arithmetic lives in one helper, so every path that writes the next plan agrees. |
| 116 | The auto-run settles the day the user left open. | The background worker used to look for a day that was open today. It now closes the last day the user opened, the same one Complete Day would close. |
| 117 | The phone reads the usage when the app comes back. | The minutes the user spent scrolling exist while the app was in the background. Reading them then is the only moment they mean anything, and it keeps the promise that nothing is collected in the background. |
| 118 | Code owns the number in a usage line. | The plan wrote the threshold; the phone knows the truth. "You have been scrolling for 47 minutes" has to be 47, not the number the plan hoped for. |
| 119 | There is a condition for being idle. | plan.md 7.3 names the line that makes the System eerie: "You have been idle for 47 minutes". The fact was in the digest the whole time with nothing reading it. |
| 120 | Every signal has a producer. | plan.md 14.1 lists fifteen signals. The ones without a feature kept their names and never fired. Now the app opening, the health summary, the review coming due and the user's own note are all recorded with a reason for the run. |
| 121 | A condition's clock is checked like every other clock. | Code reads these clocks when the day runs. A broken one means the event never fires and nobody can say why, so the validator says it instead. |
| 122 | The usage facts carry the day they belong to. | The digest is a per-day summary. Yesterday's minutes must never answer today's condition, so the day is part of the facts and a new day starts with a clean history. |
| 123 | A week starts with a clean sheet. | The weekly cap is a fraction of what the user had banked at the start of the week. Last week's losses do not follow the user into the new one. |
| 124 | The banked gold follows the gold. | A coin spent in the market is not there to be cut by a missed day. Every place that moves the gold moves the bank with it. |
| 125 | The gold never goes into debt. | The XP is clamped to the level floor so climbing out stays possible. The gold has no floor, so the loss takes what is there and stops. |
| 126 | A refused mode change says so. | plan.md 8: a hard mode locks for seven days. The lock-in is a rule, not a glitch, and the sheet stays open with the reason and the day the lock runs out. |
| 127 | The usage digest is the day's own window. | A day the user left open and came back to days later must not be settled with the minutes of every day in between. The window ends at the next midnight, and no later than now. |
| 128 | Every screen has the same way out. | A screen can be opened from a notification when the app was dead, so it may have no history behind it. One helper leaves a screen: back when there is somewhere to go, the Space when there is not. |
| 129 | A new title waits for its window. | plan.md 20 lists the title-unlock window as a screen of its own. The wait lives in the state, so the moment plays once and cannot be replayed by a restart. |
| 130 | The model is told how wrong it was. | plan.md 10.5: the AI scores itself after every close. The digest carried the numbers and nothing read them. Now one pure module turns the closed days into a verdict, and the nightly plan and the weekly review both get it. |
| 131 | The taper is real. | plan.md 9.6: the gamey layers fade as the habit solidifies. The phase moves when a day closes and when a day is missed, and it scales the odds of the bonus and the critical roll. The phase function and the taper numbers existed for a long time with nothing calling them. |
| 132 | The world bible is cumulative. | plan.md 12.2: a title earned in March is still true in December. The journal writes the world's own list, never the latest review's proposal, so the second review cannot erase the first. |
| 133 | An unlock plays once. | A class is earned the way a title is earned. The window opens only when the class the user holds actually changes. |
| 134 | The way out is one helper. | design.md 21: no dead ends. Every screen that leaves uses `leaveScreen`, with the fallback that belongs to it. No screen calls `router.back()` on its own. |
| 135 | The world keeps a window, not the archive. | plan.md 12.2 and 16.1: the digests and the plans are written down to the memory files at every close. The world keeps the last ninety digests and the last twenty-one closed plans, so a year of use does not turn the saved state into a megabyte. |
| 136 | A signal belongs to a day. | plan.md 14.1: the signals are written down when the day closes. The world's own copy is capped, and a signal from a day that is still open is never dropped. |
| 137 | The review is checked like the plan. | plan.md 13 and 17: code owns the limits. The review and the Awakening have schemas now; an answer that does not fit is a failed call, not a broken world. |
| 138 | A tick that changes nothing writes nothing. | The stage ticks every thirty seconds. The evaluation hands back the same world when nothing happened, so the app does not write its whole state to the disk on every tick. |
| 139 | The journal mark is a date, not a count. | The world writes each closed day down to the memory files. The mark that says so lives in the world as a date key, so it survives a restart and keeps working when the history reaches its limit. |
| 140 | A day is read for the day it belongs to. | The usage digest and the health digest are both windowed to the day that is closing. A day settled late reports its own steps and sleep, not the days in between. |
| 141 | A quest can be dodged. | plan.md 7.1 and 8: the quest screen offers the way out of a quest without doing it. The stakes are on the screen first, the engine records what the dodge actually cost, and the day marks the floor as dodged. |
| 142 | The mode owns what a dodge means. | Standard notes it, Hard calls it out and raises the stake, No Mercy raises the stake and hands the same quest back until it is cleared. Every dodge raises the stake by a code-owned step, capped by the mode's ceiling. |
| 143 | The chain's states run. | plan.md 7.2 and 14.2: taking a floor enters the dungeon, clearing a floor moves it on, the boss floor is entered as `boss`. A chain broken by a dodge, or not cleared when the day closed, collapses — and the digest says so. |
| 144 | A closed door is not billed. | plan.md 7.3: the stakes are visible before the choice. A floor the System kept locked expires without a stake; the floor that was on the table still costs. |
| 145 | The lock-in starts with the choice. | plan.md 8: the Awakening picks the mode through the locked action, and the profile patch refuses to carry the mode at all. |
| 146 | A screen never invents content. | design.md 16.11: with no plan to show, the reveal says there is no plan. It does not fill the beat with words that were in no plan. |
| 147 | One number owns the price of a dodge. | The stake as the mode sees it — what the plan wrote, what the mode takes of it and what the dodges added — is one function in the engine. The screen shows it before the choice; the engine charges it. The actual amount, after the weekly cap and the purse, is reported separately and shown after. |
| 148 | The screen believes the engine about the lock. | The Today screen asks the engine which floor is open and does not override the answer. The one exception is the floor the user put down: it is finished with, not closed. |
| 149 | The planning calls queue instead of merging. | A request that arrives while another one is running waits its turn and then checks again. A request for a day the first call already wrote costs nothing; a request for a day it did not write makes its own call. |
| 150 | An answer is filed, not stored. | plan.md 7.4: the answer goes into the memory at the location its hidden reason names, and the last answers are given to the planner. The label the user picked is what is written down, never the option id. |
| 151 | A closed quest is never locked. | A quest that was put down or that ran out of time has nothing left to lock, even when its chain has collapsed. The screen says how it ended. |
| 152 | A screen waits for the truth. | The Return screen says nothing until the missed days are marked. The Settings screen never writes a key it has not seen. The Complete Day screen runs its ceremony only for a day that is open, and only once. |
| 153 | A gesture is not the only way in. | The Gate is opened by holding a pill, and a screen reader cannot hold. The button carries an accessibility action that opens the Gate, and the pull is one function both paths call. |
| 154 | The takeover is the delivery, the notice is a nudge. | An interrupt goes to the native overlay, or to the in-app takeover. The notification rides beside the takeover and never in front of it: a device that will not post a notice still gets the interrupt. |
| 155 | One job, one failure. | The notices and the auto-run worker are two jobs in the lifecycle effect. Each one fails on its own, so a device that will not schedule a notice still runs the worker. |
| 156 | The collection is the truth. | The Gate pool is what is up for grabs now; the codex is what the user has won. The Codex screen shows both, the memory file holds the collection, and the nightly prompt carries the recent wins. |
| 157 | The engine never reads a clock. | Every engine function takes the time it needs as an argument. A Gate item is stamped with the moment it was won, so the code can be tested against a known day. |
| 158 | One launch is one signal. | The app-open signal is recorded once per launch and once per real return, with a gap between them. The event log holds one line for one event. |
| 159 | A prompt is a value, not a step. | The nightly prompt is a pure function of its parts, so the map, the digest, the answers and the codex can be read in a test without a provider. |
| 160 | Turning a signal off takes the numbers with it. | The usage facts are dropped when the user stops sharing the signal. A sealed condition and the next plan cannot read what the user no longer shares. |
| 161 | The paid reward is the paid reward. | The written reward is the offer; the roll and the boost decide what is paid. The engine records what the purse received and the celebration shows that number. |
| 162 | The weight belongs to the token. | There is no bold prop on the text component. The type scale carries the weight, because two weights per screen is a rule and an escape hatch is how rules die. |
| 163 | A sealed quest is a quest. | The economy bounds, the daily budget and the id rules apply to the quests inside sealed events exactly as they apply to the quests of the day. A quest that is paid when it is cleared cannot be written outside the ceilings. |
| 164 | The fallback must pass the validator it is built for. | The scaled-down plan carries the average of its own quest predictions and the stakes of the mode it is built for, so the night the model is unreachable does not also take the user's own plan away. |
| 165 | A warning is not a throwaway. | The validator's warnings travel with the world and are handed to the next plan. The code's opinion of the last plan is the first thing the next prompt asks the model to put right. |
| 166 | The read has to be of the file that is written. | The validated tier writes the stats in the stats and the codex in the codex, and only after that file was read. A read of something else is not read-before-write. |
| 167 | One number, one place. | The amount of a reward and of a stake is written by one formatter, so the overlay, the notification and the screen quote the same numbers. |
| 168 | A notice is followed when what it points at is alive. | A tapped interrupt notice is acted on only while the interrupt is still waiting for an answer. The timestamp of a notice is when it was posted, not when it was tapped. |
| 169 | The setting is the truth, the registration is the attempt. | The worker reads the auto-run setting before it closes anything, and the Settings screen asks the platform whether the worker is registered. A flag that remembered an attempt is not a memory of a result. |
| 170 | A closed day is never lost. | The worker writes the world down on the failure path too, and the planning call has its own catch. A model that is down costs a plan, never a day. |
| 171 | The screen may not claim a moment that has not happened. | The ceremony says "Ending the day." while the day is ending, and the button that seals it says so. The Core contracts while the day ends and pulses while the plan is written. |
| 172 | A stored response is taken, not read. | The last notification response is cleared when it is acted on, so a cold start does not replay a notice from another day. |
| 173 | The market never spends coins it cannot deliver against. | plan.md 9.5: code sets the effects and the limits. A reroll for a quest that is gone, or a pass for a day that is not in the book, is refused before the purchase and not after it. The refusal is a line the user can read. |
| 174 | The market effect has to point at something real. | The validator compared the shape of the effect with the type and never with the target. A reroll that names a quest the day does not have is an item that steals, so the night is rewritten instead. |
| 175 | The prompt teaches every shape the schema accepts. | The prompt offered one effect and a type the code refuses. Any plan that stocked a reroll, a boost or a lift was rejected wholesale, for a reason the model had no way of knowing. |
| 176 | The purse is the record of what a day paid. | The boost changes the xp a quest pays. The ceremony and the digest read the payment the engine wrote, so the wallet and the summary cannot disagree. |
| 177 | An open day is always closable from the Space. | The new day's plan waits while an older day is open, so without this the Space said "Nothing scheduled." and offered nothing. The Core opens into its arch, because the day is waiting to be closed. |
| 178 | A plan belongs to the day it names. | The plan book is keyed by date, so the date the answer claims decides which day it belongs to. Matching by position gave the wrong day to the wrong plan and lost a day of a two-day plan without a word. A day the model did not write is filled in by the starter plan, so the book always holds every day the request asked for. |
| 179 | The retry carries the errors of the attempt it fixes. | The list of errors was scoped to the attempt that filled it, so the prompt that asked for a fix was empty. The model cannot fix what it was never told. |
| 180 | A thrown-away attempt leaves nothing behind. | The warnings of a discarded attempt belong to that attempt. Only the accepted plan has something to say about the next night. |
| 181 | The review's record is never the line that gets dropped. | The weekly review writes its lines through the same log that makes room first, and its patterns are merged and cut down instead of being refused when they do not fit. |
| 182 | The memory is a set of folders, and the tool layer says so. | A path that walks out of the brain is refused with a reason the model can read, whatever the caller named. |
| 183 | Every day is the user's local day. | The answer to a question card is dated with `dateKey`, like every other day in the app. One line in Greenwich time was one line too many. |
| 184 | The next plan is the earliest day ahead. | The reveal shows the day the user is about to live, not the last day in the book and not a day from last week. |
| 185 | A rank is earned by levelling up. | The penalty may force the rank one step down, but the loss is capped at the level floor, so the level does not move. Re-deriving the rank on every reward undid the consequence the moment the user did anything. |
| 186 | A failed read never stops the stage. | The usage digest is a convenience. The timers still expire and the sealed content is still evaluated when the read fails, and a request that has its own fallback never rejects. |
| 187 | The clock is read through the clock reader. | The wake time is a number of minutes since midnight and `now` is a timestamp; comparing them directly is always false. The Space asked whether it was waiting for the morning with a comparison that could never be true, and it said "Nothing scheduled." instead. |
| 188 | A notice never says what is not there. | The morning notice announces a plan, so it is armed only while the morning it would fire in has a plan behind it. A day left open has no plan behind the next morning, and the open-day reminder takes its place. |
| 189 | A setting that cannot be reached is not a setting. | The `notifications` setting was read by the lifecycle and by nothing else: no screen could turn it off, and turning it off did not take the scheduled notices back. Both are fixed — the notices are in Settings now, and the setting cleans up after itself. |
| 190 | One override, one description. | The Settings note was written for the strictest override and was wrong for two of them. The note is now the override's own words, which is what the code does. |
| 191 | Every currency has the same price range. | Shards were exempt from the price floor, so a shard item could be free. A free shard exchange is a free guaranteed pull, and the shards stop being a sink. |
| 192 | One rule fills the window, for both writers. | The app and the background worker wrote days into the book with two copies of the same rule, and one of them was out of date. `plansForWindow` is the rule; the night written in the background is the night the app would have written. |
| 193 | The deadline covers the whole answer. | `fetch` resolves when the headers arrive, so a timer that is cleared there does not cover the body. A provider that answers and then goes quiet held the planning call open forever. |
| 194 | The verdict is about the current form. | The calibration averaged every day the world kept — ninety of them. A user whose ability changed carried a verdict written mostly from months ago. The verdict is written from the last fourteen days. |
| 195 | The shelf is a shelf, not a catalogue. | A bought item is gone. The market took the coins again and again for the same thing, and a second xp boost quietly threw away the hour the first one had left. The sold mark lives on the item and survives a rewrite of the day. |
| 196 | The coins are only spent when there is something to hand over. | A cooldown lift with nothing to lift and a shard exchange with nothing rare to give both took the money and handed over nothing. The market refuses them before the purchase and says why. |
| 197 | A promise on the screen is a promise in the code. | The shard exchange promised "one rare or better collectible" and could pay a common. The fallback that keeps a promise is the one that keeps it; the other kind is a lie. |
| 198 | The fallback is the richest thing below. | The Gate fell back to a bag of every rarity below the drawn one, so a one-percent legendary draw paid a common three times out of four. It falls back to the richest rarity the pool holds at or below the drawn one. |
| 199 | The night is measured to the minute. | The quiet hours were tested against the hour the walk was in, so a window that started at half past midnight ran half an hour late and a span that crossed into the night counted the night as awake. The span is the unit now. |
| 200 | The time left is the time the user can spend. | The expiry knew the window pauses during the quiet hours; the countdown and the ring did not. A one-hour quest said "two hundred and ninety minutes left" at three in the morning. |
| 201 | The cards are live UI, not a form. | The Space asked the next question card the moment the last one was answered, so the day opened with three sheets in a row. One card is asked at a time, and the next one waits for the Space to have been in front of the user for a while. |
| 202 | A gesture is built once. | The ranking and the slider rebuilt their gestures on every value change — in the middle of a drag, under the finger that was holding them. The value and the callback live in refs now. |
| 203 | The world is read back through a migration, not through the schema. | A plan is written by the model and validated, but a stored plan is read back exactly as it was written. The migration fills in what a newer version added and drops what cannot be repaired: a half-plan is worse than no plan, and a day without a date cannot be opened. |
| 204 | A plan that was on the stage stays on the stage. | The day records know which days were open. A stored plan that does not say what it is takes its state from the day it belongs to, so an update never reopens a day and never loses the work in it. |
| 205 | A counted number stays counted. | The tally was tied to the phase of the ceremony, so it counted back down to zero when the rewards appeared. The number of the day is latched once it has been counted. |
| 206 | A sealed question is a card like any other. | The validator checked the plan's own cards and stopped there, so a card inside a sealed event reached the screen with no options. The checks live in one place and run over both. |
| 207 | Every missed day drops a step. | The penalty re-derived the rank from the level before dropping it, so the second missed day gave the first drop back. The rank follows the level down and a drop stays dropped until the user levels up. |
| 208 | A number of hits is a number of hits. | The memory search used the count it was given, and a negative count asked for everything but the last entry. The count is clamped. |
| 209 | One card at a time, and all of them. | A flag that lived for the lifetime of the Space meant the other cards were never asked. The wait is a dwell instead of a flag: the cards arrive one at a time, and they all arrive. |
| 210 | The Core is a button only where it is an action. | On seven screens the Core announced itself as a button and did nothing when it was pressed. It is a picture of the System everywhere except the Space. |
| 211 | A rewrite carries its reason. | The System woke the model to rewrite the day and never said why. The reason is the point of the wake: it travels with the call and the prompt says it. |
| 212 | An answer keeps its shape. | A ranking was filed as a list, so the places the user set were never written down. The answer is filed as what it is: ids and places. |
| 213 | A field says what it is. | Every input in the app was announced by its contents and nothing else. The field carries the name; the floating label is a picture of it. |
| 214 | A limit of zero is no answers. | `slice(-0)` is `slice(0)`, so asking for no answers returned every answer the user had ever given. The limit is clamped before the slice. |
| 215 | A call that was cancelled before it started does not start. | An already-aborted signal never fires again, so the listener alone let the cancelled call go out anyway. The signal is read as well as listened to. |
| 216 | A moment ends once. | The moment called the callback it was given when it opened, and a skip left the timers running. The callbacks are read through refs and a skip takes the timers back. |
| 217 | One broken file is one broken file. | The world and the memory were read inside one `try`, so a note file that could not be parsed took the levels, the days and the money with it. They are read on their own now. |
| 218 | The moment owns the haptic of the moment. | The quest screen played a success notification and then opened a moment that played its own, so a completion sounded twice. The table in design.md 9 has one line per event, so an event has one player: the moment. |
| 219 | A big moment has a beat of its own before it is named. | "Heavy impact, then success" is two haptics, not one. `haptics.heavySuccess()` fires the impact and the success 140ms later, so the reveal is felt before it is announced. |
| 220 | The boss is the engine's answer, not the plan's flag. | The engine decides the boss from the chain — the flagged floor, or the last one — and the screen was reading the flag alone. A plan that flagged no boss had a boss in the engine and none on the screen. `bossFloorId` is exported and the screens ask it. |
| 221 | A rank up is a rank that went up. | The outcome compared the two ranks for inequality, so a rank that dropped was announced as a rank up and felt as a heavy success. A loss is never felt as a success. |
| 222 | The answer to an action is computed from the live world. | The store keeps a synchronous mirror for exactly this: an action must be able to say what it did without waiting for a render, and a `setState` updater may run later, or twice. |
| 223 | The hold ticks, and the ticks stop when the hold ends. | design.md 15.8 asks for a ticking hold. The interval that did the ticking was only cleared when the finger came up, so the build kept buzzing under the reveal. |
| 224 | Both ways into the Gate are felt the same way. | A screen reader activation is a button press, and the press impact belonged to the touch path alone. The assistive path plays the press impact; the completed hold keeps its own release impact, so nothing sounds twice. |
| 225 | An interrupt warns when it is waiting, not when a page opens. | The interrupt screen sounded its warning on mount, so a notification tapped after the interrupt was answered still sounded like an arrival. |
| 226 | Every state the engine writes goes through the state machine. | The rest-day withdrawal wrote "declined" onto quests that were already expired or rerolled — states with nowhere to go. plan.md 14.2 says code owns the states and that an illegal transition is reported, never applied. |
| 227 | A label describes the day it belongs to. | The "opened, no activity" label was computed from every runtime in the world, so a quest left running on another day made a quiet day look busy. The label exists to stop the planner from reading a quiet day as evidence of ability. |
| 228 | The boss is the engine's answer, in every screen. | The engine decides the boss from the chain; the screens had copies of the rule and a third answer in a flag the plan may leave empty. `bossFloorId` is exported and the screens ask it. |
| 229 | A closed vocabulary is mapped, not matched. | The mood chips are four fixed words. A pattern over prose would have read "sharp pain" as a good mood, so the meaning is written down instead of guessed at. |
| 230 | A purchase names what it changes. | "One open quest" is not something to spend money on. The reroll names the quest it is about to swap, when there is one to name. |
| 231 | The build is asked for, not assumed. | The workflow triggers on `workflow_dispatch` only. A push no longer spends a runner or leaves an APK nobody wanted. The `target` input keeps the fast loop cheap: `debug` for fixing the Kotlin, `both` for the ship. |
| 232 | The Node version is a constraint, not a preference. | `expo@58` declares `engines.node: ^22.13.0 \|\| ^24.3.0 \|\| ^26.0.0 \|\| >=27.0.0`. Node 20 was outside it. The workflow runs Node 22 and the reason is written next to the step so it is not "corrected" back. |
| 233 | CI asks the same question as the machine. | `npm run typecheck` carries `--noUnusedLocals --noUnusedParameters`. The script is the single place the standard lives, and the workflow calls the script. |
| 234 | A failure has to be readable from outside. | The errors go into the job annotations and the job summary, the two channels GitHub publishes. Both are written by one script, so the two builds cannot drift. |
| 235 | A log is not worth a write token. | The `ci-logs` branch would need `permissions: contents: write` on a job that runs third-party code. The summary carries the errors with no privilege, so the workflow stays at `contents: read`. |
| 236 | A control with a value is not an answer. | The slider rested at its minimum and the ranking rested in the order the model wrote. Filing either without a touch filed a guess as evidence. The answer is offered only once the user has touched the control. |
| 237 | A sheet stops at the screen. | A sheet grows upwards from the bottom. It stops at 92% and its body scrolls, so the close button and the Skip are always reachable. A card that cannot be finished is a dead end, and design.md §21 has none. |
| 238 | The letter is a page, not a card. | design.md §15.12 asks for a full-screen bone page with ink text at body-l. The Awakening now gives it one: bone to the edges, the Core gone, the field with no card around it. |
| 239 | The engine owns the record. | A card is answered once. The screen cannot be the only thing standing between a card and a duplicate answer in the plan's memory. |
| 240 | A shape the engine cannot carry is a rule that never fires. | The plan schema accepted a `reroll` and an `unlock` contingency effect that nothing in the engine ever ran. The schema now carries the three effects the engine runs, and the prompt teaches all three. |
| 241 | The prompt's numbers come from the engine's tables. | The bounds section of the nightly prompt reads `PLAN_LIMITS`, `TIMER_BOUNDS`, `REWARD_CEILINGS`, `STAKE_CEILINGS`, `SAFETY_FLOOR` and `INTERRUPT_RULES`. A number written twice is a number that drifts. |
| 242 | A sealed quest is a quest like any other. | The safety floor, the timer bounds, the anti-repetition and the copy rules ran over the visible quests only. A hidden quest could ask for twenty reps while an injury was reported. The per-quest rules now run over every quest the day carries. |
| 243 | The cap is code's, not the prompt's. | The override's effort factor existed only in the prompt. `effortCapMinutes` is the one place the number is computed, and the validator and the prompt both read it. |
| 244 | The override belongs to the day it was set on. | It lasts until that day closes, so it shapes the day the user is living and not the one that comes after it. A plan for tomorrow is written without it. |
| 245 | The local day has to honour the override too. | The starter plan is the day the app runs when no model is there. It is now light where the override is on, with no question card and no stake. |
| 246 | A fallback that fails its own validator is no fallback. | The scaled-down plan moved the timer and forgot the target, and it ignored the override's cap. The target follows the timer, the factor follows the cap, and the sealed content is scaled and reserved with it. |
| 247 | The restraint is a rule, not a sentence. | plan.md 7.5 asks for at most one new stat a week. The review may move every stat it names, but it may only introduce one. |
| 248 | A log is trimmed so the newest line always goes in. | The pattern file was the one log the app wrote that could swallow a day. It is trimmed like the rest, and the day's observation is never lost. |
| 249 | A cooldown that is checked is a cooldown that is armed. | The tool layer refused an interrupt that was cooling down and never wrote the cooldown down, so the same interrupt could fire again the moment the budget allowed. |
| 250 | The dungeon is checked like the quest. | plan.md 17 says "every quest and dungeon", and only the quest was. The chain the day is built around could be the same chain, with the same name and the same theme, one day after the other — the "generic by week two" failure the plan is written against. The digest now carries the theme, so the comparison is possible. |
| 251 | A set opens when the last one is finished. | The Gate pulled from the whole pool, so a pull could land in a set the user had not begun. One set is open at a time now, and the shard exchange draws from it, so the promise it makes is about the set the user is working on. |
| 252 | A page under a description is not a page. | `user/profile.md`, `user/needs-map.md` and `world/stats.md` were seeded with a heading and a description, and nothing ever wrote under them. The world owns the truth about the user, so the world writes it down. |
| 253 | The progress the user can see is part of the prompt. | The stats existed in the world and were shown on You, and the next night's prompt did not carry them. A day written without them is a day written without the progress that came before it. |
| 254 | A need the review cannot see is a need it cannot balance. | plan.md 10.4 asks the review to "check the balance of needs", and the digest it was given said nothing about any need. The day and each of its quests now say which need they served. |
| 255 | Quiet hours are quiet on every path. | The guard was on the sealed events the user's own state triggered and not on the ones a contingency rule triggered, so a rule could wake the user at two in the morning. The guard now sits where the interrupt is fired. |
| 256 | The fallback may repeat the day. | The scaled-down fallback is yesterday's day made lighter, and it repeats the dungeon on purpose so the world does not go dark. The anti-repetition is about the model's new content, so the fallback is exempt from it and holds to every other rule. |
| 257 | The root cause is named before the symptom. | When the model wrote one plan for two days, the second day was reported as missing and the error buried the reason. A plan written for another day is told so first: that is the root, and the rules of the day would only bury it. |
| 258 | The world bible is written, not promised. | The stats, the sets and the lore were the AI's own inventions, and two of the three had no page. A file under a description that is empty is a lie the planner reads. The collection and the sets travel together in one file, and the lore holds the relics with the hint that says how each one is earned. |
| 259 | One broken field is one broken field. | The world's repair trusted the shape of the collections it read, and a list that was not a list cost the user's levels, their days and their money. Every collection is read defensively now: the field is lost, the world is not. |
| 260 | The days are repaired like the plans are. | The plans had a reader that filled in what a newer version added; the days did not, so a week written before the need tags came back with no need in it. `migrateDigest` reads a stored day back. |
| 261 | A debounced save is a promise the platform does not always keep. | The world was written 400 ms after the last change, and the timer was still waiting when the user swiped the app away. The world is now written down when the app goes to the background. |
| 262 | A refused write is said out loud. | The write used to fail in silence, so a device with a full storage looked like a normal day and lost the work. The write answers now, and Settings says what the answer is. |
| 263 | The dock listens to the whole app. | design.md 11.4 says the dock returns on touch. The dock could only hear a touch on itself, which is the one thing the user cannot do once the dock has faded. A touch bus carries every touch in the app, and the root layout reports them. |
| 264 | The Core breathes only in front of the user. | design.md 8.4 pauses the ambient motion when the app is backgrounded or the screen is not focused. The breathing loop was started once and never stopped, so the battery paid for motion nobody could see. |
| 265 | A press darkens the fill, not the label. | design.md 13.1 asks for a press that scales to 0.96 and darkens one tone. A veil over the fill darkens every tone by the same amount and leaves the shape, the label and the caret exactly where they were. |
| 266 | The progress fill is sprung, and it is the calm spring. | design.md 8 asks for spring physics, not tweened curves. A bar that overshoots its own value is lying about the value, so the fill moves on the non-bouncy spring. |
| 267 | The switch's track is interpolated, not switched. | The colour was read out of the animated value with a comparison, which is a step: the track blinked halfway through the thumb's travel. The colour now travels with the thumb. |
| 268 | The background is one Skia canvas. | design.md 4.4 asks for a gradient and a grain; design.md 17 asks for one canvas for the ambient layers. A plain view cannot hold a gradient, and the old background was a flat rectangle with a hard-edged rectangle on top of it. |
| 269 | The grain tile is generated, not drawn. | A noise texture cannot be drawn by hand and cannot be checked by eye. `scripts/generate-grain.mjs` writes it from a fixed seed with a hand-rolled PNG encoder, so the file is reproducible, small and the same on every build. |
| 270 | The background drifts. | design.md 8.4 says the grain drifts over twelve to twenty seconds. The canvas is a little larger than the screen and moves across it; the gradient moves with it, which nobody can see. The drift stops when the app goes to the background or the system asks for less motion. |
| 271 | One entrance, drawn by the app. | design.md 8.3 asks for elements that rise while they fade in. The platform's layout animations need a builder that hardcodes its own spring, and under reduced motion they cut instead of fading. The app draws its own entrance, so the theme's spring tokens are the ones that move it and a reduced-motion user gets a fade. |
| 272 | The stagger stops after six items. | design.md 8.3 caps the stagger at six items and the whole entrance under six hundred milliseconds. A list of twenty floors must not take four seconds to arrive. |
| 273 | The field is 56 tall and the label is its placeholder. | design.md 13.5 says the label is the placeholder text and shrinks upward on focus. The field borrowed the secondary button's height and laid the label above the text as a heading. The label now lives inside the field; the letter field keeps its heading, because a letter's label is not a placeholder. |
| 274 | The sheet is drawn by the app, not by the platform. | design.md 13.4 asks for a sheet that opens with spatial-default. The platform's `animationType="fade"` faded the card in flat. The modal is silent now and the sheet rises into place on the spring. |
| 275 | The fill and the thumb are one value. | The slider's fill was drawn from the React value and the thumb from the animated one, so the bar and the thumb could disagree for a moment. Both read the same shared value. |
| 276 | The fades are exempt from the reduced-motion setting. | design.md 8.6 replaces motion with 200ms fades. Reanimated's global reduced-motion mode jumps every animation to its end value, the fades included, which is why the fades carry `reduceMotion: ReduceMotion.Never` and the movements do not. |
| 277 | The reduce-motion setting is read in one place. | The Core, the moment and the background all have to answer it the same way, so `src/hooks/useReducedMotion.ts` is the one reader. |
| 278 | The request is shaped by what the provider answers. | plan.md 16.2 makes the provider a setting, so the shape of the request cannot be fixed. A refusal that names the token field, the structured-output mode or the temperature is an answer, and the app asks again in the shape the provider asked for — inside the same deadline, so the night does not get longer. |
| 279 | What the provider taught is kept for the session. | A provider that refused a shape once will refuse it again. The second night should not pay for the first night's discovery. |
| 280 | The endpoint is read as the user wrote it. | People paste the whole endpoint, and they paste the host without a scheme. The path is not appended to itself, the scheme is filled in, and a local model gets plain http. |
| 281 | "Is there a model" asks for an address. | The old check asked whether the field was empty, so a model name typed into the endpoint field was a ready provider. A host written without a scheme has to look like one: a name with a dot in it, or the local machine. |
| 282 | A failure that comes and go is tried again. | plan.md 18 asks for a limited number of retries. A dropped connection, a busy provider and a timeout are the failures that come back; a wrong key and a model that does not exist are the same answer twice. A call that never arrived is tried once more and then the night falls back: the user is waiting, and three dead calls are three dead minutes. |
| 283 | A cancelled call is not a failed plan. | The client took an abort signal and dropped it, so a cancellation was caught as a failure and the day was replaced by yesterday's. A cancellation is now its own answer, and the day is left exactly as it is. |
| 284 | A review that never reached the model stays due. | The review is once a week. One dropped connection used to cost the user a week of review. An answer the model gave — even a bad one — spends the week; a call that never arrived does not. |
| 285 | A review has to carry something. | Every field of the review's shape is optional, so an empty answer was a valid review: the week was spent and the world learned nothing. |
| 286 | The bridge runs on the phones the app supports. | The sleep was measured with a method Android only has from API 29, and the app runs from API 26. The minutes are worked out in milliseconds, which every supported phone has. |
| 287 | A record is clipped to the day. | Health Connect answers with the records that touch the window, whole. A night from ten to six touched both days and was counted twice. The steps are shared out by the part that falls inside, and the sleep is measured the same way. |
| 288 | The app in the foreground keeps its minutes. | When one app took the screen from another without a background event, the first app's time was measured from a stale timestamp and came out as zero — the app the user actually spent the day in went missing from the digest. |
| 289 | The takeover's second choice is a surface. | design.md 3 says fills, not frames. The native decline pill was an outline around nothing; it is now the same surface the in-app secondary button is. |
| 290 | The Planner section reports the form, not the last save. | The line under the fields talked about the saved provider while the user was typing a new one, and an endpoint that is not an address was accepted in silence. |
| 291 | The contrast rule is code, not a claim in a document. | design.md 17 says which tones pass on which surfaces. Nothing in the project knew that, so a changed colour or a new surface would have broken the rule without anything saying so. `src/theme/contrast.ts` holds the WCAG arithmetic and `tests/contrast.test.ts` holds the palette to it. |
| 292 | The quiet tone is `#8A8277`. | The old `#867E73` measured 4.45:1 on `surface-1`, under the 4.5:1 bar the design sets for body text. The new one measures 4.70:1 there and 5.11:1 on the space. |
| 293 | The quiet tone is refused where it cannot carry information. | `text-3` is allowed on the space, the lifted space and `surface-1`, and refused on `surface-2` and `surface-3`. The design says it never carries required information, and the placeholders, the floating labels and the ranking's place are information. |
| 294 | A fixed height that holds text becomes a minimum height. | React Native scales the text inside a view but not the view itself, so a `height` clips the label at 130% font scale. design.md 13.1 gives a button a height of 60 and a chip is a pill — both are "at least this tall". |
| 295 | The room a text block needs is worked out, not guessed. | `typeHeight` in `src/theme/typography.ts` multiplies the line height by the lines and the system font scale. The Space's line slot and the input's field use it, so a slot always holds the text it was given. |
| 296 | The floating label's travel follows the type scale. | A fixed 18dp lift landed on the text at 130%. The travel is now worked out from the type scale and the font scale, and lands in the same place at the normal size. |
| 297 | The type scale is a pure module; the files and the loading are not. | The rules that decide how big a piece of text is — the size floor and the room it needs — can then be checked by a test. The assets are loaded by the app, and the type scale no longer drags `react-native` into the test run. |
| 298 | The splash is held until the fonts are loaded *or* have failed. | design.md 17 holds the splash so there is never a flash of fallback text. A font that fails to load never finishes loading, so the splash was never hidden and the app was a black screen. A failed font means the system sans stands in (design.md 5.3). |
| 299 | The choices are grouped. | A radio with no group around it is a radio that could all be on. The mode, the persona, the close time, the plan length, the reveal time and the override are each a `RadioGroup`, so the screen reader can say "one of three". |
| 300 | An option is a radio or a checkbox, never a button. | A single-choice option is a radio and a multi-select option is a checkbox, and both say "checked". A button says "selected", which was never true of a single choice that answers and leaves. |
| 301 | The scrim of a sheet is for the finger and nothing else. | A pressable over the whole screen with a label is one enormous invisible button that a screen reader walks into. It is taken out of the accessibility tree, and the sheet's own close action is named — the question card calls it "Skip the question", because that is what it does. |
| 302 | The Core's level is in its label, not in a bar. | design.md 22.3 rejects "a badge or level bar" for the rank. So the xp is in the screen-reader label ("Rank E, level 4, 120 of 300 xp") and there is still no bar on the screen. |
| 303 | The ambient layers share one clock at thirty frames a second. | design.md 17 says "Cap ambient layers at 30fps if needed." A repeating animation runs at the display's rate, and on a 120 hertz phone that is twice the work for a movement of four pixels a second. `AMBIENT_FPS` and the phase live in `src/theme/motion.ts`; the clock is `src/hooks/useAmbientPhase.ts`. |
| 304 | The ambient phase is never reset. | The old drift was a repeating animation that restarted from wherever it was paused, so the range it covered shrank every time the app came back and eventually stopped. A phase that wraps keeps the whole range and picks up where it left off. |
| 305 | A layer that is moved is moved by a transform. | design.md 17: "Animate transforms and opacity on the UI thread. No layout-thrashing animations." The ranking's row and the slider's fill were resized or moved by `top`, which asks Android for a layout on every frame. Both are transforms now. The progress bar keeps its width, because the design asks for a pill and a scaled pill squashes its own round end. |
| 306 | The countdown counts seconds; the words round up to the minute. | The quest's clock was given a number of minutes multiplied by sixty, so its second digit was always zero. The engine now answers with the seconds that are really left, by the same rule the minutes use, so a window that pauses during the quiet hours pauses in the seconds too. |
| 307 | The backup is off. | Expo writes `android:allowBackup` from the config and the default is true, so the letter, the goals, the constraints and every day were being copied into the phone's cloud backup without anybody being asked. plan.md 16.4 asks for the data to be kept on-device where possible. The trade-off is real — a new phone starts empty, and there is no export yet — and it is written down rather than discovered later. An export is the other half of the answer. |
| 308 | A remote endpoint has to be https; a local one may be plain. | The endpoint is a field the user types, and the call carries the letter, the goals, the day's digest and the bearer token. On a plain http connection to somebody else's computer, all of it is on the wire in the clear. The rule is pure and lives in `providerCompat.ts`, so it is tested without a server; the token is never put on a plain connection at all. |
| 309 | "The user's own network" is an address, not a list of names. | The model usually runs on the machine across the room. The private ranges (10/8, 172.16/12, 192.168/16), the loopback range, the emulator's host and a `.local` name are all the user's own: they need no key and may answer in plain http. A public address that merely begins with a number is still somebody else's computer. |
| 310 | The write answers, and the screen says it. | `saveProviderSettings` swallowed every error, so a refused write looked exactly like a taken one, and the line under the fields reported what the user had typed. A credential that was never saved is not a credential; the screen says "Saved." or "The device refused the write." |
| 311 | `USE_EXACT_ALARM` is not ours to ask for. | It is reserved for alarm clocks and calendars. The app asks for `SCHEDULE_EXACT_ALARM` instead, where the user grants it: when the notices are turned on, and from a row in Settings that says whether it was granted. The battery exemption stays, because plan.md 5.4 asks for it by name and the app never depends on it. |
| 312 | The notifications are private. | An interrupt says what the System noticed and which quest it wants answered. On a locked screen that is not the user's business alone, so the channels are private: the lock screen shows the app's name and nothing else. |
| 313 | The world and the memory stay in plain text on the device. | Android's file-based encryption already encrypts the data partition, and the app's own files live in the app's private sandbox. Encrypting them again with a key in the keystore would make one broken keystore cost the user their whole history — a worse outcome than the one it prevents. The backup being off is what keeps them off the cloud. |
| 314 | A rule that decides something lives away from the thing that draws it. | The tone rules, the answer rules, the dock's routes, the plan-waits rule and the font-family rule were all written next to the drawing. They are now in `src/theme/surfaces.ts`, `src/domain/answers.ts`, `src/domain/routes.ts`, `src/domain/selectors.ts` and `src/theme/typography.ts`, and the components ask them. **Deviation** from the project's original layout, and the reason for it is that a rule inside a view cannot be checked without a renderer, and this project has no renderer in its tests. |
| 315 | The design's laws are read against the sources. | "No borders", "No ALL CAPS" and "No emoji" are laws about what the code contains, not only about what the screen shows. `tests/designLaws.test.ts` reads every file in `src/` and `app/` and holds them. The glyph set is checked the same way: a name in the union and not in the switch is a blank button. |
| 316 | The font files come from the packages that ship them. | The map was built with `require` on raw `.ttf` paths, which meant the map — the thing that has to agree with the type scale — could not be read by a test. Each file now comes from its package's own module, which is how those packages are meant to be used, and the map is ordinary code. |
| 317 | The binary assets are stubbed under test. | `vitest.config.ts` turns a `.ttf`, a `.png` and the rest into an empty module. A font file is not a module, and the tests are about the names and the rules rather than the bytes. |
| 318 | The parts that touch the device are tested with the device mocked. | The notices, the bridge, the haptics and the interrupt delivery were correct and held by nothing. Each now has a test that mocks the platform and asks the same question the platform would: did the channel get made private, did the notice get taken back, does the bridge degrade when the native side is missing, does the switch stop the buzz. |
| 319 | The store holds no rules. | `planWaits` was a private function inside the store: a question about the world's state, answered in the place that acts on the answer. It is a selector now, beside the other questions about the world. |
| 320 | The world has rules about itself. | A world is a hundred decisions in combination, and the combination was never the thing under test. `src/engine/invariants.ts` now holds the rules about the world's own shape: the purse, the day, the quests, the book, the cards, the ledger, the records. A rule that the app cannot show is a rule that should be impossible, and the module says which rule was broken. |
| 321 | A broken world is repaired when it is read, not when it crashes. | The migration already filled in what a newer version added. It now also puts the world back together when it is broken in a way no version wrote: a negative purse, a record keyed wrongly, a card queued twice. The repairs are the ones that cannot lose anything — a number that is negative becomes zero — and what cannot be repaired without guessing is reported rather than settled. |
| 322 | The engine is the one that decides. | Three rules were enforced by the screen and not by the engine: a day goes live once, a day is closed once, and a rewrite spends the day's own budget. The engine is the stage, and the stage is what decides; a caller that is called correctly is a hope, not a rule. |
| 323 | The random day is played with a fixed seed. | The fuzz plays a day and a week with the actions a user can take, in an order nobody would choose, and asks after every action whether the world is still a world. The seed is fixed, so a failure is a failure that can be played again — the same seed, the same day, the same order. |
| 324 | One model call at a time, and one call per day. | Two rules, not one. A second caller for a day that is already being written joins that call instead of queueing a second one: the tick asks every thirty seconds, and a call that takes ninety seconds to time out means a queue that grows faster than it drains. The queue is a rule, so it lives outside the view and a test holds it. |
| 325 | Every device call the day depends on has a deadline. | A promise that never settles is not an error, and the thing waiting for it waits forever. The day cannot be held hostage by a bridge that does not answer: the usage and health reads give up after four seconds, the overlay and the notification after one and two. The fallback is the shape the caller already knows how to read — a refused digest, a false overlay. |
| 326 | The rules the store acts on live outside the store. | "May this day be planned?" and "may this day be rewritten?" were written inside two action functions, where no test could reach them, and the engine kept its own copy of the same rules. The two drifted: the store read the day's counter and the engine read the counter and the ledger, and the app asked the model for a rewrite the engine would refuse. One place answers now. |
| 327 | The worker writes in two phases. | The close goes down before the model is asked anything, because a background task that is killed mid-call must not take a closed day with it. The plans are staged into the world read again afterwards, so whatever the app wrote while the model was thinking is still there. If the app has the day open again, the app owns the world and the worker puts nothing down. |
| 328 | The marks code owns are not in the schema. | "The model never writes it" is a promise; the schema is the enforcement. Every mark the app owns — the plan's state, the fallback flag, the amended moment, the reveal mark, the sold mark — is absent from the plan schema, so zod strips it from the answer. A model that writes one loses it, and the app's own mark is the only one that counts. |
| 329 | The schema and the types are held together by the compiler. | The contract test carries type-level assertions: every field the schema names exists in the type, and every field the type names that the schema does not is a mark the app owns. A field the model can write and the engine cannot read is a field that means nothing, and nothing could catch it before — the schema and the type agreed with each other and both agreed with nothing. |
| 330 | An answer that carries nothing is a call that did not happen. | The weekly review had the rule; the Awakening did not. An empty distillation was a finished distillation: the letter was read, nothing was learned, the user paid for the call, and the mark said the letter would never be read again. The schema refuses the empty answer and the engine does not stamp the mark for one, so the letter is read again when the model is able to answer. |
| 331 | The prompt teaches the shape, not a phrase about the shape. | The template abbreviated the sealed quest and the sealed card to "a whole quest object" — a string where the schema wants an object. A model that follows the template writes a string, the plan is refused, and the night pays for the call that fixes the prompt's own mistake. The template carries the shape now, in the same form as everything else in it. |
| 332 | The identity vote has a home. | plan.md 11 asks every quest to carry a vote for who the user is becoming, and the model wrote one for every quest every night. Nothing read it. The vote now lives where the rest of the day lives: the digest keeps it, `user/identity.md` holds the cleared quests' votes, and the next prompt carries the recent ones. No screen was added: design.md 15.11 gives the You screen the Core, the stats, the titles and the history, and the identity shows up in the next plan the System writes. |
| 333 | A new plan does not inherit the marks of the old one. | The fallback is yesterday's day made lighter, and it was built as a copy — so it carried yesterday's reveal mark, and the fallback day never showed its reveal. The fallback drops the reveal mark and the amended mark: it is a new day, and a new day has not been revealed and has not been amended. |
| 334 | The unlock window is a queue, not a slot. | A night can earn several unlocks — the weekly review awards up to four titles at once — and one slot meant one moment and a silent list. The queue plays them one after the other, and the moment is keyed by the unlock so each one gets its own beat. An unlock that arrives while another waits is kept. The queue is read back from the device in every shape it was ever written in. |
| 335 | The missed day is priced in one place, and the price says whether it was absorbed. | The streak shield's rule lived in the engine and in the world, and only the world's copy ran: the engine's copy was unreachable and covered by a test, so it looked alive. The rule now lives in `missedDayPenalty`, and the world asks it. The loss itself knows nothing about shields — a quest stake is never absorbed by a shield bought for a missed day. |
| 336 | The market asks the engine before it offers a purchase. | The engine already knew what it could deliver, but the shelf offered a Buy and the refusal came back after the sheet had closed. The sheet asks the same function the engine does, so the button and the rule cannot disagree. The stock stays on the shelf — an item may become deliverable later — but the Buy is honest. |
| 337 | A finished set grants a title, and the title is code's. | plan.md 9.4 promises a completion reward and the review wrote one every week; nothing ever paid it, so the longest thing in the collection was worth nothing. The reward code can deliver without asking anyone is a title: the keeper of the set, carrying the line the review wrote for it. The review was taught what the field is — the line the title carries, not a description of a reward. The set's size is its contract and only ever grows: a night that holds fewer entries of a set cannot make the set finished early. |
| 338 | The world's titles are written down by one writer. | The titles reached the world bible from two places — the Awakening and the weekly review — and a title from a finished set had none. `journalTitles` is now the only writer, and the store mirrors the world's own list into it, so the file cannot disagree with the world. |
| 339 | The level curve is a function with a ceiling, not a table. | The table of a hundred levels was the only thing keeping the XP totals finite, and it kept them finite by stopping the level count: past level 101 the level froze, the XP floor stopped rising and the You screen read "12,340 of 972,360 xp". The curve now grows by 1.35 and stops at a million XP per level, so the totals stay exact and the levels never stop counting. The level of a large pool is found with a binary search, so a billion XP costs what a hundred costs. |
| 340 | The frozen prompt writes its tool contract out of the code. | The prompt is the one text that is cached and sent unchanged, so it is also the one that ages worst — and it named a plan-submit tool, a class tool and a "prior read of the world bible" that no tool ever asked for. `TOOL_CONTRACT` lives next to the tools, and the prompt writes it out. The rule it states is the one code enforces: a proposal is accepted only after the file it changes has been read. |
| 341 | A class change is gated in code. | plan.md 7.5 calls a class change a gated event and plan.md 14.4 puts it in the gated tier. The review runs once a week, and that looked like a gate; it was not — the model's schedule is not a rule. The first class is free, every class after that waits out a week and is paid for by ten cleared quests. The gate is asked before the review is applied, so a refusal is a signal the app records. The same class does not restart the clock: only the description may be sharpened. |
| 342 | A set the AI named is merged, not replaced. | The review wrote the sets the world knows, and the write was an assignment: a review could shrink a set's size (so the set was "finished" early and paid its title early), blank the line the finished set's title carries, and rename a set the world bible exists to protect. One merge rule now serves both writers — the size grows, the line is never emptied, and an authored name stays. The set carries the flag that says the AI named it. |
| 343 | The first stats are three, and the number is code's. | plan.md 7.5 asks for about three stats and one more a week, "left alone" the AI would invent fifteen. The weekly review was held to it in code; the Awakening was not, and the Awakening is the one distillation that starts the world. The prompt says the same number the code enforces. |
| 344 | A rule the code does not follow is a bug in the comment. | The weekly cap's comment said the cap is measured against the banked totals as they stood at the start of the week, and the code measures it against the banked totals as they stand now plus what the week has already cut. The rule in the code is the better one — a loss must not shrink the room the next loss has — so the sentence above it was corrected instead of the rule. |
| 345 | The streak follows the days, not the order of the calls. | The app marks the missed days when it opens and closes the open day later, so a counter that the two calls move in turn says "the streak broke" and "a streak of one" at the same time. The rule is now the days': a close cannot raise a streak a later miss has broken, and a miss a shield absorbed leaves the streak standing. |
| 346 | A deadline belongs to the day it was written for. | A "finish by 21:00" quest accepted at 23:00 used to get 21:00 the next morning — nine hours and a minute on a quest the screen still called "By 21:00", running past the Complete Day time into the next day. The plan is written for one day, so the deadline is read on that day. A quest accepted after its deadline is over, and it costs nothing, because the user never had the time for it. |
| 347 | The run carries the clock it is on. | The two-minute version overwrote the expiry but kept the quest's own timer kind, so the countdown was computed by one rule and the expiry written by another: at half past eleven the screen said "Time is up" while the two minutes were still to come. The run now names its clock, and the screen and the ring read the run's clock rather than the plan's. |
| 348 | A missed day is priced in the week it fell in. | The weekly cap was not per week: every missed day was charged against the week of the moment the app happened to be open. A user away across a week boundary lost the last week's days against this week's room, so the cap protected one week and failed to protect the other. |
| 349 | The week only moves forward. | A loss priced late — a missed day from last week, noticed today — is charged against the room that is left and never resets the counters. Otherwise a single late loss would hand the user a fresh week's worth of room. |
| 350 | The engine reads no clock of its own. | One helper reached for `Date.now()` behind the caller's back while every other function in the engine takes the clock from the caller. The background worker is where it showed: it takes its clock at the start of the task, and a close near midnight stamped the close with the next day, so the day's own journal lost it. The clock is the caller's now, everywhere. |
| 351 | A quest that is already over cannot be taken on, and it costs nothing. | A deadline that has passed on the quest's own day means the user never had the time for it, so taking it on would bill them for work they could not have done. The quest goes straight to expired, the stakes are not taken, and an interrupt whose quest is already over is an interrupt that is over. |
| 352 | The chain's entry condition is a condition, not a sentence. | The field was a string because plan.md 7.2 reads like prose: "name, rank, theme, entry condition and reward". A sentence cannot be evaluated, so the chain opened whatever the model wrote — which is to say, always. The condition is now one of the codes the engine already runs for the contingency rules, the wake triggers and the sealed events, so the model writes it once and the app means the same thing by it everywhere. |
| 353 | The chain has a door, and the door has two gates. | The window says when the chain lives; the entry condition says what it waits for. Both are written by the plan and read by code, and the first floor waits for both. A floor the user already took on keeps its work: the chain closing at noon does not take back a job that was accepted at nine. |
| 354 | The engine says which gate is holding the chain. | The screen had one reason for one lock — "the floor above has to be cleared first" — and it was wrong for the first floor of a chain that was waiting for its window. The engine names the gate and the view turns it into a line, so the door has a reason behind it and the reason is the engine's. |
| 355 | A cleared chain pays its reward; a half-walked one does not. | The reward was written by the model and never reached the user. It is paid when the boss floor clears, flat: no roll and no bought boost, because the plan wrote the number and the number is the number. A boss floor that is only half done moves the chain's state but pays nothing — the bonus is for a chain that was walked. |
| 356 | The chain's reward is inside the same bounds as a floor's. | It is a real payout, so it sits inside the ceiling of the mode, and it is part of what the day hands out, so it counts in the daily budget. The scaled-down fallback scales it with everything else, or the fallback would fail the very budget rule it exists to satisfy. |
| 357 | The chain's rank may be one step above the user's own. | The letter beside the chain's name is on the screen, so it is a claim about the user. One rank above is a stretch worth walking; two is a different system, and the plan's own words are that the rank scales with the user's level. The rule needs the user's rank, so the validation context carries it and the prompt tells the model where the user stands. |
| 358 | Every table the engine keys by an id holds unique keys. | Six tables are keyed by an id the plan writes: the quest runtimes, the sealed events, the question cards, the fired contingency rules, the spent wake triggers and the market shelf. Two entries under one id in one table are one entry, and the second is swallowed — a rule that fires spends another rule, a trigger that never fires, an item that comes off the shelf for free. The tables are separate, so the same id in two of them is still allowed. |
| 359 | A condition that can never hold is refused, and so is one that always holds. | A rule that waits for a quest the plan does not carry waits forever, and a rule that counts zero minutes is true from the first tick. Both were accepted, and both were the model's own sentence handed back to it in the retry prompt. The condition rules live in one place and run over the contingency rules, the wake triggers, the sealed events and the chain's entry condition alike. |
| 360 | The chain's window may wrap past midnight. | The validator refused any window whose end was not after its start, which refused every night window — while the engine had always read that shape correctly for the sealed events. A string comparison cannot tell "later today" from "tomorrow". The rule now refuses only the empty window, and the engine reads it with the same reader everywhere. |
| 361 | A day key is a day that exists. | "2026-02-30" has the right shape and is not a day, and a plan keyed by it is a plan the world can never find again. The date and clock helpers live in the timers module now, with the engine's own rule for what a day is, and the validator uses them. |
| 362 | The tests run on the local clock. | The fixtures built their moments with `Date.UTC`, which is a moment in UTC and not a moment in the machine's timezone: a test that meant seven in the morning meant noon in Pakistan and seven in the morning in CI. The tests that read a window or a deadline now build their moments the way the app does, in local time. |
| 363 | One retrieval rule, two callers. | The tool the AI calls and the pre-digest the planner runs were two copies of the same thing, and they disagreed: one searched line by line and dropped the hits that shared no word, the other searched file by file and kept whole files. Two copies of a rule is a rule that will drift, so there is one now — `src/memory/search.ts` — and both callers use it. The floor, the word gate and the pool live there. |
| 364 | A hit is a line, not a file. | plan.md 17.1 calls the snippet retrieval "the biggest token saver", and the pre-digest was handing the planner whole files: 1,400 characters of archive for the sake of one line. The index is per line, the hit names the file, the section and the line, and the line is cut to a readable length. |
| 365 | The raw archive and the frozen core are out of the retrieval pool. | The archive is what the summary stands for, and a wall of raw lines always looks closer to a question than the short answer does. The core is the app's own rules, and the frozen prompt is already in the system message. Both are still readable on purpose — with `readFile` — because "almost never opened" is not "never opened". |
| 366 | The handoff is read on its own. | The retrieval could not be trusted to find it: a handoff about a day that closed three weeks ago does not match today's debrief. The notes to self are read by their own rule and carried in the prompt under their own heading, because that is what they are for. |
| 367 | The handoff says what happened, not how many. | The line used to say how many quests were done, which is a number the summary already holds. It says the focus of the day, what was cleared, what was dropped, the mood and the user's own words: the context the next run cannot get anywhere else. |
| 368 | A planning run ends with a handoff too. | plan.md 6.3 step 5 puts the handoff at the end of the run, and the run that writes the day had no writer. The store writes one after a plan goes into the book — the model's plan, the starter plan and the mid-day rewrite — and the background worker writes one after the night plan. A day that already had a plan is not handed off twice. |
| 369 | A log line goes into its section. | The journal had one writer and it wrote at the end of the file. Every log file holds one section today, so the line landed inside it by accident; the day a file grows a second section, every new line would land outside the section it belongs to, and the section read could not find it. |
| 370 | The room in a log is measured with the line in it. | The trim measured the room against the file, not against the file plus the line being written, so the write could never succeed after the first trim and the second trim always ran: a log that kept sixty lines fell to five the first time it filled. |
| 371 | A file starts with its description header. | plan.md 12.3 asks for it, and the header was a field beside the body — `renderFile`, the function that would have put it in, was called by nothing. The header is the first line of the body now, kept in step with the description, and the migration puts it on the files an older build saved. It is left out of the search index: it is the header of every file, so it would match every query. |
| 372 | The similar past days are found by the same words. | The section asks for "similar past days" twice, and nothing found them. The score is the words of the focus and the titles of the quests, with the need and the kind of day as the rest of it: two days can serve the same need with completely different words and still be the same day for this user. The line says what the day was and what came of it — the model decides what it means. |
| 373 | The usage patterns are tagged against the signal thresholds. | plan.md 6.3 step 2 names "38 min social scroll" as a thing the pre-digest tags, and only the free text was tagged. The thresholds are `USAGE_SIGNAL_RULES`, the same ones the signals use, so the tag and the signal cannot disagree about what counts as heavy scrolling. A usage digest that was not granted carries no tag. |
| 374 | The takeover owns the id it is showing. | The overlay was kept between interrupts and its callback closed over the first payload, so every later answer came back under the first interrupt's id: the engine settled the wrong question and the real one waited for ever. The id is read from the screen at the moment of the answer, not captured when the window was built. |
| 375 | One question at a time. | The engine can arm two interrupts in a day, and the app delivered both: the second takeover replaced the first, and the first was never answered. The choice is a selector now — while an interrupt the System already asked is still waiting, it does not ask another one. A delivery that failed is forgotten, so the question can be asked again. |
| 376 | Usage access is the user's decision and nothing else. | The check read `MODE_DEFAULT` as a grant, which is the mode the device keeps when the user has made no decision — so Settings said "Granted" on a phone where the user had never granted it, and the digest that followed said nothing was read. Only `MODE_ALLOWED` is a grant. |
| 377 | The bridge's dependencies are the bridge's own. | The coroutines the bridge calls were only in the build because another library brought them in, and a library's transitive dependency is not on the compile classpath of the code that calls it. They are pinned in the plugin, beside the Health Connect client. |
| 378 | The manifest asks for the Health Connect provider by name. | On Android 14 and later Health Connect is an app, and package visibility filtering hides it from an app that has not asked for it. Without the `<queries>` entry the client reports "not available" on most modern phones and the health signal quietly never works. |
| 379 | A window is read as it is given. | The bridge widened a window shorter than a minute to a minute and reported the minutes as if they were the day's. A clamp is a quiet correction, and a quiet correction is a reading the caller cannot see. An empty window reads nothing. |
| 380 | The rules a compiler would catch are held by a test. | The Kotlin has never been compiled on the machine it was written on, and two of its lines could not compile at all. A rule the compiler would catch is still a rule: `tests/nativeSource.test.ts` reads the Kotlin and refuses a `const val` initialised with a call, a Kotlin getter read as a property, a decision that does not carry the id, a field that is not on the window, and a grant that is not the user's. The plugin is run, not read: the manifest and the Gradle file it writes are the build's own inputs. |
| 381 | An override belongs to the day it was set on. | plan.md 14.2 says it lasts until that day closes, and the code let it last until the day *after* it closed: in a two-day answer the second day was judged by the sick day's cap and the night fell back. The override is now carried with its date everywhere it can reach — the prompt, the validator's context and the starter plan — so a day after a sick day is a normal day. |
| 382 | The planner is told the override; it does not work it out. | The planner read the phone's clock to decide whether the day it was writing was today. A pure function that reads the clock is not a pure function, and the answer was wrong whenever the call was about a day that was not today. The caller passes the override in, with the date it belongs to, and the planner reads nothing but its input. |
| 383 | A day that has not opened yet is replaced, not amended. | `amendPlan` rewrites the live day: it keeps what the user has started and takes the rest off the table. With no live day it returned the world unchanged, so the rewrite of a waiting day was lost. A waiting day is replaced in the book instead — `replaceWaitingPlan` — and the prompt says it is writing the whole day, so the model does not write a continuation of a day that never started. |
| 384 | The day that waits for today may be rewritten. | The user reports illness before the day opens. The day is still waiting in the book, so there is nothing to keep and everything to write; refusing the rewrite left the day at full effort with only the stakes and the questions held back. A day that waits for *tomorrow* is still refused: the override is about today. |
| 385 | The shape of the day is code, so the code scales it down. | plan.md 14.2 says the System must respect the overrides, and the app works without a provider. With no model there was no rewrite and no other path, so the override only ever reached the rules the runtime owns. `lightenDay` scales the day down itself — the fallback of plan.md 6.3b, applied to the day the user is living. The scale-down is a ceiling and not a dial: a day that already fits under the cap is left alone, so changing the override does not shrink the day twice. |
| 386 | The shelf goes down with the day that stocked it. | The market restocks with the next plan, and the stock of a closed day stayed on the shelf: a pass for the day the user had just lived took the coins and rested nothing. The close clears the stock, and a pass for a day that is over is refused before the purchase. |
| 387 | Every day of a window is handed off. | The handoff said what the last run decided, and it only ever covered the first day of a two-day answer. The day waiting in the book — and a starter day, which the next run needs to recognise as a fallback — was written down nowhere. The handoff now walks the window. |
| 388 | One clock stamps every write the store makes. | The gated tool budget ran on `Date.now()` of its own while the rest of the store ran on the store's clock, so two writes in the same tick could land on two different days. The clock is a module-level function now, and there is one of it. |
| 389 | The clock decides, in the engine, at the moment of the action. | The timer was enforced by a tick that ran elsewhere, so the engine's answer depended on when the app happened to notice: a quest whose time had run out could still be completed for the full reward in the half-minute before the tick reached it, and the same action gave two different answers. plan.md 7.1 says a quest that runs out of time enters the expired state, so the deadline is checked where the action happens — completed, half-completed and started alike. |
| 390 | A moment is read from the world, not from the clock at the time of the question. | The reply moment compared `now` with the expiry, so a quest cleared on time was called late once the deadline had passed, and the celebration's line could change while it was on screen. The world already holds the two moments; they are compared with each other. |
| 391 | The two-minute version is worth a quarter and carries no stake. | The fallback was the best deal in the app: two minutes of work paid the whole quest's reward and kept the full stake. The market's own copy says the reroll swaps a quest for its two-minute version "at a quarter of the reward", and the fallback is the same swap. One helper holds the arithmetic, so the copy and the code cannot drift apart. |
| 392 | The smaller version goes through the same door as every quest. | A locked floor could be taken through the smaller door, and the chain's order broken with it. The floor lock lives in the engine, and the fallback asks it like `acceptQuest` does. |
| 393 | The stage belongs to the app, not to a screen. | The stage ran on the Space, and the Space is the one screen the app replaces: the Plan reveal replaced it and the tick, the sealed events, the interrupt delivery, the notices and the auto-run all went down with it. A stage is the part of the app that runs while the app runs. It is mounted by the root layout now, above the navigator. |
| 394 | The dock holds one copy of each destination. | The dock is a tab bar and a tab bar does not leave a trail of the tabs it visited. A plain push stacked a copy of the destination every time the user moved between them, so the back gesture walked through dead copies of the same four screens. The destination is pushed as a singular route: the copy that is there is taken and brought forward. |
| 395 | The end of a flow leaves no trail. | The ceremony replaced the current screen with the Space, and the Space was usually already in the stack underneath: the user pressed back and saw the same screen again. The end of a flow goes to its screen without a trail — it pops to the screen when it is there and puts it there when it is not. |
| 396 | The cold-start tap is read once, by the stage. | The stored response was read inside the effect that held the notification listener, and that effect was rebuilt whenever the interrupts changed. A read in flight was dropped by the rebuild — after it had already cleared the response, so the tap was lost for good — and two reads could open the same screen twice. The read belongs to the stage, which lives for the whole life of the app. |
| 397 | Coming back is not the same as launching. | plan.md 5.5 says the missed days are marked when the user comes back after a gap. The marking ran once, at launch, so an app that was left alive in the background across the gap never marked them and never opened the Return screen. The marking is idempotent, so it runs on every return. |
| 398 | There is no day before the Awakening. | The stage now runs from the first second of the app, and the tick writes the day: a user who sat in the Awakening for a minute got a day built from the profile the app started with. The planning guard refuses a day before the user has woken up, and a world saved before the flag existed has the flag filled in from the proof it carries. |
| 399 | The copy is put back, not refused. | The copy rules could only say no, and a day is not worth throwing away over a full stop. The design says the UI renders the copy in these styles regardless, so the rules now repair what they can: a shouted word goes back to sentence case, "XP" goes back to "xp", an exclamation mark in the System's voice becomes a full stop, and a title's function words are lowered. A title that is too long is a warning for the next night — nothing is cut, because a sentence with its end sliced off is worse than a long one. |
| 400 | The copy rules live in the engine, not in the domain. | The rules are about what a plan may say, and a plan is the engine's own shape. The dependency runs one way — the domain asks the engine — so a copy rule that lived in the domain would have to be imported from the other side. `src/engine/copy.ts` sits with the validator it serves. |
| 401 | One walk, so the checks and the repairs cannot drift. | The rules were a list of field checks, so every new field was another rule to remember and the copy that was never checked was also the copy that was never repaired. `applyCopyRules` walks every string the user can read once, and each string is checked and repaired on the same pass. A field added to a plan is covered by the walk or it is not covered at all. |
| 402 | The repair never uncapitalises a name it does not know. | "Move The Body" is a title in title case and has to be "Move the body". "Read Tolkien" is a title in title case too, and uncapitalising it would make it worse. The repair lowers the words that are never a name and leaves the rest for the check to report, and the names the app owns — Health Connect, Usage Access, Complete Day, The System, No Mercy — are protected outright and written the same way every time. |
| 403 | The rules run first, so the rest of the validator judges the copy the user reads. | The similarity check compared reply lines, and it compared the lines as the model wrote them. The copy rules run before every other check now, so a plan is judged on the words that will be on the screen. |
| 404 | The persona is part of the validation. | design.md 16.10 gives the default System voice no exclamation marks and lets the other personas use them. The rules cannot know whose voice they are judging without being told, so the validation context carries the persona the profile holds. |
| 405 | Six notes, and the rest counted. | The notes travel with the world and are read by the next night. A plan with twenty broken strings would bury the one that matters in a list of the same complaint, so six are listed and the rest are counted. |
| 406 | A currency is written by one module. | The chip a screen reader hears said "2 key" while the screen said "1 keys": every screen wrote its own unit and the plural lived in one caller. `src/domain/currency.ts` writes the unit, the amount and the plural, and the overlay, the notification, the chip, the shelf, the Gate row and the vault all ask it. |
| 407 | The insight is a fact, not a summary of the counter. | design.md 16.6 forbids a line that restates what the screen already says, and the Close Day screen already shows the tally. The line is now the hour the user's work actually gets done in, counted from the hours the quests finished: "Best focus window this week: 7 to 9am." One completion is not a window, so a thin day says nothing. |
| 408 | A System line does not talk about the System. | Two of the four override lines were descriptions of the app ("The System will not speak unless asked") rather than the app speaking, and one of them described the app while it was not speaking. The four lines are in one voice now, and the rule is a test. |
| 409 | The glossary's word is the app's word. | plan.md §24 names the thing a dungeon and describes it as "a themed chain of quests with floors and a boss floor". The app had taken the description for the name: it said "The chain broke here." and "The chain opens at 06:00." The name in the glossary is the one the app uses now — the screen, the engine, the schema and the prompt. The frozen prompt keeps the one sentence that defines the word, because that is where the model learns what a dungeon is. |
| 410 | The old name cannot come back. | A rename with no rule is a rename that is undone by the next screen that needs a new line. `tests/terminology.test.ts` reads every source in `app/`, `src/` and `tests/` and fails on the old word, except in the frozen prompt's definition and in the migration that renames the old effect. |
| 411 | A name on the device is renamed on the way out too. | The market effect that unlocks a dungeon was `unlock-chain` with a `chainId`. A world saved under the old name comes back through the migration, which renames the effect and its id, so the shelf never holds a shape the code cannot read. |
| 412 | The proper names keep their capitals. | The Gate and the Codex are the names of things; the dungeon and the quest are ordinary nouns. Nothing stopped a sentence from writing "the gate" while every other line wrote "the Gate", so the scan reads every string the app shows and fails on a lowercase name. |
| 413 | The token table is the one home for every measurement the app draws. | design.md 13 says the components are built from tokens, and twenty-four files were writing their own numbers: a row's height, a glyph's size, a chip's floor, the Core's ratio, the shadow, the disabled alpha. A measurement with two homes is a measurement that changes in one place. The table now holds the metric, the alpha and the shadow, and `tests/preShip.test.ts` refuses a number written where the table already owns one. |
| 414 | The shadow stays two shadows. | The sheet and the dock each had their own blur, opacity and elevation, written inline. One token for both would have changed the dock's shadow on a phone nobody has looked at, so the table holds the sheet's shadow and the dock's shadow, each with its own offset, and each keeping the look it had. |
| 415 | The checklist is a test, not a document. | design.md §21 asks twelve questions of every screen. A question in a document is asked by whoever remembers to ask it; the questions that can be asked of the source are asked by the suite on every build, and the ones that cannot — the emptiness, the focal point on the glass, the sixty frames a second — are still the thumb's job on the device. |
| 416 | The focal card is one component. | The design has a focal card and the app had a component for it, and no screen used it: three screens wrote the same bone-and-`r-xl` card by hand and the component was dead code. The three now draw `<ShapeCard focal>` and keep only what is theirs. |
| 417 | The opacity tokens are named, not numbered. | A disabled control, an item the user cannot pay for, a cleared floor, a missed floor, the grain and the coin's ink are six different things the design names, so they are six numbers with six names rather than one unnamed alpha. |
| 418 | The state tables are run, not documented. | The day and the quest had tables the engine asked; the plan's table was written beside them and never asked, so the plan's state was written by hand in three places and a closed plan could be put back on the stage. The engine asks the table now, and every table has a test that asks it the same question. A rule the engine cannot run is not in the schema, and it is not in the table either. |
| 419 | The plan state `reviewed` is reached by the weekly review. | plan.md §14.2 lists it and nothing ever set it, so the week a plan belonged to was invisible. The review names the days it looked at — where the digests are chosen — and the engine moves those plans through the table. A plan the review did not read stays closed. |
| 420 | A state nothing reads is not a state. | The user's state and the System's own mode were types with no reader. The user's state is carried by the signals the phone reads and the conditions the rules fire on; the System's mode is carried by the facts it is made of — the plan being written, the day being live, an interrupt waiting, a review due. The types are gone and the comment says where the states live. |
| 421 | A rule has one home, and the dead copy goes. | The mode lock-in, the day's effort, the device wait and the rank order each lived in two places: a constant or a helper that nothing read, and a literal in the code that did. The readers now read the named thing, and the copies are gone. The dead-export audit in `tests/conformance.test.ts` reads every source on every run, so a copy that comes back is a failing test rather than a drift nobody notices. |
| 422 | The quest states are read through three words. | "Done", "live" and "failed" were spelled out in eight files, so a new quest state would have had to be found in every one of them. The engine's own helpers now carry the three readings, and the raw states survive only where the difference between them matters — where a quest is paid, scored or moved. |
| 423 | Nothing is exported that nothing reads. | A helper no screen and no test uses is a rule that runs nowhere: a copy of a decision waiting to drift. The sweep deleted fourteen of them — four components and constants, five aliases, two writers, a wrapper and a reset. The audit is a test, so the next one is caught the day it is written. |
| 424 | A build without the bridge says so. | The overlay row promised a permission the app could not hold and led to a settings screen the app is not on. The row reads the bridge: no module, no promise, and a line that says what is not in the build. A control that cannot work says why instead of inviting the user to try. |
| 425 | The world is not reset from a row nobody asked for. | `clearWorld` was the only thing in the app that could throw the user's history away, and it was on no screen. design.md §15.14 has no "erase everything" row and plan.md §16.4 keeps the history on the phone; an export and an import are a later feature. The function is deleted rather than half-built. |
| 426 | A row that can change outside the app is read every time the app is in front. | The permissions live in the system settings and can be granted or revoked there while the app is in the background. A row that was read once, when the screen opened, was holding an answer the user had since changed — and the tap that led to those settings could never make the row true, because the refresh behind it ran before the user had acted. One hook, `useAppForeground`, is now the one way to be told the app is back in front. |
| 427 | The app's account of itself is one pure module. | Every value the Settings screen showed was computed inside the view, so none of it could be asked about and none of it was held by anything. `src/domain/settings.ts` writes what the screen shows, the screen draws it, and a test asks the module the questions the row must answer. |
| 428 | A list in one line is counted, not squeezed. | The Goals row joined the goals with commas inside a value that is truncated to one line, so the row claimed to show the goals and showed a fragment. It carries the count now — "None", "One goal", "Two goals" — and the user's own words are in the sheet behind it, one per line, as the sheet says. |
| 429 | The consent follows the device in both directions. | The Usage Access and Health Connect switches were turned on by the app and never turned off: the permission could be revoked in the system settings and the app went on reading the signal and keeping the numbers. A grant turns the signal on unless the user opted out here; a revocation turns it off and drops the facts. `applySignalGrants` is the one writer of the two flags, and the store calls it with the device's answer on every foreground. |
| 430 | A refused write says so and stays open. | The Awakening set the mode twice — once through the locked action, which refuses, and once through the profile patch, which does not — so the refusal was thrown away and the world held a mode the user never chose. The mode is set once now, through the locked action, and a refusal keeps the Awakening on the mode scene and says why under the choices, the same way the Settings sheet does. |
| 431 | The System's numbers are figures, and the noun agrees with them. | The design is two ways on the same line: §11 and §15.6 spell their examples out ("Three floors today.", "Three days missed.") and §16.4 and §15.4 write theirs in figures ("11 minutes left", "47 minutes"). One reading had to be chosen. Figures were chosen because a figure never changes style as the countdown runs, because the app's other numbers are already figures ("1 key", "4 keys", "3 days missed."), and because the two quotes in figures are the ones about the System's own line. The rule lives in `src/engine/copy.ts` and a scan of the sources fails on a number in front of a plural noun. |
| 432 | The day's line names floors and quests separately. | "Floor" is a word plan.md §24 gives its own meaning: a quest inside a dungeon. A day with no dungeon has quests and not floors, and a sealed quest is invisible until it fires (design.md §15.2), so it is never in the count. `dayShapeLine` names the day as the plan wrote it. |
| 433 | The user's word bends the day first, and the model refines it. | The code floor ran only when no model was configured, so a model that failed left the user with the full day they had just said they could not do. The floor now runs always and the model's rewrite is a refinement on top of it. The floor is not an AI wake — plan.md §6.4 budgets the *mid-day AI wakes* — so it costs the day none of its wakes, and `amendPlan` takes the choice. |
| 434 | The memory is filed from the world, never from the tap. | The engine refuses a second answer to a card and the memory filed one anyway, so the planner read a user who had answered twice. The answer is read back out of the world and filed only when the world took a new one. |
| 435 | The close reads the device only after the engine agrees. | The Complete Day button collected the usage and the health digest before the close was asked for, so a close that could not happen still went out to the device. The day is checked first, nothing is read for a close that cannot happen, and the action answers whether the day closed so the screen does not run a ceremony for a day that did not. |
| 436 | A verb that cannot say what happened is a verb that will be believed. | The quest screen celebrated a completion the engine refused and showed the price of a dodge that did not happen. The verbs answer now — accept, decline, complete, partial, close — and a screen that is told "no" shows nothing. |
| 437 | A verb nobody calls is a door nobody locked. | `activatePlan` and `setMemory` sat on the store's surface with no screen behind them, and `activatePlan` would have put a day on the stage without any of the guards the rest of the app asks. Both are gone. |
| 438 | The purse is the record of what a quest paid. | The quest window kept its own copy of the payment rules and the copy had already lost the roll, so the window and the ceremony could show two numbers for one quest. `questPayout` lives in the engine and both read it: the record when the purse kept one, and the reconstruction from the reward, the roll and the half payment when an older day did not. |
| 439 | A unit the app does not know is left exactly as it was written. | The plan writes the unit of a target and the app knows the number. A short table puts the unit back into the number ("1 squat", "20 squats"), and a unit that is not in the table is left alone: a wrong guess about a word is worse than a word the user has read before. |
| 440 | The counts of one and two are figures as well. | The app counts in figures everywhere else ("1 key", "3 days missed."), and three screens still spelled their counts in words — the plan-length choice, the market's receipts and the System's own line for one floor. The one reading was kept: figures. |
| 441 | A number with no unit is not shown. | design.md 16.6 says a numeral that carries no information is noise. The Return screen showed "0 xp lost" and "0 gold lost" when a shield had held the loss, and a zero in the stakes colour reads like a punishment that happened. A cost is drawn only when it is a cost, and the shield says what it did. |
| 442 | The screen offers what the world holds. | The Return screen decided from the missed days whether to offer a close, and a user who had closed their last day and then been away was offered a ceremony for a day that was never opened. The screen reads the open day now: one to close, or the next day to write. |
| 443 | A number and its unit are one thing to a screen reader. | The numeral was a figure and a word in two elements, so they were read as two things, and the market's price was a figure and a glyph that says nothing to the ear. The numeral is one accessible element — "120 gold" — and so is the price. |
| 444 | The app opens on the world that is on the device. | The splash was held for the fonts and let go before the world came back, so every screen but the Space drew against the empty world: "Nothing scheduled.", an empty shelf, level 1, a zero tally. The store tells the layout when the world has been read, and the layout holds the splash until it has. The first thing drawn is the user's history. |
| 445 | A read that does not come back is not a first run. | `loadWorld` answered `null` for every failure, so the app could not tell an empty device from a lost history. The read answers with a status now — `ok`, `empty`, `corrupt`, `unreadable`, `timeout` — and the two that matter are apart: a broken file can be replaced, a device that would not answer cannot. |
| 446 | A world the app could not read is never written over. | The save and the background flush wrote whatever was in memory, so an app that opened on an empty world wrote that empty world over the file that was on the device. The world in memory is the user's world only when it was read, or when there was nothing to read, or when the file was broken and the app started fresh on purpose. |
| 447 | Nothing is written before the world is there. | The store's `update` wrote whatever world was in memory, so an action fired before the read came back was applied to the empty world and thrown away. A write is refused until the world has been read, and the actions that report success ask the commit whether the world was written — so an action cannot say it did something it did not do. |
| 448 | The readiness flag means the world is the user's. | `ready` meant "the read ended", so the stage marked missed days, armed the notices and asked for a plan on a world the app had never read. `ready` now means the world in memory belongs to the user, and the day machinery waits until it does. |
| 449 | The two reads are apart. | The world and the planner settings were read in one `all`, and the settings live in the keystore, which is slower than the ordinary store and is not needed to open the app. The app waits for the world; the settings arrive when they arrive, and the Settings screen's Save is dim until they are in — a save over the defaults would write an empty key over a real one. |
| 450 | A line that says "Nothing scheduled." must mean it. | When the app could not see the day, the Space said there was nothing scheduled. The line is now the status of the read: "The app could not read its save." The rule lives with the other Space rules, so the line and the action cannot disagree. |
| 451 | A door to a screen that has nothing true to show is a door to a lie. | The dock was drawn while the app was on a world it had not read, and it led to an empty shelf, an empty collection and a level of one. The dock is not drawn without the world, so the Space is the only screen on show and it says what is wrong. |
| 452 | The app can ask the device again. | The read happened once, at the start, and its answer was final, so a phone whose storage was busy for a moment had to be restarted to get its day back. The store can read the world again, and the Space's action asks it to. |
| 453 | The first run never paints the Space. | The move to the Awakening was an effect, so the Space was painted for one frame — the Core and "Nothing scheduled." — on the one morning the user had never seen the app. The move is a redirect now. A world the app could not read is not a first run: the app knows nothing about the user because it could not read anything, and the Awakening would ask the user to say it all again. |
| 454 | The settings in memory are the settings on the device. | The device refused to save the planner settings, the screen said so, and the app went on talking to the new endpoint — and after a restart it was back on the old one. A refused write puts the old settings back. |
| 455 | A cooldown that is written down is a cooldown that is read. | plan.md §7.3 says the code applies a cooldown after a decline. The number was stored on the interrupt that was declined and read by nothing but the market — so the System kept speaking while the user was still saying no. The world is the only place the number lives, and every path that fires an interrupt reads it. |
| 456 | One event is charged once, and the world is the witness. | The rule path asked a set that lived for one call whether an event had already been delivered, while the truth about what the world knew lived in the world. The two answers disagreed, and an interrupt that had already spoken was charged against the day a second time. The record in the world is now the only witness. |
| 457 | A reveal is content, not the System speaking. | The reveal path and the interrupt path shared one branch, and the branch charged the interrupt budget for both — and put the interrupt back into the armed state, so a spoken interrupt could speak again. The three effects are three paths: a reveal puts the quest on the stage and is paid from the nudge budget, and only the System speaking is paid from the interrupt budget. |
| 458 | The interrupt and its quest are one moment. | The takeover kept offering Accept and Decline for an interrupt whose quest had run out of time, and the taps did nothing. A choice that cannot be taken is a door that does not open: the expiry of a quest now closes the interrupt that brought it, and the takeover says "Too late for that one." |
| 459 | A rewrite does not take away what the user is about to see. | The comment in the code said the rewrite was not allowed to take a waiting card away, and the code did exactly that: the queue holds the day's own cards and the sealed ones, and only the sealed ones were kept. The day's own waiting cards stay waiting, and they stay in the plan too. |
| 460 | The System says what happened, not what the app counts. | The line derived from a condition called every completion a floor, so a day with a dungeon and a quest of its own had its quests called floors. The plan is read as well: a completion is a floor when the day is nothing but a dungeon, and a quest otherwise. |
| 461 | A rule and the content it acts on have one contract. | The validator accepted a contingency that pointed at a quest or at a card of the day; the engine looks a rule up among the sealed events, found nothing and dropped it. The contract — the reference must name sealed content, and the effect must be able to act on it — lives in `src/engine/types.ts` and both read it. |
| 462 | The sealed content belongs to the day it was written for. | A day that was never closed stays open in the world, and its interrupts cut into the next day: the window is a time of day, so yesterday's 13:00 window was open again today. The content of a day that is not today does not fire. |
| 463 | The moment the System spoke is written down. | plan.md §7.3 says the memory is what makes "you have been idle for 47 minutes" land, and the moment was written down nowhere: the day closed with no record that an interrupt had fired. A sealed event that fires writes a signal with the event, its kind and the reason. |
| 464 | The prompt teaches the signals the user has opened. | A quest verified by usage data or by Health Connect is refused by the validator when the user has not shared the signal, and both signals are closed until the device says otherwise. The prompt offered all three methods anyway, so the ordinary plan was refused for using a method the user had refused. The prompt takes the two flags and teaches the open methods, and names the closed one as a fact about the user. |
| 465 | The template teaches the shape the code accepts. | The template taught no standalone quest, so a quest outside a dungeon copied from a floor carried a floor id; it taught a dungeon with one floor, where the code wants two; and it taught a sealed card with no slider bounds. The template is now a shape the validator accepts, and it is read as JSON in the tests so it cannot drift back. |
| 466 | A number the code owns is written down once. | The decline cooldown was a literal in the template beside the rule that owns it, and the market's effect bounds were literals inside the validator, so the prompt could not teach them at all. Both are read from the engine's own table now: `INTERRUPT_RULES` and `MARKET_BOUNDS`. |
| 467 | The persona guide is one block. | The planner sent the voice, the rules and the examples; the Awakening sent the voice and the rules; the review sent the voice alone. So the review wrote patterns without the rules that keep a persona from attacking the person, and the Awakening had never seen an example of the voice it was writing in. One builder writes the block and one function puts it behind the frozen prompt. |
| 468 | The persona guide sits behind the frozen block, not inside it. | The persona can change, and the frozen block has to stay the same on every call for the provider to cache it. The guide is a suffix: the frozen prefix is untouched and cached, and the guide changes only when the user changes persona. |
| 469 | The frozen prompt carries what section 15 names. | It carried the day's script and one line about the states. It now carries the modes, the states, the economy and the screens — and the state lists are read out of the transition tables and the word lists the code owns, so a state the engine gains is a state the prompt names. The word lists are values in `types.ts` with the types derived from them, because a prompt that has to name the words needs the words. |
| 470 | Every rule the validator enforces is taught. | Seven rules were enforced and never taught: unique ids, a wake trigger that waits, a contingency effect that fits its content, a target in minutes inside its timer, a window that opens and shuts at different times, a sealed question counted as a card, and the one dungeon with four quests outside it. The prompt is now read against the validator's errors, and the test holds the seam. |
| 471 | A prompt that asks for JSON says so everywhere. | The nightly prompt forbade prose; the review and the Awakening did not, and a paragraph of prose failed the parse — for the Awakening, that meant the letter was never distilled. Both say it now, in the same words. |
| 472 | A cooldown means one thing, and the world holds it. | The tool layer handed out a cooldown of its own every time it fired an interrupt, using the number the plan owns for a declined one. A decline means the user said no; a fire means the System spoke. An interrupt that had merely spoken silenced the System for four hours — the opposite of what the user asked for. The world is the only place the number lives. |
| 473 | What a run remembers is what it has fired, not what it has silenced. | One interrupt could be spoken twice out of one budget, because nothing remembered that it had already spoken. The tool layer keeps a ledger of what it has fired for the run, and the world keeps the decline cooldown. The two are different facts and they are different places. |
| 474 | A missing section and an empty section are two answers. | The section reader returned an empty string for both, so the model was told a file had no sections when every section was there and empty — and a model that believes that writes a second copy of the heading. The reader says which one it is. |
| 475 | A note goes into a section of the file, not past the last one. | A note appended to the end of a file with more than one section lands inside the last one: a note about the user's goals ends up under the schedule of their day, where a section read cannot find it. The note goes into the section it is given, or into the first section when none is named. |
| 476 | The world goes down before the mirror does. | The world and the memory files were written in one call, so a mirror the device would not take cost the user the days they cleared: one failed write lost the history as well. The world is the truth and the memory is its mirror; a mirror that is behind is behind, and the next write puts it right. |
| 477 | A file's description is a promise the file has to keep. | `ops/schedule.md` says it holds the quiet hours, and it did not. The quiet hours are now read from the rule that owns them and written down. The planner is told when the System may not speak by the page that says when the day runs. |
| 478 | The core files are written out of the code that owns them. | The persona files carried a paraphrase of the persona guides and the frozen file pointed at `docs/plan.md` — a document in the repository and not a page the model can open. The file on the device and the prompt the model read were two different rules. The file is now written out of the code, and no file on the device points at a file that is not on the device. |
| 479 | The user's own words are the one thing the brain does not own, and the brain does not cut them. | A full file cut the goals, the constraints, what works, what fails and what to avoid to make room for an answer — and cut the answer too when it did not fit. The list is the record and the record is never truncated: the room comes from the section that grows without a bound, and an answer that does not fit its file goes to the file that exists to hold answers. |
| 480 | A title earned in March is still true in December. | The titles were written through a patch whose result was never read, so a full file kept the old titles and lost the new ones without saying so. They go through the same writer as the other sections now, and the file's budget was raised to hold them. |
| 481 | The stage says what is on it, including nothing. | `quests/active.md` was only written when there was a plan to write, so a closed day left yesterday's quests on the stage and the planner read them as the day ahead. The stage is written either way. |
| 482 | A handoff is written for what the run landed. | The notes-to-self line was written for a day that already had a plan, so the next run read a story with a chapter in it twice. The handoff is written only when the run actually put the plan in the book. |
| 483 | The tool state is built once. | Eight functions in the journal built the same five lines of tool state: the files, an empty ledger, the limits, an empty record of reads and an empty record of cooldowns. A change to the state was a change in eight places. One builder makes the tool layer now. |
| 484 | The gated acts happen in the app, and the prompt says so. | The frozen prompt's contract listed the gated acts as calls the model could make. The app issues them from the sealed content the model writes into the plan, under the day's budgets and the cooldowns. The prompt says how it happens, so a model reading the contract does not reach for a call the app does not take. |
| 485 | The engine is a leaf, and the rule is a test. | The app had grown a sensible shape — an engine that knows nothing, a theme that draws it, a domain that decides, a memory that files it, an AI that plans it, screens on top — but nothing said so. The rule was kept by memory, and a new import could cross any line and be found in review, or never. The layers are written down in `tests/architecture.test.ts`: the engine imports nothing that draws, talks to a device or talks to a model; the theme may read the engine; the domain may read the engine and the theme; the memory may read the engine; the AI may read all four; the state layer is reached through one named door per layer — the store for the screens and the hooks, the file for the worker. Every source file is read on every run, and the imports are checked for cycles. |
| 486 | The state's layer is reached through one door. | Two doors were open: `state/store.tsx` and `state/persistence.ts`. A component that wrote to the device behind the app's back, and a worker that reached into the React store, were two ways of owning the world at once. The screens and the hooks read the store; the worker reads the file; nothing else reaches the state layer. |
| 487 | The tiers are the engine's, and the theme has to paint them. | The rarity type was `keyof typeof rarityColors` — the theme's colour map, re-exported through the engine. The engine's vocabulary was typed by the presentation layer. The list is a value in the engine now, and the theme declares its map with `satisfies Record<Rarity, string>`, so a tier the engine gains is a tier the theme has to draw. |
| 488 | Every word the app uses is written down once. | The states, the day types, the overrides, the phases, the modes, the personas and the rarities were written out in four or five places: the types, the stored-day reader, the stored-plan reader, the world checker and the persona module. A state the engine gained was read in three of those places as a state the app did not have. The lists are values in `src/engine/types.ts` now, the types are derived from them, and one test compares the lists with the tables of transitions. |
| 489 | The Core's shape is named by the theme, not by the component. | The selectors — the rules of what a screen shows — imported the Core's state type from the component that draws the Core, so the rules of a screen depended on the drawing of the Core. The shape is named once, in `src/theme/motion.ts`, and both read it from there. The component's second name for the same thing is gone. |
| 490 | The planner settings are the user's settings. | The shape of the endpoint, the model, the key and the two numbers was declared in the AI client, so the module that says what the Settings screen shows had to reach into the model layer for the very thing it was about. It is declared in the domain now, and the client reads it from there. |
| 491 | The persona guides are rules, not calls. | They lived in the AI layer, and the memory layer seeds the same guides onto the device as core files — so the files the model reads on the device depended on the module that calls the model. They live in the engine now, and the AI module keeps one job: turning a guide into the block that goes into a prompt. |
| 492 | The worker writes only when it has something to say. | It read the world and, when the auto-run time had not come, saved the same copy back — putting an older world over whatever the app had written in the meantime. It writes nothing on that path now, and the days the user was away are marked on the world that is on the device when the write happens. The app owns the file; the worker is a guest in it. |
| 493 | "A call is in flight" is the app's fact, not the world's. | The flag was written into the world: the user's history was rewritten twice a night to say that the app was busy, and a world saved mid-call came back saying the app was still planning. The flag belongs to the process, so it lives in the store's counter and the Space reads it as an argument. A world saved before this still carries the field, and it is dropped on the way in. |
| 494 | The model's text is put on one line before it is anything else. | The text the model writes is rendered, filed in the line-based memory files and read back into the next prompt. A line break in a quest title became a second record in the user's own memory, written in the app's voice. One sanitiser in the engine does it: the line breaks become spaces, the marks that are read but not seen go, and the runs of whitespace become one space. A body keeps its lines; a note is one line. |
| 495 | The invisible marks go too, not only the line breaks. | A zero-width space, a right-to-left override and a byte order mark are read by the model and invisible to the user — the bidi override can put the words of a title in a different order than they were written in. The copy rules checked the words and the shape rules checked the lengths; the invisible characters were in neither list. |
| 496 | A model-written id is refused, not renamed. | An id is a key in the engine's tables and part of the path of every issue the validator reports, and it is named in about a dozen places. Renaming one behind the validator's back breaks every reference to it. The plan is bounced back with the rule and the prompt teaches the rule, so the model writes it again. |
| 497 | The id has a shape: short, and made of a plain alphabet. | Sixty-four characters of letters, digits, dashes, underscores, dots and colons. It is the same rule for every id in the plan and every id that points at one, and the app's own renames — a fallback, a day-scoped copy, a reroll — stay inside it, so a renamed plan still passes the validator the next time it is checked. |
| 498 | The reply-line keys stay free strings in the schema and are checked in the validator. | A record with a checked key emits `propertyNames` into the JSON schema the provider is sent, and not every provider that takes a schema takes that keyword. The rule therefore lives in the validator, which can name the key that broke. |
| 499 | Every issue leaves on one line. | The issues become the notes the next night is given, and the path of an issue can hold a name the model wrote. A note with a line break in it became two list items, and a note with a heading opened a section of the prompt the model was never given. |
| 500 | A stored plan and a stored digest are cleaned on the way in. | A save written before the app cleaned its own text came back with the line break still in the title, and the day was rendered, filed and read back with it. The repair knows about the fields a newer version added and now about the text those fields carry. |
| 501 | A call is asked for in the shape of its own answer. | The client had one completion helper and it carried the plan's schema, so the review and the Awakening were asked for a plan. A provider that follows the schema answers in the shape it was given, and neither fitted the shape the app checks it against. The shapes are built from the schemas that check the answers, so the shape the provider is given and the shape the app accepts cannot drift apart. |
| 502 | The plan's shape comes from the input side and the review's from the output side. | The input side is the side the model writes against for a field the model may leave out — the plan has one, and the app fills it in. The output side is the side that carries the bounds, and the review's free text is bounded: a summary is at most 1,200 characters, a pattern at most 400, and the provider was told nothing. |
| 503 | The shapes carry no keyword a provider may refuse. | `$schema` names the dialect and `default` is a hint, and neither is part of the subset the common structured-output modes accept. A provider that validates the schema refuses the whole call when it finds one — before the model is asked, so the night falls back and the review is written off. The app's own defaults are applied when the answer is parsed, so the hint is not lost. A field that is *named* `default` is not the keyword, and it stays. |
| 504 | A rule that refuses an empty answer is taught as well as enforced. | The schema refuses a review or a distillation that carries nothing, and the model was never told: it answered with the shape it was asked for, and an empty object fitted it. A rule the model cannot see is a rule it cannot follow. |
| 505 | The answer the app accepts and the type the engine reads are one thing. | The weekly review's result was an untyped bag of fields and the store cast it to the type the engine reads, so a field the schema had renamed would have been caught by nothing. The schema's own output is assigned to the type now, and the compiler says so. |
| 506 | The user's words and the System's reading are two different things, kept apart. | The model's lines and the user's own words were written into the same fields, so a rewrite of the letter left a picture of the person the user used to be, the model overwrote a baseline the user had typed, and the Goals sheet offered the merged list as the user's own. The reading now holds what the model read out of the letter and carries the letter it was made from; the profile holds what the user said. |
| 507 | A reading of a letter the user has replaced is kept, and marked. | The reading goes when the model reads the new letter, but the app may have no model to read it with. Throwing the picture away would lose what the System knows; keeping it silently would pretend it is current. The reading is kept, the record sheet says it is from an earlier letter, and the next distillation replaces it. |
| 508 | The model fills in only what the user left empty. | The baseline and the schedule are the user's, and the model's version is its reading of the letter. Where the user wrote nothing, the model's reading is what the planner reads; where they wrote something, their words win. |
| 509 | A line of the System's picture can be taken back, and taking it back is not a change. | The record is the app's, and a record the user cannot correct is one they cannot trust. Every line has a button. Removing a line does not re-read the letter: a correction is not a change, and the letter is not read twice because of it. |
| 510 | The review is given the files it needs, in order, and the whole is bounded. | The review was handed every file the app had, whole — the raw archive of forty kilobytes included. plan.md 12.1 says the brain loads what it needs. The ten files that matter come first, each has room, and the week stops when its room is gone. A file that does not fit is cut and says so. |
| 511 | An answer is filed only where it will survive. | The profile file and the needs map are the mirror of the world, and the app rewrites them. An answer filed there was wiped by the next write. Only the goals file and the answers log receive answers now, and the prompt teaches the two kinds the app honours. |
| 512 | The needs map is shown in the record, with its confidence. | plan.md 10.4 leaves open whether the needs view is surfaced. The map is the model's guess about the user, so it is shown as a guess: the weight, the confidence and the evidence behind it, in the place the user can see everything else the app wrote. |
| 513 | A plugin writes into the element, not into the document it was handed. | The manifest mod hands over `{ manifest: { … } }`. A permission written to the document lands outside the `<manifest>` element, where the `android` namespace is not bound, and the build stops before a line of Kotlin is compiled. The edits are a pure function of the manifest element now, and a test asks where the permissions ended up. |
| 514 | The APIs the bridge calls were checked against the published artifacts, not against memory. | `connect-client:1.1.0` was downloaded and its class files read: the permission contract, `readRecords`, the record request and `HealthPermission` are all as the bridge calls them, and none of them carries an experimental marker, so no opt-in flag is needed. The React Native APIs were checked against the sources in `node_modules`. |
| 515 | The release build is minified, and it is arm64 only. | The owner asked for it. `expo-build-properties` owns both settings: `buildArchs: ["arm64-v8a"]` and `enableMinifyInReleaseBuilds: true`. The resource shrinker stays off — it removes resources reached only by name, and the app draws its own icons in code, so the win is smaller than the risk. The lint gate stays: the Usage Access permission is a special permission the Android lint checks do not understand. **Superseded by decision 519**: the minifier is off again. The arm64-only half stands. |
| 516 | The minifier has one owner. | The plugin wrote the same Gradle property with the opposite value, and the last writer won: the configuration said minified and the build said not. The plugin does not write it any more, and a test says the plugin must not mention it. Two owners for one setting is how a build ends up doing the opposite of what it says. |
| 517 | The bridge keeps its name under R8, and so does everything else. | The module registry holds the module class's name as a string, and R8 renames what it cannot see. A renamed class is a bridge the app silently cannot find, and every feature that needs one quietly does nothing. The generated ProGuard file carried `-dontobfuscate` while R8 was on. **With the minifier off there is nothing to rename and nothing to keep** — the plugin writes no ProGuard rules, and the generated file is the template's own. The finding stands for the day the minifier comes back. |
| 518 | The JavaScript bundle is minified in the release build. | React Native asks the bundler not to minify when Hermes is on, and Hermes' bytecode is compact. But the bundle is the app's own source, and minifying it before Hermes compiles it is a plain size win with no risk to it. The plugin set `extraPackagerArgs = ["--minify", "true"]`; the source map was still written, so a release stack trace still reads. **Superseded by decision 519**: the bundle is left as the bundler writes it. |
| 519 | Nothing is minified. | The owner looked at the gain and decided there was not one worth the risk, and the minifier was turned off: R8 does not run, the resource shrinker is off, and the JavaScript bundle is left as the bundler writes it. The size an APK is made of is mostly native libraries and a Hermes bundle, and minification touches neither. The arm64-only build stands — that is the ABI, not the minifier. The plugin writes no ProGuard rules and no bundler flags at all. |
| 520 | The model's budget is code's, and it is measured. | plan.md §14.3 lists a token budget among the world's budgets and §16.2 promises that a night lands around cents a month. Neither was kept by anything. The ceilings live in `src/engine/budgets.ts` beside the other budgets, the request is measured before it is made, and the ledger lives in the world so a budget survives a restart. The estimate is a character count divided by four: there is no tokenizer on the phone, and the rule errs on the generous side, which is the side a ceiling wants. |
| 521 | The prompt is bounded, because a budget that the prompt outgrows is not a budget. | The sets and the reading were sent in full, so the same day cost more to write in December than in January. The sets that still matter are carried in full and the rest are named; the reading carries eight lines a group; the codex and the stats already had their caps. The two-day answer taught the whole template twice, and the retry paid for the map, the handoff, the similar days, the identity, the codex and the sets to fix a plan that had nothing to do with any of them. |
| 522 | The ceiling is measured against the request, and the request counts the answer. | The first ceiling was a guess — 8,000 tokens — and the request the app actually makes is about 11,200, so every night was refused by its own budget. The ceiling is now 14,000: room for a full day, and a refusal for a prompt that has grown into a wall. The month is 600,000, which holds a month of nights, the weekly reviews and the retries. A test measures a full night against the ceiling, so the prompt cannot outgrow it unnoticed. |
| 523 | A call the provider does not report is counted by the estimate. | The ledger counted what the usage field said, and a local server, a proxy or any endpoint that leaves the field out reported nothing: every call cost zero and the budget never ran out. The provider's number wins when it has one; the estimate stands in when it does not. |
| 524 | A budget the user cannot see is a budget the user cannot trust. | Settings carries a "Model usage" row and a sheet behind it: today's spend, the month's spend, the calls, what is left tonight and this month, and the three ceilings. The numbers are written by one pure module, so the wording can be held by a test and the screen has no arithmetic in it. |
| 525 | The build hands out an APK, and the release APK is the default. | The owner asked for one thing: a clean APK. There is no `.aab`, no iOS build, no EAS, no cloud build — the workflow's output is always an APK. The `target` input's default moved from `debug` to `release`, because the release APK is the one that is installed: the whole app is inside it and it needs no computer. The debug APK is the workshop build, and it carries no JavaScript by design. |
| 526 | The workshop build is another app. | The debug variant carries `applicationIdSuffix ".dev"` and names itself "The System (dev)". The two build variants shared one application id, so a test build could replace the app the owner lives in and write over the days it had lived. The release build keeps `com.thesystem.app`; the workshop build keeps its own data, its own permissions and its own history. |
| 527 | The workshop build is an Expo development build. | `expo-dev-client` is a dependency, so the debug APK carries the launcher and the dev menu and is opened with `npx expo start --dev-client`. Both the launcher and the dev menu are stubs in the release variant (`disableInRelease` source sets), so nothing of the workshop reaches the shipped APK. The app's own native bridge is unaffected: it is in both builds, which is the whole point of building the native code ourselves. |

---

## 5. Open questions and blockers

1. **The Kotlin compiles.** The GitHub Actions run of 2026-12-11 took
   `assembleDebug` through to an APK: the first real compile of
   `native/system-native/`, and it passed. The API calls had been checked by
   hand against the published AndroidX artifacts and against the React Native
   0.88 sources; the compiler agreed with them. What is still open is the
   *release* variant (it bundles the JavaScript and uses the signing block)
   and the hardware: a compiler is not a phone, so the Health Connect flow,
   the overlay, the exact-alarm permission and the usage digest are still
   unverified on a device. **The full record is in `docs/build-status.md`.**
   The release variant is now the workflow's default, so the next dispatch
   builds it without being asked for it.
2. **The build output could not be read from outside the account.** GitHub
   gates the job log and the artifact download behind a signed-in account.
   **Solved:** the compiler errors are copied into the job annotations and
   into the job summary, which GitHub publishes for a public repository
   without a login. The workflow keeps `permissions: contents: read`; the
   `ci-logs` branch was dropped on purpose, because it would have handed a
   job that runs `npm ci` the power to push commits. The full record is in
   `docs/build-status.md` §4.
3. **The plan quality prototype (plan.md 23, step 0) has not been run.** It
   needs a human to play five to seven fake days against the planner and judge
   whether the plans adapt, avoid repetition and feel personal. The engine
   supports it; the judgement does not belong to the agent.
4. **No provider endpoint is configured by default.** The planner needs a
   base URL and a model name in Settings, and a key unless the endpoint runs
   on the user's own machine. Without one, the app runs on the starter plan.
5. **Health Connect is implemented but untested on a device.** The permission
   flow and the read path are written; the verification pass is still open.
6. **The Usage Access grant flow is untested on a device.** The permission is
   read when the app comes back to the foreground, so the unlock lights up
   after the user leaves the system settings and returns. The logic is
   simple, but only a phone can show that the round trip behaves.
7. **Auto-run is best-effort by design.** Some manufacturers kill the
   background job. Complete Day always works.

### What is verified, and how

| Check | Command | Last result |
|---|---|---|
| Types | `npm run typecheck` | Clean. The script carries the strict flags, so this is the same check CI runs. |
| Engine | `npm test` | 1576 tests, 79 files, all passing. |
| Bundle | `npx expo export --platform android` | Bundles. Last run before the machine changed; not re-run here — a Metro bundle is memory-hungry and this box has four gigabytes. |
| Config | `npx expo-doctor@latest` | 20/20 checks pass. |
| Native project | `npx expo prebuild --platform android --no-install` | Succeeds and is idempotent; the Kotlin copies match the sources. |
| Kotlin compile | GitHub Actions | **Passed** (2026-12-11). `assembleDebug` reached an APK; the bridge compiles. The release variant has not been built yet — see `docs/build-status.md`. |
| On-device pass | Manual | **Not yet run.** |

---

## 6. Next steps

### The audit roadmap (where the sweep picks up)

| Pass | Scope | State |
|---|---|---|
| 24 | Engine: the market, the day label, the boss rule, the planner's tags. | **Done** (`27634ea`). B-312…B-316. |
| 25a | The build workflow and the new machine: the trigger, the Node version, the CI type check, and a failure that can be read without a sign-in. | **Done** (`bedc4e7`). B-317…B-322. |
| 25 | The last screens: `app/awakening.tsx`, `app/codex.tsx`, `app/vault.tsx`, `app/stat.tsx`, `app/question.tsx`, `app/settings.tsx`. UX, loading/empty/error states, accessibility, copy. | **Done.** B-323…B-334. |
| 26 | The memory layer and the prompts: `src/memory/journal.ts`, `src/memory/compact.ts`, `src/ai/prompts/*` — does every prompt still teach every shape the schema accepts? | **Done.** B-335…B-352. The answer was "not always": two contingency effects the engine never runs, a missing bound, an override that was a prompt and not a rule, a safety floor that did not reach the sealed quests, a fallback that could fail its own validator, and a review that could add a wall of stats. |
| 27 | The final conformance sweep: `docs/plan.md` §-by-§ and `docs/design.md` §16/§21 against the code, and the requirement tracker closed out. | **Done.** B-353…B-359. The answer was "not entirely": the dungeon escaped the anti-repetition, the Gate opened a set before the last one was finished, the profile, the needs map and the stats were seeded and never written, the stats never reached the prompt, the digest carried no need, a contingency rule could fire an interrupt during quiet hours, and the world bible held neither the sets nor the lore. |
| 28 | The data-integrity pass: what the app writes to the device, what it reads back, and what it loses when the device says no. | **Done.** B-360…B-364. The answer was "more than expected": a day written before the need tags came back with no need, one broken field cost the whole world, the debounced save was dropped when the app went away, a refused write was swallowed in silence, and a memory file without a body took the map with it. |
| 29 | The feel pass: design.md §4.4, §8, §9, §10, §11 and §13 — the background, the motion, the components and the dock, read against what the code actually draws. | **Done.** B-365…B-376. The answer was "not at all": the notice never left, the dock could only be woken by itself, the Core breathed behind the user's back, a pressed button did not darken, the progress bar was tweened, the switch blinked, the background was not the design's background, the entrances faded and never rose, the field was 52 tall, the sheet opened with a hard fade, the slider's fill jumped, and reduced motion took the fades with it. |
| 30 | The IO boundary pass: everything that reaches outside the engine — the model call, the background worker, the notices, the signals and the Kotlin bridge. | **Done.** B-377…B-390. The answer was "not quite": the newest models refuse the field the app sends, the structured-output mode was not optional, a dropped connection sent the user to yesterday's day, a cancelled call was written over the day, a pasted endpoint was appended to itself, a review that never reached the model consumed the week, the sleep was read with a method the oldest phones do not have, a night of sleep was counted on both days, and the app in the foreground lost its minutes. |
| 31 | The accessibility pass: design.md §17 — contrast, font scale, roles, labels, live regions and the native takeover — read against what the code actually draws. | **Done.** B-391…B-416. The answer was "mostly, and the exceptions were the quiet ones": the quiet tone was under the contrast bar by a hair, the palette's contrast was a claim in a document with nothing holding it, the placeholders and the floating labels were read in the one tone that may not carry information, the notice and the progress bar said nothing, the choices were buttons and the buttons were radios with no group, the sheet's scrim was one enormous invisible button, the controls cut their labels off at 130%, the Space's line was cut off at 130%, and a font that failed to load held the splash forever. |
| 32 | The performance pass: design.md §17, the performance half — the ambient layers, the UI thread, the layout rules and the assets — read against what the app actually does. | **Done.** B-417…B-423. The answer was "the rules were there, the clock was not": the ambient layers ran at the display's refresh rate with no cap, the background's drift shrank every time the app came back and eventually stopped, the ranking and the slider asked for a layout on every frame of a drag, the dock restarted a fade on every touch, and the quest's countdown was a clock whose second digit never moved. |
| 33 | The security and privacy pass: plan.md §16.4 and §16.1 — the key, the network, the files on the device, the permissions and what is logged — read against what the app actually does. | **Done.** B-424…B-432. The answer was "the app was careful and the platform was not asked": Expo wrote `android:allowBackup` as true, so the letter and the days were being copied into the cloud backup; the endpoint was checked for shape and not for encryption, so a plain http address would have carried the key and the letter in the clear; the key was saved with every error swallowed; the app declared the exact-alarm permission reserved for alarm clocks and never asked for the one it needs; the interrupt read itself out on a locked screen; and the Settings screen never said where the day goes. Nothing in the app logged anything, the signals were read only in the foreground and only with the user's consent, and the package names never crossed the bridge. |
| 34 | The test-coverage pass: every module in `src/` read against the tests, and every rule that lived inside a view moved out of it so a test could hold it. | **Done.** B-433…B-444. The answer was "the engine was well covered and the rest of the app was not": of 78 modules, 59 were touched by a test and nineteen were not — and the nineteen were the ones that touch the device or draw the screen. The notices, the bridge, the haptics and the interrupt delivery were correct and held by nothing; the tone rules, the answer rules, the dock's routes, the plan-waits rule and the font-family rule were written inside the components that use them; the override's line in Settings did not say what the rules did; the safety floor was written down twice; a persona guide never said that the voice does not change the rules; and a ranking could show the same option twice. |
| 35 | The engine-invariants pass: the world's rules about itself, and a day played at random. | **Done.** B-445…B-451. The answer was "the engine could be written but not asked": the world had no way to say whether it was still a world, so a purse that went negative, a day that was open and closed at once or a card queued twice were states nothing forbade. The new module holds the rules about the world's own shape, and the random day — a fixed seed, the actions a user can take, an order nobody would choose — asked after every step. It found six real defects: a rewrite wrote its quests over another day's quests, a day could be closed twice and be written down twice, a day could be opened twice and the work thrown away, a rewrite asked a card the user had skipped, a rewrite spent more mid-day wakes than the day allowed, and a card could be answered and skipped at once. |
| 36 | The orchestration pass: the store, the lifecycle and the worker — the parts that call out to the device and to the model. | **Done.** B-452…B-457. The answer was "the rules were in the right place and the waits were not": the tick queued a planning call every thirty seconds and the queue grew faster than it drained, so a slow model meant calling the model forever without ever writing a day; the day could not be closed while a usage or health read was hanging; the interrupt could be swallowed by a device that did not answer; the store's wake guard read a different number than the engine, so the app paid for a rewrite the engine refused; the background worker did not write the closed day down before it asked the model, and it wrote its minute-old copy over the app's work; and the rules the store acts on were held by nothing at all. |
| 37 | The contract pass: the boundary between the model and the app — the schema, the types, the prompts and the answers that cross it. | **Done.** B-458…B-463. The answer was "the contract had fields that meant nothing": the plan schema accepted the reveal mark, which is the app's own state, so a plan could arrive with the ceremony already done; an empty answer was a finished distillation, so the one reading of the letter could be spent on nothing; the template taught the model a string where the schema wanted an object, and the night paid for the call that fixed the prompt's own mistake; the identity vote was written every night and dropped; the sealed flag on every quest was read by nothing; and the fallback day inherited the reveal mark of the day before, so the nights the model was down were the nights without a reveal. |
| 38 | The economy and progression pass: plan.md §7.5, §8, §9, §14.3 and §20 — the purse, the roll, the collection, the titles and the market — read against what the code actually pays. | **Done.** B-464…B-471. The answer was "the promises were written down and not kept": the unlock window held one entry, so most unlocks never got their moment; a bought xp boost did not reach a partial quest; the shard exchange could sell a collectible the user already had; the market offered a Buy for items the code could not deliver; the market could sell a boost that multiplied nothing; the streak shield's rule lived in two places and one never ran; the market module carried a second, unused copy of the effect rule; and the set completion reward was promised every week and paid never. |
| 39 | The truth pass: every place where the code, the prompts and the documents say different things — the level curve, the tool contract, the class change, the sets, the first stats. | **Done.** B-472…B-477. The answer was "the app said things it did not do": the level curve was a table that froze the level count at 101 and the progress line read more XP than the level could hold; the frozen prompt named a plan-submit tool, a class tool and a read of the world bible that no tool ever asked for; the weekly cap's comment described a rule the code does not follow; a class change was not gated at all, so the user's identity could turn over every week; a review could shrink a set, blank the line its title carries and rename a set the world bible exists to protect; and the Awakening could invent a wall of lore. |
| 40 | The day and clock pass: the last four rules that had never been written down — the streak, the weekly cap, the deadline and the engine's own clock. | **Done.** B-478…B-482. The answer was "the app was right about the days and wrong about the order": the streak was a counter two calls moved in turn, so the Return screen and the Space contradicted each other; the weekly cap was not per week, so a user away across a boundary paid the last week's days against this week's room; a deadline that had passed rolled over into the next day and reached past the Complete Day time; the two-minute version's countdown was computed by a different rule than the expiry it was written with; and one helper in the engine still read the phone's clock behind the caller's back. |
| 41 | The validator and dungeon reading pass: plan.md §7.2 read against what the chain actually is, and the gate that lets a plan through read field by field. | **Done.** B-483…B-503. The answer was "the chain was a picture of a chain": every field the section gives it existed and none of it meant anything. The entry condition was a line of prose, the window was never read, the reward was never paid, the rank was a free letter, a floor could belong to another chain, and six tables of ids were free to collide. |
| 42 | The memory pass: what the app writes down and what the planner reads back — plan.md §12 and §17.1 read against the memory layer and the pre-digest. | **Done.** B-504…B-516. The answer was "the brain wrote everything down and read almost none of it": the planner was handed whole files instead of snippets, out of a pool the tool the AI calls did not share; the raw archive competed with the summary; the frozen core competed with the user's memory; the handoff was written for months and never read; a planning run left no handoff at all; a log line landed outside its section; a full log fell from sixty lines to five; and no file carried the description header the section asks for. |
| 43 | The native bridge pass: the Kotlin, the config plugin and the manifest read against plan.md §16.1 and design.md §15.4. | **Done.** B-517…B-529. The answer was "the bridge had never been compiled and had never been read": two of its lines could not compile at all, the grant for Usage Access was read as granted when the user had not granted it, the Health Connect provider was invisible to the app on Android 14 and later, the coroutines rested on a transitive dependency, the takeover answered for the wrong interrupt, and the window it read was not the window it was given. |
| 44 | The scoping pass: the two-day plan, the plan book and the day after the night — and the reach of the override through all of it. | **Done.** B-530…B-540. The answer was "the override reached further than the day it belonged to, and the market reached further than the day it stocked": the second day of a two-day answer was judged by the sick day's cap and the night fell back; the starter plan of a later day was a sick day too; the market kept yesterday's shelf after the close, and a pass for the day the user had just lived took the coins; an override set before the day opened did not lighten the day; a rewrite of a waiting day went nowhere; and the handoff covered one day of a two-day answer. |
| 45 | The quest pass: the core verb — the quest window, its clock, its reward and the fallback. | **Done.** B-541…B-549. The answer was "the timer was a picture of a timer": the deadline was enforced by a tick that ran elsewhere, so a quest whose time had run out could still be completed for the full reward in the half-minute before the tick reached it; the moment a quest ended was read from the clock at the time it was asked, so a quest cleared on time was called late later; the late line the plan writes every night was never spoken; the countdown froze between accepting and starting; the two-minute version paid the whole reward and carried the whole stake; it was refused on an accepted quest and it opened a floor the chain keeps locked; and a hook below the early return could crash the window. |
| 46 | The screen-flow pass: the paths between the screens, the stack behind the back gesture, and the stage that runs under all of it. | **Done.** B-550…B-556. The answer was "the app was a collection of screens that did not know about each other": the stage ran on the one screen the app replaces, so the tick, the sealed events, the interrupts and the notices stopped with it; the dock stacked a copy of every destination the user visited; the ceremony left a second copy of the Space behind the back gesture; the Plan reveal waited for a tap because its own mark had taken its timer back; the tap that started the app could be lost or could open the screen twice; the days the user was away were marked only when the app was launched; and the day was written before the Awakening had finished. |
| 47 | The copy pass: design.md §16 read against every string the app shows — the model's own copy and the app's. | **Done.** B-557…B-564. The answer was "the rules were in a document and in two fields": the copy the model writes was checked in three fields and even there only warned, so a shouting plan shipped, and the rest of the copy the user reads was never looked at; the currency and its number disagreed on three screens; the market spoke in placeholder tone; two of the four override lines talked about the System in the third person; three buttons were three words long; the plan length was explained in the app's own jargon; the Close Day insight restated the tally; and the starter day — the copy the app ships without a model — broke the title rule it holds the model to. |
| 48 | The terminology pass: plan.md §24 (the glossary) and design.md §21.8 (terms that match it) read against every word the app, the engine and the prompt use. | **Done.** B-565…B-569. The answer was "the app had taken the glossary's description for its name": the thing the day is built around is a dungeon, and the screen called it a chain, the engine called it a chain, and the prompt taught the model the word "chain" for the field it writes into as `dungeons`. The rename touched the schema, so the shelf on the device had to be renamed on the way out too, and nothing stopped the old word from coming back. |
| 49 | The pre-ship sweep: design.md §21 read against every screen and every component, and the token law behind it. | **Done.** B-570…B-577. The answer was "the checklist was a document and the measurements had twenty-four homes": a row's height, a glyph's size, a chip's floor, the Core's ratio, the shadow, the disabled alpha and the market's dim were all written where they were used, so a change to one measurement left the others behind; six rows had no touch floor written down; the shadow existed twice and differently; and the focal card — which has a component — was three hand-rolled copies, with the component itself dead code. The measurements now live in one table, the checklist lives in a test, and the focal card lives in one component. |
| 50 | The conformance pass: the requirement tracker closed out against plan.md and design.md, section by section, and the dead code read out of the whole tree. | **Done.** B-578…B-591. The answer was "the rules were written down and not run": the plan's state machine was a table the engine wrote around, so a closed plan could be put back on the stage; the plan state `reviewed` could never be reached; the mode lock-in, the day's effort, the device wait and the rank order each lived in two places; the quest states were spelled out in eight files; and fourteen exports were read by nothing. The tables are run, the copies are gone, and the dead-export audit is a test. |
| 51 | The truth pass: what the app says about itself — every row, every status, every value the user can read. | **Done.** B-592…B-597. The answer was "the screen's account of itself was written in the view": the three permission rows were read once, when the screen opened, so the user could grant the overlay in the system settings and come back to a row that still said "Not granted"; the Goals row squeezed the goals into a truncated line; and every value the screen showed was computed inside the markup, where nothing could ask about it. Two lies were behind the rows: the consent for the usage and the health signals outlived the permission it was based on, and the Awakening wrote the mode through two doors at once, so a refused mode change was thrown away. The values live in one pure module, the permissions are read again every time the app is in front of the user, the consent follows the device in both directions, and a refused write stays open and says why. |
| 52 | The voice pass: the number and the noun the System says, and the shape of the day it names. | **Done.** B-598…B-602. The answer was "the number and the noun were written in the same string": the Space said "one minutes left.", the Return said "1 days missed.", the interrupt said "1 floors are down.", the shut dungeon said "after 1 days in a row.", the reveal said "1 floors", the screen reader heard "1 minutes left", and the journal wrote "+1 keys". The same screen also wrote its numbers two ways — "two floors today." and "11 minutes left." — and a day with no dungeon was called floors while a sealed quest that had just fired was in the count. One rule now writes the number and the noun together, the day's line names floors and quests separately, and a scan of every source the user reads fails on a number in front of a plural noun. |
| 53 | The verbs pass: every action the store offers, asked whether it does what its name says, whether the screen can tell that it happened, and whether the world and the memory still agree afterwards. | **Done.** B-603…B-608. The answer was "the verbs mostly answered nothing": the user's override bent the day only when there was no model, so a configured model that failed left the user with the full day they had said they could not do; the memory filed a second answer the engine had refused; the close read the device before the engine agreed and the screen ran its ceremony for a day that had not closed; the quest screen celebrated a completion the engine refused and showed the price of a dodge that did not happen; and two verbs on the store's surface did nothing at all. The verbs answer now, the rules they act on live in one pure module, and the day bends first and always. |
| 54 | The numbers pass: every number the user reads, asked where it comes from and whether the noun beside it agrees. | **Done.** B-609…B-623. The answer was "not always": the quest window re-derived the payout and disagreed with the purse; the hero numeral could say "1 squats"; the Codex row was a bare number; the ceremony said "1 keys"; the Return screen showed a cost of nothing when a shield had held the loss; the Space named the streak two ways; the market's price was read apart from its unit; the Gate said "1 shards"; the memory wrote "planned 1 quests"; the planner's reason for the run said "1 days missed"; the goals row spelled its count two ways; three screens spelled their counts in words; the Return screen offered to close a day that was never opened; and the usage signals wrote their minutes by hand. One number now has one home, and the noun is written by the house rule. |
| 55 | The hydration and states pass: what the app knows before it opens, and what every screen says when it does not know. | **Done.** B-624…B-639. The answer was "the app opened on a world it had not read": the splash was held for the fonts and let go before the world came back, so every screen but the Space drew against the empty world — Nothing scheduled, an empty shelf, level 1, a zero tally — and then changed under the user eyes; the read had no deadline and could not tell a first run from a lost history; a world the app could not read was written over by the empty one; the planner settings held the whole app open and the Save was live before they were in; the day machinery marked missed days and armed the notices on a world that was not the user own; the first run painted the Space for one frame before it went to the Awakening; and the dock opened doors to screens that had nothing true to show. The app now opens on the world that is on the device, says what it cannot read, and can ask the device again. |
| 56 | The sealed-content pass: plan.md §6.5, §7.3, §7.4 and §14.3 read against the code that serves them — the interrupts, the hidden quests, the cards and the rules that fire them. | **Done.** B-640…B-648. The answer was "the rules were written down and not run": the cooldown after a decline was stored and read by nothing; one event could charge the day twice; a reveal of an interrupt charged the interrupt budget and put the interrupt back into the armed state; an interrupt whose quest ran out of time kept offering a choice; a rewrite took away the card the Space was about to ask; the System called every completion a floor; a contingency could point at something the engine cannot act on; the sealed content of a day that is over fired on the next day; and the moment the System spoke was written down nowhere. |
| 57 | The prompts pass: plan.md §15 read against every prompt the app sends — the frozen block, the three task prompts and the plan template. | **Done.** B-649…B-664. The answer was "the prompt and the code were reading two different worlds": the prompt taught verification methods the user had not shared, so the ordinary plan was refused for using one; the template taught no standalone quest, so a quest outside a dungeon copied from a floor belonged to a dungeon that does not exist; the template's dungeon had one floor; the sealed card had no slider bounds; the decline cooldown was a literal beside the rule that owns it. Seven rules the validator enforces were never taught, the three calls built the persona block three ways, and the review and the Awakening did not forbid prose. The frozen prompt now carries the modes, the states, the economy and the screens that §15 names, read out of the code's own tables. |
| 58 | The memory pass: plan.md §12 and §14.3–§14.4 read against the memory layer and the tool layer — what is written, where it is filed, what the model reads and what the world holds. | **Done.** B-665…B-677. The answer was "the brain wrote everything down and filed half of it wrong": the tool layer's cooldown meant "fired" where the world's meant "declined", so a spoken interrupt silenced the System for four hours; an empty section was told to be a missing one; a note was filed inside the last section of the file; the world and the mirror were written in one batch, so a failed mirror lost the days as well; the schedule promised the quiet hours and did not carry them; the core files pointed at a document that is not on the device; a full file cut the user's own goals to make room for an answer; the titles were dropped without a word; the stage kept listing the closed day's quests; a day was handed off twice; the journal built the same tool state eight times; and the gated tier named acts as calls the model never makes. |
| 59 | The architecture pass: the layers of the app, read against the imports the code actually makes. | **Done.** B-678…B-690. The answer was "the shape was right and nothing said so": the engine's rarity type was borrowed from the theme's colour map, so the game's vocabulary was typed by the presentation layer; the states were written out in four places, so a state the engine gained was read in three of them as a state the app did not have; the selectors imported the Core's shape from the component that draws it; the planner settings were typed by the module that calls out; the persona guides — which the memory layer seeds onto the device — lived in the AI layer; the worker wrote its minute-old copy over the app's world; and the world carried a flag that only the process could know. The layers are now a test: every source file is read on every run, an import that crosses a line the app did not allow fails, and the imports are checked for cycles. |
| 60 | The untrusted-text pass: the text the model writes, read against every place the app renders, files or reads it back. | **Done.** B-691…B-699. The answer was "the app trusted the model's text": an id was any string the model liked — five thousand characters, a line break, a slash — and the id is a key in the engine's tables and part of the path of every issue; a title with a line break in it became a second record in the user's own memory, written in the app's voice; the marks that are read but not seen went into the screens, the files and the prompt; a note that travelled into the next prompt could open a section of it; an answer the user typed over two lines became two answers; and a save written before the app cleaned its own text came back dirty. One sanitiser in the engine does the text, the ids have a shape, every issue leaves on one line, and the stored world is cleaned on the way in. |
| 61 | The model-shape pass: what the app asks the model for, read against what the app checks the answer against. | **Done.** B-699…B-703. The answer was "the app asked for one shape and checked another": the client had a single completion helper and it carried the plan's schema, so the weekly review and the Awakening were asked for a plan — and a provider that follows the schema answers in the shape it was given, so both calls failed on every such provider. The bounds of the review's free text never left the app, the model was never told that an empty answer is refused, the shapes carried two keywords a provider may refuse, and the review's answer was handed on untyped and cast at the far end. Four shapes now, each built from the schema that checks it. |
| 63 | The token-budget pass: plan.md §14.3 and §16.2 read against what the calls actually cost — the request the app sends, the ledger it keeps and the bill it never showed. | **Done.** B-720…B-732. The answer was "the promise was written down and nothing kept it": nothing counted what a night cost, nothing stopped a prompt that grew with the world — more sets, more reading, more codex every month — and the two-day answer taught its shape twice. The retry paid for the whole world again to fix a plan that had nothing to do with it. The first call of a night was refused by the budget's own ceiling, because the ceiling was a guess and the estimate did not count the answer. A provider that reports no usage was free for ever, the night that ran in the background cost nothing against the budget, the worker's notes were written on a stale world and thrown away, and the distillation's spend was never written down. The budget is code's now, the ledger is the world's own, the prompt is bounded, and Settings shows what the calls have cost. |
| 62 | The record-of-the-user pass: what the app knows about the user, who owns it, and what leaves the phone. | **Done.** B-704…B-714. The answer was "the app had a picture of the user and the user could not see it": the model's lines and the user's own words were written into the same fields, so a rewritten letter left a picture of the person the user used to be, the model overwrote a baseline the user had typed, and the Goals sheet offered the merged list as the user's own. Nothing the System wrote was visible or removable. The prompt carried the whole profile object, the bookkeeping included, and the weekly review was handed every file the app had, whole — the raw archive of forty kilobytes included. An answer filed to a file the app rewrites was wiped by the next write, and the prompt never taught the kinds the filing depended on. The user's words and the System's reading are two things now; the record is a row and a sheet; the profile that leaves the phone is the profile the model reads; and the review reads ten files and stops when its room is gone. |
| Build 1 | The build the owner installs: the debug APK, the release APK, and what each one is. | **Done.** B-733…B-735. The answer was "the two builds were one app, and the default was the wrong one": the debug and the release shared one application id, so a workshop build could replace the app the owner lives in and write over the days it had lived; the workflow handed out the debug APK by default, which carries no JavaScript and sits on the splash screen without Metro; and the docs told the owner to run a command that could not work. The debug build is now an Expo development build with its own id and its own name, the release APK is the default, and the two sit on the phone side by side. |

**Pass 61 is the model-shape pass.** The last twenty-two passes read the
contract, the claims, the gate, the brain, the bridge, the scope of the rules,
the core verb, the paths between the screens, the words, the names, the ship
checklist, the tracker, the app's own account of itself, the System's own
voice, the verbs, the numbers, what the app knows before it opens, the content
that arrives on its own, the texts the app sends, the memory itself, the shape
of the app and the text the model writes. This one read **the shape the model
is asked for**.

The app makes three calls to the model: the night writes the plan, the week
writes the review, and the letter writes the profile. All three went out
through one helper, and the helper carried the plan's JSON schema. So a
provider that takes structured output seriously answered the weekly review
with dungeons and quests, and answered the distillation with a dungeon too.
Neither fitted the shape the app checks it against: the review failed on
every such provider, and the Awakening never distilled the letter the user
wrote. The app asked for one shape and checked another.

Three smaller things came out of the same reading. The bounds of the
review's free text — a summary at most 1,200 characters, a pattern at most
400 — never left the app: the shape was built from the input side of the
schema, and the input side of a field with a bound on it is a plain string.
The model was never told that an empty answer is refused, though the schema
refuses one. And every shape carried `$schema` and `default`, two keywords
that are not part of the subset the common structured-output modes accept; a
provider that validates the schema would have refused the whole call before
the model was ever asked.

The shapes now live in one place and each is built from the schema that
checks its answer, so the shape the provider is given and the shape the app
accepts cannot drift apart. The plan's shape comes from the input side of its
schema — it has a field the model may leave out — and the review's from the
output side, which is where the bounds live. The keywords a provider may
refuse are dropped on the way out, and a field that is *named* `default` is
not the keyword and stays. The rule that refuses an empty answer is in the
prompts as well as in the schemas, and the three prompts now name the same
fields their schemas name, so a prompt and a schema cannot drift apart
without a test saying so. The review's answer is handed on as the type the
engine reads, with no cast in between: the compiler says so now, and it would
say so if the schema and the type ever parted.

**Pass 62 is the record-of-the-user pass.** The last twenty-three
passes read the contract, the claims, the gate, the brain, the bridge, the
scope of the rules, the core verb, the paths between the screens, the words,
the names, the ship checklist, the tracker, the app's own account of itself,
the System's own voice, the verbs, the numbers, what the app knows before it
opens, the content that arrives on its own, the texts the app sends, the
memory itself, the shape of the app, the text the model writes and the shape
the model is asked for. This one read **the app's own record of the user**:
what the app knows, who wrote it, whether the user can see it, and what of it
leaves the phone.

The app keeps a picture of the user, and it was kept badly. The model's lines
and the user's own words went into the same fields, so nobody could say whose
words they were: the Goals sheet offered the merged list as the user's own,
the model replaced a baseline the user had typed with its paraphrase of it,
and a letter rewritten every few months left a picture of the person the user
used to be with nothing on the screen to say so. The picture itself was
invisible. The constraints, what works, what fails, what to avoid, the
observations and the needs map were on the device and nowhere else: a record
the user could not read and could not correct.

The other half was what left the phone. The nightly prompt was handed the
world's own profile object — the id, the timestamps, the flags, the mode and
the persona, every night. The weekly review was handed every file the app had,
whole: the raw archive of forty kilobytes, the codex, the lore, the whole
event log. And an answer the user gave to a question card could be filed into
a file the app rewrites from the world, so it was read once by the planner and
then wiped by the next write — while the prompt never taught the kinds the
filing depended on, so the filing never fired in the first place.

The user's words and the System's reading are two things now. The profile
holds what the user said; the reading holds what the model read out of the
letter and carries the letter it was made from, so a reading of a letter the
user has replaced is marked as old instead of pretending to be current. The
model fills in only what the user left empty. The record is a row on the
Settings screen and a sheet behind it, with every line the model wrote and a
button that takes it back — and the needs map shown as what it is, a guess
with its weight and its confidence. The profile that leaves the phone is the
profile the model reads, and the review reads ten files in the order they
matter and stops when its room is gone. A file that does not fit says it was
cut.

**Pass 60 is the untrusted-text pass.** The last twenty-one passes read the
contract, the claims, the gate, the brain, the bridge, the scope of the rules,
the core verb, the paths between the screens, the words, the names, the ship
checklist, the tracker, the app's own account of itself, the System's own
voice, the verbs, the numbers, what the app knows before it opens, the content
that arrives on its own, the texts the app sends, the memory itself and the
shape of the app. This one read **the text the model writes**: every place the
app renders it, files it or reads it back.

The app trusts the model's text everywhere. It renders it on the screen, files
it in the memory, and hands it to the next prompt — and nothing in between
looked at the characters themselves. The copy rules checked the words, the caps
and the exclamation marks; the shape rules checked the lengths. The line
breaks and the invisible marks were in neither list.

The worst of it was the memory. The files are line-based — one line is one
record, and the search index reads them a line at a time — and a quest title
with a line break in it was written as it was. So "- 2026-01-01: dropped
everything" became a record of its own in `user/identity.md`, in the app's
voice, and the planner read it back as a fact about the user. The answer the
user typed over two lines became two answers, the second one with no topic.
The rule was the same in every place, and now it is in one place: a sanitiser
in the engine that puts a piece of text on one line, takes out the marks that
are read but not seen, and collapses the runs of whitespace. The digest puts
the words it carries through it, every record builder in the journal does the
same, and the file layer cleans whatever is written into it — so the rule
holds even for the line the model writes through the tool layer.

The ids were the other half. An id was any string the model liked: five
thousand characters, a line break, a slash, a space. The id is a key in the
quest runtimes, the question queue, the rules that fired and the shelf, and it
is part of the path of every issue the validator reports. That path is read by
the model on the next night, so an id with a line break in it could open a
section of the prompt the app never wrote. The id has a shape now — short, and
made of a plain alphabet — and a bad id is refused rather than renamed,
because every id is named in about a dozen places and one renamed id is one
broken reference. The prompt teaches the rule, so the model is not left to
guess it. The app's own renames — the fallback, the day-scoped copy, the
reroll — stay inside the bound, so a renamed plan still passes the validator
the next time it is checked.

Two smaller things fell out of the same reading. Every issue the validator
reports leaves on one line, because the issues become the notes the next night
is given, and a note with a heading opened a section of the prompt the model
was never given. And a save written before the app cleaned its own text came
back dirty: the repair knew about the fields a newer version added and
nothing about the text those fields carry, so a stored plan and a stored
digest are now cleaned on the way in.

**Pass 59 is the architecture pass.** The last twenty passes read the
contract, the claims, the gate, the brain, the bridge, the scope of the rules,
the core verb, the paths between the screens, the words, the names, the ship
checklist, the tracker, the app's own account of itself, the System's own
voice, the verbs, the numbers, what the app knows before it opens, the content
that arrives on its own, the texts the app sends and the memory itself. This
one read **the shape of the app**: the layers, and what each one is allowed to
reach for.

The shape was right. The engine was pure and testable, the theme drew what the
engine knew, the domain decided what a screen showed, the memory filed it, the
AI planned it and the screens sat on top. But nothing said so, so the rule was
kept by memory, and a new import could cross any line and be found in review
or never. The layers are now written down in a test: every source file is read
on every run, an import that crosses a line the app did not allow fails, the
engine is checked to be free of everything around it, and the imports are
checked for cycles. Each of the three checks was verified against a deliberate
crossing, so the test is known to bite.

Writing the rule down found where the code had already crossed it. The
engine's `Rarity` type was not written by the engine: it was `keyof typeof
rarityColors`, the theme's colour map, re-exported through the engine. The
game's vocabulary was typed by the presentation layer, and the tiers were a
list written out by hand in the type alone. The tiers are the engine's now and
the theme has to paint every one of them — the compiler says so if a tier is
added and not drawn.

The same thing had happened to the states. The lists of the day, the quest,
the dungeon, the plan and the interrupt states — and the day types, the
overrides, the phases, the modes, the personas and the rarities — were written
out in four places: the types, the stored-day reader, the stored-plan reader
and the world checker. A state the engine gained was read in three of those
places as a state the app did not have: a day written by a newer build was
repaired into the wrong state. The lists are values in `src/engine/types.ts`
now, the types are derived from them, and one test compares the lists with the
tables of transitions, so a word cannot fall behind in one place.

Three modules reached across a line for a type. The selectors — the rules of
what a screen shows — imported the Core's state type from the component that
draws the Core, so the rules of a screen depended on the drawing of the Core.
The planner settings — the endpoint, the model, the key — were typed by the AI
client, so the module that says what the Settings screen shows had to reach
into the model layer for the very thing it was about. And the persona guides
lived in the AI layer, while the memory layer seeds the same guides onto the
device as core files: the files the model reads on the device depended on the
module that calls the model. Each one is now named by the layer that owns it —
the theme names the Core's looks, the domain declares the settings, the engine
holds the guides, and the AI module keeps one job: turning a guide into the
block that goes into a prompt.

Two findings were about ownership rather than about type. The background worker
read the world and, when the auto-run time had not come, saved the same copy
back — putting a minute-old world over whatever the app had written in the
meantime, and throwing away a quest the user had cleared in that minute. The
worker writes only when it has something to say, and the days the user was away
are marked on the world that is on the device when the write happens. The app
owns the file; the worker is a guest in it.

And the world carried a flag that only the process could know. "A planning call
is in flight" was written into the user's history, so every planning call
rewrote the saved file twice to say that the app was busy, and a world saved
mid-call came back saying the app was still planning. The flag belongs to the
app, so it lives in the store's counter and the Space reads it as an argument.
A world saved before this still carries the field, and it is dropped on the way
in.

**Pass 58 is the memory pass.** The last nineteen passes read the contract,
the claims, the gate, the brain, the bridge, the scope of the rules, the
core verb, the paths between the screens, the words, the names, the ship
checklist, the tracker, the app's own account of itself, the System's own
voice, the verbs, the numbers, what the app knows before it opens, the
content that arrives on its own and the texts the app sends. This one read
**the memory itself**: the files on the device, the tool layer the model
calls, the journal that writes, and the store that keeps it.

The brain is the part of the app the user cannot see, so it is the part
that rots quietly. plan.md §12 says the memory is a folder of files with
budgets, section reads and patch writes; §14.3 gives the day a ledger; and
§14.4 gives the model three tiers of permission. The findings were all of
one kind: the rules were written down and not kept.

The tool layer kept a cooldown of its own. It handed one out every time it
fired an interrupt, using the number the plan owns for a declined one — a
decline means the user said no, and a fire means the System spoke. An
interrupt that had merely spoken silenced the System for four hours, which
is the exact opposite of what the user asked for. The world already held
the decline cooldown, and the tool layer was asked to read it. What the run
remembers now is what it has already fired, so one interrupt cannot be
spoken twice out of one budget.

A section read had one answer for two questions. The seeded profile has
eight sections and no content in them, and a read of `goals` was told "No
section 'goals'", so the model was told a file had no sections when every
section was there and empty — and a model that believes that writes a
second copy of the heading. The reader says which one it is now.

A note was filed past the last section of its file. A note appended to the
end of a body lands inside the last section, so a note about the user's
goals ended up under the schedule of their day, where a section read cannot
find it. The note goes into the section it is given, or into the first
section when none is named.

The world and the memory files were written in one call. The world is the
truth and the memory is its mirror, so a mirror the device would not take
cost the user the days they cleared: one failed write lost the history as
well. The world goes down first now, and the mirror follows.

The files said things they did not do. `ops/schedule.md` says it holds the
quiet hours and did not; the frozen core file pointed at `docs/plan.md` — a
document in the repository and not a page the model can open — and the
persona files carried a paraphrase of the persona guides, so the file on
the device and the prompt the model read were two different rules. The core
files are written out of the code that owns them now.

The worst of the pass was the writer that cut the user's own words. The
goals, the constraints, what works, what fails and what to avoid are the
user's, not the app's, and when the profile file was full the writer cut
the list to twenty lines and then to five to make room for the new one —
and cut the answer too when it did not fit. The list is the record and the
record is never truncated: the room comes from the section that grows
without a bound, and an answer that does not fit its file goes to the file
that exists to hold answers. The titles were dropped the same way, through
a patch whose result was never read, so a full file kept the old titles and
lost the new ones without saying so.

The stage kept listing the closed day's quests, because it was only written
when there was a plan to write, and the planner read yesterday as the day
ahead. A handoff was written for a day that already had a plan, so the next
run read a story with a chapter in it twice. Eight functions in the journal
built the same five lines of tool state. And the frozen prompt's contract
listed the gated acts as calls the model could make, when the app issues
them from the sealed content the model writes into the plan — the prompt
says how it happens now, so a model reading the contract does not reach for
a call the app does not take.

**Pass 57 is the prompts pass.** The last eighteen passes read the contract,
the claims, the gate, the brain, the bridge, the scope of the rules, the core
verb, the paths between the screens, the words, the names, the ship
checklist, the tracker, the app's own account of itself, the System's own
voice, the verbs, the numbers, what the app knows before it opens and the
content that arrives on its own. This one read **the texts the app sends**:
the frozen block, the three task prompts, and the template inside the
nightly one.

The prompts are the product. plan.md §15 says the system prompt is the
core asset and that the nightly planning prompt is the single most important
text in the project — and the drift was in exactly the places that matter
most. The prompt taught three verification methods, and the validator refuses
two of them unless the user has shared the signal. Both signals are closed
until the device says otherwise, so the ordinary plan — any plan that
verified a quest with the phone's own reading of the day — was refused
before it was read. The prompt now teaches the methods that are open and
names the signal that is closed, so the model reads it as a fact about the
user and not as a shape it got wrong.

The template taught the shape of a floor and nothing else, so a quest
outside a dungeon had to guess what to leave out, and the guess was the
floor id: a standalone quest that belongs to a dungeon that does not exist.
The template's dungeon held one floor, where the code wants two to five. The
sealed card had no slider bounds, and a sealed slider with no bounds opens a
sheet with nothing to drag. The decline cooldown was a literal in the
template, beside the rule that owns the number. The template is now a shape
the validator accepts, and it is read as JSON in the tests, so it cannot
drift back.

Seven rules the validator refuses a plan over were never taught at all: the
ids of the day are each their own, a wake trigger waits for its moment, a
contingency effect fits the content it points at, a target in minutes fits
inside its timer, a window opens and shuts at different times, a sealed
question is one of the day's cards, and the day carries one dungeon and at
most four quests outside it. The rest was the same kind of finding, one
layer out: no rest cadence, no quiet hours, no mode target, no rank rule, no
market bounds — and the market bounds were not teachable, because they were
literals inside the validator.

The three calls built the persona block three ways. The planner sent the
voice, the rules and the examples; the Awakening sent the voice and the
rules; the weekly review sent the voice alone. So the review wrote patterns
without the rules that keep a persona from attacking the person, and the
Awakening had never seen an example of the voice it was writing in. One
builder writes the block now, and one function puts it behind the frozen
prompt — behind it, because the persona can change and the frozen block has
to stay the same on every call for the provider to cache it. And the review
and the Awakening did not forbid prose, so a paragraph of it failed the
parse; for the Awakening that meant the letter was never distilled.

The frozen prompt itself carried the day's script and one line about the
states. plan.md §15 asks it for six things, and it now carries them: the
modes, the states, the frozen economy, the UI primitives and the safety
floor, with the tool contract written out of the code. The state lists are
read out of the transition tables and the word lists the engine owns, so a
state the app gains is a state the prompt names.

**Pass 56 is the sealed-content pass.** The last seventeen passes read the
contract, the claims, the gate, the brain, the bridge, the scope of the
rules, the core verb, the paths between the screens, the words, the names,
the ship checklist, the tracker, the app own account of itself, the System
own voice, the verbs, the numbers and what the app knows before it opens.
This one read **the content that arrives on its own**: the sealed events,
the rules that fire them, the interrupts that cut into another app and the
cards that wait in the queue.

The rules were written down. plan.md §7.3 says the code caps the
interrupts, holds the quiet hours and applies a cooldown after a decline —
and the cooldown was the one that was not run. The number was stored on the
interrupt the user had said no to, and nothing in the engine ever looked at
it: only the market and the tool layer knew it was there. The System kept
speaking while the user was still saying no.

The accounting of the day had two answers to the same question. The rule
path decided whether an event had already been delivered from a set that
lived for one call, while the world held the record of what it knew. The two
disagreed, so an interrupt that had fired on its own schedule was charged
against the day again when a rule pointed at it later. And a rule that only
revealed an interrupt — the content appears, the System does not speak — was
charged to the interrupt budget anyway and put the interrupt back into the
armed state, so the same moment could speak a second time and pay for itself
twice. The three effects are three paths now, each event is charged once,
and the world is the only witness.

The interrupt and its quest were two records with two lifetimes. The takeover
kept offering Accept and Decline for an interrupt whose quest had already
run out of time, and the taps did nothing at all. A choice that cannot be
taken is a door that does not open: the expiry of a quest now closes the
interrupt that brought it, and the takeover says "Too late for that one."

The rest was the same kind of finding, one layer out. A rewrite silently
took away the card the Space was about to ask — the code said it was not
allowed to, and did exactly that, because the queue holds the day's own
cards and the sealed ones and only the sealed ones were kept. The System
called every completion a floor, so a day with a dungeon and a quest of its
own had its quests called floors. A contingency could point at a quest or at
a card of the day: the validator accepted it, the engine looked among the
sealed events, found nothing and dropped the rule — a rule that looks
complete and does nothing. The sealed content of a day that was never closed
cut into the next day, because the window is a time of day and yesterday's
13:00 window was open again today. And the moment the System spoke was
written down nowhere: the day closed with no record that an interrupt had
fired, so the planner could not read what the day actually looked like —
and the memory is what makes "you have been idle for 47 minutes" land.

**Pass 55 is the hydration and states pass.** The last sixteen passes read
the contract, the claims, the gate, the brain, the bridge, the scope of the
rules, the core verb, the paths between the screens, the words, the names,
the ship checklist, the tracker, the app own account of itself, the System
own voice, the verbs and the numbers. This one read **what the app knows
before it opens**: the read of the world, the state of every screen before
the world is there, and what the app says when it does not know.

The app opened on a world it had not read.

The splash screen was held until the fonts were loaded and was let go the
moment they were. The world was read at the same time, in the background,
and the first screen was drawn before it came back. The store started with
an empty world, and only the Space and the Settings screen ever asked
whether it had been replaced. Every other screen drew against the empty
one: Nothing scheduled, an empty shelf, nothing collected, level 1, a zero
tally. A moment later the real world arrived and the screens changed under
the user eyes. An action taken in that window was made against the empty
world and thrown away when the real one landed — a pull from the Gate that
cost no key.

The read itself was one bare await. A storage implementation that never
answered held the app on the splash for ever, and every failure of the read
looked the same from the outside, so the app could not tell a first run from
a lost history. Worse: a world the app could not read was written over by
the empty one. The debounced save and the background flush both wrote
whatever was in memory, and in memory was nothing.

The rest of the pass was the same kind of finding, one layer out. The
planner settings live in the keystore, which is slower than the ordinary
store and is not needed to open the app, and they were read in the same
all — so a slow keystore held the whole app open. The Settings screen then
offered a Save while its fields still held the defaults, which would have
written an empty key over a real one. The day machinery — the missed days,
the notices, the planning call — ran as soon as the read ended, and so it
ran on a world that was not the user own. The Space said Nothing scheduled
when it simply could not see the day. The storage row said Saving while
nothing was being written down. The first run painted the Space for one
frame before the effect moved the user to the Awakening. And the dock led to
the Vault, the Codex and You, which showed an empty shelf, an empty
collection and a level of one.

The app now opens on the world that is on the device. The store tells the
layout when the world has been read, and the layout holds the splash until
it has. The read is bounded, and its outcome is named: a first run, a
broken file, a device that would not answer and a read that did not come
back are four different things, and the last two are never written over. A
write before the world has been read is refused, and the actions that report
success ask the commit whether the world was written — so an action cannot
say it did something it did not do. When the world is not there the Space
says so, the dock is not drawn, and the one action is to ask the device
again.

Two smaller truths came out of it. The first run is a redirect and not an
effect, so the Space is never painted on the morning the user has never seen
the app — and a world the app could not read is not a first run, because the
app knows nothing about the user and the Awakening would ask them to say it
all again. And the planner settings in memory are now the settings on the
device: a refused write puts the old ones back, because an app that keeps
talking to an endpoint that will not be there after a restart is worse than
an app that says the write failed.

**Pass 54 is the numbers pass.** The last fifteen passes read the contract,
the claims, the gate, the brain, the bridge, the scope of the rules, the core
verb, the paths between the screens, the words, the names, the ship
checklist, the tracker, the app's account of itself, the System's own voice
and the verbs. This one read **the numbers**: every number the user reads,
asked where it comes from and whether the noun beside it agrees.

Most of them came from the right place. The world holds the purse, the day,
the streak and the collection, and the screens read them. But the places
where a number was written rather than read had drifted.

The quest window kept its own copy of the payment rules, and the copy had
already lost the roll: a critical roll on a 40 xp quest said "40 xp" on the
quest window and "90 xp" in the ceremony. The purse is the record, so the
record is what the window shows now — `questPayout` lives in the engine and
both the window and the day's tally ask it.

The hero numeral could say "1 squats". The plan writes the unit and the
number, and the app read the pair as two strings; the app knows how many
there are, so the app puts the unit back into the number. A unit the app
does not know is left exactly as it was written: a wrong guess about a word
is worse than a word the user has read before.

The rest were smaller and of the same kind. The Codex row was a bare number
("3 collected"). The ceremony said "1 keys". The Gate said "1 shards". The
memory wrote "planned 1 quests". The planner's reason for the run said "1
days missed", and the line reached the model that writes the next day. The
Space named the streak "3 in a row" while its own long-press said "3 days in
a row". The Settings row spelled its count two ways — "One goal" for one and
"3 goals" for three — and the plan-length choice, the market's receipts and
the System's own line for one floor still spelled their counts in words.
The voice pass's scan had not seen any of them, because it reads template
literals and a view writes its text the other way round, as two pieces of
markup.

Two of the findings were not about a noun at all. The Return screen showed
"0 xp lost" and "0 gold lost" when a shield had held the loss — a numeral
that carries no information, in the colour that means a loss. And the same
screen offered to close a day that was never opened, because it decided from
the missed days instead of from the days that are open: a user who closed
their last day and was then away came back to a ceremony for a day that did
not exist.

And a screen reader heard the numbers apart from their units. The numeral
was a figure and a word in two elements, so they were read as two things,
and the market's price was a figure and a glyph that says nothing to the
ear. The numeral is one accessible element now — "120 gold" — and so is the
price.

**Pass 53 is the verbs pass.** The last fourteen passes read the
contract, the claims, the gate, the brain, the bridge, the scope of the
rules, the core verb, the paths between the screens, the words, the names,
the ship checklist, the tracker, the app's account of itself and the
System's own voice. This one read **the verbs**: every action the store
offers, asked three questions — does it do what its name says, can the
screen tell that it happened, and do the world and the memory still agree
afterwards.

The verbs mostly answered nothing.

The user said "Sick" and the day stayed the same size. The code scaled the
day down itself — but only on the branch where no model was configured. With
a model in place the day bent only if the model answered: a refused wake
budget, a failed call, or an answer that did not fit left the user with the
full day they had just said they could not do. A rewrite has no fallback
(plan.md §6.3b), so the promise the engine's own comment made — "a user who
says they are sick and is answered with a full day has not been answered" —
was kept only in the one case where it did not matter.

The world kept one answer to a card and the memory kept two. The engine
refuses a second answer — the card was asked once and the answer that counts
has been given — but the store filed the answer into the memory file on
every call, refused or not. The planner reads the memory, so the next day
was written from a user who had answered the same question twice.

The Complete Day button read the usage and the health digest before the
engine was asked to close the day. A close that could not happen — the day
was already closed, or it was a day that was never opened — still went out
to the device and collected what the user had agreed to share, for a day
that was not closing. And the action answered nothing, so the screen ran its
whole ceremony for a day that had not closed.

The quest screen tapped "Done" and showed "Quest complete" with the reward
the quest had paid, whether or not the engine had completed it. The dodge
was the same: "Dodged." with the price of the dodge, for a dodge that never
happened. The accept was the same, with a haptic for a quest that was not
taken on. A screen that cannot tell whether the world changed will celebrate
a world that did not.

And two verbs on the store's surface did nothing at all. `activatePlan`
would have put a day on the stage without any of the guards the rest of the
app asks; `setMemory` was one line away from a screen that broke the
memory's budgets.

The fixes are one idea each: the verbs answer, the rules they act on live
in one pure module where a test can hold them, the user's word bends the
day first and always — the code floor is not an AI wake, so it costs the day
none of its wakes — and the memory is filed from the world rather than from
the tap.

**Pass 52 is the voice pass.** The last thirteen passes read the contract,
the claims, the gate, the brain, the bridge, the scope of the rules, the
core verb, the paths between the screens, the words, the names, the ship
checklist, the tracker and the app's account of itself. This one read **the
System's own voice**: every number it says and the noun it puts next to it.

The System says a number and a noun, and the noun has to agree with the
number. It did not. A quest with one minute left on the clock put "one
minutes left." on the Space; one missed day put "1 days missed." on the
Return; a condition that counted one floor put "1 floors are down." in the
interrupt; the shut dungeon said "The dungeon opens after 1 days in a row.";
the Plan reveal said "1 floors"; the screen reader heard "Quest in progress,
1 minutes left"; and the journal wrote "+1 keys" and "used the two-minute
version 1 time(s)". Every one of those lines says two things at once, and
both of them are wrong.

The cause was the same in every case: the number and the noun were written
in the same string, so nothing held them together. One rule now does —
`countNoun`, `pluralNoun` and `verbFor` in `src/engine/copy.ts`, the module
that already holds the house style of every string — and a scan of every
source the user reads fails on the shape of the bug: a number in front of a
plural noun.

The same screen also wrote its numbers two ways. One helper spelled zero
through five and wrote digits from six, so the Space said "two floors
today." and then "11 minutes left.": the same kind of fact in two styles,
and the style changed while the countdown ran. The design is two ways on
the same line — §11 and §15.6 spell their examples out, §16.4 and §15.4
write theirs in figures — so the app picked one and kept it. Figures: a
figure never changes style, the app's other numbers are already figures,
and the two quotes in figures are the ones about the System's own line.

And the day's line called every day floors. A day with no dungeon has
quests and not floors, and a sealed quest that had just fired was in the
count even though design.md §15.2 says a sealed quest is not shown until it
fires. `dayShapeLine` names the day as the plan wrote it: "3 floors and 1
quest today.", "2 floors today.", "1 quest today."

Two smaller truths fell out of the same pass. The Space's one quiet extra
was the override in three of its five states and the streak in the other
two, so the rule the comment stated was not in the code; and `SpaceView`
carried an `awaitingReveal` field that every branch returned and no screen
ever read.

**Pass 51 is the truth pass.** The last twelve passes read the contract, the
claims, the gate, the brain, the bridge, the scope of the rules, the core
verb, the paths between the screens, the words, the names, the ship
checklist and the tracker. This one read **the app's account of itself**:
every row, every status and every value the user can read, and asked
whether each one is true.

The Settings screen is where the app talks about itself, and it was the
place with the most to say. The three permission rows — the interrupt
overlay, the battery exemption and the exact alarms — were read once, when
the screen opened, and never again. They are granted in the system
settings, and the user is in there while the app is in the background, so
the row was holding an answer the user had since changed. Worse, the tap
could never make the row true: the refresh behind it ran while the system
settings was still in front of the app, so it read the state before the
user had acted. Now one hook, `useAppForeground`, is the way to be told the
app is in front again, and everything the device answers is read again
there.

The Goals row joined the goals with commas inside a value that is
truncated to one line, so the row claimed to show the goals and showed a
fragment. It carries the count now — "None", "One goal", "Two goals" — and
the user's own words are in the sheet behind it, one per line, as the sheet
says.

And every value the screen showed was computed inside the markup, where
nothing could ask about it. `src/domain/settings.ts` writes what the
screen shows; the screen draws it; `tests/settings.test.ts` asks the module
the questions the row must answer.

Two of the rows were not just stale — they were lies. The Usage Access and
the Health Connect switches were turned on by the app and never turned off:
the user could revoke the permission in the system settings and the app went
on reading the signal and keeping the numbers it had collected. The consent
was a promise the app made to itself; the permission was a fact the device
could take back, and nothing connected the two. Now one engine function,
`applySignalGrants`, is the only thing that writes those two flags: a grant
turns a signal on unless the user opted out of it here, and a revocation
turns it off and drops the facts that went with the consent.

And the Awakening asked for a mode and then set it twice — once through the
locked action, which refuses a change the lock-in forbids, and once through
the profile patch, which does not refuse anything. The plain door was called
after the locked one, so it won, and the world could hold a mode the user
never chose. The mode is set once now, through the locked action, and a
refusal keeps the Awakening on the mode scene and says why under the
choices, the same way the Settings sheet does.

**Pass 50 is the conformance pass.** The last eleven passes read the
contract, the claims, the gate, the brain, the bridge, the scope of the
rules, the core verb, the paths between the screens, the words, the names
and the ship checklist. This one read the **requirement tracker itself**:
every section of `docs/plan.md` and `docs/design.md`, closed out against the
code, and then the whole tree read for anything that was written and never
read.

The tracker was honest, and the answer was still "not entirely". The plan
has a state machine — `drafting → validated → active → amended → closed →
reviewed` — and the day and the quest had theirs. The engine asked the
day's and the quest's and wrote the plan's by hand in three places, so the
table was a document and a closed plan could be put back on the stage. The
plan's `reviewed` state was in the type, in the table and in plan.md
§14.2, and nothing ever reached it: the weekly review read the week's days
and left their plans closed for ever. Now the engine asks the table, and
the review names the days it looked at so the engine can move those plans
through it.

Then the tree. Fourteen exports were read by nothing: a component no
screen used, a constant the code spelled out beside itself, five aliases
of things that already had a name, two writers the review had replaced, a
wrapper around a rule the journal already ran, and a reset of the whole
world that was on no screen and that plan.md §16.4 and design.md §15.14 do
not ask for. Four rules had two homes — the mode lock-in, the day's effort,
the device wait and the rank order — and the quest states were spelled out
in eight files as `completed || partial` and `accepted || in-progress`. All
of it is gone, the engine's own helpers carry the quest states now, and
`tests/conformance.test.ts` reads every source on every run and names
anything exported that nothing reads. A copy that comes back is a failing
test rather than a drift nobody notices.

Two smaller truths fell out of the same sweep. The Settings screen's
overlay row promised a permission the app could not hold and led to a
settings screen the app is not on; it now reads the bridge and says "Not in
this build". And two rows of plan.md §14.2 — the user's state and the
System's own mode — were types with no reader, so the types are gone and
the comment says where those states actually live: the signals the phone
reads, and the facts the System is made of.

**Pass 49 is the pre-ship sweep.** The last ten passes read the contract, the
claims, the gate, the brain, the bridge, the scope of the rules, the core
verb, the paths between the screens, the words and the names. This one read
the **ship checklist**: design.md §21, the twelve questions every screen is
asked before the app goes out.

Nothing was asking them. A border, a radius written by hand, a second
accent or a primary action that scrolls away are in the code and not on the
screen, so they are the kind of fault a document cannot catch and a test
can. `tests/preShip.test.ts` now reads every screen and every component and
asks the questions a source can answer: the radius scale, the touch floor,
the metrics and the alphas that come from the table, one accent per screen,
clay only where something is lost, one primary action, the primary action
out of the scrolling body, one focal card, no spring numbers outside the
theme, the ambient layers that pause when the user cannot see them, and the
moment that stays under two and a half seconds. The questions a thumb has to
answer — the emptiness, the focal point on the glass, the sixty frames a
second — are still the phone's job.

The sweep underneath it found the measurements had twenty-four homes. A row's
height, a glyph's size, a chip's floor, the Core's 38% ratio, the shadow on
the sheet and the dock, the disabled alpha and the market's dim were all
written where they were used, so a change to one of them left the rest
behind. `src/theme/tokens.ts` is now the one home for every measurement the
app draws: twenty-five new entries, the two shadows and the five named
alphas. Six rows had no touch floor written down and now say
`minHeight: sizes.touchMin`. The shadow stays two shadows — one token for
both would have changed the dock's shadow on a phone nobody has looked at,
so the table holds the sheet's and the dock's separately and each keeps the
look it had.

And the focal card had a component that no screen used. The Space's title
card, the Gate's reveal card and the Vault's key card each wrote the same
bone-and-`r-xl` card by hand; the three now draw `<ShapeCard focal>` and
keep only what is theirs.

**Pass 48 is the terminology pass.** The last nine passes read the contract,
the claims, the gate, the brain, the bridge, the scope of the rules, the core
verb, the paths between the screens and the words themselves. This one read
the **names**: the vocabulary the app, the engine and the prompt use, against
the glossary in plan.md §24 and the line in design.md §21.8 that asks for
"consistent terms, matching the concept doc glossary: day, plan, dungeon,
floor, quest, Gate, key, codex, relic".

The drift was one word, and it ran through everything. The glossary says a
dungeon is "a themed chain of quests with floors and a boss floor", and the
app had taken the description for the name: a day whose dungeon collapsed
said "The chain broke here.", and a floor shut for its window said "The
chain opens at 06:00.". The engine had the same word in its own names —
`chainBroken`, `chainWaitReason`, `chainGateLine` — the validator answered
with "The chain shuts at 12:00, before the floor due at 21:00", and the
prompt taught the model that the thing it writes into `dungeons` is called
"the chain". So the model wrote one word and the screen showed another, and
the glossary was a third.

Everything now says dungeon: the screen, the line that explains a shut
floor, the engine, the validator, the schema and the prompt. The frozen
prompt keeps the one sentence that defines the word — "Dungeons: themed
chains of quests with floors" — because that is the glossary's own sentence
and it is where the model learns what the thing is.

The rename had a tail. The market effect that unlocks a new chain was
`unlock-chain` with a `chainId`, and it is written to the device with the
rest of the shelf, so the migration renames the effect and its id on the way
in — a world saved under the old name comes back holding a shape the code
can read.

And the old word cannot come back. `tests/terminology.test.ts` reads every
source in `app/`, `src/` and `tests/` and fails on it, reads the prompt and
the screen line to check that the model's word and the user's word agree,
and reads every string the app shows to keep the Gate and the Codex written
as the names they are.

**Pass 47 is the copy pass.** The last eight passes read the contract, the
claims, the gate, the brain, the bridge, the scope of the rules, the core
verb and the paths between the screens. This one read the **words**: every
string the app shows, the ones the model writes and the ones the app writes
itself, against design.md §16.

The model's copy was barely checked. The validator looked at the capitals
and the word count of `quest.title`, `quest.objective` and `plan.focus` —
three fields — and even those were warnings, so a plan that shouted was
allowed through and shouted on the screen. The reply lines the System says
after every quest, the System lines of the sealed events, the question
prompts, the Gate items, the shelf, the two-minute titles and the chain
names were never looked at by anything. And the rules could only say no:
there was no way to put a copy back, so the choice was between shipping the
words as the model wrote them and throwing the whole day away over a full
stop.

The rules now live in one place and walk every string the user can read
once. A string that is checked is a string that is repaired, so the two
cannot drift. The repairs are safe: a shouted word goes back to sentence
case, "XP" goes back to "xp" (design.md §16.9), an exclamation mark in the
System's voice becomes a full stop, and a title's function words are
lowered. Nothing is cut — a title that is too long is a warning for the
next night, because a sentence with its end sliced off is worse than a long
one. The repair never uncapitalises a name it does not know, so "Read
Tolkien" is left alone and "Move The Body" is not. The rules run before
every other check in the validator, so the rest of the validator judges the
copy the user will actually read, and the notes they leave reach the next
night capped at six — a plan with twenty broken strings would bury the one
that matters in a list of the same complaint.

The app's own copy had the same kind of small betrayals. The currency chip
a screen reader hears said "2 key" while the market's Gate row said "1
keys" and the vault said "1 shards": every screen wrote its own unit and the
plural lived in one caller. One module writes a currency now, and every
screen asks it. The market spoke in placeholder tone — "Bought.", "The Gate
gave something up.", "Not available yet." — and each line now says what the
user got or why the app cannot do it. Two of the four override lines talked
about the System in the third person, in a System line, while the System was
not speaking. Three buttons were three words long where the design says one
or two. The choice between a one-day and a two-day plan was explained in the
app's own jargon ("Fewer calls"), which is a word the user never meets.

And the Close Day insight was not an insight. It said "Nothing cleared." or
"Everything cleared." — the tally above it already says "0/4" or "4/4",
which is exactly the label design.md §16.6 forbids. The line is now the hour
the user's work actually gets done in, counted from the hours the quests
finished: "Best focus window this week: 7 to 9am." One completion is not a
window, so a thin day says nothing rather than dressing a number up as a
fact.

The starter day was the last one, and it was the app's own: the two-minute
version of "Put the phone down" was called "Two-minute put the phone down",
five words where a title is four or fewer. The prefix is used only when the
title has room for it.

**Pass 46 is the screen-flow pass.** The last seven passes read the
contract, the claims, the gate, the brain, the bridge, the scope of the
rules and the core verb. This one read the **paths between the screens**:
where the user goes, what is behind the back gesture, and what is still
running while the user is on a screen that is not the Space.

The stage turned out to be attached to the wrong thing. It lived on the
Space, and the Space is the one screen the app replaces: when the Plan
reveal played, the Space was replaced by it and the stage went down with
it. The tick that expires the timers, the sealed events, the interrupt
delivery, the notices and the auto-run all stopped — for as long as the
reveal was on screen, and the reveal is skippable. A stage is the part of
the app that runs while the app runs; it is mounted by the root layout now,
above the navigator, and every screen stands on it.

The stack was full of dead copies. The dock is a tab bar and a tab bar does
not leave a trail of the tabs it visited, but every press was a plain push:
Space → Today → Space left three screens behind the back gesture and two
of them were the screen the user had just left. The ceremony had the same
disease at its end — it replaced the current screen with the Space, and the
Space was usually already there, so the user pressed back and saw the same
screen again. The four destinations are peers and the end of a flow leaves
no trail now.

The Plan reveal had the same kind of small betrayal. It writes the "shown"
mark onto the plan as it opens, and that write replaced the plan object,
which rebuilt the effect that owned the timer: the beat took its own timer
back and — the mark already being set — set no new one. The beat played
and then waited for a tap the design does not ask for. The timer is held
outside the render now.

The tap that starts the app was the quiet one. A notification tapped while
the app was dead opens the app cold, and the stored response is read
instead of the listener seeing it. That read lived inside the effect that
held the listener, and the effect was rebuilt every time the interrupts
changed — so a read that was in flight was thrown away *after* it had
already cleared the response, and the tap was lost for good. Two reads at
once could also open the same screen twice. The read belongs to the stage
now, which lives for the whole life of the app.

And two rules about time were wrong in the same way. The days the user was
away were marked only when the app was launched, so an app that was left
alive in the background across the gap kept those days as though they were
still ahead and never opened the Return screen. Coming back is not the same
as launching, and the marking is idempotent, so it runs on every return.

The last one was the stage's own doing: with the stage running from the
first second, the tick wrote the day while the user was still in the
Awakening, and the day was built from the profile the app started with —
no goals, the default mode, the default persona. There is no day before
the Awakening. The planning guard says so, and a world saved before the
flag existed has the flag filled in from the proof it carries.

**Pass 45 is the quest pass.** The last six passes read the contract, the
claims, the gate, the brain, the bridge and the scope of the rules. This
one read the **core verb**: the quest, its clock, its reward and the way
into it when it is too big.

The quest is the one thing the user does all day, and it turned out to be
the one thing whose timer was not the engine's. The expiry was applied by
a thirty-second tick, so in the half-minute before the tick reached it, a
quest whose clock had run out could still be completed — paid in full,
counted as cleared, and keeping the stake it should have paid on the
expiry. The same tap gave two different answers depending on when the app
happened to notice. plan.md 7.1 says a quest that runs out of time enters
the expired state, so the clock now decides where the action happens:
completed, half-completed and started alike, the deadline is checked by
the engine and not by a timer elsewhere.

The reply lines had the same disease. The moment a quest ended was read
from the clock at the time it was asked, so a quest cleared on time was
called late once the deadline had passed, and the celebration's line could
change while it was on screen. The world already holds the two moments; it
compares them with each other now. And the late line — the one the plan
writes for every quest, every night — was never spoken at all, because the
only place a line was drawn was the celebration, and an expiry has no
celebration. The quest window says it now.

The smaller version was the odd one out. The market's own copy says the
reroll swaps a quest for its two-minute version "at a quarter of the
reward"; the fallback in the quest window paid the whole reward and kept
the whole stake, so two minutes of work was the best deal in the app. It
is a quarter now and it carries no stake, and one helper holds the
arithmetic so the copy and the code cannot drift apart. The smaller
version also goes through the same door as every quest — it cannot open a
floor the chain keeps locked — and it can be taken from a quest that was
accepted and not started, which the engine refused and the screen offered.

And the window itself could crash: a hook sat below the early return, so
the number of hooks changed with the quest. Every hook is above it now,
and the countdown ticks from the moment the quest is taken on rather than
from the moment it is started.

**Pass 44 is the scoping pass.** The last five passes read the contract
between the model and the app, the claims the app makes about itself, the
gate that lets a plan through, the brain and the bridge. This one read the
**scope of the rules**: which day a rule belongs to, and how far it
travels.

plan.md §14.2 says a user override "lasts until the day closes". The code
let it last until the day *after* it closed, and it reached the second day
of a two-day answer three different ways: the validator's context carried
the override into every day of the answer, the prompt said "the user has set
an override" with no day named, and the starter plan that fills a gap took
the override whatever day the gap was for. A normal day after a sick day was
measured against the sick day's 54-minute cap and refused, so the night
threw the whole answer away and fell back to a scaled-down version of
yesterday. The override is now carried with its date everywhere it can
reach, and the day after an override is a normal day.

The planner was reading the phone's clock to decide whether the day it was
writing was today. That is a pure function reading a clock, which is not
pure, and it was wrong whenever the call was about a day that was not today.
The caller passes the override in now, with the date it belongs to.

The second half of the pass was the other end of the day. An override set
before the day opened did not lighten it: a rewrite was only allowed for the
day that was already live, so a plan waiting in the book for its date was
refused, and even when it was not, the rewrite was handed to `amendPlan`,
which rewrites the *live* day and returned the world unchanged with no live
day to rewrite. A waiting day for today is now rewritten — there is nothing
to keep and everything to write — and it is *replaced* in the book rather
than amended, with the prompt told it is writing the whole day.

And the app works without a provider, so the shape of the day cannot be the
model's job alone: with no model behind it the override only ever reached
the rules the runtime owns, and the day still asked for a hundred and five
minutes. `lightenDay` scales the day down itself — plan.md §6.3b's fallback,
applied to the day the user is living.

The market was the last thing. The shelf belongs to a day, and the stock of
a closed day stayed on it: the screen said "the market restocks with the
next plan" and sold yesterday's wares, and a pass for the day the user had
just lived took the coins and rested nothing. The close clears the shelf
now, and a pass for a day that is over is refused before the purchase.

The pass also fixed two smaller things it found on the way: the handoff
covered one day of a two-day answer, so the day waiting in the book and
every starter day were written down nowhere; and the gated tool budget ran
on a clock of its own while the rest of the store ran on the store's.

**Pass 43 is the native bridge pass.** The last five passes read the engine's
rules about itself, the orchestration around it, the contract between the
model and the app, the claims the app makes about itself, the gate that lets
a plan through, and the brain. This one read the **bridge**: the Kotlin that
talks to the phone, the config plugin that writes the manifest and the
Gradle file, and the JavaScript on the other side of it.

The Kotlin had never been compiled — the CI is the only compiler there is,
and its one run failed with an error nobody could read — and it had never
been read line by line. It turns out the compiler would have refused two
lines outright:

```kotlin
private const val COLOR_SPACE = 0xFF100D0C.toInt()   // a call is not a constant
val activity = currentActivity                        // a Kotlin getter is not a property
```

The first is a `const val` initialised with a method call; Kotlin only
allows a constant expression there, and `0xFF100D0C` is a Long literal that
does not fit in an Int, so the conversion cannot be folded away. The second
reads the base class's `getCurrentActivity()` as a property — but that base
class is itself Kotlin now, and a Kotlin function is not a property. Both
were written the way Java would write them. There were six of the first and
one of the second, and `docs/build-status.md` had guessed at the first one
and been wrong about it: Kotlin does *not* allow primitive conversions
inside a constant expression.

The rest of the bridge was wrong in ways a compiler would never catch. The
check for Usage Access read `MODE_DEFAULT` as a grant, which is the mode
the device keeps when the user has made **no decision** — so Settings said
"Granted" on a phone where the user had never granted it, and the digest
that followed said nothing was read. The manifest declared the health
permissions and the Gradle file declared the client, but nothing asked for
the Health Connect *provider*: on Android 14 and later it is an app, and
package visibility filtering hides it from an app that has not asked for it
by name, so the health signal quietly never worked on most modern phones.
And the coroutines the bridge calls were only in the build because another
library brought them in — a library's transitive dependency is not on the
compile classpath of the code that calls it.

The takeover had the worst bug of the lot, and it was the one the plan
speaks about most: **the overlay answered for the first interrupt it ever
showed.** The overlay is kept between interrupts, and its decision callback
closed over the payload of the first one, so every later answer came back to
JavaScript under the first interrupt's id. The engine accepted or declined
the wrong question, and the interrupt the user actually answered stayed
waiting for ever. The id is now read from the screen at the moment of the
answer. On the way there, the takeover also stopped being a takeover — the
dark field was on the content instead of on the window, so the app the user
was in showed through above and below — and the stakes lost their colour:
design.md §4.2 says clay is the only colour that means a loss, and the
overlay painted the stakes in the quiet text tone.

And the app asked two questions at once. The engine can arm two interrupts
in a day, and the delivery looked for "an interrupt that is shown and has not
been delivered" without asking whether the one it had already delivered was
still waiting. The second takeover replaced the first, and the first was
never answered. The choice is a selector now — `nextInterruptToDeliver` —
so it can be held by a test like every other rule.

The last thing the pass did was to make the compiler's job smaller. The
rules a compiler would catch are now rules a test catches: `tests/nativeSource.test.ts`
reads the Kotlin and refuses a `const val` initialised with a call, a Kotlin
getter read as a property, a decision that does not carry the id, a field
that is not on the window, a grant that is not the user's, and a window that
is not the one that was asked for. And the plugin is *run*, not read: the
manifest and the Gradle file it writes are the build's own inputs, and the
test checks that the Health Connect provider is in the manifest, that the
coroutines are in the Gradle file, and that running it twice changes
nothing.

What this pass cannot do is compile the Kotlin. Two lines that could not
compile are fixed and a dozen more risks are named, but the next GitHub
dispatch is still the first compiler to see this file.

**Pass 42 is the memory pass.** The last four passes read the engine's rules
about itself, the orchestration around it, the contract between the model and
the app, the claims the app makes about itself and the gate that lets a plan
through. This one read the *brain*: what the app writes down, and what the
planner reads back.

plan.md §12.3 says: "Handoff notes. Every run ends with a line or two in
notes to self, so the next run starts with context without rereading
history." The app wrote the lines — the day close, the weekly review, the
Awakening all wrote them — and no prompt ever read them. The file grew for
months and the planner never saw a word of it. A run that writes a diary
nobody reads is not a memory; it is a log with a private life.

plan.md §17.1 says the retrieval "gets 5 snippets instead of whole files.
This is the biggest token saver." The pre-digest handed the planner whole
files: a probe over a seeded memory showed `quests/archive.md` — 1,410
characters of raw history — retrieved ahead of
`quests/history-summary.md`, which was 56 characters long and said the same
thing in one line. The raw archive won the search because a wall of raw
lines always looks closer to a question than the short answer does, and
plan.md §12.3 says the opposite: "Raw history lives in the archive and is
almost never opened. The AI reads summaries."

The reason all three things went wrong at once is that the retrieval was
written twice. The tool the AI calls indexed one entry per *line*, dropped
the hits that shared no word with the question and kept the floor at 0.1.
The pre-digest indexed one entry per *file*, had no word gate and a floor
of 0.05. The same question, asked of the same memory, gave two different
answers, and the one the planner used was the expensive one. There is one
retrieval rule now — `src/memory/search.ts` — and both callers use it: one
pool, one floor, one word gate, one hit shape. The raw archive and the
frozen core are out of the pool, because the summary stands for the archive
and the frozen prompt stands for the core. Both are still readable on
purpose: "almost never opened" is not "never opened".

The handoff needed three fixes and not one. It had to be *read* — the
retrieval could not be trusted to find it, because a handoff about a day
that closed three weeks ago does not match today's debrief, so the notes to
self are read by their own rule and carried in the prompt under their own
heading. It had to *say* something — the line used to say how many quests
were done, which is a number the summary already holds, and it says the
focus of the day, what was cleared, what was dropped, the mood and the
user's own words now. And a run had to *write* one: plan.md §6.3 step 5 puts
the handoff at the end of the run, and the run that writes the day had no
writer at all, so the store writes one after a plan goes into the book and
the background worker writes one after the night plan.

The logs were writing to the wrong place and throwing away their history.
The journal had one writer and it appended at the end of the *file*; every
log file holds one section today, so the line landed inside it by accident,
and the day a file grows a second section every new line would land outside
the section it belongs to. And when a log filled its budget, the first trim
measured the room without the new line, so the write could never succeed
after it and the second trim always ran: a log that kept sixty lines fell
to five the first time it filled, in one write.

Two smaller truths came out of the same reading. Every file is supposed to
start with a one-line description header — "which is how the map stays
accurate" — and the header was a field beside the body, with
`renderFile`, the function that would have put it in, called by nothing. And
the pre-digest was supposed to tag "free text and usage patterns"; only the
free text was tagged, so a day of heavy scrolling and a day of a long walk
looked the same to everything downstream.

And one thing the sections ask for was never written at all: "similar past
days as evidence, to sharpen prediction versus actual" (§17.6), and "the few
most relevant past notes *and similar past days*" (§6.3 step 2). The planner
saw one day — the one that had just closed — and a fortnight of averages. The
day the user cleared a run before work, and the day they dropped the same
run for no reason, were both invisible. `src/engine/similarDays.ts` finds
them by the words of the focus and the titles of the quests, with the need
and the kind of day as the rest of the score, and the prompt carries them
under "# Days like this one". The line says what the day was and what came
of it; the model decides what it means.

After pass 42 the brain is not just a place things are written: the planner
reads snippets out of one pool, it reads the handoff the last runs left
behind, it reads the days that look like the one that closed, and every file
says what it is. What remains is not another reading pass: the Kotlin
compile, the on-device pass and the live-model runs are all blocked on
hardware and tooling.

**Pass 41 is the validator and dungeon reading pass.** The last three passes
read the engine's rules about itself, the orchestration around it, the contract
between the model and the app, and then the claims the app makes about itself.
This one read the *gate*: the validator that lets a plan through, and the one
shape in plan.md that the gate was not really checking.

plan.md §7.2 says: "A dungeon is a themed chain of quests: name, rank, theme,
entry condition and reward." The schema had all five. The engine read one.

The *entry condition* was a string. The prompt asked the model for "a string,
optional", the model wrote a sentence, and no code could read a sentence — so
the chain opened whatever the model wrote, which is to say: always. The field
is now one of the conditions code can evaluate, the same vocabulary the
contingency rules, the wake triggers and the sealed events already use, and
the chain waits for it. A chain whose condition waits for a quest the plan
does not carry waits forever, and that is refused; a chain whose condition
counts zero minutes is true from the first tick, and that is refused too.

The *window* was never read. The floors of a chain could be taken on at three
in the morning, and the chain did not shut when its window closed. The
validator even held the window to a rule that refused every night window,
while the engine had always read that shape correctly for the sealed events.

The *reward* was written by the model and never reached the user. It is paid
now, when the chain is cleared, flat and inside the same ceiling and the same
daily budget as every floor's reward — and a chain that was half walked pays
nothing.

The *rank* was a free letter, and the letter is on the screen beside the
chain's name. The validation context carries the user's rank now, the planner
tells the model where the user stands, and a chain more than one rank above
the user's own is refused. The starter plan follows the same rule: a new user
opens an E-rank chain, not a C-rank one.

The gate itself had six tables it never checked. The engine keys the quest
runtimes, the sealed events, the question cards, the fired contingency rules,
the spent wake triggers and the market shelf by an id the plan writes. Two
entries under one id in one table are one entry, and the second is swallowed:
a rule that fires spends another rule, a trigger that never fires, an item
that comes off the shelf for free. Every table is checked now, and the
message says which table and which id.

And the gate had the wrong shape for one of its own lists. The sealed events
are one list — a hidden quest, an interrupt and a question — and the checks
were written for the interrupts inside it, so a hidden-quest event with no
quest and an event with a broken window clock passed validation and then
never fired.

The fixes follow the same shape as pass 35's and pass 39's: the rule is
written down, and it lives where a test can hold it. The chain is a chain —
its floors belong to it, its window covers its deadlines, its reward is paid
and bounded, its rank follows the user's — and the engine says which gate is
holding a shut chain, so the screen can say so too. The tests that read a
window now build their moments in local time, the way the app does: a
fixture that meant seven in the morning meant noon in Pakistan and seven in
the morning in CI.

After pass 41 the engine is held by its own rules and by a random day, the
orchestration is held by its own rules and by its own tests, the contract
between the model and the app is held by the compiler, the economy is
held by the promises it makes in writing, the prompts are held by the
code they describe, the days are held by the clock the caller passes
in, and the gate is held field by field. What remains is not another
reading pass: the Kotlin compile, the on-device pass and the live-model runs
are all blocked on hardware and tooling.

**Pass 40 is the day and clock pass.** The last three passes read layers: the
engine's rules about itself, the orchestration around it, the contract between
the model and the app, and then the claims the app makes about itself. This one
read the *rules that had never been written down*. The streak, the weekly cap,
the deadline and the engine's clock were all implemented, all tested, and all
correct on the paper — and none of them said what they meant.

The streak was a counter, and the counter was moved by two calls in an order
the app did not control: the app marks the missed days when it opens, and the
close of the day the user left open comes minutes or hours later. The Return
screen said "2 days missed" and the Space said "1 in a row", because the miss
reset the counter and the close added one to it. The rule was never written
down, so the code followed the order of the calls.

The weekly cap was not per week. Every missed day was priced against the week
of the moment the app happened to be open, so a user who was away across a
week boundary lost the first week's days against the second week's room: the
cap protected the week it was not meant to protect and failed to protect the
one it was.

A deadline that had passed rolled over. A quest written "finish by 21:00",
accepted at 23:00, got 21:00 *the next morning* — nine hours and a minute on a
quest the screen still labelled "By 21:00", running past the Complete Day
time into the next day. The plan is written for one day, so the deadline
belongs to that day; the code read the clock time and let it fall wherever it
fell.

The two-minute version was computed by two rules. It overwrote the expiry with
"now plus two minutes" and kept the quest's own timer kind, so the countdown
was counted by one rule and the expiry was written by another: at half past
eleven the screen said "Time is up" while the two minutes were still to come,
and a quest with a clock deadline spent the user's night.

And one helper in the engine still reached for the phone's clock behind the
caller's back. Every other function in the engine takes the clock from the
caller; `emit` read `Date.now()` itself. The background worker is where it
showed: it takes its clock at the start of the task, and a close near midnight
stamped the close with the next day, so the day's own journal — which groups
the day's signals by their day — lost it.

The fixes follow the same shape as pass 35's and pass 39's: the rule is
written down, and it lives where a test can hold it. The streak follows the
days, not the order of the calls, and a miss a shield absorbed leaves it
standing. A deadline is read on the day the quest belongs to, and a quest
accepted after it is over rather than on the clock — and it costs the user
nothing, because they never had the time for it. A missed day is priced in
the week it fell in, and the week only moves forward, so a late-priced loss
cannot open the room the next loss has. The run carries the kind of clock it
is on, so the two-minute version's two awake minutes are counted on the
two-minute clock. And the engine reads no clock of its own now: every event
is stamped with the time the call that caused it carried.

After pass 40 the engine is held by its own rules and by a random day, the
orchestration is held by its own rules and by its own tests, the contract
between the model and the app is held by the compiler, the economy is
held by the promises it makes in writing, the prompts are held by the
code they describe, and the days are held by the clock the caller passes
in. What remains is not another reading pass: the Kotlin compile, the
on-device pass and the live-model runs are all blocked on hardware and
tooling.

**Pass 39 is the truth pass.** Every other pass read a layer. This one read
the *claims*: every sentence the app makes about itself — in the frozen
prompt, in the weekly review prompt, in the engine's own comments — against
what the code does. The findings were all of one kind: **the app said
something it did not do.**

The level curve was a table of a hundred entries, and the level maths read
the table's length as the world's highest level: past 101 the level froze
while the XP kept climbing, the XP floor a penalty cannot cut through
stopped rising with it, and the line under the Core on the You screen read
"12,340 of 972,360 xp" — more progress than the level could hold. The
frozen prompt — plan.md 15's "single most important text in the project" —
carried a tool contract that named a plan-submit tool, a class tool and a
"prior read of the world bible", none of which the app has; the tool layer
requires a prior read of *the file being written*, which is a different and
stricter rule. A class change was called a gated event by two sections of
the plan and was gated by nothing: the review runs once a week, and that
looked like a gate, but the model's schedule is not a rule, so the user's
identity could turn over every week. A weekly review replaced a codex set
outright: it could shrink the size (so a set of six was "finished" at three
and paid its title early), blank the line the finished set's title carries,
and rename a set the world bible exists to protect. The Awakening — the one
distillation that starts the world — could introduce twelve stats where
plan.md §7.5 asks for three, "left alone" the AI inventing fifteen. And the
weekly cap's comment described a rule the code does not follow, which is a
trap for whoever reads the money next.

The fixes follow the same shape as the last three passes: the claim and the
code are now the same thing, and a test holds them together. The curve is a
function with a ceiling, so the levels never stop counting and the totals
stay exact. The prompt writes its tool contract out of the tool layer's own
list, so it cannot name a tool the app does not have. The class change is
gated in code — a week between two classes and ten cleared quests behind the
new one — and the refusal is a signal the app records. The sets are merged
rather than replaced, by one rule both writers use. The first stats are
three, and the number is code's. And the comment above the weekly cap now
says what the code does.

**Pass 38 is the economy and progression pass.** Every other pass read a
layer of the app. This one read the layer the user feels first: the purse,
the roll, the collection, the titles and the market — plan.md §7.5, §8, §9,
§14.3 and §20. The engine had been built carefully there, and it was the
place where the app says things it then does not do.

The findings were all of one kind: **a promise written down and not kept.**
plan.md §20 gives the title-unlock window a screen of its own, and the
window held one entry — so a night that earned two titles played one moment
and left the other in a list without a word; an unlock that arrived while
another was waiting was dropped on the floor, and a class overwrote a title
that had not been seen. The market sold an xp boost that multiplied nothing
on a quest that was only half done, because the boost was applied on one of
the two paths a quest can end. The shard exchange — the sink for duplicates
— could sell a collectible the user already had, and the duplicate came back
as fewer shards than the exchange cost. The shelf offered a Buy for a reroll
of a quest the day no longer had, and the refusal came back after the sheet
had closed. The validator held the ceiling of a boost and no floor, so a
boost of 1x passed and the coins were spent for nothing. The streak shield's
rule was written twice — in the engine and in the world — and only the
world's copy ran; the engine's copy was unreachable and covered by a test,
so it looked alive. The market module carried a second, unused copy of the
effect rule that knew about one item and would have granted a shield for a
boost. And plan.md §9.4's completion reward was written by the weekly review
every week and granted nothing: finishing a set — six to twelve pulls, the
longest thing in the collection — was worth nothing at all.

The fixes follow the same shape as pass 35's and pass 36's: the rules moved
out of the callers and into places a test can hold. The window is a queue.
The missed day is priced in one place, and the price says whether it was
absorbed. The market asks the engine before it offers a purchase, so the
button and the rule cannot disagree. The exchange never draws an owned
collectible. A finished set grants a title, and the title is code's — the
keeper of the set, carrying the line the review wrote for it — so the
longest thing in the collection ends in something. And the world's titles
are written down by one writer now, so a title from the Awakening, from a
review and from a finished set all land in the same place.

**Pass 37 is the contract pass.** Everything above the engine is a
boundary, and the boundary is where the app meets the model. It is also the
one place where a mistake is paid for twice: the night is written, the
answer is refused, and the user pays for the call that fixed it. This pass
read the boundary the way the other passes read their layer — schema
against type, prompt against schema, answer against engine.

The findings were all of one kind: **a field that meant nothing.** The plan
schema accepted the reveal mark — the app's own state, with a comment that
said the model never writes it — so a plan could arrive with the ceremony
already done and the day would never show it. The Awakening's answer had no
rule against emptiness, so an answer that learned nothing was a finished
distillation: the letter was read, nothing was written, and the mark said
the letter would never be read again. The template abbreviated the sealed
quest to a string where the schema wanted an object, and the night paid for
the call that fixed the prompt's own mistake. The identity vote — the one
field of a quest that plan.md 11 asks for on every quest, every night — was
written by the model and dropped by the app. The sealed flag on every quest
was read by nothing at all, because the engine marks a quest as sealed on
the runtime. And the fallback plan was built as a copy of the previous day,
so it carried that day's reveal mark: the nights the model was down were
the nights without a reveal.

The fixes follow the same shape as pass 35's and pass 36's: the rules moved
out of the callers and into places a test can hold. The marks code owns are
not in the schema any more, and the schema and the types are held together
by type-level assertions the compiler checks — a field the model can write
and the engine cannot read is now a build failure, not a quiet waste. The
answers have to carry something. The template carries the shape. And the
identity vote has a home: the digest keeps it, `user/identity.md` holds the
cleared quests' votes, and the next prompt carries them, so the votes
continue the same story.

**Pass 36 is the orchestration pass.** The engine was the part of the app
that was most carefully built, and it was the part that had been read most
often. The parts around it — the store that dispatches, the lifecycle that
watches the phone, the worker that runs in the background — had been left as
they were written. This pass read them against what they actually do.

The findings were all of one kind: **a wait with no end, and a rule written
twice.** The tick asks for today's plan every thirty seconds, and the
planning calls were serialised but never capped per day, so a model that
was slow to answer made the queue grow faster than it drained: the app
called the model forever and the day was never written. The day could not be
closed while a usage read was hanging, because nothing bounded it. The
interrupt could be swallowed by a bridge that did not answer. The store
checked the day's wake counter while the engine checked the counter and the
ledger together, so the app bought a rewrite the engine threw away. The
background worker promised in its own comment to write the closed day down
before it asked the model anything, and did not; it also wrote back a copy
of the world taken a minute earlier, over whatever the app had written in
the meantime.

The fixes follow the same shape as pass 35's: the rules moved out of the
callers and into modules a test can hold — `src/domain/planning.ts` for the
questions the store asks, `src/state/planQueue.ts` for the calls, and
`src/services/deadline.ts` for the waits — and the two places that write
the world now write it in two phases, so a killed background task cannot
cost a day and the app's own work is never thrown away.

**Pass 34 is the test-coverage pass.** Every module in `src/` was read
against the tests that touch it. The engine was in good shape; the rest of
the app was not. The rule that holds the whole project together — *the
engine is pure and testable* — had quietly stopped at the edge of
`src/engine/`. Five rules had been written next to the drawing rather
than beside the engine: the tones, the answers, the dock's routes, whether
a plan waits, and the face a piece of text is drawn in. They now live in
`src/theme/surfaces.ts`, `src/domain/answers.ts`, `src/domain/routes.ts`,
`src/domain/selectors.ts` and `src/theme/typography.ts`, and the
components ask them. The parts that touch the device — the notices, the
bridge, the haptics, the interrupt delivery, the signals — now have tests
that mock the platform and ask the same question the platform would. And
the design's own laws, which were a document until now, are read against
the sources: no border, no shouted label, no emoji, no console, and every
glyph that is named is drawn.

**Pass 27 closed the conformance sweep against `docs/plan.md` §-by-§.** Every
section of `docs/plan.md` has a row in the tracker above, and every one of
them is `done` or `deviated` with the reason written down. The two that are
still open are open for the same reason and not for a missing implementation:
§23 needs a human to judge plan quality, and design.md §21 needs a device.

**Pass 28 is the data-integrity pass.** What the app writes to the device, what
it reads back, and what it loses when the device says no. The world is the
user's history; it is written down and read back as JSON, and both halves of
that round trip are now repaired rather than trusted.

**Pass 29 is the feel pass.** The background, the motion, the components and
the dock, read against what the code actually draws. Nothing here changes what
the app does; everything here changes how it feels to use. The rules live in
the theme and are tested there, and the views use them.

**Pass 30 is the IO boundary pass.** The model call, the background worker,
the notices, the signals and the Kotlin bridge — everything that reaches
outside the engine. The theme changed the feel of the app; this pass changed
what happens when the world on the other side of the bridge is not what the
app expected: a provider that refuses a parameter, a connection that drops,
a record that reaches over the edge of the day, a phone that is older than
the method the code called.

**Pass 31 is the accessibility pass.** design.md §17 — contrast, font scale,
roles, labels, live regions — read against what the code actually draws. The
rule the design states about contrast was the one thing nothing held: the
palette was chosen by eye and checked by nobody, and it was under the bar by
0.05 on one surface. That rule is now arithmetic in `src/theme/contrast.ts`
and a test. The rest of the pass was the quiet failures: the placeholders
and the labels read in the tone that may not carry information, the notice
that no one heard, the progress bar with no name, the buttons that should
have been radios, the radios with no group, the sheet's scrim that covered
the screen for a screen reader, and the fixed heights that clipped every
label at 130%.

**Pass 32 is the performance pass.** The other half of design.md §17: the
ambient layers, the UI thread, the layout rules and the assets. The app was
already moving by transform and opacity almost everywhere, and the assets
were already one grain tile and vector glyphs. What was missing was the
clock: the ambient layers ran at whatever rate the display ran at, and the
background's drift lost its range every time the app came back. They share
one clock now — thirty frames a second, stopped when nobody is looking,
never reset — and the two places that asked for a layout on every frame of
a drag ask for a transform instead.

**Pass 33 is the security and privacy pass.** plan.md §16.4 and §16.1: the
key, the network, the files on the device, the permissions and what is
logged. The app itself was careful — nothing logged anything, the signals
were read only in the foreground and only with the user's consent, and the
package names never crossed the bridge. The platform settings were not: the
backup was on, the endpoint was checked for shape and not for encryption,
the key was saved with every error swallowed, and the manifest asked for
the exact-alarm permission reserved for alarm clocks while never asking for
the one the morning notice needs. The rules are now held in code and in the
config, and the Settings screen says where the day goes.

**Pass 34 is the test-coverage pass.** Every module in `src/` was read
against the tests that touch it, and the answer was uneven: the engine was
well covered and the rest of the app was not. The rule that holds the
project together — *the engine is pure and testable* — had quietly stopped
at the edge of `src/engine/`. Five rules had been written next to the
drawing rather than beside the engine: the tones, the answers, the dock's
routes, whether a plan waits, and the face a piece of text is drawn in.
They now live in `src/theme/surfaces.ts`, `src/domain/answers.ts`,
`src/domain/routes.ts`, `src/domain/selectors.ts` and
`src/theme/typography.ts`, and the components ask them. The parts that
touch the device — the notices, the bridge, the haptics, the interrupt
delivery, the signals — now have tests that mock the platform and ask the
same question the platform would. And the design's own laws, which were a
document until now, are read against the sources: no border, no shouted
label, no emoji, no console, and every glyph that is named is drawn. The
pass found four real defects on the way: the override's line in Settings
did not say what the rules did, the safety floor was written down twice,
a persona guide never said that the voice does not change the rules, and a
ranking could show the same option twice.

### The list

1. **The build works, and what it hands out is the APK the owner installs.**
   `assembleDebug` passed on GitHub Actions on 2026-12-11 — the Kotlin has
   been through a real compiler for the first time. The workflow's default
   target is now `release`: the whole app is inside the APK and it needs no
   computer. The debug build is an Expo development build with its own id
   (`com.thesystem.app.dev`) and its own name on the phone ("The System
   (dev)"), so a workshop build can never replace the app the owner lives
   in or write over its history. The next dispatch builds the release APK;
   if it fails, the compiler error is in the job summary. **The full record
   is in `docs/build-status.md`.**
2. **The audit pass is finished.** The engine, the store, the AI layer, the
   memory layer, the services and every screen have been read and fixed.
   `docs/bugs.md` holds the full list, 735 findings so far. The static pass
   against design.md §16 and §21 is done screen by screen, pass 27 closed the
   conformance sweep against `docs/plan.md` §-by-§, pass 29 read the
   background, the motion and the components against design.md §4.4, §8, §10,
   §11 and §13, pass 30 read everything that reaches outside the engine:
   the model call, the background worker, the notices, the signals and the
   Kotlin bridge, pass 31 read design.md §17 against every screen and every
   component: contrast, font scale, roles, labels and live regions, pass
   32 read the other half of §17: the ambient layers, the UI thread and the
   layout rules, pass 33 read plan.md §16.4 and §16.1: the key, the
   network, the files on the device, the permissions and what is logged,
   pass 34 read every module against the tests that touch it and moved
   the rules that had been written inside a view out of it, pass 35
   gave the world rules about itself and played a day at random, pass 36
   read the orchestration: the store, the lifecycle and the
   worker, and every wait that reaches out to the device, pass 37
   read the contract between the model and the app: the schema, the
   types, the prompts and the answers that cross it, pass 38 read the
   economy and the progression, pass 39 read the claims: every
   sentence the app makes about itself against what the code does,
   pass 40 read the rules that had never been written down: the streak,
   the weekly cap, the deadline and the engine's own clock, pass 41
   read the gate and the dungeon: every field plan.md §7.2 gives the dungeon
   now means something, and every table the engine keys by an id holds
   unique keys, pass 42 read the brain: what the app writes down and
   what the planner reads back, so the two are the same memory again, pass
   43 read the bridge: the Kotlin, the plugin and the manifest, the
   code that had never been compiled and had never been read, and pass 44
   read the scope: which day a rule belongs to and how far it travels —
   the override, the two-day answer, the market and the day after the
   night, pass 45 read the core verb: the quest window, its clock, its
   reward and the smaller version that is the way into it, pass 46 read
   the flow between the screens: the stage under all of them, the stack
   behind the back gesture and the tap that starts the app, pass 47
   read the words: every string the app shows against design.md §16, and
   put the model's copy back into the house style instead of only
   warning about it, pass 48 read the names: the vocabulary of
   plan.md §24 against the app, the engine and the prompt, so the word
   the model writes is the word the user reads, pass 49 ran the
   ship checklist: design.md §21's twelve questions are asked of every
   screen by a test, and every measurement the app draws now has one home
   in the token table, and pass 50 closed the tracker out: the plan's own
   state machine is run by the engine, the plan state `reviewed` is reached
   by the weekly review, the four rules that had two homes have one, and a
   test reads every source and names anything exported that nothing reads.
   Pass 51 read the app's account of itself: the permission rows are read
   again every time the app is in front of the user, the Goals row counts
   what it cannot fit, every value the Settings screen shows lives in one
   pure module that a test holds, the consent for the usage and the health
   signals follows the device in both directions, and a refused mode change
   in the Awakening keeps the Awakening open and says why. Pass 52 read the
   System's voice: the number and the noun it says are written by one rule,
   the day is named in floors and in quests, and a scan of the sources
   fails on a number in front of a plural noun. Pass 53 read the verbs:
   every action the store offers answers whether it happened, the rules
   they act on live in one pure module, the user's override bends the day
   whether or not a model is configured, the close reads the device only
   after the engine agrees, and the memory is filed from the world rather
   than from the tap. Pass 54 read the numbers: what a quest paid comes
   from the purse and not from a screen's own copy of the rules, the unit
   of a target is put back into its number, every count in the app is
   written by one rule with a noun that agrees, a cost of nothing is not
   shown, the Return screen offers only a day that is open, and a number
   and its unit are one thing to a screen reader. Pass 55 read what the app
   knows before it opens: the app now opens on the world that is on the
   device because the splash is held for it, the read of the world is
   bounded and its outcome is named, a world the app could not read is
   never written over, the day machinery waits for a world that belongs to
   the user, the first run is a redirect and not a painted frame, and the
   Space says what it cannot read and can ask the device again. Pass 56 read
   the content that arrives on its own: the cooldown after a decline is
   read where every interrupt is decided, one event is charged against the
   day once, a reveal is content and not the System speaking, an interrupt
   whose quest ran out of time closes with it, a rewrite does not take away
   the card the Space was about to ask, the System names a floor a floor
   and a quest a quest, a contingency must name content the engine can act
   on, the sealed content of a day that is over does not fire on the next
   day, and the moment the System spoke is written down with the day.
   Pass 57 read the prompts: the verification methods the prompt offers are
   the ones the user has opened, the template teaches the standalone quest
   as well as the floor and a dungeon the validator accepts, the seven rules
   the validator enforces are taught, the three calls share one persona
   block, the review and the Awakening forbid prose, and the frozen prompt
   carries the modes, the states, the economy and the screens that §15
   names. Pass 58 read the memory: the tool layer's cooldown means the
   world's decline cooldown and not "fired", an empty section is told apart
   from a missing one, a note is filed inside a section of its file, the
   world goes down before the mirror does, the schedule carries the quiet
   hours its own description promises, the core files are written out of the
   code that owns them, a full file never cuts the user's own words to make
   room, the titles and the stage are written by one writer, a handoff is
   written for what the run landed, and the prompt says how the gated acts
   happen. Pass 59 read the shape of the app: the layers are a test now, the
   engine owns its own vocabulary — the rarities and every list of states — and
   the theme, the domain and the AI layer each name only what they own; the
   worker writes only when it has something to say, and "a call is in flight"
   is the app's fact and not the user's history. Pass 60 read the text the
   model writes: one sanitiser puts it on one line and takes out the marks
   that are read but not seen, the ids have a shape and a bad one is refused
   rather than renamed, every issue leaves on one line, and a stored plan and
   a stored digest are cleaned on the way in. Pass 61 read the shape the model
   is asked for: the plan, the set of plans, the weekly review and the
   Awakening are four answers and were all sent as one, so a provider that
   follows the schema answered the review and the distillation with dungeons;
   the bounds of the review's free text never left the app, the model was
   never told that an empty answer is refused, the shapes carried two
   keywords a provider may refuse, and the review's answer was handed on
   untyped. Each shape is built from the schema that checks it now.
   Pass 63 read what the calls cost: nothing counted a night, nothing stopped
   a prompt that grew with the world, the two-day answer taught its shape
   twice, the retry paid for the whole world to fix one plan, the first call
   of a night was refused by a ceiling that was a guess, a provider that
   reports no usage was free for ever, the background night cost nothing
   against the budget, and the distillation's spend was never written down.
   The budget is code's now, the ledger is the world's own, the prompt is
   bounded, the day says which of the three failures it was, and Settings
   shows what the calls have cost.
   The build pass then read the two APKs: they shared one application id,
   so a workshop build could replace the app the owner lives in; the
   workflow handed out the workshop build by default, which carries no
   JavaScript and sits on the splash screen without Metro; and the docs
   told the owner to run a command that could not work. The debug build is
   an Expo development build with its own id and its own name now, and the
   release APK is the one the workflow builds unless it is told otherwise.
   What is left is the on-device pass: the drag gestures, the morning flow,
   130% font scale and reduced motion.
3. **The mid-day rewrite is written but never exercised against a real
   model.** The engine, the budget, the merge and the prompt are tested with
   fakes. The first live run will show whether the rewrite prompt keeps the
   voice and whether the merged plan reads as one day rather than two.
4. **The two-day plan has not run against a real model either.** The answer
   reader accepts a single plan, a bare list and a `plans` wrapper. The days
   are now matched by the date the plan claims, and a day the model did not
   write is filled in by the starter plan, so the book always holds both
   days. What is still unknown is whether the model honours the two-day
   shape at all.
5. **The awakening distillation has not run against a real model.** The
   engine, the bounds and the merge are tested with a fake answer. The first
   live run will show whether the model honours "do not invent lore the
   letter does not support" and whether the needs map it writes is worth
   reading.
6. **The drag and the slider need a device.** The ranking and the slider
   answers are driven by gestures inside a React Native `Modal`. The code is
   right and the export bundles, but only a thumb can say whether the touch
   reaches the gesture handler.
7. **The morning flow needs a device too.** The plan now waits in the book
   for its date and opens at the wake time, and the Plan reveal plays when it
   goes live. The logic is tested; the order of the screens on a real phone is
   not. The morning reveal and the close reveal were rewritten in the last
   pass, so this is the flow to watch: open the app before the wake time, then
   after it.
8. On the device, once an APK exists: grant Usage Access, grant Health
   Connect, allow the overlay, then play one full day — awaken, plan,
   complete, return. Set an override halfway through to see the day rewritten.
   Come back from the system settings with the app in the background and
   check that the unlock lights up.
9. Run the pre-ship checklist (design.md 21) on every screen on a mid-range
   Android at 360×800 and 412×915, with the system font scale at 100% and
   130%, and with reduced motion on.
10. Configure a provider endpoint and play three days end to end, then tune
    the numbers in `src/engine/budgets.ts`.
11. Sign and publish the release APK with a real keystore.
12. The memory search is new. On a device with a month of notes, ask the
    planner for "days like tomorrow" and check that the snippets it gets
    back are the ones a human would pick.
13. The reveal flow was rewritten: the plan travels with the navigation, the
    mark lives on the plan, and a day closed in the past plans for today.
    Play one day with the "at the close" setting and one with "in the
    morning", and check that the reveal plays once each time.
14. The usage conditions are new. With Usage Access granted, scroll for a
    while in one app, bring the app back to the foreground and check that
    the day's minutes are read, that a scroll interrupt fires on the real
    number, and that the line names the real number and not the threshold.
15. The title-unlock window is new. Let the weekly review run (it needs a
    provider and seven days of history) and check that the title appears
    once, on the Space, and that it is in the list afterwards.
16. The question-card answers are new. Answer a card on the device, then open
    `user/answers.md` in the memory and check that the line reads as the
    label the user picked. With a provider configured, check that the next
    night's prompt carries the answers.
17. The dodge is new. Dodge a floor in each mode and check that the stake
    chip is the price the dodge will cost, that the break is visible on
    Today, and that the floors under it cannot be opened.
18. The codex filing is new. Open the Gate, win something, and check that
    `world/codex.md` holds the win, that the Codex screen still shows it
    after the next plan rewrites the pool, and that the next night's prompt
    carries it. Open the Gate with a screen reader and check that the
    button opens it.
19. The opt-out is new. Turn Usage Access off after the app has read the
    day's minutes and check that the numbers are gone from the world and
    that no interrupt fires on them.
20. The sealed bounds are new. With a provider configured, ask for a day
    that carries an interrupt, and check that the reward the overlay quotes
    is the reward the app shows, and that the quest behind it pays inside
    the ceiling.
21. The notes channel is new. Let the validator warn about a plan (a long
    title will do it), then check that the next night's prompt carries the
    note under "Notes on the last plan".
22. The auto-run is new. Turn it on in Settings, read the line under the
    switch, turn it off and on again, and check that the line still says the
    worker is running. Then leave a day open and wait for the auto-run time:
    the day must close, the next day must be written, and the world must say
    so.
23. The ceremony copy is new. Open Complete Day and watch the first beat:
    the Core contracts and the line says the day is ending. Press the button
    and check that the day closes then, and not before.
24. The notification response is new. Tap a notice, kill the app, open it
    again: the app must not open on the screen the notice pointed at.
25. The market is honest now. Buy a quest reroll for a quest that is already
    cleared: the purchase must be refused and the gold must stay in the
    purse. Buy one for a quest that is on the stage: the smaller quest must
    replace it.
26. The open day is closable now. Open a day, leave the app, come back the
    next morning: the Space must offer to close the day instead of saying
    "Nothing scheduled.".
27. The boost is counted now. Buy an xp boost, clear a quest, and check that
    the Complete Day ceremony and the digest show the boosted number and not
    the written one.
28. The two-day plan is matched by date now. With a provider configured and a
    two-day plan length, check that the second day is written at all: a model
    that answers with one plan must leave the second day planned, and a model
    that answers with the days in the other order must still give each day
    its own plan.
29. The rank drop sticks now. In No Mercy, miss a day and check the rank on
    You: it must still be down after the next cleared quest, and it comes
    back when the level moves.
30. The review keeps its record now. Fill the decision log, let the weekly
    review run, and check that its summary is in `ops/decisions-log.md` and
    its patterns are in `user/patterns.md`.
31. The morning is honest now. Hold the reveal for the morning, open the app
    before the wake time: the Space must say the plan is waiting for the
    morning, and Today must not say there is no plan. Leave a day open and
    check that the morning notice does not claim a plan is live.
32. The notices can be turned off. Switch the notices off in Settings and
    check that the morning plan and the open-day reminder do not come, and
    that switching them on again brings them back.
33. The override note is true now. Set each override in turn and check that
    the note under "Rules of today" matches what the override actually does:
    exams keeps the interrupts for the evening, travel keeps the questions.
34. The shards have a floor now. With a provider configured, ask for a shard
    item in the market stock and check that the price is inside the range the
    prompt teaches, and that a free item is refused.
35. The background night fills the window now. With a two-day plan length and
    auto-run on, leave the app closed at the auto-run time: both days must be
    in the book by morning, even if the model answered with one.
36. The shelf is a shelf now. Buy something in the market and check that it
    leaves the shelf, that buying it again is refused, and that the coins are
    still in the purse. Buy a second xp boost and check that the boost runs
    for the sum of the two, not for the second one alone.
37. The market refuses what it cannot deliver now. Buy a cooldown lift while
    nothing is cooling down and check that it is refused and that the coins
    stay. Buy a shard exchange while the Gate holds nothing rare and check
    the same.
38. The Gate pays what it says now. Open the Gate with a pool that has no
    legendary and check that the pull pays the richest rarity below the drawn
    one, and that the rarity on the reveal is the rarity that was won.
39. The night is exact now. Accept a quest with an hour to do it in the middle
    of the night and check that the time left is the hour, and that the
    expiry is an hour after the morning starts.
40. One question at a time now. Open the app on a day the model wrote three
    cards for and check that one card is asked and the others wait for the
    Space to have been in front of the user for a while — and that they do
    arrive, one at a time, without a stack.
41. An old day still opens. Install a build from before the sealed events
    existed, let it write a day, then update: the day must open with its
    quests and not crash on the first missing field.
42. The ceremony keeps its numbers. Close a day with two of four quests
    cleared and check that the tally reads 2/4 while the rewards are shown,
    and that it does not count back down to zero.
43. The rank drops every time now. In No Mercy, miss two days and check that
    the rank on You is two steps down, and that a cleared quest does not give
    the first step back.
44. The Core says what it is now. With TalkBack on, open You, the Gate, a
    quest and the Space: the Core is a picture of the System everywhere but
    the Space, where it is a button.
45. A rewrite knows why now. Set the "sick" override in the middle of a day
    with a provider configured, and check that the model was asked to rewrite
    the day because the user is ill — the reason is in the prompt.
46. A broken note file does not cost the world. Write a line of nonsense into
    the memory store and reopen the app: the levels, the days and the plans
    are all still there.
47. The fields have names now. With TalkBack on, open Settings and tap into
    the endpoint field: it says what it is before it says what is in it.
48. The feel is the table now. Clear a quest: one success notification, not
    two. Level up while clearing one: a heavy impact and then a success.
    Clear the last floor of a dungeon: the same heavy beat, even when the
    plan did not flag the floor as a boss.
49. The Gate is felt now. Hold it: the pill ticks while it is held and stops
    the moment it opens, and the reveal is as long as the rarity it won. A
    common pull says nothing at all; a rare one answers with a heavy impact
    and a success.
50. The Gate is the same for everyone. With TalkBack on, open the Gate and
    activate the button: it opens, and the press is felt the way a touch
    press is.
51. The interrupt only warns when it is waiting. Answer an interrupt, then
    open it again from the notice: it opens as a page and does not sound
    like an arrival.
52. The rest day is honest now. Buy a rest-day pass on a day where a quest
    has already expired: the quest stays expired, it does not turn into a
    dodge, and the day closes with the quests that were actually cleared.
53. A quiet day is labelled quiet now. Open a day, do nothing in it, and
    close it while another day still has a quest running: the digest says
    "opened, no activity", so the planner does not read a quiet day as
    evidence of ability.
54. The biggest floor is the engine's boss now. With a provider configured,
    ask for a day whose last floor is not flagged: the last floor is still
    the biggest one on Today, and clearing it is still the heavy beat.
55. The mood is read now. Close a day, tap "flat", and check the next
    night's prompt: the on-device tags carry low energy.
56. The reroll names its quest now. Buy a quest reroll in the Market and
    check that the sheet names the quest it is about to swap.
57. The card asks before it answers. Open a slider card: the Answer is dim
    until the slider is touched, and touching it at the minimum counts as
    the minimum. Open a ranking card: the Answer is dim until a row is
    moved, and the order the card was written in is never filed as the
    user's answer.
58. A tall card is still a card. Open a card with a long prompt on a small
    screen: the sheet scrolls, the Skip and the Answer stay reachable, and
    the close button stays at the top.
59. The letter is a page now. Run the Awakening: the letter arrives on a
    bone page with no Core, the text is set at body-l, the caret is ember,
    and the Continue button is the one thing on the page.
60. The switch tells the truth. In Settings, read the line under Auto-run
    with the switch off: it says the user closes the day themselves.
61. The trend is read out. With TalkBack on, open a stat with a history:
    the line says whether it is rising, falling or steady, and where it
    started and ended.
62. The empty collection says something. Open the Codex before anything has
    been won: it says the collection is empty and that the Gate opens the
    sets.
63. The override is a rule now. Set "Sick" in Settings with a provider
    configured, and ask for the day to be rewritten: the prompt asks for a
    day of at most 54 minutes and the validator refuses a day of 180. Set
    it with no provider at all, and the starter plan itself is the light
    one: two floors, no question card, no stake.
64. The sealed quests answer to the same rules. Read a plan whose hidden
    quest asks for twenty reps while an injury is reported: the plan is
    refused, and the error names the sealed quest.
65. The fallback is a fallback. With the model unreachable, the day that
    runs is the lighter version of the last one, and it still passes the
    validator it exists to satisfy — including under an override.
66. The review is restrained. Let the weekly review run and read the stats
    it wrote: at most one of them is new, and the ones the user already had
    still moved.
67. The dungeon does not repeat now. With a provider configured, ask for two
    days in a row and check that the second day does not carry the first
    day's chain. Check the same after a day has closed: the chain that ran
    yesterday is refused today.
68. The Gate opens one set at a time. Win one entry of a set, pull again and
    check that the pull lands in the same set. Finish the set and check that
    the next pull opens the next one.
69. The profile is on the page now. Open the memory after the Awakening and
    check that `user/profile.md` holds the goals, the constraints, what
    works, what fails and what to avoid, and that `world/stats.md` holds the
    first stats with their evidence.
70. The stats are in the prompt now. With a provider configured, let a night
    run and read the prompt: the stats are in it, with the evidence that
    moves them.
71. The needs are in the review now. Let a week pass and read the review's
    evidence: every day says which need it served and which needs its quests
    served.
72. The night is quiet now. With a provider configured, write a day whose
    contingency rule fires an interrupt at two in the morning: the interrupt
    does not appear.
73. The world bible is written now. Open the memory after the first night and
    check that `world/stats.md` holds the stats, that `world/codex.md` holds
    the sets and the collection, and that `world/lore.md` holds the relics
    with the hint that says how each one is earned.
74. The world survives the session now. Clear a quest and swipe the app away
    at once: the quest is still cleared when the app comes back. Fill the
    device's storage, or turn the storage off, and check that Settings says
    the app is not writing down.
75. The background is the design's background now. Look at the Space: the top
    of the screen is a shade lighter than the bottom, there is a grain over
    it that you can only see if you look for it, and nothing else decorates
    it. Leave the app open for half a minute: the grain drifts, and the Core
    breathes with it.
76. The motion is right now. Press a button: it shrinks and darkens. Open a
    sheet: it rises into place. Switch a setting: the track changes colour
    as the thumb travels. Drag the slider: the fill moves with the thumb.
77. The dock is alive now. Leave the app alone for three seconds: the dock
    fades. Touch anything at all — the screen, not the dock — and the dock
    comes back.
78. Reduced motion is honest now. Turn the system's reduce-motion setting on
    and open the app: the elements fade in without rising, the Core stops
    breathing, the background stops drifting, and the moment shows its words
    without the burst.
79. The field is right now. Tap into a field in Settings: the label shrinks
    upward, the field lightens, the caret turns ember, and the field is the
    height of one line and no more.
80. The notice leaves now. Buy something in the Market: the confirmation
    rises at the top, holds for two and a half seconds and goes.
81. The night survives a provider that is not the one the app was written
    for. Point the endpoint at a provider that refuses `max_tokens` or the
    structured-output mode: the call answers the refusal and asks again, and
    the day is written all the same. Paste the whole endpoint instead of the
    base: it is not asked for twice.
82. The night survives a bad connection. Turn the network off for a moment
    when the plan is written: the call is tried again, and the day is not
    yesterday's day made lighter.
83. The sleep is right. Check the health summary on an Android 8 phone and
    on a night that runs across midnight: the hours belong to the days they
    were slept in, and they are there at all.
84. The contrast is right now. With TalkBack on, open every screen: the
    quiet captions are readable, the placeholders say what the field is, and
    the ranking says which place each row is in.
85. The font scale is right now. Set the system font size to 130% and open
    every screen: the Space's line is whole, the buttons are whole, the
    chips are whole, the dock is whole, and the field's label does not land
    on the text.
86. The choices are choices now. With TalkBack on, open the Awakening and
    the Settings: the mode, the persona, the close time, the plan length,
    the reveal time and the override say "one of N" and say "checked" when
    they are picked.
87. The question card is a question now. With TalkBack on, open a card: the
    options are radios or checkboxes, the Answer button says what it
    answers, and the close button says "Skip the question".
88. The progress is heard now. Open the Gate with TalkBack on: the pity
    counter says what it is and how far it is. Open You: the Core says the
    rank, the level and the xp.
89. The notice is heard now. Buy something in the Market with TalkBack on:
    the confirmation is read when it appears, not missed.
90. The sheet is a sheet now. Open any sheet with TalkBack on: one close
    action, named for what it does, and no invisible button over the screen.
91. The fonts are safe now. Install on a phone with little storage and a
    slow disk: the app opens even if a font cannot be loaded, with the
    system sans standing in.
92. The ambient motion is right now. Leave the app on the Space for a
    minute: the grain drifts out and comes back over sixteen seconds, and it
    does the same after the app has been in the background and comes back.
93. The countdown is right now. Start a quest and watch the clock: it counts
    the seconds, and the Core's liquid rises with it.
94. The motion is on the UI thread now. Drag a ranking and a slider answer:
    neither list stutters while the finger moves.
95. The privacy is right now. Open Settings and read the Planner group: it
    names the host the day goes to. Put a plain http address in the endpoint
    and the app refuses it and says why.
96. The key is where it should be. Save a key, then read the app's files
    through the device: the key is not in them. Clear the key, save, and it
    is gone from the keystore too.
97. The notices are private now. Lock the phone and let an interrupt arrive:
    the lock screen says the app's name and nothing else.
98. The morning notice arrives on time. Turn the notices on: the app asks
    for the exact-alarm permission, and the row in Settings says whether it
    was granted.
99. The backup is off. Look at the app's backup settings: the app's data is
    not copied to the cloud, and a new phone starts empty.
100. The fonts still load. Install the app: the splash waits for the fonts and
    the text is drawn in Bricolage Grotesque and Figtree. The map now comes
    from the font packages' own modules, so this is the one thing in the app
    that has to be checked on a device after the test-coverage pass.
101. The override says what it does. Open Settings and turn on "Sick": the
    line under it says no stakes, no interrupts and no questions, and a
    question card does not arrive that day.
102. The ranking holds its places. Answer a ranking card, close the app and
    open it again: every option is on the screen once, in the order the
    user left it.
103. The colours still hold. Look at a screen with a stake and a screen with
    a reward: the clay is only ever the stake, the ember is only ever the
    reward, and a selected choice is bone and ink everywhere it appears.
104. The glyphs are all there. Open the dock, the Gate, the Market and the
    cards: every icon is drawn, and none of them is a blank square.
105. The day is closed once. Close a day, then close it again from the Space
    or from the background worker: the second close must change nothing, and
    the history must hold one digest for the date, not two.
106. The day is not reopened. With the day live, let the background worker or
    the reveal play the plan again: the day must not lose the work that was
    already done, and a closed day must stay closed.
107. The rewrite stays in its day. With a two-day plan and a mid-day rewrite
    on the first day: the rewrite's quests must not take the second day's
    ids, and the second day's quests must still be waiting in the book.
108. The world survives a broken file. Write nonsense into the world's stored
    file — a negative purse, a day keyed wrongly, a card queued twice — and
    open the app: it must open, the broken parts must be put back, and the
    history must still be there.
109. The day closes with a slow phone. Grant Usage Access and Health Connect
    on a device where the health provider is slow: Complete Day must still
    close the day, and the digest must simply have no health numbers.
110. The interrupt arrives with a slow phone. Make the overlay permission
    slow to answer: the takeover must still open, with the System's line and
    the quest.
111. One night, one call. Point the app at a provider that answers slowly,
    leave it open for five minutes: the app must not call the model over and
    over, and the planning line must come off when the call ends.
112. The background worker and the app. Turn auto-run on, leave the app open
    at the auto-run time, and clear a quest in the same minute: the worker's
    write must not throw the cleared quest away, and the closed day must
    stay closed.
113. The reveal survives a bad night. Point the app at a provider that is
    down, let a day close and come back in the morning: the fallback day
    must show its Plan reveal like any other day.
114. The distillation is worth the call. With a provider configured, run the
    Awakening and read the profile: it must carry what the letter said, and
    a provider that answers with nothing must not mark the letter as read.
115. The votes are kept. Clear a quest, close the day, and open
    `user/identity.md` in the memory: the vote of the cleared quest must be
    there, and the next night's prompt must carry it.
116. The contract holds. Add a field to the plan type without adding it to
    the schema (or the other way round): the compiler must complain, so the
    two can never drift apart again.
117. The window is a queue now. Let a week pass and check the Space: every
    title the week earned gets its own moment, one after the other, and a
    class waits behind the titles instead of taking their place.
118. The boost reaches a partial quest. Buy an xp boost, clear a quest only
    in part inside the window: the xp it pays is the boosted xp, and the
    same quest outside the window pays the plain xp.
119. The exchange never sells what you have. Win every rare entry of the set
    the Gate is working on and look at the Market: the shard exchange is
    refused and says why, and the shards stay in the purse.
120. The market is honest before the money. Open a reroll for a quest the
    day no longer has: the sheet says why the Buy is dim, and the coins are
    never offered for something the code cannot deliver.
121. The shield does what it was bought for. Buy a streak shield, miss a
    day in Hard: the day is gone, the streak survives and the purse is
    untouched. A quest stake is never absorbed by the shield.
122. A finished set ends in something. Finish every entry of a set in the
    Codex: the Space shows the title of the set's keeper, and the world
    bible holds it with every other title.
123. The level keeps counting. Read the line under the Core on You: it is
    the XP inside the level and the XP the level needs, and the level never
    stops counting while the XP climbs.
124. The contract is the app's. Read the frozen prompt in
    `src/ai/prompts/frozen.ts`: every act it names is a tool the app has,
    and the validated tier says what code actually checks.
125. A class does not turn over every week. Let the weekly review run twice:
    the second class is refused until a week has passed and ten quests have
    been cleared since the first, and the refusal is in the event log.
126. A set keeps its name and its size. Let the review name a set, then let a
    later review try to rename it or shrink it: the Codex screen shows the
    name it was given and the set is finished only when every entry of it is
    won.
127. The first stats are three. Run the Awakening with a provider that
    answers with twelve stats: the You screen shows three.
128. The streak tells one story. Leave the app for two days, come back and
    read the Return screen, then close the day you had left open: the
    Return screen says two days are missed and the streak is not one. With
    a streak shield bought, the missed day is absorbed and the streak
    survives.
129. The week the loss belongs to. Be away across a week boundary in Hard:
    the days of the first week are charged against that week's cap and the
    day of the second week against its own, and the event log says which
    week each loss was priced in.
130. The deadline stays on its day. Take a quest written "finish by 21:00"
    at 23:00: it is already over, it cannot be taken on, and the purse is
    untouched. A quest taken at 20:00 keeps its 21:00.
131. The two minutes are two minutes. Tap the two-minute version at half
    past eleven: the clock says two minutes, not zero, and it does not run
    through the night.
132. The events belong to the day. Close a day at 23:59 and read the day's
    journal: the close is filed under that day, not under tomorrow.
133. The chain is a chain now. With a provider configured, ask for a day whose
    chain has a floor that names another chain: the plan is refused, and the
    error names the floor. Ask for a chain that shuts at noon with a floor due
    at 21:00: the plan is refused, and the error names both clocks.
134. The chain waits for its condition. Ask for a day whose chain waits for a
    quest the day does not have: the plan is refused. Ask for one that waits
    for a quest the day does have: the chain is shut until that quest is
    cleared, and Today says what it is waiting for.
135. The chain opens when it is open. Play a day whose chain has a window, and
    open the app inside it and outside it: outside, the first floor is locked
    and the screen says when the chain opens. A floor taken on before the
    window shut keeps its work.
136. The chain pays for itself. Clear every floor of a chain: the purse shows
    the chain's reward on top of the floors'. Clear all but the last and
    finish the last only in part: the chain's reward is not paid.
137. The rank is the user's. Read the letter beside the chain's name on Today:
    it is the rank the user holds, and a new user's starter day is an E-rank
    chain.
138. The ids do not collide. With a provider configured, ask for a day with two
    question cards under the same id: the plan is refused, and the error names
    the card. The same for a contingency rule and a market item.
139. The date is a day. With a provider configured, ask for a day and check the
    book: every plan is filed under a date that exists.
140. The night window is a window. With a provider configured, ask for a chain
    that runs from 22:00 to 04:00: the plan is accepted, and the chain is
    open in the evening and shut in the morning.
141. The planner reads snippets. With a provider configured, let a night run
    and read the prompt the app sends: it must carry the matched lines of the
    past notes and not the whole files. A file of raw history must not be
    in it, and neither must the frozen rules.
142. The handoff is read. Let a day close, then let a night run, and read the
    prompt: it must carry the line the day close wrote — the focus, the
    cleared quest, the dropped one, the mood and the user's own words.
143. The planning run leaves a handoff. Let a night run and open the memory:
    `scratch/notes-to-self.md` must name the day that was planned and what
    was planned for it, and a day that already had a plan must not be
    handed off twice.
144. The log keeps its history. Let the events log fill past sixty lines:
    it must roll over to sixty, not fall to five, and the newest line must
    be inside the section the log is named after.
145. The file says what it is. Open any file in the memory and read its
    first line: it is the one-line description header, and the MAP's
    description for it is the same line.
146. The days that look like this one. With a provider configured, let a
    night run after a day that had a clear focus and a clear failure: the
    prompt must carry the past days that look like the one that closed, and
    say what came of them.
147. The grant is the truth. Open Settings on a phone where Usage Access
    was never granted: the row must not say "Granted". Grant it in the
    system settings, come back, and the row must say granted and the day
    must carry the minutes.
148. The health signal works. On a phone with Health Connect installed,
    grant the two permissions in Settings: the row must read granted, and
    the closed day must carry the steps and the sleep.
149. The takeover is a takeover. Let an interrupt arrive while another app
    is in front: the whole screen must be the System's field, and the app
    behind it must not show through above and below.
150. The answer belongs to the question. Let one interrupt arrive, answer
    it, and let a second one arrive later: the second answer must settle
    the second interrupt, and the first must already be settled.
151. One question at a time. Let two interrupts be armed on the same day:
    the second must wait for the first to be answered, not replace it.
152. The stakes are a loss. Let an interrupt arrive and read the takeover:
    the stakes must be clay there as they are in the app.
153. The permission question comes back. Turn the health signal on and
    leave the permission screen open for a minute: the switch must settle
    on its own rather than waiting for ever.
154. The override belongs to one day. With a two-day plan length and a
    provider configured, set "Sick" and read the prompt: the sick day must
    be named, the second day must be told the normal cap, and the second
    day must not be refused for being too long.
155. The override reaches the day it was set on. Set "Sick" before the day
    opens, with a two-day plan length: tomorrow's plan must be a normal
    day, and the starter plan that fills a gap must be a normal day too.
156. The day that has not opened can still be rewritten. Set "Sick" before
    the day opens, with a provider configured: the plan waiting in the
    book must be replaced by the lighter one, and the day must open with
    the lighter day.
157. The day bends with no model. Set "Sick" with no provider at all, in the
    middle of a day: the quests must be shorter and fewer, the work already
    started must be untouched, and the day must still hold a chain.
158. The shelf goes down with the day. Close a day and open the Market: the
    shelf must be empty, and a rest-day pass for the day that just closed
    must be refused with the coins still in the purse.
159. The handoff covers the window. Let a two-day night run and open the
    memory: `scratch/notes-to-self.md` must name both days, and a starter
    day must say it is a fallback.
160. One clock. Set an override and buy something in the same minute, and
    read the day's ledger: the spends must all be filed under one day.
161. The clock is the engine's. Take a quest, let its clock run out while
    the window is open, and press Done: the quest must expire, not be
    completed, and the stake must be paid once.
162. The clock says the same thing twice. Do the same with the app in the
    background and with the app in front: the answer must not depend on
    which one the user was looking at.
163. The late line is spoken. Let a quest run out of time with the window
    open: the System must say the line the plan wrote for that moment, not
    only "The clock ran out."
164. The countdown moves. Accept a quest and read the clock without
    starting it: the number must go down.
165. The smaller version is worth less. Take the two-minute version and
    clear it: the purse must show a quarter of the written reward, and no
    stake may sit beside it.
166. The smaller version is the same door. Open a locked floor and take the
    two-minute version: the floor must stay locked.
167. Two screens, one truth. Take the two-minute version and go back to
    Today: the row must show the smaller title, the smaller target and the
    smaller clock.
168. The stage runs everywhere. Open the Plan reveal and wait on it: the
    timers must keep running, the sealed events must keep being evaluated,
    and the interrupt must still arrive while the reveal is on screen.
169. The beat ends by itself. Let the Plan reveal play and do not touch the
    phone: it must move on by itself, in under two and a half seconds.
170. The dock does not stack. Move Space → Today → Space → Vault and press
    back: the stack must hold one copy of each destination, and back must
    leave the app rather than walk through dead copies of the same screens.
171. The ceremony leaves no copy. Close the day and press back: the Space
    must not be there a second time.
172. The tap that starts the app. Kill the app, wait for an interrupt notice,
    tap it and open the app: it must open on the interrupt, once, and the
    notice must not open the screen a second time.
173. Coming back is coming back. Put the app in the background for a day,
    come back: the days the user was away must be marked and the Return
    screen must open.
174. No day before the Awakening. Open the app on a fresh install and sit in
    the Awakening for a minute: no day may be written before it is done, and
    the day that follows must be built from the answers that were given.
175. The copy is put back. With a provider configured, ask for a day whose
    quest title is written in capitals and whose reply line ends in an
    exclamation mark: the day must still open, the title must be in sentence
    case, the line must end in a full stop, and the next night's prompt must
    carry the note that says what was wrong.
176. The persona keeps its voice. Run the app in the cute persona and let the
    model write a reply line with one exclamation mark: it must keep it, and
    the System voice must lose it.
177. The currency agrees with its number. With TalkBack on, open a quest that
    pays one key and the Market's Gate row: both must say "1 key", and the
    Gate must say "4 keys" once there are four.
178. The market says what happened. Buy a shard exchange and read the
    confirmation: it must say that a collectible was added to the Codex, and
    not "Bought."
179. The insight is a fact. Clear two or three quests in the same two-hour
    window over a week, close the day, and read the line under the tally: it
    must name that window, and it must not say "Everything cleared."
180. The starter day keeps the rules. Open the app with no provider at all:
    the two-minute version of a quest must have a title of four words or
    fewer, and no line on the Space may be in capitals.
181. The app and the glossary agree. Collapse a dungeon and read Today: it must
    say "The dungeon collapsed." and not "The chain broke.", and a floor shut
    for its window must say "The dungeon opens at" with the hour in it.
182. The model writes the word the screen shows. With a provider configured,
    ask for a day and read the prompt that goes out: it must teach the word
    "dungeon", and the name of the field it writes into must be the same
    word.
183. The old world still opens. Install a build that wrote the market effect
    under the old name, upgrade, and open the Market: the shelf must come
    back with the effect renamed, and nothing else on the shelf may change.
184. The measurements agree. Open the Space, Today, the Market and the Vault
    on a phone at 130% font scale: a row must be at least a thumb tall, the
    glyphs must not change size between screens, and the card on the Vault
    must be the same size as the card in the Gate's reveal.
185. The focal card is one card. Open the Space with a title earned, open the
    Gate after a pull and open the Vault: each must show one bone card, and
    no screen may show two.
186. The primary action is in the thumb's reach. Open the Market and scroll to
    the bottom of the shelf: the button that buys must still be under the
    thumb, and it must not have scrolled away with the items.
187. The plan keeps its state. Close a day, then let the background worker or
    the reveal play that day's plan again: the day must not reopen, and the
    work that was already done must not be thrown away. Read the world's plan
    states: a day that is live is `active`, a day that was rewritten is
    `amended`, a closed day is `closed`.
188. The week marks its days. Let the weekly review run and read the world's
    plans: the plans of the days the review read must be `reviewed`, and a
    day it did not read must still be `closed`.
189. One number for the wait. Read the code for the time a device is given to
    answer the usage and the health reads: it must be the one the deadline
    module holds, not a second number beside it.
190. The build says what it is. Install a build with no Android bridge in it
    and open Settings: the overlay row must say "Not in this build", it must
    not offer a tap, and the group must say that the signals and the overlay
    are not in this build.
191. The permissions keep up. Open Settings, tap "Interrupt overlay", grant it
    in the system settings and come back: the row must say "Granted". Revoke
    it and come back: it must say "Not granted" again. The same for the
    battery exemption and the exact alarms.
192. The goals row is readable. Write three goals in Settings: the row must
    say how many there are, and it must not run off the end of the line.
193. The worker tells the truth. Turn auto-run on on a device where the
    background worker cannot be registered: the line under the switch must
    say the worker could not start, and it must not say the day closes
    without you.
194. The consent follows the device. Grant Usage Access, let the app read the
    day's minutes, then revoke the permission in the system settings and come
    back: the switch must be off, the minutes must be gone from the world,
    and no scroll interrupt may fire on them.
195. A refused mode change is a refusal. Run the Awakening and try to set a
    mode the lock-in forbids: the Awakening must stay on the mode scene and
    say why, and the world must not hold the mode the user did not choose.
196. The number and the noun agree. Take a quest with one minute left and
    read the Space: it must say "1 minute left." and not "1 minutes left."
    Miss one day and read the Return: "1 day missed." Let an interrupt fire
    on a one-floor condition: "1 floor is down."
197. The day is named as it is. Open a day with no dungeon and read the
    Space: it must say how many quests today, not how many floors. Reveal a
    sealed quest and read it again: the shape of the day must not change.
198. The user's word bends the day. With a provider configured, set the
    override to "Sick" on a day that is over the ceiling: the day must get
    smaller at once, whether or not the model answers, and the day's wake
    budget must not have moved.
199. The close tells the truth. Close a day, then close it again: the second
    close must not read the device, must not run the ceremony, and must not
    write a second digest.
200. The screen does not celebrate what did not happen. Open a quest whose
    deadline has already passed and tap "Done": there must be no "Quest
    complete", no reward chip, and no haptic for a quest that was not
    completed.
201. The numbers agree. Clear a quest on a critical roll and read the quest
    window and then the ceremony: both must show the same xp, the same gold
    and the same key. Clear one only in part and check that both show half.
202. The unit agrees with the target. Take a quest whose target is one squat
    and read Today and the quest window: both must say "1 squat" and not
    "1 squats".
203. A cost of nothing is not shown. Buy a streak shield, miss a day, and
    read the Return screen: no "0 xp lost" and no "0 gold lost" may be
    drawn, and the line must say that the shield held the streak.
204. The streak has one name. Read the Space's caption and then its
    long-press: both must say "3 days in a row".
205. The Return screen offers a day that exists. Close a day, leave the app
    for two days, come back: the button must offer the next day, not a
    ceremony for a day that was never opened.
206. The numbers are read out. With TalkBack on, open a quest that pays 90
    xp and the Market's buy sheet: the first must say "90 xp" and the
    second must say the price with its currency, not a bare figure.
207. The app opens on the user history. Kill the app and open it again: the
    first screen must show the user own level, streak and collection, not an
    empty world that is about to be replaced.
208. A slow device is not a broken one. Fill the device storage until the
    read cannot finish, open the app: it must say it could not read its save,
    it must not write over the file that is there, and the one action must
    ask the device again.
209. The empty world is not drawn. Open the app on a fresh install: the Space
    must never be painted — the Awakening comes first.
210. The dock is not a door to nothing. With the save unreadable, the dock
    must not be drawn, and the Space must not say "Nothing scheduled."
211. The planner settings are the device settings. Point the app at a model,
    fill the device storage, save: the app must say the write failed and keep
    talking to the model it was using, not the one it could not save.
212. The System waits after a no. Let an interrupt arrive and decline it: the
    next interrupt of the day must wait for the cooldown, and the world must
    carry the moment it was refused.
213. One moment, one charge. With a provider configured, ask for a day whose
    rule fires an interrupt that has a window of its own: the day's ledger
    must show one interrupt, not two, and the System must not speak twice.
214. The takeover stops offering a choice. Let an interrupt arrive, accept it
    and let its clock run out: the takeover must say the moment is over, and
    the Accept and Decline must not be there.
215. A rewrite keeps the card. Open the Space with a card waiting and let a
    rewrite happen: the card must still be asked, and the question screen
    must be able to open it.
216. The System says what happened. Let an interrupt fire on a day with a
    quest of its own: the line must say a quest is done and not that a floor
    is down.
217. The sealed content belongs to its day. Leave a day open, come back the
    next morning: no interrupt of the day before may arrive, and the return
    flow must offer the day that is open.
218. The moment is written down. Close a day that carried an interrupt and open
    the day's journal: the event log must say that the System spoke, and say
    what it spoke about.
219. The prompt offers what the user opened. With a provider configured and
    Usage Access not granted, read the prompt that goes out: it must offer
    self-report alone, and it must say that Usage Access is not shared. Grant
    the permission and read it again: usage-data is on the list.
220. The standalone quest stands on its own. With a provider configured, ask for
    a day with a quest outside the dungeon: the plan must be accepted, and the
    quest must carry no floor id.
221. The template is a plan. With a provider configured, ask for a day and read
    the template in the prompt: it must show a dungeon with two floors, a
    standalone quest, a sealed card with slider bounds, and the cooldown the
    code keeps.
222. The rules are taught. With a provider configured, ask for a day with two
    question cards under the same id: the plan must be refused, and the error
    must be one the prompt warns about — the ids of a day are each their own.
223. The persona is one. Run the weekly review and the Awakening with a
    provider configured, and read the system prompt of each: both must carry
    the voice, the rules and the examples of the persona.
224. The frozen prompt carries the world. Read `src/ai/prompts/frozen.ts`: it
    must name the modes, the states, the economy and the screens.
225. No prose, no fence. With a provider configured, let the weekly review run
    and read the answer: it must be one JSON object, and the distillation of
    the letter must be too.
226. A spoken interrupt is not a silence. Let the System fire an interrupt
    and check that it may fire another one: the second must not wait out a
    four-hour cooldown. Decline an interrupt and check that the next one
    does wait.
227. One interrupt, one speech. Let one interrupt fire twice out of one
    budget: the System must not speak it twice, and the day's ledger must
    show one interrupt.
228. The user's words are safe. Fill `user/profile.md` until it is full, then
    answer a question card: the goals, the constraints, what works, what
    fails and what to avoid must all still be there, and the answer must be
    filed in `user/answers.md`.
229. The titles are all there. Earn enough titles to fill
    `world/classes-titles.md` and check that the last one is still in the
    file and in the Vault.
230. The stage is honest. Close a day and open `quests/active.md`: it must
    say that nothing is on the stage, not list the day that was closed.
231. The core files are the code. Open `core/personas/system.md` and
    `core/rules.md` in the memory: the guide must match the one the prompt
    sends, and the safety floor must match the one the prompt carries. No
    file may point at `docs/plan.md`.
232. The mirror is behind, not lost. Make the device refuse the memory write
    (fill the storage) and clear a quest: the day must still be there when
    the app opens again, and Settings must say the write failed.
233. The notes are in their sections. Write a note into `user/profile.md` and
    read the goals and the schedule: the note must be in the goals and not
    in the schedule.
234. The gated acts are the app's. Read the frozen prompt: it must say the
    app issues the gated acts from the sealed content the model wrote into
    the plan.
235. The worker leaves the app's work alone. Turn auto-run on, clear a quest in
    the same minute the auto-run time arrives, and check that the cleared
    quest is still cleared after the worker has run.
236. The world is not busy. Read the world's stored file after a planning call:
    it must not carry a flag that says the app is planning, and the Space must
    still say "Planning." while the call is in flight.
237. The layers hold. Add an import that crosses a layer — the theme into the
    engine, the domain into a component — and the test suite must fail and
    name the file and the line.
238. The tiers are the engine's. Add a fifth rarity to the engine's list: the
    compiler must complain that the theme has no colour for it, and the test
    must say the same.
239. The ids are held to a shape. With a provider configured, ask for a day
    whose quest id is "Morning Walk": the plan must be refused, and the error
    must say what an id may look like. Ask again and write it as the prompt
    says: the plan must be accepted.
240. A title is one line. With a provider configured, ask for a day whose
    quest title carries a line break: the day must open, the title must be on
    one line, and `user/identity.md` must hold one record for that quest and
    not a second one written in the app's voice.
241. The marks that are read but not seen are gone. Ask for a title that ends
    with a zero-width space or a right-to-left override: the screen must show
    the words in the order they were written, and the file must hold the
    words without the marks.
242. A note is one line. Let the validator warn about a plan and read the
    prompt that goes out: every note must be a single line, and no note may
    open a section of the prompt.
243. An answer is one answer. Answer a question card with two lines: the
    memory must hold one answer, not two.
244. The old save is clean. Install a build that wrote a plan with a line
    break in a title, upgrade, and open the day: the title must be on one
    line, and nothing else about the day may change.
245. The review is asked for a review. With a provider configured, let the
    weekly review run and read the request that goes out: it must carry the
    review's own shape and not the plan's, and the answer must be a review.
246. The letter is asked for a profile. Run the Awakening with a provider
    configured and read the request that goes out: it must carry the
    profile's own shape, and the answer must be a profile and not a day.
247. The bounds travel. Read the review's shape that goes out: a summary must
    be bounded at 1,200 characters and a pattern at 400, and the shape must
    carry no keyword a provider may refuse.
248. An empty answer is refused, and the model knows it. Read the review
    prompt and the Awakening prompt: both must say that an answer with
    nothing in it is refused.
249. The record of the user is the record of two writers. Write a letter, let
    the System read it, and open Settings: the Goals sheet must hold only the
    goals the user wrote, and the record sheet must hold the lines the model
    wrote, apart from them.
250. The user's words are never overwritten. Write a baseline in the
    Awakening, let the distillation run, and read the profile: the baseline
    must still be the user's, and the model's version must be in the reading.
251. A rewritten letter is read again. Rewrite the letter and open the record
    sheet: it must say the reading is from an earlier letter, and the next
    distillation must replace the reading rather than add to it.
252. A line can be taken back. Open the record sheet and remove one line: it
    must be gone from the record and from the planner's view, and the rest of
    the reading must stay.
253. Only the profile the model reads leaves the phone. Read the request that
    goes out at night: it must carry the letter, the goals, the baseline, the
    schedule and the model's lines, and no id, no timestamp and no flag.
254. The review reads what it needs. Read the request the weekly review goes
    out with: it must not carry the raw archive, and the whole must be
    bounded.
255. An answer survives. Answer a card whose reason is about a work: the
    answer must still be there after the next profile write, and the prompt
    must teach the kinds the filing depends on.
