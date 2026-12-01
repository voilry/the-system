# THE SYSTEM — Bug & Finding Log

*Living document. Every bug found during the audit is recorded here with the
file, the symptom, the root cause, the fix and the verification. New findings
are appended; resolved findings keep their entry and gain a `Fixed` marker so
the history survives context loss.*

**Source of truth:** `docs/plan.md` (behaviour) and `docs/design.md` (visual).
**Status legend:** `Open` · `In progress` · `Fixed` · `Deferred` · `Won't fix`

---

## Index

| ID | Area | Summary | Status |
| --- | --- | --- | --- |
| B-001 | state/store | `requestPlan` captures stale `state`/`memory` | Fixed |
| B-002 | state/store | Concurrent plan requests are not serialised | Fixed |
| B-003 | app/index | `ensureTodayPlan` effect can loop | Fixed |
| B-004 | app/complete-day | `closeDay` computes the earned tally after the close | Fixed |
| B-005 | engine/world | `evaluateSealedEvents` reveal path is incomplete | Fixed |
| B-006 | app/today | Floor lock / boss ordering is not enforced in the UI | Fixed |
| B-007 | app/question | Ranking and slider bounds are not clamped | Fixed |
| B-008 | app/gate | Hold-to-open does not gate on hold completion | Fixed |
| B-009 | app/market | Two-tab layout loses the selected tab state | Fixed |
| B-010 | app/awakening | "1 of 7" step counter contradicts design.md | Fixed |
| B-011 | app/you, app/codex | Empty states are missing | Fixed |
| B-012 | state/store | `closeDay` reads stale settings for signal collection | Fixed |
| B-013 | engine/digest | The day digest always reported zero rewards and penalties | Fixed |
| B-014 | engine/gates | The Gate pool was empty, so the Gate and Codex were dead screens | Fixed |
| B-015 | engine/gates | A pull could fall back to a rarity *above* the drawn one | Fixed |
| B-016 | engine/world | The floor lock lived only in the UI, so the engine allowed it | Fixed |
| B-017 | engine/world | Question cards were written but never delivered | Fixed |
| B-018 | engine/world | Market items were listed but bought nothing | Fixed |
| B-019 | engine/market | `access-unlock` was sellable but had no implementation | Fixed |
| B-020 | state/store | `pullGate` / `buyMarketItem` returned a stale result | Fixed |
| B-021 | state/store | The world mirror lagged one render behind the actions | Fixed |
| B-022 | engine/budgets | `timerMinutes` had an identical ternary on both branches | Fixed |
| B-023 | ai/planner | `runWeeklyReview` was defined but never called | Fixed |
| B-024 | memory | The closed day was never written down, so the planner had no memory | Fixed |
| B-025 | app/gate | The nested `Pressable` inside a `Button` broke the hold gesture | Fixed |
| B-026 | app/gate | An empty pool rendered a blank reveal card | Fixed |
| B-027 | app/today | The Space showed a plan written for another day | Fixed |
| B-028 | hooks/lifecycle | Sealed rules only evaluated when the app returned to the foreground | Fixed |
| B-029 | app/complete-day | The Complete Day screen read the wrong day in the return flow | Fixed |
| B-030 | app/quest | The quest screen accepted and started in one tap with no floor guard | Fixed |
| B-031 | state/store | `useDayTick` was dead code that shadowed the lifecycle tick | Fixed |
| B-032 | domain/selectors | The Space offered a locked floor as the way in | Fixed |
| B-033 | engine/world | A skipped question card came back later in the day | Fixed |
| B-034 | services/scheduler | The auto-run worker closed the day before the auto-run time | Fixed |
| B-035 | services/scheduler | The auto-run worker left the next day unplanned when the provider failed | Fixed |
| B-036 | services/scheduler | The auto-run worker never wrote the closed day into the memory | Fixed |
| B-037 | app/market | The buy sheet never said what the item did | Fixed |
| B-038 | app/market | An empty shelf rendered a blank grid | Fixed |

---

## B-001 — `requestPlan` captures stale `state` and `memory`

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** `requestPlan` is created inside a `useMemo` whose dependency list
includes `state` and `memory`. The closure therefore holds the values from the
render in which the memo was computed. When a plan request is started right
after a quest completion (a state change), the planner receives the world as it
was *before* the completion, so the nightly plan is written against stale
history and stale needs.

**Root cause.** The async body reads `state`/`memory` from the closure instead
of reading the current value at call time. `update()` is already functional, so
the surrounding code is written as if this were safe.

**Fix.** Read the latest world through a ref that is updated on every render,
and pass that snapshot into `planNextDay`.

**Verification.** `npx tsc --noEmit`; new unit test for the planner input
snapshot.

**Resolution.** The store now keeps a synchronous mirror of the world
(`stateRef`), advanced inside `update` itself. The planner reads the mirror,
not a render's closure. The actions memo depends only on `update`, so the
action list is stable for the life of the provider.

---

## B-002 — Concurrent plan requests are not serialised

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** `requestPlan` can be called more than once at the same time
(lifecycle hook plus the `ensureTodayPlan` effect, or the user tapping
"generate" twice). Both calls set `planning: true`, both call the provider, and
whichever finishes last wins — the two plans are activated on top of each
other, resetting the quest runtimes of the day mid-flight.

**Root cause.** No in-flight guard and no cancellation. `planning` is set but
never checked before starting.

**Fix.** Keep an in-flight promise/ref; a second call returns the first call's
promise. On success, activate only if the day is still un-planned.

**Verification.** `npx tsc --noEmit`; new unit test asserting a second call
does not issue a second provider request.

**Resolution.** `planRequestRef` holds the single in-flight promise. A second
caller awaits the first and returns. The activation guard checks
`previous.plans[date]` so an existing plan is never overwritten. If the
provider throws or returns nothing, the starter plan runs the day instead of
leaving the world dark.

---

## B-003 — `ensureTodayPlan` effect can loop

**File:** `app/index.tsx`
**Status:** Fixed

**Symptom.** The effect depends on `state.plans`, and `ensureTodayPlan` writes
into `state.plans`. Because the identity of `state.plans` changes on every
plan activation (and on every unrelated state update that spreads `plans`), the
effect re-runs. It is guarded by "does today have a plan", so it stops after
the plan lands — but if the plan fails to activate (provider error with no
fallback) the effect re-runs on the next state change and burns another
provider call.

**Root cause.** Effect dependency on a broad slice plus no "attempted" flag.

**Fix.** Track the attempt per date in a ref and only attempt once per date
per app session.

**Verification.** Manual review; `npx tsc --noEmit`.

**Resolution.** The Space keeps an `attemptedRef` keyed by the local date
key. One attempt per date per session, and the request is skipped entirely
when the day already has a plan.

---

## B-004 — `closeDay` in the Complete Day screen computes the tally after the close

**File:** `app/complete-day.tsx`
**Status:** Fixed

**Symptom.** The screen wants to show "you earned N XP". The earned value is
computed *after* `closeDay` has already run, so it reads the post-close
economy and the number includes penalties that were just applied, making the
celebration line wrong or negative.

**Root cause.** Order of operations in the screen: the close is dispatched
before the reward read.

**Fix.** Snapshot the economy before closing, compute the delta, then close.

**Verification.** `npx tsc --noEmit`.

**Resolution.** The ceremony no longer duplicates the reward maths. The engine
exposes `dayRewards(quests, runtimes)`, which returns the paid xp, gold and
keys for the day (the roll multiplier applied, half for a partial). The screen
reads that helper, so the ceremony and the digest always show the same
numbers. The close itself is dispatched only when the user taps "Close the
day", after the debrief.

---

## B-005 — `evaluateSealedEvents` reveal path is incomplete

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A contingency whose effect type is `reveal` may point at a sealed
event that carries only a quest, only a question, or both. The current code
`continue`s out of the rule loop as soon as one payload is missing, so:

- A `reveal` rule pointing at a question-only event is skipped entirely and
  the rule is still marked `fired` — the question never appears.
- A `reveal` rule pointing at a quest-only event marks the rule fired but
  never adds the question payload of the same event.
- `revealed.add(event.id)` is called inside each branch, so an event with both
  a quest and a question only gets the question branch skipped because the id
  was already added.

**Root cause.** The two branches share one `revealed` set and use `continue`
rather than independent checks.

**Fix.** Handle the quest and question payloads independently; only mark the
rule fired when the event actually exists; add the event to `revealed` once,
after both payloads are handled.

**Verification.** New unit test in `tests/world.test.ts`.

**Resolution.** The reveal branch now resolves the event once, then handles the
quest payload and the question payload as two independent steps. A rule is
marked `fired` only when the event existed and at least one payload was
delivered. The event id is added to `revealed` once, after both payloads have
been handled. Three tests cover this: a question-only event, an event with
both payloads, and a rule that points at a missing event.

---

## B-006 — Floor lock / boss ordering is not enforced in the UI

**File:** `app/today.tsx`
**Status:** Fixed

**Symptom.** The dungeon floors are listed on the Today screen, but the lock
state shown to the user is derived from the dungeon runtime only in part. A
floor that is not the current floor index is not visibly locked, and a boss
floor is not presented as the final floor.

**Root cause.** The UI reads `dungeonRuntimes[dungeon.id].currentFloorIndex`
but does not compare it against each floor's position.

**Fix.** Derive a locked flag per floor from the runtime's `currentFloorIndex`
and the dungeon state, and present the boss floor as the last floor.

**Verification.** `npx tsc --noEmit`; visual review against `design.md` §15.4.

**Resolution.** The Today screen derives a locked flag per floor from the
dungeon runtime's `currentFloorIndex`. Locked floors are dimmed and not
pressable. The boss floor is identified by `Quest.isBoss` or, failing that,
the last floor of the dungeon, and it is always shown last with a distinct
scale. Sealed quests only appear once they have been revealed. The engine
enforces the same rule (see B-016).

---

## B-007 — Ranking and slider bounds are not clamped

**File:** `app/question.tsx`
**Status:** Fixed

**Symptom.** The need-weight sliders can be dragged past 0 and 100 and the
stored value can be negative or above 100, which later feeds the needs map and
the plan budget.

**Root cause.** The slider's `onValueChange` writes the raw value.

**Fix.** Clamp to `[0, 100]` and round to an integer before writing.

**Verification.** `npx tsc --noEmit`.

**Resolution.** The slider is clamped to the card's own `min`/`max`, rounded to
the card's `step`, and forced to an integer before it is written. The fill
percentage is computed from the bounds rather than from a hard-coded range.
The ranking answer now reorders by moving the picked entry to the top of the
list, which is what the card asks for. The hidden reason is no longer shown
as the title. The Answer button is disabled when a multi-select or short-text
answer is empty, and Skip calls the new `skipQuestion` action.

---

## B-008 — Hold-to-open does not gate on hold completion

**File:** `app/gate.tsx`
**Status:** Fixed

**Symptom.** The Gate pull is gated by a hold gesture, but the pull fires as
soon as the press starts (or on release regardless of how long the hold was),
so a tap can pull a Gate.

**Root cause.** The animation progress and the action are not linked.

**Fix.** Only trigger the pull when the hold progress reaches 1, and cancel
the pull if the gesture is released early.

**Verification.** `npx tsc --noEmit`.

**Resolution.** The Gate now has a real hold. `onPressIn` starts a 800 ms
timer and drives the shared value to 1; `onPressOut` cancels it and springs
back to 0. The pull only fires from the timer callback, so a tap can never
open the Gate. Releasing early cancels. The pull reports the item's actual
rarity (see B-015).

---

## B-009 — Two-tab layout loses the selected tab state

**File:** `app/market.tsx`
**Status:** Fixed

**Symptom.** The Market screen shows two tabs (stock and effects) but the
selected tab resets on every re-render caused by a state change, and the tab
affordance is a text row rather than the segmented control the design calls
for.

**Root cause.** Tab state is not held in a dedicated piece of state, or the
component remounts.

**Fix.** Hold the tab in local state that survives the re-render and render
the segmented control with the proper role and selected state.

**Verification.** `npx tsc --noEmit`; review against `design.md` §15.9.

**Resolution — corrected diagnosis.** The tab state was already local
`useState` and the tab buttons already carried `accessibilityRole="tab"` and
`accessibilityState={{ selected }}`. The real defect was that the *container*
had no `accessibilityRole="tablist"`, so a screen reader announced two loose
tabs rather than a tab group. That is fixed. The screen also now surfaces the
error result from `buyMarketItem` (see B-018) instead of closing the sheet
silently when a purchase fails.

---

## B-010 — "1 of 7" step counter contradicts design.md

**File:** `app/awakening.tsx`
**Status:** Fixed

**Symptom.** The Awakening screen shows a step counter ("1 of 7"). The design
brief says the Awakening has no step dots and no progress furniture — the
System simply asks the next question.

**Root cause.** The counter was added for orientation.

**Fix.** Remove the counter and rely on the copy.

**Verification.** Review against `design.md` §15.12.

**Resolution.** The counter and its style block are gone. The Awakening asks
one question at a time with no progress furniture.

---

## B-011 — Empty states are missing on You and Codex

**File:** `app/you.tsx`, `app/codex.tsx`
**Status:** Fixed

**Symptom.** With a fresh world the You and Codex screens render an empty
region with no explanation of what will fill it.

**Root cause.** The screens assume data exists.

**Fix.** Add an empty state that explains what fills the screen and what to do
next, in the System's voice.

**Verification.** Review against `design.md` §15.10 and §15.11.

**Resolution.** The You screen states "Stats appear once there is evidence
behind them." The Codex no longer has an empty case at all: the full grid is
visible from the start, with collected entries as bone shapes carrying the
item's glyph and locked entries as surface-1 shapes with a darker silhouette.
Tapping a locked entry opens a sheet with its cryptic hint, so the gaps are
visible and worth playing towards.

---

## B-012 — `closeDay` reads stale settings for signal collection

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The `closeDay` action reads `state.settings.sharedUsage` and
`state.settings.sharedHealth` from the memo closure. If the user changed the
sharing toggle in Settings and immediately closed the day in the same render
cycle, the old value is used and a signal is collected (or skipped) against
the user's current choice. This is a privacy-relevant bug: a digest could be
collected after the user opted out.

**Root cause.** Same closure-capture class as B-001.

**Fix.** Read the settings from the live world at the time of the call.

**Verification.** `npx tsc --noEmit`; review of `src/services/signals.ts`.

**Resolution.** The action reads `stateRef.current.settings` at the moment of
the close, before any await, so an opt-out that was just tapped is honoured.
The days-missed count is read from the live world too and passed into the
close so the digest carries the gap.

---

## B-013 — The day digest always reported zero rewards and penalties

**File:** `src/engine/digest.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** Every night the planner was handed a digest whose `rewards` and
`penalties` were all zero. The plan.md §6.3 loop says the digest is what the
AI reads to write the next day, so every plan was written against a world that
looked perfectly flat, no matter what the user actually did.

**Root cause.** The digest builder had no access to the economy. It stamped
zeroes instead of the delta between the economy at the open of the day and the
economy at the close.

**Fix.** The engine computes the paid rewards from the quest runtimes
(`dayRewards`: the roll multiplier applied, half for a partial) and the
penalties from the economy delta at close plus any rank drop. The digest
carries those real numbers.

**Verification.** New unit test: a day with one completed quest and one
expired quest reports a positive reward, one key and a positive penalty.

---

## B-014 — The Gate pool was empty, so the Gate and Codex were dead screens

**File:** `src/engine/world.ts`, `src/engine/gatePool.ts` (new)
**Status:** Fixed

**Symptom.** `createWorld` set `gatePool: []` and `codexSets: []`. Nothing
ever wrote a pool, so `performPull` returned `null`, the Gate could never be
opened, the Codex had nothing to show and the market had no shard sink. The
single most expensive loop in the product was unreachable.

**Root cause.** plan.md §9.3 says the AI fills the loot pool, but the AI only
writes a pool when it is asked to, and nothing asked it. A pure AI-owned pool
is a dead screen on day one and after every provider failure.

**Fix.** A code-owned starter pool (`STARTER_GATE_POOL`, twelve items in two
sets of six) is the floor. `Plan.gatePool` was added to the schema, the
planner prompt and the validator, so the AI can write its own themed pool;
`mergeGatePool` merges the two with the AI winning on a shared id. The codex
sets are derived from the pool.

**Deviation, documented.** plan.md §9.3 attributes the pool entirely to the
AI. This is a deliberate floor so the Gate is never dead. The AI still owns
the theme and can replace any entry.

**Verification.** New unit tests: the starter pool is never empty and holds a
legendary; the planner wins on a shared id; new entries are added on top; the
pool groups into two sets of six.

---

## B-015 — A pull could fall back to a rarity *above* the drawn one

**File:** `src/engine/gates.ts`
**Status:** Fixed

**Symptom.** If the drawn rarity was not present in the pool, the pull fell
back to any item in the pool, including one rarer than the draw. A legendary
could therefore be won at common odds.

**Root cause.** The fallback filtered for nothing rather than for "at or
below" the drawn rarity.

**Fix.** The fallback walks *down* the rarity ladder and never above the drawn
rarity. The result reports the rarity that was actually won, so the reveal
and the pity counter agree with what happened.

**Verification.** New unit tests: a pool of only commons never pays out
above common; a pool with a gap between common and legendary never hands out
the legendary on a rare draw.

---

## B-016 — The floor lock lived only in the UI, so the engine allowed it

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A floor beyond the current one could be accepted and started.
The Today screen greyed it out, but the engine would still transition the
runtime, so any path that reached the quest directly could skip a floor.

**Root cause.** The lock was a presentation concern that never reached the
state machine.

**Fix.** `isFloorLocked(state, quest)` lives in the engine and is checked by
both `acceptQuest` and `startQuest`. A locked floor is refused by code.

**Verification.** New unit tests: a locked floor stays `offered`; the next
floor becomes `accepted` once the previous one is cleared.

---

## B-017 — Question cards were written but never delivered

**File:** `src/engine/world.ts`, `app/index.tsx`, `app/question.tsx`
**Status:** Fixed

**Symptom.** plan.md §6.1 lists question cards as part of every plan, and the
question screen existed, but nothing ever pushed a card to the user. A
feature the AI was explicitly asked to write was silently dropped.

**Root cause.** There was no queue and no delivery path between the plan and
the question screen.

**Fix.** `WorldState.questionQueue` holds the card ids. It is seeded from
`plan.questionCards` on activation and filled by sealed or `fire-question`
events. `answerQuestion` drains the head of the queue and writes the answer
into `state.questionAnswers`; `skipQuestion` drains it without an answer.
The Space pushes `/question` when the queue is not empty and no quest is
running.

**Verification.** Covered by the B-005 reveal tests: the question payload
reaches the queue.

---

## B-018 — Market items were listed but bought nothing

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The market sold six kinds of item and none of them did anything.
Buying a streak shield, a quest reroll, a rest-day pass, an xp boost, a
cooldown lift or a shard exchange changed nothing in the world.

**Root cause.** `buyMarketItem` only called `purchase`, which deducted the
price. The effects were described in the plan but never implemented.

**Fix.** `applyMarketPurchase` implements each effect:

- **streak-shield** — adds a shield that absorbs one missed day.
- **quest-reroll** — swaps an unfinished quest for another from the same day.
- **rest-day-pass** — withdraws the unfinished quests without taking their
  stakes.
- **xp-boost** — sets `WorldState.boost`; the xp of a quest completed inside
  the window is multiplied, capped at 1.5x.
- **cooldown-lift** — shortens the interrupt decline cooldown.
- **shard-exchange** — a guaranteed pull of rare or better.

`buyMarketItem` now returns `{ ok, state, error? }`, so the screen can say
what went wrong instead of closing the sheet silently.

**Verification.** New unit tests: a streak shield is granted and the price is
paid; an unsupported item is refused and nothing is charged; an xp boost
raises the xp of a quest completed inside the window.

---

## B-019 — `access-unlock` was sellable but had no implementation

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The AI could write an `access-unlock` item, the validator
accepted it, the market sold it and nothing happened.

**Root cause.** The validator checked the price bounds but never checked that
the code could deliver the effect.

**Fix.** The validator rejects `access-unlock` outright and checks every other
item type against its effect with `marketEffectMatchesType`. The market
refuses to buy an item the code cannot deliver.

**Verification.** New unit test: an access unlock is refused and the gold is
untouched.

---

## B-020 — `pullGate` and `buyMarketItem` returned a stale result

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** `pullGate` returned `false` even when the pull succeeded, and
`buyMarketItem` returned the initial failure result even when the purchase
went through. The Gate never showed its reveal and the market never reported
a success.

**Root cause.** Both actions captured their result from inside a `setState`
updater. React does not run an updater synchronously at call time, so the
captured variable was still the initial value when the action returned.

**Fix.** The actions compute the result from the live world mirror and apply
it with `update`.

**Verification.** `npx tsc --noEmit`; manual review of the Gate and Market
flows.

---

## B-021 — The world mirror lagged one render behind the actions

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** Two actions in the same tick built on the same world: the second
one overwrote the first one's change. The mirror was copied from the rendered
state in an effect, so it was always one render behind.

**Root cause.** `stateRef.current = state` in a `useEffect` after the render.

**Fix.** The mirror is advanced synchronously inside `update`, `setMemory` and
`setProvider`, and during hydration. No effect copies the rendered values
back, which would undo an update that landed between the render and the
effect. `update` now applies the updater to the mirror rather than to
React's functional form.

**Verification.** `npx tsc --noEmit`; the engine is pure and the store is a
thin shell, so the behaviour is covered by the engine tests plus manual
review.

---

## B-022 — `timerMinutes` had an identical ternary on both branches

**File:** `src/engine/budgets.ts`
**Status:** Fixed

**Symptom.** `timerMinutes` read `quest.timer.kind === 'finish-by' ? base :
base`. It looked like a distinction that had been planned and never made.

**Root cause.** Left over from an earlier draft.

**Fix.** The function returns the timer minutes directly. The deadline for a
`finish-by` timer is a wall-clock time and is handled by `computeExpiry`, not
by the duration.

**Verification.** `npx tsc --noEmit`.

---

## B-023 — `runWeeklyReview` was defined but never called

**File:** `src/ai/planner.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** plan.md §10.6 describes a weekly review: a longer session that
rewrites the patterns, compacts memory, checks the balance of needs and
decides whether to unlock a new stat, title, set or class. The prompt and the
planner function existed. Nothing ever called them.

**Root cause.** The feature was written but never wired into the day loop.

**Fix.** The store runs the review once a week when a provider is configured
and at least seven days have passed since the last review. The result is
applied by `applyWeeklyReview` in the engine, which owns the limits (the
needs map and the stats are capped), and is written down by `journalReview`.
A review that fails is recorded as done so it does not retry every render.

**Verification.** New unit test: `applyWeeklyReview` writes the needs map,
the stats and the titles and stamps the review date.

---

## B-024 — The closed day was never written down, so the planner had no memory

**File:** `src/memory/journal.ts` (new), `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The memory layer existed and the planner read it, but nothing
ever wrote to it. Every plan was written from the same empty folder.

**Root cause.** The journal step of the loop was missing.

**Fix.** `journalDay` folds a closed day into the memory files: the summary
line, the archive line, the observed patterns and a note to self. The store
journals each new digest exactly once. The files stay inside the memory
budgets, so a long history compacts into the summary instead of growing
forever.

**Verification.** `npx tsc --noEmit`; the memory budget tests still pass.

---

## B-025 — The nested `Pressable` inside a `Button` broke the hold gesture

**File:** `app/gate.tsx`
**Status:** Fixed

**Symptom.** The hold-to-open wrapper was a `Pressable` nested inside the
`Button`, so the inner control swallowed the press events and the outer
gesture never saw a complete hold.

**Root cause.** The `Button` component exposes only `onPress`, and the hold
needs `onPressIn`/`onPressOut`.

**Fix.** The hold target is its own `Pressable` with the pill drawn inside
it. The `Button` component is unchanged.

**Verification.** `npx tsc --noEmit`; manual review of the gesture.

---

## B-026 — An empty pool rendered a blank reveal card

**File:** `app/gate.tsx`
**Status:** Fixed

**Symptom.** With no pool, `state.lastPull` was undefined and the reveal
moment rendered an empty card with no name, no description and no rarity.

**Root cause.** The reveal card read the pull without checking that it
existed.

**Fix.** The moment only opens when there is a pull, the pull's own rarity
drives the bloom colour, and the pool is never empty in the first place (see
B-014). The Gate also states the key count plainly and disables the hold when
there are no keys.

**Verification.** `npx tsc --noEmit`.

---

## B-027 — The Space showed a plan written for another day

**File:** `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** `currentPlan` fell back to the active plan whenever the plan for
today was missing, so the Space could show tomorrow's floors as if they were
today's.

**Root cause.** The fallback ignored the date.

**Fix.** `currentPlan` returns the plan for today only. A closed day and a
plan written for another date are both excluded. `lastOpenDate` was added so
the return flow can find the day that is actually open.

**Verification.** `npx tsc --noEmit`.

---

## B-028 — Sealed rules only evaluated when the app returned to the foreground

**File:** `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** A sealed event whose time window opened while the user was
looking at the app did not fire until they left and came back. A rule like
"if it is after 6pm, reveal the bonus quest" could sit armed for hours.

**Root cause.** The foreground listener evaluated the rules, but the
thirty-second tick only expired the timers.

**Fix.** The tick evaluates the sealed rules as well as expiring the timers.

**Verification.** `npx tsc --noEmit`.

---

## B-029 — The Complete Day screen read the wrong day in the return flow

**File:** `app/complete-day.tsx`
**Status:** Fixed

**Symptom.** After a gap, the Complete Day screen read the plan for *today*
rather than the day that was actually open, so the tally counted the wrong
quests and the close sealed the wrong day.

**Root cause.** The screen looked the day up by the current date.

**Fix.** The screen uses `lastOpenDate(state)`, which finds the last day the
user opened that has not been closed. The close then plans the day after
that one, not the day after today.

**Verification.** `npx tsc --noEmit`.

---

## B-030 — The quest screen accepted and started in one tap with no floor guard

**File:** `app/quest.tsx`
**Status:** Fixed

**Symptom.** Pressing "Accept" on the quest screen accepted *and* started the
quest in the same tap, so the timer began before the user had seen the
quest. A locked floor could also be opened this way, because the screen
called both actions without checking.

**Root cause.** The primary button branched on the runtime state but had no
separate accept step and no lock check.

**Fix.** The primary action is one step at a time: Accept, then Start, then
Done. A floor that the engine has locked cannot be opened from the screen,
because the engine refuses the transition (see B-016) and the screen reads
the locked state to disable the button.

**Verification.** `npx tsc --noEmit`; the engine lock is covered by the
B-016 tests.

---

## B-031 — `useDayTick` was dead code that shadowed the lifecycle tick

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The store exported a `useDayTick` hook that duplicated the
lifecycle's tick, contained a no-op (`const expired = previous.questRuntimes;
void expired;`) and was never used.

**Root cause.** A hook that was written and then replaced by the lifecycle
hook but never removed.

**Fix.** The hook is removed. The lifecycle tick is the only one.

**Verification.** `npx tsc --noEmit`.

---

## B-032 — The Space offered a locked floor as the way in

**File:** `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The Space's primary action pointed at the first offered quest.
If that quest was on a locked floor, the button led nowhere: the engine
refused the transition, so the user pressed "Begin" and nothing happened.

**Root cause.** The selector did not know about the floor lock.

**Fix.** The selector now skips a quest the engine has locked, using
`isFloorLocked`. The same rule applies to `focusQuest`. The Today screen also
reads the engine's lock instead of recomputing it, so the two can never
disagree.

**Verification.** `npx tsc --noEmit`; the engine lock is covered by the B-016
tests.

---

## B-033 — A skipped question card came back later in the day

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** Skipping a question card removed it from the queue, but nothing
remembered the skip. A sealed event that fired later in the day queued the
same card again, so a question the user had already dismissed came back.

**Root cause.** Only the answer was recorded; the skip was not.

**Fix.** `WorldState.questionSkips` records the skipped card ids. The sealed
event path checks both the answers and the skips before queueing a card. The
skips are cleared when a new plan is activated, so a card from yesterday can
be asked again tomorrow.

**Verification.** `npx tsc --noEmit`.

---

## B-034 — The auto-run worker closed the day before the auto-run time

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The background worker closed the day the first time the system
woke the app, which could be hours before the auto-run time the user chose.
The setting was displayed in the world but never read.

**Root cause.** The worker never compared the current time against
`settings.autoRunTime`.

**Fix.** The worker reads the auto-run time and returns without closing
anything before it. The day still closes by hand through Complete Day, which
is the fallback the design intends.

**Verification.** `npx tsc --noEmit`.

---

## B-035 — The auto-run worker left the next day unplanned when the provider failed

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** When the provider was unreachable, the worker closed the day and
stopped. The next morning there was no plan at all, so the app went dark.

**Root cause.** The worker only activated a plan when the model returned one.

**Fix.** The worker falls back to the starter plan, exactly like the in-app
flow does.

**Verification.** `npx tsc --noEmit`.

---

## B-036 — The auto-run worker never wrote the closed day into the memory

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** A day closed by the background worker never reached the memory
files, so the next plan was written without the history of that day.

**Root cause.** The journal step only existed in the store.

**Fix.** The worker calls `journalDay` with the digest it just produced.

**Verification.** `npx tsc --noEmit`.

---

## B-037 — The buy sheet never said what the item did

**File:** `app/market.tsx`
**Status:** Fixed

**Symptom.** The market sold six kinds of item and the sheet showed only the
name and the price. The user bought an effect they could not see.

**Root cause.** The description the AI wrote was the only copy, and it does
not have to describe the mechanical effect.

**Fix.** The sheet states the effect in one line, derived from the item's
type and payload. The numbers are real: the boost multiplier and length, the
cooldown lift in minutes.

**Verification.** `npx tsc --noEmit`.

---

## B-038 — An empty shelf rendered a blank grid

**File:** `app/market.tsx`
**Status:** Fixed

**Symptom.** With no market stock, the Shop tab showed an empty grid with no
explanation.

**Root cause.** The screen assumed the shelf was stocked.

**Fix.** The screen says the shelf is empty and that it restocks with the
next plan.

**Verification.** `npx tsc --noEmit`.
