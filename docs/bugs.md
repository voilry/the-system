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
| B-039 | settings/haptics | The haptics toggle did nothing: every haptic fired anyway | Fixed |
| B-040 | app/settings | The sound toggle promised a feature the app does not have | Fixed |
| B-041 | ai/client | A completion could hang forever with no deadline | Fixed |
| B-042 | state/persistence | A cleared API key stayed in the secure store | Fixed |
| B-043 | state/persistence | A world saved before the Gate had a pool stayed empty after an update | Fixed |
| B-044 | components/core | The shape morph and the liquid fill ignored reduced motion | Fixed |
| B-045 | components/Button | The haptic branch had the same value on both sides | Fixed |
| B-046 | engine/world | An interrupt behind a contingency rule never reached the user | Fixed |
| B-047 | engine/overrides | The user overrides did not exist at all | Fixed |
| B-048 | ai/planner | The plan length setting was dead: one day per plan, always | Fixed |
| B-049 | engine/world | The wake triggers were parsed but never evaluated | Fixed |
| B-050 | app/plan-reveal | The reveal beat never ended by itself | Fixed |
| B-051 | app/plan-reveal | The reveal showed the newest plan by key, which could be the wrong day | Fixed |
| B-052 | app/vault | The Vault offered a Gate the user had no key for | Fixed |
| B-053 | app/stat | A stat that no longer exists showed a zero | Fixed |
| B-054 | app/settings | The Goals row could not be edited | Fixed |
| B-055 | app/settings | The wake time and the auto-run time had no controls | Fixed |
| B-056 | services/notifications | The "tomorrow is written" notice was never sent | Fixed |
| B-057 | domain/selectors | A plan written ahead of time could be shown as today's plan | Fixed |
| B-058 | engine/planSchema | The plan carried no reason for what it planned | Fixed |
| B-059 | memory/journal | The event log was never written | Fixed |
| B-060 | app/you | The You screen had no history | Fixed |
| B-061 | ai/awakening | The letter was never distilled into the profile | Fixed |
| B-062 | engine/world | The profile had no constraints, works, fails or avoid | Fixed |
| B-063 | app/awakening | The schedule was never collected | Fixed |
| B-064 | app/awakening | The onboarding never asked for the plan length or auto-run | Fixed |
| B-065 | state/persistence | A planning flag survived the app being closed | Fixed |
| B-066 | memory/journal | The tool budgets were defined twice | Fixed |
| B-067 | state/store | The planning state was cleared by whichever call finished first | Fixed |
| B-068 | ai/planner | The profile evidence was never passed to the prompt | Fixed |
| B-069 | state/store | A mid-day wake could be swallowed by a call already in flight | Fixed |
| B-070 | hooks/useAppLifecycle | The wake trigger fired from inside the state updater | Fixed |
| B-071 | app/question | The ranking answer was a 34-pixel chip with a line of instructions | Fixed |
| B-072 | engine/world | A revealed sealed quest could never be opened or completed | Fixed |
| B-073 | app/interrupt | The interrupt screen looked up the wrong plan | Fixed |
| B-074 | engine/timers | A finish-by quest showed its length instead of its deadline | Fixed |
| B-075 | engine/world | The mid-day rewrite could break the budgets of the day | Fixed |
| B-076 | engine/world | The two-minute version kept the hour-long timer | Fixed |
| B-077 | app/quest | The two-minute version did not show on the screen | Fixed |
| B-078 | app/complete-day | The ceremony could strand the user | Fixed |
| B-079 | domain/selectors | The Space never offered a quest the user had already accepted | Fixed |
| B-080 | app/return | A stale copy of the world was written back over the live one | Fixed |
| B-081 | app/you | The history counted a partial quest as a failure | Fixed |
| B-082 | app/question | The slider answer had no thumb and could not be dragged | Fixed |
| B-083 | services/notifications | The interrupt notification opened a dead screen | Fixed |
| B-084 | services/notifications | A notification tapped while the app was dead did nothing | Fixed |
| B-085 | services/scheduler | The background plan was written without the user's memory | Fixed |
| B-086 | ai/planner | The pre-digest had nothing to retrieve | Fixed |
| B-087 | app/gate | A common Gate pull rang a warning | Fixed |
| B-088 | engine/digest | The digest named a revealed sealed quest by its raw id | Fixed |
| B-089 | engine/world | The digest listed quests a rewrite had removed | Fixed |
| B-090 | state/store | The provider-failure path dropped the activated plan from the book | Fixed |
| B-091 | engine/world | Activating a staged plan wiped the first day's in-flight quests | Fixed |
| B-092 | ai/prompts/tasks | The weekly review ran with no digests and no memory | Fixed |
| B-093 | app/quest | The pre-written reply lines were never shown to the user | Fixed |
| B-094 | domain/replies | A quest that had not ended was reported as "dodged" | Fixed |
| B-095 | components, app/market | Several touch targets were below 48dp | Fixed |
| B-096 | app/you, app/vault, app/settings | Interactive rows had no accessibility label | Fixed |
| B-097 | engine/planIds | Two days in the book could share a quest id | Fixed |
| B-098 | engine/world | A rewrite could take over a revealed sealed quest | Fixed |
| B-099 | state/store, services/scheduler | Tomorrow's plan was activated the night before | Fixed |
| B-100 | app/index | The Plan reveal never played when the reveal waited for morning | Fixed |
| B-101 | app/plan-reveal | The reveal showed the wrong plan and opened an empty Today | Fixed |
| B-102 | state/store | The plan went live before the user's wake time | Fixed |
| B-103 | app/today | The day ran on a pre-written plan and said nothing | Fixed |
| B-104 | engine/world | A sealed hidden quest with a window never fired | Fixed |
| B-105 | engine/world | An interrupt that fired threw away the work on its quest | Fixed |
| B-106 | engine/world | The day's budgets were only checked when the plan was written | Fixed |
| B-107 | engine/world | A rewrite could push the day over the question budget | Fixed |
| B-108 | memory/tools | The gated tool tier kept its own budgets, apart from the engine's | Fixed |
| B-109 | engine/world | A rewrite dropped a question card the user was about to see | Fixed |
| B-110 | app/index | The morning Plan reveal replayed itself | Fixed |
| B-111 | engine/planBook | The plan-book staging was duplicated and untestable | Fixed |
| B-112 | memory/journal | The schedule and the active quests were never written down | Fixed |
| B-113 | engine/world | The reveal was not marked, so it could play twice in a day | Fixed |
| B-114 | app/quest | A hook ran after an early return, so the screen could crash | Fixed |
| B-115 | app/settings | The Plan reveal setting had no control at all | Fixed |
| B-116 | ai/client | A model on the user's own machine was refused for having no key | Fixed |
| B-117 | components/Shell | The dock's route map was copied four times and stacked screens | Fixed |
| B-118 | app/complete-day | The rewards jumped to their final value instead of counting up | Fixed |
| B-119 | app/codex | Every locked entry showed a lock, so the player could not see the shape | Fixed |
| B-120 | app/market | Every item showed the same glyph and the unaffordable ones were dead | Fixed |
| B-121 | app/return | The Return screen scolded instead of naming the day that closes | Fixed |
| B-122 | app/settings | The override note was shown even when no override was on | Fixed |
| B-123 | app/gate | The Gate said nothing when the pool had nothing in it | Fixed |
| B-124 | app/awakening | The permission promised workouts that are never read | Fixed |
| B-125 | app/awakening, app/settings | The first goal was split two different ways | Fixed |
| B-126 | app/today | A floor's screen-reader label said nothing about its state | Fixed |
| B-127 | engine/world | A rewrite threw away the moment it changed the day | Fixed |
| B-128 | memory/tools | The free tier had no semantic search, although plan.md 14.4 promises one | Fixed |
| B-129 | memory/embeddings | The similarity check compared against the whole index, not the candidates | Fixed |
| B-130 | memory/journal | A full log silently dropped the record of a closed day | Fixed |
| B-131 | services/interrupts | The interrupt's System line was the hardcoded "The System saw that." | Fixed |
| B-132 | components/Surfaces | The reward chip showed one currency glyph for three currencies | Fixed |
| B-133 | app/question | The multi-select question showed no picked state | Fixed |
| B-134 | services/notifications | The uncompleted-day notice fired after the day was closed | Fixed |
| B-135 | app/vault | The Vault printed a slogan instead of a fact | Fixed |
| B-136 | app/quest | The quest screen did not name the dungeon and the floor | Fixed |
| B-137 | app/awakening, app/settings | The permission was read before the user could grant it | Fixed |
| B-138 | engine/world | A streak shield did nothing | Fixed |
| B-139 | engine/world | The cooldown lift cleared the whole cooldown | Fixed |
| B-140 | memory/files | A patched section wrote its heading twice and became unreadable | Fixed |
| B-141 | memory/tools | The search index served a stale excerpt after a same-size patch | Fixed |
| B-142 | memory/tools | The search returned hits that shared no word with the question | Fixed |
| B-143 | memory/tools | A short question found nothing in a long section | Fixed |
| B-144 | app/complete-day | The Complete Day insight repeated the tally | Fixed |
| B-145 | app/stat | The stat sheet invented an evidence source | Fixed |
| B-146 | app/quest | The quest celebration showed only part of the reward | Fixed |
| B-147 | app/codex | The Codex header printed the count the design says not to print | Fixed |
| B-148 | state/store | The permissions were read twice on every return to the app | Fixed |
| B-149 | app/plan-reveal | The plan reveal repeated the focus line | Fixed |
| B-150 | app/today | A locked floor hid its title | Fixed |
| B-151 | app/index, app/plan-reveal | The Plan reveal marked one plan and showed another | Fixed |
| B-152 | engine/world | The Plan reveal could play twice | Fixed |
| B-153 | app/return | The Return flow showed the Plan reveal when the reveal waits for morning | Fixed |
| B-154 | state/store | The day opened before the wake time | Fixed |
| B-155 | services/scheduler | The auto-run closed today's day instead of the day the user left open | Fixed |
| B-156 | engine/timers | A day closed in the past planned for a day in the past | Fixed |
| B-157 | services/notifications | The interrupt id went into the query unescaped | Fixed |
| B-158 | app/interrupt | The interrupt screen could not be left after a cold start | Fixed |
| B-159 | hooks/lifecycle | The scroll condition could never fire | Fixed |
| B-160 | engine/types, engine/world | There was no way to write an idle interrupt | Fixed |
| B-161 | domain/lines | The System line named the threshold, not the truth | Fixed |
| B-162 | engine/world, state/store | Four of the fifteen signals were never emitted | Fixed |
| B-163 | engine/validator | A broken clock inside a condition was never checked | Fixed |
| B-164 | engine/world, hooks/lifecycle | Yesterday's minutes answered today's condition | Fixed |
| B-165 | engine/economy | The weekly cap never reset | Fixed |
| B-166 | engine/market | The market did not take the banked gold with the gold | Fixed |
| B-167 | engine/economy | A penalty could take the gold below zero | Fixed |
| B-168 | app/settings, state/store | A refused mode change was silent | Fixed |
| B-169 | services/signals | The usage digest of a day closed late covered three days | Fixed |
| B-170 | app/market | A purchase gave no confirmation | Fixed |
| B-171 | app/market | The shelf showed items the code could not deliver | Fixed |
| B-172 | app/gate, services/navigation | The Gate could strand the user, and ignored reduced motion | Fixed |
| B-173 | engine/world, app/index | The title-unlock window was never built | Fixed |
| B-174 | engine/calibration, ai/planner | The System never saw how wrong it was | Fixed |
| B-175 | engine/taper, engine/world, engine/economy | The taper never happened | Fixed |
| B-176 | memory/journal, state/store | The weekly review erased the titles the user had earned | Fixed |
| B-177 | engine/world | The class window opened every week, for a class the user already held | Fixed |
| B-178 | engine/gatePool, engine/world | The nightly plan threw away the codex sets the review awarded | Fixed |
| B-179 | engine/reviewSchema, ai/planner, ai/awakening | The review and the awakening were never checked | Fixed |
| B-180 | app/codex, app/market, app/quest, app/question, app/settings, app/stat | A screen could be a dead end | Fixed |
| B-181 | engine/world | The signal log grew forever | Fixed |
| B-182 | domain/selectors | The reveal could show a plan from last week | Fixed |
| B-183 | engine/world | An interrupt could fire after the day it belonged to had closed | Fixed |
| B-184 | engine/world, engine/budgets | The world kept every digest and every closed plan forever | Fixed |
| B-185 | engine/world | Every tick wrote the whole world to the disk | Fixed |
| B-186 | state/store, services/scheduler | The journal marker was a counter, and the world stopped writing days down | Fixed |
| B-187 | services/signals, native, native/system-native | The health digest reported today's steps for a day settled late | Fixed |
| B-188 | app/quest, domain/replies | The user could never decline a quest | Fixed |
| B-189 | engine/world, engine/economy | No Mercy never brought the dodged quest back | Fixed |
| B-190 | engine/world | The dungeon state machine never ran | Fixed |
| B-191 | engine/world, engine/economy | A dungeon never collapsed | Fixed |
| B-192 | domain/replies | Hard never called out a dodge | Fixed |
| B-193 | engine/world | The System billed for floors it kept locked | Fixed |
| B-194 | app/plan-reveal | The reveal invented a plan | Fixed |
| B-195 | app/awakening, engine/world | The lock-in never started | Fixed |
| B-196 | engine/world | A cleared floor could be shown as locked | Fixed |
| B-197 | engine/world, engine/economy | The keys a dodge took were never counted | Fixed |
| B-198 | engine/world, engine/economy | Hard never raised the stakes for a dodged quest | Fixed |
| B-199 | engine/economy, app/quest | The screen quoted a stake the engine would not charge | Fixed |
| B-200 | app/today | The floors under a broken chain looked open | Fixed |
| B-201 | app/today | An expired quest looked untouched | Fixed |
| B-202 | state/store | A plan request was swallowed by another one in flight | Fixed |
| B-203 | state/store, memory/journal | The answers never reached the memory or the plan | Fixed |
| B-204 | engine/questions, state/store | An answer was filed by id, not by the label the user picked | Fixed |
| B-205 | state/persistence, memory/files | A memory file added later never appeared | Fixed |
| B-206 | domain/replies | An expired quest was treated as a dodge | Fixed |
| B-207 | app/market | A successful purchase was shown in the colour of a loss | Fixed |
| B-208 | app/settings | Saving the planner could wipe the API key | Fixed |
| B-209 | app/complete-day | The day could be closed twice, or with no day open | Fixed |
| B-210 | app/return | The screen flashed the wrong headline | Fixed |
| B-211 | app/interrupt | The interrupt quoted a stake the mode does not take | Fixed |
| B-212 | app/quest | A closed quest could be shown as locked and unanswerable | Fixed |
| B-213 | app/gate | The Gate could not be opened with a screen reader | Fixed |
| B-214 | services/interrupts | An interrupt was swallowed when the notice failed to post | Fixed |
| B-215 | hooks/useAppLifecycle | A failing notice took the auto-run worker down with it | Fixed |
| B-216 | state/store, memory/journal | The Gate pull was never written down | Fixed |
| B-217 | engine/world | The engine read a clock of its own | Fixed |
| B-218 | app/codex | An earned item could vanish when the pool changed | Fixed |
| B-219 | hooks/useAppLifecycle | One launch was recorded as two app-open signals | Fixed |
| B-220 | ai/client | A two-day plan written with prose around it was never read | Fixed |
| B-221 | engine/world | The usage numbers stayed after the user turned the signal off | Fixed |
| B-222 | state/store | A failed permission read left an unhandled rejection | Fixed |
| B-223 | ai/planner | The prompt was built inside the call and could not be read | Fixed |
| B-224 | app/quest, engine/world | The celebration showed the written reward, not what was paid | Fixed |
| B-225 | components/Text | The bold prop only worked on display variants and was never used | Fixed |
| B-226 | components/Surfaces | The shape card wrapped its children in a pointless view | Fixed |
| B-227 | engine/world | A comment described code that was not there | Fixed |
| B-228 | engine/validator | A sealed quest could pay any amount | Fixed |
| B-229 | engine/validator | The fallback plan could fail its own validator | Fixed |
| B-230 | engine/validator | The fallback carried the stakes of another mode | Fixed |
| B-231 | engine/world | A sealed quest that shared an id was counted twice | Fixed |
| B-232 | app/interrupt | The screen offered a choice for an answered interrupt | Fixed |
| B-233 | engine/world, app/question | An answer had no length cap | Fixed |
| B-234 | memory/tools | The read-before-write rule could be bypassed | Fixed |
| B-235 | engine/validator, ai/planner | The warnings never reached anyone | Fixed |
| B-236 | services/notifications | A failed configuration was remembered as done | Fixed |
| B-237 | services/interrupts | The overlay quoted only the xp | Fixed |
| B-238 | ai/prompts | The template showed a shape the schema forbids | Fixed |
| B-239 | app/index | A stale timer took the long-press line away | Fixed |
| B-240 | state/store | The morning nudge could reject with no handler | Fixed |
| B-241 | hooks/lifecycle | A tapped interrupt notice stopped working after ten minutes | Fixed |
| B-242 | services/scheduler | A failed registration was never retried | Fixed |
| B-243 | services/scheduler | Turning auto-run off and on again did nothing | Fixed |
| B-244 | app/settings | The auto-run switch showed the setting, not the truth | Fixed |
| B-245 | state/persistence | A secure-store failure wiped the endpoint and the model | Fixed |
| B-246 | app/complete-day, app/return | The screens said the day was closed while it was open | Fixed |
| B-247 | services/scheduler | The auto-run lost the whole day when the model call failed | Fixed |
| B-248 | services/scheduler | The worker closed the day after auto-run was turned off | Fixed |
| B-249 | services/notifications | The last notification was replayed on every cold start | Fixed |
| B-250 | engine/world | The market spent the coins before it checked the item could be delivered | Fixed |
| B-251 | engine/validator | The market sold a reroll for a quest the day did not have | Fixed |
| B-252 | ai/prompts | The market prompt taught one effect shape and offered a type the code refuses | Fixed |
| B-253 | engine/world | The day total ignored the xp boost, so the ceremony under-reported | Fixed |
| B-254 | domain/selectors | The Space offered nothing when a day was left open | Fixed |
| B-255 | components/Forms | The input label fell back onto the text of a filled field | Fixed |
| B-256 | theme/tokens | Raw colours lived outside the token file | Fixed |
| B-257 | ai/planner, state/store | The model's plans were handed to the days by position, not by date | Fixed |
| B-258 | ai/planner | The retry prompt lost the errors of the failed attempt | Fixed |
| B-259 | ai/planner | The warnings of a thrown-away plan travelled to the next night | Fixed |
| B-260 | memory/journal | The weekly review's record was dropped when the log was full | Fixed |
| B-261 | memory/journal | The weekly review's patterns were dropped when the file was full | Fixed |
| B-262 | memory/tools | The tool layer could write outside the memory folders | Fixed |
| B-263 | engine/questions | The answer was filed under the UTC day, not the local day | Fixed |
| B-264 | domain/selectors | The reveal could show the last plan in the book instead of the next one | Fixed |
| B-265 | engine/economy | The next quest undid a rank drop | Fixed |
| B-266 | hooks/lifecycle | A failed usage read stopped the timers from expiring | Fixed |
| B-267 | domain/selectors | The Space said "Nothing scheduled." in the morning when the plan was waiting | Fixed |
| B-268 | hooks/lifecycle, app/settings | Turning the notices off did not take the scheduled notices back | Fixed |
| B-269 | hooks/lifecycle, services/notifications | The morning notice announced a plan that was not there | Fixed |
| B-270 | app/settings | The override note said the interruptions stop, which is false for two overrides | Fixed |
| B-271 | app/today | Today said "No plan today." when the plan was written and waiting | Fixed |
| B-272 | engine/calibration | The verdict was written from all ninety days of history | Fixed |
| B-273 | engine/market, engine/validator | A shard item could be priced at zero, and a free exchange is a free pull | Fixed |
| B-274 | services/scheduler | The background worker left a day of a two-day plan unwritten | Fixed |
| B-275 | ai/client | The deadline covered the headers but not the body of the answer | Fixed |
| B-276 | engine/world | The market sold the same item again after it had been bought | Fixed |
| B-277 | engine/world | A cooldown lift could be bought when nothing was cooling down | Fixed |
| B-278 | engine/gates, engine/world | The shard exchange could hand over a common | Fixed |
| B-279 | engine/gates | The Gate mixed every rarity below the drawn one when it fell back | Fixed |
| B-280 | engine/timers | The night was measured to the hour, so a window could run an hour late | Fixed |
| B-281 | engine/timers | The time left on a quest was the wall time and not the awake time | Fixed |
| B-282 | app/index | The day opened with every question card in a row | Fixed |
| B-283 | app/gate | The pill kept saying "Keep holding" after a pull that gave nothing | Fixed |
| B-284 | components/Ranking, components/SliderAnswer | The drag gestures were rebuilt in the middle of a drag | Fixed |
| B-285 | state/persistence, engine/planBook | A stored plan was read back exactly as it was written | Fixed |
| B-286 | app/complete-day | The tally counted back down to zero when the rewards appeared | Fixed |
| B-287 | engine/validator | A sealed question card was never checked | Fixed |
| B-288 | engine/economy | A second missed day gave the first rank drop back | Fixed |
| B-289 | memory/tools | The search took the number of hits it was given | Fixed |
| B-290 | app/index | The cards were asked once per app session, not once per visit | Fixed |
| B-291 | ai/awakening, ai/prompts | The awakening asked for a first plan the answer does not carry | Fixed |
| B-292 | components/core/Core | The Core was announced as a button on every screen but the Space | Fixed |
| B-293 | state/store, ai/planner, ai/prompts | The reason for a mid-day rewrite was thrown away | Fixed |
| B-294 | app/question, engine/questions | The ranking answer was filed without its places | Fixed |
| B-295 | components/Forms | The fields had no name for a screen reader | Fixed |
| B-296 | engine/questions | A limit of zero asked for every answer | Fixed |
| B-297 | ai/client | A call that was already cancelled was still made | Fixed |
| B-298 | components/Moment | The moment called the callback it was given when it opened | Fixed |
| B-299 | state/persistence | A broken memory file cost the user the whole world | Fixed |
| B-300 | app/quest | The quest completion sounded twice | Fixed |
| B-301 | app/quest | The dodge sounded twice | Fixed |
| B-302 | app/gate, components/Moment, services/haptics | The Gate reveal was a plain success | Fixed |
| B-303 | app/gate | The Gate hold did not tick | Fixed |
| B-304 | app/gate | The reveal beat did not scale with rarity | Fixed |
| B-305 | app/quest, state/store | A rank up was not told apart from an ordinary completion | Fixed |
| B-306 | state/store | The rank was read from a render that could be behind | Fixed |
| B-307 | app/quest, domain/selectors, engine/world | A cleared boss was not felt as a cleared boss | Fixed |
| B-308 | app/gate | The hold ticks kept running under the reveal | Fixed |
| B-309 | app/gate | The assistive Gate activation had no press feedback | Fixed |
| B-310 | app/interrupt | The interrupt screen warned about an interrupt that was already answered | Fixed |
| B-311 | state/store | A rank drop was reported as a rank up | Fixed |
| B-312 | engine/world | A rest-day pass wrote a state the machine does not allow | Fixed |
| B-313 | engine/world | The activity label was read from every day, not the day it closes | Fixed |
| B-314 | app/today, app/quest, domain/selectors, engine/world | The boss floor was decided in two places | Fixed |
| B-315 | ai/planner, app/complete-day | The mood the user tapped never reached the planner's tags | Fixed |
| B-316 | app/market | The reroll did not say which quest it would swap | Fixed |
| B-317 | ci/workflow | CI ran a weaker type check than the project's own standard | Fixed |
| B-318 | ci/workflow | The workflow ran on Node 20, which Expo SDK 58 does not support | Fixed |
| B-319 | ci/workflow | Every push built both APKs whether anyone wanted one or not | Fixed |
| B-320 | ci/workflow | A failed Kotlin compile left no readable reason outside a sign-in | Fixed |
| B-321 | ci/workflow | Publishing the log to a branch would have given the build write access to the repository | Fixed |
| B-322 | docs/build-status | The build record described a machine that no longer exists | Fixed |
| B-323 | app/question | The slider filed its resting minimum as the user's answer | Fixed |
| B-324 | app/question | The ranking filed the card's own order as the user's ranking | Fixed |
| B-325 | app/question, components/Forms | The card sheet could not scroll, so Skip and Answer could fall off the screen | Fixed |
| B-326 | components/Forms | A sheet had no height bound and could grow past the screen | Fixed |
| B-327 | engine/world | A card could be answered twice, and the second answer was filed as new evidence | Fixed |
| B-328 | app/awakening, components/Forms | The letter was a card on a dark scene, not the full-screen bone page | Fixed |
| B-329 | components/Forms | The letter was set in the body size, not body-l | Fixed |
| B-330 | app/settings | The Auto-run switch described the opposite of its state | Fixed |
| B-331 | app/stat | The trend line had no description for a screen reader | Fixed |
| B-332 | app/question | A disabled Answer looked exactly like an enabled one | Fixed |
| B-333 | app/codex | The collection had no empty state | Fixed |
| B-334 | engine/budgets, engine/validator | Nothing bounded the number of answers one card could offer | Fixed |
| B-335 | engine/planSchema, engine/types | The schema accepted two contingency effects the engine never runs | Fixed |
| B-336 | ai/prompts/tasks | The prompt taught one of the three contingency effects | Fixed |
| B-337 | ai/prompts/tasks | The prompt did not teach the bound on the answers under a card | Fixed |
| B-338 | memory/journal | The day's pattern line was dropped when the pattern file was full | Fixed |
| B-339 | memory/tools | The tool layer checked an interrupt cooldown it never armed | Fixed |
| B-340 | ai/prompts/tasks | The prompt said an undeliverable item takes the night down; the code hides it | Fixed |
| B-341 | engine/validator, ai/planner | The override's lighter day was a line in the prompt, not a rule in the engine | Fixed |
| B-342 | engine/starterPlan | The starter plan ignored the override: a full day when the user was sick | Fixed |
| B-343 | engine/validator | The safety floor did not reach the sealed quests | Fixed |
| B-344 | engine/validator | The sealed quests escaped the bounds of the visible quests | Fixed |
| B-345 | engine/validator | The daily effort cap ignored the sealed quests | Fixed |
| B-346 | engine/validator | The scaled-down fallback could fail its own validator | Fixed |
| B-347 | engine/validator | The scaled-down fallback ignored the override's cap | Fixed |
| B-348 | ai/planner | Today's override shaped tomorrow's plan | Fixed |
| B-349 | ai/prompts/tasks | The awakening prompt never asked for the schedule it read | Fixed |
| B-350 | engine/world | The review could add many stats in one week | Fixed |
| B-351 | ai/prompts/tasks | The prompt did not teach the ceiling on the stakes | Fixed |
| B-352 | engine/validator | A sealed quest could have no reply lines of its own | Fixed |
| B-353 | engine/validator, ai/planner | The dungeon escaped the anti-repetition rule | Fixed |
| B-354 | engine/gates, engine/world | The Gate opened a new set before the last one was finished | Fixed |
| B-355 | memory/journal, memory/files, state/store | The profile, the needs map and the stats were seeded and never written | Fixed |
| B-356 | ai/planner | The stats never reached the planning prompt | Fixed |
| B-357 | engine/digest, engine/types | The digest carried no need, so the review could not balance the needs | Fixed |
| B-358 | engine/world | A contingency rule could fire an interrupt during quiet hours | Fixed |
| B-359 | ai/planner, memory/journal, state/store | The world bible held no sets and no lore | Fixed |
| B-360 | engine/digest, state/persistence | A day written before the need tags came back with no need | Fixed |
| B-361 | state/persistence | One broken field cost the whole world | Fixed |
| B-362 | state/persistence, state/store | The debounced save was dropped when the app went away | Fixed |
| B-363 | state/persistence, state/store, app/settings | A refused write was swallowed in silence | Fixed |
| B-364 | memory/files | A memory file without a body took the map with it | Fixed |
| B-365 | components/Surfaces, app/market | The notice never left | Fixed |
| B-366 | components/Shell, services/touch | The dock only came back when the dock was touched | Fixed |
| B-367 | components/core/Core | The Core breathed behind the user's back | Fixed |
| B-368 | components/Button | A pressed button scaled but never darkened | Fixed |
| B-369 | components/Surfaces | The progress fill was tweened, not sprung | Fixed |
| B-370 | components/Surfaces | The switch track blinked instead of turning | Fixed |
| B-371 | components/Background, components/Glow | The background was not the design's background | Fixed |
| B-372 | components/motion, theme/motion | The entrances faded and never rose | Fixed |
| B-373 | components/Forms, theme/tokens | The field was 52 tall and its label never shrank | Fixed |
| B-374 | components/Forms | The sheet opened with a hard fade | Fixed |
| B-375 | components/SliderAnswer | The slider's fill jumped while the thumb travelled | Fixed |
| B-376 | theme/transitions, components/motion | Reduced motion took the fades with it | Fixed |
| B-377 | ai/client, ai/providerCompat | The newest models refuse the field the app sends | Fixed |
| B-378 | ai/client, ai/providerCompat | The structured-output mode was not optional | Fixed |
| B-379 | ai/client, ai/providerCompat | The reasoning models refuse the temperature | Fixed |
| B-380 | ai/planner | One dropped connection sent the user to yesterday's day | Fixed |
| B-381 | ai/client, ai/planner, state/store | A cancelled call was reported as a broken provider | Fixed |
| B-382 | ai/client, ai/providerCompat | A pasted endpoint was appended to itself | Fixed |
| B-383 | ai/client, ai/providerCompat, app/settings | An address that is not an address was ready | Fixed |
| B-384 | ai/planner, state/store | A review that never reached the model consumed the week | Fixed |
| B-385 | native/system-native | The sleep was read with a method the oldest phones do not have | Fixed |
| B-386 | native/system-native | A night of sleep was counted on both days | Fixed |
| B-387 | native/system-native | The app that was in the foreground lost its minutes | Fixed |
| B-388 | native/system-native | The native decline pill was a frame | Fixed |
| B-389 | app/settings | The Planner section reported yesterday's answer | Fixed |
| B-390 | engine/reviewSchema | A review that carried nothing was a review | Fixed |
| B-391 | theme/tokens | The quiet tone did not pass the contrast bar | Fixed |
| B-392 | theme/contrast | The palette's contrast was a claim in a document | Fixed |
| B-393 | components/Forms | The placeholder was read in the quiet tone | Fixed |
| B-394 | components/Forms | The floating label was read in the quiet tone | Fixed |
| B-395 | components/Ranking | The ranking's place was read in the quiet tone | Fixed |
| B-396 | components/Surfaces | The notice was silent | Fixed |
| B-397 | components/Surfaces | The progress bar had no name and no value | Fixed |
| B-398 | app/gate | The Gate's pity bar was a hairline | Fixed |
| B-399 | app/you | The level's progress was a caption nobody could hear | Fixed |
| B-400 | app/question | The question's options were buttons, not choices | Fixed |
| B-401 | app/complete-day | The mood chips were buttons that could all be on | Fixed |
| B-402 | components/Surfaces | The choices had no group around them | Fixed |
| B-403 | app/market | The Market's Gate row had no name | Fixed |
| B-404 | app/awakening | The permission cards had no name | Fixed |
| B-405 | app/interrupt | The Core named the picture, not the state | Fixed |
| B-406 | app/complete-day, app/return | The planning status was never heard | Fixed |
| B-407 | app/complete-day | The planning status was read in the quiet tone | Fixed |
| B-408 | components/Forms | The sheet's scrim was one enormous invisible button | Fixed |
| B-409 | components/Forms, app/question | The sheet's close action had the wrong name | Fixed |
| B-410 | app/index | The Space's line was cut off at 130% font scale | Fixed |
| B-411 | components/Forms, theme/typography | The input's label landed on the text at 130% | Fixed |
| B-412 | components/Button, components/Surfaces, components/Shell | The controls cut their labels off at 130% | Fixed |
| B-413 | components/Ranking | A ranking row could overlap the row below it | Fixed |
| B-414 | app/_layout | The splash was held forever when a font failed | Fixed |
| B-415 | theme/typography, components/Text | The font fallback was a token nothing used | Fixed |
| B-416 | native/system-native | The overlay was decoration to the screen reader | Fixed |
| B-417 | components/Background | The grain's drift shrank every time the app came back | Fixed |
| B-418 | theme/motion, hooks/useAmbientPhase | The ambient layers moved at the display's refresh rate | Fixed |
| B-419 | components/Ranking | The ranking asked for a layout on every frame of the drag | Fixed |
| B-420 | components/SliderAnswer | The slider's fill asked for a layout on every frame | Fixed |
| B-421 | components/Shell | The dock restarted its fade on every touch | Fixed |
| B-422 | engine/timers, app/quest | The quest's countdown was a clock with a frozen second | Fixed |
| B-423 | app/quest | The quest screen ticked every second of its whole life | Fixed |
| B-424 | app.json | The app's private life was in the phone's cloud backup | Fixed |
| B-425 | ai/providerCompat, ai/client | The key and the letter could go out in the clear | Fixed |
| B-426 | state/persistence | The plain key from an older install stayed in the app's files | Fixed |
| B-427 | state/persistence, state/store, app/settings | "Save" could say nothing while the key was not saved | Fixed |
| B-428 | app.json, services/notifications | The app asked for a permission it must not have and never asked for the one it needs | Fixed |
| B-429 | services/notifications | The interrupt read itself out on a locked screen | Fixed |
| B-430 | app/settings | The Settings screen never said where the day goes | Fixed |
| B-431 | ai/providerCompat | A model on the user's own network was treated as a stranger | Fixed |
| B-432 | app/settings | The keyboard was invited to remember the key | Fixed |
| B-433 | engine/overrides | The override's line in Settings did not say what the rules did | Fixed |
| B-434 | ai/prompts/frozen | The safety floor was written down twice, and the constant was dead code | Fixed |
| B-435 | ai/personas | The persona guides never said that the voice does not change the rules | Fixed |
| B-436 | components/Ranking | A ranking could show the same option twice | Fixed |
| B-437 | state/store | The rule that decides whether a plan waits was in the store | Fixed |
| B-438 | components/Surfaces, components/Button | The tone rules were written inside the components | Fixed |
| B-439 | theme/fontFiles | The font map could not be checked against the type scale | Fixed |
| B-440 | design | The design's laws were in a document and nothing held them | Fixed |
| B-441 | services/notifications, native, services/haptics | The notices, the bridge and the haptics had no tests at all | Fixed |
| B-442 | hooks/useCountUp | The count-up easing was written inside the hook | Fixed |
| B-443 | components/Text | The font family was chosen inside the text component | Fixed |
| B-444 | theme/index | The theme's barrel could lose an export without anyone noticing | Fixed |
| B-445 | engine/world | A rewrite wrote its quests over another day's quests | Fixed |
| B-446 | engine/world | A day could be closed twice, and the day was written down twice | Fixed |
| B-447 | engine/world | A day could be opened twice, and the work of the day was thrown away | Fixed |
| B-448 | engine/world | A rewrite asked a card the user had already skipped | Fixed |
| B-449 | engine/world | A rewrite spent more mid-day wakes than the day allowed | Fixed |
| B-450 | engine/world | A card could be answered and skipped at the same time | Fixed |
| B-451 | engine | The world had no way to say whether it was still a world | Fixed |
| B-452 | state/store | The tick queued a planning call every thirty seconds, and the queue grew without bound | Fixed |
| B-453 | services/signals | A signal read that never answered kept the day from closing | Fixed |
| B-454 | services/interrupts | The interrupt delivery could wait forever on the device | Fixed |
| B-455 | state/store | The store's wake guard read a different number than the engine | Fixed |
| B-456 | services/scheduler | The worker did not write the closed day down before it asked the model, and it wrote its stale copy over the app's work | Fixed |
| B-457 | state/store | The rules the store acts on were held by nothing | Fixed |
| B-458 | engine/planSchema | The plan schema accepted a mark that belongs to code | Fixed |
| B-459 | engine/reviewSchema | An empty answer was a finished distillation | Fixed |
| B-460 | ai/prompts | The template taught the model a shape the schema refuses | Fixed |
| B-461 | engine/digest | The identity vote was written every night and thrown away | Fixed |
| B-462 | engine/planSchema | A field on every quest that nothing read | Fixed |
| B-463 | engine/validator | The fallback day inherited the reveal mark of the day before | Fixed |
| B-464 | engine/world | The unlock window held one entry, so most unlocks never got their moment | Fixed |
| B-465 | engine/world | A bought xp boost did not apply to a partial completion | Fixed |
| B-466 | engine/gates | The shard exchange could sell a collectible the user already had | Fixed |
| B-467 | app/market | The market offered a Buy for items the code could not deliver | Fixed |
| B-468 | engine/validator | The market could sell an xp boost that does nothing | Fixed |
| B-469 | engine/economy | The streak shield's rule lived in two places, and one never ran | Fixed |
| B-470 | engine/market | The market module carried a second, unused copy of the effect rule | Fixed |
| B-471 | engine/gates | The set completion reward was promised every week and never paid | Fixed |
| B-472 | engine/economy | The level curve froze at 101 and the progress line went stale | Fixed |
| B-473 | ai/prompts | The frozen prompt named tools the app does not have | Fixed |
| B-474 | engine/economy | The weekly cap comment described a rule the code does not follow | Fixed |
| B-475 | engine/world | A class change was not gated at all | Fixed |
| B-476 | engine/world | A review could shrink a set, blank its line and rename it | Fixed |
| B-477 | engine/world | The Awakening could invent a wall of lore | Fixed |
| B-478 | engine/world | The streak was wrong for anyone who was away | Fixed |
| B-479 | engine/economy | A missed day was priced against the wrong week | Fixed |
| B-480 | engine/timers | A deadline that had passed ran into the next day | Fixed |
| B-481 | engine/world | The two-minute version's clock did not follow the quest's clock | Fixed |
| B-482 | engine/world | The engine stamped its events with the phone's clock | Fixed |
| B-483 | engine/validator | Six tables of ids, and none of them checked | Fixed |
| B-484 | engine/validator | A floor could belong to another chain, or to none | Fixed |
| B-485 | engine/validator | A quest outside a chain could carry a floor id | Fixed |
| B-486 | engine/validator | A sealed quest could carry a floor id | Fixed |
| B-487 | engine/validator | The chain's window could shut before a floor was due | Fixed |
| B-488 | engine/planSchema | The chain's entry condition was a line of prose | Fixed |
| B-489 | engine/world | The chain's entry condition was never read | Fixed |
| B-490 | engine/validator | A chain could wait for a floor of its own chain | Fixed |
| B-491 | engine/validator | A condition could wait for a quest the plan does not have | Fixed |
| B-492 | engine/validator | A condition could hold from the first tick | Fixed |
| B-493 | engine/world | The chain's reward was never paid | Fixed |
| B-494 | engine/validator | The chain's reward was not held to the mode ceiling | Fixed |
| B-495 | engine/validator | The chain's reward was not counted in the daily budget | Fixed |
| B-496 | engine/world | The chain had no window: the floors were open at any hour | Fixed |
| B-497 | engine/validator | A chain could be ranked two ranks above the user | Fixed |
| B-498 | engine/starterPlan | The starter plan's chain was always ranked C | Fixed |
| B-499 | engine/validator | A plan could carry a date that is not a day | Fixed |
| B-500 | engine/validator | A sealed event could be missing its quest, its card or its window | Fixed |
| B-501 | engine/world | The chain shut with no reason on the screen | Fixed |
| B-502 | engine/validator | The scaled-down fallback kept the chain's full reward | Fixed |
| B-503 | engine/validator | The window rule refused a window that wraps past midnight | Fixed |
| B-504 | ai/planner | The pre-digest handed whole files to the planner, not snippets | Fixed |
| B-505 | ai/planner | The planner and the tool had two retrieval rules, and they disagreed | Fixed |
| B-506 | memory/search | The raw archive competed with the summary in the retrieval | Fixed |
| B-507 | memory/search | The frozen core competed with the user's memory in the retrieval | Fixed |
| B-508 | ai/planner | The handoff notes were written but never read | Fixed |
| B-509 | memory/journal | The handoff line carried no context | Fixed |
| B-510 | memory/journal | A planning run left no handoff at all | Fixed |
| B-511 | memory/journal | A log line was written at the end of the file, outside its section | Fixed |
| B-512 | memory/files | Appending to a section grew two empty lines for every line | Fixed |
| B-513 | memory/files | The description header was stored beside the body, not in it | Fixed |
| B-514 | ai/planner | The usage patterns of the day were never tagged | Fixed |
| B-515 | ai/planner | The planner never saw a similar past day | Fixed |
| B-516 | memory/journal | A full log dropped from sixty lines to five | Fixed |
| B-517 | native/overlay | The overlay answered for the first interrupt it ever showed | Fixed |
| B-518 | native/overlay | The takeover was a band, not a takeover | Fixed |
| B-519 | native/overlay | The stakes were not marked as a loss | Fixed |
| B-520 | native/module | The app said it could see the day on a device where it could not | Fixed |
| B-521 | native/module | A second permission question left the first promise unanswered | Fixed |
| B-522 | plugins/withSystemNative | The Health Connect provider was invisible to the app | Fixed |
| B-523 | plugins/withSystemNative | The bridge rested on a transitive dependency | Fixed |
| B-524 | native/module | The bridge read a minute nobody asked for | Fixed |
| B-525 | native/overlay | The Kotlin could not compile: a const val initialised with a call | Fixed |
| B-526 | native/module | The Kotlin could not compile: a Kotlin getter read as a property | Fixed |
| B-527 | hooks/useAppLifecycle | The System asked two questions at once | Fixed |
| B-528 | native/index | The Health permission question could hang the screen for ever | Fixed |
| B-529 | native/module | The takeover was removed from the wrong thread | Fixed |
| B-530 | ai/planner | The override reached the second day of a two-day answer | Fixed |
| B-531 | ai/prompts | The prompt said "today" for an override that belonged to one day | Fixed |
| B-532 | engine/planBook | The starter plan of the second day inherited the override | Fixed |
| B-533 | engine/world | The market kept the previous day's shelf after the close | Fixed |
| B-534 | engine/world | A rest-day pass for a closed day took the coins | Fixed |
| B-535 | domain/planning | An override set before the day went live did not lighten the day | Fixed |
| B-536 | state/store | A rewrite of a waiting day went nowhere | Fixed |
| B-537 | state/store | The handoff only covered the first day of a two-day answer | Fixed |
| B-538 | state/store | The gated tool budget ran on its own clock | Fixed |
| B-539 | engine/world | Without a model the override did not bend the day | Fixed |
| B-540 | ai/prompts | The sick prompt asked for a chain the validator would refuse | Fixed |
| B-541 | app/quest | A hook sat below the early return, so the screen could crash | Fixed |
| B-542 | domain/replies | The reply moment was read from the clock at the time it was asked | Fixed |
| B-543 | engine/world | A quest whose clock ran out could still be completed for the full reward | Fixed |
| B-544 | app/quest | The System's late line was never spoken | Fixed |
| B-545 | app/quest | The countdown was frozen between accepting and starting | Fixed |
| B-546 | engine/world | The two-minute version was refused on an accepted quest | Fixed |
| B-547 | engine/economy | The two-minute version paid the full reward and carried the full stake | Fixed |
| B-548 | engine/world | The two-minute version opened a floor the chain keeps locked | Fixed |
| B-549 | app/today | Today showed the full quest after the two-minute version was taken | Fixed |
| B-550 | app/_layout | The stage stopped as soon as the Space was replaced | Fixed |
| B-551 | app/plan-reveal | The reveal’s beat never ended by itself | Fixed |
| B-552 | src/services/navigation | The dock stacked a copy of every destination the user visited | Fixed |
| B-553 | app/complete-day | The ceremony left a second copy of the Space behind the back gesture | Fixed |
| B-554 | hooks/useAppLifecycle | The tap that started the app could be lost, or could open the screen twice | Fixed |
| B-555 | hooks/useAppLifecycle | The missed days were only marked when the app was launched | Fixed |
| B-556 | domain/planning | The day was written before the Awakening had finished | Fixed |
| B-557 | domain/currency | The currency was written in the singular | Fixed |
| B-558 | app/market | The market spoke in placeholder tone | Fixed |
| B-559 | engine/overrides | The System talked about itself in the third person | Fixed |
| B-560 | app/buttons | Three buttons were three words long | Fixed |
| B-561 | app/awakening, app/settings | "Fewer calls" was the app's jargon, not the user's | Fixed |
| B-562 | engine/validator | The copy rules covered two fields and never put the copy back | Fixed |
| B-563 | app/complete-day | The insight restated the tally | Fixed |
| B-564 | engine/starterPlan | The starter day's two-minute title was five words long | Fixed |
| B-565 | app/today, app/quest | The screen called the dungeon a chain | Fixed |
| B-566 | engine/world, ai/prompts | The engine and the prompt used the old word | Fixed |
| B-567 | state/persistence | The renamed market effect had no migration | Fixed |
| B-568 | tests | Nothing kept the app and the prompt on one word | Fixed |
| B-569 | app/copy | The names of the Gate and the Codex could lose their capital | Fixed |
| B-570 | app/, components | Every component metric was written by hand where it was used | Fixed |
| B-571 | app/rows | Six rows could be shorter than the touch floor | Fixed |
| B-572 | components/Shell, components/Forms | The shadow was written twice, differently | Fixed |
| B-573 | app/, components/core | The Core's size was 38% of the screen in seven places | Fixed |
| B-574 | components/Button, app/gate, app/question | The disabled alpha was written three times | Fixed |
| B-575 | app/market, components/Background | The dim, the grain and the coin's ink were alphas of their own | Fixed |
| B-576 | tests | Nothing ran the pre-ship checklist | Fixed |
| B-577 | app/index, app/gate, app/vault | The focal card was three copies of a component nobody used | Fixed |
| B-578 | engine/stateMachines, engine/world | The plan's state machine was a table nobody ran | Fixed |
| B-579 | engine/world | The day was created in the state `active` by hand | Fixed |
| B-580 | ai/planner, engine/world | The plan state `reviewed` could never be reached | Fixed |
| B-581 | engine/types, engine/world | The mode lock-in had two homes | Fixed |
| B-582 | engine/budgets, engine/validator, engine/world | The day's effort was counted in two places | Fixed |
| B-583 | services/deadline, services/signals | The device wait had two numbers | Fixed |
| B-584 | app/, domain/, engine/world | The quest states were spelled out in eight places | Fixed |
| B-585 | engine/types | The rank order was written down twice | Fixed |
| B-586 | state/persistence | A reset of the world was written and never offered | Fixed |
| B-587 | memory/compact | The compaction rule was wrapped in a function nobody called | Fixed |
| B-588 | app/settings, native/index | The overlay row promised a permission the build could not hold | Fixed |
| B-589 | components/Text, theme/surfaces, engine/starterPlan, engine/timers | Four exports were written and never read | Fixed |
| B-590 | engine/world | Five dead aliases and two dead writers sat beside the real ones | Fixed |
| B-591 | engine/types | Two states of the table were words, not states | Fixed |
| B-592 | app/settings, hooks/useAppForeground | The permission rows went stale the moment the user left for the settings | Fixed |
| B-593 | app/settings, domain/settings | The Goals row squeezed the goals into one truncated line | Fixed |
| B-594 | app/settings, domain/settings | The screen's account of itself was written in the view | Fixed |
| B-595 | hooks/useSignalSync, hooks/useAppForeground | Two hooks listened for the foreground in two ways | Fixed |
| B-596 | state/store, engine/world | The consent outlived the permission it was based on | Fixed |
| B-597 | app/awakening | The Awakening ignored a refused mode change | Fixed |
| B-598 | domain/selectors, domain/lines, app/return, app/index, app/plan-reveal, app/quest, app/market, memory/journal | The number and the noun disagreed with each other | Fixed |
| B-599 | domain/selectors, domain/lines | A day with no dungeon was called floors | Fixed |
| B-600 | domain/selectors | The System's numbers were written two ways | Fixed |
| B-601 | domain/selectors | The override gave way to the streak in two of the five states | Fixed |
| B-602 | domain/selectors | The view carried a state that nothing read | Fixed |
| B-603 | state/store, engine/world | The override bent the day only when there was no model | Fixed |
| B-604 | state/store, domain/verbs | The memory filed a second answer the world refused | Fixed |
| B-605 | state/store, app/complete-day | The close read the device before the engine agreed | Fixed |
| B-606 | app/quest, state/store | The screen celebrated what the engine refused | Fixed |
| B-607 | state/store | Two verbs on the app's surface did nothing | Fixed |
| B-608 | memory/journal | The schedule wrote "1 day(s)" | Fixed |
| B-609 | app/vault | The Codex row was a bare number ("3 collected") | Fixed |
| B-610 | app/quest, engine/world | The quest window re-derived the payout and disagreed with the purse | Fixed |
| B-611 | app/complete-day | The ceremony said "1 keys" | Fixed |
| B-612 | app/return | The Return screen showed a cost of nothing | Fixed |
| B-613 | domain/selectors | The Space named the streak two ways | Fixed |
| B-614 | app/market, components/Surfaces | The price and the number were read apart from their unit | Fixed |
| B-615 | app/gate | The duplicate line said "1 shards" | Fixed |
| B-616 | memory/journal | The handoff wrote "planned 1 quests" | Fixed |
| B-617 | ai/planner | The reason for the run said "1 days missed" | Fixed |
| B-618 | engine/copy | The hero numeral could say "1 squats" | Fixed |
| B-619 | domain/settings | The goals row spelled its count two ways | Fixed |
| B-620 | app/awakening, app/settings, app/market | The counts of one and two were spelled in words | Fixed |
| B-621 | app/return | The screen offered to close a day that was never opened | Fixed |
| B-622 | engine/world | The usage signals wrote their minutes by hand | Fixed |
| B-623 | domain/lines | The System's line said "One floor is down." | Fixed |
| B-624 | state/store, app | The screens drew the world the app had not read yet | Fixed |
| B-625 | app/_layout | The splash was held for the fonts and not for the world | Fixed |
| B-626 | state/store | A write made before the world was read was lost or destructive | Fixed |
| B-627 | state/persistence | The read of the world had no deadline | Fixed |
| B-628 | state/persistence | The app could not tell a first run from a lost history | Fixed |
| B-629 | state/store | A world the app could not read was written over by the empty world | Fixed |
| B-630 | state/store | The planner settings held the whole app open | Fixed |
| B-631 | app/settings | The Save was live before the planner settings were in | Fixed |
| B-632 | app/index, domain/selectors | The Space said "Nothing scheduled." when it could not see the day | Fixed |
| B-633 | domain/settings | The storage row said "Saving" when nothing was being saved | Fixed |
| B-634 | hooks/useAppLifecycle | The day machinery ran against a world the app never read | Fixed |
| B-635 | app/index | The first run painted the Space before it went to the Awakening | Fixed |
| B-636 | components/Shell | The dock opened doors to screens that had nothing true to show | Fixed |
| B-637 | state/store, app/index | The app could not ask the device again | Fixed |
| B-638 | state/store | The background flush wrote the world over even when the read had failed | Fixed |
| B-639 | state/store | The planner settings in memory were not the settings on the device | Fixed |
| B-640 | engine/world | The cooldown after a declined interrupt was written down and never read | Fixed |
| B-641 | engine/world | One sealed event could charge the day twice | Fixed |
| B-642 | engine/world | A reveal of an interrupt charged the interrupt budget and reset the interrupt | Fixed |
| B-643 | engine/world | An interrupt whose quest ran out of time kept offering the choice | Fixed |
| B-644 | engine/world | A rewrite took away the card the Space was about to ask | Fixed |
| B-645 | domain/lines | The System's line called every completion a floor | Fixed |
| B-646 | engine/validator | A contingency could point at something the engine cannot act on | Fixed |
| B-647 | engine/world | The sealed content of a day that is over fired on the next day | Fixed |
| B-648 | engine/world | The sealed content that fired was not written down | Fixed |
| B-649 | ai/prompts | The prompt taught verification methods the user had not shared | Fixed |
| B-650 | ai/prompts | The plan template taught no standalone quest | Fixed |
| B-651 | ai/prompts | The plan template taught a dungeon with one floor | Fixed |
| B-652 | ai/prompts | A sealed slider card had no bounds in the template | Fixed |
| B-653 | ai/prompts | The decline cooldown was written down twice | Fixed |
| B-654 | ai/personas | The three calls built the persona block three ways | Fixed |
| B-655 | ai/prompts | The review and the awakening did not forbid prose | Fixed |
| B-656 | ai/prompts | The nightly prompt never named the mode's target | Fixed |
| B-657 | ai/prompts | The rest cadence was named but never numbered | Fixed |
| B-658 | ai/prompts | The quiet hours were never taught | Fixed |
| B-659 | ai/prompts | The mode's rank rule was not taught | Fixed |
| B-660 | engine/budgets | The market effect bounds were hardcoded in the validator | Fixed |
| B-661 | ai/prompts | Seven rules the validator enforces were never taught | Fixed |
| B-662 | ai/prompts | The frozen prompt carried no modes, states, economy or screens | Fixed |
| B-663 | engine/types | The lists the prompt names were written by hand | Fixed |
| B-664 | ai/prompts | The review and the awakening did not teach the caps they answer inside | Fixed |
| B-665 | memory/tools | The tool layer's interrupt cooldown meant "fired", the world's meant "declined" | Fixed |
| B-666 | memory/tools | An empty section was told to be a missing one | Fixed |
| B-667 | memory/tools | A note was filed inside the last section of the file | Fixed |
| B-668 | state/persistence | The world and the mirror were written in one batch | Fixed |
| B-669 | memory/journal | The schedule file promised the quiet hours and did not carry them | Fixed |
| B-670 | memory/files | The core files pointed at a document that is not on the device | Fixed |
| B-671 | memory/journal | A full file cut the user's own sections to fit | Fixed |
| B-672 | memory/journal | The titles were dropped without a word when the file was full | Fixed |
| B-673 | memory/journal | The stage kept listing the closed day's quests | Fixed |
| B-674 | state/store | A day that already had a plan was handed off twice | Fixed |
| B-675 | memory/journal | The journal built the same tool state eight times | Fixed |
| B-676 | ai/prompts | The gated tier named acts as calls the model never makes | Fixed |
| B-677 | memory/journal | The stage wrote "20 min" instead of the number and the noun | Fixed |
| B-678 | engine/types | The engine's rarity list was typed by the theme's colours | Fixed |
| B-679 | engine/digest | The stored-day reader kept its own list of the states | Fixed |
| B-680 | engine/planBook | The stored-plan reader kept its own list of the states | Fixed |
| B-681 | engine/invariants | The world checker kept its own list of every word | Fixed |
| B-682 | domain/selectors | The domain reached into a component for the Core's shape | Fixed |
| B-683 | ai/client | The provider settings were typed by the module that calls out | Fixed |
| B-684 | ai/personas | The persona guides were rules that lived in the calling layer | Fixed |
| B-685 | services/scheduler | The worker wrote its stale copy back over the app's world | Fixed |
| B-686 | services/scheduler | The missed days were marked on the world the worker started with | Fixed |
| B-687 | engine/world | The world carried a flag that only the process could know | Fixed |
| B-688 | components/core | The Core's shape had a second name in the component | Fixed |
| B-689 | tests/architecture | The layers of the app were a habit and not a rule | Fixed |
| B-690 | tests/words | The lists the engine owns were checked by nobody | Fixed |
| B-691 | engine/planSchema | The ids the model writes were unbounded and unrestricted | Fixed |
| B-692 | memory/journal | A line break in a quest title became a second record in the memory | Fixed |
| B-693 | engine/sanitize | The marks that are read but not seen were read and never shown | Fixed |
| B-694 | ai/planner | A note that travels into the next prompt could carry a line break | Fixed |
| B-695 | engine/validator | The reply lines were keyed by a name the engine could not hold | Fixed |
| B-696 | memory/journal | An answer the user typed could break the file it was filed in | Fixed |
| B-697 | engine/planBook | A save from before the app cleaned its own text came back dirty | Fixed |
| B-698 | engine/planIds | The app's own renames could push an id past the bound | Fixed |
| B-699 | ai/client | The review and the awakening were asked for a plan | Fixed |
| B-700 | ai/shapes | The review and the awakening lost their bounds on the way out | Fixed |
| B-701 | ai/prompts | The model was never told that an empty answer is refused | Fixed |
| B-702 | ai/shapes | The shapes carried keywords a provider may refuse | Fixed |
| B-703 | ai/planner | The review's answer was handed on untyped and cast at the far end | Fixed |
| B-704 | engine/world | The model's reading of the letter outlived the letter | Fixed |
| B-705 | engine/world | The model replaced the user's own baseline and schedule | Fixed |
| B-706 | engine/world | The user's goals and the model's goals were one list | Fixed |
| B-707 | ai/planner | The whole profile went to the provider every night | Fixed |
| B-708 | engine/world | Nothing the System wrote about the user was visible or removable | Fixed |
| B-709 | engine/world | A rewritten letter kept the old reading and never said it was old | Fixed |
| B-710 | memory/review | The weekly review sent the entire brain to the provider | Fixed |
| B-711 | ai/prompts | The review was asked to compact memory, and the answer was thrown away | Fixed |
| B-712 | state/persistence | The model's lines were lost when the world was read | Fixed |
| B-713 | memory/journal | An answer filed to a file the app rewrites was wiped by the next write | Fixed |
| B-714 | ai/prompts | The prompt never taught the answer kinds, so the filing never fired | Fixed |
| B-715 | plugins/withSystemNative | The permissions were written outside the `<manifest>` element | Fixed |
| B-716 | tests/nativeSource | The test fed the plugin a document that is not the one Expo hands it | Fixed |
| B-717 | plugins/withSystemNative | Two owners for the minifier, and the one that won turned it off | Fixed |
| B-718 | plugins/withSystemNative | R8 would have renamed the bridge out of the module registry | Fixed |
| B-719 | plugins/withSystemNative | The JavaScript bundle was not minified in the release build | Fixed |
| B-720 | engine/tokens | The night had no token budget: nothing counted what the calls cost | Fixed |
| B-721 | ai/planner | The prompt grew with the world: the sets and the reading were sent in full | Fixed |
| B-722 | ai/prompts/tasks | The two-day answer taught its shape twice | Fixed |
| B-723 | ai/planner | The retry asked for a fix and paid for the whole world again | Fixed |
| B-724 | engine/budgets | The first call of a night was refused by the budget's own ceiling | Fixed |
| B-725 | app/settings | The budget was invisible: the user could not see what the calls cost | Fixed |
| B-726 | engine/tokens | A provider that reports no usage was free forever | Fixed |
| B-727 | services/scheduler | The night that ran in the background cost nothing against the budget | Fixed |
| B-728 | services/scheduler | The background worker's notes were written on a stale world and thrown away | Fixed |
| B-729 | state/store | The distillation's spend was never written down | Fixed |
| B-730 | domain/lines | The day said the same thing whatever had gone wrong | Fixed |
| B-731 | engine/world | The world kept every answer the user had ever given | Fixed |
| B-732 | ai/planner | The snapshot said the time of the machine, not the time of the world | Fixed |
| B-733 | plugins/withSystemNative | The workshop build was the same app as the one the user lives in | Fixed |
| B-734 | .github/workflows | The build handed out the workshop APK by default | Fixed |
| B-735 | docs/build-status | The docs told the owner to run a command that could not work | Fixed |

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

---

## B-039 — The haptics toggle did nothing: every haptic fired anyway

**File:** `app/settings.tsx`, `src/components/*`, `src/services/haptics.ts` (new)
**Status:** Fixed

**Symptom.** The Settings screen had a Haptics switch. Turning it off changed
nothing: the button press, the chip tick, the quest-complete buzz, the Gate
reveal and the interrupt warning all still fired. The setting was stored and
never read.

**Root cause.** Every component called `expo-haptics` directly, and nothing
told them about the preference. The components are deliberately decoupled from
the store, so there was no path for the setting to reach them.

**Fix.** A small haptic service owns the preference and every haptic in the
app goes through it. The store mirrors `settings.haptics` into the service
whenever it changes. The haptic table in design.md §9 is now followed exactly:
a chip ticks, a button presses light, accepting a quest is a medium impact, a
quest complete is a success notification, a rare-or-better reveal is a
success, and an interrupt arrival is a warning.

**Verification.** `npx tsc --noEmit`; every `expo-haptics` import in the app
now lives in one file.

---

## B-040 — The sound toggle promised a feature the app does not have

**File:** `app/settings.tsx`
**Status:** Fixed

**Symptom.** The Settings screen had a Sound switch. The app ships no audio:
there is no audio library, no asset and no playback anywhere. The switch
turned on nothing.

**Root cause.** The setting existed in the world state and in the settings
list, copied from the design's list of settings, without anything behind it.

**Fix.** The toggle is removed. design.md §9 says sound is optional and off by
default in v1, so v1 ships silent and does not offer a control for it. The
`settings.sound` preference stays in the state so a later version can honour
it without a migration.

**Deviation, documented.** design.md §15.14 lists sound among the settings.
A control that promises a feature the product does not have is worse than
its absence.

**Verification.** `npx tsc --noEmit`.

---

## B-041 — A completion could hang forever with no deadline

**File:** `src/ai/client.ts`
**Status:** Fixed

**Symptom.** A provider that accepted the connection and then went quiet left
the planning call pending forever. The Space would sit on "Planning." and the
day would never start.

**Root cause.** The fetch had no timeout.

**Fix.** Every completion has a 90-second deadline through an
`AbortController`. An external abort still wins, and the timeout produces a
clear error rather than a generic network failure, so the planner falls back
to the starter plan.

**Verification.** `npx tsc --noEmit`.

---

## B-042 — A cleared API key stayed in the secure store

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** Clearing the API key in Settings and saving left the old key in
the secure store. `loadProviderSettings` reads the secure store first, so the
key the user believed they removed came back on the next launch.

**Root cause.** `saveProviderSettings` only wrote the key when it was set.

**Fix.** An empty key deletes the secure-store entry.

**Verification.** `npx tsc --noEmit`.

---

## B-043 — A world saved before the Gate had a pool stayed empty after an update

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** A world saved before the starter pool existed loaded with an
empty `gatePool`, so the Gate could never be opened after the update.

**Root cause.** The migration filled the new field with `[]`.

**Fix.** The migration fills an empty pool with the starter pool, and it also
fills the new question fields.

**Verification.** `npx tsc --noEmit`.

---

## B-044 — The shape morph and the liquid fill ignored reduced motion

**File:** `src/components/core/Core.tsx`
**Status:** Fixed

**Symptom.** With the system reduce-motion setting on, the Core still
breathed, morphed between rank shapes and animated its liquid fill. Only the
breathing was suppressed.

**Root cause.** The reduced-motion check was applied to one animation.

**Fix.** The morph lands at once and the liquid fill jumps to its value when
the motion is reduced. The breathing was already handled.

**Verification.** `npx tsc --noEmit`.

---

## B-045 — The haptic branch had the same value on both sides

**File:** `src/components/Button.tsx`
**Status:** Fixed

**Symptom.** The button haptic read `variant === 'primary' || variant === 'system' ? Light : Light`.

**Root cause.** Left over from an earlier draft where the variants differed.

**Fix.** One light impact for every button, which is what design.md §9 says.

**Verification.** `npx tsc --noEmit`.

---

## B-046 — An interrupt behind a contingency rule never reached the user

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A plan that scheduled an interrupt through a contingency rule —
"if the scrolling passes forty minutes, fire the interrupt" — never showed the
interrupt. The event was marked as revealed, so the window loop skipped it,
and the rule only re-armed the interrupt instead of firing it. The user saw
the hidden quest appear and never heard from the System again.

**Root cause.** The rule path and the window path shared one "revealed" set,
and the rule path set the interrupt to `armed` rather than `shown`.

**Fix.** A `fire-interrupt` rule now shows the interrupt and stamps the
moment it fired. A `reveal` rule still only offers the content and leaves the
interrupt armed for its own window. The two paths no longer hide each other.

**Verification.** `npx tsc --noEmit`; the override tests cover the rule path
with and without an override.

---

## B-047 — The user overrides did not exist at all

**File:** `src/engine/overrides.ts` (new), `src/engine/world.ts`,
`app/settings.tsx`
**Status:** Fixed

**Symptom.** plan.md §14.2 lists the user overrides — sick, travel, exams,
"leave me alone" — and says they "must exist from day one and the System must
respect them". The type existed in the state and nothing else: no screen set
one, no code read one. The System punished a user for being ill.

**Root cause.** The feature was specified and never built.

**Fix.** The overrides exist end to end. The rules live in one module so every
path asks the same question:

- The stakes are void while an override is on: declining, expiring and
  closing all skip the penalty.
- Interrupts, hidden quests and question cards are held back as the override
  requires. Exams let the interrupts wait until evening; "leave me alone"
  stops the questions and the notices.
- The daily notices are cancelled under "leave me alone".
- The planner is told about the override, the effort ceiling moves with it,
  and the content rules change: a sick day is a recovery day, not the same
  day with smaller numbers.
- The Space says why it is holding back.
- An override lasts until the day closes.

**Verification.** `npx tsc --noEmit`; eight tests cover the stakes, the
interrupts, the questions, the evening rule, lifting the override and the
end of the day.

---

## B-048 — The plan length setting was dead: one day per plan, always

**File:** `src/ai/planner.ts`, `src/ai/prompts/tasks.ts`,
`src/engine/planSchema.ts`, `src/state/store.tsx`, `app/settings.tsx`
**Status:** Fixed

**Symptom.** plan.md §6.2 says a plan covers one or two days, according to a
user setting. The setting existed and the Settings screen displayed it as a
fixed value, but nothing read it: every plan covered exactly one day.

**Root cause.** The setting was declared with the rest of the settings and
never wired to the planner.

**Fix.** The setting now works. The planner asks for one or two days, the
answer carries a list, the schema accepts it, and the second day is written
down and waits for its date. When the day arrives it goes live by itself. The
auto-run worker asks for the same window, and the Settings screen offers the
choice with the trade-off spelled out.

**Deviation, documented.** The two-day answer uses a `plans` array rather than
a single plan object. The shape of a day does not change; only the envelope
around it.

**Verification.** `npx tsc --noEmit`; the window, the answer reader and the
staged plan are covered by tests.

---

## B-049 — The wake triggers were parsed but never evaluated

**File:** `src/engine/world.ts`, `src/hooks/useAppLifecycle.ts`,
`src/ai/planner.ts`, `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** plan.md §6.1 asks the plan to carry "wake triggers: the rare
conditions under which code should call the AI mid-day". The schema had them,
the validator accepted them, the prompt asked for them, and nothing ever
looked at them. The mid-day wake of plan.md §6.4 did not exist.

**Root cause.** The plan shape was written before the behaviour behind it.

**Fix.** The wake triggers are evaluated by the same condition evaluator the
contingency rules use. When a trigger holds, the day is rewritten once,
inside the mid-day wake budget, and the plan becomes `amended` — the state
plan.md §14.2 already had for exactly this. The quests that were never taken
up come off the table, the running and the settled ones stay, and the tally
and the digest stay honest.

The user can also wake the System by setting an override: reporting illness
or travel is one of the valid reasons in plan.md §6.4.

**Verification.** `npx tsc --noEmit`; the trigger evaluation, the budget, the
one-shot rule and the merge are covered by tests.

---

## B-050 — The reveal beat never ended by itself

**File:** `app/plan-reveal.tsx`
**Status:** Fixed

**Symptom.** design.md §15.7 says the whole plan reveal beat is "under 2.5
seconds and skippable". The screen waited for a tap forever.

**Root cause.** The beat had a skip button but no clock.

**Fix.** The beat plays itself in 2.4 seconds and lands on Today. The Enter
button and the skip are still there for anyone who wants it now.

**Verification.** `npx tsc --noEmit`.

---

## B-051 — The reveal showed the newest plan by key, which could be the wrong day

**File:** `app/plan-reveal.tsx`, `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The reveal took the plan with the latest date key. With a
two-day plan book that is the day after tomorrow, not tomorrow, so the reveal
announced the wrong day.

**Root cause.** The screen sorted the plan book instead of asking for the
plan that is about to run.

**Fix.** A `nextPlan` selector returns tomorrow's plan when it is written and
falls back to the newest one otherwise. The reveal uses it.

**Verification.** `npx tsc --noEmit`; the selector is covered by tests.

---

## B-052 — The Vault offered a Gate the user had no key for

**File:** `app/vault.tsx`
**Status:** Fixed

**Symptom.** The Gate card showed an Open button even with zero keys. Tapping
it led to a screen that could not be used.

**Root cause.** The card showed the key count but never read it.

**Fix.** The button is disabled without a key, and the card says where keys
come from.

**Verification.** `npx tsc --noEmit`.

---

## B-053 — A stat that no longer exists showed a zero

**File:** `app/stat.tsx`
**Status:** Fixed

**Symptom.** The weekly review may rewrite the stats. A sheet opened for a
stat that no longer exists showed a zero, no delta and "quest history" as the
evidence: a number the System never measured.

**Root cause.** The screen rendered a missing stat as a zero.

**Fix.** The sheet says the stat is gone and that the System rewrites its
stats as it learns.

**Verification.** `npx tsc --noEmit`.

---

## B-054 — The Goals row could not be edited

**File:** `app/settings.tsx`
**Status:** Fixed

**Symptom.** The Settings screen listed the goals and could not change them.
The goals are what the planner writes the days from, and design.md §15.14
lists goals among the settings.

**Root cause.** The row had no handler.

**Fix.** The goals open a sheet with one goal per line and save them to the
profile.

**Verification.** `npx tsc --noEmit`.

---

## B-055 — The wake time and the auto-run time had no controls

**File:** `app/settings.tsx`
**Status:** Fixed

**Symptom.** The morning time decided when the plan is revealed and the
notification is scheduled. The auto-run time decided when the background
worker closes the day. Neither could be changed: the values were written in
code.

**Root cause.** The settings screen was written before the times were wired
up.

**Fix.** Both times have rows and sheets. The wake time drives the morning
notice and the reveal; the auto-run time drives the worker.

**Verification.** `npx tsc --noEmit`.

---

## B-056 — The "tomorrow is written" notice was never sent

**File:** `src/services/notifications.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The plan reveal waits for the morning. The user had no way to
know the night had gone well: the notification function existed and was never
called.

**Root cause.** The function was written and never wired.

**Fix.** The store sends the notice when the plan lands and the reveal is set
for the morning. The body is the System's own line for the day.

**Verification.** `npx tsc --noEmit`.

---

## B-057 — A plan written ahead of time could be shown as today's plan

**File:** `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** With a two-day plan book, tomorrow's plan sits in the state
before tomorrow. The selector returned any plan for today that was not
closed, so a plan that had not gone live yet could be read as today's plan:
the Space would announce floors that were not on offer.

**Root cause.** The selector knew about closed plans but not about plans that
are waiting for their date.

**Fix.** Only a live plan counts: `active` or `amended`. A plan that waits for
its date is not today's plan until the day arrives and code puts it on the
stage.

**Verification.** `npx tsc --noEmit`; the selector tests cover it.

---

## B-058 — The plan carried no reason for what it planned

**File:** `src/engine/planSchema.ts`, `src/engine/types.ts`,
`src/engine/validator.ts`, `src/ai/prompts/tasks.ts`, `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** plan.md §6.3 step 8 says the nightly run ends with "set wake
triggers and log decisions. A short note on why it planned what it planned."
The plan had no such note, and `ops/decisions-log.md` — a memory file seeded
for exactly this — was only ever written by the weekly review. The System
could not say why it did what it did, and the weekly review had nothing to
read back.

**Root cause.** The decision log was in the file plan and in the folder plan,
but nothing connected the plan to the log.

**Fix.** The plan carries a `decision` line: one sentence, in the persona's
voice, capped at four hundred characters. The prompt asks for it, the
validator warns when it is missing (a warning, not a rejection — the day is
still a good day without it), and the journal writes it into
`ops/decisions-log.md` when the day closes.

**Verification.** `npx tsc --noEmit`; the validator warns without it, keeps
it when it is there, and the journal writes it into the log.

---

## B-059 — The event log was never written

**File:** `src/memory/journal.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** plan.md §14.1 lists the signals — `quest_accepted`,
`day_closed`, `question_answered` and the rest — and §12.2 gives the folder
plan an `ops/events.md` for "the event log of signals the System has seen".
The file was created and never written. The signals lived in the world state
and died there.

**Root cause.** The world kept the signals and the memory kept the file, and
nothing joined them.

**Fix.** When a day closes, the signals of that day are written into
`ops/events.md`, one line each, with the reason. The planner reads the file
the next night and can see what actually happened.

**Verification.** `npx tsc --noEmit`; the journal test covers the event log.

---

## B-060 — The You screen had no history

**File:** `app/you.tsx`
**Status:** Fixed

**Symptom.** design.md §15.11 says "**Titles** and **history** appear only
when there is something to show." The screen had the titles and no history.
The world kept every closed day in `state.history` and the app never showed
one of them.

**Root cause.** The screen was written before the digest history existed.

**Fix.** The last seven closed days are listed under the titles: the day, its
focus and the tally, `4/5`. It appears only when there is something to show,
and it never grows past a week so the screen keeps its emptiness.

**Verification.** `npx tsc --noEmit`.

---

## B-061 — The letter was never distilled into the profile

**File:** `src/ai/awakening.ts` (new), `src/engine/world.ts`,
`src/state/store.tsx`, `app/settings.tsx`
**Status:** Fixed

**Symptom.** plan.md §10.1: "The letter. A custom window where the user
writes a short letter about themselves. Free text carries what no form can.
**The AI distills it into the profile and archives the original.**" The
letter was collected, stored and shown — and never read by a model. The
awakening prompt existed in the source and was called by nothing. The user
wrote the most valuable thing the app asks for, and it sat in a field.

**Root cause.** The prompt was written with the onboarding. The call was
never wired, because there is no provider configured at that moment in the
default flow.

**Fix.** The distillation is a real call now. It runs as soon as there is a
model to read the letter with — after the Awakening if a provider is already
configured, otherwise the moment the user saves one in Settings. The model
reads the letter and the answers and writes down the profile, the needs map,
the first stats and the first titles. Code owns the limits: a stat without
evidence is dropped, the needs map is capped and clamped, the history of a
stat that already exists is kept, and the user's own words are never emptied.
The original letter stays archived, and a rewritten letter is read again.

**Verification.** `npx tsc --noEmit`; thirteen tests cover the distillation.

---

## B-062 — The profile had no constraints, no works, no fails and no avoid

**File:** `src/engine/world.ts`, `src/engine/types.ts`
**Status:** Fixed

**Symptom.** plan.md §10.3: "A profile on the user, written slowly and used
constantly: goals, constraints, patterns, what works, what fails, what to
avoid." The profile had the goals, the baseline, the schedule, the failures
and the observations. The four lines the plan names — constraints, what
works, what fails, what to avoid — did not exist anywhere, so the model had
nowhere to put the most actionable thing it learned about a person.

**Root cause.** The profile type was written before the awakening
distillation existed.

**Fix.** The profile carries all four. The distillation fills them and the
weekly review can rewrite them.

**Verification.** `npx tsc --noEmit`; the awakening tests cover them.

---

## B-063 — The schedule was never collected

**File:** `app/awakening.tsx`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** plan.md §10.1 lists the schedule among the initial setup. The
profile had a `schedule` field, the prompt asked for it, and nothing ever
wrote it: the field was always empty, so the planner was told "Their
schedule: unstated" every single night.

**Root cause.** The assessment scene asked for the goals, the baseline and
the failures, and stopped one short.

**Fix.** The assessment asks for the schedule as well. The plan's cues are
built on the user's real day, and the System cannot see the real day.

**Verification.** `npx tsc --noEmit`.

---

## B-064 — The onboarding never asked for the plan length or auto-run

**File:** `app/awakening.tsx`
**Status:** Fixed

**Symptom.** plan.md §10.1 lists the initial setup: "the Complete Day time,
plan length and whether auto-run is on." The Awakening asked for the Complete
Day time and stopped. The plan length and auto-run were only reachable
through Settings, after the first days were already spent with the wrong
values.

**Root cause.** The scene list was built from the design and the plan's list
of setup items was not checked against it.

**Fix.** The last scene is the daily rhythm: the Complete Day time, the plan
length and whether auto-run is on. The auto-run time is set to the close
time, because the auto-run closes the day.

**Verification.** `npx tsc --noEmit`.

---

## B-065 — A planning flag survived the app being closed

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** The world kept a `planning` flag and it was written to storage.
If the process was killed during a planning call, the flag came back `true`
and the Space showed "Planning." forever, waiting for an answer that was
never coming.

**Root cause.** A flag that describes a live process was persisted.

**Fix.** A planning call cannot outlive the process, so a world loaded from
storage always comes back as "not planning".

**Verification.** `npx tsc --noEmit`.

---

## B-066 — The tool budgets were defined twice

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** plan.md §13: the budgets are frozen and code-owned. The journal
kept its own copy of the four daily limits — eight nudges, two interrupts,
three questions, two mid-day wakes — next to the engine's `PLAN_LIMITS`.
They happened to agree. The next tuning pass would have changed one and not
the other, and the tool layer and the engine would have disagreed about how
many interrupts a day is allowed.

**Root cause.** The journal built its limits by hand.

**Fix.** The journal reads `PLAN_LIMITS`. One place holds the numbers.

**Verification.** `npx tsc --noEmit`.

---

## B-067 — The planning state was cleared by whichever call finished first

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The nightly plan and a mid-day rewrite can be in flight at the
same time. Both set one boolean. The first to finish cleared it, so the app
stopped showing the planning state while the other call was still running —
and the Space could show a plan while the day was still being written.

**Root cause.** A flag where a count was needed.

**Fix.** The planning state is a count. It stays true until the last call
finishes, and the world flag follows the same count.

**Verification.** `npx tsc --noEmit`.

---

## B-068 — The profile evidence was never passed to the prompt

**File:** `src/ai/planner.ts`, `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The planning prompt has three dedicated lines for the user's
baseline, schedule and what has failed before. The planner never passed
them, so the prompt always printed "unstated" for all three. The facts
reached the model only through the raw profile dump.

**Root cause.** The prompt options were declared and the call site was not
updated.

**Fix.** The planner passes the three fields from the profile.

**Verification.** `npx tsc --noEmit`.

---

## B-069 — A mid-day wake could be swallowed by a call already in flight

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** A wake trigger fired while the nightly plan was still running.
The wake was dropped: the trigger was marked spent, the day was never
rewritten, and the user was left with a day shaped for a situation they had
already left.

**Root cause.** The rewrite shared one lock with the nightly plan, and the
second caller returned instead of waiting.

**Fix.** The rewrites are chained. A wake waits its turn and then runs. The
budget is checked again when it runs, because the previous rewrite may have
spent it in the meantime.

**Verification.** `npx tsc --noEmit`.

---

## B-070 — The wake trigger fired from inside the state updater

**File:** `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** The thirty-second tick called the model from inside the state
updater. An updater is supposed to be a pure function of the state, and this
one started a network call from inside it. The call was fired once, but the
shape was wrong: the updater's return value and its side effect had no
defined order, and a future change to `update` could have fired it twice.

**Root cause.** The trigger and the action were written in one expression.

**Fix.** The updater decides and marks the trigger spent. The call to the
model happens after it, outside the updater.

**Verification.** `npx tsc --noEmit`.

---

## B-071 — The ranking answer was a 34-pixel chip with a line of instructions

**File:** `app/question.tsx`, `src/components/Ranking.tsx` (new),
`src/components/Forms.tsx`, `src/components/Glyph.tsx`
**Status:** Fixed

**Symptom.** design.md §13.6: "For the System's question cards: large pill
options stacked or wrapped, at least 56 tall... Ranking answers use drag
handles that appear only while dragging." The ranking was rendered with the
ordinary `Chip` — 34 pixels tall, under half the minimum — and the only way
to reorder it was to tap an item, which threw it to the top. A caption
explained it: "Tap an item to move it to the top." That caption is exactly
the instructional text design.md §16.7 forbids.

**Root cause.** The ranking reused the chip that the rest of the app uses,
which was built for a filter row and not for an answer.

**Fix.** The ranking is its own component. The rows are 56-pixel pills. A
row is dragged to reorder it and the drag handle appears only while the row
is being dragged. A screen reader reorders the same list with the increment
and decrement actions, so the answer is never unreachable. The sheet now
carries its own gesture root, without which a drag inside the modal never
sees the touch.

**Verification.** `npx tsc --noEmit`. The drag itself needs a device.

---

## B-072 — A revealed sealed quest could never be opened or completed

**File:** `src/engine/world.ts`, `app/quest.tsx`, `app/complete-day.tsx`,
`src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** An interrupt fires, the System speaks, the user accepts — and
then the quest is a ghost. The Today screen lists it, but opening it says
"This quest is gone." The engine never found it either: accepting it set no
timer, completing it paid no reward, and closing the day did not count it,
so it carried no stakes either. The most dramatic moment in the app ended
with nothing.

**Root cause.** Sealed quests live in `plan.sealed[].quest`, and the quest
model only knew about `plan.quests` and the dungeon floors. `findQuest` and
`planQuests` never looked at the sealed content, so every part of the quest
lifecycle — accept, start, complete, decline, expire — quietly did nothing
for it.

**Fix.** The sealed quests are quests. `findQuest` finds them, so they can
be accepted, run, completed and paid. A new `dayQuests` holds the quests the
day actually had: the plan's own quests and the sealed quests that were
revealed. The tally, the rewards, the stakes, the expiry and the Space all
read that one list, so they can never disagree about what the day held. A
sealed quest nobody ever saw is not part of the day.

**Verification.** `npx tsc --noEmit`; nine tests in `tests/sealed.test.ts`
cover the whole path, from the reveal to the payout and the stakes.

---

## B-073 — The interrupt screen looked up the wrong plan

**File:** `app/interrupt.tsx`, `src/hooks/useAppLifecycle.ts`,
`src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** With a two-day plan book, the interrupt takeover opened without
its quest: no objective, no reward chip, no stakes chip, and the headline
fell back to "Interrupt." instead of "The System saw that." The same lookup
fed the native overlay, so the overlay showed "A moment." with no reward.

**Root cause.** Both screens took the newest plan by date key and looked for
the event inside it. The newest plan is not necessarily the one that fired
the interrupt.

**Fix.** A new selector, `planForSealedEvent`, finds the plan that actually
holds the event, and both the screen and the delivery use it.

**Verification.** `npx tsc --noEmit`.

---

## B-074 — A finish-by quest showed its length instead of its deadline

**File:** `src/engine/timers.ts`, `app/quest.tsx`, `app/today.tsx`
**Status:** Fixed

**Symptom.** plan.md §7.1 gives a quest two timers: "start within" and
"finish by". A finish-by quest showed "45 min" — the length it was allowed
to take — and never showed the clock time it had to be finished by. The
liquid fill on the Core never moved either: the progress was measured
against the length while the timer ran to the deadline, so the fraction was
negative and the ring stood at zero.

**Root cause.** The screens read `quest.timer.minutes` directly, and the
progress divided the remaining time by that same number.

**Fix.** `questTimerLabel` says what the timer means — "By 21:00" or
"45 min" — and `questProgress` measures the window from the moment the quest
was accepted, so a finish-by quest fills the ring between the acceptance and
the deadline.

**Verification.** `npx tsc --noEmit`; the timer tests cover both.

---

## B-075 — The mid-day rewrite could break the budgets of the day

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The rewrite replaced the sealed content of the day with the
model's new content, unchecked. A day that had already spent its two
interrupts could come back with two more, and the interrupt budget — frozen
and code-owned, plan.md §13 — was gone. Worse, every interrupt was reset to
"armed", so an interrupt the user had already declined could fire a second
time later the same day.

**Root cause.** The merge trusted the model and forgot the day it was
merging into.

**Fix.** The sealed content of an amended day is merged, not replaced. What
the day already has stays, with its state: a declined interrupt stays
declined. New sealed content is only added while the day's budgets allow,
and the rewrite's own question cards count against the question budget.

**Verification.** `npx tsc --noEmit`; the sealed tests cover the merge, the
preserved state and the budget.

---

## B-076 — The two-minute version kept the hour-long timer

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The two-minute version — the smallest door into the quest, and
one of the four laws in plan.md §11 — kept the original expiry. A two-minute
task had an hour to be done. It also jumped straight from "offered" to
"in-progress", a transition the quest state machine does not allow, so the
one rule that keeps the world honest was bypassed.

**Root cause.** The action set a flag and a state and forgot the clock.

**Fix.** The two-minute version gets its own two-minute clock and goes
through the same door as every other quest: accepted, then running.

**Verification.** `npx tsc --noEmit`; two tests cover the clock and the
transition.

---

## B-077 — The two-minute version did not show on the screen

**File:** `app/quest.tsx`
**Status:** Fixed

**Symptom.** After taking the two-minute version, the quest screen still
showed the big target — "20 squats" for a two-minute task — and the big
title. The user took the small door and the room did not change.

**Root cause.** The screen read the plan's quest and never asked whether the
smaller version had been taken.

**Fix.** The screen reads the runtime: once the two-minute version is taken,
the title, the target and the clock are the small ones. The action itself is
now the secondary pill design.md §15.3 asks for.

**Verification.** `npx tsc --noEmit`.

---

## B-078 — The ceremony could strand the user

**File:** `app/complete-day.tsx`
**Status:** Fixed

**Symptom.** The Complete Day ceremony ends with the Core pulsing while the
next day is written. If no plan ever landed, the screen sat on "Ready." with
no way out: the user had closed the day and could not get back to the app.

**Root cause.** The screen only ever navigated on the success path.

**Fix.** When the plan does not arrive, the ceremony says so and offers
"Continue". The day is closed either way.

**Verification.** `npx tsc --noEmit`.

---

## B-079 — The Space never offered a quest the user had already accepted

**File:** `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The user accepted a quest and walked away. The Space kept
saying "two floors today" and offering *Begin* on some other quest. The
quest they had accepted was only reachable from Today.

**Root cause.** The Space looked for a running quest and an offered quest,
and nothing in between.

**Fix.** One focus for the whole screen: a running quest, then an accepted
one ("Ready when you are." and *Start*), then an offered one. A sealed quest
that was revealed counts too, so an interrupt the user accepted can be
resumed from the Space.

**Verification.** `npx tsc --noEmit`; the selector tests cover it.

---

## B-080 — A stale copy of the world was written back over the live one

**File:** `app/return.tsx`, `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** The Return screen and the app lifecycle both marked the missed
days. Each did it with the state their render had closed over, and wrote
the result back over the whole world. Whatever landed in between — a quest
that expired, a signal that was emitted — was undone.

**Root cause.** The updater was `() => result.state` instead of
`(previous) => ...`.

**Fix.** The marking runs against the live world. It is idempotent, so the
two callers cannot double-charge the missed days.

**Verification.** `npx tsc --noEmit`.

---

## B-081 — The history counted a partial quest as a failure

**File:** `app/you.tsx`
**Status:** Fixed

**Symptom.** A day with one cleared quest and one half-cleared quest showed
"1/2" on the You screen while the ceremony had said "2/2". The engine counts
a partial as done; the history did not.

**Root cause.** The history filtered for `completed` only.

**Fix.** It counts `completed` and `partial`, the same way the engine does.

**Verification.** `npx tsc --noEmit`.

---

## B-082 — The slider answer had no thumb and could not be dragged

**File:** `src/components/SliderAnswer.tsx` (new), `app/question.tsx`
**Status:** Fixed

**Symptom.** design.md §13.6: "Slider answers use a thick pill track with a
`bone` thumb and an `ember` fill." The card drew a track and a fill and
nothing else: no thumb, and the value could only be moved with two text
buttons.

**Root cause.** The slider was drawn inline on the question screen, as a
track and a pair of labels.

**Fix.** The slider is its own component. The track is a thick pill with an
ember fill and a bone thumb; the thumb is dragged and the value snaps to the
step the card declares. The stepper stays, because it is the same answer
without a drag, and the whole control carries the increment and decrement
actions for a screen reader.

**Verification.** `npx tsc --noEmit`; the export bundles. The drag itself
needs a device.

---

## B-083 — The interrupt notification opened a dead screen

**File:** `src/services/notifications.ts`, `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** The System interrupts out of turn and posts a notification. The
user taps it and lands on the interrupt screen with no interrupt: no quest,
no reward, no stakes, and both buttons do nothing.

**Root cause.** The notification carried the route (`/interrupt`) but not the
id of the interrupt it was about. The screen looks the interrupt up by id.

**Fix.** The target of a notification is built in one place, and an interrupt
carries its id into the route.

**Verification.** `npx tsc --noEmit`.

---

## B-084 — A notification tapped while the app was dead did nothing

**File:** `src/services/notifications.ts`, `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** The app was killed. The user tapped the notification. The app
opened on the Space, as if the tap had never happened. The response listener
only hears taps made while the app is alive.

**Root cause.** Only the live listener was wired. A cold start has no
listener, and the last response was never read.

**Fix.** The last notification response is read on start and followed when
it is recent — ten minutes, enough to cover the tap and the launch, short
enough that yesterday's notification is not opened today.

**Verification.** `npx tsc --noEmit`.

---

## B-085 — The background plan was written without the user's memory

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The auto-run wrote the next day at six in the morning, in the
background, with no memory: the prompt's map said "(no memory files yet)"
and the plan knew nothing about the letter, the patterns or the notes to
self. The same plan written by hand in the app reads all of it.

**Root cause.** The worker called the planner without the memory it had
already loaded from the disk.

**Fix.** The worker passes the memory files it loaded, and the closed day is
written down with the plan's own reason and the day's signals, the same way
the app writes them.

**Verification.** `npx tsc --noEmit`.

---

## B-086 — The pre-digest had nothing to retrieve

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** plan.md §6.3 step 2: the pre-digest "retrieves the few most
relevant past notes". The retrieval ran over an empty list, so the section
"Relevant past notes" never appeared in any prompt. The embedding index, the
cosine search and the tags all worked — over nothing.

**Root cause.** The planner accepted `pastNotes` and nobody ever passed it.
The memory files were passed as the map, and the map is a list of names.

**Fix.** The notes are derived from the memory files — the user's own
words, not the frozen core — and the retrieval searches them. A caller may
still pass its own notes.

**Verification.** `npx tsc --noEmit`.

---

## B-087 — A common Gate pull rang a warning

**File:** `app/gate.tsx`
**Status:** Fixed

**Symptom.** design.md §9: a rare-or-better reveal is a success haptic. A
common pull rang the warning haptic — the same one the app uses when
something is wrong — so the most ordinary outcome in the app felt like an
alarm. The Gate's hold also scaled the Core over eight hundred
milliseconds even with the reduced-motion setting on.

**Root cause.** The haptic fell back to "warning" instead of to nothing, and
the hold animation did not read the reduced-motion setting.

**Fix.** A common pull has no notification haptic, and the hold does not
travel when the system asks for less movement.

**Verification.** `npx tsc --noEmit`.

---

## B-088 — The digest named a revealed sealed quest by its raw id

**File:** `src/engine/digest.ts`
**Status:** Fixed

**Symptom.** A day with an interrupt that the user accepted and cleared
produced a digest line reading `iq1` instead of the quest's title. The planner
reads the digest (plan.md §6.3 step 1) and has no idea what "iq1" was.

**Root cause.** The digest's quest lookup covered the plan's own quests only.
A sealed quest is not in `plan.quests`; it lives inside `plan.sealed`.

**Fix.** The lookup covers the sealed content as well. A revealed sealed quest
is a quest the day held, so the digest can name it.

**Verification.** `tests/digest.test.ts` — "names a revealed sealed quest by
its title, not its id".

---

## B-089 — The digest listed quests a rewrite had removed

**File:** `src/engine/world.ts`, `src/engine/digest.ts`
**Status:** Fixed

**Symptom.** After a mid-day rewrite, the digest still listed the quests the
rewrite had taken off the table. The planner learned that the user had failed
quests the System itself had cancelled, and the stakes of the cancelled quests
were charged at close.

**Root cause.** `closeDay` built the digest from the plan's quest list rather
than from the list of quests the day actually held.

**Fix.** The engine owns the day's list — `dayQuests` — and the close, the
tally and the digest all read it. A quest nobody ever saw is not in the day's
tally and carries no stakes.

**Verification.** `tests/digest.test.ts` — "leaves out a quest the rewrite
took off the table".

---

## B-090 — The provider-failure path dropped the activated plan from the book

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** When the provider threw, the starter plan ran the day — but the
plan book came back without it. The day was live and the plan behind it was
gone, so a restart found a live day with no plan, and the reveal had nothing
to show.

**Root cause.** The failure path staged the later days from the *old* book
instead of from the book the activation had just produced, so the activated
day was overwritten by the staging.

**Fix.** The later days are staged from the activated book.

**Verification.** `npx tsc --noEmit`; the engine tests cover the staging.

---

## B-091 — Activating a staged plan wiped the first day's in-flight quests

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A staged second day went live and every quest the user had
accepted or started in the first day vanished from the runtime table. The work
was gone: the timers, the streaks, the rewards.

**Root cause.** `activatePlan` rebuilt the runtime tables from scratch and
kept nothing.

**Fix.** The runtimes of the day being activated start fresh. The runtimes of
another day that is still open are kept — accepted and in-progress quests
survive. Settled runtimes are dropped, because the digest already holds them.

**Verification.** `tests/world.test.ts` — "keeps the work of a day that was
never closed" and "drops the settled runtimes of the day before".

---

## B-092 — The weekly review ran with no digests and no memory

**File:** `src/ai/prompts/tasks.ts`, `src/ai/planner.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** plan.md §10.6: the weekly review "reviews which quest types and
timings worked" and "compacts memory". The prompt it was given contained
neither the week's digests nor the memory files. The review could not do
either job: it had no evidence to review and nothing to compact.

**Root cause.** The review was wired up before the prompt carried anything.

**Fix.** The review is given the last seven digests and the memory files. The
frozen core is left out: the rules are not the user's history.

**Verification.** `tests/digest.test.ts` — "is given the week it has to
review" and "is given the memory it has to compact".

---

## B-093 — The pre-written reply lines were never shown to the user

**File:** `src/domain/replies.ts` (new), `app/quest.tsx`
**Status:** Fixed

**Symptom.** plan.md §6.1 asks for "reply lines: pre-written response
variants per quest: on time, late, partial, streak, personal best, dodged",
and §4 describes the moment the user clears a floor: "a pre-written reply
appears, matching 'on time, personal best': short and cold." The plan schema
validated the lines, the validator required one set per quest, and nothing
ever read them. The quest window ended on a bare result.

**Root cause.** The reply lines were written, validated and stored. The moment
that was supposed to show them was never built.

**Fix.** A picker chooses the line that matches what happened — on time,
late, partial, streak, personal best or dodged — and the quest window shows
it in the completion Moment.

**Verification.** `tests/replies.test.ts` — eleven cases over the variants and
the picker.

---

## B-094 — A quest that had not ended was reported as "dodged"

**File:** `src/domain/replies.ts`
**Status:** Fixed

**Symptom.** A quest the user had accepted but not yet finished was reported
as dodged — the one line that accuses the user of skipping. The System
punished a quest that was still running.

**Root cause.** The picker treated "not completed" as "not done", and dodged
was the only remaining bucket.

**Fix.** A quest that has not ended has no line. The picker returns nothing
and the screen shows no line at all.

**Verification.** `tests/replies.test.ts` — "a quest that has not ended has
no line".

---

## B-095 — Several touch targets were below 48dp

**File:** `src/components/Surfaces.tsx`, `app/market.tsx`, `app/gate.tsx`
**Status:** Fixed

**Symptom.** design.md §17: "Touch targets 48dp minimum". The Market tab
pill was 40dp tall, and the Chip, the Switch and the Gate's "Odds" action
were all smaller than the minimum. The visual stays small, but the tap area
does not.

**Root cause.** The controls were sized to their label.

**Fix.** The Market pill is at least 48dp tall. The Chip and the Switch keep
their small look and carry a hit slop that takes them to the minimum. The
"Odds" action carries a label and a hit slop.

**Verification.** `npx tsc --noEmit`.

---

## B-096 — Interactive rows had no accessibility label

**File:** `app/you.tsx`, `app/vault.tsx`, `app/settings.tsx`
**Status:** Fixed

**Symptom.** The stat rows, the Codex and Market rows and the Settings rows
were read out as unlabelled buttons. A screen-reader user heard "button" and
nothing else.

**Root cause.** The rows had a role but no label.

**Fix.** Every one of them carries a label that names the thing and its
state.

**Verification.** `npx tsc --noEmit`.

---

## B-097 — Two days in the book could share a quest id

**File:** `src/engine/planIds.ts` (new), `src/engine/world.ts`,
`src/state/store.tsx`, `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The world keeps one runtime table for the quests of the day.
plan.md §6.2 allows two days in the book at once, and the model is free to
write "q1" in both of them — the starter plan writes the same ids every day.
The second day's "q1" overwrote the first day's runtime: the work of the
first day disappeared, and the day's tally counted the wrong quest.

**Root cause.** An id was a key in a shared table, and nothing kept the ids of
two days apart.

**Fix.** A day that goes into the book takes ids no other day uses. Only the
ids that really collide are renamed, and everything that points at them — the
reply lines, the contingency conditions, the market effects — moves with them.
The gate pool and the market stock are cross-day objects and are never
touched: the gate remembers what it pulled and the market remembers what it
sold.

**Verification.** `tests/planIds.test.ts` — nine cases, including two starter
days in one book and the first day's work surviving the second day's
activation.

---

## B-098 — A rewrite could take over a revealed sealed quest

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A mid-day rewrite wrote a quest under the id of a sealed quest
the user had already accepted and started. The new quest took the runtime of
the sealed one: the sealed quest's work was lost, and the day held two quests
under one id.

**Root cause.** The rewrite only knew about the quests it was carrying. A
revealed sealed quest is live too, and its id was not reserved.

**Fix.** The live ids of the day — the carried quests and the revealed sealed
quests — are reserved. A rewrite that uses one of them does not take it over.

**Verification.** `tests/planIds.test.ts` — "does not let the rewrite take
over a revealed sealed quest".

---

## B-099 — Tomorrow's plan was activated the night before

**File:** `src/state/store.tsx`, `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The plan for tomorrow was put on the stage the night before, at
the close of the day. Two things broke. The day looked lived in before the
user had touched it — `openedAt` was set at ten in the evening. And the
missed-day count went wrong: plan.md §5.5 counts the days between the last
opened day and today, and the last opened day was tomorrow, so the days in
between were never marked missed.

**Root cause.** One call did two jobs: it wrote the plan and it opened the
day.

**Fix.** A plan for a later day waits in the book for its date. The day opens
when the user comes back for it.

**Verification.** `npx tsc --noEmit`; the selector and engine tests cover the
day lifecycle.

---

## B-100 — The Plan reveal never played when the reveal waited for morning

**File:** `app/index.tsx`, `app/complete-day.tsx`
**Status:** Fixed

**Symptom.** design.md §15.5: "The Core pulses while the plan is generated.
When ready, the Plan reveal plays or waits for morning according to the
setting." The default setting waits for morning, and with it the reveal never
played at all. The user saw the new day appear with no ceremony.

**Root cause.** The reveal was only routed to from the close of the day, and
only when the setting was "close".

**Fix.** The Space plays the reveal when the day's plan goes live and the
reveal is held for morning. It plays once, in the moment the plan went live,
and it is not replayed every time the app is opened.

**Verification.** `npx tsc --noEmit`.

---

## B-101 — The reveal showed the wrong plan and opened an empty Today

**File:** `app/plan-reveal.tsx`, `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The reveal took the newest plan in the book. With a two-day book
that was tomorrow's plan, shown in the morning when the user was about to
live today's. And its "Enter" button always opened Today — which, in the
evening, holds no plan at all, because the plan for tomorrow is still waiting
for its date. The user pressed Enter and got "Nothing scheduled."

**Root cause.** One selector served two moments: the close, where the plan
on show is the one just written, and the morning, where it is today's.

**Fix.** A selector for the plan on show. The reveal enters Today when the
plan is live and the Space when it is still waiting for its date.

**Verification.** `tests/selectors.test.ts` — "the plan on show".

---

## B-102 — The plan went live before the user's wake time

**File:** `src/state/store.tsx`, `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** The wake time is the moment the plan is revealed. The day went
live the moment the app was opened, at any hour: open the app at one in the
morning and the day's floors were on the stage, hours before the plan was
meant to be seen.

**Root cause.** The wake time was used for the notification and the caption
and nothing else.

**Fix.** With the reveal held for morning, a plan written the night before
waits for the wake time. The lifecycle tick opens the day when the time
comes, so the day opens even when the app was already open.

**Verification.** `npx tsc --noEmit`.

---

## B-103 — The day ran on a pre-written plan and said nothing

**File:** `src/engine/types.ts`, `src/engine/starterPlan.ts`,
`src/engine/validator.ts`, `src/ai/planner.ts`, `app/today.tsx`
**Status:** Fixed

**Symptom.** plan.md §18: "Model unreachable: pre-generated fallback content
keeps the day running." The day ran on the starter plan, or on a scaled-down
copy of yesterday's, and the app never said so. The world carried a flag for
it, read from the wrong field, and no screen ever read it. design.md §16.11
is explicit about the copy: "State what happened and what to do."

**Root cause.** The fallback was a fact about the plan, and it was stored as
a fact about the world instead — where it was cleared the moment the plan
went live.

**Fix.** The plan itself carries the mark. The starter plan and the scaled
-down plan carry it, the day screen reads it, and the copy says what happened
and what is being done about it.

**Verification.** `npx tsc --noEmit`; `tests/starterPlan.test.ts` covers the
starter plan.

---

## B-104 — A sealed hidden quest with a window never fired

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** plan.md §7.3: a hidden quest is "written the night before,
sealed, and revealed when a condition is met, when the day is quiet, or at a
random moment." The schema allows three kinds of sealed event — `hidden-quest`,
`interrupt` and `question` — and the window branch of
`evaluateSealedEvents` only handled two of them. A hidden quest with a window
and no contingency rule stayed sealed for the whole day: it never appeared on
Today, it never counted in the tally, and the user never saw it.

**Root cause.** The branch for `event.kind === 'hidden-quest'` was never
written. The contingency branch handled it, so a hidden quest only worked when
the plan also wrote a rule for it.

**Fix.** The window branch reveals a hidden quest the same way the other
kinds fire: the quest joins the day as an offered quest, marked `sealed`, and
the day's nudge budget is spent.

**Verification.** `tests/budgets.test.ts` — "reveals a hidden quest when its
window opens".

---

## B-105 — An interrupt that fired threw away the work on its quest

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A sealed event can be revealed by a rule and then fire again on
its own schedule. When it fired, the engine wrote a fresh `offered` runtime
over the quest id. A quest the user had already accepted and started went
back to `offered`, with its timer and its progress thrown away.

**Root cause.** The reveal wrote the runtime unconditionally, instead of only
writing it when the quest was not on the stage yet.

**Fix.** The runtime is only written when there is none. A quest that is
already live keeps its state, its timer and its work.

**Verification.** `tests/budgets.test.ts` — "never throws away the work done
on a quest that fires later".

---

## B-106 — The day's budgets were only checked when the plan was written

**File:** `src/engine/budgets.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** plan.md §14.3 gives the day a physics: a number of nudges, a
number of interrupts, a number of question cards and a number of mid-day
wakes. The caps were enforced by the validator, which reads one plan. Nothing
checked them while the day ran, so a day that asked for more than the cap —
through a rewrite, through a plan the validator let through, or through the
sealed content — spent more than the world allows.

**Root cause.** The budget was a property of the plan and never became a
property of the day. There was no ledger of what the day had actually spent.

**Fix.** The day keeps a ledger: `WorldState.budget`. It starts empty when a
plan goes live, and the engine spends it when the System speaks, when a card
is asked, when a hidden quest appears and when the day is rewritten. A budget
that is spent stays spent, whatever the plan asked for. The caps live in one
place, `DAY_BUDGET_LIMITS`, so the validator, the engine and the tool layer
read the same numbers.

**Verification.** `tests/budgets.test.ts` — the ledger, the interrupt cap, the
question cap and the hidden-quest reveal.

---

## B-107 — A rewrite could push the day over the question budget

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The merge of a rewritten day capped the question cards against
the *rewrite's own* card count. The cards the day had already put in front of
the user were not counted. A day that had asked its three cards and was then
rewritten could end up with six.

**Root cause.** The merge counted the plan, not the day. The day's spend was
not known to the merge.

**Fix.** The merge is given the day's remaining room: the cards the user has
already seen, the cards still waiting in the queue and the rewrite's own
cards all count against the cap. The rewrite's cards are trimmed to what is
left, and the sealed question events are trimmed after that.

**Verification.** `tests/budgets.test.ts` — "cannot push the day over the
question budget".

---

## B-108 — The gated tool tier kept its own budgets, apart from the engine's

**File:** `src/memory/tools.ts`, `src/memory/journal.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** plan.md §14.4 puts the interrupts, the hidden quests and the
mid-day wakes in the gated tier, where "budgets and cooldowns apply". The
tool layer kept its own counters and its own limits object, copied by hand in
three places. Nothing connected it to the day: the gated calls could approve
an interrupt the engine would have refused, and the numbers could drift apart
the moment a limit was retuned.

**Root cause.** The tool layer was written before the day had a ledger, so it
kept a ledger of its own.

**Fix.** The tool layer takes a live day. With one, the gated tier spends the
day's ledger and reads the day's cooldowns; without one it keeps the run's own
counters, which is what the journal does. The limits come from
`DAY_BUDGET_LIMITS`, the one place that holds them, and the store binds the
tool layer to the live day.

**Verification.** `tests/budgets.test.ts` — "the gated tool tier".

---

## B-109 — A rewrite dropped a question card the user was about to see

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The mid-day rewrite replaced the question queue with the
rewrite's own cards. A card that was already waiting — one the user was about
to be shown over the Space — was dropped and never asked.

**Root cause.** The queue was rebuilt from scratch instead of being carried
over.

**Fix.** The cards that were already waiting stay waiting. The rewrite's cards
join them, within the day's question budget.

**Verification.** `tests/budgets.test.ts` — "keeps a card that was already
waiting".

---

## B-110 — The morning Plan reveal replayed itself

**File:** `app/index.tsx`
**Status:** Fixed

**Symptom.** The Space routed to the Plan reveal whenever the day had opened
in the last ten minutes. The effect depends on the plan book, and the sealed
evaluation rewrites the book on every tick, so every thirty seconds the user
was thrown back in front of the reveal. Coming back to the Space from the
reveal did it again, because the route was replaced and the screen remounted.

**Root cause.** The trigger was a moment, not a moment *and* a fact. Nothing
recorded that the reveal had already played.

**Fix.** The day records that the reveal has played (`DayRuntime.revealShownAt`).
The Space marks the day before it routes, so the reveal plays once per day.

**Verification.** `tests/budgets.test.ts` — "the plan reveal".

---

## B-111 — The plan-book staging was duplicated and untestable

**File:** `src/engine/planBook.ts`, `src/state/store.tsx`,
`src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The store staged the days after the first with a private
function; the background worker staged them again, inline, with the same
rules. The two copies had already drifted once: the store's provider-failure
path staged from the old book and dropped the day it had just activated
(B-090). The rule that decides whether a day goes live could not be tested
without the React store.

**Root cause.** The rule for the plan book lived in the layer that happened to
need it first.

**Fix.** `src/engine/planBook.ts` holds the rule. The store and the worker
both call it, and the rule is tested on its own.

**Verification.** `tests/planBook.test.ts`.

---

## B-112 — The schedule and the active quests were never written down

**File:** `src/memory/journal.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** plan.md §12.2 gives the folders two files that describe what is
happening right now: `ops/schedule.md` and `quests/active.md`. Both were
seeded and never written, so the planner read two empty files every night and
had no idea what the user's day looked like or what was on the stage.

**Root cause.** The journal folded closed days and weekly reviews into the
memory, but nothing described the live world.

**Fix.** `journalWorld` writes the live schedule and the live quests, and the
store calls it whenever the day, the settings or the plan change. Both files
hold the current truth, so they are rewritten rather than appended to.

**Verification.** `tests/memory.test.ts` — "the live world in the files".

---

## B-113 — The reveal was not marked, so it could play twice in a day

**File:** `src/engine/types.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The Plan reveal belongs to the moment the plan goes live
(design.md §15.7). Nothing in the world said that it had played, so the only
thing standing between the user and a second reveal was the age of the day.

**Root cause.** The reveal was routed from the screen, where there is nowhere
to keep a fact about the day.

**Fix.** The fact lives on the day: `DayRuntime.revealShownAt`, written by
`markRevealShown`. The mark is part of the world, so it survives a restart.

**Verification.** `tests/budgets.test.ts` — "plays once for a day".

---

## B-114 — A hook ran after an early return, so the screen could crash

**File:** `app/quest.tsx`
**Status:** Fixed

**Symptom.** The Quest screen looked for its quest and, when the quest was not
there, returned the "This quest is gone" screen. The hook that picks the
reply line ran *after* that return. A quest that appeared or disappeared
between two renders — the day closed, the plan was rewritten, the clock
ticked — changed the number of hooks the screen called. React threw "Rendered
more hooks than during the previous render" and the screen died.

**Root cause.** An early return was placed between two hooks. The rule is
simple and was broken: every hook in a component runs on every render.

**Fix.** The hook moved above the early return. It returns nothing when there
is no quest, so the count never changes.

**Verification.** `npx tsc --noEmit`; the reply-line test still passes
(`tests/replies.test.ts`).

---

## B-115 — The Plan reveal setting had no control at all

**File:** `app/settings.tsx`
**Status:** Fixed

**Symptom.** `settings.revealPlanAt` decided whether the new day was shown in
the morning or at the close of the night before. The setting existed, the
planner read it, both screens obeyed it — and no screen ever let the user
change it. The app shipped with the morning reveal and no way to choose.

**Root cause.** The setting was added with the behaviour and never given a
control.

**Fix.** Settings has a "Plan reveal" row with the two choices, and the choice
is written to the world like any other setting.

**Verification.** `npx tsc --noEmit`.

---

## B-116 — A model on the user's own machine was refused for having no key

**File:** `src/ai/client.ts`, `src/state/store.tsx`,
`src/services/scheduler.ts`, `app/today.tsx`, `app/settings.tsx`
**Status:** Fixed

**Symptom.** "Is a model set up?" was answered by "is there an API key?" A
user running Ollama or LM Studio on their own machine — an endpoint the app
supports, since it speaks the OpenAI shape — was told there was no model, and
the day fell back to the starter plan every night.

**Root cause.** One question was standing in for two: whether an endpoint and
a model name are set, and whether a key is needed for that endpoint.

**Fix.** `providerReady` asks the two questions separately. A local endpoint
needs no key, and the request no longer sends an empty bearer token that some
local servers answer with a 401.

**Verification.** `tests/provider.test.ts`.

---

## B-117 — The dock's route map was copied four times and stacked screens

**File:** `src/components/Shell.tsx`, `app/index.tsx`, `app/today.tsx`,
`app/vault.tsx`, `app/you.tsx`
**Status:** Fixed

**Symptom.** The mapping from a dock destination to a route was written out
four times, one per screen with a dock. And the dock pushed its route even
when the destination was already the screen the user was on, so pressing the
tab you were already in stacked a second copy of that screen behind the back
gesture.

**Root cause.** The dock and the routes came apart, and nothing stopped the
dock from navigating to where it already was.

**Fix.** The mapping lives with the dock, in `src/components/Shell.tsx`. The
dock ignores a press on the destination it is already showing.

**Verification.** `npx tsc --noEmit`.

---

## B-118 — The rewards jumped to their final value instead of counting up

**File:** `src/hooks/useCountUp.ts`, `app/complete-day.tsx`
**Status:** Fixed

**Symptom.** design.md §15.5: "Rewards as up to three numerals with currency
glyphs (xp, gold, keys), counting up one after another." The tally counted up.
The three reward numerals appeared at their final value, all at once, with no
count and no order.

**Root cause.** The rewards were not wired to the counter at all, and the
counter could not be delayed, so it could not line the three up.

**Fix.** The counter takes a delay. The three rewards count up one after
another: xp, then gold 200ms later, then keys 200ms after that.

**Verification.** `npx tsc --noEmit`; the change is visual, so it needs a
device to see.

---

## B-119 — Every locked entry showed a lock, so the player could not see the shape

**File:** `app/codex.tsx`
**Status:** Fixed

**Symptom.** design.md §15.9: "The full grid is visible from the start" and
locked items are "`surface-1` shapes with a darker silhouette inside: tone
only, no outlines and no question marks." The grid showed a padlock glyph for
every locked entry and the word "Locked" under every one of them, twelve times
over in a set. The shape the player was chasing was hidden behind the padlock,
and the grid was a wall of the same two words.

**Root cause.** The locked state was drawn as an icon instead of as the item's
own shape in a darker tone.

**Fix.** A locked entry shows the item's own glyph in a darker tone inside a
`surface-1` shape. The name sits under every slot, in a muted tone. The sheet
for a locked entry shows the hint and keeps the description for later: the
description is the reward.

**Verification.** `npx tsc --noEmit`; the change is visual, so it needs a
device to see.

---

## B-120 — Every item showed the same glyph and the unaffordable ones were dead

**File:** `app/market.tsx`
**Status:** Fixed

**Symptom.** design.md §15.10: "Each shows its glyph." Every item on the shelf
showed the same shard. An item the user could not afford could not be tapped
at all, so there was no way to find out what it was.

**Root cause.** The market item type had no shape of its own, and the
unaffordable state was implemented by disabling the press instead of by
dimming it.

**Fix.** Each item type has its own shape. An unaffordable item is dimmed to
half opacity and can still be opened, where the sheet says what it is and
what it costs and why the purchase is not available yet.

**Verification.** `npx tsc --noEmit`; the change is visual, so it needs a
device to see.

---

## B-121 — The Return screen scolded instead of naming the day that closes

**File:** `app/return.tsx`
**Status:** Fixed

**Symptom.** design.md §15.6: "Quiet, with no drama. One System line stating
the facts." The screen said "One day closes. The rest are gone." — a scolding
line that repeated the headline and told the user nothing they could act on.

**Root cause.** The line was written to fill the space rather than to carry
information.

**Fix.** The line names the day that closes: "Jan 5 closes."

**Verification.** `npx tsc --noEmit`.

---

## B-122 — The override note was shown even when no override was on

**File:** `app/settings.tsx`
**Status:** Fixed

**Symptom.** The Settings screen always said "The System drops the stakes and
the interruptions until the day closes", under a row that read "Rules of
today: None". The note described a rule that was not in force.

**Root cause.** The note was written as part of the group, not as part of the
setting.

**Fix.** The note appears only while an override is on.

**Verification.** `npx tsc --noEmit`.

---

## B-123 — The Gate said nothing when the pool had nothing in it

**File:** `app/gate.tsx`
**Status:** Fixed

**Symptom.** The user held the pill for the full second, the hold haptic
fired, and nothing came out. The screen said nothing, so the hold looked
broken.

**Root cause.** The pull can fail — an empty pool — and the screen treated
the failure as a no-op.

**Fix.** The Gate says so: "The Gate had nothing to give."

**Verification.** `npx tsc --noEmit`; the change is visual, so it needs a
device to see.

---

## B-124 — The permission promised workouts that are never read

**File:** `app/awakening.tsx`
**Status:** Fixed

**Symptom.** The Health Connect unlock said "Steps, sleep and workouts verify
quests." The native module reads steps and sleep. Workouts are not read, so
the app promised a thing it did not do, in the one screen where the user
decides what the app may see.

**Root cause.** The copy was written from the plan of what the permission
could carry, not from what it carries.

**Fix.** The line says what is read: "Steps and sleep. Some quests verify
themselves."

**Verification.** `npx tsc --noEmit`.

---

## B-125 — The first goal was split two different ways

**File:** `app/awakening.tsx`, `app/settings.tsx`
**Status:** Fixed

**Symptom.** The Awakening asked "What are you trying to change?" and split
the answer on commas. Settings asked for the same list and split it on new
lines. A goal with a comma in it became two goals in one screen and one goal
in the other.

**Root cause.** Two screens parsed the same field with two rules.

**Fix.** The Awakening captures one goal on one line and stores it as a
one-item list. Settings owns the list from then on, one goal per line.

**Verification.** `npx tsc --noEmit`.

---

## B-126 — A floor's screen-reader label said nothing about its state

**File:** `app/today.tsx`
**Status:** Fixed

**Symptom.** design.md §17: "Screen-reader labels describe state, not
decoration." A floor on Today announced only its title, or its title and the
word "locked". A cleared floor, a running floor and a floor with twenty
minutes left all sounded the same.

**Root cause.** The label was written before the floor had its three states.

**Fix.** The label carries the state: cleared, in progress with the timer, or
locked. The state is also marked for the screen reader.

**Verification.** `npx tsc --noEmit`; the change is visual, so it needs a
device to see.

---

## B-127 — A rewrite threw away the moment it changed the day

**File:** `src/engine/types.ts`, `src/engine/world.ts`, `app/today.tsx`
**Status:** Fixed

**Symptom.** A mid-day wake rewrote the day and nothing recorded that it had
happened. The user came back to a plan they had never seen and had no way to
know that the System had changed it while they were away.

**Root cause.** The rewrite carried no timestamp, and the day had nowhere to
put one.

**Fix.** The plan carries `amendedAt`, stamped by the rewrite. Today says
when the day changed: "Rewritten at 13:40."

**Verification.** `tests/budgets.test.ts` — "stamps the moment the day
changed".

---

## B-128 — The free tier had no semantic search

**File:** `src/memory/tools.ts`
**Status:** Fixed

**Symptom.** plan.md §14.4 lists memory search as a free-tier tool, and §17.1
calls retrieval "the biggest token saver". The tool layer could read a whole
file, write a note, patch a section and regenerate the map. It could never
ask a question of the memory, so the planner's pre-digest had nothing to
retrieve with and the AI read whole files to find one line.

**Root cause.** The tool contract was written before the retrieval work and
never grew the call.

**Fix.** `MemoryTools.searchMemory(query, topK)` searches the memory files
and answers with snippets: the file, the section and the line. The index is
built from the files themselves, so it cannot drift from what is on disk,
and a hit counts as a read.

**Verification.** `tests/memory.test.ts` — the search finds a line by
meaning, says when nothing matches, and counts a hit as a read.

---

## B-129 — The similarity check compared against the whole index

**File:** `src/memory/embeddings.ts`
**Status:** Fixed

**Symptom.** `isTooSimilar` asks "is this candidate too close to the
query?". It searched the whole index and kept the top of it. When three
unrelated notes crowded the top, the candidate that mattered was never
looked at and the answer was wrong.

**Root cause.** One search function was used for two different questions:
"what is most similar to this?" and "is this one thing too close?".

**Fix.** `EmbeddingIndex.searchIn(ids, queryVector, topK, threshold)` looks
only inside the given ids. Both faces of the rule use it, so a candidate is
always compared with the candidates.

**Verification.** `tests/memory.test.ts` — "compares the candidate against
the candidate, not against the top of the index".

---

## B-130 — A full log silently dropped the record of a closed day

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** The logs — the history summary, the archive, the events, the
decisions, the notes to self — are appended to, and the append refuses to
write when the file is over its size budget. A log that filled up stopped
accepting lines, and the day that was closed, with its quests, its signals
and the reason for the plan, was lost without a word.

**Root cause.** The budget was enforced, but nothing rolled the log over.

**Fix.** `LOG_LIMITS` gives each log a line count. `writeLog` writes, checks
the result, trims the oldest lines by count and by size, and retries. The
day is always written down.

**Verification.** `tests/memory.test.ts`.

---

## B-131 — The interrupt's System line was a placeholder

**File:** `src/services/interrupts.ts`, `app/interrupt.tsx`,
`src/domain/lines.ts`
**Status:** Fixed

**Symptom.** design.md §15.4 wants the System line to carry a fact: "You've
been scrolling for 47 minutes." Every interrupt showed the same hardcoded
line, "The System saw that."

**Root cause.** The plan had no field for the line, so the screen had
nothing to show and made one up.

**Fix.** `SealedEvent.systemLine` (160 characters at most) is written by
the plan. When it is missing, `deriveSystemLine` builds a factual line from
the condition — the minutes scrolled, the floors down, the days in a row.
`systemLineFor` picks one, and both the screen and the native delivery use
it.

**Verification.** `tests/sealed.test.ts`.

---

## B-132 — The reward chip showed one glyph for three currencies

**File:** `app/quest.tsx`, `app/interrupt.tsx`, `src/components/Surfaces.tsx`
**Status:** Fixed

**Symptom.** A reward is xp, gold and keys. The chip drew one glyph beside
one number, so a quest that paid 20 xp and 5 gold showed a single figure
and the wrong sign.

**Root cause.** The chip was written for one amount and never grew the other
two.

**Fix.** `CurrencyChip` shows a glyph and a number for every currency that
is not zero, inside one container: ember-container for a reward,
clay-container for stakes.

**Verification.** `npx tsc --noEmit`.

---

## B-133 — The multi-select question showed no picked state

**File:** `app/question.tsx`
**Status:** Fixed

**Symptom.** Tapping an option in a multi-select card changed nothing on the
screen. The user could not tell what they had picked before they answered.

**Root cause.** The picked options were held in state and never rendered.

**Fix.** The picked option turns bone with ink text, and the picked state is
announced to the screen reader.

**Verification.** `npx tsc --noEmit`.

---

## B-134 — The uncompleted-day notice fired after the day was closed

**File:** `src/services/notifications.ts`, `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** The reminder to close the day stayed scheduled after the day
was closed, so the phone asked the user to finish a day they had already
finished.

**Root cause.** The notice was scheduled and never withdrawn.

**Fix.** `cancelUncompletedDayNotice()` withdraws it. The lifecycle hook
knows whether a day is open — a day that was opened and is not closed — and
cancels the notice when there is none.

**Verification.** `npx tsc --noEmit`.

---

## B-135 — The Vault printed a slogan instead of a fact

**File:** `app/vault.tsx`
**Status:** Fixed

**Symptom.** "One key, one opening." was printed under the key count whether
or not it said anything to the user.

**Root cause.** A line of decoration, in the place a fact belongs.

**Fix.** The line appears only when it carries information: "Keys come from
cleared quests." — and only when the user has no key and cannot afford one.

**Verification.** `npx tsc --noEmit`.

---

## B-136 — The quest screen did not name the dungeon and the floor

**File:** `app/quest.tsx`
**Status:** Fixed

**Symptom.** design.md §15.3: "Top: dungeon and floor name in `caption`
`text-2`." The header said "Quest" and nothing else, so the user could not
tell which floor of which dungeon they were in.

**Root cause.** The header was written before the dungeons existed on the
screen.

**Fix.** The header reads "dungeon · floor", and falls back to the quest
alone when the plan has no dungeon for it.

**Verification.** `npx tsc --noEmit`.

---

## B-137 — The permission was read before the user could grant it

**File:** `app/awakening.tsx`, `app/settings.tsx`, `src/state/store.tsx`,
`src/hooks/useSignalSync.ts`
**Status:** Fixed

**Symptom.** The Sight unlock opened the system settings and then immediately
asked whether Usage Access was granted. The settings had only just opened,
so the answer was always "no" and the unlock never lit up. The Health
Connect unlock had the same shape, and the cards showed no state at all, so
the user could not tell whether the permission was in.

**Root cause.** The check ran where the request ran, not where the answer
arrives. The permission is granted outside the app.

**Fix.** `actions.syncSignals()` reads the permissions when the app comes
back to the foreground. The unlock cards say "Granted" when the signal is
on. A signal the user turned off on purpose stays off: `usageOptOut` and
`healthOptOut` record the refusal, and the app never turns the signal back
on by itself.

**Verification.** `npx tsc --noEmit`; the flow itself needs a device.

---

## B-138 — A streak shield did nothing

**File:** `src/engine/world.ts`, `app/return.tsx`
**Status:** Fixed

**Symptom.** The Market sold a streak shield that "absorbs one missed day".
Buying it added a counter to the economy, and the counter was never read:
the missed day cost the streak and the XP exactly as if no shield existed.
The user paid gold for nothing.

**Root cause.** The effect was implemented as the purchase and never as the
thing it buys.

**Fix.** `markMissedDays` spends a shield for a missed day, keeps the streak
for the shielded days, and reports how many were shielded. The Return screen
says so: "One shield held the streak."

**Verification.** `tests/world.test.ts` — "a streak shield absorbs a missed
day" and "a streak shield keeps the streak when it is the only missed day".

---

## B-139 — The cooldown lift cleared the whole cooldown

**File:** `src/engine/world.ts`, `app/market.tsx`
**Status:** Fixed

**Symptom.** The item was called a cooldown lift and its effect said it
lifts the cooldown by a number of minutes. The code set the cooldown to
zero, which is a different promise.

**Root cause.** The effect was read as "clear the cooldown".

**Fix.** The cooldown is shortened by the minutes the item says, and the
Market sheet now says exactly what each item does.

**Verification.** `tests/world.test.ts` — "lifts the interrupt cooldown by
the minutes it says".

---

## B-140 — A patched section wrote its heading twice

**File:** `src/memory/files.ts`
**Status:** Fixed

**Symptom.** Every tool write that patched a section — proposing a stat, the
weekly review rewriting the patterns — inserted the replacement, which
carries its own heading, after the heading that was already there. The file
grew a heading per patch, `listSections` listed the section twice, and
`readSection` returned the heading and nothing else. The content that had
just been written could not be read back.

**Root cause.** `patchSection` kept the original heading and appended the
replacement, without checking whether the replacement already carried one.

**Fix.** The replacement replaces the whole section. A replacement that
carries its heading replaces it; one that does not keeps the original
heading.

**Verification.** `tests/memory.test.ts` — "does not write the heading of a
patched section twice".

---

## B-141 — The search index served a stale excerpt

**File:** `src/memory/tools.ts`
**Status:** Fixed

**Symptom.** The index was cached by the path and the size of each file. A
patch that changed a line without changing the length of the file — "bad"
swapped for "odd" — left the cache valid, and the search answered with the
line that was no longer there.

**Root cause.** The size was used as a proxy for the content.

**Fix.** The fingerprint carries a hash of the body as well as the size, so
any change rebuilds the index.

**Verification.** `tests/memory.test.ts` — "rebuilds the index when a patch
keeps the size of the file".

---

## B-142 — The search returned hits that shared no word with the question

**File:** `src/memory/tools.ts`
**Status:** Fixed

**Symptom.** The embedder hashes words into 256 buckets, so two short texts
that share nothing can land close by accident. A question about the knee
returned a persona's voice note, and the AI was handed a line about
deadpan delivery as if it were about the user's knee.

**Root cause.** The embedding score was the only filter, and on short texts
it is a weak one.

**Fix.** A hit has to share a meaningful word with the question. The
embedding ranks the candidates; the word decides which of them are real.

**Verification.** `tests/memory.test.ts`.

---

## B-143 — A short question found nothing in a long section

**File:** `src/memory/tools.ts`
**Status:** Fixed

**Symptom.** The index was built per section, so a two-word question
against a section of a dozen lines was diluted by every line around it and
scored almost nothing. The line the user wanted was in the file and the
search could not see it.

**Root cause.** The unit of the index was the section, and a section is
much bigger than a question.

**Fix.** The index is built per line, with the section heading travelling
with the line, so a question about a topic finds the lines under it.

**Verification.** `tests/memory.test.ts` — "finds a line inside a long
section".

---

## B-144 — The Complete Day insight repeated the tally

**File:** `app/complete-day.tsx`
**Status:** Fixed

**Symptom.** The tally read "2/4" and the line under it read "2 of 4
cleared.". design.md §16.6: no line that restates what the screen already
says. The line was also a pleasantry on the empty days.

**Root cause.** The line was written to fill the space under the numeral.

**Fix.** The line appears only when it adds a fact: "Nothing cleared." or
"Everything cleared."

**Verification.** `npx tsc --noEmit`.

---

## B-145 — The stat sheet invented an evidence source

**File:** `app/stat.tsx`
**Status:** Fixed

**Symptom.** A stat with no evidence line was given the source "quest
history" — a number the System never measured, printed as if it had.

**Root cause.** The evidence line was always rendered, and the fallback was
filled in.

**Fix.** The evidence line appears only when there is evidence.

**Verification.** `npx tsc --noEmit`.

---

## B-146 — The quest celebration showed only part of the reward

**File:** `app/quest.tsx`
**Status:** Fixed

**Symptom.** A quest that pays xp, gold and a key showed only the xp when
it was completed. When it was half done, the celebration showed half the
xp, while the engine had paid half the xp, half the gold and the full key.
The ceremony disagreed with the economy.

**Root cause.** The celebration was written for the xp alone.

**Fix.** The celebration shows what was actually paid, for every currency
that was paid.

**Verification.** `npx tsc --noEmit`.

---

## B-147 — The Codex header printed the count the design says not to print

**File:** `app/codex.tsx`
**Status:** Fixed

**Symptom.** design.md §15.9: set completion is shown by how full the grid
is, "not by a progress bar and not by '7/12' text unless the number is the
point". The header carried "7 of 12".

**Root cause.** The header was written as a summary.

**Fix.** The header names the screen and nothing else. The grid shows how
full each set is.

**Verification.** `npx tsc --noEmit`.

---

## B-148 — The permissions were read twice on every return to the app

**File:** `src/state/store.tsx`, `src/hooks/useSignalSync.ts`
**Status:** Fixed

**Symptom.** The Space and the Settings screen both listen for the app
coming back to the foreground, so the two native permission reads ran twice
on every return.

**Root cause.** Two listeners, one question.

**Fix.** The store keeps one read in flight and shares it, so the second
caller waits for the first.

**Verification.** `npx tsc --noEmit`.

---

## B-149 — The plan reveal repeated the focus line

**File:** `app/plan-reveal.tsx`
**Status:** Fixed

**Symptom.** design.md §15.7: the dungeon name rises, then a one-line
description and the number of floors. Without a dungeon, the title was the
focus and the description was the focus as well, so the same line appeared
twice.

**Root cause.** The two fields were always filled from the same place.

**Fix.** The title is the dungeon name when there is one and the focus
otherwise; the description is shown only when it is a different line.

**Verification.** `npx tsc --noEmit`.

---

## B-150 — A locked floor hid its title

**File:** `app/today.tsx`
**Status:** Fixed

**Symptom.** A locked floor was labelled "Locked floor" and showed no
target, so the plan could not be read ahead of the current floor. The lock
glyph already says the floor is closed.

**Root cause.** The locked state was written over the content instead of
beside it.

**Fix.** The title and the target stay visible on a locked floor, dimmed,
and the lock glyph says the floor is closed.

**Verification.** `npx tsc --noEmit`.

---

## B-151 — The Plan reveal marked one plan and showed another

**File:** `app/index.tsx`, `app/plan-reveal.tsx`, `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** With a two-day plan book, the Space marked tomorrow's plan as
"revealed" and opened the reveal screen, but the screen showed today's plan
and marked that one instead. The next morning the reveal for today's plan was
gone: the user never saw the day they were about to live.

**Root cause.** Two places chose the plan. The Space used `nextPlan` (the
newest in the book); the screen used `revealPlan` (today's plan when it is
validated or live). They agree only when the book holds one day.

**Fix.** The screen is told which plan it shows: the navigation carries the
date (`/plan-reveal?date=…`) and the screen reads that plan. The Space and
the screen also share two selectors — `morningRevealPlan` (the day that has
just gone live) and `closeRevealPlan` (the plan for the day after the day
that was closed) — so the mark and the picture can never disagree.

**Verification.** `npx tsc --noEmit`; new tests for `morningRevealPlan`,
`closeRevealPlan` and the last closed day.

---

## B-152 — The Plan reveal could play twice

**File:** `src/engine/world.ts`, `src/engine/types.ts`, `app/index.tsx`
**Status:** Fixed

**Symptom.** The "the reveal has played" mark lived on the day record.
Opening the day replaces that record, so the mark was lost and the reveal
played again — a second Plan reveal in the middle of the day.

**Root cause.** The mark was attached to the day, but the reveal belongs to
the plan: the same plan is shown at the close of the night before and in the
morning, and the day record is rewritten when the day opens.

**Fix.** The mark moved to the plan (`Plan.revealShownAt`), and
`activatePlan` merges the stored plan under the new one so the mark survives
the day going live.

**Verification.** `npx tsc --noEmit`; a test opens the day again and checks
that the mark is still there.

---

## B-153 — The Return flow showed the Plan reveal when the reveal waits for morning

**File:** `app/return.tsx`
**Status:** Fixed

**Symptom.** With the "in the morning" setting, returning to the app after a
day away showed the Plan reveal straight away, at night. The plan was also
marked as shown, so the morning reveal never came.

**Root cause.** The Return screen always routed to the reveal, whatever the
setting said.

**Fix.** The Return screen reads the setting. At the close it shows the
reveal; in the morning it goes back to the Space, where the plan waits and
the reveal plays when the day opens.

**Verification.** `npx tsc --noEmit`.

---

## B-154 — The day opened before the wake time

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** A plan written the night before was activated the moment the
phone woke the app, even when the user had asked for the morning reveal and
the wake time had not come yet. The day ran in the dark.

**Root cause.** `ensureTodayPlan` held the plan for the wake time, but
`requestPlan` — which is the path the Return flow and the starter plan take
— activated it straight away.

**Fix.** One helper decides whether a plan waits: a plan for a later day
always waits, and a plan for today waits while the morning reveal is set and
the wake time has not come. Both paths use it.

**Verification.** `npx tsc --noEmit`; the helper is covered by the selector
tests for the wake time.

---

## B-155 — The auto-run closed today's day instead of the day the user left open

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The background worker looked for a day that was open *today*. If
the user had opened yesterday's day and left it open, the worker found
nothing, closed nothing and wrote no plan. The open day stayed open and the
next day was never planned.

**Root cause.** The worker searched by the calendar day rather than by the
last day the user actually opened.

**Fix.** The worker closes `lastOpenDate(world)` — the day the user opened
and has not closed — exactly as Complete Day would.

**Verification.** `npx tsc --noEmit`.

---

## B-156 — A day closed in the past planned for a day in the past

**File:** `src/engine/timers.ts`, `app/complete-day.tsx`, `app/return.tsx`,
`src/services/scheduler.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** After a few days away, the close wrote a plan for the day after
the day that was closed — a day that had already been missed. The plan sat
in the book forever, and the day the user actually came back for was never
planned by the close.

**Root cause.** The next date was always "the closed day plus one". The
missed days were marked, but the arithmetic ignored them.

**Fix.** `nextDayKey(closed, today)` names the next day the user can live: a
day closed today gives tomorrow, a day closed in the past gives today. Every
path that writes the next plan uses it, and `requestPlan` refuses a date
that is already gone.

**Verification.** `npx tsc --noEmit`; a test for `nextDayKey`.

---

## B-157 — The interrupt id went into the query unescaped

**File:** `src/services/notifications.ts`, `src/services/interrupts.ts`
**Status:** Fixed

**Symptom.** The interrupt id is written by the model. An id containing `&`
or `#` broke the query, so the notification opened the interrupt screen
without its id: "Nothing to interrupt."

**Root cause.** The id was pasted into a query string by hand.

**Fix.** The id is escaped before it goes into the query, and the route is
built with the parameter object instead of a string.

**Verification.** `npx tsc --noEmit`.

---

## B-158 — The interrupt screen could not be left after a cold start

**File:** `app/interrupt.tsx`
**Status:** Fixed

**Symptom.** An interrupt opened from a notification when the app was dead
had no history to go back to. Accepting or declining called `router.back()`,
which did nothing, and the user was stuck on the interrupt screen.

**Root cause.** The screen assumed it had been pushed onto a stack.

**Fix.** The screen goes back when it can and returns to the Space when it
cannot.

**Verification.** `npx tsc --noEmit`.

---

## B-159 — The scroll condition could never fire

**File:** `src/hooks/useAppLifecycle.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A plan could seal an interrupt on "the user has been scrolling
for 45 minutes". It never fired. The engine compared the real minutes
against the threshold and the minutes were always zero, because the usage
digest was only read when the day closed.

**Root cause.** The engine had the condition and the context field for it,
but nothing ever filled the field. The one line that the whole feature rests
on was a hardcoded zero.

**Fix.** The digest is read when the app comes back to the foreground — the
moment the user was away is the moment the minutes exist. The facts go into
the world (`WorldState.usage`) and the day loop and the sealed conditions
read the same numbers.

**Verification.** `npx tsc --noEmit`; a test fires the interrupt on the real
minutes and shows that it stays quiet below the threshold.

---

## B-160 — There was no way to write an idle interrupt

**File:** `src/engine/types.ts`, `src/engine/planSchema.ts`,
`src/engine/world.ts`, `src/domain/lines.ts`, `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** plan.md §7.3 names the line that makes the System eerie: "You
have been idle for 47 minutes". The app could not say it. The condition
types had no idle condition, so the plan had no way to ask for one, and the
derived line had no way to produce it.

**Root cause.** The condition set stopped at scrolling. The idle fact was in
the digest the whole time — `longestIdleMinutes` — with nothing reading it.

**Fix.** A new condition, `idle-minutes-after`, joins the set. Code
evaluates it from the digest, and the prompt tells the planner it exists.
The line it opens with is written from the real number.

**Verification.** `npx tsc --noEmit`; a test fires the interrupt on the real
idle minutes.

---

## B-161 — The System line named the threshold, not the truth

**File:** `src/domain/lines.ts`, `src/services/interrupts.ts`
**Status:** Fixed

**Symptom.** An interrupt on "45 minutes of scrolling" opened with "You have
been scrolling for 45 minutes" — even when the phone knew the user had been
scrolling for 63. The line was a fact about the plan, not about the user.

**Root cause.** The derived line read the threshold out of the condition,
and the plan's own line was allowed to win over it.

**Fix.** When the condition is about the user's usage, code owns the number.
The line is written from the facts the phone has, and the plan's line cannot
override it.

**Verification.** `npx tsc --noEmit`; a test checks that the real number wins
over the authored one.

---

## B-162 — Four of the fifteen signals were never emitted

**File:** `src/engine/world.ts`, `src/hooks/useAppLifecycle.ts`,
`src/state/store.tsx`
**Status:** Fixed

**Symptom.** plan.md §14.1 lists fifteen signals. Eight of them were ever
written. `app_opened`, `idle_detected`, `scroll_threshold_hit`,
`health_data_synced`, `weekly_review_due` and `user_message` were types
with no producer, so the planner never saw them and the day's event log was
half empty.

**Root cause.** The signal types were declared with the rest of the state,
and the emitters were added one by one as the features that needed them
landed. The ones without a feature kept their names.

**Fix.** Every signal has a producer now. The app opening, the health
summary being read, the review coming due and the user's own note are all
recorded with a reason for the run, and the usage facts write the two
computed ones when the line is crossed.

**Verification.** `npx tsc --noEmit`; a test checks that the usage signals
are written once, at the crossing.

---

## B-163 — A broken clock inside a condition was never checked

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The validator checked the clock of every window, every quest
deadline and every interrupt, but not the clock inside a condition. A
condition with `"after": "25:00"` never held, so the event it belonged to
never fired, and nothing said why.

**Root cause.** The condition was added to the schema after the clock checks
were written, and the check was not repeated for it.

**Fix.** One helper reads the clock out of a condition, and the validator
uses it for sealed events, contingencies and wake triggers.

**Verification.** `npx tsc --noEmit`; tests for a sealed event and a
contingency with a broken clock.

---

## B-164 — Yesterday's minutes answered today's condition

**File:** `src/engine/world.ts`, `src/hooks/useAppLifecycle.ts`,
`app/interrupt.tsx`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The usage facts were one pair of numbers with no day attached.
When the day turned over while the app was in the background, the first
condition check of the new morning read yesterday's minutes: an interrupt
on "45 minutes of scrolling" could fire at eight in the morning because the
user had scrolled yesterday, and the System's line would name yesterday's
number as if it were today's.

**Root cause.** The digest is a per-day summary, but the facts that came out
of it were stored as a bare reading. The day was read from the clock at the
moment of the read and then thrown away.

**Fix.** The facts carry the day they belong to. A condition only sees the
facts of the day it is running in, the crossing test treats a new day as a
fresh history, and the System's line only quotes today's minutes.

**Verification.** `npx tsc --noEmit`; tests show that a reading from one day
does not answer a condition for another, and that each day crosses the line
on its own.

---

## B-165 — The weekly cap never reset

**File:** `src/engine/economy.ts`
**Status:** Fixed

**Symptom.** The weekly loss cap is a fraction of what the user had banked
at the start of the week. The counters were never cleared, so the losses of
the first week of January were still counted in the first week of February.
The new week's room was smaller than the rules said, and a user in a bad
week found the System taking more than the cap allowed.

**Root cause.** The reset compared the week key with itself. The line above
had already copied the new week key into the state, so the comparison could
never be true and the branch was dead code.

**Fix.** The comparison is against the week the economy was actually in. A
new week starts with a clean sheet.

**Verification.** `npx tsc --noEmit`; a test misses a day in one week and
again in the next, and the second week's loss is counted on its own.

---

## B-166 — The market did not take the banked gold with the gold

**File:** `src/engine/market.ts`
**Status:** Fixed

**Symptom.** The gold spent in the market was still counted as banked. The
user paid 900 coins for a streak shield and the System still believed they
had 1000 coins in the bank, so the next missed day cut against money that
was already gone.

**Root cause.** The banked gold is a copy of the gold in hand, and every
other place that changed the gold kept the copy in step. The market was the
one place that moved the gold without moving the copy.

**Fix.** A coin spent in the market leaves the bank with it.

**Verification.** `npx tsc --noEmit`; a test buys something and checks the
bank.

---

## B-167 — A penalty could take the gold below zero

**File:** `src/engine/economy.ts`
**Status:** Fixed

**Symptom.** A missed day in Hard or No Mercy could leave the user with
negative gold. The XP is clamped to the level floor so climbing out stays
possible, but the gold had no clamp: the loss was bounded by the weekly
cap, never by what the user actually had.

**Root cause.** The clamp on the XP was written because the XP has a floor.
The gold has no floor, and it was assumed the penalty would never be bigger
than the gold — an assumption the stale bank broke.

**Fix.** The loss takes what is there and stops. The gold never goes into
debt.

**Verification.** `npx tsc --noEmit`; a test cuts against a stale bank and
checks the gold stays at zero or above.

---

## B-168 — A refused mode change was silent

**File:** `app/settings.tsx`, `src/state/store.tsx`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** In Hard mode, tapping Standard in the settings did nothing.
The sheet closed, the mode stayed Hard, and nothing said why. The lock-in
is a rule, not a glitch, and the user has to be told it is a rule.

**Root cause.** The engine refused the change by returning the state
unchanged, and the action had no way to say so. The screen closed on the
tap either way.

**Fix.** The action reports the answer, and the sheet stays open with the
reason and the day the lock runs out. The mode row itself says how long a
hard mode holds.

**Verification.** `npx tsc --noEmit`; tests for the lock, for going up at
once and for the day the lock ends.

---

## B-169 — The usage digest of a day closed late covered three days

**File:** `src/services/signals.ts`
**Status:** Fixed

**Symptom.** A day the user left open and came back to days later was
settled with a usage digest that ran from the start of that day until now.
The scroll minutes of the closed day were the minutes of every day in
between, so the digest said the user scrolled for six hours on a day they
never touched the phone.

**Root cause.** The window had a start but no end: it ran to the current
moment, whatever day that was.

**Fix.** The window is the day itself. It starts at midnight and ends at
the next midnight, and no later than now.

**Verification.** `npx tsc --noEmit`.

---

## B-170 — A purchase gave no confirmation

**File:** `app/market.tsx`
**Status:** Fixed

**Symptom.** Buying something closed the sheet and changed nothing on
screen. The coin was spent, the effect was applied, and the user had no way
to know it worked.

**Root cause.** The screen had a line for a failed purchase and none for a
successful one.

**Fix.** A successful purchase says what the coin did, in one line.

**Verification.** `npx tsc --noEmit`.

---

## B-171 — The shelf showed items the code could not deliver

**File:** `app/market.tsx`
**Status:** Fixed

**Symptom.** A market item the code has no delivery for — an access unlock,
before chains exist — was listed with a price like any other. The user
could open it, press Buy and be told it could not be delivered. The
validator rejects such an item in a new plan, but an old save or a
hand-made one still held it.

**Root cause.** The screen showed the shelf as it was stored instead of the
shelf as it could be sold.

**Fix.** The shelf only shows what the code can hand over.

**Verification.** `npx tsc --noEmit`.

---

## B-172 — The Gate could strand the user, and ignored reduced motion

**File:** `app/gate.tsx`, `src/services/navigation.ts`
**Status:** Fixed

**Symptom.** The Gate left the screen with `router.back()`. With nothing
behind it, the tap did nothing and the user stayed on a screen with no way
out. Releasing the hold early also animated the pill back with a timing
animation even when the system asked for reduced motion.

**Root cause.** Each screen wrote its own way out, and only the interrupt
screen knew that a screen can be opened with no history behind it.

**Fix.** One helper leaves a screen: back when there is somewhere to go
back to, the Space when there is not. The Gate uses it, and the release
snaps the pill back when motion is reduced.

**Verification.** `npx tsc --noEmit`.

---

## B-173 — The title-unlock window was never built

**File:** `src/engine/world.ts`, `app/index.tsx`
**Status:** Fixed

**Symptom.** plan.md §20 lists the title-unlock window as a screen of its
own. The weekly review could earn a title, the title appeared in a list on
the profile screen, and nothing else happened. The user never found out
that the System had named them.

**Root cause.** The review wrote the title down and stopped there. The
screen was never built.

**Fix.** A new title waits in the world until the user has seen it. The
Space opens the window — the title, what it means, and nothing else — and
the title moves into the list when the window closes. The wait lives in the
state, so the moment plays once and cannot be replayed by a restart.

**Verification.** `npx tsc --noEmit`; tests for the wait, for the clear and
for a title the user already has.

---

## B-174 — The System never saw how wrong it was

**File:** `src/engine/calibration.ts`, `src/ai/planner.ts`,
`src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** plan.md §10.5: "Every quest and day carries the AI's
prediction. After close, the AI scores itself. Over time this calibrates
difficulty to the mode's target." The digest carried the prediction and the
outcome of every quest — and nothing read them. The model wrote a day at
80% confidence, the user cleared a third of it, and the next night's plan
was written with no idea that it had been wrong.

**Root cause.** The digest was built with the numbers, and the prompt was
assembled without them. The link between them was never made.

**Fix.** A pure module scores the closed days against the mode's target and
writes one verdict: the numbers, the direction and the instruction. The
nightly plan and the weekly review both get it. The model is told how far
off it was and which way the difficulty has to move.

**Verification.** `npx tsc --noEmit`; tests for the score, for the verdict
in each direction and for a day with nothing to score.

---

## B-175 — The taper never happened

**File:** `src/engine/taper.ts`, `src/engine/world.ts`,
`src/engine/economy.ts`, `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** plan.md §9.6: "The gamey layers (rolls, frequent loot) fade in
frequency as a habit solidifies." The world had a phase, five phase names
and a multiplier for the game-layer frequency — and the phase was written
once at creation and never moved. The multiplier was never read by
anything. A user a year in was rolled exactly like a user on their first
day.

**Root cause.** The phase function and the taper numbers were written when
the state was designed, and nothing ever called them.

**Fix.** The phase moves when a day closes and when a day is missed, so it
follows the habit rather than the calendar. The phase scales the odds of
the bonus and the critical roll, so the visible roll gets rarer as the
habit solidifies, and the planner is told the phase so the shape of the
day changes with it.

**Verification.** `npx tsc --noEmit`; tests for the phases, for the fading
odds, for the phase moving when a day closes and for a roll in maintenance.

---

## B-176 — The weekly review erased the titles the user had earned

**File:** `src/memory/journal.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** plan.md §12.2 puts the classes and titles in the world bible,
and the world bible is what the planner reads every night. The journal wrote
the section with the handful of titles the latest review had proposed, so
the second review erased the first: a user who earned "Dawn Runner" in
March read an empty page every night from April onwards. The same happened
to the titles the Awakening had earned.

**Root cause.** `patchMemory` replaces a whole section. The journal handed it
the review's proposal — a delta — where it needed the world's own list.

**Fix.** The journal now takes the world's earned titles and class and writes
the whole list. The review proposes; the world decides; the journal records
what the world holds. A class that is not new no longer touches the classes
section at all, so the two sections cannot wipe each other.

**Verification.** `npx tsc --noEmit`; tests for the cumulative title list, for
the class section and for a review that only earned a title.

---

## B-177 — The class window opened every week, for a class the user already held

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The weekly review awards a class the same way every week if the
model keeps proposing it — the model has no memory of the last award beyond
the world bible, and the world bible was being erased. Every review therefore
opened the unlock window again, interrupting a settled day with the same
class the user had been holding for months.

**Root cause.** The class was written unconditionally and the window was
opened unconditionally. Nothing compared the award with the class the user
already held.

**Fix.** The class id is normalized (a missing id falls back to the name),
and the window opens only when the class the user holds actually changes. The
same one-shot rule the titles already had now applies to classes too.

**Verification.** `npx tsc --noEmit`; a test for the class window, for the
class staying in the profile and for a title the user already has.

---

## B-178 — The nightly plan threw away the codex sets the review awarded

**File:** `src/engine/gatePool.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** plan.md §9.4: the weekly review may award a set. The sets the
review awarded went into `state.codexSets`, and the next day's plan
replaced the whole list with the sets derived from the Gate pool. A set
earned by the review survived until the next plan went live — a few hours —
and was then gone.

**Root cause.** `activatePlan` and `amendPlan` both wrote
`codexSets: setsFromPool(gatePool)`. The pool is code-owned and changes
every night; the review's sets are the world's own and did not.

**Fix.** The pool now merges into the sets the world already knows: it adds
the sets it implies, resizes the ones it can fill and never overwrites a
name or a theme the world holds.

**Verification.** `npx tsc --noEmit`; a test for a set that survives the next
plan and for a set that grows with the pool.

---

## B-179 — The review and the awakening were never checked

**File:** `src/engine/reviewSchema.ts`, `src/ai/planner.ts`,
`src/ai/awakening.ts`
**Status:** Fixed

**Symptom.** The nightly plan is validated before it reaches the engine. The
weekly review and the Awakening were not: the model's answer was extracted
as JSON and cast to a type. A stat whose value was the string "three", a
title with no name, a set of forty entries — all of it went straight into
the world and into the screens that read it. plan.md §13 and §17: code owns
the limits, the model owns the wording.

**Root cause.** The schemas were written for the plan and never for the two
other calls. The cast silenced the type checker instead of checking the
answer.

**Fix.** One schema module holds the shapes of the review and the
Awakening, with the bounds the engine already enforces. A call that does not
fit is a failed call: nothing is written down and the day is left as it was.

**Verification.** `npx tsc --noEmit`; tests for a well formed answer, for a
stat that is not a number, for a title with no name, for a stat with no
evidence, for a set outside six to twelve and for more stats than the world
holds.

---

## B-180 — A screen could be a dead end

**File:** `app/codex.tsx`, `app/market.tsx`, `app/quest.tsx`,
`app/question.tsx`, `app/settings.tsx`, `app/stat.tsx`,
`src/services/navigation.ts`
**Status:** Fixed

**Symptom.** design.md §21: no dead ends. Six screens left through
`router.back()`. A screen opened from a notification when the app was dead
has no history, and `router.back()` on an empty stack does nothing: the
user was stranded on the screen they came to read, with a back arrow that
did nothing when tapped.

**Root cause.** The way out was written per screen instead of once. The Gate
and the Interrupt had already been given the shared helper; the rest had
not.

**Fix.** Every screen that leaves uses `leaveScreen`, with the fallback that
belongs to it: the Vault for the Codex and the Market, Today for a quest,
You for the Settings and for a stat, the Space for a question. There is no
`router.back()` left in the app.

**Verification.** `npx tsc --noEmit`; a search of the app folder shows no
direct `router.back()` call.

---

## B-181 — The signal log grew forever

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** Every quest accepted, completed, declined and expired, every
app open, every shared signal read and every review due was appended to
`state.signals` — and the world is saved to AsyncStorage on every change.
A year of use meant a world of tens of thousands of signals, parsed and
written on every tap.

**Root cause.** The signal log had no limit. The event log in the memory
files had one; the world's own copy did not.

**Fix.** The world's copy is capped at four hundred signals. The signals of
a day that is still open are never dropped, because that day has not been
written down yet, and the newest signal is always kept.

**Verification.** `npx tsc --noEmit`; a test for the cap and for the newest
signal.

---

## B-182 — The reveal could show a plan from last week

**File:** `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The Plan reveal falls back to `nextPlan` when it is opened
without a date. `nextPlan` returned the newest plan in the book, whatever
its state — so a user whose last plan had closed opened the reveal and was
shown a day that was already lived.

**Root cause.** The fallback did not ask whether the plan was still ahead.

**Fix.** A closed plan is history, not the next thing to live, and is never
returned. The fallback walks back to the newest plan that has not closed.

**Verification.** `npx tsc --noEmit`; a test for the closed plan and for the
reveal that falls back to it.

---

## B-183 — An interrupt could fire after the day it belonged to had closed

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** An interrupt that fired as the day closed — or one that was
still armed when the day was sealed by the background worker — stayed in
`state.interrupts` as `shown`. The delivery effect looks for any interrupt
in that state, so the next time the app opened, an interrupt from a closed
day was delivered: the native overlay, the notification, the route. The
System spoke about a day that was over.

**Root cause.** `closeDay` sealed the quests but left the interrupts alone.

**Fix.** The day takes its interrupts with it: an interrupt that is armed or
shown expires when the day closes. The sealed event belongs to the day it
was written for.

**Verification.** `npx tsc --noEmit`; a test for an interrupt that expires
at the close.

---

## B-184 — The world kept every digest and every closed plan forever

**File:** `src/engine/world.ts`, `src/engine/budgets.ts`
**Status:** Fixed

**Symptom.** Every closed day added a digest to `state.history` and a plan
to `state.plans`, and nothing ever removed them. A plan is a big object:
quests, contingencies, sealed events, cards. A year of use meant a world of
hundreds of plans, saved and parsed on every change, while the planner read
only the last seven digests and the last thirty quest titles.

**Root cause.** The world was treated as the archive. It is not: the archive
is the memory files, which are written at every close and are trimmed.

**Fix.** The world keeps a window: the last ninety digests and the last
twenty-one closed plans. The plans that are still alive — the book, the open
day, the plan being revealed — are never touched.

**Verification.** `npx tsc --noEmit`; tests for the digest cap and for the
plan book.

---

## B-185 — Every tick wrote the whole world to the disk

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The stage ticks every thirty seconds. `evaluateSealedEvents`
always built a new world object, even when nothing had happened — so the
tick re-rendered the app, and the persistence effect wrote the whole world
and the whole memory to AsyncStorage. Every thirty seconds, all day, for
every user.

**Root cause.** The function had a comment saying a tick that changes
nothing must not write a new world, and the code did the opposite: the
updated world was assembled unconditionally at the end.

**Fix.** The evaluation now tracks whether anything changed — a quest
joined, an interrupt fired, a card was queued, a rule was spent, the ledger
moved — and hands back the same world when nothing did. The comment and the
code finally agree.

**Verification.** `npx tsc --noEmit`; the existing sealed-event tests cover
the paths that do change the world.

---

## B-186 — The journal marker was a counter, and the world stopped writing days down

**File:** `src/state/store.tsx`, `src/services/scheduler.ts`,
`src/engine/world.ts`
**Status:** Fixed

**Symptom.** The world writes the closed day down to the memory files so the
planner can read it back. The mark that said "this day is written down" was
a counter of how many digests had been journaled. Two things broke it: the
history is now capped at ninety digests, so once the counter and the length
reached ninety the counter never moved again and **every day after that was
never written down**; and a restart reset the counter to zero, so the last
day was written down a second time.

**Root cause.** A count cannot say *which* day was written down, and it does
not survive a restart.

**Fix.** The mark is the date key of the last digest that was written down,
and it lives in the world. The background worker sets it when it closes a
day, so the app does not write the same day down twice when it comes back.

**Verification.** `npx tsc --noEmit`; the mark is part of the world state and
is carried through the persistence layer.

---

## B-187 — The health digest reported today's steps for a day settled late

**File:** `src/services/signals.ts`, `src/native/index.ts`,
`native/system-native/SystemNativeModule.kt`
**Status:** Fixed

**Symptom.** plan.md §16.1: Health Connect reads for the day. The usage
digest was windowed to the day (fixed earlier), but the health digest was
read as "the last day up to now". A day the user left open and came back to
days later was settled with the steps and the sleep of the day they came
back on, and the planner read those numbers as the facts about the day that
closed.

**Root cause.** The native method took a number of days and computed the
window from `Instant.now()`, so there was no way to ask for a day that is
not today.

**Fix.** The native method takes the same window as the usage digest, and
the day is passed to it. The change mirrors `getUsageDigest` exactly.

**Verification.** `npx tsc --noEmit`; the Kotlin cannot be compiled on this
machine — it is listed in `docs/build-status.md` §5.

---

## B-188 — The user could never decline a quest

**File:** `app/quest.tsx`, `src/domain/replies.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** plan.md §7.1 lists `declined` as one of the four ways a quest
ends, §8 gives every mode a row for the dodged quest, and §14.1 lists
`quest_declined` as a signal. The engine had `declineQuest`, the store had
the action, the plan wrote the "dodged" reply line — and no screen ever
called it. A quest could only be accepted, started, half done or completed.
The whole dodged-quest half of the design was unreachable: no dodge, no
stakes, no call-out, no "skipped" line, no signal.

**Root cause.** The engine was written from the plan document and the screen
was written from design.md §15.3, which lists the primary action and the
two-minute pill and says nothing about refusing. The two were never checked
against each other.

**Fix.** The quest screen offers the way out of a quest without doing it: a
quiet **Decline** at the bottom, below the two-minute version, shown only
while the quest is still on the table. The stakes are on the screen before
the choice is made, so the dodge is informed. The engine records what the
dodge actually cost (`paidStakes`), the System's line for it is written by
the plan, and the Today screen marks the floor as dodged so the day reads
honestly.

**Verification.** `npx tsc --noEmit`; `tests/dodges.test.ts` covers the
dodge, the stake and the record of what was paid.

---

## B-189 — No Mercy never brought the dodged quest back

**File:** `src/engine/world.ts`, `src/engine/economy.ts`,
`src/engine/budgets.ts`, `src/engine/types.ts`
**Status:** Fixed

**Symptom.** plan.md §8, the "Dodged quest" row: Standard notes it, Hard
calls it out and raises the stakes, No Mercy raises the stakes **and the
same quest returns until it is cleared**. `MODE_RULES.dodgedQuestReturns`
was written, typed, and read by nothing. A dodged quest was gone for the
day in every mode.

**Root cause.** The mode rules were written as a table of what the modes
*mean*. Only the parts that had an engine behind them — the stake
multiplier — were ever wired to the behaviour.

**Fix.** A dodge is counted. In No Mercy the quest goes back on the table
in the `offered` state with the count attached, and it stays there until it
is cleared. Every dodge raises the stake by a code-owned step, capped by the
mode's own stake ceiling, so the same bet is never offered twice at the same
price. The close does not take the same stake a second time for the attempt
that was already paid for. A dodge is activity: the day is not labelled
"opened, no activity" when the user made a choice about a quest.

**Verification.** `npx tsc --noEmit`; `tests/dodges.test.ts` covers the
return, the rising stake, the ceiling and the single payment.

---

## B-190 — The dungeon state machine never ran

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** plan.md §14.2 lists the dungeon states: locked, discovered,
open, entered, floor-cleared, boss, cleared, collapsed, abandoned. The
transition table was written and tested. In the app, a dungeon was created
as `discovered` and stayed `discovered` for the whole day: `openDungeon` was
never called, and the transition out of `discovered` into `entered` was
illegal, so clearing a floor could not move the chain. Every digest the
planner ever read said the dungeon was `discovered`, whether the user had
cleared the boss or touched nothing.

**Root cause.** The state machine was written as a table, and the code that
had to *drive* it was never written. `openDungeon` existed and had no
caller.

**Fix.** The chain's states now run. Taking a floor enters the dungeon
(discovered → open → entered), clearing a floor moves it on
(entered → floor-cleared), the boss floor is entered as `boss` and clearing
it ends the chain as `cleared`. The floor index and the state move together,
so the lock and the state can never disagree.

**Verification.** `npx tsc --noEmit`; `tests/dodges.test.ts` covers the
chain's progress and the cleared chain at the close.

---

## B-191 — A dungeon never collapsed

**File:** `src/engine/world.ts`, `src/engine/economy.ts`
**Status:** Fixed

**Symptom.** plan.md §7.2: "A dungeon that is not cleared in time collapses.
Depending on mode, the consequence is that it reopens smaller, or the user's
rank slips." Nothing collapsed. A chain that was broken in the middle of the
day left its remaining floors locked with no reason given, and a chain that
was never cleared simply ended with the day, with the digest saying
`discovered`.

**Root cause.** Same as B-190: the failure rule was written in the
document and never in the engine.

**Fix.** Two moments collapse a chain, both code-owned:
- A floor that is dodged breaks the chain there and then. The floors under
  it are closed, and the screen says the chain broke.
- A chain that was not cleared when the day closes collapses with the day.
  The digest says so, and the planner reads it.

The mode decides what the collapse costs. In No Mercy the rank slips; in the
other modes the chain reopens smaller, and that is the planner's job — the
digest is the evidence.

**Verification.** `npx tsc --noEmit`; `tests/dodges.test.ts` covers the
mid-day break, the close-time collapse and the cleared chain.

---

## B-192 — Hard never called out a dodge

**File:** `src/domain/replies.ts`
**Status:** Fixed

**Symptom.** plan.md §8: in Standard a dodged quest is "Noted"; in Hard and
No Mercy it is "Called out". `MODE_RULES.callsOutDodges` was written and
read by nothing, so the "dodged" reply line was treated the same in every
mode — and the line was never spoken anyway, because the quest screen had
no way to dodge a quest (B-188).

**Root cause.** The reply lines were written per moment, not per mode. The
mode's opinion about a dodge had nowhere to live.

**Fix.** The mode owns whether the System rubs it in. The dodged line is
written by the plan and spoken only in the modes that call out dodges; in
Standard the dodge is noted by the stake, not by a line.

**Verification.** `npx tsc --noEmit`; `tests/replies.test.ts` covers both
sides of the rule.

---

## B-193 — The System billed for floors it kept locked

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** At the close of the day every unfinished quest expired and its
stake was taken — including the floors under a floor the user had not
cleared yet. Those floors were never open: the System itself had kept them
locked, and their stakes were never shown to the user. A user who cleared
the first floor of a three-floor chain was charged for the two floors they
were not allowed to enter.

**Root cause.** The close walked the day's quest list and charged every
quest that was not finished. It did not ask whether the quest had ever been
handed to the user.

**Fix.** A floor the System kept locked expires without a stake. The floor
that was on the table still costs: that one was the user's to take. The
engine asks the same question the screen asks — `isFloorLocked` — so the
two can never disagree about what was open.

**Verification.** `npx tsc --noEmit`; `tests/dodges.test.ts` covers the
locked floor and the open one at the same close.

---

## B-194 — The reveal invented a plan

**File:** `app/plan-reveal.tsx`
**Status:** Fixed

**Symptom.** The Plan reveal shows the dungeon name, a line and the number
of floors. Opened with no plan to show, it displayed the title "Tomorrow"
and the count "A quiet day" — words that were not in any plan and described
nothing. The route is reachable without a plan: a plan for a date in the
past is never written, and a day that is still open holds the next one back.

**Root cause.** The screen had a default for every field and no state for
"there is nothing here". The defaults read like content.

**Fix.** With no plan the screen says so plainly — "No plan yet." and one
line about when the next day is written — and offers the way back. It never
invents a dungeon to fill the beat, and the automatic beat does not play
when there is nothing to show.

**Verification.** `npx tsc --noEmit`; the screen was read against
design.md §16.11 (no placeholder tone) and §16.4 (short, real copy).

---

## B-195 — The lock-in never started

**File:** `app/awakening.tsx`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** plan.md §8: "Once the user picks Hard or No Mercy they cannot
drop down for 7 days." The Awakening is where the mode is picked, and it
wrote the mode straight into the profile. The lock lives in the mode's own
fields, so the first commitment — the one the whole ritual is about — set
no lock at all. The user could pick No Mercy in the Awakening and be in
Standard a minute later.

**Root cause.** The profile patch was a blind merge and the Awakening used
it for everything, the mode included.

**Fix.** The Awakening goes through the locked action, so the seven days
start with the choice. The profile patch itself now refuses to carry the
mode: the mode is changed through `setMode`, which enforces the lock, and
nowhere else.

**Verification.** `npx tsc --noEmit`; `tests/dodges.test.ts` covers the
patch refusing the mode; the lock itself was already covered.

---

## B-196 — A cleared floor could be shown as locked

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** `isFloorLocked` looked only at the chain, never at the quest.
A floor that had been cleared and a floor that was closed were the same
thing to it, so a screen that asked "is this floor locked?" about a cleared
floor got "yes" whenever the chain had broken. The work the user had done
was hidden behind a lock.

**Root cause.** The lock answers "may this floor be entered", and the
question was asked about floors that could not be entered anyway.

**Fix.** A floor that was cleared is never locked, and a chain that broke
keeps the floors under it closed. The engine answers both questions, so
the screen shows the right one.

**Verification.** `npx tsc --noEmit`; `tests/dodges.test.ts` covers the
cleared floor and the broken chain.

---

## B-197 — The keys a dodge took were never counted

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A quest could carry Gate Keys in its stakes. When the user
dodged it, the keys were taken from the purse — and the screen was told the
dodge cost zero keys. The "what this cost" line under the dodge said 10 xp
and 0 keys while the purse lost a key.

**Root cause.** The keys were counted by subtracting the purse *after* the
penalty from the purse *after* the penalty. The difference was always zero.

**Fix.** The purse is read before the penalty is applied, so the keys that
were actually taken are counted. The number the screen shows is the number
the purse lost.

**Verification.** `npx tsc --noEmit`; `tests/dodges.test.ts` covers the
keys a dodge takes.

---

## B-198 — Hard never raised the stakes for a dodged quest

**File:** `src/engine/world.ts`, `src/engine/economy.ts`
**Status:** Fixed

**Symptom.** plan.md §8, the "Dodged quest" row: Standard notes a dodge,
**Hard calls it out and raises the stakes**, No Mercy raises the stakes and
hands the same quest back. Only No Mercy raised them. A dodge in Hard cost
the same as the first attempt, and the quest did not come back, so the
punishment was a one-off.

**Root cause.** The raise was tied to the rule that returns the quest. The
two rules are separate: a mode can raise the stakes without bringing the
quest back.

**Fix.** The raise belongs to the mode, not to the return. Every mode that
is hard about stakes raises them by the number of dodges so far, and the
engine and the screen read the same number.

**Verification.** `npx tsc --noEmit`; `tests/dodges.test.ts` covers the
rise in Hard and the flat price in Standard.

---

## B-199 — The screen quoted a stake the engine would not charge

**File:** `src/engine/economy.ts`, `app/quest.tsx`, `app/interrupt.tsx`
**Status:** Fixed

**Symptom.** The quest screen showed the stake the plan wrote, and then
raised it after every dodge — in every mode. The engine took half the stake
in Standard and did not raise it there at all. The user was shown a price
that was never charged: 10 xp in Standard where 5 was taken, and a raised
price in Standard where no raise happened.

**Root cause.** The stake had three parts — what the plan wrote, what the
mode takes of it, and what a dodge adds — and they lived in three places.
The screen knew about the first and the third; the engine knew about the
second.

**Fix.** One function owns the whole arithmetic: the stake as the mode sees
it, raised by the dodges so far. The screen shows it before the choice and
the engine charges it, so the two can never disagree about the price. The
actual amount taken — after the weekly cap and the purse — is still
reported separately, and shown after the dodge.

**Verification.** `npx tsc --noEmit`; `tests/dodges.test.ts` covers the
price in each mode.

---

## B-200 — The floors under a broken chain looked open

**File:** `app/today.tsx`
**Status:** Fixed

**Symptom.** A floor the user dodged breaks the chain, and the floors under
the break are closed for good. The Today screen showed them as open: the
floors were tappable, and the "Begin" button pointed at one of them. Tapping
it opened a quest the engine refused to accept — a dead end with no
explanation.

**Root cause.** The screen had its own rule: "a chain that is finished
shows every floor as open". That rule overrode the engine's answer, and the
engine and the screen disagreed about what was open.

**Fix.** The screen asks the engine and believes it. The one exception is
the floor the user dodged: it is finished with, not closed, so it is not
locked and it says so.

**Verification.** `npx tsc --noEmit`; the engine rule is covered by
`tests/dodges.test.ts`.

---

## B-201 — An expired quest looked untouched

**File:** `app/today.tsx`
**Status:** Fixed

**Symptom.** A quest that was accepted and never finished ran out of time
and expired. The stakes were paid at the close, and the Today screen showed
the floor exactly as it had shown a quest that was waiting to be started:
the same colour, the same caption, the same screen-reader line.

**Root cause.** The floor knew about three states — cleared, dodged and
waiting — and the fourth one was missing.

**Fix.** An expired floor says "Expired." and is read out as expired. The
day is honest about what happened to it.

**Verification.** `npx tsc --noEmit`; the screen was read against
design.md §17 (a screen-reader label describes the state).

---

## B-202 — A plan request was swallowed by another one in flight

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The store ran one planning call at a time. A request that
arrived while another one was running waited for it and then returned — it
never checked whether the day it was asked about had been written. If the
call in flight was for a different day, the request was simply dropped: the
Complete Day screen waited for a plan that was never coming and said "No
plan yet.", and the next day had no plan at all.

**Root cause.** The in-flight promise was treated as the result. It was
only ever the result for the day that call was about.

**Fix.** The calls are serialised, not merged. A request that arrives while
another one is running waits its turn, and the guards run again when its
turn comes: a request for a day the first call already wrote costs
nothing, and a request for a day it did not write makes its own call.

**Verification.** `npx tsc --noEmit`; the serialisation itself needs a
device or a store harness to exercise.

---

## B-203 — The answers never reached the memory or the plan

**File:** `src/state/store.tsx`, `src/memory/journal.ts`, `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** plan.md §7.4: "The user taps, the answer is stored, and it
feeds the plan" and "the answer is filed to the right memory location". The
answer was stored — in the world state — and then nothing read it. The
memory files never saw it and the planner was never told. Every question
the System asked was a question with no answer.

**Root cause.** The question card was built as an input type and a screen.
The part that gives the answer a life — filing it and reading it back —
was never written.

**Fix.** The answer is filed in the memory, at the location its hidden
reason names, and the last answers are given to the planner directly. The
answer is now part of what the next night is written from.

**Verification.** `npx tsc --noEmit`; `tests/questions.test.ts` covers the
filing and the reading.

---

## B-204 — An answer was filed by id, not by the label the user picked

**File:** `src/engine/questions.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** A single-choice card stored the option's id — "opt_2" — and
the filing wrote that id down. The memory and the planner would have read
"opt_2" where the user had picked "Morning".

**Root cause.** The card carries ids, and the id was what the answer held.

**Fix.** The answer keeps the id, because that is what the card is, and the
label is what is read. One function turns a raw answer of any type into the
words the user chose.

**Verification.** `npx tsc --noEmit`; `tests/questions.test.ts` covers
every input type.

---

## B-205 — A memory file added later never appeared

**File:** `src/state/persistence.ts`, `src/memory/files.ts`
**Status:** Fixed

**Symptom.** The memory files were loaded from the disk exactly as they
were saved. A file added in a later version was never in the saved bundle,
so an install that predated it went on without it — and a write to it went
nowhere.

**Root cause.** The seed file set was only used for a fresh install.

**Fix.** The loaded files are reconciled with the seed set: a file that is
missing is added, and the files the user already has are left alone.

**Verification.** `npx tsc --noEmit`; `tests/questions.test.ts` covers the
migration.

---

## B-206 — An expired quest was treated as a dodge

**File:** `src/domain/replies.ts`
**Status:** Fixed

**Symptom.** A quest that ran out of time was mapped to the "dodged" reply
line. In Standard that meant no line at all, because Standard does not call
dodges out. In Hard it meant the System called the user out for something
they did not dodge.

**Root cause.** Two different endings — the quest was put down, the quest
ran out of time — shared one moment.

**Fix.** A dodge is a dodge and a timeout is late. The two now have their
own moments.

**Verification.** `npx tsc --noEmit`; `tests/replies.test.ts` covers the
modes.

---

## B-207 — A successful purchase was shown in the colour of a loss

**File:** `app/market.tsx`
**Status:** Fixed

**Symptom.** Buying a streak shield closed the sheet and wrote "One shield.
The next missed day is absorbed." in clay. design.md §4: clay is the colour
that means a loss. A purchase that worked was announced as a loss.

**Root cause.** The notice had one style and two meanings.

**Fix.** The confirmation is neutral. Only a refusal — "Not enough gold" —
is clay.

**Verification.** `npx tsc --noEmit`; the screen was read against
design.md §4 and §16.

---

## B-208 — Saving the planner could wipe the API key

**File:** `app/settings.tsx`
**Status:** Fixed

**Symptom.** The provider settings load from the secure store when the app
starts. The Settings screen took the key field's value from the provider
when the screen mounted. Opened before the load had finished, the field was
empty, and pressing Save wrote the empty key over the real one — which
deletes it from the secure store. The user came back to a model that no
longer worked.

**Root cause.** The screen read the provider once, at mount, and never
again. The key was empty because it had not loaded, not because the user
had cleared it.

**Fix.** The fields take the loaded values once the load has finished, and
the screen never writes a key it has not seen.

**Verification.** `npx tsc --noEmit`; the race needs a device to exercise.

---

## B-209 — The day could be closed twice, or with no day open

**File:** `app/complete-day.tsx`
**Status:** Fixed

**Symptom.** Two things. The "Close the day" button stayed live while the
signals were being read, so a second tap started a second close. And the
screen ran its whole ceremony for a day that was not open — the route is
reachable without one, and the tally read "0/0" over an empty day.

**Root cause.** The close was a plain async call with no guard, and the
screen had a default date for a day that did not exist.

**Fix.** The close happens once: the button is disabled while it runs, and
the screen says so. With no day open there is no ceremony — the screen
says "No day to close." and offers the way back.

**Verification.** `npx tsc --noEmit`.

---

## B-210 — The screen flashed the wrong headline

**File:** `app/return.tsx`
**Status:** Fixed

**Symptom.** The Return screen marks the missed days when it opens. Until
that happened, the headline read "Day closed." and the cost was absent, so
the screen showed a calm sentence for a frame before the real one. The
missed days and their cost are the reason the screen exists.

**Root cause.** The body was rendered before the marking had run.

**Fix.** The screen says nothing until it knows what happened.

**Verification.** `npx tsc --noEmit`.

---

## B-211 — The interrupt quoted a stake the mode does not take

**File:** `app/interrupt.tsx`
**Status:** Fixed

**Symptom.** plan.md 7.3: "Visible stakes. The user sees what they gain by
accepting and what they lose by declining." The interrupt showed the stake
the plan wrote. The engine took half of it in Standard. The user was shown
twice what they would lose.

**Root cause.** The same split as the quest screen: the written stake and
the charged stake were two numbers.

**Fix.** The interrupt shows the stake as the mode sees it, through the
same function the engine charges it with.

**Verification.** `npx tsc --noEmit`.

---

## B-212 — A closed quest could be shown as locked and unanswerable

**File:** `app/quest.tsx`
**Status:** Fixed

**Symptom.** A quest the user had dodged belongs to a chain that then
collapsed, so the engine locks it — the floors under a broken chain are
closed. The quest screen read that as "locked", disabled the primary
button, and wrote "The chain broke here." The quest was not locked: it was
finished. The button said "Done" and did nothing.

**Root cause.** The lock answer was asked about a quest that could not be
entered anyway.

**Fix.** A closed quest is never locked, and the screen says how it ended:
"You put this one down." or "The clock ran out."

**Verification.** `npx tsc --noEmit`.

---

## B-213 — The Gate could not be opened with a screen reader

**File:** `app/gate.tsx`
**Status:** Fixed

**Symptom.** The Gate is opened by holding a pill for eight hundred
milliseconds. The button had no `onPress`, only the press-in and the
press-out, so a screen reader had nothing to activate: the accessibility
action fired no handler and the Gate stayed shut. The one moment the whole
app is built around was unreachable for a blind user.

**Root cause.** The hold gesture was treated as the only way in. A gesture
is not an action a screen reader can perform.

**Fix.** The button carries an accessibility action that opens the Gate, and
the name of the button says what it costs. The hold is the way in for
everyone else; the pull itself is one function, so the two paths cannot
disagree about the price or the prize.

**Verification.** `npx tsc --noEmit`; the screen was read against
design.md §17 (every control is reachable and named).

---

## B-214 — An interrupt was swallowed when the notice failed to post

**File:** `src/services/interrupts.ts`
**Status:** Fixed

**Symptom.** An interrupt is delivered by the native overlay, or by the
in-app takeover with a notification beside it. The notification was posted
first and nothing caught a failure, so a device that would not post the
notice never reached the takeover either: the interrupt was marked as
delivered and the user never saw it. The System called out and said
nothing.

**Root cause.** The notification was on the path to the takeover instead of
beside it, and nothing on that path could fail quietly.

**Fix.** The notice is best effort and the takeover is the delivery. A
failure to post one is swallowed where it happens, and the takeover still
opens.

**Verification.** `npx tsc --noEmit`.

---

## B-215 — A failing notice took the auto-run worker down with it

**File:** `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** The effect that follows the settings configures the notices
and then the auto-run worker. Nothing caught a failure, so a notice that
could not be scheduled stopped the effect before the worker was ever
registered. The day then had no background close, and the user found out
the next morning.

**Root cause.** Two unrelated jobs in one unguarded sequence.

**Fix.** The notices are one job and the worker is another, and each one
fails on its own. A device that will not schedule a notice still runs the
worker.

**Verification.** `npx tsc --noEmit`.

---

## B-216 — The Gate pull was never written down

**File:** `src/state/store.tsx`, `src/memory/journal.ts`, `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** plan.md §9.3 and §9.4: the Gate is one of the five reward
layers and the codex is the user's collection. The pull added an entry to
the world state and to nothing else. `world/codex.md` was seeded with an
empty section and stayed empty, so the planner read a blank page every
night and the collection the user was working towards was invisible to the
model.

**Root cause.** The reward was written to the state and the memory was
never told about it. The file set and the world had no link.

**Fix.** The pull is filed in the memory the next plan reads, and the
collection that the world holds is what the file says. The prompt also
carries the recent wins, so the plan can lean on them without waiting for
the retrieval to find them.

**Verification.** `npx tsc --noEmit`; `tests/codex.test.ts` covers the
filing and the prompt.

---

## B-217 — The engine read a clock of its own

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The engine stamps a won item with the moment it was won. It
read that moment from the wall clock inside the function, while every other
engine function takes the time as an argument. The code could not be tested
against a known day, and the engine was not pure.

**Root cause.** One call site was written before the rule was applied to
the rest of the engine.

**Fix.** The time is passed in, like everywhere else. The shard exchange in
the market, which wins an item the same way, passes it too.

**Verification.** `npx tsc --noEmit`; `tests/world.test.ts` and
`tests/codex.test.ts` cover the stamp.

---

## B-218 — An earned item could vanish when the pool changed

**File:** `app/codex.tsx`
**Status:** Fixed

**Symptom.** The Codex grid was built from the Gate pool, which is what is
up for grabs now. A later plan can write a smaller pool. The item the user
had already won was not in the new pool, so it was not in the grid: the
collection the user had built shrank by itself.

**Root cause.** The screen showed the pool and called it the collection.

**Fix.** The collection is the truth and the pool is only what is up for
grabs. The entries the pool no longer holds are shown as earned items of
their own.

**Verification.** `npx tsc --noEmit`.

---

## B-219 — One launch was recorded as two app-open signals

**File:** `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** plan.md §14.1: every signal is an event with a reason for the
run. The launch recorded one signal and the foreground transition recorded
another, with a different reason, and the platform reports the launch as a
foreground transition. The event log held two lines for one launch, and the
planner saw two app-open events for one session.

**Root cause.** Two places recorded the same event with no shared rule.

**Fix.** One launch is one signal. A return is a signal of its own, and it
is only recorded when the last one was long enough ago to be a different
event.

**Verification.** `npx tsc --noEmit`.

---

## B-220 — A two-day plan written with prose around it was never read

**File:** `src/ai/client.ts`
**Status:** Fixed

**Symptom.** A plan for two days is a list. The answer was read as JSON
first, and then as the object between the first brace and the last. A model
that wrote a sentence around the list produced neither: the braces gave two
objects side by side, which is not JSON, and the night was lost to a
formatting habit.

**Root cause.** The fallback knew about one shape.

**Fix.** Both shapes are looked for. The object is tried first, because an
object may hold the list inside it, and the list is read when the object is
not there.

**Verification.** `npx tsc --noEmit`; `tests/provider.test.ts` covers every
shape.

---

## B-221 — The usage numbers stayed after the user turned the signal off

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** plan.md §16.4: the summaries are only kept while the user
shares the signal. Turning the signal off stopped the reading, but the
numbers the app had already read stayed in the world, where a sealed
condition and the next plan could still use them.

**Root cause.** The setting and the data it governs were kept apart.

**Fix.** Turning the signal off takes the numbers with it. The days that
were closed while the signal was on keep what they were given then.

**Verification.** `npx tsc --noEmit`; `tests/codex.test.ts` covers the
opt-out.

---

## B-222 — A failed permission read left an unhandled rejection

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The two shared reads run one at a time, and the promise that
holds the read was cleaned up with `finally`. A derived promise from
`finally` rejects as well when the promise it watches rejects, and nothing
was there to catch it, so a failed read became an unhandled rejection in
the middle of the app.

**Root cause.** The cleanup was chained in a way that carried the failure
with it.

**Fix.** The cleanup runs on both paths and the failure is handled on both
paths.

**Verification.** `npx tsc --noEmit`.

---

## B-223 — The prompt was built inside the call and could not be read

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** The nightly prompt was assembled inline, between the map, the
snapshot, the digest, the tags, the notes, the profile, the answers and the
task. Nothing could be read without a live provider: the parts that make a
plan — what the user said, what the user has won — could not be checked by
a test, only by a model call.

**Root cause.** The prompt was a step of the call rather than a value.

**Fix.** The prompt is a pure function of its parts, and the parts are
passed in. The call still does the same work; the difference is that the
prompt can now be read.

**Verification.** `npx tsc --noEmit`; `tests/codex.test.ts` reads the
prompt.

---

## B-224 — The celebration showed the written reward, not what was paid

**File:** `app/quest.tsx`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A completed quest pays the written reward multiplied by the
visible roll, and the xp again by a bought boost while it runs. The
celebration showed the written reward, under a comment that said it showed
what was actually paid. A bonus roll paid the user half again and the
screen said nothing about it.

**Root cause.** The reward the plan wrote and the reward the purse received
were two numbers, and only the engine knew the second one.

**Fix.** The engine records what it paid on the quest runtime, and the
celebration shows that number. The reward chip before the quest is accepted
still shows the offer, which is what an offer is.

**Verification.** `npx tsc --noEmit`; `tests/world.test.ts` covers the
payout of a cleared and a partial quest.

---

## B-225 — The bold prop only worked on display variants and was never used

**File:** `src/components/Text.tsx`
**Status:** Fixed

**Symptom.** The text component took a `bold` prop that changed the family
only for the display tokens. Every other token ignored it without a word.
No screen used it, and the one thing it could do — a third weight on a
screen — is what design.md §5 forbids.

**Root cause.** An escape hatch that was never needed and never worked as
it read.

**Fix.** The prop is gone. The weight belongs to the token, and the tokens
are the scale.

**Verification.** `npx tsc --noEmit`.

---

## B-226 — The shape card wrapped its children in a pointless view

**File:** `src/components/Surfaces.tsx`
**Status:** Fixed

**Symptom.** The shape card wrapped everything it was given in a view whose
style was computed from a condition that was always the same on both
sides. The wrapper did nothing and the text colour it computed was never
used.

**Root cause.** A wrapper that was meant to set the text colour and only
ever set a style.

**Fix.** The card renders its children directly.

**Verification.** `npx tsc --noEmit`.

---

## B-227 — A comment described code that was not there

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** `completeQuest` ended with a comment about a revealed hidden
quest or interrupt becoming part of the day, and nothing below it did any
such thing. The reader had to work out that the line was a leftover.

**Root cause.** The comment outlived the code it described.

**Fix.** The comment is gone. The behaviour it described happens where it
happens, in the day list the engine owns.

**Verification.** `npx tsc --noEmit`.

---

## B-228 — A sealed quest could pay any amount

**File:** `src/engine/validator.ts`, `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** A sealed event may carry a quest. The quest stays invisible
until the event fires, and then it is a quest like any other: it is
accepted, run, completed and paid. The validator checked the reward and the
stake of every quest the day could see from the start, and checked neither
of the sealed ones. A plan could write an interrupt whose quest paid
999,999 xp, and the purse would have taken it.

The daily reward budget had the same hole: it counted the quests of the day
and not the sealed ones, so the day could pay twice its budget.

**Root cause.** The sealed content was treated as content rather than as
quests. The schema bounds a reward only to "not negative", and the
validator never looked at the sealed payload.

**Fix.** The economy bounds are checked for every quest, sealed or not, in
one helper. The daily total counts the sealed quests too: a hidden quest
joins the day when its window opens and an interrupt brings its own quest
with it. The prompt says what the code will enforce, so the model writes
inside the budget instead of guessing at it.

plan.md §8 — "Every quest from every persona still has ... stakes and a
reward inside the ceilings." A sealed quest is a quest.

**Verification.** `npx tsc --noEmit`; `tests/validator.test.ts` covers the
sealed reward, the sealed stake, the sealed total and the sealed id.

---

## B-229 — The fallback plan could fail its own validator

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** plan.md §6.3b says that when the planning call fails, code
runs a scaled-down version of the previous plan so the world never goes
dark. The scaled-down plan was given a day prediction computed from the
*previous* day's number and the mode target. The validator rejects a plan
whose day prediction does not match the average of its quest predictions
by more than 0.25. The fallback therefore failed the very check it was
built for, was thrown away, and the night the model was unreachable was
also the night the user got the starter plan instead of their own.

**Root cause.** The prediction was a formula about the old plan rather than
a fact about the plan that was actually produced.

**Fix.** The fallback's day prediction is the average of the predictions of
the quests it kept. It is the same number the validator computes, so the
fallback passes by construction.

**Verification.** `npx tsc --noEmit`; `tests/validator.test.ts` reads the
prediction of a fallback and checks it against the quests it kept.

---

## B-230 — The fallback carried the stakes of another mode

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The fallback is built from the last plan, which may have been
written for another mode. No Mercy stakes are above the Standard ceiling,
and Standard mode never drops a rank. The scaled-down plan kept the old
stakes, so the validator rejected it for the same reason it rejected a
model answer — and the night the model was unreachable was the night the
day went dark.

**Root cause.** The fallback scaled the effort and the reward but not the
stake, and the mode was a parameter it never read.

**Fix.** The stakes are clamped to the ceiling of the mode the fallback is
built for, and the rank flag is dropped in the modes that never drop a
rank. The fallback is now a plan that is valid in the mode the user is in.

**Verification.** `npx tsc --noEmit`; `tests/validator.test.ts` scales a
No Mercy plan into Standard and checks that the fallback validates.

---

## B-231 — A sealed quest that shared an id was counted twice

**File:** `src/engine/world.ts`, `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The runtime table is keyed by quest id. A sealed quest that
shared an id with a quest of the day was the same quest in two places: the
sealed one was swallowed when the event fired (the id was already known),
and the day's list counted the quest twice — once as the day's quest and
once as the revealed sealed quest.

**Root cause.** The ids of the sealed quests were never compared with the
ids of the day, and the day's list concatenated the two lists without
looking at the ids.

**Fix.** The validator rejects a sealed quest that shares an id with a
quest of the day, so the model is told and the plan is written again. The
day's list counts each id once as well, so a plan that somehow carries the
collision cannot double the tally.

**Verification.** `npx tsc --noEmit`; `tests/validator.test.ts` rejects the
collision and `tests/world.test.ts` counts the quest once.

---

## B-232 — The screen offered a choice for an answered interrupt

**File:** `app/interrupt.tsx`
**Status:** Fixed

**Symptom.** The takeover screen asked for the interrupt's runtime and
checked only that it existed. An interrupt that had been accepted or
declined keeps its runtime in the world, so tapping the notification again
showed the full takeover with Accept and Decline for an interrupt the user
had already answered. The taps did nothing: the engine refuses an
interrupt that is not waiting for an answer.

An interrupt that had not fired yet was the same: its runtime exists from
the moment the day goes live, in the state `armed`.

**Root cause.** The screen read the presence of the interrupt, not its
state.

**Fix.** The screen reads the state. A waiting interrupt gets the choice.
An accepted one says the quest is on the list and offers the way there. A
declined one says the user said no. An expired one says it is too late,
and an armed one says the System has not asked yet.

**Verification.** `npx tsc --noEmit`.

---

## B-233 — An answer had no length cap

**File:** `src/engine/world.ts`, `app/question.tsx`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** `QUESTION_RULES.maxTextLength` existed and nothing read it. A
user could paste a page into the answer field. The answer was stored in the
world — which is written to disk on every change — and filed into
`user/answers.md`, a file with a 6,000 byte budget. A long answer made the
write fail, and the journal silently kept the old file: the answer was in
the world and nowhere else, and the next plan never read it.

**Root cause.** The limit was declared in the one place that holds the
limits and was never wired to the field, the engine or the journal.

**Fix.** The engine caps and trims the answer, the field stops where the
limit is, and the journal writes the answer that was filed rather than the
one that was typed, so the memory and the world hold the same words.

**Verification.** `npx tsc --noEmit`; `tests/world.test.ts` caps a long
answer.

---

## B-234 — The read-before-write rule could be bypassed

**File:** `src/memory/tools.ts`
**Status:** Fixed

**Symptom.** plan.md §14.4 puts "propose a new stat, set or class" in the
validated tier, and says code "requires prior reads". The tool checked that
`world/stats.md` had been read and then patched whatever path it was
given. Reading the stats and then writing a different file passed the
check: a read that was never used.

**Root cause.** The gate named one file and the write named another.

**Fix.** The validated tier writes the file it names and only that file,
and only after that file was read. The stats live in `world/stats.md` and
the codex in `world/codex.md`, so there is one place for each.

**Verification.** `npx tsc --noEmit`; `tests/memory.test.ts` refuses a stat
proposal aimed at the lore and a codex proposal aimed at the stats.

---

## B-235 — The warnings never reached anyone

**File:** `src/engine/validator.ts`, `src/ai/planner.ts`, `src/state/store.tsx`,
`src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The validator produces warnings: a title too long, a decision
line missing, a day prediction far from the mode target. Its own comment
said "warnings are recorded and shown to the planner but do not block the
day". They were shown to nobody. The planner only read the issues of a
plan it had rejected, so a plan that was accepted with warnings took its
warnings to the grave, and the next night was written without knowing that
the code had noticed something.

**Root cause.** The warning channel was never connected to anything. The
planner read `result.issues` only on the failure path.

**Fix.** The warnings of the accepted plan are collected and carried into
the next prompt, under "Notes on the last plan". The notes live in the
world, so the background worker — which reads the world and nothing else —
plans the next day with them too.

**Verification.** `npx tsc --noEmit`; `tests/codex.test.ts` reads the prompt
with notes in it.

---

## B-236 — A failed configuration was remembered as done

**File:** `src/services/notifications.ts`
**Status:** Fixed

**Symptom.** `configureNotifications` set its "configured" flag before it
awaited the channels. A device that refused the channels — or any failure
while creating them — left the flag set, so every later call skipped the
setup. The channels were never created and the interrupts were never
posted, for the rest of the app's life.

**Root cause.** The flag was set on the way in rather than on the way out.

**Fix.** The setup runs once and the promise is shared, so two callers do
not configure twice. A setup that fails clears the promise, so the next
call tries again.

**Verification.** `npx tsc --noEmit`.

---

## B-237 — The overlay quoted only the xp

**File:** `src/services/interrupts.ts`, `src/domain/currency.ts`
**Status:** Fixed

**Symptom.** The native overlay and the notification quoted the reward and
the stake as "40 xp". The screen showed all three currencies in a chip, so
the overlay said less than the app did about the same numbers: a reward of
40 xp, 20 gold and a key was announced as "40 xp".

**Root cause.** The overlay takes plain strings, and the plain string was
written by hand for one currency.

**Fix.** One formatter writes the amounts the way the app shows them —
"40 xp · 20 gold · 1 key" — and the zeroes are left out, because a stake
of no gold is no gold. The overlay, the notification and the screen now
quote the same numbers.

**Verification.** `npx tsc --noEmit`; `tests/codex.test.ts` covers the
line.

---

## B-238 — The template showed a shape the schema forbids

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The plan template told the model to write `"quest": {}` and
`"question": {}` inside a sealed event. Both are objects with required
fields, so the shape in the template was a shape the schema rejects. A
model that followed the template exactly produced a plan that could never
validate.

**Root cause.** The template was written as a sketch of the keys, and an
empty object is the shortest sketch of an object.

**Fix.** The template says what the fields are: a whole quest object when
the event carries one, a whole question card object when it carries one.
The bounds above it spell out what "whole" means.

**Verification.** `npx tsc --noEmit`.

---

## B-239 — A stale timer took the long-press line away

**File:** `app/index.tsx`
**Status:** Fixed

**Symptom.** A long press on the Core shows the streak for 2.6 seconds.
Two long presses in a row started two timers, and the first one took the
line away while the user was still reading the second.

**Root cause.** The timer was started and never held, so nothing could
cancel it.

**Fix.** The timer is held, the previous one is cancelled, and it is
cancelled when the screen goes away.

**Verification.** `npx tsc --noEmit`.

---

## B-240 — The morning nudge could reject with no handler

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The "tomorrow is written" nudge was fired with `void`, which
does not handle a rejection. A device that refused the notification left
an unhandled promise rejection behind.

**Root cause.** `void` is for a promise nobody waits on, not for a promise
that can fail.

**Fix.** The nudge catches its own failure. A notice is a convenience; it
never takes the plan down with it.

**Verification.** `npx tsc --noEmit`.

---

## B-241 — A tapped interrupt notice stopped working after ten minutes

**File:** `src/hooks/useAppLifecycle.ts`, `src/services/notifications.ts`
**Status:** Fixed

**Symptom.** A tapped notification was followed only if it had been posted
less than ten minutes ago. The timestamp in the notice is the moment the
notice was *posted*, not the moment it was tapped. An interrupt that fired
at one in the afternoon and was tapped at four — or the next morning, from
the lock screen — did nothing at all. The user tapped the notice and the
app opened on the Space with no explanation.

**Root cause.** The freshness check was written as if the timestamp were the
time of the tap, and the window was long enough for a launch and short
enough for a day.

**Fix.** The check asks the only question that matters: is the interrupt
still waiting for an answer? An interrupt that was answered or that expired
with its day is not acted on, and a notice that is still live is followed
however long ago it was posted.

**Verification.** `npx tsc --noEmit`.

---

## B-242 — A failed registration was never retried

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The auto-run worker was registered through a module flag. The
flag was set to "done" before the platform was even asked, and the call that
asked was wrapped in a `catch` that did nothing. A device that refused the
registration — a busy foreground, an OEM that kills the task, a first run
before the battery exemption was granted — kept the flag set, so every later
attempt returned at once and the worker never ran. The day never closed on
its own, and nothing said so.

**Root cause.** The flag was a memory of the attempt rather than of the
result.

**Fix.** The flag is gone. The platform is asked whether the task is
registered and the answer is the truth; a failure is reported as a failure
and the next attempt tries again.

**Verification.** `npx tsc --noEmit`; `tests/scheduler.test.ts` drives the
worker.

---

## B-243 — Turning auto-run off and on again did nothing

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The user turned auto-run off in Settings and turned it back on.
Nothing happened. The worker was never registered again, so the day never
closed on its own and the switch said it was on.

The cause was the same flag: unregistering the task never cleared it, so the
second registration returned at once, believing the work was already done.

**Root cause.** One flag stood for two different things — "this call has
happened" and "the worker is registered" — and only the first one was true.

**Fix.** The flag is gone. The worker is registered and unregistered through
the platform every time, and the Settings screen asks the platform what is
actually registered.

**Verification.** `npx tsc --noEmit`; `tests/scheduler.test.ts` covers the
worker; the Settings row now shows the truth.

---

## B-244 — The auto-run switch showed the setting, not the truth

**File:** `app/settings.tsx`, `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The Settings screen showed the auto-run switch as on or off
according to the setting. It never asked whether the worker was registered,
so a device where the registration had failed showed "Auto-run: on" and the
day never closed on its own. The service had a function that could answer
the question — `isAutoRunRegistered` — and nothing called it.

**Root cause.** The switch was bound to the setting and nothing else. The
truth about a background worker lives on the device, and the screen never
looked there.

**Fix.** The Settings screen asks the platform whether the worker is
registered and says so in the row under the switch: "The day closes without
you" when it is, "The worker could not start" when it is not. The switch
also registers the worker where the user asked for it, and reads the answer
back.

**Verification.** `npx tsc --noEmit`.

---

## B-245 — A secure-store failure wiped the endpoint and the model

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** The provider settings were read in one `try`. The endpoint and
the model were read from the ordinary store and the key from the secure one,
and a failure in either lost both: the app fell back to the defaults. A
device whose keystore was locked, or unavailable after a screen-lock change,
came back with an empty endpoint and the default model — the user's own
model was gone, and the screen showed nothing that had happened.

**Root cause.** Two stores, one `try`, and a catch that returned the
defaults for both.

**Fix.** The two are read separately. A key that cannot be read leaves the
key empty and keeps the endpoint and the model; a store that cannot be read
leaves the defaults for that store only.

**Verification.** `npx tsc --noEmit`; `tests/persistence.test.ts` keeps the
endpoint and the model when the secure store is unreachable.

---

## B-246 — The screens said the day was closed while it was open

**File:** `app/complete-day.tsx`, `app/return.tsx`, `src/components/core/Core.tsx`
**Status:** Fixed

**Symptom.** The Complete Day ceremony opened with "Day closed." and the
Core in the planning pulse, two and a half seconds before the user pressed
the button that actually closed the day. The Return screen said "Day closed."
on a day it had not closed. A user who left the ceremony at that point
believed the day was sealed, left an open day behind, and was later told by
the app that a day was still open.

The Core made it worse: the first beat used the planning state, so the Core
pulsed as if the next day were already being written, and then pulsed again
when it really was.

**Root cause.** The copy was written for the ceremony as the design draws
it — the seal first, the tally, the rewards, the debrief — while the code
seals the day at the end of it. The screen described a moment that had not
happened yet.

**Fix.** The first beat says what is true — "Ending the day." — and the
button that seals it says so. The Core contracts and holds instead of
pulsing, which is what design.md §15.5 asks for ("The Core contracts, the
scene dims"), and the planning pulse is left to the planning beat. The
Return screen says "The next day." when there is no miss to report.

**Verification.** `npx tsc --noEmit`.

---

## B-247 — The auto-run lost the whole day when the model call failed

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The worker closed the day, wrote the journal, and then asked
the model for the next one. The call was not guarded. A provider that threw
— a timeout, a bad answer, a memory file the map could not read — took the
worker down before it wrote anything back. The closed day was not saved, the
journal was not saved, and the missed days were not saved. The user came
back to a day that had been lived and was still open.

The worker's own comment promised the opposite: "The world never goes dark."

**Root cause.** One `try` around the whole worker, and the save at the end
of it. Everything that happened before the failure was lost with it.

**Fix.** The planning call has its own `catch`: a failed call leaves the
plans empty and the starter plan runs the next day. The world and the
memory are also written down on the failure path, so a day that was closed
is never closed twice.

**Verification.** `npx tsc --noEmit`; `tests/scheduler.test.ts` closes the
day and writes the next one with the model unreachable.

---

## B-248 — The worker closed the day after auto-run was turned off

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** Turning auto-run off asks the platform to unregister the task.
A device that refuses the unregistration keeps running it for a while, and
the worker closed the day anyway. The user had said no, and the day closed
at the auto-run time as if they had said yes.

**Root cause.** The worker trusted the platform's registration state and
never read the setting. The setting is the user's decision; the registration
is the device's ability to carry it out.

**Fix.** The worker reads the setting first and does nothing when auto-run
is off. The setting is the truth, the registration is the attempt.

**Verification.** `npx tsc --noEmit`; `tests/scheduler.test.ts` closes
nothing when the setting is off.

---

## B-249 — The last notification was replayed on every cold start

**File:** `src/services/notifications.ts`, `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** The platform keeps the last notification response until
somebody clears it. The app read it on every launch and followed it, so
every cold start opened the screen the last tapped notification pointed at
— days later, and for a notice that had nothing to do with the day.

The check that hid this — "was it posted in the last ten minutes?" — was
removed in the previous pass, because the timestamp on a notice is the
moment it was posted and not the moment it was tapped. Removing it exposed
the replay.

**Root cause.** The response was read and never consumed. A stored response
that is read but not cleared is read again by the next launch.

**Fix.** The response is taken: read, acted on, and cleared. The same
happens when the tap arrives while the app is alive. Nothing is replayed,
and no arbitrary window is needed — the interrupt that a notice points at
still has to be waiting for an answer.

**Verification.** `npx tsc --noEmit`.

---

## B-250 — The market spent the coins before it checked the item could be delivered

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A market item was paid for and nothing happened. The gold left
the purse, the sheet closed, the notice said the purchase went through, and
the day was exactly as it was before.

Three cases reach it:

- A quest reroll for a quest that is not on the stage. The quest was never
  written, it belongs to another day, or it was already rerolled once — the
  reroll names the original id, and the rerolled quest has a new one.
- A quest reroll for a quest that is already finished. The quest state
  machine has no edge from `completed` to `rerolled`.
- A rest-day pass for a day that is not in the book.

**Root cause.** `buyMarketItem` called `purchase()` — which deducts the
currency — and only then applied the effect. The effect application broke out
of its switch when the target was missing, so the world came back with the
economy changed and nothing else. The refusal never reached the user.

**Fix.** The deliverability check runs first. `marketPurchaseReady` looks up
the quest, the day and the pool, and refuses with a line the user can read
before a single coin is spent. The currency is only touched when there is
something to hand over.

**Verification.** `tests/world.test.ts` — a reroll for a quest that is gone,
a reroll for a finished quest and a pass for a day that is not in the book
all keep the coins; a reroll for a quest that is on the stage sells.

---

## B-251 — The market sold a reroll for a quest the day did not have

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The model wrote a market item that pointed at a quest the plan
never wrote, and the plan passed validation. The item appeared on the shelf,
the user bought it, and the coins went nowhere.

The validator checked that the effect *shape* matched the item type. It never
checked that the effect pointed at something real.

**Root cause.** The market effects name other objects — a quest id, a date —
and the validator compared the shape but not the target. A day that does not
exist in the book and a quest that does not exist in the plan are both
undeliverable, and neither was refused at write time.

**Fix.** Two new checks in the market section of the validator: a reroll has
to name a quest of the plan (its own quests, its floors or its sealed
quests), and a rest-day pass has to name the plan's own date. Both are
errors, so the night is rewritten instead of shipping an item that steals.

**Verification.** `tests/validator.test.ts` — a reroll for a quest that is
not there is rejected, a reroll for a quest of the day is accepted, and a
pass for another day is rejected.

---

## B-252 — The market prompt taught one effect shape and offered a type the code refuses

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** Any model-authored plan that stocked a quest reroll, a rest-day
pass, an xp boost or a cooldown lift was rejected as a whole. The validator
answered "The effect does not match the item type", and the night was thrown
away for a reason the model had no way of knowing.

The prompt showed one effect and one shape:

```
"effect": { "type": "shield-missed-day" }
```

and listed `access-unlock` as a type the code refuses to deliver at all.

**Root cause.** The prompt and the schema had drifted apart. The schema knows
six effect shapes; the prompt taught one. The type list still offered the
access unlock that `marketItemSupported` rejects and that the validator
treats as an error.

**Fix.** The prompt now names the effect that belongs to every type it
offers, the `access-unlock` type is gone from the list, and the bounds say
plainly that an unlock cannot be sold in this version. The model can write a
stock the code can honour.

**Verification.** `npx tsc --noEmit`; the prompt text is asserted by the
existing planner tests.

---

## B-253 — The day total ignored the xp boost, so the ceremony under-reported

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A bought xp boost paid more xp than the day said. The quest
screen showed the right number — the purse record — but the Complete Day
ceremony and the day digest, which the planner reads the next morning, both
showed the unboosted total. The wallet and the summary disagreed.

**Root cause.** `dayRewards` recomputed the payment from the written reward
and the roll. The engine pays the reward after the boost, so the two
numbers differ whenever a boost was running.

**Fix.** The purse is the record. `dayRewards` reads `runtime.paid` — what
the engine wrote when the quest closed — and only falls back to the
recomputed number for a day closed before the purse kept its record.

**Verification.** `tests/world.test.ts` — the day total of a boosted quest
is the number the quest paid.

---

## B-254 — The Space offered nothing when a day was left open

**File:** `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The user opened a day, walked away and came back the next
morning. The Space said "Nothing scheduled." and offered no button at all.
The day they had opened was still open, and there was no way to close it
from the screen they were looking at.

**Root cause.** The new day's plan waits while an older day is still open —
two live days would share one quest-runtime table — so there is no plan for
today. The Space's close action was tied to today's plan, and with no plan
there was no action. The Return screen only covers the days that were never
opened; a day that *was* opened and never closed is not a missed day, so the
Return flow never ran either.

**Fix.** When there is no live plan and a day is still open, the Space says
"A day is still open." and offers the one thing that settles it: *Close the
day*. The Core opens into its arch, because the day is waiting to be closed.
`app/complete-day.tsx` already picks the open day for itself, so the button
lands on the right day.

**Verification.** `tests/selectors.test.ts` — the Space offers to close the
day the user left open.

---

## B-255 — The input label fell back onto the text of a filled field

**File:** `src/components/Forms.tsx`
**Status:** Fixed

**Symptom.** The user typed into a field, tapped away, and the label fell
back on top of what they wrote. The label and the text sat on the same
line, and the field looked broken.

**Root cause.** The label only lifted while the field had focus. On blur it
dropped back to its resting place, whatever the field held. The label was
animated from focus alone and never from the content.

**Fix.** The label stays out of the way when the field holds something. A
controlled field is read from its value, an uncontrolled one from what was
typed into it. The input's type also comes from the type scale now, so the
field is set in the same body size as the text around it.

**Verification.** `npx tsc --noEmit`; the input is exercised by the
component code and read on the Settings and Complete Day screens.

---

## B-256 — Raw colours lived outside the token file

**File:** `src/theme/tokens.ts`, `src/components/Forms.tsx`, `src/components/Shell.tsx`, `src/services/notifications.ts`
**Status:** Fixed

**Symptom.** The sheet scrim, the shadow under a floating surface and the
notification accent were written as literal colours in three files. The
token file says that nothing outside it may name a colour, and the literal
shadow was a second name for the same black.

**Root cause.** Depth colours have no name of their own, so each place that
needed one wrote its own. The notification accent was a second copy of the
ember colour.

**Fix.** `colors.scrim` and `colors.shadow` are tokens now, and the
notification channels use `colors.ember`. A colour is named in one place.

---

## B-257 — The model's plans were handed to the days by position, not by date

**File:** `src/ai/planner.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** A two-day plan could put the wrong day on the stage. The model
answered with the days in the other order, or with three plans for two days,
or with one plan where two were asked for — and the code took the first
answer as tomorrow and the second as the day after, whatever the plan said
about its own date.

The worst case was silent: the model answered with one plan for a two-day
request. The loop ran once, validated it against the first date, found no
error, and returned it. The second day was simply never written, and the
user woke up to a day with no plan and no message about why.

The store had the same habit: it took the first plan of the answer as the
day that goes live and the rest as the days that wait, so an answer in the
wrong order put the wrong day on the stage.

**Root cause.** The loop walked the *candidates* and read the date from the
loop counter:

```js
for (const [index, candidate] of candidates.entries()) {
  const expectedDate = dates[index];
```

The plan book is keyed by date, so the date is the identity of a plan. Reading
it from the position of the answer instead is reading the wrong thing.

**Fix.** The loop walks the *days* and finds the candidate that claims each
one. `candidateDate` reads the date a candidate claims before it is
validated, so the right plan is found for every day of the request. A day
with no candidate is an error, and the error names the day that is missing.

The store sorts the plans by date and puts the plan for the requested day
first. A day the model did not write is filled in by the starter plan, so a
two-day request always leaves two days in the book: the model wrote one day
and the world goes dark for a night; the code does not.

**Verification.** `tests/planner.test.ts` — the days come back in the other
order and each day still gets its own plan; a plan for a day nobody asked for
is ignored; a day the model left out is named in the issues.

---

## B-258 — The retry prompt lost the errors of the failed attempt

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** The model wrote a plan that failed validation. The retry went out
with the heading "Validation errors from your previous attempt" and nothing
under it. The model was asked to fix a plan it was never told what was wrong
with, and the night was lost to a prompt with an empty list.

**Root cause.** The errors of an attempt were collected in a list that was
created inside the loop. The retry prompt was built from that list at the
start of the *next* iteration, by which time the list belonged to the new
attempt and was empty. The list went out of scope with the attempt that
filled it.

**Fix.** The errors of the last attempt are carried over and sent with the
next one. Only the last attempt: the errors before it were about a plan that
no longer exists, and asking the model to fix something it already fixed is
noise.

**Verification.** `tests/planner.test.ts` — the retry prompt carries the
errors of the attempt it is fixing.

---

## B-259 — The warnings of a thrown-away plan travelled to the next night

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** The planner handed the next night a warning about a plan that had
never existed. The warnings of an attempt were collected as they came, and
they stayed in the list even when the attempt was thrown away whole — the
night's first answer was good for one day and broken for the other, so the
attempt was discarded, but its warnings were already in the list the next
attempt would read.

**Root cause.** The warnings were pushed into the result's list at the moment
they were read, not at the moment the plan was accepted. An attempt is
accepted as a whole or not at all.

**Fix.** The warnings of an attempt live in the attempt. They are merged into
the result only when the attempt is the one that is accepted, and the record
of what went wrong is kept either way.

**Verification.** `tests/planner.test.ts` — a discarded attempt's warning
does not reach the next night, and the record of the failure is still kept.

---

## B-260 — The weekly review's record was dropped when the log was full

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** The decision log filled its budget, and the weekly review's
summary and handoff were thrown away. The day journal writes its lines the
same way and makes room first; the review did not, so the one record of a
week that actually happened was the line that got dropped.

**Root cause.** `journalReview` wrote with `writeNote`, which refuses a write
that does not fit, and ignored the refusal. `journalDay` writes with
`writeLog`, which trims the log and writes again. The two paths had drifted.

**Fix.** The review writes its lines through `writeLog` as well. The log is
trimmed to the number of lines the planner reads, and to the bare minimum if
that is still not enough, so the newest record survives.

**Verification.** `tests/memory.test.ts` — a full decision log makes room for
the review's summary.

---

## B-261 — The weekly review's patterns were dropped when the file was full

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** The weekly review rewrote the pattern file, and the rewrite did
not fit the file's budget. The patch was refused, the refusal was ignored,
and the patterns the review had just written — the whole point of the
review — were gone.

**Root cause.** A patch replaces the whole section, so the size of the old
content does not matter: what matters is the size of the model's own list. A
refusal there has no fallback, and the code that writes the file also has to
decide what to do with a list that is too long.

**Fix.** The patterns are written with a fallback. First as they are; then
merged, because the near-duplicates in a review's list are the same
observation twice; then cut down to the twenty that came first. The review's
conclusions are never lost to a full file.

**Verification.** `tests/memory.test.ts` — four hundred patterns are written
into a file that holds far fewer, and the ones that fit are there.

---

## B-262 — The tool layer could write outside the memory folders

**File:** `src/memory/tools.ts`, `src/memory/files.ts`
**Status:** Fixed

**Symptom.** The tool layer took any path it was given. A path that walked
out of the memory (`../secrets.md`), an absolute path, a path in a folder
that does not exist, or a path that was not a markdown file, was accepted by
`readFile`, `writeNote` and `patchMemory`. `core/` was the only path that was
refused.

**Root cause.** The tool contract names the folders the memory is made of,
but nothing checked that a path was one of them. The check was left to the
caller, and the caller is a model.

**Fix.** `isMemoryPath` decides what a path of the brain is: inside a known
folder, a markdown file, no traversal, nothing absolute. The tool layer
refuses anything else, with a reason the model can read.

**Verification.** `tests/memory.test.ts` — five paths that walk out of the
memory are refused by all three tools, and nothing was written.

---

## B-263 — The answer was filed under the UTC day, not the local day

**File:** `src/engine/questions.ts`
**Status:** Fixed

**Symptom.** A user east of Greenwich who answered a question card at one in
the morning had that answer dated to the day before. The planner read the
date and thought the answer belonged to yesterday.

**Root cause.** The date was taken with `toISOString().slice(0, 10)`, which
is the day in Greenwich. Every other day in the app is a local calendar day
(`dateKey`), so this one line was the only place where the app's days and the
phone's days disagreed.

**Fix.** The answer is dated with `dateKey`, like every other day.

**Verification.** `tests/questions.test.ts` — the answer is filed under the
local day.

---

## B-264 — The reveal could show the last plan in the book instead of the next one

**File:** `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The Plan reveal showed the wrong day. The plan book holds one or
two days, and when the day before them was missing, the reveal fell back to
the *last* plan in the book — the day after the one the user was about to
live. A plan from last week could be shown too, as long as it was not closed.

**Root cause.** The fallback walked the dates backwards and took the last
plan that was not closed. The plan the user is about to live is the *earliest*
day ahead, and a plan from the past is not a day ahead at all.

**Fix.** The fallback walks the dates forwards and returns the earliest day
that is still ahead and is not closed. The doc comment said this already; the
code now does it.

**Verification.** `tests/selectors.test.ts` — with a gap in the book, the
reveal shows the day after the gap, not the last day in it.

---

## B-265 — The next quest undid a rank drop

**File:** `src/engine/economy.ts`
**Status:** Fixed

**Symptom.** A missed day in No Mercy dropped the user's rank, and the very
next completed quest put it back. The consequence that plan.md 8 promises for
the hardest mode lasted until the user did anything at all.

**Root cause.** The rank was re-derived from the level on every reward:

```js
const rank = rankForLevel(level);
```

The penalty had forced the rank one step below the level, but the level did
not move — the loss is capped at the level floor — so the next reward
recomputed the rank the penalty had just taken away.

**Fix.** The rank is earned by levelling up. A reward only re-derives the
rank when the level moved; otherwise the rank stands, dropped or not. A rank
that was dropped is given back by levelling up.

**Verification.** `tests/economy.test.ts` — the rank stays dropped after the
next quest and comes back when the user levels up.

---

## B-266 — A failed usage read stopped the timers from expiring

**File:** `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** The app came back from the background and the usage read failed.
The quest timers did not expire, the sealed content was not evaluated, and an
unhandled rejection was reported. The day kept running a quest that had run
out of time.

**Root cause.** The expiry and the evaluation were chained behind the read:

```js
void actions.syncUsage().then(() => {
  actions.expireOverdue();
  update(...);
});
```

A rejection skips the callback. The read is a convenience; the timers are not.

**Fix.** The read is caught, and the expiry and the evaluation run either
way. The store's own requests never reject either: `requestPlan` and
`ensureTodayPlan` keep their fallback and swallow the rest, so a caller that
fires a request without watching it cannot leave an unhandled rejection
behind.

**Verification.** `npx tsc --noEmit`; the lifecycle reads the usage and then
evaluates, with or without the reading.

---

## B-267 — The Space said "Nothing scheduled." in the morning when the plan was waiting

**File:** `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The user had asked for the plan reveal to be held for the
morning. The plan was written and waiting in the book, and the Space said
"Nothing scheduled." — with no action and no reason. The plan was there. The
day simply had not opened yet, because the user had not woken up.

The state the Space was written for — "The next plan waits for morning." —
could never be reached.

**Root cause.** The Space decided whether it was waiting by comparing a
timestamp with a number of minutes:

```js
state.settings.revealPlanAt === 'morning' &&
  !plan &&
  state.history.length > 0 &&
  now < morningMinutes(state),
```

`now` is the time in milliseconds since the epoch and `morningMinutes` is a
number of minutes since midnight. The comparison was always false, so the
branch was dead code. The same file already had the right answer —
`beforeWakeTime(state, now)` — which reads the clock properly.

The other half of the condition was wrong too: the Space asked whether the
user had a history, which has nothing to do with whether the day is waiting.
The question is whether the plan for today is in the book.

**Fix.** The Space asks `beforeWakeTime` and asks whether the day's plan is in
the book. Before the wake time, with a plan written and not yet live, the
Space says "The next plan waits for morning."

**Verification.** `tests/selectors.test.ts` — with the reveal held for the
morning and the plan written, the Space says it is waiting; with the reveal
at the close, it does not.

---

## B-268 — Turning the notices off did not take the scheduled notices back

**File:** `src/hooks/useAppLifecycle.ts`, `src/services/notifications.ts`, `app/settings.tsx`
**Status:** Fixed

**Symptom.** The daily notices were scheduled by the lifecycle and could only
be withdrawn by the "Leave me alone" override. The `notifications` setting was
read by the lifecycle and had no other reader: no screen could turn it off,
and nothing took the scheduled notices back when it was off. A world that
carried the setting as false — an install from before the setting was wired,
or a hand-edited one — kept receiving the morning plan and the open-day
reminder anyway.

**Root cause.** The lifecycle had three branches and one of them did the
cleaning up:

```js
if (state.settings.notifications && !silent) {
  // schedule
} else if (silent) {
  await cancelAll();
}
```

Notices off and not silent was the one case that did nothing: the notices that
were already scheduled stayed scheduled.

**Fix.** The notices-off branch takes both daily notices back, the same way
the silent branch does. The "Leave me alone" override still takes the
interrupts' notices with it.

The setting is also reachable now: Settings has a "Notices" row that turns
the daily plan notice and the open-day reminder on and off. A setting that no
screen can reach is not a setting.

**Verification.** `npx tsc --noEmit`; the lifecycle cancels the plan notice
and the reminder notice when the notices are off.

---

## B-269 — The morning notice announced a plan that was not there

**File:** `src/hooks/useAppLifecycle.ts`, `src/services/notifications.ts`, `src/engine/timers.ts`
**Status:** Fixed

**Symptom.** The notice fired at the wake time and said "The plan is live.
Today has floors." The day had no plan. The tap opened Today and the screen
said there was no plan today. The notice was a lie, and it was the first
thing the user read in the morning.

The case was the one the plan.md 5.4 describes: the user left a day open.
The plan for the next day is written when a day is closed, so a day left open
means the next day has no plan at all — and the morning notice said it had
floors.

**Root cause.** The notice was scheduled every evening and repeated every
morning, and nothing ever checked whether the plan it announced was in the
book. The notice is armed when the app is open, so the arming is the only
place where the truth can be known.

**Fix.** The notice is armed only while the morning it would fire in has a
plan. `nextWakeDateKey` names that morning: before the wake time it is
today's, after it, tomorrow's. The plan is written in the evening, and the
notice is armed then; on a morning with no plan behind it, the notice is
withdrawn and the open-day reminder takes its place, which is what the user
actually has to do.

**Verification.** `tests/timers.test.ts` — the morning a notice is about is
named by the clock, before and after the wake time.

---

## B-270 — The override note said the interruptions stop, which is false for two overrides

**File:** `app/settings.tsx`
**Status:** Fixed

**Symptom.** With any override on, Settings said: "The System drops the
stakes and the interruptions until the day closes." With Exams on, the
interruptions were not dropped — they waited until the evening. With
Traveling on, the question cards still came. The note told the user that
something had stopped which had not stopped.

**Root cause.** One line was written for all four overrides, and it described
the strictest one. Each override already has its own one-line description in
`OVERRIDE_CHOICES`, written for exactly this.

**Fix.** The note is the override's own description. What the user reads is
what the code does.

**Verification.** `npx tsc --noEmit`; the note is read from the override's
choice.

---

## B-271 — Today said "No plan today." when the plan was written and waiting

**File:** `app/today.tsx`
**Status:** Fixed

**Symptom.** The user swiped up from the Space to Today before the wake time,
with the reveal held for the morning and the plan written and waiting. The
screen said "No plan today." The plan was there. It was waiting for the
morning, and the screen had nothing to say about that.

The same screen was wrong in the other direction too: when an older day was
still open, it said "No plan today." while the truth was that a day had to be
closed first.

**Root cause.** The empty state had one line, and it was the line for the one
case that is rare: a day with no plan at all. The two cases that actually
happen — the plan is held for the morning, and an older day is still open —
fell into it.

**Fix.** The screen reads the same facts the Space reads: whether the day's
plan is in the book, whether it is before the wake time, and whether a day is
still open. It says "The plan waits for morning.", "A day is still open." or
"No plan today.", in that order.

**Verification.** `npx tsc --noEmit`; the empty state names the state it is
in.

---

## B-272 — The verdict was written from all ninety days of history

**File:** `src/engine/calibration.ts`
**Status:** Fixed

**Symptom.** The calibration — the line that tells the model whether its
quests were too hard or too easy — was averaged over every day the world
kept. The world keeps ninety days. A user whose ability changed carried a
verdict written mostly from months ago: the average said the quests were too
hard while the last fortnight said the opposite, and the model had no way of
telling which one to trust.

**Root cause.** The scoring took every digest that had quests in it. The
window was never defined; the history limit was doing the job by accident.

**Fix.** The verdict is written from the last fourteen days. The old evidence
is still in the world; it is just not the news.

**Verification.** `tests/calibration.test.ts` — a month of failing days and a
fortnight of holding the target score the fortnight; a history that is all old
still scores the last fourteen days.

---

## B-273 — A shard item could be priced at zero, and a free exchange is a free pull

**File:** `src/engine/market.ts`, `src/engine/validator.ts`, `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The market sold whatever the model wrote, and the price bounds
were not applied to shards. A shard item could be priced at zero. The prompt
even showed `"price": 0` in the shape it taught. A shard exchange at zero is
a guaranteed rare-or-better collectible for nothing, every night the stock
was restocked, and the shards — the sink for duplicates — stopped being a
sink.

**Root cause.** The validator and the price check both carried an exemption
for shards:

```js
if (item.price < PRICE_BOUNDS.min && item.currency !== 'shards') {
```

Shards are rarer than gold, so they were left out of the range. The
exemption was meant to leave room for a cheaper price, and it left room for a
free one.

**Fix.** Every currency obeys the same range. A shard item costs between the
floor and the ceiling of its own currency, and the prompt teaches the range
so the model does not write a price the code will refuse. The prompt's shape
shows a price inside the range.

**Verification.** `tests/gates.test.ts` — a free shard item is refused and
the shards stay in the purse; a shard item inside the bounds is bought.
`tests/validator.test.ts` — the validator rejects a free shard item.

---

## B-274 — The background worker left a day of a two-day plan unwritten

**File:** `src/services/scheduler.ts`, `src/engine/planBook.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The user asked for two-day plans. The model answered with one
day, and the app filled the gap — but the night written in the background did
not. The worker only fell back to the starter plan when the model answered
with nothing at all, so one day of a two-day request left the second day with
no plan: the world went dark for a night, with no message.

**Root cause.** The two paths had drifted. The store filled the gaps after
the pass-18 fix; the worker had its own copy of the rule, and the copy was
the old one.

**Fix.** One function does it for both: `plansForWindow` takes the plans the
model wrote, the days the request asked for and the profile, and returns a
plan for every day of the window. The store and the worker both use it, so
the night written in the background is the night the app would have written.

**Verification.** `tests/planBook.test.ts` — the window is filled in, and
the model's own plan is kept. `tests/scheduler.test.ts` — a two-day request
that the model answered with one day leaves both days in the book.

---

## B-275 — The deadline covered the headers but not the body of the answer

**File:** `src/ai/client.ts`
**Status:** Fixed

**Symptom.** The planning call had a ninety-second deadline, and the call
could still hang forever. A provider that answered with the headers and then
went quiet held the request open: the timeout was cleared as soon as the
headers arrived, and the body was read outside the deadline.

**Root cause.** The deadline was tied to the fetch itself:

```js
try {
  response = await fetch(...);
} finally {
  clearTimeout(timer);
}
```

`fetch` resolves when the headers arrive. The body is a stream that is read
afterwards, and the timer that was supposed to end the call was already gone.

**Fix.** The body is read inside the deadline. The abort signal ends the body
read as well, so the call is given up on at ninety seconds whatever the
provider is doing.

**Verification.** `tests/provider.test.ts` — a provider that sends the headers
and then stalls is given up on, and the answer says the planner did not
answer in time. The test hangs without the fix.

---

## B-276 — The market sold the same item again after it had been bought

**File:** `src/engine/world.ts`, `src/engine/types.ts`, `app/market.tsx`
**Status:** Fixed

**Symptom.** The user bought the xp boost. The boost ran for an hour. They
bought the boost again — the shelf still had it on it — and the second
purchase replaced the first one: the remaining time of the first boost was
gone, and the coins for it were gone with it.

Nothing in the market said an item could only be bought once. The shelf was a
catalogue, and the catalogue sold the same thing as often as the user could
pay for it.

**Root cause.** The stock had no sold state. `buyMarketItem` looked the item
up, took the coins and applied the effect. Nothing recorded that the item had
been bought, so the second purchase found the same item and bought it again.

The effect that was overwritten was the clearest symptom. An xp boost writes
one boost into the world:

```js
boost: { multiplier: ..., until: now + item.effect.minutes * 60_000 },
```

A second boost overwrote the first one's `until`, so the hours the user had
already paid for simply stopped counting.

**Fix.** The shelf is a shelf, not a catalogue. A bought item is marked
`sold`, the market screen does not show it, and a second purchase of the same
item is refused before the coins are taken. The mark lives on the item, in
the world, and it survives a mid-day rewrite of the day: `mergeShelf` carries
the sold mark over by id, so a rewrite cannot put a paid-for item back on the
shelf.

A second xp boost now adds its minutes to the running one instead of
replacing it. The first boost had an hour left; after the second it has two.
The coins are never taken for a boost the user cannot feel.

**Verification.** `tests/world.test.ts` — the second purchase of the same
item is refused and the coins stay in the purse; a bought item is still sold
after the day is rewritten; a second boost adds its minutes.

---

## B-277 — A cooldown lift could be bought when nothing was cooling down

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The user bought a cooldown lift. Nothing was on cooldown, so the
lift had nothing to lift. The coins were spent and nothing in the world
changed. The market screen then said "The cooldown is lifted." about a
cooldown that had never existed.

**Root cause.** The readiness check lumped the two items together:

```js
case 'xp-boost':
case 'cooldown-lift':
  // Both write into the world itself, so there is nothing to look up.
  return { ok: true };
```

An xp boost writes into the world, so there is nothing to look up. A cooldown
lift writes into the world too — but only if there is a cooldown in it to
lift. The check never looked.

**Fix.** The lift is ready only when an interrupt is actually cooling down.
Otherwise the purchase is refused with "Nothing is cooling down right now."
and the item stays on the shelf, where it is worth something later.

The reason the code already had — "the coins are only spent when there is
something to hand over" — was true for every other item and false for this
one.

**Verification.** `tests/world.test.ts` — a lift with nothing to lift is
refused and the coins stay in the purse.

---

## B-278 — The shard exchange could hand over a common

**File:** `src/engine/gates.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The shard exchange promised "one rare or better collectible" on
the screen and in the item's own description. The Gate pool held nothing but
commons, so the exchange handed one over. The shards — the sink for
duplicates — were spent on a common, which is the opposite of what a sink is
for.

**Root cause.** Two places made the same wrong assumption. The market only
asked whether the pool was empty:

```js
if (state.gatePool.length === 0) return { ok: false, error: '...' };
```

and the exchange itself fell back to the whole pool when the pool held
nothing rich:

```js
const usable = rich.length > 0 ? rich : pool;
```

A fallback that breaks the promise is not a fallback.

**Fix.** `poolHasRareOrBetter` answers the question the promise asks. The
market refuses the exchange when the Gate holds nothing rare, and the
exchange itself gives nothing rather than giving a common. The shards stay
in the purse.

**Verification.** `tests/gates.test.ts` — a pool of commons gives nothing
through the exchange. `tests/world.test.ts` — the purchase is refused and the
shards stay.

---

## B-279 — The Gate mixed every rarity below the drawn one when it fell back

**File:** `src/engine/gates.ts`
**Status:** Fixed

**Symptom.** The Gate drew a legendary — one percent of the pulls — and paid
out a common most of the time. The odds on the screen said one percent, and
the reveal said "common". The number the user was shown was not the number
the user got.

**Root cause.** The fallback took every rarity at or below the drawn one and
picked from the lot:

```js
const usable = candidates.length > 0
  ? candidates
  : pool.filter((item) => RARITY_ORDER.indexOf(item.rarity) <= drawnIndex);
```

The doc comment above it said the pull "falls back to the richest rarity
that is at or below it". The code fell back to a bag of everything below it.
Against a pool of six commons and two epics, a legendary draw paid a common
three times out of four.

**Fix.** The fallback is the richest rarity the pool holds at or below the
drawn one, and only the items of that rarity are in the bag. The legendary
draw against that pool pays an epic, every time.

**Verification.** `tests/gates.test.ts` — a legendary draw against a pool of
a common and an epic pays the epic. The old code paid the common.

---

## B-280 — The night was measured to the hour, so a window could run an hour late

**File:** `src/engine/timers.ts`
**Status:** Fixed

**Symptom.** A quest was accepted at half past midnight with an hour to do
it. The window is supposed to pause during the quiet hours, so the hour was
to be spent after the morning started. The quest expired at half past eight
instead of eight — half an hour more than it was promised.

The same arithmetic was wrong everywhere it was used. A span that started at
half past ten in the evening and ran to half past eleven counted the whole
hour, even though the half hour after eleven was the night.

**Root cause.** The quiet hours were tested against the hour the walk
happened to be in, not against the span:

```js
if (!isQuietTime(new Date(cursor), quiet)) {
  const minutesInHour = Math.min(remaining, 60 - (new Date(cursor).getMinutes() % 60));
  ...
} else {
  cursor += HOUR_MS;
}
```

The walk moved in hour-long steps and asked one question at the start of each
step. A step that began at half past midnight was quiet, and the step that
ended it began at half past seven — so the quiet hours ended at 07:30
instead of 07:00. The error was up to an hour, and it was always in the same
direction: the night was longer and the windows were longer.

**Fix.** The quiet hours are measured against the span. `quietOverlapMs`
walks the span day by day and measures every window against it exactly, and
`awakeIntervals` gives back the parts of the span that are awake. A window
that starts inside the night is walked through the awake parts only, so the
quest gets the minutes it was promised and not one minute more.

**Verification.** `tests/timers.test.ts` — the night is measured to the
minute and not to the hour; a window that starts inside the night expires at
the hour the morning starts.

---

## B-281 — The time left on a quest was the wall time and not the awake time

**File:** `src/engine/timers.ts`, `app/quest.tsx`, `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The user accepted a quest with an hour to do it, at half past
ten in the evening. At three in the morning the Space said "two hundred and
ninety minutes left", and the quest screen showed a ring with almost nothing
on it and a clock counting down to seven in the morning.

The quest had one hour. The night had eaten the rest. The app said the user
had five hours, which was true of the wall clock and false of the work.

**Root cause.** The timer knew the window pauses during the quiet hours — the
expiry was computed with the pause — but the countdown did not:

```js
export function remainingMinutes(runtime: QuestRuntime, now: number): number {
  if (!runtime.expiresAt) return 0;
  const remainingMs = runtime.expiresAt - now;
  ...
  return Math.ceil(remainingMs / MINUTE_MS);
}
```

The wall time to the expiry was the time left, and the ring was a fraction of
the wall time between the acceptance and the expiry — so it filled slowly
through the night, while the user was asleep.

**Fix.** The countdown and the ring are measured in awake time for a
"start-within" quest, the same way the expiry is. At three in the morning the
Space says "sixty minutes left" and the ring is where it was when the user
went to sleep. A "finish-by" quest is a clock moment and does not pause, so
it keeps the wall time.

**Verification.** `tests/timers.test.ts` — the time left at three in the
morning is the hour the quest was promised, and the ring measures the same
window.

---

## B-282 — The day opened with every question card in a row

**File:** `app/index.tsx`
**Status:** Fixed

**Symptom.** The user opened the app in the morning and was handed one
question sheet, then the next one on top of it, then the next one on top of
that. The model had written three cards for the day, and the app asked all
three before the user could look at the day.

plan.md 7.4 asks for the cards to work "the way a chat assistant shows live
UI". Three sheets in a row is a form with a different name.

**Root cause.** The queue was correct — the cards were queued in order — but
nothing stopped the Space from asking the next one the moment the last was
answered:

```js
if (presentedRef.current === queuedQuestion) return;
presentedRef.current = queuedQuestion;
router.push({ pathname: '/question', params: { cardId: queuedQuestion } });
```

The guard stopped the same card being asked twice. It said nothing about the
next card, and the queue changed as soon as the answer was filed.

**Fix.** One card is asked per visit to the Space. The rest of the queue
waits for the next visit, so a card arrives when the user is there for it
rather than in a stack at the day's opening.

**Verification.** `npx tsc --noEmit`; the Space asks one card at a time and
waits for the next one.

---

## B-283 — The pill kept saying "Keep holding" after a pull that gave nothing

**File:** `app/gate.tsx`
**Status:** Fixed

**Symptom.** The Gate had nothing to give. The line under the pill said so,
and the pill itself still said "Keep holding" — the user was told to keep
holding a button that had already been pressed and had already failed.

**Root cause.** The failure branch of the pull set the message and not the
state:

```js
setFailed(true);
```

The success branch set both. The holding state was left standing until the
user happened to let go.

**Fix.** The pull stops holding whether it succeeds or not. The pill says
what is true.

**Verification.** `npx tsc --noEmit`; the failed pull ends the hold.

---

## B-284 — The drag gestures were rebuilt in the middle of a drag

**File:** `src/components/Ranking.tsx`, `src/components/SliderAnswer.tsx`
**Status:** Fixed

**Symptom.** The ranking answer and the slider answer dropped the row or
stalled the thumb when the value changed. The value changed on every finger
movement, and every change rebuilt the gesture.

**Root cause.** The callbacks that the gesture calls were rebuilt on every
value change, and the gesture was built from them:

```js
const apply = useCallback(
  (raw: number) => {
    const next = clamp(raw);
    if (next !== value) onChange(next);
  },
  [clamp, onChange, value],
);
```

A gesture that is rebuilt in the middle of a drag replaces the native handler
under the finger that is holding it. The value and the callback are now read
through refs, and the callbacks are stable.

**Fix.** The value and the callback live in refs, the callbacks are stable,
and the gesture is built once per row and once per slider. A drag runs on the
handler it started with.

**Verification.** `npx tsc --noEmit`; the callbacks have no dependency on the
value they change.

---

## B-285 — A stored plan was read back exactly as it was written

**File:** `src/state/persistence.ts`, `src/engine/planBook.ts`
**Status:** Fixed

**Symptom.** A day written by an older build of the app crashed the moment it
was opened. The screen showed nothing, and the Space showed a day with no
quests in it. The crash was on the first line that read a field the old plan
did not have:

```js
plan.sealed.filter((event) => event.kind === 'interrupt')
```

**Root cause.** The world is stored as JSON and read back exactly as it was
written. The migration filled in the *world* — a missing pool, a missing
history, a missing budget — but the plans inside it were copied across whole:

```js
plans: world.plans ?? {},
```

Every field a newer version added to a plan was therefore optional in
practice and mandatory in the code: `sealed`, `contingencies`,
`questionCards`, `marketStock`, `wakeTriggers`, `gatePool`, `predictions`.
The day loop reads all of them without a guard.

The same hole was open for the last closed plan, which is a plan too, and for
the stats, which the You screen reads a delta from.

**Fix.** The plan book repairs a plan when it is read back. `migratePlan`
fills in what a newer version added and keeps everything the older version
wrote; `migratePlans` repairs the whole book and keys it by the date the plan
belongs to, because every lookup in the app asks for a date. A plan that
cannot be repaired — no id, no date — is dropped: a day without a date cannot
be opened, and a half-plan is worse than no plan.

The state of a stored plan is taken from the day records when the plan does
not say: a day that was on the stage when the app was closed is still on the
stage after the update, and a plan that was written ahead of its date is still
waiting for it. A plan that is dropped takes the pointer to it with it.

**Verification.** `tests/planBook.test.ts` — a plan written before the sealed
events existed comes back with the fields filled in; a plan that was on the
stage stays on the stage; a plan without an id or a date is dropped; the book
is keyed by the plan's own date.

---

## B-286 — The tally counted back down to zero when the rewards appeared

**File:** `app/complete-day.tsx`
**Status:** Fixed

**Symptom.** The Complete Day ceremony counted up to "2/4", the rewards
appeared — and the tally above them counted back down to "0/0" while the user
read the numbers they had earned.

**Root cause.** The count-up is driven by the phase of the ceremony, and the
tally was only given a target during the tally phase:

```js
const doneCount = useCountUp(phase === 'tally' ? done : 0, 700);
```

The tally phase ends after nine hundred milliseconds and the rewards phase
begins, so the target went back to zero and the number counted down. The
rewards were not affected: their target was already "everything after the
tally".

**Fix.** The tally is latched. Once the ceremony has left the closing beat,
the target is the number of the day, and the number stays where it counted
up to.

**Verification.** `npx tsc --noEmit`; the tally target no longer falls back
to zero after the tally phase.

---

## B-287 — A sealed question card was never checked

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The System opened a sheet with a question on it and nothing to
answer it with. The user could read the prompt and skip, and nothing else.
The card had been written inside a sealed event, so it had never been through
the checks the plan's own cards go through.

**Root cause.** The validator checked the cards of the plan and stopped
there:

```js
for (const card of plan.questionCards) {
  // A choice card needs two options. A slider needs a min below its max.
}
```

A sealed question is a card like any other — it is found by the same lookup
(`findQuestionCard` searches the sealed events too), it is shown on the same
sheet and it is answered the same way. The check simply never reached it.

**Fix.** The card checks live in one place and run over both: the plan's own
cards and the card of every sealed question event. A sealed question with no
card at all is refused too.

**Verification.** `tests/validator.test.ts` — a sealed choice card with no
options is refused, and a sealed question event with no card is refused.

---

## B-288 — A second missed day gave the first rank drop back

**File:** `src/engine/economy.ts`
**Status:** Fixed

**Symptom.** In No Mercy the user missed a day and the rank dropped one step.
They missed another day the next week, and the rank did not move: it was the
same step down as before. No Mercy says a missed day "can drop one rank step"
— every missed day dropped one.

**Root cause.** The penalty re-derived the rank from the level before it
dropped it:

```js
let rank = rankForLevel(level);
if (input.rankStep && rankIndex(rank) > 0) {
  rank = rankAtIndex(rankIndex(rank) - 1);
}
```

The level earns the rank, so the level's rank is where the drop starts. The
first missed day dropped the user from C to D. The second missed day started
from the level again — C — and dropped to D. The first drop was quietly
undone, and a rank drop was worth one missed day no matter how many there
were.

**Fix.** The rank follows the level down and never sits above what the level
earns, and a rank an earlier penalty dropped stays dropped. The rank step
is taken from where the rank is now, so every missed day drops one and the
drop is only given back by levelling up.

**Verification.** `tests/economy.test.ts` — two missed days drop two steps,
and the lowest rank is never dropped below.

---

## B-289 — The search took the number of hits it was given

**File:** `src/memory/tools.ts`
**Status:** Fixed

**Symptom.** A search for "topK = -1" returned nearly the whole memory: every
entry but the last. The number of hits was used twice — once to widen the
candidate list and once to cut it — and a negative number cut from the end of
the list instead of the start.

**Root cause.** The number was passed straight through:

```js
const candidates = index.embedding.searchWithVector(vector, topK * 4, SEARCH_THRESHOLD);
const hits = candidates.filter(...).slice(0, topK);
```

`slice(0, -1)` is every element but the last one. A caller that asked for no
hits got all of them.

**Fix.** The number of hits is a number of hits: it is clamped to between one
and twenty, and a number that is not a whole number is rounded down.

**Verification.** `npx tsc --noEmit`; the limit is clamped before it reaches
the index.

---

## B-290 — The cards were asked once per app session, not once per visit

**File:** `app/index.tsx`
**Status:** Fixed

**Symptom.** The day opened with one question sheet — the fix for the stack
of sheets — and the other two cards the model had written were never asked.
Not on the next visit to the Space, not after a quest, not for the rest of
the day. The plan had three cards and the user saw one.

**Root cause.** The pass that stopped the stack of sheets used a flag that
was set for the lifetime of the screen:

```js
const askedRef = useRef(false);
// ...
if (askedRef.current) return;
askedRef.current = true;
```

The Space stays mounted while the user walks through the app: the question
sheet is pushed on top of it, the quest screen is pushed on top of it, and
the Space underneath never unmounts. The flag was therefore true for the rest
of the session, and the queue behind it never moved.

**Fix.** The cards are asked one at a time, and the next one waits for the
Space to have been in front of the user for a while. The first card of the
visit is asked at once; the rest arrive after the Space has been sitting
there for forty-five seconds with no quest running. A card is never pushed
over another screen: the Space has to be the focused one.

The card that is already presented is still never presented again, so a
skipped card is not asked twice and a card answered on another screen does
not come back.

**Verification.** `npx tsc --noEmit`; the queue is drained one card at a
time, and the wait is a dwell rather than a flag.

---

## B-291 — The awakening asked for a first plan the answer does not carry

**File:** `src/ai/prompts/tasks.ts`, `src/ai/awakening.ts`
**Status:** Fixed

**Symptom.** The Awakening asked the model to write "their first profile,
their first stats, their first needs map and their first plan". The answer
has no plan in it: the schema does not carry one, the shape is stripped, and
the plan is written by the planner on the profile the awakening returns. The
model was asked for a thing it could not deliver, and a plan-shaped key in
the answer was thrown away.

The file that made the call also said the model "reads the letter and the
answers" — and no answers were passed to it. The answers belong to the
question cards, and the cards are written by a plan, and a plan is written
after the profile is read.

**Root cause.** The prompt and the comment had drifted from the code: the
prompt was written when the Awakening wrote the first plan as well, and the
comment was never corrected when the two calls were split.

**Fix.** The prompt asks for the profile, the stats and the needs map, and
says plainly that the first plan is written by the planner on the profile it
returns. The comment says what the model actually reads: the letter, the
goals, the baseline, the schedule and what has failed before.

**Verification.** `npx tsc --noEmit`; the prompt and the call agree with the
schema and with each other.

---

## B-292 — The Core was announced as a button on every screen but the Space

**File:** `src/components/core/Core.tsx`
**Status:** Fixed

**Symptom.** On the You screen, the Gate, the quest, the interrupt, the
Awakening, the Complete Day ceremony and the plan reveal, the Core was read
out by a screen reader as a button. It was not one. Pressing it did nothing
except a small haptic and a squash. The only screen where the Core really is
the primary action is the Space.

**Root cause.** The Core was always a `Pressable` with
`accessibilityRole="button"`, whether or not it had anything to do:

```tsx
<Pressable
  accessibilityRole="button"
  accessibilityLabel={accessibilityLabel}
  onPress={onPress}
  ...
```

`onPress` is optional, so the component had one shape for both cases. The
press feedback and the haptic lived in the same wrapper, so a decorative
element answered a touch with a buzz.

**Fix.** The Core has two shapes. With an action it is a button: the press
scale, the haptic and the long press are all there. Without one it is a
picture of the System: it announces itself with its label, it does not
answer a press and it does not pretend to be pressable.

The label is kept on both, so the rank on You and the state of the quest are
still read out — they are facts, not actions.

**Verification.** `npx tsc --noEmit`; the button role and the press wrapper
exist only where there is an action to take.

---

## B-293 — The reason for a mid-day rewrite was thrown away

**File:** `src/state/store.tsx`, `src/ai/planner.ts`, `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The user set the override "sick" in the middle of a day. The
System woke the model and asked it to rewrite the rest of the day — without
saying that the user was ill. The model saw a day that was already running
and was asked to "write only the part that is left", with no reason at all.

**Root cause.** The reason was carried all the way to the store and then
dropped on the floor:

```js
const requestReplan = async (date: string, reason: string): Promise<void> => {
  // ...
  const result = await planNextDay({
    // ...
    rewrite: true,
    // no reason anywhere
  });
  // ...
  void reason;
};
```

`void reason;` is the shape of an argument that was never used. The prompt
had a place for it — "The day changed. Rewrite the rest of {date}" — and no
way to fill it.

**Fix.** The reason travels with the call. The planner carries it, and the
prompt says it twice: in the heading ("The day changed because the user is
sick") and in the context ("The day changed because: ..."). The reasons are
written by code — an override, a trigger from the plan, a request from the
user — so they are short and they are true.

**Verification.** `tests/planner.test.ts` — a rewrite carries its reason into
the prompt the model reads.

---

## B-294 — The ranking answer was filed without its places

**File:** `app/question.tsx`, `src/engine/questions.ts`
**Status:** Fixed

**Symptom.** A ranking card asked the user to put four things in order. The
answer was filed as a list of ids. The memory line and the planner read
"Focus, Sleep, Run, Read" — the order, but not the places. The places were
never written, even though the code that reads an answer had a whole branch
for them, and the comment above it said what a ranking is.

**Root cause.** The card's answer type allows a record of ids and their
places, and `answerLabel` reads it:

```js
// A ranking is a record of ids and their places.
return Object.entries(answer)
  .map(([id, place]) => `${place}. ${option ? option.label : id}`)
  .join(', ');
```

The screen never produced one. It filed the ordered array:

```tsx
<Pressable onPress={() => answer(rankingOrder)} ...>
```

so the record branch was dead code and the "places" only ever existed as the
position in an array.

**Fix.** The screen files the record it always meant to file: each option id
with its place. The memory line now reads "1. Focus, 2. Sleep, 3. Run,
4. Read", which is what the user did and what the planner can use.

**Verification.** `npx tsc --noEmit`; `tests/questions.test.ts` already
covers the reading of a ranking record.

---

## B-295 — The fields had no name for a screen reader

**File:** `src/components/Forms.tsx`
**Status:** Fixed

**Symptom.** Every field in the app was announced by its contents and
nothing else. "Endpoint", "API key", "Your answer", the letter — a screen
reader user was told that there was an editable text field, and not what it
was for.

**Root cause.** The label was drawn, not connected:

```tsx
<Animated.View style={[styles.inputLabel, animatedLabel]}>
  <Text variant="caption">{label}</Text>
</Animated.View>
<TextInput {...rest} ... />
```

A `Text` next to a `TextInput` is not a label for it. The floating label is
a picture of a label, and the field itself had no accessible name.

**Fix.** The field carries the name, and the floating label is hidden from
the accessibility tree so the name is read once and not twice. A caller that
gives the field its own name keeps it.

**Verification.** `npx tsc --noEmit`; the field has a name and the label is
not read a second time.

---

## B-296 — A limit of zero asked for every answer

**File:** `src/engine/questions.ts`
**Status:** Fixed

**Symptom.** Asking for zero answers returned every answer the user had ever
given.

**Root cause.** The limit was passed straight to a slice:

```js
const answers = state.questionAnswers.slice(-limit);
```

`slice(-0)` is `slice(0)`, which is the whole list. A limit of zero — and a
limit of any negative number — asked for everything.

**Fix.** The limit is a number of answers: it is rounded down, it cannot be
negative, and zero answers is no answers. The check happens before the
slice.

**Verification.** `tests/questions.test.ts` — a limit of zero and a limit of
minus three both return nothing.

---

## B-297 — A call that was already cancelled was still made

**File:** `src/ai/client.ts`
**Status:** Fixed

**Symptom.** A planning call whose signal had already been aborted still went
out to the provider. The model was asked for a day the user had already
cancelled.

**Root cause.** The abort was only wired as a listener:

```js
const forwardAbort = () => controller.abort();
signal?.addEventListener('abort', forwardAbort);
```

A signal that was aborted before the listener was attached never fires
again, so a call that started already cancelled went out anyway.

**Fix.** The signal is read as well as listened to: a call that was
cancelled before it started does not start.

**Verification.** `tests/provider.test.ts` — a call with an already-aborted
signal never reaches a provider that would have answered.

---

## B-298 — The moment called the callback it was given when it opened

**File:** `src/components/Moment.tsx`
**Status:** Fixed

**Symptom.** The moment was a component contract that did not hold: it called
the `onDone` it was given when it opened, not the one it was given when it
ended. A caller whose callback depended on what had happened in the meantime
acted on stale values, and a caller whose callback changed identity while
the moment was open was called with the old one.

**Root cause.** The effect that runs the moment read the callbacks from its
own closure, and the effect was not rebuilt when they changed:

```js
useEffect(() => {
  // ...
  const doneTimer = setTimeout(() => {
    setPhase('done');
    onDone?.();          // the callback from the render that opened it
  }, timing.anticipation + timing.burst + timing.settle);
  return () => { clearTimeout(doneTimer); ... };
}, [visible, importance]);
```

The same effect also left the timers running after a skip: the skip called
`onDone` at once, and the timer that was still waiting called it again a
second later. Every caller in the app happens to hide the moment when it
ends, which cancelled the timer — so the second call never landed. It was
one re-render away from landing.

**Fix.** The callbacks are read through refs, so the moment always ends with
the caller's latest ones. The timers are held so a skip can take them back:
a skip ends the moment once, and the caller is told once.

**Verification.** `npx tsc --noEmit`; the moment calls the callback it was
given when it ended, and a skip ends it exactly once.

---

## B-299 — A broken memory file cost the user the whole world

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** One memory file that could not be parsed took the user's whole
history with it. The app started as if it had never been opened: no levels,
no days, no plans, no money. The world was in the other file and it was
readable the whole time.

**Root cause.** The two files were read inside one `try`, and one failure
took both down:

```js
try {
  const world = JSON.parse(worldRaw) as WorldState;
  const memory = memoryRaw ? (JSON.parse(memoryRaw) as MemoryFile[]) : createMemoryFiles(Date.now());
  return { world: migrate(world), memory: migrateMemory(memory) };
} catch {
  return null;
}
```

`loadWorld` returning `null` means "there is no world": the app starts fresh
and the next save overwrites what was there. A memory that was not even a
list of files did the same thing — `migrateMemory` expects a list, and
anything else threw.

**Fix.** The world and the memory are read on their own. A world that cannot
be read still starts the app fresh; a memory that cannot be read is seeded
again and the world comes back whole. The days, the levels, the plans and
the money live in the world, and one broken note file does not take them
with it.

**Verification.** `tests/persistence.test.ts` — a broken memory and a memory
that is not a list both leave the world readable; a broken world still
starts fresh.

---

## B-300 — The quest completion sounded twice

**File:** `app/quest.tsx`
**Status:** Fixed

**Symptom.** Finishing a quest played a success notification twice: once
from the screen and once from the moment that celebrated it. Two success
notifications in a row read as a stutter, not a reward.

**Root cause.** The screen called `haptics.notification('success')` right
after `actions.completeQuest(...)` and then opened the `Moment`, which plays
its own haptic on the burst beat. The moment owns the haptic of the event;
the screen doubled it.

**Fix.** The screen no longer plays a haptic of its own for a completion or
a partial. The moment owns the sound of the event: a plain success for a
quest done, and a heavy impact followed by a success for a rank up or a
cleared boss.

**Verification.** `npx tsc --noEmit`; docs/design.md 9 has one line per
event, and every event now has one player.

---

## B-301 — The dodge sounded twice

**File:** `app/quest.tsx`
**Status:** Fixed

**Symptom.** Putting a quest down played a warning notification twice: once
from the button and once from the "Dodged." moment.

**Root cause.** The same shape as the completion. `handleDecline` played
`haptics.notification('warning')` and the moment that followed played the
same warning on its burst beat.

**Fix.** The button does not sound. The moment owns the warning and plays
it once.

**Verification.** `npx tsc --noEmit`; the dodge has one sound, and it comes
from the moment.

---

## B-302 — The Gate reveal was a plain success

**File:** `app/gate.tsx`, `src/components/Moment.tsx`, `src/services/haptics.ts`
**Status:** Fixed

**Symptom.** A rare pull from the Gate felt the same as an ordinary quest
complete: one success notification. The Gate is the biggest moment in the
app and it was among the quietest.

**Root cause.** The reveal passed `haptic="success"` to the moment.
docs/design.md 9 gives "rare or better reveal" a heavy impact followed by a
success, and the moment had no way to say that.

**Fix.** `haptics.heavySuccess()` was added: a heavy impact, then the
success 140ms later, so the big moment has a beat of its own before it is
named. The moment takes a `heavy-success` haptic, and the Gate uses it for
every pull that is rare or better. A common pull says nothing, which is
what the table says about it.

**Verification.** `npx tsc --noEmit`; the reveal follows the table, and the
heavy beat is one call that cannot drift out of step with the moment.

---

## B-303 — The Gate hold did not tick

**File:** `app/gate.tsx`
**Status:** Fixed

**Symptom.** Holding the Gate gave one light impact at the start and then
silence for the whole second. The wait was invisible to the hand.

**Root cause.** The hold started a timer but no haptic interval.
docs/design.md 15.8 says "the hold haptic ticks": the build has to be felt,
not only watched.

**Fix.** The hold starts a selection tick every 160ms while it is held.

**Verification.** `npx tsc --noEmit`; the tick is cleared with the rest of
the hold, so it cannot outlive the build.

---

## B-304 — The reveal beat did not scale with rarity

**File:** `app/gate.tsx`
**Status:** Fixed

**Symptom.** A common pull and a legendary pull got the same beat: the same
anticipation, the same burst.

**Root cause.** The moment was always opened with `importance="large"`.
docs/design.md 8.5 says a moment scales with importance, and 15.8 says rarer
pulls get longer anticipation and bigger bursts.

**Fix.** The importance follows the rarity: a common pull is a small beat, a
rare one is medium, and an epic or legendary one is the full beat.

**Verification.** `npx tsc --noEmit`; the beat and the pull now say the same
thing.

---

## B-305 — A rank up was not told apart from an ordinary completion

**File:** `app/quest.tsx`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** Levelling up played the same beat as finishing any other quest.
The rank is the thing the user is playing for, and the moment did not know
it had moved.

**Root cause.** The screen had no way of knowing: `actions.completeQuest`
returned nothing, and the rank lives in the state, not in the action.

**Fix.** The action answers with a `QuestOutcome` — the rank the user is on
and whether it moved. The screen escalates the moment to a medium beat with
the heavy success when the rank moved.

**Verification.** `npx tsc --noEmit`; the escalation has a source of truth
(the action's answer) instead of a guess.

---

## B-306 — The rank was read from a render that could be behind

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The answer to "did the rank move?" could be a render behind the
world: a completion that moved the rank in the same tick was not seen by the
screen that asked.

**Root cause.** The world moves on the store's synchronous mirror
(`stateRef`), and a `setState` updater may run later, or twice. A value
captured from an updater is not dependable, and the screen's own render was
no better.

**Fix.** The action reads the live mirror, applies the completion to it, and
answers with the difference between the two ranks. The world it writes is
the world it measured.

**Verification.** `npx tsc --noEmit`; the answer and the new state come from
the same computation.

---

## B-307 — A cleared boss was not felt as a cleared boss

**File:** `app/quest.tsx`, `src/domain/selectors.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** Clearing the last floor of a dungeon — the boss — played the
same beat as any other floor, unless the plan happened to flag the quest as
the boss.

**Root cause.** The screen read `quest.isBoss`, a flag the plan writes. The
engine does not use that flag to decide the boss: `bossFloorId` takes the
flagged floor when there is one and the last floor of the chain when there
is not. A plan that flagged no boss had a boss in the engine and no boss on
the screen.

**Fix.** `bossFloorId` is exported and the new selector `isBossQuest(plan,
quest)` asks the engine. The screen uses it, so the celebration for a
cleared boss is the same celebration the engine's clear produced.

**Verification.** `tests/selectors.test.ts` — the flagged floor is the boss,
the last floor is the boss when no floor is flagged, and a quest outside a
dungeon is not a boss.

---

## B-308 — The hold ticks kept running under the reveal

**File:** `app/gate.tsx`
**Status:** Fixed

**Symptom.** After the Gate opened, the ticking continued under the reveal
moment: a buzz every 160ms on top of the moment's own beat, until the
finger was lifted.

**Root cause.** The hold's timeout cleared the open timer but not the tick
interval. The interval was only cleared when the finger came up
(`onPressOut` → `cancelHold`), so a user who kept holding through the
reveal heard the build ticking over the payoff.

**Fix.** The tick stops when the hold completes, whatever the finger is
still doing.

**Verification.** `npx tsc --noEmit`; the tick and the timer are cleared
together.

---

## B-309 — The assistive Gate activation had no press feedback

**File:** `app/gate.tsx`
**Status:** Fixed

**Symptom.** A screen reader user who activated the Gate got the pull and
the reveal, but no press feedback at all: the hold's light impact belongs
to the touch path, and the assistive path had none.

**Root cause.** The press impact lived in `startHold`, which only a touch
reaches. The assistive path called `open()` directly.

**Fix.** The assistive activation plays the light impact a button press
gets (docs/design.md 9), and the medium impact that marks a completed hold
stays on the hold path, so nothing sounds twice.

**Verification.** `npx tsc --noEmit`; both ways in give the same pull, and
each haptic belongs to one of them.

---

## B-310 — The interrupt screen warned about an interrupt that was already answered

**File:** `app/interrupt.tsx`
**Status:** Fixed

**Symptom.** Opening the interrupt screen for an interrupt that had already
been accepted or declined played a warning notification, as if something had
just arrived.

**Root cause.** The warning was played on mount, with no check of the
interrupt's state. The route can be opened from a notification after the
interrupt was answered in the overlay or on another screen.

**Fix.** The warning plays only when the interrupt is waiting for an answer
(`state === 'shown'`). An answered interrupt opens as a page, not as an
arrival.

**Verification.** `npx tsc --noEmit`; the arrival sounds once, and only
when there is something to answer.

---

## B-311 — A rank drop was reported as a rank up

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The outcome said the rank moved, and the screen called that a
rank up — the heavy success — even when the rank had dropped.

**Root cause.** The outcome compared the two ranks for inequality. A drop is
a change too, and a change that was felt as a success would be a lie about
what the day did.

**Fix.** The outcome compares the rank index, so only a rank that moved
higher is a rank up. A loss is never felt as a success.

**Verification.** `npx tsc --noEmit`; the heavy beat is reserved for a rank
that went up.

---

## B-312 — A rest-day pass wrote a state the machine does not allow

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** Buying a rest-day pass turned every unfinished quest of that
day into a dodge. A quest whose clock had already run out, or one that had
been rerolled away, was rewritten as "declined" — a state the quest machine
does not allow anything to become.

**Root cause.** The withdrawal wrote the state directly instead of asking
the machine:

```js
for (const quest of planQuests(plan)) {
  if (settled.has(quest.id)) continue;
  const runtime = questRuntimes[quest.id];
  if (!runtime) continue;
  questRuntimes[quest.id] = { ...runtime, state: 'declined' };
}
```

`QUEST_TRANSITIONS` says an expired quest and a rerolled quest are finished
states with nowhere to go. plan.md 14.2 says code owns the states and that
an illegal transition is reported, never silently applied — and this path
applied one silently.

**Fix.** The withdrawal goes through `transitionQuest`, like every other
move in the engine. A quest that is already finished stays finished: the
rest day does not need it to be a dodge, and the machine does not allow it.

**Verification.** `tests/world.test.ts` — a rest day withdraws the
unfinished quests, and an expired quest stays expired.

---

## B-313 — The activity label was read from every day, not the day it closes

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A day the user opened and did nothing in was sometimes not
labelled as such, because another day in the world had a quest in it.

**Root cause.** The label was computed from every runtime the world held:

```js
const label = dayLabel(Object.values(runtimes), day);
```

The world keeps the runtimes of every day that is still open. A quest left
running on an older day made this day look as if the user had done something
in it, and the label that exists to stop the planner from reading a quiet
day as evidence of ability was lost.

**Fix.** The label is read from this day's quests only. The day being
closed is the day whose activity is being described.

**Verification.** `tests/world.test.ts` — a day with a running quest on
another day is still labelled "opened, no activity".

---

## B-314 — The boss floor was decided in two places

**File:** `app/today.tsx`, `app/quest.tsx`, `src/engine/world.ts`, `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The biggest floor on the Today screen and the biggest moment
when it was cleared could disagree with the engine. A plan that flagged no
boss had a boss in the engine (the last floor of the chain) and no boss on
the screen.

**Root cause.** The engine had the rule in `bossFloorId`: the flagged floor,
or the last one. The screens had their own copy of it, and the quest screen
read a third thing — the `isBoss` flag on the quest, which is a field the
plan writes and may leave empty.

**Fix.** `bossFloorId` is exported, the new selector `isBossQuest(plan,
quest)` asks the engine, and both screens use it. One rule, one place: the
floor the engine will clear the chain on is the floor the screen calls the
boss.

**Verification.** `tests/selectors.test.ts` — the flagged floor is the boss,
the last floor is the boss when no floor is flagged, and a quest outside a
dungeon is not.

---

## B-315 — The mood the user tapped never reached the planner's tags

**File:** `src/ai/planner.ts`, `app/complete-day.tsx`
**Status:** Fixed

**Symptom.** The user closed the day and tapped "flat". The word went into
the digest, but the on-device tags the planner reads said nothing about it.
The one signal the user gave on purpose was the one signal the code never
read.

**Root cause.** The tagger ran over the written note, the day label and the
focus. The mood was not in that text, and the mood chips are a closed set
of four words that no pattern matches:

```js
const freeText = [digest?.debrief?.note, digest?.label, digest?.focus]
  .filter(...)
  .join(' ');
const tags = tagFreeText(freeText);
```

**Fix.** The mood is a controlled vocabulary, so it is mapped rather than
guessed at: sharp and good are a positive mood, flat and heavy are low
energy. A pattern would have read "sharp pain" as a good mood, which is why
the mapping is written down.

**Verification.** `tests/planner.test.ts` — every chip carries a tag, an
unknown word carries none, and a tapped mood reaches the next night's tags.

---

## B-316 — The reroll did not say which quest it would swap

**File:** `app/market.tsx`
**Status:** Fixed

**Symptom.** The Market sold a quest reroll and the sheet said it would
swap "one open quest" for its two-minute version. The user was spending
money on a change to a quest they could not name.

**Root cause.** The effect line was written from the item's type alone. The
effect carries the quest id, and the plan on the stage holds the quest's
title, but neither was read.

**Fix.** The sheet names the quest the reroll will replace, when the quest
is on the stage. When it is not — the item is stale and the purchase will
be refused — the line stays general, because there is nothing to name.



---

## B-317 — CI ran a weaker type check than the project's own standard

**File:** `package.json`, `.github/workflows/android-apk.yml`
**Status:** Fixed

**Symptom.** The workflow's `checks` job ran `npm run typecheck`, and that
script was `tsc --noEmit`. Every verification run during the audit used the
stricter `tsc --noEmit --noUnusedLocals --noUnusedParameters`. A change
with an unused local or an unused parameter passed CI and only failed on
the machine that made it.

**Root cause.** The script was written before the audit raised the bar, and
the workflow calls the script rather than the compiler, so the two places
drifted apart without either noticing.

**Fix.** The script carries the strict flags now. `npm run typecheck` and
the CI job are the same command, and the local and the remote answer to
the same question.

**Verification.** `npm run typecheck` is clean; the workflow's type-check
step calls that script and nothing else.

---

## B-318 — The workflow ran on Node 20, which Expo SDK 58 does not support

**File:** `.github/workflows/android-apk.yml`
**Status:** Fixed

**Symptom.** Both jobs pinned `node-version: 20`. The SDK this app is
built on declares `engines: { node: "^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0" }`,
so Node 20 was outside the supported range on every run: `npm ci` warned
about an unsupported engine, and `expo prebuild` was running on a runtime
the SDK does not claim to support.

**Root cause.** The workflow pinned Node 20 when the project was first
scaffolded and was never re-read against the SDK's own `engines` field
after the SDK moved.

**Fix.** Node 22 — the lowest supported line, and the one that keeps the
lockfile and the tooling on a supported runtime. The reason is recorded in
a comment above the step so the next reader does not "fix" it back to 20.
The change was made in the user's commit `c087e4b`; this pass verified it
against the installed package and kept it.

**Verification.** Read from `node_modules/expo/package.json`; `npm ci
--dry-run` reports the lock is consistent and installs nothing.

---

## B-319 — Every push built both APKs whether anyone wanted one or not

**File:** `.github/workflows/android-apk.yml`
**Status:** Fixed

**Symptom.** A push to `main` and every pull request ran the whole
pipeline: the checks, then `assembleDebug`, then `assembleRelease`. A
runner was spent per push, and both APKs were built even when the only
thing wanted was one of them.

**Root cause.** The trigger was written for a pipeline that was always
green. The project has since moved to "build when I ask", and the trigger
was never changed to match.

**Fix.** The trigger is `workflow_dispatch` only. It takes a `target`
input — `debug`, `release` or `both`, `debug` by default — and the build
and upload steps are gated on it, so fixing the Kotlin costs one debug
build instead of a debug and a release build. The `checks` job still runs
on every dispatch, so nothing reaches Gradle with a type error or a
failing engine test.

**Verification.** The workflow parses; the trigger is `workflow_dispatch`
with the input, and the four build/upload steps carry the matching
conditions.

---

## B-320 — A failed Kotlin compile left no readable reason outside a sign-in

**File:** `.github/workflows/android-apk.yml`, `.github/scripts/report-gradle-errors.sh`
**Status:** Fixed

**Symptom.** The Gradle output was written to `build-debug.log` and
uploaded as the `build-logs` artifact. GitHub hides both the raw job log
and the artifact download behind a signed-in account, so from outside the
account a failed build said only `Process completed with exit code 1`.
The Kotlin has never compiled, and the first compiler is CI.

**Root cause.** The workflow put the errors into the job log, which is the
one channel GitHub does not publish. It never used the two channels it
does publish: the job annotations and the job summary.

**Fix.** `.github/scripts/report-gradle-errors.sh` pulls the Kotlin and
Gradle errors out of the log, and the build step copies them into `::error::`
annotations and into `$GITHUB_STEP_SUMMARY`. Both are visible on a public
repository without an account. The script is shared by the debug and the
release build so the two cannot drift.

**Verification.** The script was run against a realistic Gradle log and
printed exactly the compiler lines — the `e:` lines, `FAILURE:` and
`What went wrong` — and nothing else.

---

## B-321 — Publishing the log to a branch would have given the build write access to the repository

**File:** `.github/workflows/android-apk.yml`
**Status:** Fixed

**Symptom.** The planned third channel was a `ci-logs` branch: the build
would push `build-debug.log` there with `GITHUB_TOKEN`, so the log could
be read from `raw.githubusercontent.com` with no API quota and no login.
That needs `permissions: contents: write` — a token that can also push
commits to `main`.

**Root cause.** The log was the goal and the token scope was not part of
the trade. The job runs `npm ci` and Gradle, so it executes third-party
code; a token that can write to the repository is a much larger prize than
one log file.

**Fix.** The branch was not added. The annotations and the job summary
carry the errors and need no privilege, so the workflow keeps
`permissions: contents: read`. The decision and its reasoning are in
`docs/build-status.md` §4, so it is not re-litigated later.

**Verification.** The workflow's permissions are unchanged at
`contents: read`, and no step pushes to the repository.

---

## B-322 — The build record described a machine that no longer exists

**File:** `docs/build-status.md`, `agent.md`
**Status:** Fixed

**Symptom.** The build record said "There is no JDK on this machine.
`ANDROID_SDK_ROOT` points at `C:\src\Android\sdk`", and the audit ledger
spoke of the same Windows box. The project now runs on Arch Linux ARM64
under proot: root already, no systemd, four gigabytes of RAM, and still
no JDK and no Android SDK.

**Root cause.** The documents were written for the machine they were
written on and were never re-checked when the machine changed underneath
them.

**Fix.** Both documents now describe the current machine and state the
consequence plainly: there is no JDK and no SDK here, a local APK build
is not possible, and GitHub Actions remains the only compiler of the
Kotlin. Nothing heavy is installed to change that — a JDK and the Android
SDK would not make an ARM proot box a sensible Android build host anyway.

**Verification.** `command -v java` finds nothing, no SDK directory
exists, and `ANDROID_HOME` is unset.

---

## B-323 — The slider filed its resting minimum as the user's answer

**File:** `app/question.tsx`, `src/components/SliderAnswer.tsx`
**Status:** Fixed

**Symptom.** A slider card opened with the thumb at the bottom of its
range. The Answer button was live, and tapping it filed the minimum as the
user's answer. The planner then read "the lowest possible value" as
something the user chose.

**Root cause.** The slider's value was read as `slider ?? bounds.min`, so a
control that had never been touched had a value all the same. The value
says where the thumb is; it does not say the user meant it.

**Fix.** The answer is only offered once the user has touched the slider.
`SliderAnswer` grew an `onInteract` that fires on any touch, including one
that leaves the value where it was — the thumb at the minimum, tapped where
it already is. The first touch takes the resting value as the answer, and a
drag moves it from there.

**Verification.** `tests/questions.test.ts` — a card is answered once and
the second answer is refused.

---

## B-324 — The ranking filed the card's own order as the user's ranking

**File:** `app/question.tsx`
**Status:** Fixed

**Symptom.** A ranking card opened with the answers in the order the model
wrote them. The Answer button was live straight away, so the order the
model happened to write became the user's ranking in the memory.

**Root cause.** Same shape as the slider: the screen filled in the missing
order from the card and then treated the filled-in order as an answer.

**Fix.** The Answer button is live only once the user has moved something.
The order the user did not touch is the model's guess, and the file it
would land in is a record of what the user said.

**Verification.** The screen's own rule; the engine's duplicate-answer
guard is covered by `tests/questions.test.ts`.

---

## B-325 — The card sheet could not scroll, so Skip and Answer could fall off the screen

**File:** `app/question.tsx`, `src/components/Forms.tsx`
**Status:** Fixed

**Symptom.** The question card is a sheet. The prompt was the only part
that could scroll, and it scrolled inside a box that was never given a
bound, so it grew to the height of its text. A card with a long prompt or a
list of answers pushed the Skip and the Answer off the top of the screen.
The user was in a card they could not answer and could not dismiss —
design.md §21 has no dead ends.

**Root cause.** The sheet grew upwards from the bottom of the screen with
nothing to stop it, and the one ScrollView in it had no height of its own.

**Fix.** The sheet body scrolls. `Sheet` grew a `scroll` prop, and the
question card uses it: the prompt and the answers are one scrollable body,
so every control stays reachable however long the card is.

**Verification.** The layout cannot be checked without a phone; it is in
the device checks in `agent.md`.

---

## B-326 — A sheet had no height bound and could grow past the screen

**File:** `src/components/Forms.tsx`
**Status:** Fixed

**Symptom.** Every sheet in the app grew upwards from the bottom of the
screen with nothing to stop it. A sheet with a long body ran off the top
of the screen, and its header — the close button — went with it.

**Root cause.** The sheet's height was its content's height, and no sheet
owned a bound.

**Fix.** The sheet stops at 92% of the screen. A body taller than that
scrolls inside it, so the header and the close button are always there.

**Verification.** `tests/` — the sheet is a view; the bound is a device
check.

---

## B-327 — A card could be answered twice, and the second answer was filed as new evidence

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** `answerQuestion` filed whatever it was given. A card opened a
second time — the user backed out of the sheet and came back to it, or the
card was reached by two routes — wrote a second answer into the record.
The planner reads the answers as a record of what the user said, and the
same card said twice is something the user said once.

**Root cause.** The engine had no rule for a card that already had an
answer, so the screen was the only thing standing between a card and a
duplicate answer.

**Fix.** A card is answered once. A second answer is refused, and the card
still leaves the queue, because the question was asked and the answer that
counts has been given.

**Verification.** `tests/questions.test.ts` — the second answer is refused,
the first one stands, and the queue is cleared either way. The test that
counted the last ten answers was rewritten to use fourteen different
cards, because fourteen answers to one card is now one answer.

---

## B-328 — The letter was a card on a dark scene, not the full-screen bone page

**File:** `app/awakening.tsx`, `src/components/Forms.tsx`
**Status:** Fixed

**Symptom.** design.md §15.12 — "The letter is a full-screen `bone` page
with `ink` text at `body-l`, no ruled lines, a soft caret in `ember`. The
rest of the app goes quiet around it." What the Awakening showed was a
bone card in the middle of a dark scene, with the Core above it and the
Continue button below it.

**Root cause.** The letter was written as one more scene in the sequence,
and the scene pane is a dark surface.

**Fix.** The letter is its own page. The scene is bone from edge to edge,
the Core is gone, and the only other thing on it is the way forward. The
`Input` grew a `letter-page` shape for it: no card around the field, ink
text, the same ember caret.

**Verification.** A device check; the page cannot be judged from the code.

---

## B-329 — The letter was set in the body size, not body-l

**File:** `src/components/Forms.tsx`
**Status:** Fixed

**Symptom.** design.md §15.12 sets the letter at `body-l`. The field was
set in the body size, like every other input, so the letter — the one
thing the user is asked to write — was set smaller than the words around
it.

**Root cause.** The `Input` component had one type size for every field,
and the comment in it said so.

**Fix.** Both letter shapes are set at `body-l`. Everything else stays in
the body size, which is what design.md §5 asks for.

**Verification.** A device check.

---

## B-330 — The Auto-run switch described the opposite of its state

**File:** `app/settings.tsx`
**Status:** Fixed

**Symptom.** The Auto-run switch was off, and the line under it said "Close
the day without opening the app." That is what the switch *does*. The line
for the off state was the line for the on state.

**Root cause.** The three states were written as two branches, and the off
branch was given the description of the feature rather than of its
absence.

**Fix.** Off says "You close the day yourself." On says "The day closes
without you." — and when the worker could not start, it says that instead.

**Verification.** A device check.

---

## B-331 — The trend line had no description for a screen reader

**File:** `app/stat.tsx`
**Status:** Fixed

**Symptom.** A stat sheet shows a soft trend line. The line was a picture
with no name, so a screen reader read the number and the evidence and
nothing about the shape — which is the point of the shape.

**Root cause.** The chart was drawn and never described. design.md §17 asks
for labels that describe state, and a trend is state.

**Fix.** The line carries a label that says what it shows: the direction it
has been going, where it started, where it ended, and the range it covers.
The words are for the screen reader only — the shape already says it to
the eye, and a caption under it would say it twice.

**Verification.** A device check with a screen reader on.

---

## B-332 — A disabled Answer looked exactly like an enabled one

**File:** `app/question.tsx`
**Status:** Fixed

**Symptom.** The multi-select's Answer button was disabled until something
was picked, but it looked exactly like a live button: the same surface,
the same ember label. Tapping it did nothing, and nothing on the screen
said why.

**Root cause.** The disabled state was in the press handler and in the
accessibility state, and nowhere in the style.

**Fix.** A control that cannot be used yet looks like it cannot be used
yet — the same 0.4 opacity the `Button` uses for a disabled action. It
now applies to every Answer in the card.

**Verification.** A device check.

---

## B-333 — The collection had no empty state

**File:** `app/codex.tsx`
**Status:** Fixed

**Symptom.** The Codex shows the sets the Gate is offering and the entries
the user has won. With neither, the screen was a header and nothing else —
no collection, no explanation, no way to know that the Gate is where the
entries come from.

**Root cause.** The pool is never empty in practice, so no empty state was
written. The screen had a rule for a locked entry and for an earned one,
and none for a collection with nothing in it.

**Fix.** The screen says what it is and where the entries come from.

**Verification.** A device check.

---

## B-334 — Nothing bounded the number of answers one card could offer

**File:** `src/engine/budgets.ts`, `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The schema bounded the prompt of a card but not its answers.
The model could write a card with thirty answers, and the card would be
accepted, queued and shown.

**Root cause.** Every other part of a plan has a bound in `PLAN_LIMITS` and
a check in the validator. The answers under a question did not.

**Fix.** Six answers is the shape of a question. A card with more is
accepted — a card that works is better than no card — but the validator
warns, so the decision log says what the model wrote. The bound is in
`PLAN_LIMITS`, where the prompt and the validator can both read it.

**Verification.** `tests/validator.test.ts` — a card with seven answers is
a warning, not a rejection, and the day still stands.

---

## B-335 — The schema accepted two contingency effects the engine never runs

**File:** `src/engine/planSchema.ts`, `src/engine/types.ts`
**Status:** Fixed

**Symptom.** A contingency rule could carry a `reroll` or an `unlock`
effect. The schema accepted them and the validator passed them, but
nothing in the engine ever acted on either: only `reveal`, `fire-interrupt`
and `fire-question` are run. A rule written that way looked complete in
the plan and did nothing all day.

**Root cause.** The effect union carried shapes from an earlier idea of
what a rule could do. Nothing ever removed them, and nothing checked the
list against what the engine runs.

**Fix.** The schema carries the three effects the engine runs, and the
type says so. plan.md §6.1 gives "reveal the bonus quest" and "fire the
interrupt" as the examples, and the third — asking the user a card at
that moment — is the one the code has always run. A rule with anything
else is now a plan that is refused with a clear reason instead of a day
that quietly loses its rule.

**Verification.** `tests/validator.test.ts` — a plan with a `reroll` effect
is refused. `tests/prompts.test.ts` — the prompt teaches exactly the
effects the engine runs.

---

## B-336 — The prompt taught one of the three contingency effects

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The nightly prompt is "the single most important text in the
project" (plan.md §15), and the shape it taught for a contingency was
`{ "type": "reveal", "refId": "sealed id" }` — one of the three effects
the code runs. The model was never told that a rule could fire the
interrupt at the moment its condition held, which is the example
plan.md §6.1 gives: "if scrolling passes 40 minutes after 6pm, fire the
interrupt."

**Root cause.** The template was written when there was one effect, and
the two that were added later were added to the schema and the engine
but not to the prompt.

**Fix.** The prompt teaches all three, with what each one does, and says
that there is no fourth. The shape in the output template lists them too,
so the model cannot write an effect it was never told about.

**Verification.** `tests/prompts.test.ts` — every effect the engine runs
appears in the prompt.

---

## B-337 — The prompt did not teach the bound on the answers under a card

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The prompt taught that a choice card needs "at least two
options" and nothing else. The bound the code now holds — six — was not
in the prompt, so the model had no way of knowing it.

**Root cause.** The bound was added to the engine after the prompt was
written, and the prompt was not read again.

**Fix.** The prompt teaches the bound from the one place it lives
(`PLAN_LIMITS`), so the number the model is given and the number the
validator warns about cannot drift apart.

**Verification.** `tests/prompts.test.ts` — the prompt carries the bound.

---

## B-338 — The day's pattern line was dropped when the pattern file was full

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** Every other log the app writes — the summary, the archive,
the events, the decisions, the notes to self — is trimmed when it fills
up, and the new line is written anyway. The pattern line was not: it was
written with a plain note, and a full pattern file swallowed the day's
observation without a word.

**Root cause.** The pattern file is a log like the others — one line per
day until the weekly review rewrites it — but it was not in the list of
logs that get trimmed.

**Fix.** The pattern file is in the list, and the day's line is written
the way every other log is written: the file makes room, then the line
goes in. The compaction still runs first, so the file rarely has to be
trimmed at all.

**Verification.** `tests/memory.test.ts` — a full pattern file still ends
the day with the day's observation in it, and inside its budget.

---

## B-339 — The tool layer checked an interrupt cooldown it never armed

**File:** `src/memory/tools.ts`
**Status:** Fixed

**Symptom.** `fireInterrupt` refused an interrupt that was still cooling
down, and the cooldown map it read was never written by anything. In a
run without a live day, the same interrupt could be fired again as soon
as the budget allowed, and the frozen prompt's promise that "budgets and
cooldowns apply" was half true.

**Root cause.** The check and the arming were written separately, and
only the check was written.

**Fix.** Firing an interrupt arms its cooldown. With a live day the engine
still owns the cooldown and the world still holds it — the tool layer
asks the world rather than keeping a second copy — and without one the
run's own ledger remembers what it handed out. The duration is the
engine's own interrupt cooldown, so the two can never disagree.

**Verification.** `tests/memory.test.ts` — the cooldown is armed, it
refuses the second fire, and it runs out.

---

## B-340 — The prompt said an undeliverable item takes the night down; the code hides it

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The prompt told the model not to sell an access unlock,
"because an item it cannot deliver takes the whole night down with it".
The code does no such thing: an item the engine cannot honour is filtered
out of the Market and can never be bought, and the night carries on.

**Root cause.** The line was written when the worry was a rejected plan.
The refusal moved into the Market, and the sentence stayed.

**Fix.** The prompt says what the code does: the item is never shown and
can never be bought, so the model does not spend a name on it. A prompt
that overstates a consequence teaches the model to fear the wrong thing.

**Verification.** `tests/prompts.test.ts` — the prompt still forbids it;
the market's own filter is unchanged.

---

## B-341 — The override's lighter day was a line in the prompt, not a rule in the engine

**File:** `src/engine/validator.ts`, `src/engine/overrides.ts`, `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** The user sets "Sick". The prompt then tells the model to write
a day of at most 54 minutes — 30% of the daily cap — and the validator
accepts a day of 180 minutes. The override's effort factor existed only in
the text sent to the model, so the one thing the user asked for, a lighter
day, was a request rather than a rule.

**Root cause.** The effort cap was one number in one place
(`PLAN_LIMITS.maxDailyEffortMinutes`) and the override's factor was applied
to it in the prompt builder alone. The validator read the plan without
knowing anything about the override, and the planner's prompt builder even
hardcoded the 180 instead of reading the constant it was meant to scale.

**Fix.** The cap is computed once, in code: `effortCapMinutes(override)` in
`engine/overrides.ts`. The validator takes the override in its context and
holds the day to that cap, and the planner asks the same function for the
number it teaches. The prompt and the validator cannot disagree about how
much work a day may ask for, and the hardcoded 180 is gone.

**Verification.** `tests/validator.test.ts` — a day that passes the plain
cap is refused under the `sick` override, and the error names the override.

---

## B-342 — The starter plan ignored the override: a full day when the user was sick

**File:** `src/engine/starterPlan.ts`, `src/state/store.tsx`, `src/engine/planBook.ts`
**Status:** Fixed

**Symptom.** The starter plan is the day the app runs when no model is
configured, or when the model call throws. It always wrote the same day:
three floors, one quest outside them, a question card, and roughly 175
minutes of work. A user who said "I am sick" got that full day from the
local content — and the starter plan's timers ignored the override
entirely.

**Root cause.** `buildStarterPlan` was written before the overrides existed
and never learned about them. Its `intensity` input scaled effort and
rewards together and was never used by any caller.

**Fix.** The starter plan reads the override. The effort shrinks with it, the
day gets shorter (two floors and nothing outside them), the question card is
left out when the override holds the questions back, and the plan promises
no stake on a day where the stake is voided. The reroll it sells names a
quest that exists on that day. The targets shrink with the timers, so the
light day still passes the validator it is built for.

**Verification.** `tests/starterPlan.test.ts` — the light day is shorter,
has no question card and no stakes, keeps its targets inside its timers,
and passes the validator under the override.

---

## B-343 — The safety floor did not reach the sealed quests

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The safety floor is "non-negotiable, code-enforced"
(plan.md §8). It was enforced on the quests the user could see from the
start and on nothing else. A hidden quest could ask for twenty reps while
an injury was reported, could carry a fasting or dehydration target, and
could name a phrase that means "train through the pain". The sealed quest
arrives unannounced, often at the worst moment — an interrupt is exactly a
quest that fires while the user is scrolling — and the user cannot see it
coming to refuse it.

**Root cause.** The safety floor looped over the visible quests. The sealed
quests had their own loop, for the economy and the interrupt bounds, and
the floor was never added to it.

**Fix.** Every quest the plan carries, visible or sealed, goes through the
same floor: the forbidden phrases, the forbidden units, the injury phrases
and the injury-sensitive units while an injury is reported. The long-quest
count counts the sealed quests too. The prompt says that the floor reaches
them, so the model writes inside the rule instead of discovering it at the
retry.

**Verification.** `tests/validator.test.ts` — a hidden quest with a
dehydration target is refused, and a hidden quest with a training load is
refused while an injury is reported.

---

## B-344 — The sealed quests escaped the bounds of the visible quests

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** A sealed quest was checked for the economy and nothing else. It
could carry a timer of 600 minutes (the visible quests stop at 720 for the
kind and 120 for the safety floor), a target larger than its own timer, a
title that repeats yesterday's quest verbatim, a title in all caps, or a
title of six words where the visible ones are warned at four.

**Root cause.** The same shape as B-343: the bounds were written for the
visible quests, and the sealed ones had a narrower loop of their own.

**Fix.** The validator builds one list of every quest the day carries, each
with the path its issues are reported under, and the bounds, the
anti-repetition and the copy rules run over that list. A sealed quest is a
quest like any other once its event fires.

**Verification.** `tests/validator.test.ts` — the timer of a hidden quest is
bounded, and a hidden quest that repeats a recent quest is refused.

---

## B-345 — The daily effort cap ignored the sealed quests

**File:** `src/engine/validator.ts`, `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The day could promise more work than the cap allows. The
visible quests were capped at 180 minutes, but a hidden quest of two hours
was not counted: the day was 180 visible minutes plus a two-hour bonus, and
the code called that a day inside the cap. The reward budget already
counted the sealed quests ("sealed quests included"), so the two budgets
disagreed about what a day is.

**Root cause.** The effort total was computed over the visible quests only.
The reward total was computed over both, and nobody compared the two.

**Fix.** The effort cap counts every quest the day carries. The error names
the sealed quests, and the prompt says the same thing, so the model writes
a day that fits the first time.

**Verification.** `tests/validator.test.ts` — a hidden quest pushes the day
over the cap and the error says the sealed quests are included.

---

## B-346 — The scaled-down fallback could fail its own validator

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The fallback — the scaled-down version of the previous plan that
keeps the day running when the model is unreachable — scaled every timer
down by 40% and left the targets alone. A quest that asked for thirty
minutes in a forty minute timer came out of the scaling with a twenty-four
minute timer and a thirty minute target, which the validator refuses ("Target
minutes cannot exceed the timer"). The fallback was then dropped, and the
day fell through to the starter plan on exactly the night the fallback
existed for.

**Root cause.** The scaling moved the timer and forgot the target. The
target is the work; if the work shrinks, the target has to shrink with it.

**Fix.** The target follows the timer when the target is a time. A quest
whose target is minutes cannot come out of the scaling with a target larger
than the timer it has to fit in.

**Verification.** `tests/starterPlan.test.ts` — a fallback built from a plan
with a thirty minute target passes the validator.

---

## B-347 — The scaled-down fallback ignored the override's cap

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The fallback always scaled by 40% and then cut the quests that
did not fit inside the full 180 minute cap. Under a light override the cap
is 54 minutes, so the trimming dropped the second floor of the dungeon,
which dropped the dungeon itself, which left the fallback with no quests at
all — and a plan with no quests is refused. The light day lost its
fallback.

**Root cause.** The fallback knew one cap and one factor. The cap of the
day it runs in is a different number when an override is on.

**Fix.** The fallback reads the same `effortCapMinutes` the validator reads,
and the scale factor moves with the cap: the day is scaled down to fit
instead of throwing floors away to fit. The sealed content is scaled with
it and the room it takes is reserved before the visible quests are trimmed.

**Verification.** `tests/starterPlan.test.ts` — the fallback under the
`sick` override stays inside the cap and passes the validator.

---

## B-348 — Today's override shaped tomorrow's plan

**File:** `src/ai/planner.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The override lasts until the day it was set on closes, and the
day closes when the night is written. But the planner passed
`state.settings.override` into every prompt, and the validator context
carried it too. A plan written for tomorrow while the override was still on
was written as a recovery day, and tomorrow — a day with no override — got
a recovery day it never asked for.

**Root cause.** The world holds one override and no date for it. The code
that read it did not ask which day it belonged to.

**Fix.** The override is applied to the day it was set on: the plan for
today, and the mid-day rewrite that follows it. A plan for a later date is
written without it. The prompt and the validator read the same value, so
they still agree.

**Verification.** The planner's context and its prompt both take the
override from the same place, and the store computes it the same way.

---

## B-349 — The awakening prompt never asked for the schedule it read

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The Awakening prompt asks the model for the user's schedule
as input, and the schema, the output type and `applyAwakening` all carry
`profile.schedule`. The output shape the prompt taught did not include it,
so the model never wrote it, so the model's reading of the user's day was
dropped every time. The schedule stayed exactly as the user typed it.

**Root cause.** The output shape was written before the schedule line was
added to the profile, and the prompt was not read again.

**Fix.** The prompt teaches the schedule line and says what it is: when the
day can happen. The rules paragraph names it next to the baseline.

**Verification.** `tests/prompts.test.ts` — the awakening prompt carries the
schedule line.

---

## B-350 — The review could add many stats in one week

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** plan.md §7.5 asks for restraint: start with about three stats
and add at most one per week, and only when the behavior earns it. The
weekly review prompt said "At most one new stat", and `applyWeeklyReview`
added every stat the review returned. A model that answered with six new
stats got six, and the restraint was a sentence in a prompt.

**Root cause.** The code merged the review's stats into the world's list
without counting how many of them were new.

**Fix.** The review may move every stat it names, but it may only introduce
one. The rest are ignored, and the week's own stats still move.

**Verification.** `tests/world.test.ts` — a review with three new stats adds
one, and a review that names an existing stat still moves it.

---

## B-351 — The prompt did not teach the ceiling on the stakes

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The prompt taught the ceiling on a quest's reward and nothing
about its stake. The validator refuses a stake above the ceiling, so a
model that wrote a stake of five hundred xp produced a plan the night could
not use, and the retry had to carry the error back to the model.

**Root cause.** The stake ceilings were added to the engine after the
prompt was written.

**Fix.** The prompt teaches the stake ceiling from the engine's own table,
next to the reward ceiling, and says what a stake is: what the user loses
for dodging the quest.

**Verification.** `tests/prompts.test.ts` — the prompt carries the ceiling.

---

## B-352 — A sealed quest could have no reply lines of its own

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The prompt asks for reply lines for a sealed quest too ("A
quest sealed behind an event needs them too"), and the validator required
them only for the visible quests. A hidden quest with no lines of its own
was accepted, and the System had nothing to say when the user cleared it.

**Root cause.** The reply-line check looped over the visible quests.

**Fix.** A sealed quest without its lines is a warning, not a rejection:
the app falls back to the quest's own line, but the plan should have
written them and the log says so.

**Verification.** The validator's reply-line loop now covers the sealed
quests with a warning.

---

## B-353 — The dungeon escaped the anti-repetition rule

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** plan.md §17: "Every quest and dungeon is embedded, and code
rejects a new one that is too close to recent ones." The quest loop did that.
The dungeon loop did not: the chain the day is built around could be the same
chain, with the same name and the same theme, one day after the other, and
the validator accepted it. This is the "generic by week two" failure the plan
is written against, and the rule was already written down.

**Root cause.** The anti-repetition compared only the quests. The dungeon had
no place in the validation context, so there was nothing to compare it
against — and the digests did not carry the dungeon theme either, so even a
caller that wanted to compare could not.

**Fix.** The validation context carries `recentDungeons` and
`writtenDungeons`. A dungeon whose name matches a dungeon that already ran
is rejected; one whose name and theme are too close to a recent one is
rejected; two dungeons in one plan that share a name are rejected; and the
second day of a two-day plan may not carry the first day's chain. The digest
carries the dungeon theme, so the planner can compare against the recent
days, and the prompt tells the model which dungeons ran recently so it can
avoid them in the first place.

The scaled-down fallback is exempt: it is yesterday's day made lighter, and
it repeats the dungeon on purpose so the day never goes dark.

**Verification.** `tests/validator.test.ts` — a dungeon that was already run
is rejected, two dungeons in one plan that share a name are rejected, and a
new dungeon is accepted. `tests/planner.test.ts` — two days of the same plan
that share a dungeon are refused, and the fallback still survives the model
being unreachable.

---

## B-354 — The Gate opened a new set before the last one was finished

**File:** `src/engine/gates.ts`
**Status:** Fixed

**Symptom.** plan.md §9.4: "A new set unlocks only after the last is
finished." The Gate pulled from the whole pool, so a pull could land in a
set the user had not begun. The collection became a handful of half-finished
grids instead of one thing being chased to the end, and the shard exchange
could spend shards on an item from a set the user was not working on.

**Root cause.** `performPull` was given the whole pool, and nothing knew
which set was open.

**Fix.** A pure helper, `activeSetPool`, decides what the Gate shows: the
first set the user has started and not finished, or the first set in the
pool before they start one. Every other set waits. The Gate pull and the
shard exchange both draw from that pool, so the promise the exchange makes —
a rare-or-better collectible — is about the set the user is working on.

**Verification.** `tests/codex.test.ts` — a pull lands in the set the user
is working on, and the next set opens when the last one is finished.

---

## B-355 — The profile, the needs map and the stats were seeded and never written

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** plan.md §6.3 step 5: "Update memory. It patches the profile,
patterns, stats, codex and needs map." The patterns, the codex and the
answers were written down. The profile, the needs map and the stats were
not: `user/profile.md`, `user/needs-map.md` and `world/stats.md` were seeded
with a heading and a description, and nothing ever wrote under them. The
memory map advertised "who the user is" to the planner every night, and the
page behind it was empty. The plan was written against a blank sheet.

**Root cause.** The journal had a writer for the day, the codex, the answer
and the review, and no writer for the parts the world owns directly. The
files were seeded for the map's sake and never filled.

**Fix.** A new `journalProfile` writes the world's own truth into the three
files: the goals, the constraints, what works, what fails, what to avoid, the
observations, the baseline, the schedule, the needs map with its weights and
evidence, and the stats with the evidence that moves them. Each section is
replaced whole, so the file never grows a second copy of the same list, and
the write falls back to a shorter list rather than refusing when the file is
full. The store calls it whenever the profile or the stats change, so the
files are true between the runs. The migration now also repairs a saved file
that is missing a section a later version introduced, so an old install has
somewhere to write.

**Verification.** `tests/memory.test.ts` — the profile, the needs map and the
stats are written down, and the migration adds a missing section without
touching what was already there.

---

## B-356 — The stats never reached the planning prompt

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** plan.md §7.5: the stats are the progress the user can see, each
with the evidence that moves it. §10.5: the review retunes the difficulty
from them. The planning prompt carried the profile, the answers, the codex
and the digest, and never the stats. The System invented a stat, showed it
to the user, and then wrote the next day without it.

**Root cause.** The stats were a field of the world and nothing put them in
the prompt. The prompt's parts were built before the stats existed.

**Fix.** The prompt carries a `# Stats` block: each stat's name, its value,
its movement since last week and the evidence that moves it. The block is
left out when there are no stats, so the prompt stays short for a new user.

**Verification.** `tests/codex.test.ts` — the prompt carries the stats and
their evidence, and leaves the block out when there are none.

---

## B-357 — The digest carried no need, so the review could not balance the needs

**File:** `src/engine/digest.ts`
**Status:** Fixed

**Symptom.** plan.md §10.4: the weekly review "checks the balance of needs".
The digests it was given said which quests ran, how long they took and what
they paid, and not one word about the need any of it served. The review was
asked for a judgment it had no evidence to make, and the needs map it
returned was a guess.

**Root cause.** `DayDigest` had no need field. The quest carried a
`needTag` in the plan, but the digest — the summarized shape the planner and
the review read — dropped it on the way through.

**Fix.** The digest carries the day's `focusNeed` and each quest's
`needTag`. The weekly review's evidence line now prints the need the day
served and the needs its quests served, so the balance can be seen and not
only asserted.

**Verification.** `tests/prompts.test.ts` — the review prompt carries the
need of the day and the needs of its quests.

---

## B-358 — A contingency rule could fire an interrupt during quiet hours

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** plan.md §7.3: quiet hours are hours the System does not speak.
A sealed event with a `fire-interrupt` contingency could be evaluated at any
hour, so a rule the plan carried could wake the user at two in the morning
with a question the day did not ask for.

**Root cause.** The quiet-hours check guarded the sealed events that the
user's own state triggered, and not the ones a contingency rule triggered.
The two paths shared the fire function but not the guard.

**Fix.** The guard is in the function that decides whether an interrupt may
be shown, so every path that fires one goes through it. Quiet hours now stop
a contingency rule as well as an event.

**Verification.** `tests/world.test.ts` — a rule that fires the interrupt
during quiet hours shows nothing.

---

## B-359 — The world bible held no sets and no lore

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** plan.md §12.3: "World bible. The stats, sets and rules the AI
invented, and why. This prevents renaming, forgetting and contradiction." The
stats were written (B-355). The sets were not: a set the System named was
written into `world/codex.md` only when the user won something from it, so a
set that had just arrived sat in the state with nothing on the page, and the
nightly prompt never carried it. The lore was not written at all: `world/lore.md`
was seeded and empty for the life of the app, and the loot the AI owns — its
names, its themes, the hints that say what each relic is earned by — existed
only in the state.

**Root cause.** The codex file was written on the win and nowhere else, and
the lore file had no writer at all. The prompt carried what the user had won
but not the sets those wins belonged to.

**Fix.** The collection and the sets travel together in one file, and the
file is written whenever either of them changes — so a set is on the page
before the first pull. The nightly prompt carries the sets: the name, the
theme, how many entries it holds and what it pays when it is finished. The
lore file holds the relics with the hint that says how each one is earned,
and the weekly review, which reads the memory, sees them.

**Verification.** `tests/codex.test.ts` — the prompt carries the sets, and
the sets are on the page before anything is won from them. `tests/memory.test.ts`
— the lore is written down.

---

## B-360 — A day written before the need tags came back with no need

**File:** `src/engine/digest.ts`
**Status:** Fixed

**Symptom.** The digest gained the need the day served and the need each
quest served (B-357). The stored days did not: the world is read back exactly
as it was written, and the days in an existing install were written before
those fields existed. The weekly review printed "need undefined · needs
undefined" for every day of the week — the review that is supposed to check
the balance of the needs, reading a week that says nothing about any need.

**Root cause.** The digests were never repaired on the way back in. The plans
were (`migratePlan`), the memory files were (`migrateMemory`), and the days
were not.

**Fix.** `migrateDigest` reads a stored day back: it fills in the need the
day served and the need each quest served, gives every quest and every chain
a state the engine owns, and keeps everything the older version wrote. A day
without a date is not a day and is dropped; a day that cannot be read is one
broken day, not a broken history.

**Verification.** `tests/persistence.test.ts` — a day written before the
tags came back with the need it did not have, a day with a state the engine
does not own is read as "not done", and one broken day does not take the rest
of the history with it.

---

## B-361 — One broken field cost the whole world

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** The world is stored as one JSON blob and read back with a
repair. The repair was defensive in most places and not in all of them: a
`stats` field that came back in the wrong shape made the repair throw, the
throw was caught, and the app started fresh. The user's levels, their days,
their plans and their money were gone because one list was not a list.

**Root cause.** The repair trusted the shape of the collections it read. The
plans were read defensively (`migratePlans`); the other fields were not.

**Fix.** Every collection in the world is read defensively now. A list that
is not a list is an empty list; a map that is not a map is an empty map. The
field is lost; the world is not. The stats and the codex are repaired field
by field as well, so a stat without a delta or a relic without a glyph costs
that stat and not the collection.

**Verification.** `tests/persistence.test.ts` — a world whose stats came back
in the wrong shape keeps its gold, its level and its days, and a history that
is not a list is empty instead of a crash.

---

## B-362 — The debounced save was dropped when the app went away

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The world is written down 400 ms after the last change, and the
timer is cleared when the effect is torn down or when the app is killed
before it fires. The user cleared a quest and swiped the app away in the
same breath: the quest was paid, the screen said so, and the world came back
a day behind. The day's work was gone, and the app had said nothing.

**Root cause.** A debounced save is a promise the platform does not always
keep. Nothing wrote the world at the moment the app left the foreground.

**Fix.** The app writes the world down when it goes to the background. The
mirrors are read, not the render, so the flush writes the newest world and
not the one the listener was set up with.

**Verification.** The store flushes on the background transition. The write
itself is covered by `tests/persistence.test.ts`.

---

## B-363 — A refused write was swallowed in silence

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** `saveWorld` caught every error and told nobody. A device whose
storage was full kept the app running and looked normal, and every change
since the last good write was lost. The user had no way to know that the app
was not keeping their day.

**Root cause.** The write was "best effort" and the effort was invisible. The
store had no way to ask whether the write had happened, because the answer
was thrown away.

**Fix.** The write answers. The store keeps the answer and Settings says it:
"Storage — This device: Not saving", with the line "The device refused the
last write. Nothing is being written down." The app keeps running when the
write fails — that is not the reason to hide it.

**Verification.** `tests/persistence.test.ts` — the write says when the
device took it and when the device refused it.

---

## B-364 — A memory file without a body took the map with it

**File:** `src/memory/files.ts`
**Status:** Fixed

**Symptom.** The memory files are read back from a JSON blob. A file whose
body was missing reached the code that reads sections and split a string
that was not there, and the map — the index every night is built on — went
down with it.

**Root cause.** The files were read as they were written, with no repair. A
file without a path was not a file at all, and a file without a body was not
a file the code could read.

**Fix.** `repairMemory` reads the files back: a file without a path is
dropped, a file without a body is an empty body, two files with the same
path are one file, and the size is recomputed from the body. The file is
kept, so the map still advertises it and the migration still gives it the
sections the code writes to.

**Verification.** `tests/persistence.test.ts` — a file without a body keeps
its path and gets its sections, and a file without a path is dropped without
taking the rest of the memory with it.
---

## B-365 — The notice never left

**File:** `src/components/Surfaces.tsx`, `app/market.tsx`
**Status:** Fixed

**Symptom.** design.md 13.9 — "A small floating pill at the top that rises
in, holds 2.5 seconds and leaves. It never blocks input." The notice faded
and slid away after two and a half seconds, but it did not go: the
component was still mounted, waiting for the parent to take it away. The
Market never used it at all. It printed the purchase confirmation as a
caption line in the middle of the screen, where it stayed until the next
purchase and never rose and never left.

**Root cause.** The notice was written as an animation, not as a thing with
a lifetime. The leave was the parent's job, and the one caller had no
leave.

**Fix.** The notice owns its lifetime. It rises in, holds for two and a
half seconds, fades out and unmounts itself, and it tells the caller when
it has gone so the caller can let go of the message. The Market uses it
now: the confirmation is a floating pill at the top, and the shelf is never
covered by it.

**Verification.** The leave path is in the component and the Market hands
the notice back when it goes. The repository's suites cover the engine and
the state, not the views, so this one needs a device to see.

---

## B-366 — The dock only came back when the dock was touched

**File:** `src/components/Shell.tsx`, `src/services/touch.ts`, `app/_layout.tsx`
**Status:** Fixed

**Symptom.** design.md 11.4 — "The dock ... fades to 30% after 3 seconds of
no touch and returns on touch." The dock faded after three seconds and
stayed faded. Touching the screen — the thing the user actually does — did
nothing. The only way to bring the dock back was to touch the dock itself,
which is the one thing the user cannot do once the dock has faded.

**Root cause.** The dock listened to itself. There was no way for the rest
of the app to say "the user is here".

**Fix.** A touch bus. `src/services/touch.ts` carries every touch in the
app; the root layout reports them and the dock listens. A listener that
throws does not silence the others, because the touch still happened.

**Verification.** `tests/touch.test.ts` — the bus tells every listener,
stops telling a listener that walked away, and keeps going when one
listener throws.

---

## B-367 — The Core breathed behind the user's back

**File:** `src/components/core/Core.tsx`
**Status:** Fixed

**Symptom.** design.md 8.4 — "Ambient motion pauses when the app is
backgrounded or the screen is not focused." The Core breathed forever: on
another route, in the background, with the screen off. The battery paid for
motion that nobody could see.

**Root cause.** The breathing loop was started once and never stopped. The
effect that ran it had no way to know whether the Core was in front of the
user.

**Fix.** The Core asks the router whether it is focused and the platform
whether the app is in front. The breathing runs only when both are true;
otherwise the form holds still where it is. The morph and the liquid fill
are state changes, not ambient motion, and they still play.

**Verification.** The pause is in the component and needs a device to see.
The behaviour it replaced — a loop that never stopped — is gone from the
file.

---

## B-368 — A pressed button scaled but never darkened

**File:** `src/components/Button.tsx`
**Status:** Fixed

**Symptom.** design.md 13.1 — "Pressed: scale 0.96 and darken one tone."
The button shrank and sprang back, and it never darkened. A held bone pill
looked exactly like a button that was not being held.

**Root cause.** Only the scale was animated. The darkening was never
written, so the press had half the meaning the design asks for.

**Fix.** A veil over the fill. The press brings the veil up and the release
takes it away, both on the effects-fast spring, so the button darkens by
the same amount whatever tone it is. The veil sits inside the pill, so the
shape never changes and the text never moves.

**Verification.** The press path is in the component and needs a device to
see.

---

## B-369 — The progress fill was tweened, not sprung

**File:** `src/components/Surfaces.tsx`
**Status:** Fixed

**Symptom.** design.md 8 — "The approach follows Material 3 Expressive:
spring physics, not tweened curves." The progress fill moved with a timing
animation. The bar was the one thing on the screen that moved on a curve.

**Root cause.** The fill was written with `withTiming` because a timing
animation is the easy one to write.

**Fix.** The fill moves on the spatial-calm spring: a standard, non-bouncy
movement, because a bar that overshoots its own value is lying about the
value it is showing.

**Verification.** The fill is sprung in the component and needs a device to
see.

---

## B-370 — The switch track blinked instead of turning

**File:** `src/components/Surfaces.tsx`
**Status:** Fixed

**Symptom.** design.md 13.10 — "Large pill switch (52 by 32), bone thumb,
ember track when on." The track changed colour at the halfway point of the
thumb's travel, so the switch blinked from one colour to the other while
the thumb was still moving.

**Root cause.** The track's colour was read out of the animated value with
a comparison (`progress > 0.5`). A comparison is a step, not a movement.

**Fix.** The track's colour is interpolated over the same spring that
moves the thumb. The switch turns.

**Verification.** The interpolation is in the component and needs a device
to see.

---

## B-371 — The background was not the design's background

**File:** `src/components/Background.tsx`, `src/components/Glow.tsx`, `scripts/generate-grain.mjs`, `assets/grain.png`, `app/_layout.tsx`
**Status:** Fixed

**Symptom.** design.md 4.4 — "The background is a vertical gradient from
space-lift (top) to space (bottom), with an optional very soft ember radial
glow behind the Core at 6 to 12% opacity, and a faint film grain at 3 to 4%
opacity." The background was a flat rectangle of `space` with a hard-edged
rectangle of `space-lift` over the top 46% of the screen, and no grain at
all. The Core's glow was a flat disc with a visible edge.

**Root cause.** The background was painted with plain views, because a plain
view is easy and a gradient needs a renderer. The glow was a view with a
round border radius, which is a disc and not a glow.

**Fix.** One Skia canvas behind every route: a vertical gradient from
space-lift to space, and a tiled noise image at 3.5%. The grain tile is
generated by `scripts/generate-grain.mjs`, so it is the same on every
build and can be regenerated at any time. The Core's glow is a radial
gradient now — a gradient has a falloff, and that is what "very soft"
means. The canvas is a little larger than the screen and drifts across it
(design.md 8.4), and the drift stops when the app goes to the background or
when the system asks for less motion.

**Verification.** The generated tile is checked by a script: the PNG
signature, the header, the image data and the end marker are all read back.
The gradient and the drift need a device to see.

---

## B-372 — The entrances faded and never rose

**File:** `src/components/motion.tsx`, `src/theme/motion.ts`, `src/theme/transitions.ts`, the screens in `app/`
**Status:** Fixed

**Symptom.** design.md 8.3 — "Elements rise 16 to 24dp while fading in.
Stagger by 40 to 60ms, max 6 staggered items, total under 600ms." Every
entrance in the app was a fade. The elements appeared in place, from
nothing, without rising. The rise distance and the stagger delay were
defined in the theme and used nowhere.

**Root cause.** The screens used the platform's layout animations
(`FadeIn`, `FadeInDown`) with a duration. The platform's fade does not
rise on its own, and the tokens in the theme were written for an entrance
that was never built.

**Fix.** One entrance, in `src/components/motion.tsx`: the element comes up
from twenty dp below and fades in as it settles, on the spatial-default
spring, with the stagger capped at six items so a long list arrives
together instead of the last item arriving a second after the rest. Every
screen uses it, and the theme's rise and stagger tokens are the ones it
uses.

**Verification.** `tests/motion.test.ts` — the stagger waits between the
items, stops after the sixth, and keeps the whole entrance inside six
hundred milliseconds. The movement itself needs a device to see.

---

## B-373 — The field was 52 tall and its label never shrank

**File:** `src/components/Forms.tsx`, `src/theme/tokens.ts`
**Status:** Fixed

**Symptom.** design.md 13.5 — "Filled surface-2, r-md, 56 tall (multi-line
grows). No border. Focus lightens to surface-3 and the caret turns ember.
The label is the placeholder text and shrinks upward on focus." The
ordinary field was 52 tall — the secondary button's height — and 88 tall
all told, because the label sat above the text as a heading. On focus the
label moved up by fourteen pixels and did not shrink. It was not a
placeholder at all.

**Root cause.** The field borrowed the secondary button's size, and the
label was laid out above the text instead of inside the field.

**Fix.** The field is 56 tall and the label lives inside it. At rest the
label stands where the text will stand, which is what a placeholder is; on
focus it shrinks to eighty percent and moves up to the top edge, and the
text takes the middle. The label's colour travels with it, from the
placeholder tone to the field's own tone. The letter field is different on
purpose: its label is a heading, not a placeholder, and it stays where it
is.

**Verification.** The field is in the component and needs a device to see.

---

## B-374 — The sheet opened with a hard fade

**File:** `src/components/Forms.tsx`
**Status:** Fixed

**Symptom.** design.md 13.4 — "Opens with spatial-default." The sheet was
a platform modal with `animationType="fade"`, so the whole card faded in
over the screen, flat, from nothing. The design asks for the sheet to rise
into place on the spatial spring.

**Root cause.** The modal was left to the platform, and the platform's
fade is the platform's fade.

**Fix.** The modal is transparent and silent now, and the sheet itself
rises into place on the spatial-default spring with the scrim behind it. It
leaves by the same road, quicker and without a bounce, and the modal is
only taken off the screen once the sheet has gone — so the leave is seen
too.

**Verification.** The open and the leave are in the component and need a
device to see.

---

## B-375 — The slider's fill jumped while the thumb travelled

**File:** `src/components/SliderAnswer.tsx`
**Status:** Fixed

**Symptom.** design.md 13.6 — "Slider answers use a thick pill track with a
bone thumb and an ember fill." The thumb sprang to its new place while the
fill jumped to the new width at once. For a moment the bar said one thing
and the thumb said another.

**Root cause.** The fill was drawn from the React value and the thumb from
the animated value. Two values, one control.

**Fix.** Both are drawn from the same animated value. The fill is the
thumb's position, so they cannot disagree.

**Verification.** The two styles read the same shared value in the
component and need a device to see.

---

## B-376 — Reduced motion took the fades with it

**File:** `src/theme/transitions.ts`, `src/components/motion.tsx`, `src/components/Moment.tsx`, `src/components/Surfaces.tsx`, `src/components/Shell.tsx`, `src/hooks/useReducedMotion.ts`
**Status:** Fixed

**Symptom.** design.md 8.6 — "When the system reduce-motion setting is on:
no overshoot, no ambient loops, no bursts. Replace motion with 200ms fades
and a static glow." The app turned on Reanimated's global reduced-motion
mode, which makes every animation jump straight to its end value. Every
fade went with it: the notice, the rolling System line, the moment, the
dock. Under the setting the app did not replace the motion with fades. It
replaced it with cuts, and the design says the fades are the replacement.

**Root cause.** The global setting governs the springs, which is what it is
for, but it governs the fades too, and the fades are not movement — they
are the thing that takes the movement's place.

**Fix.** `src/theme/transitions.ts` has one `fade` helper that plays even
when the system asks for less motion, and every appearance that is not a
movement uses it. The entrances are drawn by the app rather than by the
platform's layout animations, so they fade instead of jumping. The moment
has a reduced-motion branch of its own: the words and a fade, no burst, no
overshoot. The ambient loops — the Core's breathing and the background's
drift — stop when the setting is on. The setting is read in one place
(`src/hooks/useReducedMotion.ts`) so the whole app answers it the same
way.

**Verification.** `tests/motion.test.ts` covers the rules the helpers
carry. The setting itself needs a device with reduced motion turned on.
---

## B-377 — The newest models refuse the field the app sends

**File:** `src/ai/client.ts`, `src/ai/providerCompat.ts`
**Status:** Fixed

**Symptom.** plan.md 16.2 — the provider is a swappable setting. The app sent
the token limit in `max_tokens`, and the newest strong models refuse that
field: the request comes back 400 with "Unsupported parameter: 'max_tokens'
is not supported with this model. Use 'max_completion_tokens' instead." The
night ends there. The model was never wrong; the request was shaped for an
older provider.

**Root cause.** The request body was written once, for one provider. The
provider is a setting, so the shape of the request cannot be.

**Fix.** The client reads the refusal. A refusal that names
`max_completion_tokens` is an answer, and the app asks again in the other
shape — inside the same deadline, so the night does not get longer. What the
provider wants is remembered for the session, so the second night does not
pay for the first night's discovery.

**Verification.** `tests/providerShapes.test.ts` — the field moves when the
provider names it, and a refusal that is not about a shape is not retried.
`tests/providerCompat.test.ts` — the lesson is kept per endpoint.

---

## B-378 — The structured-output mode was not optional

**File:** `src/ai/client.ts`, `src/ai/providerCompat.ts`
**Status:** Fixed

**Symptom.** plan.md 16.2 — "Structured output or JSON-schema mode **where
the provider supports it**". The app always sent `response_format: { type:
'json_schema' }`. A provider that has never heard of it answers 400, and the
night ends on a provider that would otherwise have written a fine plan.

**Root cause.** The mode was sent unconditionally, and the schema was the
only shape the app knew how to ask for.

**Fix.** A refusal that names `response_format` or `json_schema` turns the
mode off for that provider and the app asks again without it. The prompt
already asks for JSON and the answer is read out of the prose around it, so
the night still lands. The mode is remembered for the session.

**Verification.** `tests/providerShapes.test.ts` — the mode goes away after
the refusal and is not asked for again on the next call.

---

## B-379 — The reasoning models refuse the temperature

**File:** `src/ai/client.ts`, `src/ai/providerCompat.ts`
**Status:** Fixed

**Symptom.** The reasoning models take the default temperature and nothing
else, and they say so: "Unsupported value: 'temperature' does not support 0.7
with this model. Only the default (1) is supported." The app sent 0.8 and
the night ended on a refusal about a number that does not shape the plan.

**Root cause.** The same as the other two: one fixed body for every
provider.

**Fix.** A refusal that names the temperature drops it from the request. The
plan is written by the prompt, not by the temperature, so the day is the
same without it.

**Verification.** `tests/providerShapes.test.ts`.

---

## B-380 — One dropped connection sent the user to yesterday's day

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** plan.md 18 — "Planning call fails or returns garbage: retry with
specific validation errors a limited number of times, then run a scaled-down
version of the previous plan." A dropped connection ended the retry loop at
once: the app ran yesterday's day, made lighter, and the user never knew why
the day was different.

**Root cause.** The retry loop was written for answers that came back wrong.
A call that never arrived was treated as a final answer.

**Fix.** A failure that comes and go is worth another call: a busy provider,
a broken gateway, a timeout, a dropped connection. A refusal is not: a wrong
key and a model that does not exist are the same answer twice, and those end
the loop at once. A call that never arrived is tried once more and then the
night falls back — the user is waiting, and three dead calls are three dead
minutes. The budget is otherwise unchanged: the night never makes more calls
than it was allowed to.

**Verification.** `tests/planner.test.ts` — the connection is tried again
and the plan is accepted; a refused request is tried once.

---

## B-381 — A cancelled call was reported as a broken provider

**File:** `src/ai/client.ts`, `src/ai/planner.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The client took an abort signal and then dropped it: a cancelled
call threw the platform's own abort error, which is not an `AIError`. The
planner caught it as a failed plan, ran yesterday's day as the fallback, and
the store wrote the starter plan over the day the user was living.

**Root cause.** The cancellation and the failure were the same thing in the
code, because the abort error was never turned into one of the app's own.

**Fix.** A cancelled call is now an `AIError` with `cancelled` set. The
planner returns it as a cancellation: no fallback, no starter plan. The day is
left exactly as it is.

**Verification.** `tests/provider.test.ts` — the cancelled call says so.
`tests/planner.test.ts` — the day is left alone.

---

## B-382 — A pasted endpoint was appended to itself

**File:** `src/ai/client.ts`, `src/ai/providerCompat.ts`
**Status:** Fixed

**Symptom.** People paste the whole endpoint from the provider's own page:
`https://api.example.com/v1/chat/completions`. The app asked for
`.../chat/completions/chat/completions` and the provider answered 404 for a
request that was perfectly formed.

**Root cause.** The path was always appended.

**Fix.** The endpoint is read as it is: if it already ends in
`/chat/completions`, it is used as it stands. The scheme is filled in as
well — `api.example.com` becomes `https://api.example.com`, and a local
model becomes plain http.

**Verification.** `tests/providerCompat.test.ts` — the endpoint is asked for
once.

---

## B-383 — An address that is not an address was "ready"

**File:** `src/ai/client.ts`, `src/ai/providerCompat.ts`, `app/settings.tsx`
**Status:** Fixed

**Symptom.** "Is there a model to talk to?" was answered by "is the endpoint
field empty?". A model name typed into the endpoint field was a ready
provider, and the night failed with the platform's words.

**Root cause.** The check was emptiness, not address.

**Fix.** The endpoint has to be an address the app can call: http or https,
and a host. A host that was written without a scheme has to look like one — a
name with a dot in it, or the local machine — because a single word is a
model name in the wrong field. Settings says so next to the field.

**Verification.** `tests/providerCompat.test.ts`.

---

## B-384 — A review that never reached the model consumed the week

**File:** `src/ai/planner.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The weekly review is due once a week. When the call failed, the
app stamped the review as done anyway, so one dropped connection cost the
user a week of review — the stats, the needs map and the title all wait
another seven days.

**Root cause.** "The call ran" and "the call reached the model" were the same
thing.

**Fix.** The review says whether the model answered. An answer that did not
fit the shape is a review that ran: the week is spent, and the bad answer is
not retried. A call that never reached the model is not a review: the review
stays due, and the app tries again the next time it opens.

**Verification.** `tests/planner.test.ts` — both answers are told apart.

---

## B-385 — The sleep was read with a method the oldest phones do not have

**File:** `native/system-native/SystemNativeModule.kt`
**Status:** Fixed

**Symptom.** The sleep minutes were worked out with `Duration.toMinutes()`.
That method arrived in Java 9, and Android only has it from API 29 — the app
supports API 26. On an Android 8 or 9 phone the call threw, the bridge
caught it, and the health summary came back empty. The sleep was silently
gone on the oldest devices the app runs on.

**Root cause.** The method was chosen for how it reads, not for what the app
supports.

**Fix.** The minutes are worked out in milliseconds, which every supported
phone has: `toMillis() / 60_000`.

**Verification.** None here: the Kotlin is compiled by CI, not by this
machine. The line is in `native/system-native/SystemNativeModule.kt` and the
API level is written down next to it.

---

## B-386 — A night of sleep was counted on both days

**File:** `native/system-native/SystemNativeModule.kt`
**Status:** Fixed

**Symptom.** Health Connect answers with the records that touch the window,
whole. A night from ten to six touched both days, and both days counted all
eight hours: the day said the user slept eight hours when they slept two,
and the night was counted twice in the world.

**Root cause.** The window was applied to the query and not to the records.

**Fix.** Every record is clipped to the window before it is counted. The
steps are shared out by the part that falls inside, and the sleep is measured
the same way.

**Verification.** None here: the Kotlin is compiled by CI. The clipping is in
`overlapMillis` in the same file.

---

## B-387 — The app that was in the foreground lost its minutes

**File:** `native/system-native/SystemNativeModule.kt`
**Status:** Fixed

**Symptom.** The usage digest counted an app's minutes from the moment it
came to the foreground to the moment it went to the background. When one app
took the screen from another without a background event — the screen was
locked, or the events were folded — the first app's time was measured from a
stale timestamp and came out as zero. The app the user actually spent the day
in was missing from the digest.

**Root cause.** The first app's time was measured from the last background
event, which is not the same moment.

**Fix.** The app that was in the foreground is credited until the moment the
next one took the screen. There was no idle gap in between either, so none is
counted.

**Verification.** None here: the Kotlin is compiled by CI.

---

## B-388 — The native decline pill was a frame

**File:** `native/system-native/InterruptOverlay.kt`
**Status:** Fixed

**Symptom.** design.md 3 — fills, not frames; no borders. The takeover's
second choice was an outline around nothing: a transparent pill with a
one-pixel stroke. Every other surface in the app is a fill, and the in-app
secondary button is a surface.

**Root cause.** The native overlay drew its own version of the pill.

**Fix.** The second choice is the same surface the in-app secondary button
is, and the stroke is gone.

**Verification.** None here: the Kotlin is compiled by CI, and the takeover
needs a device to see.

---

## B-389 — The Planner section reported yesterday's answer

**File:** `app/settings.tsx`
**Status:** Fixed

**Symptom.** The line under the endpoint and the model said what was
*saved*. The user typed a new endpoint, saw "gpt-4.1 writes the day", and
pressed Save — and the line had been talking about the old model all along.
An endpoint that is not an address was accepted in silence.

**Root cause.** The line read the saved settings instead of the form in front
of the user.

**Fix.** The line reports what has been typed. An address the app cannot
call says so under the field.

**Verification.** None here: the screen needs a device. The rule it uses is
in `src/ai/providerCompat.ts` and is tested there.

---

## B-390 — A review that carried nothing was a review

**File:** `src/engine/reviewSchema.ts`
**Status:** Fixed

**Symptom.** Every field of the weekly review's shape is optional, so an
empty answer was a valid review. The model could answer `{}`, the app would
spend the week on it, and the world would learn nothing.

**Root cause.** The shape said what each field must look like and never said
that there has to be one.

**Fix.** A review has to carry at least one thing: a summary, a pattern, a
need, a stat, a title, a set, a class or a handoff. An answer with nothing
in it is a failed call.

**Verification.** `tests/reviewSchema.test.ts` — an empty review is refused.

---

## B-391 — The quiet tone did not pass the contrast bar

**File:** `src/theme/tokens.ts`
**Status:** Fixed

**Symptom.** design.md 17 promises that `text-3` passes on `space` and on
`surface-1`. Measured with the WCAG 2.1 relative luminance, `#867E73` reaches
4.45:1 on `surface-1`. The promise was under the bar by 0.05, so every quiet
caption written on a card was a little too quiet to read.

**Root cause.** The colour was picked by eye and never measured. Nothing in
the project held the palette to the rule the design states about it.

**Fix.** The quiet tone is `#8A8277`, which measures 5.11:1 on `space` and
4.70:1 on `surface-1`. The rule it has to keep is in `src/theme/contrast.ts`
and is checked by `tests/contrast.test.ts`.

**Verification.** `tests/contrast.test.ts` — every allowed tone/surface pair
reaches 4.5:1, and `text-3` is refused on `surface-2` and `surface-3`.

---

## B-392 — The palette's contrast was a claim in a document

**File:** `src/theme/contrast.ts`
**Status:** Fixed

**Symptom.** design.md 17 says which tones pass on which surfaces. Nothing in
the code knew that, so a new colour or a changed surface would have broken
the rule without anything saying so.

**Root cause.** The rule was written as prose in a design document and never
turned into anything the project could check.

**Fix.** The WCAG 2.1 arithmetic now lives in a pure module: the relative
luminance, the contrast ratio, the surfaces every tone is allowed on, and the
container and ink pairs that carry their own text. The test holds the palette
to the document.

**Verification.** `tests/contrast.test.ts` — the whole palette, tone by tone
and surface by surface.

---

## B-393 — The placeholder was read in the quiet tone

**File:** `src/components/Forms.tsx`
**Status:** Fixed

**Symptom.** An empty field showed its label in `text-3`, the tone the design
says "never carries required information". The placeholder is the only thing
that tells an empty field what it is.

**Root cause.** The placeholder was styled as decoration. It is text.

**Fix.** The placeholder is read in `text-2`, and on the bone letter panel it
is read in `ink`, because the dark ink is the readable one on bone.

**Verification.** The contrast rule is in `tests/contrast.test.ts`; the field
itself needs a device.

---

## B-394 — The floating label was read in the quiet tone

**File:** `src/components/Forms.tsx`
**Status:** Fixed

**Symptom.** The floating label started in `text-3` and brightened to `text-2`
on focus. A field that is not yet focused was named in the one tone the
design says is never allowed to carry information.

**Root cause.** The label was drawn as a picture of the label. It is the
label.

**Fix.** The label starts at `text-2` and brightens to `text-1` on focus, the
same tones the field's own text is read in.

**Verification.** The contrast rule is in `tests/contrast.test.ts`; the field
itself needs a device.

---

## B-395 — The ranking's place was read in the quiet tone

**File:** `src/components/Ranking.tsx`
**Status:** Fixed

**Symptom.** The numeral that says which place a row is in was drawn in
`text-3`. The place is the answer: the user is ordering these.

**Root cause.** The numeral was treated as a decoration next to the label.

**Fix.** The numeral is read in `text-2`.

**Verification.** The contrast rule is in `tests/contrast.test.ts`; the list
itself needs a device.

---

## B-396 — The notice was silent

**File:** `src/components/Surfaces.tsx`
**Status:** Fixed

**Symptom.** The notice is the only thing that says a purchase went through.
It rose in, held and left, and a screen reader never heard any of it.

**Root cause.** The notice was a floating pill, drawn as a picture.

**Fix.** The notice is one accessible element with the polite live region, so
it is read when it appears.

**Verification.** The screen needs a device; the live region is a property of
the view, not a rule that can be checked here.

---

## B-397 — The progress bar had no name and no value

**File:** `src/components/Surfaces.tsx`
**Status:** Fixed

**Symptom.** `Progress` drew a track and a fill and said nothing. To a screen
reader it was a rectangle.

**Root cause.** The component was built as a picture of a bar.

**Fix.** The track is a progress bar with a name and a value, from 0 to 100.
The name is optional, so a bar that is only decoration stays out of the way.

**Verification.** The screen needs a device.

---

## B-398 — The Gate's pity bar was a hairline

**File:** `app/gate.tsx`
**Status:** Fixed

**Symptom.** The Gate drew its pity counter as a 6dp track with a fill inside
it. design.md 13.8 says progress is "a thick pill track at least 12dp tall.
Never a hairline bar."

**Root cause.** The bar was hand-drawn on the screen instead of using the
component the design defines, and the bar was the only progress on the
screen.

**Fix.** The Gate uses the shared `Progress`, which is 12dp, springs to its
value and carries the pity count for a screen reader.

**Verification.** The rule is design.md 13.8 and the component is in
`src/components/Surfaces.tsx`. The screen needs a device.

---

## B-399 — The level's progress was a caption nobody could hear

**File:** `app/you.tsx`
**Status:** Fixed

**Symptom.** The Core's label said "Rank E, level 4". The xp line underneath
said how far into the level the user was, and it was a caption: a screen
reader read the Core and moved on.

**Root cause.** The label named the state that was on the Core's shape and
left the rest of the state on a line of text.

**Fix.** The label carries the xp too: "Rank E, level 4, 120 of 300 xp".
design.md 22.3 rejects a level bar, so there is still no bar on the screen.

**Verification.** The screen needs a device.

---

## B-400 — The question's options were buttons, not choices

**File:** `app/question.tsx`
**Status:** Fixed

**Symptom.** Every option in a question card was announced as a button. A
multi-select option said "selected", a single-choice option also said
"selected" and was never selected, because tapping it answers and leaves.

**Root cause.** The options were written as pressables and given the default
role, so the card did not say what kind of answer it was asking for.

**Fix.** A single choice is a radio, several choices are checkboxes, and both
say "checked". The answer buttons say what they answer: "Answer, 3 selected",
"Answer, 40 minutes".

**Verification.** The screen needs a device.

---

## B-401 — The mood chips were buttons that could all be on

**File:** `app/complete-day.tsx`
**Status:** Fixed

**Symptom.** The mood row in the debrief was four buttons. A screen reader
heard four buttons and had to work out that only one of them was the mood.

**Root cause.** The chips were built as a generic chip with the generic role.

**Fix.** The chip takes the role it means. The mood chips are radios and say
"checked".

**Verification.** The screen needs a device.

---

## B-402 — The choices had no group around them

**File:** `src/components/Surfaces.tsx`
**Status:** Fixed

**Symptom.** Every choice in the app — the mode, the persona, the close time,
the plan length, the reveal time, the override — was a radio with no group
around it. A screen reader could not say "one of three", because it had no
way of knowing that only one of them could be on.

**Root cause.** The radio role was on the choice and the group role was
nowhere.

**Fix.** There is a `RadioGroup`, and every set of choices in the Awakening
and in Settings is wrapped in one.

**Verification.** The screens need a device.

---

## B-403 — The Market's Gate row had no name

**File:** `app/market.tsx`
**Status:** Fixed

**Symptom.** The row that opens the Gate was a button with no label of its
own. Its children were read, but the row was announced as "Gate 3 keys" with
no punctuation and no indication of what it did.

**Root cause.** The label was left to the children.

**Fix.** The row says "Gate, 3 keys".

**Verification.** The screen needs a device.

---

## B-404 — The permission cards had no name

**File:** `app/awakening.tsx`
**Status:** Fixed

**Symptom.** The Sight and Body cards in the Awakening were buttons with no
name. What they were and whether they had been granted were both only in the
text inside them, and a granted card said the same thing as a card that was
not granted until the word "Granted" was found.

**Root cause.** The card was built around its children and never named.

**Fix.** The card is named, and its state is part of the name: "Sight. Usage
Access. I see which apps hold your attention." and, once it is granted, the
same with "Granted" on the end.

**Verification.** The screen needs a device.

---

## B-405 — The Core named the picture, not the state

**File:** `app/interrupt.tsx`
**Status:** Fixed

**Symptom.** The Core on the interrupt screen was labelled "Interrupt". That
names the picture. design.md 17 asks for the state: "Quest in progress, 11
minutes left."

**Root cause.** The label was the name of the screen.

**Fix.** The label says what is happening: "The System is interrupting. A
quest is waiting for an answer."

**Verification.** The screen needs a device.

---

## B-406 — The planning status was never heard

**File:** `app/complete-day.tsx`, `app/return.tsx`
**Status:** Fixed

**Symptom.** The line under the Core changed from "Writing the next day." to
"Ready." while the screen sat there. Nothing was announced, so a screen reader
user was told nothing at all while the plan was written.

**Root cause.** The status was ordinary text in a layout that changed on its
own.

**Fix.** The status is a polite live region on both screens. The screen
reader hears the change when it happens.

**Verification.** The screens need a device.

---

## B-407 — The planning status was read in the quiet tone

**File:** `app/complete-day.tsx`
**Status:** Fixed

**Symptom.** The planning status was drawn in `text-3`, the tone the design
says never carries required information. "No plan yet." is required
information.

**Root cause.** The status was styled as a caption.

**Fix.** It is read in `text-2`.

**Verification.** The contrast rule is in `tests/contrast.test.ts`; the screen
needs a device.

---

## B-408 — The sheet's scrim was one enormous invisible button

**File:** `src/components/Forms.tsx`
**Status:** Fixed

**Symptom.** Every sheet drew a pressable over the whole screen to catch a
tap outside the sheet, and it was labelled "Close". A screen reader walked
into one enormous invisible button that covered everything, and the real
close action was behind it.

**Root cause.** The scrim was given a label because a pressable without one
is worse, rather than being taken out of the accessibility tree.

**Fix.** The scrim is for the finger and nothing else. It is not read. The
sheet's own close action is the one a screen reader finds.

**Verification.** The screens need a device.

---

## B-409 — The sheet's close action had the wrong name

**File:** `src/components/Forms.tsx`, `app/question.tsx`
**Status:** Fixed

**Symptom.** The question card is closed by tapping outside it, and that
skips the question. The sheet's close button said "Close", so a screen reader
user was told they were closing something when they were throwing the
question away.

**Root cause.** The sheet had one hard-coded name for its close action.

**Fix.** The sheet takes the name of its close action. The question card
calls it "Skip the question".

**Verification.** The screen needs a device.

---

## B-410 — The Space's line was cut off at 130% font scale

**File:** `app/index.tsx`
**Status:** Fixed

**Symptom.** The System line sits in a slot two lines tall. The slot was
sized in the unscaled line height, and the slot hides what does not fit, so
at 130% the second line of the line was cut off.

**Root cause.** A container's height is in dp and does not scale with the
system font size, but the text inside it does. The slot was fixed.

**Fix.** The slot is sized from the type scale and the current font scale, so
it always holds two lines of the text it is showing.

**Verification.** `tests/fontScale.test.ts` holds the rule. The screen needs
a device.

---

## B-411 — The input's label landed on the text at 130%

**File:** `src/components/Forms.tsx`, `src/theme/typography.ts`
**Status:** Fixed

**Symptom.** The label lifts 18dp out of the placeholder's place when the
field is focused. At 130% the text is 31dp tall instead of 24, so the label
came down on top of the text and the two were drawn on top of each other.

**Root cause.** The travel was a constant and the field was a fixed 56dp.

**Fix.** The field grows with the system font size, and the travel is worked
out from the type scale and the font scale so the label always clears the
text.

**Verification.** `tests/fontScale.test.ts` holds the rule. The field needs a
device.

---

## B-412 — The controls cut their labels off at 130%

**File:** `src/components/Button.tsx`, `src/components/Surfaces.tsx`, `src/components/Shell.tsx`, `app/gate.tsx`
**Status:** Fixed

**Symptom.** The buttons, the chips, the dock and the rarity pill all had a
fixed height. At 130% the label inside them was taller than the space it had,
and a long label on a button was cut off at any size.

**Root cause.** The heights were written as `height` where the design means
"at least this tall": design.md 13.1 gives a button a height of 60 and a
chip is a pill.

**Fix.** Every one of them is a `minHeight` with room to grow, so the shape is
the size the design asks for and grows when the text does.

**Verification.** The screens need a device.

---

## B-413 — A ranking row could overlap the row below it

**File:** `src/components/Ranking.tsx`
**Status:** Fixed

**Symptom.** The rows of a ranking are laid out on a fixed pitch so the drag
can be measured. A label that wrapped drew over the row below it.

**Root cause.** The rows are absolutely positioned at a fixed height and the
label was free to wrap inside them.

**Fix.** The label is one line. A long label is shortened rather than
overlapping its neighbour.

**Verification.** The screen needs a device.

---

## B-414 — The splash was held forever when a font failed

**File:** `app/_layout.tsx`
**Status:** Fixed

**Symptom.** The splash screen is held until the fonts are loaded. If a font
failed to load, `loaded` never became true, the splash was never hidden, and
the app was a black screen with no way out.

**Root cause.** The layout waited for a success and had no answer for a
failure.

**Fix.** The app opens when the fonts are loaded *or* when they have failed.
A font that failed means the system sans stands in, which is what design.md
5.3 asks for.

**Verification.** The screen needs a device.

---

## B-415 — The font fallback was a token nothing used

**File:** `src/theme/typography.ts`, `src/components/Text.tsx`
**Status:** Fixed

**Symptom.** design.md 5.3 asks for a system sans when the web font is not
ready. The token existed and nothing read it: every piece of text named a
web font whether or not it was there.

**Root cause.** The token was written and the text never asked.

**Fix.** The text asks whether the fonts are there and uses the system sans
when they are not. The type scale is now a pure module, so the rule can be
tested, and the font files and the loading live in their own modules.

**Verification.** `tests/fontScale.test.ts`; the fallback itself needs a
device.

---

## B-416 — The overlay was decoration to the screen reader

**File:** `native/system-native/InterruptOverlay.kt`
**Status:** Fixed

**Symptom.** The native takeover is its own window over another app. Its rule
was read as content, and the window did not say that its contents were worth
reading, so a screen reader could walk straight past the takeover.

**Root cause.** The overlay was built as a picture.

**Fix.** The rule is not important for accessibility, and the window is.

**Verification.** The overlay needs a device.

---

## B-417 — The grain's drift shrank every time the app came back

**File:** `src/components/Background.tsx`
**Status:** Fixed

**Symptom.** The background grain drifts out and comes back over sixteen
seconds. Leave the app, come back, and the drift was smaller: it moved
between two points a few pixels apart instead of the full thirty-two. Leave
and come back a few more times and it stopped moving at all.

**Root cause.** The drift was a repeating animation that ran from its
current value to one and back. When the app went to the background the
animation was dropped where it stood, and the next one started from there
rather than from the beginning, so the range it covered was only what was
left of the old one.

**Fix.** The drift runs on a phase that wraps: 0 to 1 over the cycle and
back again. A phase is never reset, so a paused layer picks up the drift it
left, and the movement covers the whole range however many times the app
has been away.

**Verification.** `tests/motion.test.ts` — the phase wraps, never leaves the
space between zero and one, and the wave is the same at the wrap as it is at
the start. The screen needs a device.

---

## B-418 — The ambient layers moved at the display's refresh rate

**File:** `src/theme/motion.ts`, `src/hooks/useAmbientPhase.ts`
**Status:** Fixed

**Symptom.** design.md 17 says "Cap ambient layers at 30fps if needed." The
background and the Core are ambient layers: they move on their own, all the
time, and nobody asked them to. On a phone that draws at 120 hertz, the app
asked the compositor to move a full-screen texture 120 times a second, and
the Core to swell 120 times a second, for a movement of four pixels a
second.

**Root cause.** The ambient motion was written as repeating animations, and
a repeating animation runs at whatever rate the display runs at. There was
no clock and no cap.

**Fix.** Both ambient layers now share one clock. It is a frame callback on
the UI thread that advances a phase in capped steps, thirty times a second,
and it stops when the app is backgrounded, when the screen is not focused,
or when the system asks for less motion. The rule lives in
`src/theme/motion.ts` and the clock in `src/hooks/useAmbientPhase.ts`.

**Verification.** `tests/motion.test.ts` — thirty frames a second, a whole
cycle in the time the cycle asks for, and a step that is capped so a layer
does not jump when the app was away. The frame rate itself needs a device.

---

## B-419 — The ranking asked for a layout on every frame of the drag

**File:** `src/components/Ranking.tsx`
**Status:** Fixed

**Symptom.** A ranking row's place was animated by moving its `top`. The
rows are absolutely placed, so every frame of the movement asked Android to
lay the list out again — the one thing design.md 17 says not to do: "Animate
transforms and opacity on the UI thread. No layout-thrashing animations."

**Root cause.** The row's place and the drag were two different properties,
so the place was a layout and the drag was a transform.

**Fix.** Both are one transform now. The row's place and the finger's
movement are added together and applied as a single `translateY`, so the
list is laid out once and moved after that.

**Verification.** The screen needs a device.

---

## B-420 — The slider's fill asked for a layout on every frame

**File:** `src/components/SliderAnswer.tsx`
**Status:** Fixed

**Symptom.** The slider's fill was resized on every frame of the drag, so
the track laid itself out again and again while the thumb moved.

**Root cause.** The fill was given a width in percent and the width was
animated. A width is a layout property.

**Fix.** The fill is scaled from the left instead of resized. The track
clips it, so the round end the user sees is still the track's, and the drag
moves a transform rather than a layout.

**Verification.** The screen needs a device.

---

## B-421 — The dock restarted its fade on every touch

**File:** `src/components/Shell.tsx`
**Status:** Fixed

**Symptom.** Every touch anywhere in the app told the dock to wake, and
waking started a 160ms fade from one to one. The dock is awake most of the
time, so nearly every touch in the app started an animation that could not
change anything.

**Root cause.** The wake did not ask whether the dock was already awake.

**Fix.** The fade only runs when the dock is not already at full strength.
The three-second timer still resets on every touch, because that is the
rule: the dock fades when the user walks away from it.

**Verification.** `tests/touch.test.ts` holds the touch bus; the dock itself
needs a device.

---

## B-422 — The quest's countdown was a clock with a frozen second

**File:** `src/engine/timers.ts`, `app/quest.tsx`
**Status:** Fixed

**Symptom.** The quest screen shows the time left as a clock. The clock read
"12:00" for a whole minute, then "11:00", then "10:00". The seconds were
always zero, because the number it was given was a number of minutes
rounded up, multiplied by sixty.

**Root cause.** The screen had a minute count and a clock formatter, and it
fed the minute count to the formatter. The formatter was written for a
countdown that reads to the second, with a fixed slot so the digits do not
jitter, and it was never given seconds.

**Fix.** The engine now answers with the seconds that are really left, by
the same rule the minutes use: a window that pauses during the quiet hours
pauses in the seconds too. The words around the clock still round up to the
minute, because "11 minutes left" is what a person says.

**Verification.** `tests/timers.test.ts` — the countdown counts the seconds
that are left, and it never shows a second it does not have. The screen needs
a device.

---

## B-423 — The quest screen ticked every second of its whole life

**File:** `app/quest.tsx`
**Status:** Fixed

**Symptom.** The quest screen set a timer every second from the moment it
opened, whether or not a quest was on the clock. Every second the whole
screen was drawn again — the Core's canvas, the numeral, the cue — for a
countdown that was not running.

**Root cause.** The tick was started once, when the screen opened, and was
never tied to the thing that needs it.

**Fix.** The clock is the only thing that moves by itself on this screen, so
the tick belongs to the running quest. It starts when the quest starts,
stops when the quest is done, and the screen is drawn once more at the
moment it changes.

**Verification.** The screen needs a device.

---

## B-424 — The app's private life was in the phone's cloud backup

**File:** `app.json`
**Status:** Fixed

**Symptom.** The world holds the letter the user wrote, their goals, their
constraints, the things that fail on them and every day they have lived. The
memory holds the same in prose. Android copies all of that into the phone's
cloud backup, and into a device-to-device transfer, without asking anybody:
the app never said it, and the user never knew.

**Root cause.** Expo writes the backup attribute from the app config, and
the default is *true* — the app asked for the backup without meaning to.

**Fix.** The backup is off. `android.allowBackup` is `false`, so the world
and the memory stay on the phone that holds them.

**The trade-off, said out loud.** A new phone starts empty. The history does
not follow the user, and there is no export yet. plan.md 16.4 asks for the
data to be "kept on-device where possible" and says that privacy "matters
for trust and for Play Store review"; a habit app that copies the user's
letter into a cloud bucket is not what that asks for. The export is the
other half of the answer, and it is a later feature.

**Verification.** The manifest is written by the build: the attribute has to
be read in the generated `AndroidManifest.xml` on GitHub.

---

## B-425 — The key and the letter could go out in the clear

**File:** `src/ai/providerCompat.ts`, `src/ai/client.ts`
**Status:** Fixed

**Symptom.** The endpoint is a field the user types. Put
`http://api.example.com/v1` in it and the app would send the letter, the
goals, the constraints, the day's digest and the bearer token over a
connection anybody on the path can read. The app had no rule about it: it
asked the endpoint whether it could be called and nothing about how.

**Root cause.** The rules about an endpoint covered its shape — is it an
address, does it need a key, is it the user's own machine — and not its
security. Nothing asked whether the connection was encrypted.

**Fix.** The rule lives in `providerCompat.ts`, away from the network, so it
can be tested without a server:

- a remote endpoint has to be https. Plain http to somebody else's computer
  is refused before anything is sent, and the app says so;
- the bearer token is never put on a plain connection;
- a model on the user's own machine or network may answer in plain http,
  because the traffic never leaves the room.

The Settings screen says the same thing in words, before the user presses
Save, and names the host the day goes to.

**Verification.** `tests/provider.test.ts` — a plain remote endpoint is
refused before the fetch, the app does not call a model through it, and the
local ones are not refused; `tests/providerCompat.test.ts` — the rule
itself.

---

## B-426 — The plain key from an older install stayed in the app's files

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** The key lives in the secure store. An older version kept a copy
next to the endpoint, in the ordinary store, where it sat in plain text.
The app read that copy when the secure store could not be reached — and
never took it out. A user who had upgraded kept a credential in the app's
files that they believed was in the keystore.

**Root cause.** The fallback was written for a device that cannot reach the
keystore, and nothing ever cleaned up after it.

**Fix.** The ordinary store never holds the key. When the secure store
answers, the old copy is taken out of the ordinary store and thrown away;
when it cannot be reached, the old copy stays, because on that device it is
the only one there is.

**Verification.** `tests/persistence.test.ts` — the old copy is gone after a
load, and it stays when the keystore is broken.

---

## B-427 — "Save" could say nothing while the key was not saved

**File:** `src/state/persistence.ts`, `src/state/store.tsx`, `app/settings.tsx`
**Status:** Fixed

**Symptom.** The Settings screen has a Save button under the endpoint, the
model and the key. Pressing it wrote the settings and swallowed every
error: a device that refused the write looked exactly like a device that
took it. The line under the fields reported what the user had *typed*, so
the screen said "a-model writes the day" about a key that was never
written down.

**Root cause.** The write answered with nothing, so nobody could say
anything.

**Fix.** The write answers with the truth. The store passes the answer on
and the screen shows it: "Saved." or "The device refused the write."

**Verification.** `tests/persistence.test.ts` — the write says when the
device took the key and when it refused it.

---

## B-428 — The app asked for a permission it must not have and never asked for the one it needs

**File:** `app.json`, `src/services/notifications.ts`, `app/settings.tsx`
**Status:** Fixed

**Symptom.** Two things were wrong with the permissions.

The first: the app declared `android.permission.USE_EXACT_ALARM`. That
permission is reserved for alarm clocks and calendars — Google Play does not
give it to a habit app, and the app had no business asking for it. It
declared it to get the exact alarms it wanted without asking the user.

The second: it never asked for the permission it does need. On Android 12
and later, the morning notice is held back without
`SCHEDULE_EXACT_ALARM` and arrives at an approximate time. The plan is
revealed in the morning: a notice that lands at noon announces nothing.

**Root cause.** The permissions were copied in by habit. The exact-alarm
permission was never asked for, because the restricted one had been granted
instead, so the question never came up.

**Fix.**

- `USE_EXACT_ALARM` is gone. `SCHEDULE_EXACT_ALARM` stays: it is the
  permission the user grants, and the app asks for it where it matters —
  when the notices are turned on, and from a row in Settings that says
  whether it was granted.
- `RECEIVE_BOOT_COMPLETED` is gone from the app's own list. The
  notifications library declares it for its own receiver, so the app was
  asking for a second copy of a permission it did not use.

The battery exemption stays as it is: plan.md 5.4 asks for it by name, and
the app never depends on it — Complete Day is always the way out. Play
asks for a declaration for that permission, and the answer is in the
design: the day loop is the app's whole reason to exist, and the fallback
is a button.

**Verification.** The manifest is written by the build; the permission
question needs a device.

---

## B-429 — The interrupt read itself out on a locked screen

**File:** `src/services/notifications.ts`
**Status:** Fixed

**Symptom.** An interrupt says what the System noticed: "You have been
scrolling for 47 minutes", and the name of the quest it wants answered. The
notification carries both. On a locked screen — in a pocket, on a table, in
someone else's hands — Android showed the whole line.

**Root cause.** The channels were made with the default visibility, which
is public: whatever the notification says, the lock screen says it too.

**Fix.** The channels are private. On a locked screen the notification
shows the app's name and nothing else; the text is there when the phone is
in the user's hand.

**Verification.** A device.

---

## B-430 — The Settings screen never said where the day goes

**File:** `app/settings.tsx`
**Status:** Fixed

**Symptom.** The Settings screen showed the endpoint and the model as
fields. It never said what goes to them. Every night the letter, the
goals, the constraints, the answers and the day's digest go to that
address — and the screen, the one place the user goes to look after the
System, said nothing about it.

**Root cause.** The screen showed the *settings* and not the *deal*.

**Fix.** One line under the fields, in the plain voice the rest of the app
uses: "Your letter, your goals and the day go to *host*." A remote endpoint
in plain http says so too, and says that the app will not send the letter
to it.

**Verification.** The screen needs a device.

---

## B-431 — A model on the user's own network was treated as a stranger

**File:** `src/ai/providerCompat.ts`
**Status:** Fixed

**Symptom.** The model usually runs on the machine across the room, not on
the phone. A local server on a home network is written as
`http://192.168.1.10:11434/v1`, and the app did not know that address: it
asked for a key, it made the address https, and the call failed against a
server that had no certificate. The user was told the model was not
configured.

**Root cause.** "Local" meant four hard-coded names: `localhost`,
`127.0.0.1`, `10.0.2.2` and anything ending in `.local`. The private
ranges of a home network were not among them.

**Fix.** The rule is now the address itself: the loopback range, the
private ranges (10/8, 172.16/12, 192.168/16), the emulator's host and a
`.local` name are all the user's own. A model there needs no key and may
answer in plain http. A public address that merely begins with a number —
`10.example.com` — is still somebody else's computer.

**Verification.** `tests/providerCompat.test.ts` — the private addresses are
the user's own, the public ones are not, and the rule holds for the plain
connection too.

---

## B-432 — The keyboard was invited to remember the key

**File:** `app/settings.tsx`
**Status:** Fixed

**Symptom.** The API key field was a password field and nothing else. The
keyboard was still free to offer to remember it, fill it in from a saved
credential, or "correct" it; and the endpoint and model fields were
ordinary text fields, so the keyboard capitalised the first letter of an
address and corrected a model name into a word.

**Root cause.** The fields were made by default and the defaults are for
prose.

**Fix.** The key is a credential: no autofill, no suggestions, no spell
check, no correction, no capitals. The endpoint and the model are
addresses, not sentences: no capitals, no correction, no spell check.

**Verification.** A device with a keyboard that learns.

---

## B-433 — The override's line in Settings did not say what the rules did

**File:** `src/engine/overrides.ts`
**Status:** Fixed

**Symptom.** The Settings screen listed the four overrides with one line
each. The line for "Sick" said "No stakes, no interrupts, a lighter day."
The rules behind it also silence the question cards. The line for "Leave me
alone" said "No interrupts, no questions, no notices" and left out the
stakes. The user turned on "Sick" expecting a quiet day and a card about
the day's focus appeared at two in the afternoon.

**Root cause.** The lines were written by hand next to the rules and never
compared with them. The rules are in `overrideRules`; the lines are
strings in a table in the same file.

**Fix.** The lines now say what the rules do, and the test reads the rules
and the lines together: every override that silences the questions says
so, every override that voids the stakes says so, and the override that
keeps the interrupts for the evening says "evening" rather than "later".

**Verification.** `tests/overrides.test.ts` — the copy and the rules are
read by the same test, so the next override cannot be added without its
line agreeing with it.

---

## B-434 — The safety floor was written down twice, and the constant was dead code

**File:** `src/ai/prompts/frozen.ts`
**Status:** Fixed

**Symptom.** The frozen prompt ended with the safety floor, written out in
full. A few lines above it, the module exported `SAFETY_FLOOR_PROMPT` with
the same text — and nothing imported it. The floor was in the prompt and
in a constant, and the constant was a copy nobody read.

**Root cause.** The constant was written to be the one place the floor
lives, and the prompt was written out by hand before the constant existed.

**Fix.** The constant is the floor, and the prompt is built around it. The
text appears once in the file, and the test checks that it appears once in
the prompt too — two floors can drift apart, and a floor that has drifted
is no floor at all.

**Verification.** `tests/frozenPrompt.test.ts` — the floor is in the
prompt exactly once, it is the last section, and it says the four things
the plan asks for.

---

## B-435 — The persona guides never said that the voice does not change the rules

**File:** `src/ai/personas.ts`
**Status:** Fixed

**Symptom.** The frozen prompt says "Personas change voice, naming and
framing. They never change rules." The guides themselves, which are read
alongside the frozen prompt, did not. A model reading only the guide — the
weekly review builds its system prompt from the guide — had nothing in it
saying that the sarcastic persona does not get its own economy.

**Root cause.** The guide was written as a voice description and the rule
lived one level up.

**Fix.** Every guide says it: "Same bounds, same rules, same economy."

**Verification.** `tests/personas.test.ts` — every guide carries the rule,
and none of them may call the user a failure.

---

## B-436 — A ranking could show the same option twice

**File:** `src/components/Ranking.tsx`, `src/domain/answers.ts`
**Status:** Fixed

**Symptom.** The ranking's order is the user's order, and then the rest in
the order the model wrote them. The user's order is stored in the world,
and a card whose answer was written twice — by a model, by a restore, or
by two answers merged — put the same row on the screen twice. The second
copy could not be moved on its own: moving one moved the other.

**Root cause.** The order was built by filtering the user's order and
appending the rest, and nothing removed a repeat.

**Fix.** The rule lives in `rankingOrder` and drops the repeat: an option
appears once, in the place the user put it. The component draws what the
rule decides.

**Verification.** `tests/answers.test.ts` — the order never repeats, never
loses an option and never keeps an id that is not an option.

---

## B-437 — The rule that decides whether a plan waits was in the store

**File:** `src/state/store.tsx`, `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** Whether a plan waits in the book or goes on the stage is the
difference between a morning that opens with a day and a morning that
opens with an empty screen. The rule was a private function inside the
store: a question about the world's state, answered in the place that acts
on the answer, and not checkable by anything.

**Root cause.** The rule was written where it was first needed and never
moved.

**Fix.** It is a selector now, beside the other questions about the
world, and the store asks it.

**Verification.** `tests/selectors.test.ts` — a later day waits, a gone
day does not, and today's plan waits only while the morning is held and
the user has not woken.

---

## B-438 — The tone rules were written inside the components

**File:** `src/components/Surfaces.tsx`, `src/components/Button.tsx`,
`src/theme/surfaces.ts`
**Status:** Fixed

**Symptom.** Which colour a chip, a notice, a numeral, a card, a selected
shape or a button is painted in was decided by a function inside the
component that draws it. The rules could not be read without a renderer,
and they could not be compared with each other: nothing stopped a second
place from painting a reward in the clay that means a stake.

**Root cause.** The tone was written next to the drawing, which is where a
colour usually goes.

**Fix.** The tones live in `src/theme/surfaces.ts`, without a renderer
beside them, and the components draw what they decide. The clay law is
now checkable: only the stakes may be painted in it.

**Verification.** `tests/surfaces.test.ts` — the clay law, the bone law,
and the rule that a chip's text is never the colour of its own fill.

---

## B-439 — The font map could not be checked against the type scale

**File:** `src/theme/fontFiles.ts`
**Status:** Fixed

**Symptom.** The map of font files to family names was built with
`require` calls on the raw `.ttf` paths. The map is the thing that has to
agree with the type scale — a family the scale names and the files do not
have is a piece of text drawn in a face Android cannot find — and it could
not be read by a test, because a font file is not a module.

**Root cause.** The files were reached by their path instead of through
the package that ships them.

**Fix.** Each file now comes from its package's own module, which is how
those packages are meant to be used, and the map is ordinary code.

**Verification.** `tests/fontFiles.test.ts` — every family the scale names
has a file, every file is one the scale names, and the display steps use
the display face.

---

## B-440 — The design's laws were in a document and nothing held them

**File:** `tests/designLaws.test.ts`
**Status:** Fixed

**Symptom.** The design's first laws are "No borders" and "No ALL CAPS",
and its iconography says "No emoji anywhere in the UI". They were true
today. Nothing in the project would have said so tomorrow: a border in a
style sheet, a shouted label in a string and an emoji in a copy are
invisible to every other kind of test, and the laws were a paragraph in a
document.

**Root cause.** The laws were written for the design, not for the code,
and no one turned them into checks.

**Fix.** The laws are read against the sources: no border, no uppercase
transform, no shouted label in any string, no emoji, no console, and the
key nowhere near the memory layer. The icon set is checked too: a glyph
named in the union and not drawn is a blank button.

**Verification.** `tests/designLaws.test.ts` — eleven checks over every
source file in `src/` and `app/`.

---

## B-441 — The notices, the bridge and the haptics had no tests at all

**File:** `src/services/notifications.ts`, `src/native/index.ts`,
`src/services/haptics.ts`, `src/services/interrupts.ts`
**Status:** Fixed

**Symptom.** The parts of the app that touch the device were written and
read, and nothing checked them. The channels are private; the exact-alarm
permission is asked for where the notices are turned on; the bridge
degrades safely when the native side is missing; the haptics switch
actually stops the haptics; the interrupt falls back from the overlay to
the takeover to the notification, in that order. All of it was correct and
all of it was held by nothing.

**Root cause.** The pass before this one read these files against the
document and found them right. Reading is not holding.

**Fix.** Each one now has a test: the channels and their privacy, the
scheduled notices and their withdrawals, the exact-alarm question, the
bridge with and without the native module, the haptics switch and the
heavy-then-success pair, and the interrupt's three delivery paths.

**Verification.** `tests/notifications.test.ts`, `tests/native.test.ts`,
`tests/haptics.test.ts`, `tests/interrupts.test.ts` — 88 tests.

---

## B-442 — The count-up easing was written inside the hook

**File:** `src/hooks/useCountUp.ts`, `src/theme/motion.ts`
**Status:** Fixed

**Symptom.** The number that counts up is eased with a cubic deceleration
written inside the hook. The same family — effects, decelerating, never
overshooting — is the rule the springs and the fades are built from, and
it was in two places: one written down, one typed in.

**Root cause.** The easing was written where it was first needed and never
joined the motion rules.

**Fix.** The easing is `effectsEase` in the motion rules, and the hook
asks for it.

**Verification.** `tests/motion.test.ts` — it starts at the old number,
ends at the new one, never overshoots and slows down as it goes.

---

## B-443 — The font family was chosen inside the text component

**File:** `src/components/Text.tsx`, `src/theme/typography.ts`
**Status:** Fixed

**Symptom.** Which face a piece of text is drawn in was decided by a
ternary inside the text component: the web family when the fonts loaded,
the system sans otherwise. Every piece of text in the app asks the same
question, and the answer was in the one place that draws them.

**Root cause.** The rule about the fallback belongs to the type scale,
and it was written next to the drawing.

**Fix.** The rule is `fontFamilyFor` in the type scale, and the component
asks it.

**Verification.** `tests/fontScale.test.ts` — the scale's own rules hold,
and the font map agrees with it.

---

## B-444 — The theme's barrel could lose an export without anyone noticing

**File:** `src/theme/index.ts`
**Status:** Fixed

**Symptom.** The app imports its colours, its springs and its rules
through the theme's barrel. The barrel is a list of `export *` lines, and
a line that went missing would take a whole family of names with it. The
names are used at a hundred places, and the compiler would have said
nothing until the screen that used one was opened.

**Root cause.** The barrel was a convenience with no check on it.

**Fix.** The test reads every part of the theme and asks the barrel for
the same names: nothing may be lost on the way through, and nothing may
be in the barrel that the parts do not have.

**Verification.** `tests/themeBarrel.test.ts` — five parts in, five parts
out.

---

## B-445 — A rewrite wrote its quests over another day's quests

**File:** `src/engine/world.ts` (`amendPlan`), `src/engine/planIds.ts`
**Status:** Fixed

**Symptom.** The model writes the same quest ids every day — "f1", "q1" —
and the world keeps one runtime table, so the engine gives every day its
own ids when it goes live (`uniquePlanIds`). A mid-day rewrite did not.
The rewrite's quest landed on the id the closed day before it still held,
and the two days shared one record of what the user did: the closed day's
quest showed as running, and the live day's quest was the closed day's
work.

**Root cause.** The id namespacing was written for the day that goes
live, and the rewrite — which brings a whole new plan into a live day —
was never given it.

**Fix.** The rewrite is namespaced against the book before it is applied,
by the same rule the day that goes live uses. The day being rewritten is
left out on purpose: an id that matches one of its own live quests means
the same quest, and the rewrite's version of it is dropped as before.

**Verification.** `tests/planIds.test.ts` — a rewrite that brings "f1"
into a day that sits beside a closed day gets an id of its own, and the
quest it brought has a runtime of its own. `tests/fuzz.test.ts` plays a
week at random and asks after every action whether the world is still a
world.

---

## B-446 — A day could be closed twice, and the day was written down twice

**File:** `src/engine/world.ts` (`closeDay`)
**Status:** Fixed

**Symptom.** The close writes the day's digest, and the digest is what
the planner and the weekly review read. Closing a day that was already
closed wrote a second digest for the same date: the day was counted twice
in the calibration, twice in the review's week, and twice in the history
the app shows.

**Root cause.** The day state machine allows a state to move to itself,
so `closed → closed` was a legal transition, and the close took it.

**Fix.** A day is closed once. The close refuses a day that is already
closed and hands back the world it was given.

**Verification.** `tests/world.test.ts` — the second close changes nothing
and the history holds one digest. `tests/invariants.test.ts` — two digests
for one date is a broken world, and the rule that catches it is named.

---

## B-447 — A day could be opened twice, and the work of the day was thrown away

**File:** `src/engine/world.ts` (`activatePlan`)
**Status:** Fixed

**Symptom.** Going live hands the day a fresh set of runtimes. Opening a
day that was already live therefore threw away the work the user had
already done — a quest that was running went back to being offered — and
opening a day that was closed reopened it, so the day could be closed a
second time and written down twice.

**Root cause.** The engine had no rule for a day that goes live twice.
The screen checked before it called, and the engine did not.

**Fix.** A day goes live once. plan.md 5.3: `planned → active → closed`,
and `closed` has no way out.

**Verification.** `tests/world.test.ts` — the second activation changes
nothing, the running quest is still running, and a closed day stays
closed with one digest.

---

## B-448 — A rewrite asked a card the user had already skipped

**File:** `src/engine/world.ts` (`amendPlan`)
**Status:** Fixed

**Symptom.** The user skipped a card. The System rewrote the day — the
model was asked to rewrite the day, not to invent a new one — and the
rewrite brought the same card. The card went back into the queue, and the
user was asked the question they had already dismissed.

**Root cause.** The rewrite took the model's cards as they came. A card
the user had skipped was in the day's skip list, and nothing read that
list when the rewrite's cards were queued.

**Fix.** A card the user skipped is never asked again, and a card that was
answered is not asked again either. The rewrite's cards are read against
both before they are queued.

**Verification.** `tests/world.test.ts` — the skipped card stays out of
the queue after a rewrite.

---

## B-449 — A rewrite spent more mid-day wakes than the day allowed

**File:** `src/engine/world.ts` (`amendPlan`)
**Status:** Fixed

**Symptom.** plan.md 14.3 caps the mid-day wakes at two a day. The screen
checked the cap before it asked the model, and the engine did not: a
third rewrite of one day went through, and the day's ledger said it had
spent three of two.

**Root cause.** The cap was enforced by the caller. The engine — the
thing that decides — was trusted to be called correctly.

**Fix.** The rewrite is a spend of the day's own budget, and the engine
spends it: a rewrite is refused when the day has spent its wakes. The
ledger and the day's counter are read together, so the two cannot
disagree about what is left.

**Verification.** `tests/world.test.ts` — the third rewrite of a day is
refused and the day stays at the cap. `tests/invariants.test.ts` — a
ledger over the cap is a broken world.

---

## B-450 — A card could be answered and skipped at the same time

**File:** `src/engine/world.ts` (`skipQuestion`)
**Status:** Fixed

**Symptom.** A card was answered. The user dismissed the sheet that
followed, and the card was written into the skip list as well. The world
then held a card that was answered and skipped: two records of one card,
and the memory could file it twice.

**Root cause.** The skip recorded itself without asking whether the card
had already been answered. The queue was cleaned either way; the list was
not.

**Fix.** A card that was already answered is not skipped. The answer
stands, and the card leaves the queue.

**Verification.** `tests/world.test.ts` — the answered card is not in the
skip list and the answer is still the one answer. `tests/invariants.test.ts`
— a card that is answered and skipped is a broken world.

---

## B-451 — The world had no way to say whether it was still a world

**File:** `src/engine/invariants.ts`
**Status:** Fixed

**Symptom.** The engine was pure and well covered by hand-written tests,
but it could not be asked whether its own result was a world. A purse
that went negative, a day that was open and closed at once, a plan that
was active and not in the book, a card queued twice — the app cannot
show any of them, and nothing said they could not happen. The tests
caught the bugs that were thought of; the ones nobody thought of waited
for a user.

**Root cause.** The rules of the world lived in the functions that
changed it, and none of them looked at the whole. A world is a
combination of a hundred decisions, and the combination was never the
thing under test.

**Fix.** One module now holds the rules about the world's own shape:
`worldViolations` asks whether a world is sound, `repairWorld` fixes
what can be fixed without guessing, and `isWorldConsistent` is the short
answer. The migration repairs the world as it reads it, so a
half-written file costs the field and not the history.

**Verification.** `tests/invariants.test.ts` — every rule is broken on
purpose and the rule that catches it is named. `tests/fuzz.test.ts` plays
a day and a week at random, with a fixed seed so a failure can be played
again, and asks after every action whether the world is still a world.
That is how B-445…B-450 were found.

---

## B-452 — The tick queued a planning call every thirty seconds, and the queue grew without bound

**File:** `src/state/store.tsx`, `src/state/planQueue.ts`
**Status:** Fixed

**Symptom.** The app asks the model for a plan from more than one place: the
night, the morning, the screen that says there is nothing scheduled, and the
tick that keeps the day honest every thirty seconds. The calls were
serialised behind one promise, so a request that arrived while another was
running waited its turn instead of being swallowed.

With a model that is slow to answer, that rule was the problem. A call has a
ninety-second deadline, and the tick asks every thirty seconds: the queue
grew by one call every thirty seconds and drained by one every ninety, so it
grew. The app called the model forever, the planning indicator never came
off, and the day was never written — every call in the queue found the day
still missing and went to the model again.

**Root cause.** "One call at a time" and "one call per day" are two different
rules, and only the first one was written down. The second one was missing:
a request for a day that was already being written queued a second call
instead of joining the one in flight.

**Fix.** The queue is now explicit and lives outside the view
(`src/state/planQueue.ts`): one call at a time, and one call per day. A
request for a day that is already being written joins that call and shares
its result, so the tick's second, third and fourth asks cost nothing and end
when the first call ends. The queue drains: the day's entry is removed when
the call settles, and the next request for that day starts a fresh call.

**Verification.** `tests/planning.test.ts` — three callers, one call; the
queue is empty afterwards; a second call for the same day is possible once
the first is done; a failing call does not stop the next one.

---

## B-453 — A signal read that never answered kept the day from closing

**File:** `src/services/signals.ts`, `src/services/deadline.ts`
**Status:** Fixed

**Symptom.** Complete Day reads the shared usage digest and the health
summary before it closes the day, so the day's record carries the facts. The
two reads go to the device, and the day waited for them without a deadline.
A bridge that never answered — a Health Connect provider that hung, a
device that had killed the process the module was in — left the user on the
Complete Day screen with a day that could not be closed and no way to say
why.

**Root cause.** The native wrappers treat a refused call as "not granted",
but they cannot treat a call that never settles as anything at all. Nothing
in the path bounded the wait.

**Fix.** Every device call the day depends on is bounded
(`src/services/deadline.ts`). A read that runs out of time reads exactly
like a read that was not permitted: no usage, no health, and the day closes.
Four seconds is long enough for a slow Health Connect and short enough that
the screen does not feel stuck.

**Verification.** `tests/signals.test.ts` — a bridge that never answers
gives no digest, and the day is not held.

---

## B-454 — The interrupt delivery could wait forever on the device

**File:** `src/services/interrupts.ts`, `src/services/deadline.ts`
**Status:** Fixed

**Symptom.** The interrupt is the System talking, and it has to arrive. The
delivery asks the device whether the overlay is allowed, shows it, posts a
notification and then opens the takeover route. The first three steps are
calls to the device, and the delivery waited for them without a deadline: a
bridge that did not answer left the interrupt undelivered, and the route
that always works was never opened.

**Root cause.** The same missing bound as B-453, on the other path that
reaches the device. The notification was wrapped in a `catch`, which handles
a refusal and not a promise that never settles.

**Fix.** The overlay attempt and the notification are both given a deadline
and a fallback: the overlay falls back to "not shown", the notification falls
back to "not sent", and the takeover route opens either way. A failure in the
overlay no longer takes the delivery down with it.

**Verification.** `tests/interrupts.test.ts` — an overlay that never answers
ends in the takeover, and a notification that never answers ends in the
takeover.

---

## B-455 — The store's wake guard read a different number than the engine

**File:** `src/state/store.tsx`, `src/domain/planning.ts`
**Status:** Fixed

**Symptom.** A mid-day wake is budgeted at two a day. The engine refused a
third one by reading the day's ledger and the day's counter together. The
store checked only the counter before it asked the model, so a day whose
counter said one and whose ledger said two passed the store's check, the
model was asked for a rewrite, and the engine threw the answer away. The
user was told nothing, and the call was paid for.

**Root cause.** The same number was written down twice, and the two copies
were not the same number.

**Fix.** One place now answers the question: `canRequestReplan` in
`src/domain/planning.ts` reads the counter and the ledger, and the store and
the engine agree on it. The rule is asked again after the call has waited
its turn, because the world moves while the call waits.

**Verification.** `tests/planning.test.ts` — a day whose ledger says two
wakes are spent is refused even when its counter says none, and the day that
is running is the only one that can be rewritten.

---

## B-456 — The worker did not write the closed day down before it asked the model, and it wrote its stale copy over the app's work

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** Two things went wrong in the background worker, and both were
about the same minute.

The first: the worker's own comment promised that everything it closes is
written down before it asks for anything, because a day that was closed and
not saved is a day that happens twice. The code did not do it. The close and
the plan were written once, at the very end, after the model call — and the
model call can take ninety seconds, which is long enough for the operating
system to kill a background task. The day was then lived twice.

The second: the worker read the world at the start, held that copy through
the model call, and wrote it back at the end. The app may have written the
world in the meantime — a quest cleared, a setting changed — and the
worker's stale copy threw that work away.

**Root cause.** The write was one write at the end, and the copy the worker
wrote was a snapshot taken a minute earlier.

**Fix.** The worker writes in two phases. The close is written down first,
before the model is asked anything, so a killed task cannot take the closed
day with it. Then the model is asked, and the world is read again before the
plans are written: the plans are staged into the fresh copy, so whatever the
app wrote while the model was thinking is still there. If the app has the
day open again, the app owns the world and the worker puts nothing down.

**Verification.** `tests/scheduler.test.ts` — the close is on the device
before the model is asked; a setting the app changed while the model was
thinking is still there in the last write, with the next day written on top
of it; and when the app has the day open again the worker leaves it alone.

---

## B-457 — The rules the store acts on were held by nothing

**File:** `src/state/store.tsx`, `src/domain/planning.ts`
**Status:** Fixed

**Symptom.** The store is the largest file in the app and it holds no
renderer test: the rules it acts on — may this day be planned, may this day
be rewritten — were written inline, inside two action functions, where no
test could reach them. The engine had the same rules in its own words, and
the two could drift apart without anything saying so. They did drift: see
B-455.

**Root cause.** A rule that lives inside a function that calls out to the
device is a rule nobody can hold. The app is one user on one phone, and the
rules that decide what the app asks the model for are the rules that decide
what the user pays for.

**Fix.** The questions moved to `src/domain/planning.ts`, beside the other
questions about the world: `canRequestPlan`, `canRequestReplan`,
`planWindow` and `wakesSpent`. They are pure, so a test asks them directly,
and the store asks the same questions the engine does. The queue that keeps
the calls apart moved to `src/state/planQueue.ts` for the same reason.

**Verification.** `tests/planning.test.ts` — every guard is broken on
purpose and the answer is named.

---

## B-458 — The plan schema accepted a mark that belongs to code

**File:** `src/engine/planSchema.ts`
**Status:** Fixed

**Symptom.** The Plan reveal plays once, and the mark that says it has played
lives on the plan. The schema accepted that mark: a plan that arrived from
the model with `revealShownAt` set kept it, and the app read the plan's own
mark as the truth. The reveal never played for that day. The user got a day
with no ceremony, and the mark said the ceremony was done — so the day could
never have it later either.

Every other code-owned field was already outside the schema: the plan's
lifecycle state, the fallback flag, the moment the day was amended and the
mark that says a market item was bought are all stripped from the model's
answer, because zod drops the keys the schema does not name. The reveal
mark was the one exception, and its own comment said so: "The model never
writes it."

**Root cause.** A field that is protected by a convention is protected until
the convention is broken. The schema is the one place where "the model never
writes it" can be enforced instead of promised.

**Fix.** The mark is not in the schema. A model that writes it loses it, and
the app's own mark is the only one that counts. The field stays on the
stored plan type, because the app writes it there.

**Verification.** `tests/contract.test.ts` — the schema strips the mark, the
validator never carries it, and the type-level assertions say which fields
the schema owns and which the app does.

---

## B-459 — An empty answer was a finished distillation

**File:** `src/engine/reviewSchema.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The Awakening asks the model to distil the user's letter into a
profile, a needs map, the first stats, titles and sets. Every field of that
answer was optional, so `{}` was a valid answer — and the engine stamped
the "distilled" mark whatever the answer was. The one distillation the
letter ever gets was spent on nothing: the model was called, the user paid
for the call, nothing was learned, and the mark said the letter had been
read. The letter was never read by the model again.

The weekly review had the opposite rule already: an answer with nothing in
it is a call that did not happen. The distillation did not.

**Root cause.** The rule was written for the review and never carried to the
other answer, and the engine kept the mark without asking whether anything
had been learned.

**Fix.** Two gates, one at each side. The schema refuses an answer that
carries nothing — an empty list of goals and a blank baseline are not facts
about a person, so they do not count. And the engine does not stamp the
mark unless the answer taught it something: a distillation that learned
nothing leaves the mark off, so the letter is read again when the model is
able to answer.

**Verification.** `tests/contract.test.ts` — the schema refuses an empty
answer and accepts one with a fact in it; the engine stamps the mark for a
fact and leaves it off for nothing.

---

## B-460 — The template taught the model a shape the schema refuses

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The nightly prompt is the shape the model answers in. Its
template showed a sealed event's quest and question as strings:
`"quest": "a whole quest object"`, `"question": "a whole question card
object"`. The schema wants objects there. A model that followed the template
wrote a string, the plan was refused, and the night paid for another call to
fix a mistake the prompt itself had taught. The refusal was correct — the
plan was not a plan — but it was the prompt's own fault.

The same line told the model that a sealed quest "carries ... reply lines",
which is not a field of a quest at all. The reply lines live in the plan's
`replyLines` map, keyed by the quest id, and a model that believed the line
would put them inside the quest, where the schema drops them.

**Root cause.** The template abbreviated the two biggest nested shapes to a
phrase, and the phrase sat where a shape had to be.

**Fix.** The template carries the shape: the quest skeleton and the card
skeleton are written out, in the same form as the rest of the template. The
line about the sealed quest says where its reply lines live.

**Verification.** `tests/contract.test.ts` and `tests/prompts.test.ts` — the
template teaches `"quest": {` and `"question": {`, and it never teaches the
string that the schema refuses.

---

## B-461 — The identity vote was written every night and thrown away

**File:** `src/engine/types.ts`, `src/engine/digest.ts`, `src/memory/journal.ts`, `src/memory/files.ts`, `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** plan.md 7.1 and the frozen prompt require every quest to carry
an identity vote: "Every action is a vote for who you are becoming. Each
quest carries an identity vote." The model wrote one for every quest, every
night, and nothing read it. Not the digest, not the memory, not the next
prompt. The field cost tokens in every answer and produced nothing, and the
idea the plan calls the identity layer never reached the user.

**Root cause.** The vote was part of the quest's shape but was never given a
home in the day's record. A field with no home is a field that is written
and dropped.

**Fix.** The vote has a home now, and it is the same home the other parts
of the day have. The digest carries it, so the record of the day keeps what
the plan wrote. The journal writes the votes of the cleared quests into
`user/identity.md`, one line each, trimmed like every other log. The
planning prompt carries the recent votes, so the votes the model writes
continue the same story instead of starting a new one every night.

No screen was added: design.md 15.11 gives the You screen the Core, the
stats, the titles and the history, and the identity is carried by the plan
the System writes next.

**Verification.** `tests/contract.test.ts` — the vote reaches the digest,
the memory and the next prompt.

---

## B-462 — A field on every quest that nothing read

**File:** `src/engine/planSchema.ts`, `src/engine/types.ts`
**Status:** Fixed

**Symptom.** The plan schema asked the model for a `sealed` flag on every
quest, and the plan type declared it. The engine marks a quest as sealed on
the runtime, not on the quest: the day knows a quest is sealed because the
runtime that runs it says so. The flag on the quest was never read. A model
could mark a visible quest as sealed and nothing would change, and every
answer carried a field that meant nothing.

**Root cause.** The flag moved to the runtime at some point and the old
place was left behind. Nothing could catch it: the schema and the type
agreed with each other, and both agreed with nothing.

**Fix.** The flag is gone from the schema and from the type. The runtime's
`sealed` is the one that is real. The type-level assertions in the contract
test now say that every field the schema names exists in the type and every
field the type names that the schema does not is a mark the app owns — so
this kind of drift cannot be committed again.

**Verification.** `tests/contract.test.ts` — the schema drops the flag, and
the compiler holds the schema and the type to the same set of fields.

---

## B-463 — The fallback day inherited the reveal mark of the day before

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** When the model cannot be reached and there is a day to fall
back on, the next day runs the previous day made lighter. That fallback was
built by spreading the previous plan — and the previous plan carried the
mark that says its Plan reveal has already played. The new day inherited the
mark, and the reveal never played for it: no ceremony, no plan shown, and
the mark saying the ceremony was done. The user saw the day without the one
moment the app is built around, and only on the nights the model was down.

**Root cause.** The fallback is a new plan for a new day, and it was built
as a copy of an old one. The copy carried the old day's marks: the reveal
mark and the moment the old day was amended.

**Fix.** The fallback drops both marks. It is a new day, and a new day has
not been revealed and has not been amended. The schema strips the reveal
mark as well, so the mark cannot come back through the model either.

**Verification.** `tests/contract.test.ts` — the fallback does not inherit
the reveal mark, neither directly nor through the validator.

---

## B-464 — The unlock window held one entry, so most unlocks never got their moment

**File:** `src/engine/world.ts`, `app/index.tsx`, `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** plan.md 20 lists the title-unlock window as a screen of its
own: the moment where a title or a class is announced. The world held that
moment in a single slot — `pendingUnlock` — and the weekly review may award
up to four titles at once. The first one got the window and the other three
appeared in the title list without a word.

It was worse than that in two directions. An unlock that arrived while
another one was waiting was dropped on the floor: the guard refused it
because the slot was taken, and it was never queued. And a class overwrote a
title that was still waiting, so the title's moment never played at all.

The user was told by the app that they had earned something, and the app
showed them nothing.

**Root cause.** One slot for a queue. The window was written as if a night
could only ever earn one unlock, and nothing checked whether that was true.

**Fix.** The window is a queue now. Every earned unlock is queued, the
Space plays them one after the other (the moment is keyed by the unlock, so
the next one gets its own beat), and the queue is read back from the device
in every shape it was ever written in — the queue, the single unlock of the
older versions and the title field before that.

**Verification.** `tests/world.test.ts` and `tests/progression.test.ts` — a
review that earns three titles plays three moments, an unlock that arrives
while another waits is kept, and a class queues behind the titles. The
migration is covered in `tests/persistence.test.ts`.

---

## B-465 — A bought xp boost did not apply to a partial completion

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The market sells an xp boost: "Multiplies xp by 1.5 for 60
minutes." A quest that was cleared in full inside that window paid the
boosted xp. A quest that was half done in the same window did not: the
partial paid half the written reward and the boost was not applied at all.

The user bought the boost, the window was running, and the half-finished
quest paid the same as it would have paid without it. The market's own
promise was true for one of the two ways a quest can end.

**Root cause.** The boost was applied where the reward was built, and the
partial built its reward on its own. Two paths to the purse, one rule
applied to one of them.

**Fix.** The partial goes through the same boost as the complete quest. The
boost is applied to the xp the quest pays, whatever the quest paid in full
or in part.

**Verification.** `tests/progression.test.ts` — a partial inside the boost
window pays thirty xp where it would have paid twenty, and a partial after
the window pays twenty.

---

## B-466 — The shard exchange could sell a collectible the user already had

**File:** `src/engine/gates.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The shard exchange is the sink for duplicates: the shards come
from the collectibles the user already has, and the shards buy a guaranteed
pick. The guaranteed pick did not check what the user already had. When the
pool's only rare entries were already won, the exchange paid out a
duplicate, the duplicate came back as shards, and the shards were fewer
than the exchange cost.

The user paid shards for the same collectible twice and got a part of the
money back. The market's own line — "Trades shards for one rare or better
collectible" — was not true.

**Root cause.** The exchange drew from the pool; the collection was not
part of the question. The duplicate was handled afterwards, by the code that
turns a duplicate into shards, and by then the shards were already spent.

**Fix.** The exchange picks a rare-or-better collectible the user does not
hold, and the market refuses the purchase when the pool has nothing new to
give: the shards stay in the purse.

**Verification.** `tests/progression.test.ts` — the exchange never draws an
owned item, gives nothing when every rare entry is already won, and the
purchase is refused with the shards still in the purse.

---

## B-467 — The market offered a Buy for items the code could not deliver

**File:** `app/market.tsx`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The shelf showed what the plan had written, and the sheet
offered a Buy for it. The engine, though, checks what it can actually
deliver before it takes the money: a reroll for a quest the day no longer
has, a rest-day pass for a day that is not in the book, a cooldown lift
when nothing is cooling down. Those purchases were refused — correctly, and
with a good reason — but only after the user had tapped Buy and the sheet
had closed. The refusal came back as a floating pill over the shelf.

The button was offered for something that could not be bought, and the user
was told afterwards that it could not be bought.

**Root cause.** The screen filtered the shelf by what the code supports in
general, and not by what the code can deliver right now. The check that
answered the question existed; nobody asked it before the money was
offered.

**Fix.** The sheet asks the engine before it offers the purchase. When the
engine refuses, the sheet says the same reason and the Buy waits. The
shelf still shows the stock — the item may become deliverable later, and
the design keeps the shelf a shelf — but the button is honest.

**Verification.** `tests/progression.test.ts` covers the engine's refusals;
the screen reads the same function, so the two cannot disagree.

---

## B-468 — The market could sell an xp boost that does nothing

**File:** `src/engine/validator.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The validator held the ceiling of an xp boost — 1.5x for sixty
minutes — and no floor. A boost of 1x, or one that lasted no time at all,
passed. The code clamps the multiplier to one and the clock to an expired
one, so the boost did nothing: the coins were spent and the xp was not
multiplied.

The market had a rule for this already — "a purchase that delivers nothing
is a purchase that steals" — and it was applied to the reroll, the pass and
the lift, but not to the boost.

**Root cause.** A ceiling without a floor. The rule was written for the
effects that point at something, and the effect that changes a number was
left out of it.

**Fix.** The validator refuses a boost that multiplies nothing or that
lasts no time, and the market refuses to sell one at the point of sale. The
bounds stay in the validator rather than the schema, because the validator
can say why in words the model can act on.

**Verification.** `tests/progression.test.ts` — the validator refuses the
dead boost with a readable issue, and the market refuses to sell it.

---

## B-469 — The streak shield's rule lived in two places, and one never ran

**File:** `src/engine/economy.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A streak shield absorbs one missed day. The rule was written
twice. The engine could absorb a loss with a shield: the whole penalty
vanished, the shield was spent, and the answer said it had been absorbed.
The world had its own copy: the day was marked missed, the shield was
spent, the streak survived and the penalty was skipped.

Only the world's copy ever ran. The engine's copy was unreachable — the
world checked for a shield before it ever asked for a penalty — and it was
covered by a test, so it looked alive.

Two copies of one rule is how they drift: a change to one of them would
have been a change the user could not feel, and the test would have kept
passing.

**Root cause.** The shield was moved from the engine to the caller at some
point, and the engine kept its version.

**Fix.** The rule lives in the engine, where the missed day is priced
(`missedDayPenalty`), and the world asks it. The loss itself knows nothing
about shields: a quest stake is never absorbed by a shield the user bought
for a missed day.

**Verification.** `tests/progression.test.ts` — the engine absorbs the
missed day in every mode, and a plain loss leaves the shield alone.

---

## B-470 — The market module carried a second, unused copy of the effect rule

**File:** `src/engine/market.ts`
**Status:** Fixed

**Symptom.** The market module owned the money — the price bounds and the
purse — and it also owned a second copy of what a bought item *does*. That
copy knew about one item: the streak shield. A reroll, a pass, a boost, a
lift and the shard exchange all fell through it untouched.

Nothing called it. The real rule lives in the world, where an item can
change the day, the quests and the collection. The dead copy was a trap:
the next person to reach for it would have granted a shield for a boost.

**Root cause.** The effect rule was split across two modules and the half
that was easy to write stayed behind.

**Fix.** The copy is gone. The module says what it owns: the money. What a
bought item does belongs to the world.

**Verification.** The typecheck carries `--noUnusedLocals`, and the
compiler holds every export to a caller.

---

## B-471 — The set completion reward was promised every week and never paid

**File:** `src/engine/gates.ts`, `src/engine/world.ts`, `src/memory/journal.ts`, `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** plan.md 9.4: "Completion rewards. Finishing a set grants a
title, a rank-up trial or a new quest chain." The weekly review wrote a
`completionReward` for every set it invented, the planning prompt carried
it to the next night as "finishes with: ...", and the world never checked
whether a set was ever finished and never granted anything.

Finishing a set — six to twelve pulls, the longest thing in the collection —
was worth nothing. The promise was written down every week and paid never.

**Root cause.** The reward was a field the model filled in and nobody read.
There was no rule for "the set is finished" outside the Gate's own choice
of which pool to open, and no path from a finished set to a title.

**Fix.** The reward is paid. A finished set grants a title, and the title
is code's: the keeper of the set the user just finished, carrying the line
the review wrote for it. The title waits for the unlock window like every
other unlock, and the world bible holds it with every other title.

A set is finished when the user has won every entry of it. The set's size
is its contract — six to twelve entries — and the pool is only what is up
for grabs tonight, so the size never shrinks with the pool: a set of six
that tonight holds two of its entries is not finished at two.

The prompt was taught what the reward is: the completion reward is the line
the title carries, not a description of a reward. The world's titles are
written down by one writer now, so a title from the Awakening, from a
review and from a finished set all land in the same place.

**Verification.** `tests/progression.test.ts` — a set is finished when
every entry of it is won, the title is granted when it happens, the title
is granted once, it waits for its window, and a set that still owes entries
is not finished.

---

## B-472 — The level curve froze at 101 and the progress line went stale

**File:** `src/engine/budgets.ts`, `src/engine/economy.ts`, `app/you.tsx`
**Status:** Fixed

**Symptom.** The level curve was a table of a hundred entries. Past it the
level stopped counting: `levelForXp` walked the table and gave up at 101, no
matter how much XP the user earned. The XP floor stopped rising with it, so
the floor a penalty may not cut through froze at the same place.

The visible symptom was the line under the Core on the You screen. At level
101 and beyond it read "12,340 of 972,360 xp" — more progress than the level
needed, because `levelProgress` fell back to the last row of the table for
the cost while the XP kept climbing past it. The screen said the user had
earned more XP than the level could hold.

**Root cause.** The curve was a fixed table and the level maths read the
table's *length* as the world's highest level. The exponential curve also
outgrows the table: the hundredth level would need more XP than a 64-bit
integer holds, so the table was the only thing keeping the numbers finite —
and it kept them finite by stopping the level count.

**Fix.** The curve is a function with a ceiling, and the level maths reads
the function, not a table. The cost of a level still grows by 1.35 every
level, but it stops at a million XP, so the totals stay exact and the levels
never stop counting. Past the cap every level costs the same and the totals
go in a straight line.

`xpAtLevel` and `levelForXp` are now closed-form over that curve: the
totals up to the cap are a table, past it the levels are a line. The level
of a large XP pool is found with a binary search, so a pool of a billion XP
costs the same as a pool of a hundred.

The old hundred-entry table is gone from the module. Nothing read it, and
leaving it there would have invited the next reader to trust a table again.

**Verification.** `tests/economy.test.ts` — the level keeps counting long
past the old cap, the level floor keeps rising with the level, the progress
line always fits inside the level it names, the cost of a level is capped,
and the level of a level of XP round-trips for levels on both sides of the
cap.

---

## B-473 — The frozen prompt named tools the app does not have

**File:** `src/ai/prompts/frozen.ts`, `src/memory/tools.ts`
**Status:** Fixed

**Symptom.** plan.md 15 calls the frozen prompt "the product's core asset",
and plan.md 14.4 gives it a tool contract to carry. The prompt carried one,
written by hand:

> Validated: submit a plan, propose a stat, set or class. Code checks bounds
> and requires a prior read of the world bible.
> Gated: interrupts, hidden quests, class changes.

The app had no such tools. The tool layer has `proposeStat` and
`proposeSet`; there is no plan-submit tool (the plan is the answer the model
gives), no class tool, and no gated class change. The "prior read of the
world bible" was never asked for either: the layer requires a prior read of
*the file that is being written*, which is a different rule and a stricter
one.

So the prompt told the model about a contract the app did not have. A model
that read it would reach for tools that do not exist, and the next person to
read the prompt would believe the app had a plan-submit path and a class
tool.

**Root cause.** The contract was written twice — once as prose in the
prompt, once as code in the tool layer — and nothing kept the two together.
The prompt is the one text that is cached and sent unchanged, so it is also
the one that ages worst.

**Fix.** The contract lives in the tool layer now, next to the tools, and
the prompt writes it out from there. The prompt cannot name a tool the app
does not have, and it cannot leave one out.

The tier rules were made true as well as accurate. The validated tier now
says what code actually checks: a proposal is accepted only after the file
it changes has been read. The gated tier names the gated acts the app has —
an interrupt, a hidden quest, a question card, a mid-day wake and a class
change (B-475) — and the class change is now a real gate.

**Verification.** `tests/frozenPrompt.test.ts` — the contract names every
tool the layer has and no tool it does not, every act in the contract is
written into the prompt, the tiers keep their order, and the prompt no
longer promises a read of a file no tool asks for.

---

## B-474 — The weekly cap comment described a rule the code does not follow

**File:** `src/engine/economy.ts`
**Status:** Fixed

**Symptom.** The comment above the weekly cap said the cap is "a fraction of
the banked totals as they stood at the start of the week, so the cap does
not shrink as the loss is applied". The code measures it against the banked
totals *as they stand now* plus what the week has already cut.

The two are not the same. The code's number grows with what the user earns
during the week: a user who banks 500 XP on Monday has a weekly room of 25%
of 1,500, not of 1,000.

**Root cause.** The comment was written for the rule the author remembered,
and the code was written for the rule they wanted: a loss must not shrink
the room the next loss has. The rule is right; the sentence above it was
wrong, and a wrong comment above a money rule is a trap for whoever reads it
next.

**Fix.** The comment says what the code does: the cap is a fraction of the
banked totals as they stand plus what the week has already taken, so a loss
never shrinks the room the next loss has. The rule itself did not change —
it was already the better one.

**Verification.** The comment and the code were read side by side, and the
existing penalty tests in `tests/economy.test.ts` (the weekly cap, the clean
sheet on a new week) still hold.

---

## B-475 — A class change was not gated at all

**File:** `src/engine/budgets.ts`, `src/engine/world.ts`, `src/state/store.tsx`, `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** plan.md 7.5: "Class changes are gated events that the System
decides the user is ready for." plan.md 14.4 puts class changes in the
gated tier, with budgets and cooldowns.

Nothing gated them. The weekly review could return a class every week and
the world took it every week: the user's class was replaced as soon as the
model wrote a different name, and the unlock window played a moment for it
every time. A class is identity — the one thing in the app that says what
the user has become — and it turned over as often as the review wanted.

**Root cause.** The review is the only thing that may award a class, and the
review runs once a week, so the rule looked like it was already there. It
was not: the weekly cadence is the model's schedule, not a gate.

**Fix.** The class change is gated in code.

The first class is free: the world has none, and the review that proposes
one has already read a week of days. Every class after that waits out a
cooldown of seven days and is paid for by at least ten cleared quests since
the last one — a class that turns over too often is not identity, and one
that no work stands behind is a decoration.

The gate is asked before the review is applied, so a refusal is a signal
the app records and the user can see in the event log. The same class
proposed again does not restart the clock: only the description may be
sharpened, and the day it was earned does not move. The review prompt
teaches the gate, so the model proposes a class only when the week earned
one.

**Verification.** `tests/progression.test.ts` — the first class is granted,
a change inside the cooldown is refused, a change with no work behind it is
refused, a change with both is granted, the same class does not restart the
clock, and the id of a class is derived the same way in the gate and in the
world.

---

## B-476 — A review could shrink a set, blank its line and rename it

**File:** `src/engine/world.ts`, `src/engine/gatePool.ts`, `src/engine/types.ts`, `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The weekly review writes the sets the world knows. The review
replaced a set outright: `sets[index] = set`.

Three things went wrong with that. A set's size is its contract — six to
twelve entries — and a review that wrote six where the set held twelve
shrank it, so the set could be "finished" early and pay its completion title
early. A review that left `completionReward` empty (the schema allows it)
replaced the line the finished set's title carries with nothing, so the
title the user earned had no line to say. And a set the review had named
could be renamed by a later review, which is exactly what plan.md 12.3 says
the world bible exists to prevent.

**Root cause.** The merge was an assignment where it had to be a merge. The
pool merge in `gatePool.ts` already knew this — it only ever grows a size —
but the review path had its own, older copy of the rule.

**Fix.** One merge rule, in `mergeCodexSet`, used by both the review and the
Awakening. A size only grows. A completion line may be sharpened but never
emptied. An authored name and theme stay: a set carries a flag saying the
AI named it, and once it does, the name is not up for renaming. A set the
pool only implied may still be named by the first review that names it.

**Verification.** `tests/progression.test.ts` — a review cannot shrink a
set, cannot blank the line the finished set carries, cannot rename an
authored set, and may name a set the pool only implied.

---

## B-477 — The Awakening could invent a wall of lore

**File:** `src/engine/budgets.ts`, `src/engine/world.ts`, `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** plan.md 7.5: "Start with about 3 stats, add at most one per
week, and only when observed behavior earns it. Left alone, the AI would
invent 15 stats and a wall of lore."

The weekly review was held to the rule in code: it may move every stat it
names but introduce only one. The Awakening was not. It took every stat the
model wrote — the schema allowed twelve — so the one distillation that
starts the world was the one that could invent fifteen. The prompt said
"about three" and nothing checked.

**Root cause.** The rule was implemented where it was easiest to see (the
weekly review) and left as a sentence where it was not (the Awakening).

**Fix.** The number is code's: `PLAN_LIMITS.initialStats`. The Awakening
introduces at most three stats, and only while the world holds fewer than
three. A stat the world already holds may still move — the cap is on new
stats, not on the ones that are earned. The prompt says the same number the
code enforces.

**Verification.** `tests/awakening.test.ts` — twelve stats come back and
three are written down, and a stat the world already knows still moves.

---

## B-478 — The streak was wrong for anyone who was away

**File:** `src/engine/world.ts`, `src/engine/types.ts`
**Status:** Fixed

**Symptom.** The user opens the app after two days away. The Return screen
says "2 days missed." — and the streak resets, as plan.md §7.5 and §8 say it
should. Then the user closes the day they had left open, and the Space says
"1 in a row".

The two statements cannot both be true. A missed day resets the streak; a
day that was opened and closed counts as showing up. The app reset the
streak and then counted the old day again, so the user was told the streak
had broken and was shown a streak of one.

**Root cause.** The streak was a counter, and the counter was moved by two
calls in an order the app did not control. The app marks the missed days
when it opens — the Return screen and the background worker both do it — and
the close of the open day comes later, minutes or hours later. The marking
reset the counter to zero; the close added one to it.

The rule was never written down. "The streak follows the days" was nowhere,
so the code followed the order of the calls.

**Fix.** The streak follows the days, not the order of the calls.

A day that closes while a *later* day has already been missed does not
raise the streak: the missed day broke it, and a close cannot give it back.
The missed day carries the flag that says a streak shield absorbed it, and a
shielded miss does not break the streak — so the close still counts, which
is what the shield bought.

**Verification.** `tests/world.test.ts` — a close after a missed day leaves
the streak at zero, a shield that absorbed the miss lets the close count,
and the day that was missed carries the flag.

---

## B-479 — A missed day was priced against the wrong week

**File:** `src/engine/world.ts`, `src/engine/economy.ts`, `src/engine/timers.ts`
**Status:** Fixed

**Symptom.** plan.md §8: "Penalties are percentage-based with a cap per day
and a cap per week." The weekly cap was not per week. Every missed day was
priced against the week of the moment the app happened to be open.

A user who was away across a week boundary lost the last week's days
against this week's room. The room of the week the days were missed was
never used at all, and this week's room was spent on losses that belonged
to another week — so the cap protected the user in one week and failed to
protect them in the other.

**Root cause.** The week key was computed from "now" — the clock of the
call — and the caller had one clock for every day it was marking. The days
carry their own dates; the week a day falls in is a fact about the day, not
about when the app noticed.

**Fix.** A missed day is priced in the week it fell in. `weekKeyOf` reads
the week out of the date key.

The counters follow the same rule: the week only moves forward. A new week
starts with a clean sheet; a loss that is priced late — a missed day from
last week, noticed today — is charged against the room that is left and
never resets it, so a late loss cannot open the week.

**Verification.** `tests/world.test.ts` — a user away across a week boundary
has the days of the first week charged against that week and the day of the
second week against its own, and a late loss does not reset the week.
`tests/economy.test.ts` — the room of a week never moves back.

---

## B-480 — A deadline that had passed ran into the next day

**File:** `src/engine/timers.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A quest written "finish by 21:00", accepted at 23:00, got a
deadline of 21:00 *the next day*: nine hours and one minute left, on a
quest the screen still labelled "By 21:00". The timer outlived the day it
belonged to and reached past the Complete Day time into the next morning.

The same happened to a morning quest the user only got to in the evening:
the deadline had passed, so the clock rolled over and the quest ran until
the following morning.

**Root cause.** A "finish by X" deadline is a clock *time*, and the code
read it as one — the next occurrence of that time, wherever it fell. But
the plan is written the night before for one day, so the deadline belongs
to the quest's own day, and the engine never looked at the day.

**Fix.** The deadline is read on the day the quest belongs to. A quest
accepted after its deadline is over: it cannot be taken on, and it costs
the user nothing, because they never had the time for it. A deadline that
is still ahead stays where the plan put it.

**Verification.** `tests/timers.test.ts` — a deadline that has passed on the
quest's day is over, and one that is still ahead stays on that day.
`tests/world.test.ts` — a quest accepted after its deadline is expired and
the purse is untouched.

---

## B-481 — The two-minute version's clock did not follow the quest's clock

**File:** `src/engine/world.ts`, `src/engine/timers.ts`, `src/engine/types.ts`
**Status:** Fixed

**Symptom.** The user taps "the two-minute version" at half past eleven —
half an hour before the quiet hours begin. The quest screen says "Time is
up." The two minutes are over before they start: the countdown reads 0:00.

The same tap on a quest with a clock deadline counted the night, so the
two minutes were taken out of the user's sleep.

**Root cause.** The two-minute version overwrote the quest's expiry with
"now plus two minutes" and kept the quest's own timer kind. The screen
read the kind from the quest, so the countdown was computed with one rule
and the expiry had been written with another. A "start within" quest spent
its two minutes inside the quiet hours, where the rest of the app pauses,
and the screen then counted the quiet hours out of them.

**Fix.** The two-minute version runs on its own clock: a window of two
awake minutes, so the night still does not count, and the run says which
clock it is on. The run carries the kind, and the screen and the ring read
the run's clock rather than the clock the plan wrote.

**Verification.** `tests/world.test.ts` — the two-minute version taken at
night runs on a window of two awake minutes and the run says it is on the
start-within clock.

---

## B-482 — The engine stamped its events with the phone's clock

**File:** `src/engine/world.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** Every event of the quest loop — accepted, complete, declined,
expired, the day closed — was stamped with `Date.now()`, read inside the
engine, while the call that caused it passed its own clock in.

The engine is meant to be pure: the caller supplies the clock and the
engine does the arithmetic. Here it read the phone's clock behind the
caller's back, so an event could be filed under a different day than the
one it belonged to. The background worker is where it showed: it takes its
clock at the start of the task, and a close that happens near midnight
stamped the close with the next day, so the day's own journal — which
groups the day's signals by their day — lost it.

**Root cause.** One helper, `emit`, took the state and the message and
reached for the clock itself. Every other function in the engine takes the
clock from the caller; this one did not.

**Fix.** The clock is the caller's. `emit` takes the time, and every call
site passes the clock it already had. The budget ledger, which read the
wall clock to name the day it belonged to, takes the clock as an argument
too. The engine reads no clock of its own now.

**Verification.** `tests/world.test.ts` — the engine stamps its events with
the clock the caller passed. `tests/fuzz.test.ts` plays a day at random and
the world's own rules still hold after every action.

## B-483 — Six tables of ids, and none of them checked

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The engine keeps six tables that are keyed by an id the plan
writes: the quest runtimes, the sealed events, the question cards, the
contingency rules that have fired, the wake triggers that were spent, and the
items on the market shelf. The validator checked two of them. The other four
were free to collide, and every collision was a silent loss.

A plan with two sealed events under the same id: the second is never
delivered. Two question cards under the same id: the queue shows the card
twice and the second answer overwrites the first. Two contingency rules under
the same id: the first one to fire marks the other as spent, so the second
never fires at all. Two wake triggers under the same id: the second can never
wake the day. Two market items under the same id: buying one of them takes
the other off the shelf for free.

**Root cause.** The id checks were written per rule, one at a time, as each
feature landed. The quest table and the dungeon table were checked; the tables
that came later were not, because nothing said that a table keyed by id has to
hold unique keys.

**Fix.** One helper, `duplicateIdIssues`, checks a table for a repeated id
and names the table in the message. It runs over the sealed events, the
question cards (the plan's own and the ones inside sealed events, which share
the queue), the contingency rules, the wake triggers and the market stock.
The sealed quests are checked against the visible quests and against each
other, because the quest runtime table holds them all. The tables are
separate, so the same id in two of them is still allowed: a quest and a card
may both be called "one".

**Verification.** `tests/validator.test.ts` — "the ids of the plan" refuses
two sealed quests, two sealed events, two question cards, two contingency
rules, two wake triggers and two market items under one id.

## B-484 — A floor could belong to another chain, or to none

**File:** `src/engine/validator.ts`, `src/engine/planSchema.ts`
**Status:** Fixed

**Symptom.** A floor is tied to its chain by `floorId`, and nothing checked
the tie. A floor could carry the id of a different chain, which moved that
chain on when the floor was cleared, or carry no id at all, which left it a
quest that sat in the chain's list and never advanced anything. The screen
showed floors that led nowhere and the chain could never be walked.

**Root cause.** The floor id was written by the model and read by the engine,
but the engine never compared it with the dungeon that held the floor. The
schema cannot make the comparison: the dungeon id is the floor's id, and only
the whole plan knows both.

**Fix.** The validator compares every floor with the dungeon that holds it:
`floor.floorId` has to be that dungeon's id. A floor with no id and a floor
with another chain's id are the same error, and the message says so.

**Verification.** `tests/validator.test.ts` — "the chain has to be a chain"
refuses a floor that belongs to another chain and a floor with no chain of
its own.

## B-485 — A quest outside a chain could carry a floor id

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** A quest in the day's own list could carry a `floorId`. It was
then shown apart from the chain on the Today screen, but the engine treated
it as part of the chain: accepting it moved the chain on, and the chain's
floor count grew by a floor that was not in the chain's list.

**Root cause.** The floor id was optional everywhere, and the only rule
about it was on the floor side — and that rule did not exist either (B-484).
Nothing said that the two lists are disjoint.

**Fix.** A quest in the plan's own list carries no floor id. The validator
refuses one with the path of the quest, so the model is told which quest to
fix.

**Verification.** `tests/validator.test.ts` — "the chain has to be a chain"
refuses a quest outside a chain that carries a floor.

## B-486 — A sealed quest could carry a floor id

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** A hidden quest or an interrupt could carry a floor id. It is not
a floor — it joins the day when its event fires and it is not in any chain's
list — but accepting it moved the chain on, so a chain could be walked by an
interrupt that arrived out of turn.

**Root cause.** The same hole as B-485, on the sealed side. The sealed
quests were checked for their reward and their stakes, but not for the floor
id that decides what they are.

**Fix.** A sealed quest carries no floor id either.

**Verification.** `tests/validator.test.ts` — "the chain has to be a chain"
refuses a sealed quest that carries a floor.

## B-487 — The chain's window could shut before a floor was due

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** A dungeon had a window, and the floors inside it had their own
deadlines. Nothing compared them. A chain that shut at noon could hold a
floor due at 21:00: the chain closed before the boss floor could be walked,
and the day ended with a chain that could not be finished by construction.

**Root cause.** The window and the deadline were validated one at a time —
each one had to be a clock — and the relationship between them was never
written down.

**Fix.** The window is the outer gate and the deadline is the inner one. The
inner one has to fit inside the outer one: a floor whose deadline falls
after the end of the window is refused, and the message names both clocks. A
window that wraps past midnight holds every deadline of the day, so the rule
does not fire for a night window.

**Verification.** `tests/validator.test.ts` — "the chain has to be a chain"
refuses a chain whose window shuts before a floor is due, and accepts a
window that wraps past midnight.

## B-488 — The chain's entry condition was a line of prose

**File:** `src/engine/planSchema.ts`, `src/engine/types.ts`,
`src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** `Dungeon.entryCondition` was a string. The prompt asked the
model for "a string, optional", and the model wrote a sentence: "after the
first floor". Nothing could read a sentence, so the condition meant nothing
at all — it was carried in the plan, shown in the journal, and never run.

**Root cause.** The field was shaped as prose because the plan.md text for
it reads like prose: "A dungeon is a themed chain of quests: name, rank,
theme, entry condition and reward." The schema followed the sentence instead
of the engine, and the engine had no rule for the condition to sit in.

**Fix.** The entry condition is now one of the conditions code can evaluate —
the same vocabulary the contingency rules, the wake triggers and the sealed
events use. The schema takes a `ContingencyCondition`, the prompt teaches the
condition object, and the engine reads it (B-489).

**Verification.** `tests/contract.test.ts` — "the chain the model writes"
takes a condition for its entry and refuses a line of prose. The prompt
test asserts the template carries the condition object and no longer asks
for a string.

## B-489 — The chain's entry condition was never read

**File:** `src/engine/world.ts`, `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** Even a condition the engine could read would have changed
nothing: the chain opened with the plan, whatever the condition said. The
field was decoration on the plan.

**Root cause.** The dungeon state machine was written before the condition
existed as a thing the engine could evaluate. The first floor was unlocked
by the floor order alone.

**Fix.** The chain has a door now, and two things hold it: the window it
belongs to and the entry condition it waits for. A chain with a condition
starts `locked` and is opened by `openDungeons` when the condition holds —
the same door a chain without a condition walks through on its first floor.
The first floor is locked while the door is shut, and a floor the user
already took on keeps its work: the chain closing at noon does not take back
a job that was accepted at nine.

**Verification.** `tests/dungeon.test.ts` — "the entry condition of the chain"
keeps the chain shut until the condition holds, opens it when the condition
holds, starts it locked and opens it when the moment comes, and says which
gate is holding it.

## B-490 — A chain could wait for a floor of its own chain

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** An entry condition of the shape "wait until quest X is
completed" could name a floor of the chain it belongs to. The chain would
then wait for a floor that cannot be taken on, because the chain is shut
until the condition holds: a door waiting for itself.

**Root cause.** The condition vocabulary was shared with the contingency
rules, where "wait for quest X" is a good rule. It was applied to the chain
without the one check that the chain's case needs.

**Fix.** The validator refuses an entry condition that names a floor of the
same chain. A condition that waits for a quest outside the chain is fine,
and the chain opens when that quest is cleared.

**Verification.** `tests/validator.test.ts` — "conditions that can never
fire" refuses an entry condition that waits for a floor of its own chain and
accepts one that waits for a quest outside the chain.

## B-491 — A condition could wait for a quest the plan does not have

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** A condition of the shape "wait until quest X is completed" could
name a quest that the plan does not carry. The rule waits forever, and
nothing says so: the day simply never fires that event, and the plan's
decision line claims the day was written with a trigger in it.

**Root cause.** The condition was checked for its clock and nothing else.
The set of quests the plan names was known — the validator builds it for the
reply-line check — but it was not used to check the conditions.

**Fix.** One helper, `conditionIssues`, checks every condition in the plan:
the clock has to be a clock, the count has to be a count, and a rule that
waits for a quest has to name a quest this plan carries — visible or sealed.

**Verification.** `tests/validator.test.ts` — "conditions that can never
fire" refuses a condition that waits for a quest the plan does not have.

## B-492 — A condition could hold from the first tick

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** "After 0 minutes of scrolling" and "after a streak of -5 days"
are true from the first tick. A contingency rule with such a condition fires
the moment the day starts, and a wake trigger with one rewrites the day at
once. The plan meant something else and the app did what it was told.

**Root cause.** The counts were read but never bounded. The wake trigger
had its own rule against a condition that is always true, but only for the
`always` type, and only for triggers.

**Fix.** Every condition that counts has to count at least one: scroll
minutes, idle minutes, completion count, streak days. The rule lives with
the other condition rules, so it applies to the contingency rules, the wake
triggers, the sealed events and the chain's entry condition alike.

**Verification.** `tests/validator.test.ts` — "conditions that can never
fire" refuses a count that is already true.

## B-493 — The chain's reward was never paid

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** `Dungeon.reward` was written by the model, carried in the plan,
and never reached the user. The floors paid their own rewards, one by one,
and the chain's own reward — the bonus for walking the whole chain — was
money the app promised and never paid.

**Root cause.** The field was added with the chain and the payment path was
never written. Nothing in the completion path read `dungeon.reward`.

**Fix.** A cleared chain pays its reward: the boss floor clears, the chain
moves to `cleared`, and the chain's reward is paid on top of the floor's. The
bonus is flat — no roll on it, and no bought boost on it — because the plan
wrote the number and the number is the number. A chain that was half walked
pays nothing: a half-done boss floor moves the chain's state, but the money
is for a chain that was walked.

**Verification.** `tests/dungeon.test.ts` — "the reward of the chain" pays
the bonus when the chain is cleared and pays nothing for a chain that was
only half walked.

## B-494 — The chain's reward was not held to the mode ceiling

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The reward of a quest is held to the ceiling of the mode, and
the reward of a chain was not. A chain could carry a reward many times the
size of a floor's, and it passed validation. Now that the chain pays it
(B-493), the plan would have been a way to mint money.

**Root cause.** The chain's reward sat outside the per-quest loop, and that
loop was where the economy bounds were written.

**Fix.** The chain's reward is held to the same ceiling as a quest's reward
in the mode the day runs in.

**Verification.** `tests/dungeon.test.ts` — "the ceilings of the chain" holds
the chain reward to the ceiling of the mode.

## B-495 — The chain's reward was not counted in the daily budget

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The daily reward budget counts every quest of the day, sealed
ones included. The chain's reward was not in that sum, so a day could pay
out more than the budget allows: the floors of the chain, the sealed quests
and the chain bonus together, over the cap.

**Root cause.** The budget summed the quest rewards. The chain's reward is
not a quest reward — it is paid on the chain — so the sum did not see it.

**Fix.** The chain's rewards are part of the daily total now, and the
message says so: the budget is for the whole day, chain bonuses included.

**Verification.** `tests/validator.test.ts` — "the reward of the chain" counts
the chain reward in the daily budget.

## B-496 — The chain had no window: the floors were open at any hour

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The chain carried a window, and the engine never read it. A
floor could be taken on at three in the morning, and the chain did not shut
when its window closed. The window was a line in the plan and nowhere else.

**Root cause.** The window was introduced for the sealed events, where the
engine read it, and the chain inherited the field when the chain's shape was
written. The chain's gate was the floor order alone.

**Fix.** The window is the chain's outer gate. `windowOpen` reads a window
the way the app writes one — HH:mm, local clock — and a window that wraps
past midnight is a night window: it opens in the evening and shuts in the
morning. A broken clock never opens. The first floor waits for the window,
and a floor the user already took on keeps its work when the window shuts.

**Verification.** `tests/dungeon.test.ts` — "the window of the chain" opens
and shuts at its own times, reads a window that wraps past midnight, never
opens on a broken clock, keeps the first floor shut outside the window and
does not shut a floor the user already took on.

## B-497 — A chain could be ranked two ranks above the user

**File:** `src/engine/validator.ts`, `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** The letter beside the chain's name is on the screen, so it is a
claim about the user. The validator did not know the user's rank and could
not check the claim: a chain ranked S was written for a user at rank E, and
the day asked for something the user had no way into.

**Root cause.** The rank of the chain was a free field. The rule that ties
it to the user — "dungeon rank scales with the user's level" — was in the
plan and in the design, and nowhere in the code.

**Fix.** The validation context carries the user's rank, the planner passes
it, and the validator refuses a chain more than one rank above the user's
own. One rank above is a stretch worth walking; two is a different system.
Without a known rank the rule stays out of the way.

**Verification.** `tests/validator.test.ts` — "the rank of the chain" refuses
a chain two ranks above the user, accepts one rank above, and accepts any
rank when the user is not known.

## B-498 — The starter plan's chain was always ranked C

**File:** `src/engine/starterPlan.ts`, `src/state/store.tsx`,
`src/engine/planBook.ts`
**Status:** Fixed

**Symptom.** The starter plan is the day the app runs when no model is
there. Its chain was written with the rank C, whatever the user had reached,
so a new user opened the app and saw a C-rank chain over their name.

**Root cause.** The rank was hardcoded where the starter plan was written,
and the starter plan was written before the rank was anything but a letter.

**Fix.** The starter plan takes the rank the user holds, and the store and
the plan book pass it. A new user gets an E-rank chain, and the letter on
the screen means what it says.

**Verification.** `tests/dungeon.test.ts` — "a chain that is not a chain"
asserts the rank of a chain follows the user's level.

## B-499 — A plan could carry a date that is not a day

**File:** `src/engine/validator.ts`, `src/engine/timers.ts`
**Status:** Fixed

**Symptom.** "2026-02-30" has the right shape and is not a day. A plan
keyed by it is a plan the world can never find again: the day comes and
goes and the plan sits in the book under a key nothing will ever match.

**Root cause.** The plan's date was checked for shape, never for existence,
and the date helpers lived in two places: the engine wrote them in one
module and the validator had its own copy of the check.

**Fix.** `isDateKey` and `isClock` live in `src/engine/timers.ts`, with the
engine's own rule for what a day is, and the validator uses them. A plan
whose date is not a day is refused.

**Verification.** `tests/validator.test.ts` — "the day itself" rejects a date
that is not a day. `tests/invariants.test.ts` still covers the invariants
module, which re-exports the two helpers.

## B-500 — A sealed event could be missing its quest, its card or its window

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The validator checked the interrupts and the hidden quests for
their window and their condition, but it walked the wrong list: the sealed
events are one list, and the checks were written for the interrupts inside
it. A sealed question with no card was caught by a different rule, but a
hidden-quest event with no quest at all, or an event whose window was a
broken clock, passed validation and then never fired.

**Root cause.** The checks were written per kind inside a loop that was
supposed to be per event, so the kinds that were not named there were never
checked for the things the event needs.

**Fix.** The loop runs over the sealed events themselves, and each kind is
held to its own shape: a hidden quest and an interrupt carry a quest, a
question carries a card, and every event carries a window whose clocks are
clocks. The conditions of the sealed events go through the same condition
rules as everything else.

**Verification.** `tests/validator.test.ts` — "the day itself" rejects a
hidden quest event with no quest and a sealed event with a broken window
clock.

## B-501 — The chain shut with no reason on the screen

**File:** `src/engine/world.ts`, `src/domain/lines.ts`, `app/today.tsx`,
`app/quest.tsx`
**Status:** Fixed

**Symptom.** A locked floor showed one line: "The floor above has to be
cleared first." That line was true for every locked floor, including the
first floor of a chain that was waiting for its window or for its entry
condition. The user was told the wrong thing, and a door with no reason
behind it is a door the app cannot explain.

**Root cause.** The screen had one reason for one lock. The engine knew
which lock it was — the floor order — and knew nothing else, because the
other two gates did not exist (B-489, B-496).

**Fix.** The engine says which gate is holding the chain: `chainWaitReason`
returns `window` or `condition`, and the screen turns that into a line: "The
chain opens at 18:00." or "The chain opens after 7 days in a row." The Today
screen and the quest screen both show it, and the quest screen no longer
says "the floor above" when the truth is the window.

**Verification.** `tests/dungeon.test.ts` — "the entry condition of the
chain" asserts the reason the engine gives for a shut chain, for the window
and for the condition.

## B-502 — The scaled-down fallback kept the chain's full reward

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** When a plan is rejected and the validator scales it down, the
floors were scaled and the chain's reward was left as it was. The scaled
plan then carried a reward the day could not afford, and it was refused by
the very budget rule the scaling was there to satisfy.

**Root cause.** The scaling function was written before the chain's reward
was paid (B-493), so it had nothing to scale.

**Fix.** The chain's reward is scaled with the rest of the day, and held to
the ceiling of the mode like every other reward.

**Verification.** `tests/validator.test.ts` — "scaleDownPlan" covers the
scaled plan; the chain reward now moves with the factor.

## B-503 — The window rule refused a window that wraps past midnight

**File:** `src/engine/validator.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The validator refused any window whose end was not after its
start. A night window — one that opens at 22:00 and shuts at 04:00 — was
refused, even though the engine has always read that shape correctly for
the sealed events. The one rule that would have refused a night chain was
the one rule that refused every night chain.

**Root cause.** The rule was written as a string comparison, and a string
comparison cannot tell "later today" from "tomorrow". The engine's own
window reader, which does tell the difference, was not used.

**Fix.** The rule now refuses only the window that is empty — one that opens
and shuts at the same minute — and lets the night window through. The engine
reads it with `windowOpen`, the same reader the sealed events use, so the
validator and the engine agree on what a window is.

**Verification.** `tests/validator.test.ts` — "the chain has to be a chain"
accepts a window that wraps past midnight. `tests/dungeon.test.ts` — "the
window of the chain" reads a window that wraps past midnight.

## B-504 — The pre-digest handed whole files to the planner, not snippets

**File:** `src/ai/planner.ts`, `src/memory/search.ts`
**Status:** Fixed

**Symptom.** The nightly prompt carried whole memory files under "Relevant
past notes". A file of 1,400 characters was handed over for the one line in
it that matched the day. plan.md 17.1 calls the snippet retrieval "the
biggest token saver", and the pre-digest was doing the opposite of it.

**Root cause.** The pre-digest indexed one entry per *file* and returned the
whole body of the entry that won. The tool the AI calls indexed one entry
per *line* and returned the line. Two retrieval systems, two shapes, and the
one that cost the most was the one the planner used on every single night.

**Fix.** The retrieval is now one module, `src/memory/search.ts`, and both
callers use it. It indexes per line, and a hit is a line: the path, the
section and the text of it, cut to a readable length. The pre-digest returns
snippets and the prompt prints them as `path > section: text`.

**Verification.** `tests/memory.test.ts` — "the pre-digest" — "returns a
snippet, not a whole file" writes three lines into one section and asserts
that the hit names one of them and not the two around it.

## B-505 — The planner and the tool had two retrieval rules, and they disagreed

**File:** `src/ai/planner.ts`, `src/memory/tools.ts`
**Status:** Fixed

**Symptom.** The tool the AI calls dropped a hit that shared no word with
the question, because the local embedder finds similarity by hashing words
and two short texts can land close by accident. The pre-digest had no such
gate and a lower floor, so the planner was handed collisions that the tool
would have refused. The same question, asked of the same memory, gave two
different answers.

**Root cause.** The rule was written twice. The second copy was made for the
planner and left the word gate behind, so the two drifted the moment one of
them was touched.

**Fix.** One rule, one module. `MemorySearch` owns the floor (0.1), the word
gate, the pool and the per-line index; the tool and the pre-digest both call
it. There is no second copy to drift.

**Verification.** `tests/memory.test.ts` — "the tool layer" — "says when
nothing in memory matches" asserts the floor and the gate together: a query
that shares no word with anything finds nothing.

## B-506 — The raw archive competed with the summary in the retrieval

**File:** `src/memory/search.ts`
**Status:** Fixed

**Symptom.** A probe over a seeded memory showed `quests/archive.md` — 1,410
characters of raw history — retrieved ahead of `quests/history-summary.md`,
which was 56 characters long and said the same thing in one line. The raw
archive won the search because a wall of raw lines always looks closer to a
question than the short answer does.

**Root cause.** The archive was in the pool. plan.md 12.3 is explicit:
"Raw history lives in the archive and is almost never opened. The AI reads
summaries." Nothing enforced it, so the retrieval was free to open it.

**Fix.** The archive is not part of the retrieval pool. The AI can still read
it on purpose, with `readFile`, the way the plan says it may — but a
similarity search is not a decision to open it.

**Verification.** `tests/memory.test.ts` — "the pre-digest" — "does not draw
from the raw archive" puts the matching words in the archive and asserts
that no hit comes from it.

## B-507 — The frozen core competed with the user's memory in the retrieval

**File:** `src/memory/search.ts`
**Status:** Fixed

**Symptom.** The tool's search answered "reported injury training" out of
`core/rules.md` — the frozen safety rules. The pre-digest had always left
`core/` out, with the reason that the frozen prompt is already in the system
message and the rules are not the user's history. The tool did not, so the
model's own instructions came back as if they were a past note.

**Root cause.** The same rule was written twice and only one of the copies
had the exclusion.

**Fix.** `core/` is out of the pool for both callers, and the reason is
written down in `isRetrievalSource`. The rules are still readable on
purpose: `readFile('core/rules.md')` still works.

**Verification.** `tests/memory.test.ts` — "the tool layer" — "does not
search the frozen core" asks for the words of the safety floor and asserts
that nothing comes back.

## B-508 — The handoff notes were written but never read

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** plan.md 12.3: "Every run ends with a line or two in notes to
self, so the next run starts with context without rereading history." The
app wrote the lines — the day close, the weekly review, the Awakening all
wrote them — and no prompt ever read them. The file grew for months and the
planner never saw a word of it.

**Root cause.** Nothing read `scratch/notes-to-self.md`. The retrieval could
have found it, but the pre-digest searched for the day's words, and a handoff
line about a day that closed three weeks ago does not match today's debrief.

**Fix.** The handoff is read on its own and carried in the prompt under its
own heading: `handoffNotes` reads the recent lines of the notes to self, and
`buildPlanningUserPrompt` prints them under "# Handoff from the last runs".

**Verification.** `tests/planner.test.ts` — "carries the handoff the last
runs left behind" writes a note into the file and asserts that the prompt
the model receives carries it. `tests/memory.test.ts` — "the handoff" — "reads
the notes the last runs left behind" covers the reader itself.

## B-509 — The handoff line carried no context

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** The handoff the day close wrote was `- 2026-01-01: closed with
1 done`. A count the summary already holds, about a day the summary already
describes. It was a note that carried nothing.

**Root cause.** The line was written from the cheapest field on the digest.

**Fix.** The line says what happened: the focus of the day, what was
cleared, what was dropped, the mood the user tapped and what they wrote
about it. That is the context the next run cannot get anywhere else, and it
is the context plan.md 12.3 asks the note to carry.

**Verification.** `tests/memory.test.ts` — "the handoff" — "is written when a
day closes" asserts the focus, the cleared quest, the dropped quest, the
mood and the user's own words are all in the line.

## B-510 — A planning run left no handoff at all

**File:** `src/memory/journal.ts`, `src/state/store.tsx`, `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** Only the day close and the weekly review wrote to the notes to
self. A planning run — the one that wrote the day — left nothing behind, so
the handoff file was a diary of what happened rather than of what was
decided. The next run could not see that the day before it had been planned
for a reason.

**Root cause.** The handoff was written where a writer happened to be, not
where a run ends. plan.md 6.3 step 5 puts the handoff at the end of the
planning run, and the planning run had no writer.

**Fix.** `journalPlan` writes the handoff of a plan that landed: the day,
how many quests it holds, the focus and the plan's own decision. The store
writes it after a plan goes into the book — the model's plan, the starter
plan and the mid-day rewrite — and the background worker writes it after
the night plan. A day that already had a plan is not handed off twice.

**Verification.** `tests/memory.test.ts` — "the handoff" — "is written when a
plan lands" asserts the line exists, names the day and says what was
planned.

## B-511 — A log line was written at the end of the file, outside its section

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** Every log the app writes — the history summary, the archive,
the events, the decisions, the notes to self — was appended with
`writeNote`, which appends to the end of the *file*. Every one of those
files holds exactly one section today, so the line landed inside it by
accident. The day a file grew a second section, every new line would land
outside the section it belongs to, and the section read could not find it:
the record of the day would exist in the file and nowhere else.

**Root cause.** The journal had one writer and it wrote at the end of the
file, because that was the writer it had.

**Fix.** The journal writes into the section the log is named after. The
section and the line count live in one table, and the write goes through
`appendToSection`. A file without the section still takes the line at the
end, so a record is never dropped for a missing heading.

**Verification.** `tests/memory.test.ts` — "the logs" — "writes the line into
the section the log is named after" appends to the first section of a file
with two and asserts that the second one is untouched.

## B-512 — Appending to a section grew two empty lines for every line

**File:** `src/memory/files.ts`
**Status:** Fixed

**Symptom.** `appendToSection` moved the blank lines at the end of a section
to after the new line, one by one. A file that ended with a newline had one
empty line there; the next append made two, and the one after that made
three. A log that grew a line a day filled its budget with empty space and
then refused the lines that would have fitted.

**Root cause.** The blank lines were carried along instead of normalised.

**Fix.** The section keeps one blank line before the section that follows
it, and the file ends with exactly one newline whatever it had before. The
empty lines are not carried along one by one.

**Verification.** `tests/memory.test.ts` — "the logs" — "does not pile up
empty lines" appends twice and asserts that the file holds one empty line
and both records.

## B-513 — The description header was stored beside the body, not in it

**File:** `src/memory/files.ts`
**Status:** Fixed

**Symptom.** plan.md 12.3: "Each file starts with a one-line description
header, which is how the map stays accurate." The description was a field
beside the body, and `renderFile` — the function that would have put the
header in — was never called by anything. The AI read a file and saw a body
with no indication of what it was, and the header and the body could drift
apart without anything noticing.

**Root cause.** The header was a rendering step that was never wired into
the writing step.

**Fix.** The header is the first line of the body. `makeFile` puts it there
and keeps it in step with the description, `migrateMemory` puts it on the
files an older version saved, and the search index leaves it out — it is the
header of every file, so it would match every query.

**Verification.** `tests/memory.test.ts` — "memory files" — "starts every
file with its description header" and "puts the header on a file saved by an
older version".

## B-514 — The usage patterns of the day were never tagged

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** plan.md 6.3 step 2: the pre-digest tags free text *and usage
patterns* ("38 min social scroll"). Only the free text was tagged. The
numbers were in the digest, but the tag that says what kind of day it was
never existed, so a day of heavy scrolling and a day of a long walk looked
the same to everything downstream.

**Root cause.** The usage half of the rule was never written.

**Fix.** `usageTags` reads the usage digest and tags it against
`USAGE_SIGNAL_RULES` — the same thresholds the signals use, so the tag and
the signal cannot disagree about what counts as heavy scrolling. A usage
digest that was not granted carries no tag.

**Verification.** `tests/memory.test.ts` — "the pre-digest" — "tags the usage
patterns of the day" and "tags nothing when the user did not share the
usage".

## B-515 — The planner never saw a similar past day

**File:** `src/engine/similarDays.ts`, `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** plan.md 6.3 step 2 asks the pre-digest for "the few most
relevant past notes *and similar past days*", and 17.6 calls similar past
days "the evidence to sharpen prediction versus actual". The planner saw one
day — the one that had just closed — and a fortnight of averages. The day
the user cleared a run before work, and the day they dropped the same run
for no reason, were both invisible.

**Root cause.** The feature was never written. The calibration scores the
days in aggregate, and the pre-digest searched the files, and neither of
those is "the days that look like this one".

**Fix.** `similarDays` finds the past days that look like the day that
closed — the words of the focus and the titles of the quests, with the need
and the kind of day as the rest of the score — and the prompt carries them
under "# Days like this one". The line says what the day was and what came
of it; the model decides what it means.

**Verification.** `tests/similarDays.test.ts` covers the finder. `tests/planner.test.ts` — "carries the days that look like the one that closed" — asserts that the prompt the model receives names the day.

`tests/codex.test.ts` — "carries the days that look like the one that closed"
covers the prompt builder on its own.

## B-516 — A full log dropped from sixty lines to five

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** When a log filled its budget, the first trim measured the room
without the new line, so the line still did not fit and the second trim cut
the log to five lines. The notes to self, the summary and the events all
kept sixty lines and then fell to five the first time they were full: most
of the history was gone in one write.

**Root cause.** The room was measured against the file, not against the file
plus the line that was being written. The write could never succeed after
the first trim, so the second trim always ran.

**Fix.** The room is measured with the new line already in it, so the line
that is being written is the line that survives and the log keeps its sixty
lines. The second trim is still there for the file that will not fit even
after the first one.

**Verification.** `tests/memory.test.ts` — "the logs" covers the write into
the section; the trim path is the same write the day close makes sixty
times.

## B-517 — The overlay answered for the first interrupt it ever showed

**File:** `native/system-native/InterruptOverlay.kt`, `native/system-native/SystemNativeModule.kt`
**Status:** Fixed

**Symptom.** The native takeover was created once and kept between
interrupts. Its decision callback closed over the payload of the **first**
interrupt it was ever shown, so every later answer came back to JavaScript
under the first interrupt's id. The engine accepted or declined the wrong
question: the interrupt the user actually answered stayed `shown` for ever,
and the interrupt nobody was looking at was settled.

**Root cause.** The id of the question was captured by the thing that
displayed it, instead of being read from the thing that is on the screen at
the moment the answer is given.

**Fix.** The takeover owns the id it is showing. The callback carries the id
and the decision, the module emits what it is given, and the id on the
screen is the id in the answer. A takeover that is already up is rewritten
with the new lines rather than refused, so the id can never be a question
that is no longer there.

**Verification.** `tests/nativeSource.test.ts` — "rule three: the decision
names the interrupt on the screen" reads the Kotlin: the callback takes an
id, the module emits that id, and the old capture of the payload is gone.

## B-518 — The takeover was a band, not a takeover

**File:** `native/system-native/InterruptOverlay.kt`
**Status:** Fixed

**Symptom.** The dark field was painted on the content column, whose height
is only as tall as its content. The app the user was in — a browser, a
message thread, a game — showed through above and below the band, and the
System's takeover read as a card floating over the other app.

**Root cause.** The colour was on the content instead of on the window. The
root is the window; the column is only what is in it.

**Fix.** The field belongs to the root, which is the whole window. design.md
§15.4 calls it "the most dramatic screen in the app" — a takeover, not a
band.

**Verification.** `tests/nativeSource.test.ts` — "rule four: the takeover is
the whole screen" — the field is painted after the root is built, not before
it.

## B-519 — The stakes were not marked as a loss

**File:** `native/system-native/InterruptOverlay.kt`
**Status:** Fixed

**Symptom.** The overlay painted the stakes in the quiet text tone, and put
both consequences in a row above the two buttons. The one line in the app
that says what declining costs was a grey sentence on a dark band.

**Root cause.** The overlay was built before design.md §4.2 was read: clay is
the only colour that means a loss, and the consequence belongs under the
choice it belongs to.

**Fix.** The reward sits under Accept in ember and the stakes under Decline
in clay, which is what the in-app takeover does with the same two numbers.
The overlay now answers the same question as the screen.

**Verification.** `tests/nativeSource.test.ts` — "rule four" — the stakes are
drawn in clay and the reward in ember.

## B-520 — The app said it could see the day on a device where it could not

**File:** `native/system-native/SystemNativeModule.kt`
**Status:** Fixed

**Symptom.** Settings read "Granted" for Usage Access on a phone where the
user had never granted it. The row and the bridge disagreed with each
other: the row said yes, and the digest that followed said nothing was
read.

**Root cause.** The check accepted `MODE_DEFAULT` as a grant. `MODE_DEFAULT`
is the mode the device keeps when the user has made no decision about an
operation — it is what an ungranted Usage Access looks like. The permission
being in the manifest is not the grant; the grant is the user's decision,
and the device records it as `MODE_ALLOWED`.

**Fix.** Only `MODE_ALLOWED` is a grant. The two answers now agree: the row
says granted exactly when the digest can be read.

**Verification.** `tests/nativeSource.test.ts` — "rule six: usage access is
the user's grant" — the mode the device keeps for an undecided operation is
not read as a grant.

## B-521 — A second permission question left the first promise unanswered

**File:** `native/system-native/SystemNativeModule.kt`
**Status:** Fixed

**Symptom.** Asking for the Health Connect permission twice — once from the
Awakening and once from Settings — left the first promise unanswered for
ever. The first screen waited on an answer that had already been given to
the second question.

**Root cause.** The pending promise was a field that was overwritten, and
the field was written on the module's thread and read on the main thread
without a memory barrier. A promise that is overwritten is a promise that
is never settled.

**Fix.** The previous promise is answered before a new one is asked, the
field is volatile, the permission screen is launched on the main thread, and
the module settles the question when it is torn down.

**Verification.** The rule is in the Kotlin and is read by
`tests/nativeSource.test.ts`; the JavaScript side of it is covered by
B-528.

## B-522 — The Health Connect provider was invisible to the app

**File:** `plugins/withSystemNative.js`
**Status:** Fixed

**Symptom.** On Android 14 and later, Health Connect is provided by an app
rather than by the platform. Package visibility filtering hides it from an
app that has not asked for it by name, so `getSdkStatus` reported "not
available" and the health signal quietly never worked: the steps and the
sleep were simply absent, with nothing to say why.

**Root cause.** The manifest declared the health *permissions* and the
Gradle file declared the client, but nothing asked for the provider
itself.

**Fix.** The plugin writes the `<queries>` entry for the Health Connect
provider into the manifest, so the client can reach it. The entry is added
once: running the plugin again changes nothing.

**Verification.** `tests/nativeSource.test.ts` — "rule seven: the plugin asks
for what the bridge needs" runs the plugin and reads the manifest it writes:
the provider is there, the permissions are there, and a second run produces
the same manifest.

## B-523 — The bridge rested on a transitive dependency

**File:** `plugins/withSystemNative.js`
**Status:** Fixed

**Symptom.** The bridge calls `kotlinx.coroutines.runBlocking`, and the
coroutines were only in the build because another library brought them in.
A library's transitive dependency is not on the compile classpath of the
code that calls it, so the import was a coin toss the build had to settle.

**Root cause.** The dependency list named what the bridge reads and forgot
what the bridge calls.

**Fix.** The coroutines are pinned in the plugin, beside the Health Connect
client and the activity library the permission contract lives in. The
bridge's own dependencies are now its own.

**Verification.** `tests/nativeSource.test.ts` — "rule seven" — "pins the
coroutines the bridge calls" runs the plugin's Gradle mod and reads the
file it writes.

## B-524 — The bridge read a minute nobody asked for

**File:** `native/system-native/SystemNativeModule.kt`
**Status:** Fixed

**Symptom.** A window shorter than a minute was widened to a minute before
it was read. The caller asked for the seconds it had; the bridge read the
minute after them and reported the minutes as if they were the day's.

**Root cause.** The window was clamped rather than refused: a clamp is a
quiet correction, and a quiet correction is a reading the caller did not
ask for and cannot see.

**Fix.** An empty window reads nothing. The digest and the health summary
both answer "nothing was read" rather than inventing a minute.

**Verification.** `tests/nativeSource.test.ts` — "rule five: the bridge reads
the window it was given" — the two clamps are gone.

## B-525 — The Kotlin could not compile: a const val initialised with a call

**File:** `native/system-native/InterruptOverlay.kt`
**Status:** Fixed

**Symptom.** The Gradle build failed on the first Kotlin compile, and the
compiler error had never been read. It was here: `private const val
COLOR_SPACE = 0xFF100D0C.toInt()`. A `const val` takes a constant
expression — a literal, another constant, arithmetic on them — and
`.toInt()` is a method call. Six colour constants, six errors.

**Root cause.** The colours were written the way a Java constant would be,
in a language whose constants are stricter. `0xFF100D0C` is a Long literal
that does not fit in an Int, so the conversion cannot be folded away.

**Fix.** The colours are plain `val`s. Nothing in the overlay needs a
compile-time constant, and the compiler now has nothing to refuse.

**Verification.** `tests/nativeSource.test.ts` — "rule one: a const val is a
constant expression" reads every Kotlin file and refuses a `const val` whose
initializer holds a call. The same file also refuses a source whose braces
do not close: a file that does not balance is a file the compiler refuses
before it says anything useful about the rest of it.

## B-526 — The Kotlin could not compile: a Kotlin getter read as a property

**File:** `native/system-native/SystemNativeModule.kt`
**Status:** Fixed

**Symptom.** The second compiler error was here too:
`val activity = currentActivity`. The base class declares
`getCurrentActivity()` **in Kotlin**, and a Kotlin function is not a
property — the synthetic property access Kotlin offers for Java getters
does not apply to a Kotlin superclass. The line did not resolve.

**Root cause.** The Java habit of reading a getter as a property was carried
into a Kotlin file, against a base class that had itself been converted to
Kotlin in React Native 0.88.

**Fix.** The activity is read through the context —
`reactContext.currentActivity` — which is the Java getter and does resolve.
React Native's own modules read it the same way.

**Verification.** `tests/nativeSource.test.ts` — "rule two: a Kotlin getter
is not a property" reads every Kotlin file and refuses a bare
`currentActivity`.

## B-527 — The System asked two questions at once

**File:** `src/hooks/useAppLifecycle.ts`, `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** When the engine armed a second interrupt while the first was
still waiting for its answer, the app delivered the second one too. The
takeover replaced the first, and the first was never answered: it stayed
`shown` in the world for the rest of the day.

**Root cause.** The delivery looked for "an interrupt that is shown and has
not been delivered" and did not ask whether the one it had already
delivered was still waiting.

**Fix.** The rule is a selector now: `nextInterruptToDeliver`. While an
interrupt the System already asked is still waiting for its answer, the
System does not ask another one. A delivery that failed is forgotten, so
the question can be asked again — an interrupt nobody saw is not an
interrupt that was answered.

**Verification.** `tests/selectors.test.ts` — "the interrupt that comes
next" covers the rule: the first one, the one that waits, the one that
follows an answered question, and the one that is not asked twice.

## B-528 — The Health permission question could hang the screen for ever

**File:** `src/native/index.ts`
**Status:** Fixed

**Symptom.** Turning on the Health Connect signal in Settings awaited a
native promise with no deadline. A device that never answered — a process
that was killed while the permission screen was open, a bridge that never
came back — left the switch waiting and the screen half-changed for ever.

**Root cause.** Every other wait on the device was bounded, and this one was
not: the bridge was the only call in the app that was allowed to wait
without a deadline.

**Fix.** The question is given a minute. The Health Connect screen is a
screen a person reads, so the deadline is long enough for a person and
short enough that a screen that never comes back does not wait for ever.

**Verification.** `tests/native.test.ts` — "the health" — "gives up on a
permission screen that never comes back" holds the clock and answers.

## B-529 — The takeover was removed from the wrong thread

**File:** `native/system-native/SystemNativeModule.kt`
**Status:** Fixed

**Symptom.** When the module was torn down, the takeover was taken off the
screen from the JavaScript thread. `WindowManager.removeView` has to run on
the main thread; from the wrong one it throws, and the throw was swallowed
by the overlay's own guard. The takeover stayed on the screen with a bridge
that no longer existed: the user was looking at a question that could not
be answered.

**Root cause.** The window belongs to the main thread, and the module is
torn down on another one.

**Fix.** The window is removed on the main thread, where it was added.

**Verification.** `tests/nativeSource.test.ts` reads the Kotlin: the teardown
hands the removal to the UI queue.

## B-530 — The override reached the second day of a two-day answer

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** With a two-day plan and an override on, the night failed. The
model wrote a normal day for tomorrow, the validator held it to the sick
day's 54-minute cap, and the answer was refused. The whole attempt was
thrown away and the night fell back to a scaled-down version of yesterday.

**Root cause.** One override was computed for the call and put into one
validation context. The context was then used for every day of the answer,
so the day after the sick day was judged by the sick day's rules.

**Fix.** The override belongs to the day it was set on — plan.md 14.2 says it
lasts until that day closes. The validation context of every other day in
the answer is built without it, so the second day of a two-day answer is a
normal day and is judged by the normal rules. The planner no longer reads
the phone's clock to work out which day it is writing: the caller passes the
override in, with the date it belongs to.

**Verification.** `tests/planner.test.ts` — "keeps the override on the day it
belongs to" writes a light first day and a normal second day and holds both;
"holds the sick cap on the day the override belongs to" writes the normal
day first and is refused.

## B-531 — The prompt said "today" for an override that belonged to one day

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The nightly prompt told the model "The user has set an
override: sick" and "Nothing is at stake today" for a call that covered two
days. The model wrote two sick days, and the rules that follow the override
were read as the rules of the whole answer.

**Root cause.** The override line was written once, in the present tense, and
the content rules did not say which day they were about.

**Fix.** The prompt names the day: "The user has set an override for
2026-01-02", and the content rules say "These rules are for 2026-01-02 only.
The other day in this answer is a normal day." The effort cap is taught per
day, so the model is told the number code will enforce for each of them: the
sick day gets 54 minutes, the normal day gets 180.

**Verification.** `tests/prompts.test.ts` — "names the day the override
belongs to" and "gives each day of a two-day answer its own effort cap".

## B-532 — The starter plan of the second day inherited the override

**File:** `src/engine/planBook.ts`
**Status:** Fixed

**Symptom.** When the model wrote one day of a two-day request, the starter
plan filled the other day — and the starter plan was built with the
override, whatever day it was for. A user who was sick yesterday woke up to
a recovery day that nobody had written.

**Root cause.** The override was a property of the profile the starter plan
was built from, so it reached every gap the function filled.

**Fix.** The override is passed with the day it belongs to, and the starter
plan only takes it when the gap is that day. The day after an override is a
normal day.

**Verification.** `tests/planBook.test.ts` — "keeps the override on the day it
belongs to" holds a sick day and a normal day side by side.

## B-533 — The market kept the previous day's shelf after the close

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** After a day closed, the market still showed the items that day
had stocked. The screen said "The market restocks with the next plan" and
the shelf kept offering yesterday's wares.

**Root cause.** `closeDay` wrote the new world and left `marketStock` alone.
The stock belongs to a day, and the day that stocked it was over.

**Fix.** The shelf goes down with the day. `closeDay` writes an empty
stock, so the market is empty until the next plan stocks it.

**Verification.** `tests/world.test.ts` — "takes the shelf down with the day
that stocked it".

## B-534 — A rest-day pass for a closed day took the coins

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A rest-day pass for a day that had already been lived was
bought: the coins were taken and nothing was rested. The day it named was
over, so there was nothing left to withdraw.

**Root cause.** The guard only asked whether the day was in the book. A
closed day is still in the book — the book is the record of every plan — so
the guard said yes.

**Fix.** The guard asks whether the day is over. A pass for a closed day is
refused before the purchase, and the coins stay where they are.

**Verification.** `tests/world.test.ts` — "refuses a pass for a day that is
already over".

## B-535 — An override set before the day went live did not lighten the day

**File:** `src/domain/planning.ts`
**Status:** Fixed

**Symptom.** The user set "sick" before the day opened. The day kept its
full effort: the stakes, the interrupts and the questions were held back,
but the day still asked for a hundred and five minutes of work.

**Root cause.** A rewrite was only allowed for the day that was already
live. A plan waiting in the book for its date was refused, and the override
had nothing else to shape.

**Fix.** The day that is waiting for *today* may be rewritten: the user
reports illness before the day opens, there is no work to keep and
everything to write. A day that waits for tomorrow is not rewritten — the
override is about today.

**Verification.** `tests/planning.test.ts` — "is allowed for the day that is
waiting for today" and "is refused for the day that waits for tomorrow".

## B-536 — A rewrite of a waiting day went nowhere

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** Even when the rewrite of a waiting day was allowed, the new
plan was dropped. The day in the book stayed the old one, so the user set
an override and the day opened exactly as it was written.

**Root cause.** The rewrite was handed to `amendPlan`, which rewrites the
*live* day. With no live day it returned the world unchanged, and the
rewrite was lost with it.

**Fix.** A day that has not opened yet is replaced in the book:
`replaceWaitingPlan` puts the new plan where the old one was, with the ids
checked against the rest of the book, and the wake is spent so the day
cannot be rewritten for ever.

**Verification.** `tests/planBook.test.ts` — "the rewrite of a waiting day".

## B-537 — The handoff only covered the first day of a two-day answer

**File:** `src/state/store.tsx`, `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The night wrote two days and handed off one. The day waiting
in the book for tomorrow was never mentioned in the notes to self, so the
next run knew nothing about it — and a starter day was never handed off at
all, so the next run could not tell a fallback from the model's own plan.

**Root cause.** The handoff was written for the day the request was made
for, and the worker wrote it for the first plan of the window only.

**Fix.** Every day that lands is handed off, the starter ones included. The
handoff line carries the date, so the notes read as the story of the last
few runs.

**Verification.** The store and the worker both walk the window; the line
itself is covered by `tests/memory.test.ts`.

## B-538 — The gated tool budget ran on its own clock

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The gated tier spent against the day's ledger with its own
clock, while every other write in the store used the store's. Two writes in
the same tick could land on two different days.

**Root cause.** The clock lived inside the actions list, and the budget
helper was built outside it, so the helper could not reach it and called
`Date.now()` itself.

**Fix.** The clock is a module-level function in the store. Every write the
store makes is stamped with it.

**Verification.** `npm run typecheck` and the full suite: the store has one
clock and one path.

## B-539 — Without a model the override did not bend the day

**File:** `src/engine/world.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The app works without a provider — the starter plan runs the
day. A user who set "sick" in that state got a full day: the stakes, the
interrupts and the questions were held back by the code, but the quests
kept their length and their count.

**Root cause.** The shape of the day was the model's job. With no model
there was no rewrite and no other path, so the override only ever reached
the rules that code owns at runtime.

**Fix.** plan.md 6.3b: when the model cannot be reached, code runs a
scaled-down version of the day so the world never goes dark. `lightenDay`
scales the day down itself. A waiting day is replaced by the lighter one; a
live day keeps what the user has already started and has the rest of its
quests replaced by the lighter versions. The scale-down is a ceiling and not
a dial: a day that already fits under the cap is left alone, so changing the
override from one to another does not shrink the day twice.

**Verification.** `tests/world.test.ts` — "the day that bends without a
model".

## B-540 — The sick prompt asked for a chain the validator would refuse

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The prompt told the model "One floor is enough" for a sick
day. The validator refuses a chain with fewer than two floors, so the model
that listened was refused, and the night fell back.

**Root cause.** The prompt and the validator had drifted apart: the prompt
was written by hand and the floor bound was never read into it.

**Fix.** The prompt teaches the bound the code enforces:
`PLAN_LIMITS.minFloors` floors are enough.

**Verification.** `tests/prompts.test.ts` — "teaches the bounds the code
enforces" reads the same number the validator uses.

## B-541 — A hook sat below the early return, so the screen could crash

**File:** `app/quest.tsx`
**Status:** Fixed

**Symptom.** The quest window could throw "Rendered fewer hooks than
expected" and show nothing at all. The screen renders the quest it was
asked for, and falls back to "This quest is gone." when there is none — but
the hook that draws the chain's gate line sat *after* that early return, so
the number of hooks changed with the quest.

**Root cause.** The early return was written first and the gate line was
added later, below it. React asks for the same hooks on every render of a
component, so a hook that is sometimes reached and sometimes not is a crash
waiting for the day the quest disappears — which is exactly what happens
when the day closes under the screen.

**Fix.** Every hook now sits above the early return. The gate line reads
the chain and the clock, both of which the screen has before it knows
whether the quest is still there.

**Verification.** `npm run typecheck` and the full suite. The screen's hooks
are unconditional: the file's own comment above the reply line says why,
and the gate line now obeys it.

## B-542 — The reply moment was read from the clock at the time it was asked

**File:** `src/domain/replies.ts`
**Status:** Fixed

**Symptom.** A quest cleared on time was called late once the clock had
passed its deadline. The celebration's line could change while it was on
screen, and the same world answered two different ways depending on when
it was asked about.

**Root cause.** `replyMomentFor` compared `now` with the expiry. The moment
a quest ended is a fact the world already holds — `completedAt` — and the
comparison used the clock of the question instead. The test that covered it
asked the question after the deadline, so it passed while the rule was
wrong.

**Fix.** The moment is read from the world: a quest is late when it ended
after its deadline, and the two moments the world recorded are compared
with each other. The clock is no longer part of the question.

**Verification.** `tests/replies.test.ts` — "does not change with the clock
it is asked at", and "is the late moment for a quest that ran out of time".

## B-543 — A quest whose clock ran out could still be completed for the full reward

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The timer could be beaten by a race. The expiry was applied by
a thirty-second tick, so in the half-minute before the tick ran, a quest
whose clock had run out could still be completed — paid in full, counted as
cleared, and it kept the stake it would have paid on the expiry. The same
action gave two different answers depending on when the app happened to
notice.

**Root cause.** `completeQuest` and `partialQuest` never looked at the
deadline. The deadline was enforced by a timer that ran elsewhere, so the
engine's answer depended on the tick rather than on the clock.

**Fix.** plan.md 7.1: "A quest that runs out of time enters the expired
state." The clock decides, in the engine, at the moment of the action. A
quest past its deadline cannot be completed, half-completed or started: it
expires, the same way the tick would have expired it, and the stake is
paid. `expireQuest` is the one place that expires a quest, and the tick
and the action share it.

**Verification.** `tests/quest.test.ts` — "does not complete a quest whose
time ran out", "gives the same answer whether or not the tick ran".

## B-544 — The System's late line was never spoken

**File:** `app/quest.tsx`, `src/domain/replies.ts`
**Status:** Fixed

**Symptom.** The plan writes six lines for every quest — on time, late,
partial, streak, personal best, dodged — and code picks the matching one.
The late line was never shown. A quest that ran out of time said "The clock
ran out." and nothing else, so the one line the System wrote for that
moment was dead weight in every plan.

**Root cause.** The reply line was only drawn inside the celebration, and
the celebration only plays for a completion or a partial. An expiry has no
celebration, so the line for it had nowhere to go.

**Fix.** The quest window shows the line the plan wrote when the quest is
closed, so the System says what it wrote for that moment. The line is the
engine's choice of moment, and the screen only draws it.

**Verification.** `tests/replies.test.ts` — "is the late moment for a quest
that ran out of time", and the screen's closed block draws that line.

## B-545 — The countdown was frozen between accepting and starting

**File:** `app/quest.tsx`
**Status:** Fixed

**Symptom.** The quest's clock froze between the moment it was accepted and
the moment it was started. The screen showed "60 min" and the number never
moved, while the world counted the time down. The user read a clock that
was not the clock.

**Root cause.** The screen's interval ran only while the quest was
`in-progress`. The clock, though, starts when the quest is accepted — the
time in between is the user's to read the quest.

**Fix.** The countdown ticks whenever the quest is on the clock: accepted
or running. The screen and the world read the same deadline.

**Verification.** `npm run typecheck` and the full suite. The screen reads
the run's own clock in `src/engine/timers.ts`, and the timer tests cover
the arithmetic.

## B-546 — The two-minute version was refused on an accepted quest

**File:** `src/engine/world.ts`, `app/quest.tsx`
**Status:** Fixed

**Symptom.** The quest window offered the two-minute version while the
quest was accepted but not started, and pressing it did nothing. The engine
moved the quest from `offered` to `accepted` and back, so a quest that was
already accepted could not make the jump.

**Root cause.** The transition was written as one path — offer, accept,
run — and the screen's button was wider than the path behind it.

**Fix.** The smaller version can be taken from an offered quest and from an
accepted one. A quest that is already running cannot: the work has
started.

**Verification.** `tests/quest.test.ts` — "can be taken from a quest that
was accepted and not started", "cannot be taken from a quest that is
already running".

## B-547 — The two-minute version paid the full reward and carried the full stake

**File:** `src/engine/economy.ts`, `src/engine/world.ts`, `src/engine/budgets.ts`
**Status:** Fixed

**Symptom.** The fallback was the best deal in the app. Two minutes of work
paid the whole quest's reward — the roll, the boost and all — and it carried
the quest's full stake, so a user could take the smaller version of every
quest and clear the day in minutes. The market's own copy said the opposite:
the reroll "swaps one open quest for its two-minute version, at a quarter
of the reward".

**Root cause.** The market built a *new* quest with a quarter reward, and
the fallback kept the quest it was standing in for, with its full reward and
its full stake. The two were the same swap in the app's own words and
nothing else.

**Fix.** The two-minute version is worth a quarter of the reward, and it
carries no stake: it is the way into the work, not a bet on it. One helper
(`smallerQuestReward`) holds the arithmetic, and the market and the
fallback both use it, so the copy and the code cannot drift apart.

**Verification.** `tests/quest.test.ts` — "is worth a quarter of the quest
it stands in for", "carries no stake", "costs nothing when it is put down".

## B-548 — The two-minute version opened a floor the chain keeps locked

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The chain's order could be broken through the smaller door. A
floor whose predecessor was not cleared was locked — the screen said so and
the button was disabled — but taking the two-minute version took it anyway
and moved the chain on.

**Root cause.** `acceptQuest` asks the engine whether the floor is locked.
The smaller version had its own door and never asked.

**Fix.** The smaller version goes through the same door as every quest: a
locked floor cannot be taken on, whichever way the user comes in.

**Verification.** `tests/quest.test.ts` — "cannot be taken from a floor the
chain keeps locked".

## B-549 — Today showed the full quest after the two-minute version was taken

**File:** `app/today.tsx`
**Status:** Fixed

**Symptom.** Two screens, two truths. The quest window showed "Two minute
walk, 2 minutes, 2 min" while Today's floor row still showed "Morning
walk, 20 minutes, 60 min" for the same quest.

**Root cause.** The row read the quest from the plan and never looked at
the run, so it did not know the user was living the smaller version.

**Fix.** The row reads the run and shows the smaller title, the smaller
target and the smaller clock when the two-minute version was taken.

**Verification.** `npm run typecheck` and the full suite.

## B-550 — The stage stopped as soon as the Space was replaced

**File:** `app/_layout.tsx`, `app/index.tsx`, `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** The stage ran on the Space, and the Space is the one screen the
app replaces. When the Plan reveal played, the Space was replaced by it and
the stage went down with it: the thirty-second tick stopped, the sealed
events stopped being evaluated, the interrupts stopped being delivered, the
notices stopped being armed and the auto-run worker stopped being set. The
day the user was living ran without a stage for as long as the reveal was
on screen — and the reveal is skippable, so "as long as" meant "until the
user tapped".

**Root cause.** `useAppLifecycle` was mounted by the Space, and the Space
is a route like any other. A stage belongs to the app.

**Fix.** The stage is a component of the root layout, above the navigator,
so it lives for the whole life of the app and every screen stands on it.
The Space no longer mounts it.

**Verification.** `npm run typecheck` and the full suite. The stage is a
hook and cannot be rendered without a renderer; the change is read in
`app/_layout.tsx` — one `Stage`, one `useAppLifecycle`, no route owns it.

## B-551 — The reveal’s beat never ended by itself

**File:** `app/plan-reveal.tsx`
**Status:** Fixed

**Symptom.** design.md 15.7 asks for a beat "under 2.5 seconds and
skippable". The beat played and then stopped: the screen waited for a tap
that the design does not ask for, and the Core sat there with the plan
written on it until the user noticed.

**Root cause.** The timer was owned by an effect whose dependency was the
plan object, and the screen writes the "shown" mark onto the plan as it
opens. The write replaced the plan object, the effect was rebuilt, its
cleanup took the timer back — and the guard that stopped a second timer
from being set was already set, so none was. The beat ended only when the
screen was taken away.

**Fix.** The timer lives in a ref and is not owned by the render: it is set
once, it survives the mark, and it dies with the screen.

**Verification.** `npm run typecheck` and the full suite. The screen is a
view; the fix is read in `app/plan-reveal.tsx` — one ref, one cleanup.

## B-552 — The dock stacked a copy of every destination the user visited

**File:** `src/services/navigation.ts`, `app/index.tsx`, `app/today.tsx`, `app/vault.tsx`, `app/you.tsx`, `src/components/Shell.tsx`
**Status:** Fixed

**Symptom.** The dock is a tab bar, and the back stack grew like a history.
Space → Today → Space left three screens behind the back gesture, two of
them the screen the user had just left, and every move between the four
destinations added another copy. A user who moved around the app for a
minute had to press back a dozen times to leave it.

**Root cause.** Every dock press was a plain `router.push`, and a push
always adds a screen. The Dock guarded only the destination it was already
on, so the copy was avoided in exactly the one case where it did not
matter.

**Fix.** The dock pushes its destination as a singular route: the copy that
is already in the stack is taken and brought forward instead of a second
one being added. A destination is in the stack once, and the back gesture
still reverses the last move. The rule lives in one place
(`goToDestination`), and the Dock's own guard is a named rule now
(`dockMovesTo`).

**Verification.** `tests/flow.test.ts` — "moves to another destination",
"does not move to the destination it is already on". The stack itself is
expo-router's, and the change is read in `src/services/navigation.ts`.

## B-553 — The ceremony left a second copy of the Space behind the back gesture

**File:** `app/complete-day.tsx`, `app/return.tsx`, `app/plan-reveal.tsx`, `app/today.tsx`, `app/awakening.tsx`, `src/services/navigation.ts`
**Status:** Fixed

**Symptom.** After the ceremony the user pressed back and saw the Space
again — the same screen, with the same line and the same dock, as if the
day had never been closed. The day was closed, the plan was written and the
next day was on the screen; the stack simply held the Space twice.

**Root cause.** The end of a flow replaced the current screen with the
Space, and the Space was usually already in the stack underneath. Replace
puts the new screen where the old one was; it does not know that the
screen it is putting there is already there.

**Fix.** The end of a flow goes to its screen without a trail: `dismissTo`
pops to the screen when it is in the stack and puts it there when it is
not. The ceremony, the return, the plan reveal, the empty Today and the
end of the Awakening all go that way now.

**Verification.** `npm run typecheck` and the full suite. The stack is
expo-router's; the rule is read in `src/services/navigation.ts`
(`goToScreen`).

## B-554 — The tap that started the app could be lost, or could open the screen twice

**File:** `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** A notification tapped while the app was dead opened the app
and sometimes did nothing at all. The response had been read and cleared,
so the tap was gone: the app opened on the Space while the notice that
brought it there still said there was an interrupt waiting.

**Root cause.** The stored response was read inside the same effect that
held the notification listener, and that effect was rebuilt every time the
interrupts changed. The read was still in flight when the effect was
rebuilt, and its `cancelled` flag — which existed to stop the navigation
after the screen went away — threw the answer away. Two reads at once
could also both see the same response and open the screen twice.

**Fix.** The read is taken once, on its own, and it belongs to the stage
rather than to the listener: the stage lives for the whole life of the app,
so a read that is in flight is not dropped by a listener being rebuilt. The
rule that decides whether a tap opens a screen is a named rule now
(`notificationTapIsLive`).

**Verification.** `tests/flow.test.ts` — the tap opens the screen only
while the interrupt is still waiting. The reading itself is in a service
and cannot be held without a device.

## B-555 — The missed days were only marked when the app was launched

**File:** `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** plan.md 5.5 — "if the user comes back after a gap, code marks
the unopened days as missed". An app that was left open and then put in the
background for a week never marked them: the world kept the days as though
they were still ahead, the penalty was never applied and the Return screen
never opened. The user came back to a day that had been gone for a week and
the app behaved as if it were still to come.

**Root cause.** The marking ran once, when the app launched, and the
one-shot was held by a ref that was rebuilt every time the Space was
mounted. Coming back was not coming back.

**Fix.** The marking runs whenever the app comes back to the front, launch
or not. It is idempotent — a day that is already marked is not a candidate
— so it costs nothing to ask again, and the Return screen opens only when
there was something to miss.

**Verification.** `npm run typecheck` and the full suite. The marking
itself is the engine's (`markMissedDays`) and was already held.

## B-556 — The day was written before the Awakening had finished

**File:** `src/domain/planning.ts`, `src/state/store.tsx`, `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** The user sat in the Awakening for a minute — the questions, the
mode, the persona, the letter — and the day was written before they
answered any of it. The plan was built from the profile the app started
with: no goals, the default mode, the default persona. The Awakening then
finished and wrote the real profile, and the day went on with the wrong one.

**Root cause.** The stage was on the Space, and the Space replaced itself
with the Awakening, so the tick that writes the day never ran before the
Awakening was done. The stage belongs to the app now, and the tick runs
from the first second of it: there was no rule that says a day waits for
the user to wake up.

**Fix.** There is no day before the Awakening. The planning guard refuses
a day before the user has woken up, the store's own entry point refuses it
too, and a world saved before the flag existed has the flag filled in from
the proof it carries — a letter, a plan, or a day that was lived.

**Verification.** `tests/planning.test.ts` — "refuses a day before the user
has woken up". `npm run typecheck` and the full suite.

## B-557 — The currency was written in the singular

**File:** `src/components/Surfaces.tsx`, `app/market.tsx`, `app/vault.tsx`, `app/gate.tsx`
**Status:** Fixed

**Symptom.** The reward chip announced itself to a screen reader as "2
key" — the number was right and the unit was wrong. The market's Gate row
read "1 keys", the vault read "1 shards". The number and the word beside it
disagreed, on the screens where the number is the point.

**Root cause.** Every screen wrote its currency by hand, and the glyph's
name — `key`, `shard` — is singular. One place got it right (the plain-text
line in `currencyLine`) and the rest did not, because the rule lived in one
caller instead of in the currency itself.

**Fix.** One module writes a currency now: `src/domain/currency.ts` holds
`unitOf`, `unitWord`, `amountLine` and `pluralWord`, and every screen uses
them. The chip's spoken form, the Gate row, the shelf, the vault and the
plain-text line are now written by the same rule.

**Verification.** `tests/copy.test.ts` — "the currency": one key, two keys,
twenty gold, forty xp, and the line that leaves the zeroes out.

## B-558 — The market spoke in placeholder tone

**File:** `app/market.tsx`
**Status:** Fixed

**Symptom.** A purchase closed the sheet and said "Bought." The shard
trade said "The Gate gave something up." The effect row of the one item
the code cannot deliver said "Not available yet." A refused purchase said
"The purchase did not go through." without saying why it was refused.

**Root cause.** The copy was written before the code knew what each item
did. The branches were placeholders for sentences nobody wrote, and design.md
16.11 says a placeholder is not a tone: it has to say what happened and
what to do.

**Fix.** Each item says what the user got ("One collectible added to the
Codex.", "The quest is now its two-minute version."). The one item the app
cannot deliver says so. A refused purchase shows the engine's own reason,
which always names the fact that stopped it, and the fallback still says
what happened.

**Verification.** `tests/copy.test.ts` scans every string in the app's own
sources for placeholder tone. The engine's refusal reasons were already
honest.

## B-559 — The System talked about itself in the third person

**File:** `src/engine/overrides.ts`
**Status:** Fixed

**Symptom.** With the "Exams" override the Space said "The System stays
quiet until evening." With "Leave me alone" it said "The System will not
speak unless asked." A line of the System's voice that describes the
System while it is not speaking, and states a rule the user did not ask
for.

**Root cause.** The lines were written as descriptions *of* the app instead
of as the app speaking. The first two overrides were written in the
System's voice; the last two were not.

**Fix.** The four lines are in one voice now: "The interrupts wait until
evening." and "Nothing interrupts you." The rule that a System line does
not talk about the System is now a test.

**Verification.** `tests/copy.test.ts` — "never talks about the System in
the third person", over all four overrides.

## B-560 — Three buttons were three words long

**File:** `app/complete-day.tsx`, `app/return.tsx`, `app/interrupt.tsx`, `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The Space offered "Close the day", the Return screen offered
"See the plan", and the interrupt screen offered "Go to today".
design.md 16.3 says a button is one or two words.

**Root cause.** The labels described the action instead of naming it. The
Space's label was also written twice — once in the selector and once in the
screen — so the two could drift apart.

**Fix.** "Close", "Next day" and "Today". The Space's label lives in the
selector, which is where the screen reads it from.

**Verification.** `tests/copy.test.ts` reads every `Button` label in
`app/` and holds it to two words. `tests/selectors.test.ts` holds the
Space's own label.

## B-561 — "Fewer calls" was the app's jargon, not the user's

**File:** `app/awakening.tsx`, `app/settings.tsx`
**Status:** Fixed

**Symptom.** The choice between a one-day and a two-day plan was explained
with "Fewer calls. The second day waits for its date." A "call" is the
app's word for a request to the model. The user never makes one.

**Root cause.** The copy was written from the implementation: the setting
exists because the planner is called less often.

**Fix.** The choice says what the user gets: "One plan covers two days. The
second waits for its date." in the Awakening, and "One plan covers two
days. The second day is written ahead." in the settings.

**Verification.** `tests/copy.test.ts` scans the app's own copy for
instructional and internal jargon.

## B-562 — The copy rules covered two fields and never put the copy back

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The validator checked the capitals and the word count of
`quest.title`, `quest.objective` and `plan.focus` — and even those were
warnings, so a plan that shouted shipped to the screen. The rest of the
copy the user reads was never checked at all: the reply lines, the System
lines of the sealed events, the question prompts, the Gate items, the
shelf, the two-minute titles, the chain names. And nothing was ever put
back: the rules could only say no.

**Root cause.** The rules were a list of field checks written inside the
validator. Every new field was another rule to remember, and there was no
way to repair a string — so the only options were to ship the copy as it
was written or to throw the whole day away over a full stop.

**Fix.** The rules live in one place now: `src/engine/copy.ts` holds the
checks and the repairs, and `applyCopyRules` walks every string the user
can read once. A string that is checked is a string that is repaired, so
the two cannot drift. The repairs are safe: a shouted word is put in
sentence case, the currency's name is put in lower case, a title's function
words are lowered, an exclamation mark in the System's voice becomes a full
stop. Nothing is cut — a title that is too long is a warning for the next
night, not a sentence with its end sliced off.

The validator runs the rules before every other check, so the rest of the
validator judges the copy the user will actually read. The notes reach the
next night capped at six, and the rest are counted instead of listed.

**Verification.** `tests/copy.test.ts` — the rules, the repairs, the plan
walk, the validator's persona handling and the cap.

## B-563 — The insight restated the tally

**File:** `app/complete-day.tsx`
**Status:** Fixed

**Symptom.** The Close Day screen showed "Nothing cleared." when the tally
above it read 0/4, and "Everything cleared." when it read 4/4.
design.md 16.6 says a label may not restate what the content already says,
and plan.md's own example of the line is a fact: "Best focus window this
week: 7 to 9am."

**Root cause.** The line was written as a summary of the counter, and the
counter was already on the screen. It was never a fact about the user.

**Fix.** A new module, `src/domain/insight.ts`, counts the hours the user
actually finished work in, over the week, and says it. The window is two
hours wide and the clock is the phone's own, so the line is the hour the
user lives in. One completion is not a window, so a thin day says nothing
rather than dressing a number up as a fact.

**Verification.** `tests/copy.test.ts` — "the insight at the close of the
day": the window, the hour words, and the day that is too thin to say
anything.

## B-564 — The starter day's two-minute title was five words long

**File:** `src/engine/starterPlan.ts`
**Status:** Fixed

**Symptom.** The two-minute version of "Put the phone down" was called
"Two-minute put the phone down" — five words, where a title is four or
fewer. The starter day is the copy the app ships without a model, so it
broke the rule the model is held to.

**Root cause.** The title was built by prefixing the quest's own title
without counting the words the prefix took.

**Fix.** The prefix is used only when the title has room for it. When the
quest's own title is already four words, the small version keeps it, and
the clock on the card says how small it is.

**Verification.** `tests/copy.test.ts` — "the starter day": the starter
plan breaks no copy rule, in the System voice and in the cute one.

## B-565 — The screen called the dungeon a chain

**File:** `app/today.tsx`, `app/quest.tsx`, `src/domain/lines.ts`
**Status:** Fixed

**Symptom.** A day whose dungeon collapsed said "The chain broke here." A
floor that was shut for its window said "The chain opens at 06:00." The
glossary in plan.md 24 names the thing a dungeon — "Dungeon. A themed chain
of quests with floors and a boss floor" — and design.md 21.8 asks for terms
that match that glossary: day, plan, dungeon, floor, quest, Gate, key,
codex, relic. The app taught the user a second word for the thing the day
is built around.

**Root cause.** The engine had grown its own vocabulary. The word "chain"
came from the glossary's own description of a dungeon and was never
replaced by the name the glossary gives it.

**Fix.** The screen, the line that explains a shut floor and the engine
behind it speak of dungeons. The line that says why a floor is closed now
reads "The dungeon opens at 09:00." and "The dungeon collapsed here."

**Verification.** `tests/terminology.test.ts` — "the name of the dungeon":
the line says dungeon, and the scan holds every source to it.

## B-566 — The engine and the prompt used the old word

**File:** `src/engine/world.ts`, `src/engine/validator.ts`,
`src/engine/planSchema.ts`, `src/engine/types.ts`, `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The model was taught that the thing it writes into
`dungeons` is called "the chain", and the validator answered with "The
chain shuts at 12:00, before the floor due at 21:00". The engine called
it `chainBroken`, `chainWaitReason` and `chainGateLine`, and the market
effect that unlocks a new chain was `unlock-chain` with a `chainId`.

**Root cause.** The same drift as B-565, one layer down: the code and the
prompt had their own word, so the word the user read and the word the
model wrote were not the same word.

**Fix.** The engine, the schema and the prompt speak of dungeons. The
market effect is `unlock-dungeon` with a `dungeonId`. The frozen prompt
keeps the one sentence that defines the word — "Dungeons: themed chains of
quests with floors" — because that is the glossary's own sentence and it
is where the model learns what a dungeon is.

**Verification.** `tests/terminology.test.ts` — "the name of the dungeon":
the prompt holds no old word, and the schema accepts the new effect and
refuses the old one.

## B-567 — The renamed market effect had no migration

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** A world saved on a build that knew `unlock-chain` came back
with an effect the type no longer declares. The shelf held a shape the
code could not read, and the one accessor that reads the effect found
nothing in it.

**Root cause.** The name of the effect is part of what is written to the
device. Renaming it on the way in is not enough: the world has to be
renamed on the way out too, or the saved world keeps the old name.

**Fix.** `migrateMarketStock` reads the shelf back item by item and
renames the old effect and its old id. The rest of the shelf is carried
over untouched.

**Verification.** `tests/persistence.test.ts` — "renames the market effect
that unlocks a dungeon": a world saved under the old name comes back with
the new one and keeps its id.

## B-568 — Nothing kept the app and the prompt on one word

**File:** `tests/terminology.test.ts`
**Status:** Fixed

**Symptom.** The old word came back the first time a screen needed a new
line: the copy pass before this one fixed the copy it had read and had no
way to know that the rest of the app still used another name.

**Root cause.** No rule held the vocabulary. A word is only right while
everybody agrees on it.

**Fix.** A test reads every source in `app/`, `src/` and `tests/` and
fails on the old word, except in the frozen prompt's definition and in the
migration that renames the old effect. It also reads the prompt and the
screen line, so the model's word and the user's word are checked against
each other.

**Verification.** `tests/terminology.test.ts` — three checks: the scan,
the prompt and the screen.

## B-569 — The names of the Gate and the Codex could lose their capital

**File:** `app/`, `src/domain/`, `src/components/`, `src/services/`
**Status:** Fixed

**Symptom.** The Gate and the Codex are the names of things, the way the
dungeon and the quest are ordinary nouns. Nothing stopped a sentence from
writing "the gate" or "the codex" while every other line wrote "the Gate"
and "the Codex".

**Root cause.** The capital was a habit, not a rule.

**Fix.** The scan reads every string the app shows and fails on a
sentence that writes either name in lower case.

**Verification.** `tests/terminology.test.ts` — "the names that are
proper": the Gate and the Codex keep their capitals in every line.

## B-570 — Every component metric was written by hand where it was used

**File:** `app/`, `src/components/`, `src/theme/tokens.ts`
**Status:** Fixed

**Symptom.** A row's height, a glyph's size, a card's radius and a chip's
floor were written as numbers inside the screen that used them. Twenty-four
files held their own copies, so a change to one measurement left the other
screens behind, and nothing could say what the app's measurements were.

**Root cause.** The token table only ever held the metrics the first screens
needed. Everything after that grew its own literal, and the design's rule —
"All components are built from tokens. No hardcoded colors, sizes or
springs" — was a sentence in a document rather than a fact about the code.

**Fix.** `src/theme/tokens.ts` is now the one home for every component
metric. The new entries are the ones the screens had been writing by hand:
`questionChipHeight`, `chipHeight`, `rarityPillHeight`, `gateHoldHeight`,
`marketTileHeight`, `sliderThumb`, `stepperWidth`, `switchInset`,
`gripSize`, `captionSlotHeight`, `lineMeasure`, `cardMinWidth`,
`numeralUnitNudge`, `trendHeight`, `trendStroke`, `dockGlyph`,
`dockGlyphHeight`, the five glyph sizes, `corePointRadius`,
`takeoverBloom`, `takeoverRipple` and `momentCircle`. Every screen and
component now reads them.

**Verification.** `tests/preShip.test.ts` — "writes no metric the table
already owns": a width or a height that matches a number the table owns
fails the build. The sweep touched twenty-four files.

## B-571 — Six rows could be shorter than the touch floor

**File:** `app/awakening.tsx`, `app/codex.tsx`, `app/market.tsx`,
`app/today.tsx`, `app/vault.tsx`, `app/you.tsx`
**Status:** Fixed

**Symptom.** The unlock list, the codex slots, the market's Gate row, the
floors on Today, the Vault's rows and the stat row on You were as tall as
their padding and their label happened to make them. A short label made a
row that a thumb could miss, and no line in the file said how tall the row
was supposed to be.

**Root cause.** The touch floor lived in the theme as `sizes.touchMin` and
was used by the buttons, but a row that draws its own height never had to
ask for it.

**Fix.** Every one of those rows now says `minHeight: sizes.touchMin`, so
the floor is written down and a longer label at 130% font scale grows the
row instead of shrinking the target.

**Verification.** `tests/preShip.test.ts` — "gives every touch target its
floor": every pressable in every screen has to name a height, and the
height has to come from the table.

## B-572 — The shadow was written twice, differently

**File:** `src/components/Forms.tsx`, `src/components/Shell.tsx`,
`src/theme/tokens.ts`
**Status:** Fixed

**Symptom.** The bottom sheet wrote its shadow as 28 of blur, 0.4 of
opacity and 24 of elevation; the dock wrote 22, 0.35 and 12. The design
allows one shadow — "large blur, low opacity, warm-black" — and the app had
two, written inline, where a change to the shadow had to be made twice and
the two had already drifted apart.

**Root cause.** The shadow was never a token. It was three numbers next to
the style that used them.

**Fix.** `shadow` in the token table holds the two shadows the app has, one
for the sheet and one for the dock, each keeping its own look, and each
carrying its own offset. The styles read them.

**Verification.** `npm run typecheck`; the only shadow numbers left in the
app are in `src/theme/tokens.ts`.

## B-573 — The Core's size was 38% of the screen in seven places

**File:** `app/index.tsx`, `app/quest.tsx`, `app/plan-reveal.tsx`,
`app/gate.tsx`, `app/you.tsx`, `app/complete-day.tsx`,
`src/components/core/Core.tsx`
**Status:** Fixed

**Symptom.** Every screen that draws the Core wrote `width * 0.38` for
itself, and the Core wrote `size * 0.38` for the radius of its own sampled
outline. A change to the Core's size on the Space changed it in one screen
and in none of the others.

**Root cause.** The ratio was a literal in eight files, and the literal was
also the Core's own geometry, which made it look like two different
numbers.

**Fix.** `sizes.coreWidthRatio` and `sizes.corePointRadius` hold the two
ratios, and every screen and the Core read them.

**Verification.** `grep 0.38 app/ src/` returns only the token table;
`npm run typecheck` is clean.

## B-574 — The disabled alpha was written three times

**File:** `src/components/Button.tsx`, `app/gate.tsx`, `app/question.tsx`,
`src/theme/surfaces.ts`
**Status:** Fixed

**Symptom.** A disabled button faded to 40%, a disabled hold pill faded to
40% and a disabled question option faded to 40% — by three separate
literals, while a constant called `DISABLED_OPACITY` already existed in
`src/theme/surfaces.ts` and only the button was reading it.

**Root cause.** The one constant that held the number was in the tone
module, and the two screens that needed the same number could not reach
it, so they wrote their own.

**Fix.** `opacity.disabled` is in the token table with the other opacities.
`DISABLED_OPACITY` reads from it, and the button reads the table directly.

**Verification.** `tests/preShip.test.ts` — "writes no alpha by hand": no
screen or component may write a number where an alpha goes.

## B-575 — The dim, the grain and the coin's ink were alphas of their own

**File:** `app/market.tsx`, `app/today.tsx`, `src/components/Background.tsx`,
`src/components/Glyph.tsx`
**Status:** Fixed

**Symptom.** The design names four alphas — an unaffordable item at 50%, a
cleared floor at 90%, a missed floor at 75% and the film grain at 3 to 4% —
and the app wrote each of them where it was used, along with the 22% ink
inside the coin glyph.

**Root cause.** Same cause as the disabled alpha: a number the design names
was not a number the app could share.

**Fix.** `opacity.dimmed`, `opacity.cleared`, `opacity.missed`,
`opacity.grain` and `opacity.glyphInk` live in the token table, and the
four files read them.

**Verification.** `tests/preShip.test.ts` — "writes no alpha by hand".

## B-576 — Nothing ran the pre-ship checklist

**File:** `tests/preShip.test.ts`
**Status:** Fixed

**Symptom.** `docs/design.md` §21 asks twelve questions of every screen
before the app ships. Nothing asked them. A border, a radius written by
hand, a second accent, a primary action that scrolls away or a screen with
two focal cards could all arrive without a single thing noticing.

**Root cause.** The checklist was a document. The design's other rules had
tests because someone wrote them one at a time; this one had none.

**Fix.** A new test reads the sources and asks the questions a source can
answer: every radius comes from the scale, every touch target names its
floor, no metric the table owns is written by hand, no alpha is written by
hand, one accent per screen, clay only where something is lost, one
primary action, the primary action out of the scrolling body, one focal
card, no spring numbers outside the theme, every ambient layer pauses when
the user cannot see it, and no moment runs past two and a half seconds.

**Verification.** `tests/preShip.test.ts` — twelve checks over every screen
and every component. The border, case, copy and contrast checks stay in
`tests/designLaws.test.ts`, `tests/copy.test.ts` and
`tests/contrast.test.ts`, so nothing is asked twice.

## B-577 — The focal card was three copies of a component nobody used

**File:** `app/index.tsx`, `app/gate.tsx`, `app/vault.tsx`
**Status:** Fixed

**Symptom.** The design has one focal card — bone, ink, `r-xl` — and the
app has a `ShapeCard` component that draws it. No screen used that
component. The Space's title card, the Gate's reveal card and the Vault's
key card each wrote the same three lines of style by hand, so the rule the
component existed to hold was held in three places instead of one, and the
component itself was dead code.

**Root cause.** The component was written before the screens that needed
it, and the screens grew their own cards instead.

**Fix.** The three screens draw `<ShapeCard focal>` and keep only what is
theirs — the gap, the alignment and the floor — in their own style. The
bone, the radius and the padding come from the component, and the tone
rule stays in `shapeCardTone`.

**Verification.** `tests/preShip.test.ts` — "gives every screen at most one
focal card": the count is the component's focal cards plus any focal card a
screen wrote by hand, and it may not exceed one.

## B-578 — The plan's state machine was a table nobody ran

**File:** `src/engine/stateMachines.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** `src/engine/stateMachines.ts` held a table of where a plan may
go: `drafting → validated → active → amended → closed → reviewed`. The
engine never asked it. `activatePlan` wrote `'active'`, `amendPlan` wrote
`'amended'` and `closeDay` wrote `'closed'` by hand, so the table was a
document that described a rule the code did not have. A plan could be
closed and put back on the stage by the next call, which would hand the day
a fresh set of runtimes and throw away the work the user had done.

**Root cause.** The tables for the day and the quest were run through
`transitionDay` and `transitionQuest`; the plan's table was written in the
same pass and never wired in.

**Fix.** The engine asks the table. `activatePlan` moves the plan
`→ active`, `amendPlan` moves it `→ amended` and `closeDay` moves it
`→ closed`, and a move the table refuses stops the change. A closed plan
cannot go back on the stage, and a plan that was never validated cannot
skip the step.

**Verification.** `tests/conformance.test.ts` — "the plan's own state
machine": the table's own moves, the day taken through its states, a closed
plan refused a second time, and the refusal carrying a reason.

## B-579 — The day was created in the state `active` by hand

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** `activatePlan` built the day's runtime with `state: 'active'`
written into the object literal. Every other day move went through
`transitionDay` — the miss, the close — so the day had one moment where the
table did not apply, and the day it opened was the day the user later saw
closed.

**Root cause.** The day is created rather than moved, so the creation was
written as a literal instead of as a move from the state the day starts in.

**Fix.** The day is created as a planned day and moved by the table:
`transitionDay('planned', 'active')`. One rule now covers the opening of a
day as well as the closing of it.

**Verification.** `tests/conformance.test.ts` — the day that is taken
through its states; `tests/world.test.ts` — the opening of a day.

## B-580 — The plan state `reviewed` could never be reached

**File:** `src/ai/planner.ts`, `src/engine/world.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** `docs/plan.md` §14.2 lists `reviewed` as a state a plan may
hold, and the type and the table both knew it. Nothing ever set it. The
weekly review read the week's days, rewrote the patterns and the needs map,
and left every plan it had read in the state `closed` for ever. The week a
plan belonged to was invisible to the world.

**Root cause.** The review reads a week of digests and applies its own
output; the plans of the days it read were never part of that output, and
nothing else moved them either.

**Fix.** The review names the days it looked at — `runWeeklyReview` returns
them, and the days are chosen where the digests are chosen — and
`applyWeeklyReview` moves those plans `closed → reviewed` through the plan's
own table. A plan that was not reviewed is left alone, and a reviewed plan
is trimmed with the closed ones, so the book does not grow.

**Verification.** `tests/conformance.test.ts` — "the week the review read":
the plan of a day the review covered is marked, and the plan of a day it
did not cover is not.

## B-581 — The mode lock-in had two homes

**File:** `src/engine/types.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** `MODE_LOCK_DAYS = 7` was exported from the engine's types and
read by nothing. `setMode` wrote `addDays(today, 7)` with the number in
the call. The number the plan names — seven days — lived in a constant
nobody read and in a literal that could drift from it.

**Root cause.** The constant was written when the mode rules were drawn up
and the function was written later, with the number already in hand.

**Fix.** `setMode` reads `MODE_LOCK_DAYS`. The one number is in the one
place.

**Verification.** `tests/world.test.ts` — the mode lock-in; the constant is
now on the path the rule takes.

## B-582 — The day's effort was counted in two places

**File:** `src/engine/budgets.ts`, `src/engine/validator.ts`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** `totalQuestMinutes` was exported from the budget table and
read by nothing. The validator reduced the carried quests by hand and
`lightenDay` reduced the plan's quests and its sealed quests by hand, in a
different shape each time. The day the model was asked to keep under the
cap and the day the engine scaled down for an override counted their
minutes in two different ways.

**Root cause.** The helper was written with the budget table and the two
call sites were written against the shape in front of them.

**Fix.** Both call sites read `totalQuestMinutes`. The validator asks it
about the quests the day carries and `lightenDay` asks it about the plan
and its sealed content, which is the same list written in one place.

**Verification.** `tests/validator.test.ts` — the effort cap;
`tests/world.test.ts` — the lighter day.

## B-583 — The device wait had two numbers

**File:** `src/services/deadline.ts`, `src/services/signals.ts`
**Status:** Fixed

**Symptom.** `DEFAULT_DEADLINE_MS = 4000` was exported from the deadline
module and read by nothing, and `src/services/signals.ts` declared its own
`SIGNAL_DEADLINE_MS = 4000`. The two numbers were equal by accident. The
day's close waits on those reads, and the number that says how long a
device is given was written down twice.

**Root cause.** The signal module needed a deadline before the shared
module had one.

**Fix.** The signal module reads the shared number. The wait a device is
given has one home.

**Verification.** `tests/signals.test.ts` — the bounded read;
`tests/deadline.test.ts` — the deadline itself.

## B-584 — The quest states were spelled out in eight places

**File:** `app/index.tsx`, `app/quest.tsx`, `app/today.tsx`,
`app/complete-day.tsx`, `app/you.tsx`, `src/domain/selectors.ts`,
`src/engine/world.ts`
**Status:** Fixed

**Symptom.** "Done" was written as `completed || partial`, "live" as
`accepted || in-progress` and "failed" as `declined || expired` in eight
files, in the engine as well as in the views. The engine's own state
machine had three helpers for exactly these three readings, and no screen
used them. A state added to `QuestState` would have had to be found in
every one of those files.

**Root cause.** The helpers were written for the state machine and the
screens were written before them.

**Fix.** `isQuestDone`, `isQuestLive` and `isQuestFailed` are used
everywhere a quest's state is read as one of those three things. The
strings `'completed'` and `'partial'` now appear only where a quest is
paid, scored or moved — where the difference between them matters.

**Verification.** `tests/conformance.test.ts` — the dead-export audit
reads every source; `tests/world.test.ts` and `tests/selectors.test.ts` —
the day and the tally.

## B-585 — The rank order was written down twice

**File:** `src/engine/types.ts`
**Status:** Fixed

**Symptom.** `RANKS = ['E', 'D', 'C', 'B', 'A', 'S']` sat in the engine's
types beside `RANK_THRESHOLDS`, which holds the same order with the levels
that earn it. The copy was read by nothing and could have lost a rank while
the real table kept it.

**Root cause.** The order was written as a convenience before the curve
that earns the ranks was drawn up.

**Fix.** The copy is deleted. The rank order lives in the table the level
curve reads.

**Verification.** `tests/economy.test.ts` — the ranks and the curve.

## B-586 — A reset of the world was written and never offered

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** `clearWorld` removed the world and the memory from storage and
was called by nothing. It was the only thing in the app that could throw
away the user's history, and it was not on any screen.

**Root cause.** It was written when the persistence layer was set up, for a
feature that was never built.

**Fix.** The function is deleted. `docs/design.md` §15.14's list of
settings has no "erase everything" row, and `docs/plan.md` §16.4 keeps the
history on the phone; an export and an import are a later feature, and a
half-built reset that no screen reaches is neither.

**Verification.** `tests/persistence.test.ts` — the migration and the
save; nothing calls a reset.

## B-587 — The compaction rule was wrapped in a function nobody called

**File:** `src/memory/compact.ts`
**Status:** Fixed

**Symptom.** `compactFiles(files, budgetFor)` checked whether the pattern
file was over its budget and compacted it if it was. Nothing called it. The
journal compacts the pattern file with `compactPatterns` on every write
instead, so the rule the plan names was applied — but by a different route
than the one the wrapper described, and the wrapper was a copy of the
decision waiting to drift.

**Root cause.** The wrapper was written first, with the budget lookup it
needed; the journal found a simpler route and the wrapper was left behind.

**Fix.** The wrapper is deleted and the comment says where the rule is run:
the journal compacts the pattern file when it writes to it. The files the
model writes are still left alone — the model owns its own words.

**Verification.** `tests/memory.test.ts` — the pattern file and its
compaction.

## B-588 — The overlay row promised a permission the build could not hold

**File:** `app/settings.tsx`, `src/native/index.ts`
**Status:** Fixed

**Symptom.** The Settings screen's "Interrupt overlay" row read "Not
granted" and opened Android's overlay settings when it was tapped. In a
build with no native module — a bare development build — the app is not in
that list at all, so the row was a promise the app could not keep and a
button that led nowhere. The bridge's own fact, `nativeAvailable`, was
exported and read by nothing.

**Root cause.** The row assumed the bridge was there. Nothing in the app
checked, and the check the bridge already had was not used.

**Fix.** The row reads the bridge: with no module it says "Not in this
build", the tap is not offered, and a line under the group says that the
signals and the overlay are not in this build. A row that cannot be
satisfied says so instead of inviting the user to try.

**Verification.** `tests/native.test.ts` — the bridge's own fact;
`tests/conformance.test.ts` — the export is read by the app.

## B-589 — Four exports were written and never read

**File:** `src/components/Text.tsx`, `src/theme/surfaces.ts`,
`src/engine/starterPlan.ts`, `src/engine/timers.ts`
**Status:** Fixed

**Symptom.** `SystemLine` was a component that drew the System's own line
in the display face; no screen used it, and the screens that show that line
draw it themselves. `DISABLED_OPACITY` was the number for a disabled
control and had lost its last reader when the Button took the table.
`STARTER_QUEST_LIMIT` was the starter plan's own limit and the starter plan
never asked it. `isExpired` was a quest's clock beside `pastDeadline`, which
is the clock alone.

**Root cause.** Each was a helper written beside the thing it was meant to
serve, and the thing grew its own copy instead.

**Fix.** All four are deleted. The disabled alpha is in the token table,
the starter plan's limit is the budget table's, and the clock has one name.

**Verification.** `tests/conformance.test.ts` — "exports nothing that
nothing reads".

## B-590 — Five dead aliases and two dead writers sat beside the real ones

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** `worldPhaseFor` was an alias of `phaseForDays`, `rankOf` of
`state.economy.rank`, `todayPlan` of the `currentPlan` selector,
`daysMissedSince` of the missed-day rule and `openDungeon` of the dungeon
advance — five names for things that already had a name, each reading a
rule from a different place. `upsertStat` and `addTitle` were writers for
the stats and the titles that the weekly review writes itself, and they
read the same limits from the same table.

**Root cause.** Each was written while a rule was being shaped and kept
when the rule settled on another name.

**Fix.** All seven are deleted. The phase, the rank, today's plan, the
missed days, the dungeon and the stats each have one reader and one writer
again.

**Verification.** `tests/conformance.test.ts` — "exports nothing that
nothing reads".

## B-591 — Two states of the table were words, not states

**File:** `src/engine/types.ts`
**Status:** Fixed

**Symptom.** `docs/plan.md` §14.2 lists a user's state — active, idle,
scrolling, in-quest, resting, sleeping, away — and a System mode —
planning, executing, intervening, reviewing, dormant. The engine had a
type for each and nothing that read either. The user's state is carried by
the signals the phone reads and the conditions the rules fire on; the
System's mode is carried by the facts it is made of — the plan being
written, the day being live, an interrupt waiting, a review due.

**Root cause.** The table was copied into types before the rules that
would read it were written, and the rules grew their own shape instead.

**Fix.** The two types are deleted and the comment says where the states
live: the signals and the conditions of §14.1 for the user, and the facts
the System is made of for itself. Every other row of that table — the day,
the quest, the dungeon, the plan, the day type, the overrides, the world
phase — is still a state the engine holds.

**Verification.** `tests/conformance.test.ts` — the dead-export audit
reads every source; `tests/contract.test.ts` — the schema and the type
still agree.

## B-592 — The permission rows went stale the moment the user left for the settings

**File:** `app/settings.tsx`, `src/hooks/useAppForeground.ts`
**Status:** Fixed

**Symptom.** The Settings screen's "Interrupt overlay", "Battery exemption"
and "Exact alarms" rows were read once, when the screen opened, and never
again. The user taps "Interrupt overlay", the system settings open, the
user grants the permission there and comes back — and the row still says
"Not granted". The tap could never make the row true: the refresh behind
the tap ran while the system settings was still in front of the app, so it
read the state before the user had changed it, and no later read ever
happened.

**Root cause.** The permissions live outside the app, in the system
settings, and they can be granted or revoked there while the app is in the
background. The screen treated the first read as the truth forever, and
the Usage Access and Health Connect switches — which are read on every
foreground by `useSignalSync` — were the only ones that kept up.

**Fix.** The screen reads every permission again the moment the app comes
back to the front. A new hook, `src/hooks/useAppForeground`, runs a
callback on that transition; the Settings screen re-reads the overlay, the
battery exemption, the exact alarms and the worker's registration. A row
that can be changed outside the app is read every time the app is in front
of the user.

**Verification.** `tests/settings.test.ts` — the summary the screen draws
reports each permission from the device's answer, and the screen reads it
again on the foreground.

## B-593 — The Goals row squeezed the goals into one truncated line

**File:** `app/settings.tsx`, `src/domain/settings.ts`
**Status:** Fixed

**Symptom.** The Goals row showed the user's goals joined with commas —
"Lose weight, Run a marathon, Sleep earlier" — inside a row that is one
line high and truncates its value. With two goals or more the row was
unreadable, and the row claimed to show the goals while showing the first
few words of a fragment.

**Root cause.** The value was written as a list-to-string in the view,
where the shape of the row was not considered.

**Fix.** The row carries the count: "None", "One goal", "Two goals", "3
goals". It is what one line can honestly hold, and the user's own words
are in the sheet behind it, one per line, as the sheet says.

**Verification.** `tests/settings.test.ts` — "counts the goals instead of
squeezing them into one line".

## B-594 — The screen's account of itself was written in the view

**File:** `app/settings.tsx`, `src/domain/settings.ts`
**Status:** Fixed

**Symptom.** Every value the Settings screen showed was computed inside
the view: the letter's state, the goals, the mode, the persona, the plan
length, the reveal, the worker's line, the three permissions, the storage
row and its note. None of it could be asked about, so none of it was held
by anything: a value that fell out of step with the state it described was
a line in a file that nobody read.

**Root cause.** The screen was written before there was a rule to hold,
and the values went where the markup was.

**Fix.** The values live in `src/domain/settings.ts`, which knows the
state and the device's answers and writes what the screen shows. The
screen draws what that module says, and the module is what the test asks.
The mode and the persona lists moved with it, so the names the screen shows
and the names the summary writes are one list.

**Verification.** `tests/settings.test.ts` — eight tests over the whole
summary: what it has written, the goals, the mode and the persona, the
plan and the reveal, the worker's line, the three permissions, the build
without the bridge, and the refused write.

## B-595 — Two hooks listened for the foreground in two ways

**File:** `src/hooks/useSignalSync.ts`, `src/hooks/useAppForeground.ts`
**Status:** Fixed

**Symptom.** `useSignalSync` subscribed to the app state itself, and the
new foreground hook subscribed to it in the other way. Two listeners for
the same event, written twice, in the file that existed first and in the
file that came later.

**Root cause.** The signal hook was written when the signals were the only
thing that had to be read on the foreground; the general hook came after
it, and the first was not folded into the second.

**Fix.** `useSignalSync` now uses `useAppForeground`. One way to listen
for the foreground, and the signal hook is the one caller that cares about
the signals.

**Verification.** `npm run typecheck` — the hook is used by the screen and
by the signal sync, so neither copy can drift.

## B-596 — The consent outlived the permission it was based on

**File:** `src/state/store.tsx`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The Usage Access and Health Connect switches were turned on by
the app and never turned off. The user revoked Usage Access in the system
settings — a thing they are free to do at any time, and the one thing a
permission row is there to warn them about — and the app went on reading
the usage digest as if the permission were still granted. The numbers the
app had already collected stayed in the world, and the screen kept saying
the signal was shared.

**Root cause.** The consent was written once, when the permission was
granted, and nothing ever took it back. `syncSignals` read whether the
permission was granted and used the answer to decide whether to *read* the
signal, but it never compared it against what the app was already holding.
The flag in the settings was a promise the app made to itself; the
permission was a fact the device could revoke, and the two had no rule
between them.

**Fix.** The consent follows the device in both directions. A new engine
function, `applySignalGrants(state, { usage, health })`, is the only thing
that writes the two flags: a grant turns the signal on unless the user
opted out of it here, and a revocation turns it off and drops the usage
facts the app was holding, so the numbers go with the consent. The store's
`syncSignals` calls it with the device's answer, on every foreground.

**Verification.** `tests/signalsConsent.test.ts` — seven tests: a grant
turns a signal on, a revocation turns it off and drops the facts, an
opt-out survives a grant, a revocation does not clear a signal that was
never on, and the world is returned unchanged when nothing moved.

## B-597 — The Awakening ignored a refused mode change

**File:** `app/awakening.tsx`
**Status:** Fixed

**Symptom.** The Awakening asked for a mode, and then set the mode twice:
once through `setMode`, which refuses a change that the lock-in forbids, and
once through the profile patch, which does not refuse anything. The refusal
was thrown away. The screen finished, and the world held a mode the user
never chose — a mode the Settings screen would then show as locked for
seven days, with no way to change it.

**Root cause.** The Awakening wrote the mode through two doors at once. The
locked door had the rule and the plain door did not, and the plain door was
called after it, so it won.

**Fix.** The mode is set once, through the locked action, and the result is
read. A refusal keeps the Awakening open on the mode scene and says why
underneath the choices, the same way the Settings sheet does. The profile
patch no longer carries the mode at all.

**Verification.** `tests/settings.test.ts` covers the refusal the Settings
sheet draws; the Awakening reads the same `ModeChangeResult` the sheet
reads, so there is one answer to the question and one way to show it.

## B-598 — The number and the noun disagreed with each other

**File:** `src/domain/selectors.ts`, `src/domain/lines.ts`, `app/return.tsx`,
`app/index.tsx`, `app/plan-reveal.tsx`, `app/quest.tsx`, `app/market.tsx`,
`src/memory/journal.ts`, `src/engine/copy.ts`
**Status:** Fixed

**Symptom.** The System said a number and a noun, and the noun did not
follow the number. A quest with one minute left on the clock put "one
minutes left." on the Space. One missed day put "1 days missed." on the
Return. A condition that counted one floor put "1 floors are down." in the
interrupt, and the shut dungeon said "The dungeon opens after 1 days in a
row." The Plan reveal said "1 floors", the screen reader heard "Quest in
progress, 1 minutes left", and the journal wrote "+1 keys" and "used the
two-minute version 1 time(s)". Every one of those lines says two things at
once, and both of them are wrong.

**Root cause.** The number and the noun were written in the same string, so
nothing could hold them together. A line written as `${count} minutes`
cannot know how many there are, and the moment the number is one the line
is broken.

**Fix.** One rule, in one place: `countNoun`, `pluralNoun` and `verbFor` in
`src/engine/copy.ts` — the module that already holds the house style of
every string. The number and the noun are written together by the rule, so
they cannot fall apart, and the verb agrees with them too. Every line that
writes a number now goes through it: the Space, the Return, the interrupt,
the shut dungeon, the Plan reveal, the quest screen and its screen-reader
label, the market's shelf, and the journal's own line. The currency's
plural rule was the same rule written twice, so it now stands on the one.

**Verification.** `tests/voice.test.ts` — sixteen tests over the rules and
the lines, and a scan that reads every source the user reads and fails on
the shape of the bug: a number in front of a plural noun. The prompts and
the validator's messages are not in the scan: their numbers are constants
that can never be one.

## B-599 — A day with no dungeon was called floors

**File:** `src/domain/selectors.ts`, `src/domain/lines.ts`
**Status:** Fixed

**Symptom.** The Space said "N floors today." whatever the day held. A day
with no dungeon at all — only quests outside one — said "one floors today."
A quest outside a dungeon is a quest, and plan.md §24 gives "floor" its own
meaning, so the line used the wrong word. Worse, the count came from the
quests that were *on the stage*: a sealed quest that had just been revealed
was in the number, and design.md §15.2 says a sealed quest is not shown
until it fires.

**Root cause.** The line counted the first dungeon's floors and fell back to
the number of the day's quests, so the same word covered two different
things and the count came from the live state rather than from the plan.

**Fix.** `dayShapeLine` names the day as it is: the floors the plan wrote
and the quests it wrote, each in its own number, and only the plan's own
work. "3 floors and 1 quest today." when the day has both, "2 floors
today." when it has a dungeon, "1 quest today." when it does not. A sealed
quest is never in the number, because it is not in the day until it fires.

**Verification.** `tests/voice.test.ts` — the day with a dungeon, the day
with only quests, the day with both, and the day with a sealed quest that
was never revealed.

## B-600 — The System's numbers were written two ways

**File:** `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The Space said "two floors today." and, a minute later, "11
minutes left." The same screen, the same kind of fact — a count — written
in two styles, because one helper spelled the numbers from zero to five and
wrote digits from six. The style of a number changed as the number changed,
so the countdown switched from words to figures while it was running.

**Root cause.** A helper held a rule that had no reason behind it: spell
the small ones, write the rest as digits. The design does not ask for that
either way — §16.4 quotes the System's own line in figures ("11 minutes
left"), §15.4 quotes it in figures again ("47 minutes"), and §11 and §15.6
spell theirs out. The design is two ways on the same line, so the app has
to pick one and keep it.

**Fix.** The app writes figures, everywhere, and the noun agrees with them.
A figure never changes style as the count runs, the app's other numbers
are already figures ("1 key", "4 keys", "3 days missed."), and the design's
two quotes in figures are the ones about the System's own line. The helper
that spelled the small numbers is gone.

**Verification.** `tests/voice.test.ts` — the Space's line is "2 floors
today." and "11 minutes left." and "1 minute left.", and the scan fails on
any line that writes a number in front of a plural noun.

## B-601 — The override gave way to the streak in two of the five states

**File:** `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The Space's one quiet extra was the override in three of its
five states and the streak in the other two. A user who set "Sick" and then
started a quest saw the streak under the Core, while the same user with no
quest running saw "Sick". The rule was written down — the streak gives way
to the override — and the rule was not in the code.

**Root cause.** The choice between the two was written into three of the
five branches and left out of the other two, so the same rule had two
homes and one of them was empty.

**Fix.** One value, computed once: the override first, the streak second,
and never both. Every branch draws the same quiet extra.

**Verification.** `tests/selectors.test.ts` — the override holds the caption
in the running state and in the idle state.

## B-602 — The view carried a state that nothing read

**File:** `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** `SpaceView` carried an `awaitingReveal` field that every
branch of the view returned and that no screen ever read. The line already
says that the plan waits for the morning, so the field was a second copy of
a fact with nothing reading it — a promise about the future, waiting to
drift from the line beside it.

**Root cause.** It was added to the view model when the rule behind it was
written, and the screen ended up carrying the state in the line instead.

**Fix.** The field is gone. The line says it, and the line is what the
user reads.

**Verification.** `npm run typecheck` — the field was read by nothing but
the test, and the test now asks the line.

## B-603 — The override bent the day only when there was no model

**File:** `src/state/store.tsx`, `src/engine/world.ts`, `src/domain/verbs.ts`
**Status:** Fixed

**Symptom.** The user said "Sick" and the day stayed the same size. The code
scaled the day down itself — but only on the branch where no model was
configured. With a model in place, the day bent only if the model answered:
a refused wake budget, a failed call, or an answer that did not fit left the
user with the full day they had just said they could not do. A rewrite has
no fallback (plan.md §6.3b), so the promise the engine's own comment made —
"a user who says they are sick and is answered with a full day has not been
answered" — was kept only in the one case where it did not matter.

**Root cause.** The code floor and the model's rewrite were two branches of
one action, and the floor was on the branch that was easier to reach. The
day's shape depended on whether a model was configured and whether it
answered, so the user's own word was the least reliable thing in the day.

**Fix.** The floor comes first and always. `applyOverride` in the engine
sets the override and bends the day in one step, and the store asks the
model to write a better day on top of it — the rewrite is the model's wake
and the day's budget is the model's. The floor itself is not an AI wake
(plan.md §6.4 is about the *mid-day AI wakes*), so it costs the day none of
its wakes: `amendPlan` takes the choice, and the engine's own scale-down
does not spend one. The rule is asked in one place, `overrideVerb`, so a
test can hold it.

**Verification.** `tests/verbs.test.ts` — the day bends; it bends the same
way with a model and without one; the floor spends no wake while the
model's rewrite spends one; clearing the override leaves the day alone.

## B-604 — The memory filed a second answer the world refused

**File:** `src/state/store.tsx`, `src/domain/verbs.ts`
**Status:** Fixed

**Symptom.** The world kept one answer to a card and the memory kept two.
The engine refuses a second answer to the same card — the card was asked
once and the answer that counts has been given — but the store filed the
answer into the memory file on every call, refused or not. The planner
reads the memory, so the next day was written from a user who had answered
the same question twice.

**Root cause.** The filing was done from the tap, not from the world. The
action wrote the memory after the update and never asked whether the world
had taken the answer.

**Fix.** The answer is filed from the world. `answerVerb` asks the engine,
reads the answer back out of the world — the engine caps a long answer, and
the memory has to hold the same words the world holds — and says whether
the answer was new. The store files only a new one.

**Verification.** `tests/verbs.test.ts` — the first answer is new and the
second is not; the world holds one answer; and the store files the answer
only after the freshness guard.

## B-605 — The close read the device before the engine agreed

**File:** `src/state/store.tsx`, `app/complete-day.tsx`, `src/domain/verbs.ts`
**Status:** Fixed

**Symptom.** The Complete Day button read the usage and the health digest
before the engine was asked to close the day. A close that could not happen
— the day was already closed, or it was a day that was never opened — still
went out to the device and collected what the user had agreed to share, for
a day that was not closing. And the action answered nothing, so the screen
ran its whole ceremony — the tally, the rewards, the debrief — for a day
that had not closed.

**Root cause.** The close is the one action that reads the device, and it
read before it knew whether there was a close to do. The action's answer
was the digest's, which nobody read.

**Fix.** `dayCanClose` asks the engine's own rule first: the day has to be
there, it has to have a plan, and it has to be active. Nothing is read for a
close that cannot happen. The action answers whether the day closed, and the
screen steps aside when it did not.

**Verification.** `tests/verbs.test.ts` — an active day can close, a closed
one cannot, a day that was never opened was missed rather than closed, and
the engine holds one digest after two closes.

## B-606 — The screen celebrated what the engine refused

**File:** `app/quest.tsx`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The quest screen tapped "Done" and showed "Quest complete" with
the reward the quest had paid — whether or not the engine had completed it.
The engine refuses a completion it cannot make (a quest that is no longer
live, a quest whose plan no longer holds it), and the refusal was read as
`undefined` and treated as success. The dodge was the same: "Dodged." with
the price of the dodge, for a dodge that never happened. The accept was the
same, with a haptic for a quest that was not taken on.

**Root cause.** The verbs answered nothing, so the screen assumed. A screen
that cannot tell whether the world changed will celebrate a world that did
not.

**Fix.** The verbs answer. `acceptQuest` and `declineQuest` say whether the
quest was taken on or put down; `completeQuest` and `partialQuest` already
answered, and `undefined` now means "the engine refused" rather than
"something went wrong". The screen shows a moment only when there is
something to show.

**Verification.** `npm run typecheck` — the quest screen reads the answer
of every verb it fires, and the store's answers are typed.

## B-607 — Two verbs on the app's surface did nothing

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The store offered `activatePlan` and `setMemory` to every
screen, and no screen ever called either. `activatePlan` put a plan on the
stage without any of the guards the rest of the app asks: it would have
opened a day for a future date, or a plan that was already closed. The
memory writer was one line away from a screen that broke the memory's
budgets.

**Root cause.** They were written when the store was the app's only door,
and the doors they opened were closed one by one — the plan-book staging,
the plan waits, the memory writers — without the verbs going with them. The
dead-export audit reads the modules, not the shape of a store's value, so
nothing held them.

**Fix.** Both are gone. `activatePlan` was the plan book's job and the
engine's; `setMemory` was the store's own, and the screens have no reason
to write the memory by hand.

**Verification.** `npm run typecheck` — the store's surface is the one the
screens use, and every verb on it is called by one of them.

## B-608 — The schedule wrote "1 day(s)"

**File:** `src/memory/journal.ts`, `tests/voice.test.ts`
**Status:** Fixed

**Symptom.** The schedule the planner reads said "Plan length: 1 day(s)".
The noun was written so that it could be both, which means it was wrong for
every number: "one days" when there is one day, and "1 days" when there are
not. The line reached the model that writes the next day.

**Root cause.** The voice pass fixed the number and the noun in the app's
own lines and left the memory writer out of the scan, so the one file the
planner reads most closely was never checked.

**Fix.** The line goes through the house rule, and the scan covers the
memory as well as the screens. The scan has a second rule now as well: a
noun written as "noun(s)" is wrong for every number, and it is caught
whatever it follows.

**Verification.** `tests/voice.test.ts` — the scan reads `src/memory` as
well as the app's own sources, and fails on a number in front of a plural
noun and on the "noun(s)" form.

## B-609 — The Codex row was a bare number ("3 collected")

**File:** `app/vault.tsx`
**Status:** Fixed

**Symptom.** The Vault's Codex row read "3 collected". The number had no
noun, so it read like a tally of something unnamed, and it read like a set
count — which design.md 15.9 forbids: the set's shape shows how full it is,
and "7/12" text is only allowed when the number is the point.

**Root cause.** The row was written before the codex had a name for what it
holds. plan.md 16.9 lists the vocabulary — day, plan, dungeon, floor, quest,
Gate, key, codex, relic — and the row used none of it.

**Fix.** The row says "3 relics collected", through the house rule, so one
of them is "1 relic collected".

**Verification.** `tests/numbers.test.ts` — the rule holds for the count,
and the screen's source is read to keep the number and the noun together.

## B-610 — The quest window re-derived the payout and disagreed with the purse

**File:** `app/quest.tsx`, `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A quest that was completed before the purse kept its record
showed the written reward: the roll that had landed was ignored, so a
critical roll on a 40 xp quest said "40 xp" on the quest window while the
day's ceremony said "90 xp". The two numbers for one quest came from two
places.

**Root cause.** The screen kept its own copy of the payment rules — the half
of a partial, the quarter of the two-minute version — while the engine kept
the real one. A copy of a rule drifts, and this one had already lost the
roll.

**Fix.** One function, in the engine: `questPayout(quest, runtime)`. It
returns the record when the purse kept one and reconstructs the payment
from the reward the run was worth, the roll and the half payment when it
did not. The quest window and the day's tally both read it, so they cannot
print two numbers for one quest.

**Verification.** `tests/numbers.test.ts` — the reconstruction agrees with
the roll, the two-minute version and the partial, and the day's tally is
the sum of the same function.

## B-611 — The ceremony said "1 keys"

**File:** `app/complete-day.tsx`
**Status:** Fixed

**Symptom.** The Complete Day ceremony showed the key count with a fixed
unit: one key was "1 keys".

**Root cause.** The unit was written as a literal because the count was
always small enough that the plural looked harmless. It was not harmless
once it was read: the numeral is the hero of the screen (design.md 15.5).

**Fix.** The unit goes through the house rule, so the numeral and its unit
agree for every number.

**Verification.** `tests/numbers.test.ts` — the screen's source is read to
keep the unit with the count, and the rule itself is tested.

## B-612 — The Return screen showed a cost of nothing

**File:** `app/return.tsx`
**Status:** Fixed

**Symptom.** After a missed day that a shield absorbed, the Return screen
showed "0 xp lost" and "0 gold lost" in the stakes colour. A numeral of
zero carries no information (design.md 16.6), and a zero in the stakes
colour reads like a punishment that happened.

**Root cause.** The two costs were rendered unconditionally, because the
screen had to show them whenever days were missed. Nothing asked whether
there was anything to show.

**Fix.** A cost is drawn only when it is a cost. The shield line says that
the shield held the streak, so the user sees what happened instead of a
pair of zeroes.

**Verification.** `tests/numbers.test.ts` — the screen's source is read to
keep the zeroes away, and the rule is tested.

## B-613 — The Space named the streak two ways

**File:** `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The Space's long-press said "3 days in a row" and the quiet
extra under the line said "3 in a row". The same fact had two names on one
screen.

**Root cause.** The caption was written as a figure and a suffix, and the
suffix left out the noun. The long-press line already had the right form.

**Fix.** The caption goes through the house rule and reads "3 days in a row",
the same words the long-press uses.

**Verification.** `tests/numbers.test.ts` — the caption is checked for the
count and for the absence of a streak.

## B-614 — The price and the number were read apart from their unit

**File:** `app/market.tsx`, `src/components/Surfaces.tsx`
**Status:** Fixed

**Symptom.** The buy sheet's price was a glyph and a figure. A screen
reader reads neither the glyph nor the unit, so the price was announced as
"120" — the amount, with nothing saying what it was. Every numeral in the
app had the same shape: the figure and the unit were two elements, so they
were read as two things.

**Root cause.** design.md 17 asks for labels that describe state, and the
numerals were drawn without one. The glyph carries the unit for the eye and
carries nothing for the ear.

**Fix.** The numeral is one accessible element: "120 gold". The market's
price is one accessible element too: "120 gold".

**Verification.** `tests/numbers.test.ts` — the market's price and the
numeral's label are read from the sources.

## B-615 — The duplicate line said "1 shards"

**File:** `app/gate.tsx`
**Status:** Fixed

**Symptom.** When a pull was a duplicate, the Gate said "Duplicate. 1
shards." A common duplicate gives five shards and a legendary one gives a
hundred, but the count is not always more than one.

**Root cause.** The line wrote the number and the noun apart, and the voice
pass's scan read template literals — a view writes its text the other way
round, as two pieces of markup, and the scan never saw it.

**Fix.** The line goes through the currency rule, and the scan has a second
rule now: a number in front of a plural noun in a view is an offence.

**Verification.** `tests/voice.test.ts` — the scan reads the views as well
as the literals and fails on a number in front of a plural noun.

## B-616 — The handoff wrote "planned 1 quests"

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** The line the planner reads about the last plan said "planned 1
quests" when the day held one quest. The number and the noun were written
apart, so the noun was right for one number and wrong for every other.

**Root cause.** The same hand-written plural as the schedule's "1 day(s)",
in a file the voice pass's scan had not reached.

**Fix.** The line goes through the house rule, and the scan covers the
memory as well as the screens.

**Verification.** `tests/numbers.test.ts` — the written line is checked for
the one quest and for the wrong plural.

## B-617 — The reason for the run said "1 days missed"

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** The state snapshot the planner always receives said "1 days
missed" when a single day had been missed. The number reached the model
that writes the next day.

**Root cause.** The snapshot's numbers were written by hand, and the
planner's own file was not in the copy scan: its numbers are read by a
model, not by a person, so they were left alone.

**Fix.** The count goes through the house rule. The scan covers the
planner's own lines now as well, and the prompts stay out of it: their
numbers are frozen constants that can never be one.

**Verification.** `tests/planner.test.ts` — the snapshot the planner sends
carries "1 day missed", and never "1 days missed".

## B-618 — The hero numeral could say "1 squats"

**File:** `src/engine/copy.ts`, `app/today.tsx`, `app/quest.tsx`
**Status:** Fixed

**Symptom.** The quest's target is the hero numeral of the quest window
(design.md 15.3): "20 squats", with 20 in `display-xl`. The plan writes the
unit and the number, so a target of one squat was written as "1 squats" and
the app drew it exactly as written.

**Root cause.** The plan owns the target, and the app read it as a pair of
strings. The app knew the number and had no way to put the unit back into
it.

**Fix.** `targetUnit(value, unit)` puts the unit into the number it is
written for, from a short table of the units the app knows. A unit the app
does not know is left exactly as the plan wrote it — a wrong guess about a
word is worse than a word the user has read before. The prompt tells the
model the same rule.

**Verification.** `tests/numbers.test.ts` — the unit agrees with the
number, an unknown unit is left alone, and both screens read the rule.

## B-619 — The goals row spelled its count two ways

**File:** `src/domain/settings.ts`
**Status:** Fixed

**Symptom.** The Settings row said "One goal" for one goal, "Two goals" for
two and "3 goals" for three. The same value had two spellings on one
screen.

**Root cause.** The row was written by hand for the small counts and left
to a figure for the rest, and the voice pass's scan does not see a word
for a number.

**Fix.** The count goes through the house rule: "1 goal", "2 goals". The
numbers the app writes are figures, and the app writes them the same way
everywhere.

**Verification.** `tests/settings.test.ts` — the row's values are checked
for one, two and three goals.

## B-620 — The counts of one and two were spelled in words

**File:** `app/awakening.tsx`, `app/settings.tsx`, `app/market.tsx`
**Status:** Fixed

**Symptom.** The plan-length choice said "One day" and "Two days" in the
Awakening and in the Settings sheet, and the market's receipts said "One
shield." and "One collectible added to the Codex." Everything else in the
app counts in figures.

**Root cause.** These lines were written as prose for a scene that reads
like a conversation. The scene is not the whole app, and a count that is
spelled one way in one place and another way in the next is a count the
user has to read twice.

**Fix.** The counts are figures with a noun that agrees: "1 day", "2 days",
"1 shield", "1 collectible".

**Verification.** `npm run typecheck` and the copy scan — no count in the
app's own lines is spelled in words.

## B-621 — The screen offered to close a day that was never opened

**File:** `app/return.tsx`
**Status:** Fixed

**Symptom.** A user who closed their last day and then was away for a few
days came back to the Return screen. It said "One day closes." and offered
the button "Close", which opened the Complete Day window for a day that was
never opened. The window then had nothing to close.

**Root cause.** The screen decided what to offer from the missed days
rather than from the days that are open. The days that were missed and the
day that is open are two different facts, and only the second one says
whether there is something to close.

**Fix.** The screen reads the open day. When there is one, it offers to
close it and names its date. When there is not, it offers the next day.

**Verification.** `tests/numbers.test.ts` and `npm run typecheck` — the
button's label follows the open day, and the fallback line is gone.

## B-622 — The usage signals wrote their minutes by hand

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The signal that the user had been scrolling for a minute said
"1 minutes of scrolling today". The thresholds are minutes and nothing
stops a rule from being one.

**Root cause.** The signal's text was written by hand next to the rule that
fired it, and the copy rules are not applied inside the engine.

**Fix.** The engine's lines go through the house rule as well, so the noun
agrees with the number whatever the rule's threshold is.

**Verification.** `npm run typecheck` and the copy scan — the engine's
numbers and their nouns are written by the same rule as the screens'.

## B-623 — The System's line said "One floor is down."

**File:** `src/domain/lines.ts`
**Status:** Fixed

**Symptom.** The line the System speaks when a quest closes said "One floor
is down.", while the line for three floors said "3 floors are down." The
same event had two spellings depending on the count.

**Root cause.** The one-floor case was written as a literal, because one
seemed too small to need a rule. It was the only line in the module that
was not written by the rule.

**Fix.** The line is written by the house rule: "1 floor is down." The
System counts in figures like everything else.

**Verification.** `tests/lines.test.ts` — the line the takeover opens with
is checked for the one floor.

## B-624 — The screens drew the world the app had not read yet

**File:** `src/state/store.tsx`, `app/`
**Status:** Fixed

**Symptom.** On a cold start every screen but the Space drew against the
empty world the store starts with: the Space said "Nothing scheduled.", the
Vault showed an empty shelf, the Codex showed nothing collected, You showed
level 1 and a zero tally, the Gate showed no keys. A moment later the real
world arrived and the screens changed under the user's eyes. An action taken
in that window — a pull from the Gate — was made against the empty world and
thrown away when the real one landed.

**Root cause.** The store's `ready` flag was read by the Space and the
Settings screen only. The other screens rendered against `state` as it was,
and `state` was the empty world until the read came back.

**Fix.** The app is held on the splash until the world has been read, so the
first thing drawn is the world that is on the device. The read has a
deadline, so the app cannot sit on the splash for ever.

**Verification.** `tests/hydration.test.ts` — the layout holds the splash
until the world is there, and the store refuses a write before the world has
been read.

## B-625 — The splash was held for the fonts and not for the world

**File:** `app/_layout.tsx`
**Status:** Fixed

**Symptom.** The splash screen was held until the fonts were loaded and was
let go the moment they were. The world was read at the same time, in the
background, and the first screen was drawn before it came back.

**Root cause.** The layout knew about the fonts and not about the store.
The store had a `ready` flag and nobody held the splash on it.

**Fix.** The store tells the layout when the world has been read, and the
layout holds the splash until both the fonts and the world are there. The
stack is not drawn before that.

**Verification.** `tests/hydration.test.ts` — the layout's own readiness is
the fonts and the world together, and the stack is behind it.

## B-626 — A write made before the world was read was lost or destructive

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** An action fired before the read came back was applied to the
empty world. When the real world landed it replaced everything, so the
action was lost; and if the app wrote in that window, the empty world was
written over the user's history.

**Root cause.** `update` wrote whatever world was in memory, and the world
in memory was the empty one until the read came back.

**Fix.** A write before the world has been read is refused. The actions that
report success use a commit that answers whether the world was written, so
an action cannot say it did something it did not do.

**Verification.** `tests/hydration.test.ts` — the store's `update` and
`commit` both refuse before the world is there.

## B-627 — The read of the world had no deadline

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** A storage implementation that never answered left the app on
the splash screen for ever. The read was a bare await.

**Root cause.** The promise of the device was trusted. The app has other
bounded waits — the usage digest, the health summary, the overlay — and the
read of the world was the one that was not.

**Fix.** The read is bounded by `LOAD_DEADLINE_MS`. When the answer does not
come back in time, the app opens on what it has and says what it does not
have.

**Verification.** `tests/hydration.test.ts` and `tests/persistence.test.ts` —
the read is wrapped in a deadline, and the timeout is a status of its own.

## B-628 — The app could not tell a first run from a lost history

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** Every failure of the read returned the same thing: nothing. A
first run and a save that could not be read were the same to the app, and
the app could not tell the user which one it was.

**Root cause.** The read had one failure answer, and every failure looked
the same from the outside.

**Fix.** The read answers with a status: `ok`, `empty`, `corrupt`,
`unreadable` or `timeout`. A broken file is a different thing from a device
that would not answer, and the app can now say which one it was.

**Verification.** `tests/persistence.test.ts` — every way the read can end
has a test, and the two that matter are apart.

## B-629 — A world the app could not read was written over by the empty world

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** When the read did not come back, the app opened on the empty
world and then wrote it down. The file on the device may have been perfectly
good, and the user's history was replaced by a fresh world.

**Root cause.** The save only asked whether the app had finished loading.
It did not ask whether the world in memory was the user's world.

**Fix.** The save runs only when the world in memory is the user's: it was
read, or there was nothing to read, or the file was broken and the app
started fresh on purpose. A world the app could not read is never written
over.

**Verification.** `tests/hydration.test.ts` — the save is behind the
readiness flag, and the readiness flag follows the status of the read.

## B-630 — The planner settings held the whole app open

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The world and the planner settings were read in one `all`. The
settings live in the keystore, which is slower than the ordinary store, and
the app could not open until the keystore answered.

**Root cause.** The two reads were made as one because they were both
"settings to load". The world is needed to open the app and the settings
are not: a phone with no model still runs a starter day.

**Fix.** The two reads are apart. The app waits for the world and the
settings arrive when they arrive. The store says which one is ready.

**Verification.** `tests/hydration.test.ts` — the reads are not made
together, and the settings have their own flag.

## B-631 — The Save was live before the planner settings were in

**File:** `app/settings.tsx`
**Status:** Fixed

**Symptom.** The Settings screen filled its fields from the loaded settings
in an effect. Until that effect ran, the fields held the defaults — an empty
endpoint and an empty key — and the Save button was live. A tap in that
window wrote the defaults over the user's settings and took the key with
them.

**Root cause.** The fields were guarded and the button was not. The rule was
"the fields are filled when the settings arrive", and the button did not
know about the rule.

**Fix.** The Save is dim until the settings are in, and the screen says
that they are still loading. The rule is the same one the store follows.

**Verification.** `tests/hydration.test.ts` — the settings have their own
flag and the screen waits for it.

## B-632 — The Space said "Nothing scheduled." when it could not see the day

**File:** `app/index.tsx`, `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** When the app could not read its save, the Space said "Nothing
scheduled." — a line about a day that was scheduled but not visible. The
user was told they had no day when they had one.

**Root cause.** The line was written by the selector from the world alone,
and the world was empty because it had not been read.

**Fix.** The Space takes the status of the read and says what is true: the
app could not read its save. The rule lives with the other Space rules, so
the line and the action cannot disagree.

**Verification.** `tests/hydration.test.ts` — the Space's line and its
action follow the status of the read.

## B-633 — The storage row said "Saving" when nothing was being saved

**File:** `src/domain/settings.ts`
**Status:** Fixed

**Symptom.** The storage row said "Saving" while the app was running on a
world it had not read and was writing nothing down.

**Root cause.** The row knew about the last write and not about the world.

**Fix.** The row says "Not saving" when the world is not the user's or when
the device refused the last write, and it says why underneath.

**Verification.** `tests/hydration.test.ts` and `tests/settings.test.ts` —
the word on the row follows the state of the world and the write.

## B-634 — The day machinery ran against a world the app never read

**File:** `src/hooks/useAppLifecycle.ts`
**Status:** Fixed

**Symptom.** With the app on an empty world, the stage marked the days
before it as missed, recorded an "app opened" signal, asked for the
notification permission, armed the daily notices and asked for a plan — all
of it on a world that was not the user's.

**Root cause.** The stage waits for `ready`, and `ready` meant "the read
ended" rather than "the world is the user's".

**Fix.** `ready` means the world in memory is the user's world. When the
device would not answer, the stage does nothing at all until the Space asks
the device again and the world comes back.

**Verification.** `tests/hydration.test.ts` — the readiness flag follows the
status of the read, and the world is present only for the statuses that
belong to the user.

## B-635 — The first run painted the Space before it went to the Awakening

**File:** `app/index.tsx`
**Status:** Fixed

**Symptom.** On the very first launch, the Space was painted for one frame
— the Core, the line "Nothing scheduled." — and then the effect moved the
user to the Awakening. The first thing the user ever saw of the app was a
frame of a screen that was about to be replaced.

**Root cause.** The move to the Awakening was an effect, and an effect runs
after the first frame.

**Fix.** The move is a redirect, so the Space is never painted on a first
run. A world the app could not read is not a first run: the app knows
nothing about the user because it could not read anything, and the
Awakening would ask the user to say it all again.

**Verification.** `tests/hydration.test.ts` — the Space redirects, and the
first run is only a first run when the world is there.

## B-636 — The dock opened doors to screens that had nothing true to show

**File:** `src/components/Shell.tsx`
**Status:** Fixed

**Symptom.** With the app on an empty world, the dock was drawn and led to
the Vault, the Codex and You — screens showing an empty shelf, nothing
collected and a level of one. Every one of them was a lie about a history
the app had not read.

**Root cause.** The dock was drawn by every screen and nothing knew whether
the world was there.

**Fix.** The dock is not drawn when the world is not the user's. The Space
is the only screen on show, and it says what is wrong and offers to ask
again.

**Verification.** `tests/hydration.test.ts` — the dock reads the world's
readiness and draws nothing without it.

## B-637 — The app could not ask the device again

**File:** `src/state/store.tsx`, `app/index.tsx`
**Status:** Fixed

**Symptom.** When the device would not answer, the app said so and stopped.
A phone whose storage was busy for a moment had to be restarted to get its
day back.

**Root cause.** The read happened once, at the start, and its answer was
final.

**Fix.** The store can read the world again, and the Space's action asks
it to. The world that comes back replaces the empty one and the day
machinery starts.

**Verification.** `tests/hydration.test.ts` — the store can read the world
again, and the Space's action is the one that does it.

## B-638 — The background flush wrote the world over even when the read had failed

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The flush that writes the world down when the app goes to the
background wrote whatever was in memory. With the app on an empty world, it
wrote the empty world over the file that was on the device.

**Root cause.** The flush was behind the same flag as the debounced save,
and that flag said "the read ended" rather than "the world is the user's".

**Fix.** The flush only exists while the world is the user's. A world the
app could not read is never written over, on the screen or in the
background.

**Verification.** `tests/hydration.test.ts` — the flush is behind the same
readiness flag as the save.

## B-639 — The planner settings in memory were not the settings on the device

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The device refused to save the planner settings. The screen
said so, but the app kept the new settings in memory and kept talking to
the new endpoint — and after a restart it was back on the old one. The app
was doing something the user had been told it was not doing.

**Root cause.** The in-memory settings were updated before the write, and
nothing put them back when the write failed.

**Fix.** The settings in memory are the settings on the device. A refused
write puts the old ones back, and the rule is written down where it can be
asked about.

**Verification.** `tests/settings.test.ts` — the rule is checked for a
write the device took and a write it refused.

## B-640 — The cooldown after a declined interrupt was written down and never read

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The user said no to an interrupt and the System asked again
minutes later. plan.md 7.3 says the code "applies a cooldown after a
decline", and the number was written onto the interrupt that was declined —
but nothing in the engine ever looked at it. The cooldown was a note in the
world that only the market and the tool layer knew about.

**Root cause.** `declineInterrupt` stored `cooldownUntil`, and the engine's
interrupt paths read the quiet hours, the override and the clock — but not
the cooldown.

**Fix.** The cooldown is read where every interrupt is decided, so both the
window path and the rule path hold the day back while the user is still
saying no. The world is the only place the number lives.

**Verification.** `tests/sealed.test.ts` — the day holds the second
interrupt back after a decline and lets it through when the cooldown is
over.

## B-641 — One sealed event could charge the day twice

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** An interrupt that fired on its own schedule was charged against
the day's interrupt budget a second time when a contingency rule pointed at
it later. The day paid for one event twice, and the cap that is there to
keep the System rare was spent by a single moment.

**Root cause.** The rule path decided whether an event had already been
delivered from a `Set` that lived for one call, while the record of what the
world knew lived in the world. The two answers disagreed.

**Fix.** The rule path reads the world's own record: an interrupt that has
spoken, was declined or ran out is not spoken for again, and the day does
not pay for it twice.

**Verification.** `tests/sealed.test.ts` — an interrupt that spoke on its
own schedule is not charged again by the rule that points at it.

## B-642 — A reveal of an interrupt charged the interrupt budget and reset the interrupt

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A rule that revealed an interrupt charged the day's interrupt
budget even though the System had not said a word, and it put the interrupt
back into the "armed" state. A spoken interrupt could therefore speak again
and charge the day a third time.

**Root cause.** The reveal path and the interrupt path shared one branch,
and the branch charged the interrupt budget for both. A reveal is content
appearing, not the System speaking.

**Fix.** The three effects are three paths. A reveal puts the quest on the
stage and is charged to the nudge budget; only the System speaking is
charged to the interrupt budget, and only an armed interrupt can speak.

**Verification.** `tests/sealed.test.ts` — a reveal of an interrupt spends
the nudge budget and not the interrupt one, and the interrupt still speaks
in its own window.

## B-643 — An interrupt whose quest ran out of time kept offering the choice

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The takeover kept offering Accept and Decline for an interrupt
whose quest had already run out of time. The taps did nothing: the quest
was expired and could not be taken. A choice that cannot be taken is a door
that does not open.

**Root cause.** The interrupt and its quest were two records with two
lifetimes. The expiry of the quest did not reach the interrupt that brought
it.

**Fix.** The expiry of a quest closes the interrupt that brought it, whether
the user took it or not. The takeover then says the truth: too late for
that one.

**Verification.** `tests/sealed.test.ts` — an interrupt whose quest expires
is expired with it.

## B-644 — A rewrite took away the card the Space was about to ask

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The Space had a question card ready to ask and a rewrite came.
The card was silently dropped from the queue, and the user was never asked
it. The comment in the code said the rewrite was not allowed to take it
away, and the code did exactly that.

**Root cause.** The queue holds two kinds of card: the day's own cards and
the sealed ones. The rewrite kept only the sealed ones.

**Fix.** The day's own cards that are waiting stay waiting, and they stay
in the plan too — a card that is in the queue but not in the plan is a card
the question screen cannot open.

**Verification.** `tests/sealed.test.ts` — a card the Space was about to ask
survives a rewrite.

## B-645 — The System's line called every completion a floor

**File:** `src/domain/lines.ts`
**Status:** Fixed

**Symptom.** The System said "3 floors are down." after three quests were
cleared. A day that holds a dungeon and a quest of its own has both kinds of
work, and the line called all of it floors.

**Root cause.** The line was derived from the condition alone. The condition
knows how many things were finished, not what they were.

**Fix.** The plan is read as well: a completion is called a floor when the
day is nothing but a dungeon, and a quest otherwise. The line says what
happened.

**Verification.** `tests/lines.test.ts`, `tests/voice.test.ts`,
`tests/sealed.test.ts` — the line names a floor a floor and a quest a
quest.

## B-646 — A contingency could point at something the engine cannot act on

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** A rule that pointed at a quest of the day, or at a card of the
day, passed the validator. The engine looks a rule up among the sealed
events, found nothing, and dropped the rule: a rule that looks complete and
does nothing.

**Root cause.** The validator accepted three kinds of reference while the
engine acts on one of them. The prompt tells the model to use a sealed
event id, so the other two were never going to work.

**Fix.** The rule and the content have to fit, and the contract lives in one
place that the validator and the engine both read: the reference must name
sealed content, and the effect must be able to act on it.

**Verification.** `tests/validator.test.ts` — a rule that points at a quest
and a rule whose effect does not fit the content are both refused.

## B-647 — The sealed content of a day that is over fired on the next day

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** A day that was never closed stayed open in the world, and its
interrupts cut into the next day: the System caught the user scrolling
today and offered a quest from a day that was over.

**Root cause.** The sealed content was evaluated against the clock but not
against the day. The window is a time of day, so yesterday's 13:00 window
was open again today.

**Fix.** The sealed content belongs to the day it was written for. A day
that is not today has no sealed content to fire.

**Verification.** `tests/sealed.test.ts` — the sealed content of a day that
is over does not fire on the next day.

## B-648 — The sealed content that fired was not written down

**File:** `src/engine/world.ts`, `src/engine/types.ts`
**Status:** Fixed

**Symptom.** plan.md 7.3 says the memory is what makes "you have been idle
for 47 minutes" land. The moment the System spoke was not written down
anywhere: the day closed with no record that the interrupt had fired, so
the planner could not read what the day actually looked like.

**Root cause.** The engine had no signal for a sealed event. The signals
covered the quest lifecycle and the day, and nothing covered the content
that arrives on its own.

**Fix.** A sealed event that fires writes a signal with the event, its
kind and the reason, and the day's journal files it with the day.

**Verification.** `tests/sealed.test.ts` — the sealed content that fired is
written down with the day.

## B-649 — The prompt taught verification methods the user had not shared

**File:** `src/ai/prompts/tasks.ts`, `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** A plan that verified a quest with usage data or with Health
Connect was refused by the validator and the night lost the plan. The two
signals are off until the device says the permission is there, so this was
the ordinary case, not the rare one: the prompt offered three verification
methods and the code accepted one.

**Root cause.** plan.md 16.4 lets the user choose which signals are shared,
and the validator reads that choice (`sharedUsage`, `sharedHealth`). The
prompt did not: it named the three methods the schema knows and left the
model to pick one. The prompt and the validator were reading two different
worlds.

**Fix.** The prompt takes the two flags and teaches only the methods that
are open, and says which signal is closed so the model reads it as a fact
about the user and not as a shape it got wrong. A flag that was not passed
counts as closed, because that is how the world starts.

**Verification.** `tests/prompts.test.ts` — with nothing shared the template
offers self-report alone; with both shared it offers all three; with one
shared it offers two.

## B-650 — The plan template taught no standalone quest

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The template's only quest shape was a floor, and a floor
carries the id of the dungeon that holds it. A quest outside a dungeon
written from that shape belongs to a dungeon that does not exist, and the
validator refuses it: "A quest outside a dungeon carries no floor".

**Root cause.** The template was written as a list of the shapes the plan
carries, and the shape of a standalone quest was left out. The rules text
said what a standalone quest must not carry, but the shape the model copies
taught the opposite.

**Fix.** The template teaches the standalone quest as well, without the
floor id and without the boss mark, and the rules say the difference in one
sentence.

**Verification.** `tests/prompts.test.ts` — the template is read as JSON and
the standalone quest carries neither field.

## B-651 — The plan template taught a dungeon with one floor

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The template's dungeon held one floor. A dungeon needs two to
five, so a model that copied the shape and kept the count was refused: "A
dungeon has 2 to 5 floors".

**Root cause.** The shape was written as an example of one entry, and the
count that makes it legal was left to the bounds line. The example and the
rule were two different things.

**Fix.** The template shows two floors, the last one marked as the boss, so
the copy is a dungeon the validator accepts and the boss mark is taught
where it is used.

**Verification.** `tests/prompts.test.ts` — the template's dungeon holds at
least the minimum number of floors and the last one is the boss.

## B-652 — A sealed slider card had no bounds in the template

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The sealed event's card shape had no min, no max, no step and
no unit, while the day's own card had all four. A sealed slider written
from the template opens a sheet with nothing to drag, and the validator
refuses it: "A slider needs a min below its max".

**Root cause.** The sealed card was written before the slider grew its
bounds, and the day's card was updated and the sealed one was not.

**Fix.** The sealed card carries the slider fields, and the rules say a
slider needs a min below its max, a step and a unit.

**Verification.** `tests/prompts.test.ts` — the sealed card in the template
carries the bounds.

## B-653 — The decline cooldown was written down twice

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The template carried `cooldownMinutes: 240` as a literal while
`INTERRUPT_RULES.declineCooldownMinutes` owns the number. The two could
drift, and the prompt would teach a cooldown the engine does not keep.

**Root cause.** The literal was written when the rule was first taught and
never pointed at the rule.

**Fix.** The template reads the number from the rule that owns it, and the
bounds line teaches the same number.

**Verification.** `tests/prompts.test.ts` — the cooldown in the template is
the one the code enforces.

## B-654 — The three calls built the persona block three ways

**File:** `src/ai/personas.ts`, `src/ai/prompts/frozen.ts`, `src/ai/planner.ts`, `src/ai/awakening.ts`
**Status:** Fixed

**Symptom.** The planner sent the voice, the rules and the examples of the
persona. The awakening sent the voice and the rules. The weekly review sent
the voice alone. So the review wrote patterns without the rules that keep a
persona from attacking the person, and the awakening had never seen an
example of the voice it was writing in.

**Root cause.** Three call sites, three inline assemblies of the same block.
plan.md 15 says the frozen prompt carries the persona style guides, and the
guides were being carried three different ways.

**Fix.** One builder writes the block and one function puts it behind the
frozen prompt. Every call goes through them. The persona guide stays outside
the frozen block because the persona can change, and the frozen block has
to stay the same on every call for the provider to cache it.

**Verification.** `tests/frozenPrompt.test.ts` — the block carries the
voice, the rules and the examples, and every persona gets the same one.

## B-655 — The review and the awakening did not forbid prose

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The nightly prompt says "No prose. No markdown fence." The
review and the awakening did not, and a model that answered either one
with a paragraph gave the parser nothing to read: the call failed, and for
the awakening that meant the letter was never distilled.

**Root cause.** The rule was written into the one prompt that mattered most
and never copied to the other two.

**Fix.** Both say it, in the same words as the nightly prompt.

**Verification.** `tests/prompts.test.ts` — the review and the awakening
forbid prose.

## B-656 — The nightly prompt never named the mode's target

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The validator warns when the day's prediction is more than
0.3 away from the mode's target, and the model was never told what the
target is. It was asked to calibrate to a number it could not see.

**Root cause.** The target lives in `MODE_RULES`, and the prompt read the
mode's name but not the mode's rule.

**Fix.** The prompt states the target, and the review states it too, since
the review is what retunes the difficulty toward it.

**Verification.** `tests/prompts.test.ts` — the nightly prompt and the
review both name the target of the mode.

## B-657 — The rest cadence was named but never numbered

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** After three days that are not a rest, the validator refuses a
normal day and a boss day. The prompt named the safety floor, which says
that a rest cadence is enforced, but never said how many days the cadence
runs or which day types satisfy it.

**Root cause.** The safety floor is a sentence in the frozen prompt and the
number lives in `SAFETY_FLOOR`. The sentence was read as the rule.

**Fix.** The prompt teaches the number and the three day types that
satisfy it, read from the same constant the validator reads.

**Verification.** `tests/prompts.test.ts` — the prompt names the cadence and
the day types that satisfy it.

## B-658 — The quiet hours were never taught

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** An interrupt whose window opened inside the quiet hours never
spoke. The model wrote it, the validator accepted it, and the night lost an
interrupt that could never arrive.

**Root cause.** The quiet hours live in `INTERRUPT_RULES` and the engine
reads them on every path that fires an interrupt. The prompt read the
interrupt's size and never its hours.

**Fix.** The prompt names the quiet hours and says where the window of an
interrupt has to sit.

**Verification.** `tests/prompts.test.ts` — the prompt names both ends of
the quiet hours.

## B-659 — The mode's rank rule was not taught

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** `stakes.rankStep` is an error in a mode that never drops a
rank. The template carried the field and never said when it may be true, so
a model that wrote a rank stake in Standard mode had the plan refused.

**Root cause.** The rule belongs to the mode, and the prompt named the mode
without its rules.

**Fix.** The prompt says which mode may drop a rank, read from
`MODE_RULES`.

**Verification.** `tests/prompts.test.ts` — Standard says the mode never
drops a rank and No Mercy says it can.

## B-660 — The market effect bounds were hardcoded in the validator

**File:** `src/engine/budgets.ts`, `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The xp boost's ceiling (1.5x for 60 minutes) and the cooldown
lift's ceiling were literals inside the validator. The prompt could not
teach them, so the model had to guess the strongest boost the market may
sell.

**Root cause.** A rule that only the validator knows is a rule the prompt
cannot carry, and the two homes for a number are how they drift apart.

**Fix.** The bounds live in `MARKET_BOUNDS` beside the other frozen
numbers, and the validator and the prompt read the same place.

**Verification.** `tests/prompts.test.ts` — the prompt teaches the boost
and the lift bounds the validator enforces.

## B-661 — Seven rules the validator enforces were never taught

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The prompt was silent about seven rules the validator refuses
a plan over: every id in the day has to be its own; a wake trigger has to
carry a condition that can wait; a contingency effect has to fit the sealed
content it points at; a target in minutes has to fit inside its timer; a
window has to open and shut at different times; a question sealed behind an
event is one of the day's cards; and the day carries one dungeon and at
most four quests outside it.

**Root cause.** The prompt was written from plan.md and the validator grew
afterwards. Every rule that was added to the code alone was a rule the
model could break without knowing it had broken it.

**Fix.** Each rule is taught in the prompt, next to the rule it belongs to.

**Verification.** `tests/prompts.test.ts` — one test per rule.

## B-662 — The frozen prompt carried no modes, states, economy or screens

**File:** `src/ai/prompts/frozen.ts`
**Status:** Fixed

**Symptom.** plan.md 15 says the frozen prompt carries the frozen economy,
the UI primitives, the modes and the states. It carried the day's script
and one line about the states. The model was asked to write for screens it
had never heard of and to calibrate to a mode whose rules it could not
read.

**Root cause.** The frozen prompt was written from the plan's structure and
not from its section 15, which names six things the prompt has to carry.

**Fix.** The prompt names the economy, the screens, the modes and the
states. The state lists are read from the transition tables and the word
lists the code owns, so a state the engine gains is a state the prompt
names.

**Verification.** `tests/frozenPrompt.test.ts` — the prompt carries the
modes, every state list and the screens.

## B-663 — The lists the prompt names were written by hand

**File:** `src/engine/types.ts`
**Status:** Fixed

**Symptom.** The day types, the overrides, the phases and the modes were
unions written out in `types.ts` and nowhere else, so the prompt could not
read them and a list that grew in one place did not grow in the other.

**Root cause.** The types were written as unions because that is how a type
is written. A prompt that has to name the words needs the words.

**Fix.** The lists are written once as values and the types are derived
from them, so the list and the type cannot disagree.

**Verification.** `tests/frozenPrompt.test.ts` — the prompt's state lists
are the code's own; the typecheck holds the derived types.

## B-664 — The review and the awakening did not teach the caps they answer inside

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The review and the awakening answer inside caps the schema
enforces: at most four titles and four sets, and a set that holds six to
twelve entries. The review taught the size of a set and nothing else; the
awakening taught nothing at all, so a distillation that proposed a set of
three entries was refused whole and the letter was never read.

**Root cause.** The schemas grew their caps and the prompts were not read
against them.

**Fix.** Both prompts teach the size of a set and the caps, and the
awakening says that a weight and a confidence run from 0 to 1.

**Verification.** `tests/prompts.test.ts` — the review and the awakening
name the caps and the set size.

## B-665 — The tool layer's interrupt cooldown meant "fired", the world's meant "declined"

**File:** `src/memory/tools.ts`
**Status:** Fixed

**Symptom.** The tool layer handed out a cooldown of its own every time it
fired an interrupt, using the number the plan owns for a declined one. A
decline means the user said no; a fire means the System spoke. An interrupt
that had merely spoken silenced the System for four hours — the opposite of
what the user asked for. The world already held the decline cooldown, and
the tool layer was asked to read it.

**Root cause.** Two fields with one name and two meanings. The tool layer
copied the number and gave it a moment of its own.

**Fix.** The cooldown is the decline cooldown and only the world holds it.
The tool layer reads it through the live day and fires nothing that is
cooling down. What the run remembers is what it has already fired, so one
interrupt cannot be spoken twice out of one budget.

**Verification.** `tests/memory.test.ts` — a cooling interrupt is refused,
a fired one is not silenced, and a second fire of the same interrupt is
refused.

## B-666 — An empty section was told to be a missing one

**File:** `src/memory/tools.ts`
**Status:** Fixed

**Symptom.** The seeded profile has eight sections and no content in them.
A read of `goals` was told "No section 'goals' in user/profile.md. Sections:
goals, constraints, …", so the model was told a file had no sections when
every section was there and empty. A model that believes that writes a
second copy of the heading.

**Root cause.** The section reader returned an empty string for two
different answers: a heading that is not there and a heading that holds
nothing.

**Fix.** The reader says which one it is. An empty section reads as empty,
and a missing one still reads as missing.

**Verification.** `tests/memory.test.ts` — the empty section and the
missing one are told apart.

## B-667 — A note was filed inside the last section of the file

**File:** `src/memory/tools.ts`
**Status:** Fixed

**Symptom.** A note written to a file with more than one section was
appended to the end of the body, which is inside the last section. A note
about the user's goals ended up under the schedule of their day, where a
section read cannot find it.

**Root cause.** The write went to the end of a file instead of into a
section of it.

**Fix.** The note goes into the section it is given, or into the first
section of the file when none is named. A file with no section at all holds
flat notes, and the line goes to the end of it.

**Verification.** `tests/memory.test.ts` — the note is in the goals and not
in the schedule.

## B-668 — The world and the mirror were written in one batch

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** The world and the memory files were written in one call. The
world is the truth and the memory is its mirror, so a mirror the device
would not take cost the user the days they cleared: one failed write lost
the history as well.

**Root cause.** The two were written together because they were written
together at the start.

**Fix.** The world goes down first and the mirror follows. A mirror that
failed is behind, and the next write puts it right. The app still says the
save failed.

**Verification.** `tests/persistence.test.ts` — the world is on the device
after a failed mirror write.

## B-669 — The schedule file promised the quiet hours and did not carry them

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** The description of `ops/schedule.md` says the file holds the
quiet hours. The file held the Complete Day time, the wake time, the plan
length, the auto-run, the reveal and the mode — and not the quiet hours.
The planner was told when the System may not speak by the prompt and not
by the page that says when the day runs.

**Root cause.** The description was written when the file was seeded and the
quiet hours were never added to the write.

**Fix.** The schedule carries the quiet hours, read from the rule that owns
them.

**Verification.** `tests/memory.test.ts` — the schedule file carries the
quiet hours.

## B-670 — The core files pointed at a document that is not on the device

**File:** `src/memory/files.ts`
**Status:** Fixed

**Symptom.** The seeded `core/frozen-prompt.md` said "See docs/plan.md
sections 8, 9, 13 and 14" — a document in the repository and not a page the
model can open. The persona files and the rules file carried a paraphrase
of the persona guides and the safety floor, so the file on the device and
the prompt the model read were two different rules.

**Root cause.** The core files were written by hand as a summary of the
code, and nothing kept them in step with it.

**Fix.** The core files are written out of the code that owns them: the
persona guide of a persona is the guide the prompt sends, and the safety
floor is the floor the prompt carries. No file on the device points at a
file that is not on the device.

**Verification.** `tests/memory.test.ts` — the guide, the floor and the
absence of a pointer to the repository.

## B-671 — A full file cut the user's own sections to fit

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** The profile's goals, constraints, works, fails and avoid list
are the user's own words. When the file was full, the writer cut the list
to twenty lines and then to five to make room for the new one. An answer
filed against the goals did the same: the user's goals were dropped so an
answer could be written, and an answer that still did not fit was dropped
as well.

**Root cause.** The room was taken from the section being written, and the
writer had no way of telling a log from the user's own words.

**Fix.** The list is never cut. The room is taken from the section that
grows without a bound — the observations — and only when the file is nearly
full. An answer that does not fit its file goes to the file that exists to
hold answers.

**Verification.** `tests/memory.test.ts` — a goal is never dropped to file
an answer, and the observations give up their room instead.

## B-672 — The titles were dropped without a word when the file was full

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** The titles the user earned were written with a patch whose
result was never read. A full file kept the old titles and lost the new
ones, and nothing said so. The file is the mirror of the world's list, and
the world's list is the truth.

**Root cause.** The write was made through a different path than the other
sections, and the path did not report.

**Fix.** The titles go through the same writer as the other sections: the
whole list, or the list that was already there. The file's budget was
raised to hold them, because a title earned in March is still true in
December.

**Verification.** `tests/memory.test.ts` — forty titles are all in the file.

## B-673 — The stage kept listing the closed day's quests

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** `quests/active.md` holds what is on the stage. When a day
closed, the live plan was cleared and the file was not written again, so it
kept listing yesterday's quests. The planner read a page that described the
day ahead and found the day that was over.

**Root cause.** The file was only written when there was a plan to write.

**Fix.** The stage is written either way: the quests that are on it, or the
line that says nothing is.

**Verification.** `tests/memory.test.ts` — the stage is empty when no day
is live.

## B-674 — A day that already had a plan was handed off twice

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** A plan that already landed for a day is never overwritten, and
the handoff line was written for it anyway. The notes to self held the same
day twice, and the next run read a story with a chapter in it twice.

**Root cause.** The handoff was written from the book rather than from what
the run had put in it.

**Fix.** The handoff is written only when the run actually landed the plan.

**Verification.** The store's own path; the journal's write is covered by
`tests/memory.test.ts`.

## B-675 — The journal built the same tool state eight times

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** Eight functions built the same five lines of tool state: the
files, an empty ledger, the limits, an empty record of reads and an empty
record of cooldowns. A change to the state was a change in eight places.

**Root cause.** The state was written out where it was needed instead of
where it was built.

**Fix.** One builder makes a tool layer over a set of files, and the
journal calls it.

**Verification.** The typecheck; `tests/memory.test.ts` covers the journal's
writes.

## B-676 — The gated tier named acts as calls the model never makes

**File:** `src/ai/prompts/frozen.ts`
**Status:** Fixed

**Symptom.** The frozen prompt's tool contract listed the gated acts as
tools the model could call. The app issues them from the sealed content the
model writes into the plan, under the day's budgets and the cooldowns, and
the prompt did not say so. A model reading the contract would reach for a
call the app does not take.

**Root cause.** The contract was written as a list of methods, and the way
the acts happen in the app was not part of it.

**Fix.** The gated line says how the acts happen. The free and validated
tiers keep their methods, and the read-before-write rule stays where it is
enforced.

**Verification.** `tests/frozenPrompt.test.ts` — the prompt says the app
issues the gated acts from the sealed content.

## B-677 — The stage wrote "20 min" instead of the number and the noun

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** The file that says what is on the stage wrote the minutes as
"20 min", where every other number the app writes carries the noun in
agreement. The rule that does it was one import away.

**Root cause.** The line was written by hand with an abbreviation.

**Fix.** The line goes through the same rule every other number goes
through: "20 minutes", and "1 minute" for one.

**Verification.** `tests/memory.test.ts` — the stage carries a number and a
noun.

## B-678 — The engine's rarity list was typed by the theme's colours

**File:** `src/engine/types.ts`
**Status:** Fixed

**Symptom.** The engine's `Rarity` type was not written by the engine. It was
`keyof typeof rarityColors` — the theme's colour map, re-exported through the
engine. A rule of the Gate was therefore typed by the presentation layer: the
engine could not name a tier the palette had not painted, and the palette
could name a tier the engine did not roll.

**Root cause.** The type was derived from the drawing instead of the list, and
the list was written out by hand in the type alone.

**Fix.** The engine owns the tiers: `RARITIES` is a list of values in
`src/engine/types.ts` and the type is derived from it. The theme reads the
list and declares `rarityColors` with `satisfies Record<Rarity, string>`, so
a tier the engine gains is a tier the theme has to draw — and the compiler
says so instead of the screen showing nothing.

**Verification.** `tests/words.test.ts` — the colours and the tiers are the
same set; the typecheck fails if a tier is added and not painted.

## B-679 — The stored-day reader kept its own list of the states

**File:** `src/engine/digest.ts`
**Status:** Fixed

**Symptom.** The reader that checks a stored day kept a private copy of the
day types and of the quest and dungeon states. A state the engine gained was
read here as a state the app does not have: the reader would repair a good
day into the wrong one.

**Root cause.** The lists were written out where they were needed instead of
where they are owned.

**Fix.** The lists live in `src/engine/types.ts` as values, and the reader
reads them from there.

**Verification.** `tests/words.test.ts` — the reader and the engine agree on
the words.

## B-680 — The stored-plan reader kept its own list of the states

**File:** `src/engine/planBook.ts`
**Status:** Fixed

**Symptom.** The reader that checks a stored plan kept a private copy of the
plan states and of the day types. A plan written by a newer version was
repaired into a state the engine had never heard of, and the day it belongs
to could not be opened.

**Root cause.** The same cause as B-679: a copy of a list where a read of the
list belonged.

**Fix.** The reader reads the lists from `src/engine/types.ts`.

**Verification.** `tests/words.test.ts` — the states the tables can reach are
states the engine knows.

## B-681 — The world checker kept its own list of every word

**File:** `src/engine/invariants.ts`
**Status:** Fixed

**Symptom.** The module that checks the world's own shape kept private copies
of the day states, the quest states, the dungeon states, the plan states, the
interrupt states, the modes, the personas, the phases and the overrides — nine
lists, each of which could fall behind the engine. A world written by a newer
version was repaired into a shape this checker had never seen.

**Root cause.** The same cause as B-679 and B-680.

**Fix.** Every one of the lists is read from `src/engine/types.ts`, where the
types are derived from them.

**Verification.** `tests/words.test.ts` — the lists the engine owns are the
lists the tables and the readers use.

## B-682 — The domain reached into a component for the Core's shape

**File:** `src/domain/selectors.ts`
**Status:** Fixed

**Symptom.** The selectors — the rules of what a screen shows — imported the
Core's state type from the component that draws the Core. The rule of the
Space's shape depended on the drawing of the Core, so the two could not be
read apart and the Core could not be redrawn without touching the rules.

**Root cause.** The shape of the Core is a rule of the world (idle, quest,
boss, planning, resting) and a rule of the palette. It was typed in the
component.

**Fix.** The shape is named once, in `src/theme/motion.ts`, and both the
component and the selectors read it from there. The component's second name
for the same thing was removed as well (B-688).

**Verification.** `tests/architecture.test.ts` — the domain may not reach a
component.

## B-683 — The provider settings were typed by the module that calls out

**File:** `src/domain/settings.ts`
**Status:** Fixed

**Symptom.** The shape of the planner settings — the endpoint, the model, the
key, the two numbers — was declared in the AI client. The module that says
what the Settings screen shows had to reach into the model layer for the very
thing it was about, and the AI layer had to own a piece of the user's
settings.

**Root cause.** The shape was declared next to the code that consumes it
rather than next to the code that owns it.

**Fix.** `ProviderSettings` is declared in `src/domain/settings.ts`, next to
the other settings the app owns, and the client reads it from there.

**Verification.** `tests/architecture.test.ts` — the domain does not reach
into the AI layer; the typecheck.

## B-684 — The persona guides were rules that lived in the calling layer

**File:** `src/engine/personas.ts`
**Status:** Fixed

**Symptom.** The three persona style guides — the System, the sarcastic one
and the cute one — lived in `src/ai/personas.ts`, the module that turns a
guide into a prompt block. The memory layer seeds the same guides onto the
device as core files, so it had to import them from the AI layer: the files
the model reads on the device depended on the module that calls the model.

**Root cause.** The guides are rules, not calls. They were written where they
were used instead of where they belong.

**Fix.** The guides and their ids live in `src/engine/personas.ts`, and
`src/ai/personas.ts` keeps one job: turning a guide into the block that goes
into a prompt.

**Verification.** `tests/personas.test.ts`; `tests/architecture.test.ts` — the
memory layer does not reach into the AI layer.

## B-685 — The worker wrote its stale copy back over the app's world

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The background worker read the world, and when the auto-run time
had not come it saved the world back — the same copy it had read a moment
earlier, with nothing changed. If the app wrote the world in between (a quest
cleared, a setting changed, a day closed), the worker's save threw that away
and put the older copy in its place.

**Root cause.** The worker's early exit went through the same "save what I
have" path as the work it was asked to do. It had no reason to write, and
writing is how it lost things.

**Fix.** The early exit writes nothing. The worker is not the owner of the
file; the app is.

**Verification.** `tests/scheduler.test.ts` — nothing is written when the
auto-run time has not come.

## B-686 — The missed days were marked on the world the worker started with

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** When no day was open, the worker marked the days the user was
away on the world it had read when it started. The write then replaced
whatever the app had written in the meantime, so the missed days were marked
at the cost of the user's other work.

**Root cause.** The path used the copy from the start of the task, while the
other path had already learned to read the world again.

**Fix.** The missed days are marked on the world that is on the device now,
which is read again before the write.

**Verification.** `tests/scheduler.test.ts` — the setting the app changed
while the worker was away is still there after the worker writes.

## B-687 — The world carried a flag that only the process could know

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** "A planning call is in flight" was written into the world. The
world is the user's history — the days, the levels, the money — and a call in
flight is true only while this process is alive. Every planning call rewrote
the user's saved file twice to say that the app was busy, and the reader had
to reset the flag every time it read the file, because a world saved mid-call
came back saying the app was still planning.

**Root cause.** A piece of runtime state was put in the place where the
durable state lives.

**Fix.** The flag belongs to the app. The store keeps it in a counter, and the
Space reads it from there — the selector takes it as an argument rather than
out of the world. A world saved before this still carries the field, and it
is dropped on the way in.

**Verification.** `tests/selectors.test.ts` — the world has no planning
field; `tests/persistence.test.ts` — a world saved with the field comes back
without it.

## B-688 — The Core's shape had a second name in the component

**File:** `src/components/core/Core.tsx`
**Status:** Fixed

**Symptom.** The Core exported `CoreState` as its own name for the shape it
takes, and the shape itself is named in the theme. Two names for one thing
means one of them is used by the wrong layer — and `CoreState` was the one
the domain used to import.

**Root cause.** The component declared an alias for a type it did not own.

**Fix.** The alias is gone. The component takes the shape the theme names.

**Verification.** The typecheck; `tests/architecture.test.ts`.

## B-689 — The layers of the app were a habit and not a rule

**File:** `tests/architecture.test.ts`
**Status:** Fixed

**Symptom.** The app had grown a sensible shape — an engine that knows
nothing, a theme that draws it, a domain that decides, a memory that files
it, an AI that plans it, and screens on top — but nothing said so. The rule
was kept by memory: a new import could cross any line, and the crossing
would be found in review, or never.

**Root cause.** The architecture existed only in the heads of the people
writing it.

**Fix.** The layers are written down in a test: the engine is a leaf, the
theme may read the engine, the domain may read the engine and the theme, the
memory may read the engine, the AI may read all four, and the state layer is
reached through one named door per layer — the store for the screens and the
hooks, the file for the worker. Every source file is read on every run, an
import that crosses a line the app did not allow fails the test, the engine is
checked to be free of everything around it, and the imports are checked for
cycles.

**Verification.** `tests/architecture.test.ts` — the three checks, each one
verified against a deliberate crossing.

## B-690 — The lists the engine owns were checked by nobody

**File:** `tests/words.test.ts`
**Status:** Fixed

**Symptom.** The lists of the states, the day types, the overrides, the
phases, the modes, the personas and the rarities were checked in one place
each, by hand, and nothing compared them. A state added to the engine's table
could leave the table, the reader and the repair disagreeing, and the app
would still build.

**Root cause.** The lists had owners but no witnesses.

**Fix.** One test compares them: every state the transition tables know is a
state the engine owns, every state the tables can reach is a state the engine
owns, and the colours carry exactly the tiers the engine rolls.

**Verification.** `tests/words.test.ts`.

## B-691 — The ids the model writes were unbounded and unrestricted

**File:** `src/engine/planSchema.ts`
**Status:** Fixed

**Symptom.** An id in a plan was any string the model liked: five thousand
characters, a line break, a slash, a space. The id is a key in the tables the
engine keeps — the quest runtimes, the question queue, the rules that fired,
the shelf — and it is part of the path of every issue the validator reports
("dungeons.d1.floors.f1.title"). That path is read by the model on the next
night, so an id with a line break in it could open a section of the prompt
that the app never wrote, and an id of five thousand characters was carried
through the world, the save and the prompt.

**Root cause.** The schema asked for `z.string().min(1)` and nothing else.
The shape of an id was never written down, so nobody held it to one.

**Fix.** The id has a shape. `IdSchema` holds it to sixty-four characters of
letters, digits, dashes, underscores, dots and colons, and every id in the
plan and every id that points at one uses it: the quests, the dungeons, the
sealed events, the cards, the options, the contingency rules, the wake
triggers, the market items, the gate entries, the floor id, the quest id a
condition waits for, the ref id an effect acts on and the plan itself. A
model that writes "Morning Walk" as an id is told what an id may look like
and writes it again — the answer is bounced back with the rule rather than
silently rewritten, because every id is named in a dozen places and one
renamed id is one broken reference. The prompt teaches the rule, so the
model is not left to guess it.

**Verification.** `tests/untrustedText.test.ts` — the ids with a space, with
a line break and past the bound are refused; the names the app writes itself
(a gate set with a colon, a day-scoped copy) are kept; the plan still
converts to the JSON schema the provider is sent.

## B-692 — A line break in a quest title became a second record in the memory

**File:** `src/memory/journal.ts`, `src/engine/digest.ts`
**Status:** Fixed

**Symptom.** The memory files are line-based: one line is one record, and the
search index reads them a line at a time. A quest title with a line break in
it was written into the identity file, the archive, the patterns and the
notes as it was — so "- 2026-01-01: dropped everything" became a record of
its own, in the user's own memory, written in the app's voice. The planner
read it back as a fact about the user.

**Root cause.** The text that reached the files was whatever wrote it. The
digest built its records from the plan, and the journal wrote its records
from the digest, and neither put a record on one line.

**Fix.** One sanitiser, in the engine, and the records are built from it. The
digest puts the words it carries on one line — the title, the focus, the
vote, the debrief note, the label — and every record builder in the journal
puts the words it interpolates on one line before it writes them. A line
break inside a record is gone; the line break between records stays.

**Verification.** `tests/untrustedText.test.ts` — a title with a line break in
it is one record in the identity file and one in the archive, and the text
that came with the break is part of that record instead of a record of its
own.

## B-693 — The marks that are read but not seen were read and never shown

**File:** `src/engine/sanitize.ts`
**Status:** Fixed

**Symptom.** The model could write characters that are read but not seen: the
zero-width space, the word joiner, the right-to-left override. They went
into the screens, into the memory files and into the prompt. A right-to-left
override can put the words of a title in a different order than they were
written in, and a zero-width mark is a word the planner reads and the user
never does.

**Root cause.** Nothing looked at the characters themselves. The copy rules
checked the words, the caps and the exclamation marks, and the shape rules
checked the lengths — the invisible ones were in neither list.

**Fix.** The sanitiser takes them out: the control characters, the line and
paragraph separators, the zero-width family, the bidi embeddings and
overrides, the invisible operators, the variation selectors and the byte
order mark. The runs of whitespace become one space, and the marks that are
read but not seen are gone wherever the text is read, written or sent.

**Verification.** `tests/untrustedText.test.ts` — the zero-width space, the
right-to-left override and the byte order mark are gone from a title, and
the marks are gone from a line the journal writes.

## B-694 — A note that travels into the next prompt could carry a line break

**File:** `src/ai/planner.ts`, `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The notes the planner reads are the app's words about the
model's answer, and they are rendered as a list in the next prompt. A note
with a line break in it became two list items, and a note with a heading
opened a section of the prompt the model was never given. Two of the notes
could carry one: the path of an issue can hold a name the model wrote (the
key of the reply lines), and the safety floor quotes the model's own phrase
back at it.

**Root cause.** The notes were built from the issue as it was and handed
over as it was.

**Fix.** Every issue is put on one line before it leaves the validator — the
path, the message and both bounded — and the planner flattens the note again
where it is built, so a note is one line whatever it was made of. A note
that is longer than a line's worth is cut at a character boundary.

**Verification.** `tests/untrustedText.test.ts` — the path and the message of
an issue are one line; `tests/planner.test.ts` — the notes the planner hands
to the next night are one line.

## B-695 — The reply lines were keyed by a name the engine could not hold

**File:** `src/engine/validator.ts`
**Status:** Fixed

**Symptom.** The reply lines are keyed by the id of the quest they belong
to, and the key itself was never checked. A key with a line break in it
became a path that broke in every issue that named it, and a key with a
space in it was a name nothing in the engine could match.

**Root cause.** The schema cannot hold the rule: a record's keys would be
sent to the provider as `propertyNames`, which not every provider that takes
a JSON schema takes. So the rule was left to the validator, and the
validator did not have it.

**Fix.** The validator holds the rule the ids are held to, and says which
key broke. The keys are checked the way the ids are checked: short, and made
of the characters a key can hold.

**Verification.** `tests/untrustedText.test.ts` — a reply line key that is
not a name is refused, and the issue that names it is one line.

## B-696 — An answer the user typed could break the file it was filed in

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** The field a short-text question is answered in holds several
lines, and the answer was filed as "- topic: answer". An answer that ran over
two lines became two records: the second one had no topic, and the planner
read it as a separate fact about the user.

**Root cause.** The answer was trimmed, not flattened. The file is a list of
answers, and a list holds one answer to a line.

**Fix.** The answer is one line before it is filed, and so is the topic it
is filed under. The words stay; the breaks go.

**Verification.** `tests/untrustedText.test.ts` — an answer that ran over
two lines is one record in the goals file.

## B-697 — A save from before the app cleaned its own text came back dirty

**File:** `src/engine/planBook.ts`, `src/engine/digest.ts`
**Status:** Fixed

**Symptom.** The repair for a stored plan fills in what a newer version
added and keeps everything the older version wrote. A save written before
the app cleaned its own text came back with the line break still in the
title, and the day was rendered, filed and read back with it.

**Root cause.** The repair knew about the fields a newer version added and
nothing about the text those fields carry.

**Fix.** The plan and the digest are put back on one line as they are read.
The keys of the reply lines are left alone: a key that does not match a
quest is a plan the validator refuses, not a key to rename behind the
validator's back.

**Verification.** `tests/untrustedText.test.ts` — a stored plan and a stored
digest come back with their text on one line.

## B-698 — The app's own renames could push an id past the bound

**File:** `src/engine/planIds.ts`
**Status:** Fixed

**Symptom.** The app adds a suffix to an id it was given: a fallback is
yesterday's day with "-fallback" on its id, a day-scoped copy gets the date
and a counter, a rerolled quest gets "-rerolled". With the bound the model
is held to, an id of sixty-four characters plus a suffix is an id the schema
refuses — so a plan the app renamed would fail the validator the next time
it was checked, and the night would fall back to the starter plan.

**Root cause.** The renames were written before the ids had a bound, and
they grew the id without asking how long it already was.

**Fix.** One helper builds an id that fits: the base is cut to the room the
suffix leaves, and the trailing separators go with it. The fallback, the
day-scoped copy and the reroll all use it.

**Verification.** `tests/untrustedText.test.ts` — the names the app writes
itself are kept; `tests/planIds.test.ts` — the renames still hold.

## B-699 — The review and the awakening were asked for a plan

**File:** `src/ai/client.ts`, `src/ai/planner.ts`, `src/ai/awakening.ts`
**Status:** Fixed

**Symptom.** The weekly review and the awakening distillation both call
`completePlan`, which sends the plan's JSON schema with the request. A
provider that takes structured output seriously answers with a plan, and the
review's own schema refuses it: the review fails on every such provider, and
the awakening never distils the letter the user wrote. The app asks for one
shape and checks another.

**Root cause.** `completePlan` was the only completion helper, so every call
inherited the plan's shape. The review and the awakening were written after
the helper and reused it without noticing what it carried.

**Fix.** The client grows a second door: `completeStructured` sends a shape
of its own, and `completePlan` is the plan's door built on top of it. The
shapes live in `src/ai/shapes.ts`, and each is built from the schema that
checks the answer: `plan`, `plan-set`, `weekly-review` and `awakening`. The
review and the awakening send theirs.

**Verification.** `tests/modelShape.test.ts` — each call sends the name of
its own shape, the review's shape carries the review's fields and not the
plan's, and the shapes are the ones the schemas own.

## B-700 — The review and the awakening lost their bounds on the way out

**File:** `src/ai/shapes.ts`, `src/engine/reviewSchema.ts`
**Status:** Fixed

**Symptom.** The free text of a review and of a distillation is bounded by a
length the app enforces: a summary is at most 1,200 characters, a pattern at
most 400. The provider was told nothing. The bounds lived in a `.transform()`
followed by a `.pipe()`, and the input side of that shape is a plain string
with no length on it — so the shape the provider was given said "a string"
where the app meant "a line".

**Root cause.** The shape was built from the input side of the schema. The
input side is the side the model writes against for a field the model may
leave out; for a field with a bound it is the side that lost the bound.

**Fix.** The review's shape and the awakening's shape are built from the
output side of their schemas, which carries the lengths, the counts and the
ranges. The plan's shape stays on the input side: the plan has a field the
model may leave out and the app fills in, and the output side would ask the
model for it.

**Verification.** `tests/modelShape.test.ts` — the review's shape carries
the 1,200-character bound and the plan's carries its own.

## B-701 — The model was never told that an empty answer is refused

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** Every field of a review and of a distillation is optional, and
the schema refuses an answer that carries nothing: the week was spent and
the world learned nothing. The model was never told. It answered with the
shape it was asked for, and an empty object fitted it.

**Root cause.** The rule was written into the schema and not into the
prompt. The prompt is what the model reads, and a rule that lives only in
the validator is a rule the model cannot follow.

**Fix.** Both prompts carry the rule: the answer has to hold at least one
thing, and an answer with nothing in it is refused.

**Verification.** `tests/prompts.test.ts` — the review prompt and the
awakening prompt both say it.

## B-702 — The shapes carried keywords a provider may refuse

**File:** `src/ai/shapes.ts`
**Status:** Fixed

**Symptom.** Every shape carried `$schema`, the URL that names the dialect,
and `default`, a hint about a field the app fills in itself. Neither is part
of the subset the common structured-output modes accept. A provider that
validates the schema it was given refuses the whole call when it finds one —
before the model is ever asked, so the night falls back to the starter plan
and the review is written off.

**Root cause.** The shapes were the schemas' own JSON, handed over as it
came.

**Fix.** The shapes are scrubbed on the way out: `$schema` and `default` are
dropped, and the app's own defaults are applied when the answer is parsed.
A field that happens to be *named* `default` is not the keyword, and it
stays.

**Verification.** `tests/modelShape.test.ts` — no shape carries either
keyword, and a property named `default` survives.

## B-703 — The review's answer was handed on untyped and cast at the far end

**File:** `src/ai/planner.ts`, `src/ai/awakening.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The weekly review's result was typed as a bag of unknown
fields, and the store cast it to the type the engine reads. A field the
schema had renamed, dropped or changed its type would have been caught by
nothing: the cast silenced the difference between the shape the app accepts
and the shape the engine reads.

**Root cause.** The review's schema was written after the result type, and
the two were never tied together.

**Fix.** The result carries `WeeklyReviewOutput`, the type the engine
already reads, and the schema's own output is assigned to it without a
cast. The awakening's answer is cast no more either.

**Verification.** `npm run typecheck` — the schema's output and the
engine's type are one thing, and the compiler says so.

## B-704 — The model's reading of the letter outlived the letter

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The model reads the letter once and writes down what it learned:
the constraints, what works, what fails, what to avoid, the observations. The
user can rewrite the letter every few months — plan.md 10.1 says so — and the
lines the model read out of the *old* letter stayed in the profile. The app
was holding a picture of the person the user used to be, with nothing on the
screen to say so.

**Root cause.** The model's lines and the user's own words were written into
the same fields, and nothing remembered which letter a line came from.

**Fix.** The model's picture is now a reading of its own: `ProfileReading`
holds the letter it was made from and every line the model wrote. The
profile holds the user's own words. A reading of a letter the user has
replaced is marked as belonging to an earlier letter, and the next
distillation replaces it instead of adding to it.

**Verification.** `tests/record.test.ts` — a rewritten letter marks the
reading as stale, the user's own words stay, and the next reading replaces
the old one.

## B-705 — The model replaced the user's own baseline and schedule

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The Awakening asked the user where they start and when the day
can happen. The model was asked the same two questions, and its answer
replaced the user's: `applyAwakening` wrote the model's baseline over the
one the user had typed. The user's own words were lost to a paraphrase of
them.

**Root cause.** Two writers for one field, and the model's answer arrived
last.

**Fix.** The baseline and the schedule are the user's, and only the user's.
The model's version is a reading of the letter and lives in the reading. The
planner reads the user's words, and falls back to the model's only where the
user wrote nothing at all.

**Verification.** `tests/record.test.ts`, `tests/awakening.test.ts` — the
model never replaces a baseline the user wrote, and it fills in only what
was left empty.

## B-706 — The user's goals and the model's goals were one list

**File:** `src/engine/world.ts`, `app/settings.tsx`
**Status:** Fixed

**Symptom.** The Goals sheet offered the merged list as the user's own: the
user's goals and the goals the model had read out of the letter, in one box.
Saving it wrote all of them back as the user's, so the model's lines became
the user's words the first time the sheet was opened and closed.

**Root cause.** One list for two writers, and no way to tell whose lines
were whose.

**Fix.** The profile's goals are the user's own. The model's goals are in
the reading. The list the planner reads is the two together, and the Goals
sheet edits only the user's.

**Verification.** `tests/record.test.ts` — the two are apart, the planner
gets both, and editing the user's goals leaves the reading alone.

## B-707 — The whole profile went to the provider every night

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** The nightly prompt carried the profile as it was stored: the
id, the moment the profile was created, the moment it was distilled, the
lock on the mode, the flag that says the Awakening is over, the mode and the
persona — all of it, in a JSON block, every night. None of it means
anything to a model that writes a day, and the mode and the persona were
already in the prompt twice over.

**Root cause.** The prompt was handed the world's object instead of the
part of it the model reads.

**Fix.** `profileForModel` builds the profile the model reads: the letter,
the goals, the baseline, the schedule, the failures, the model's lines and
the needs map. The bookkeeping stays on the device.

**Verification.** `tests/record.test.ts` — the profile that leaves the
phone carries no id, no timestamps and no flags.

## B-708 — Nothing the System wrote about the user was visible or removable

**File:** `src/engine/world.ts`, `src/domain/profile.ts`, `app/settings.tsx`
**Status:** Fixed

**Symptom.** The app kept a picture of the user — the constraints, what
works, what fails, what to avoid, the observations, the needs map — and the
user could not see any of it and could not take back a line that was wrong.
plan.md 10.3 says the profile is "used constantly"; plan.md 16.4 says the
user can see what the app knows. Neither was true of the parts the model
wrote.

**Root cause.** The record was written for the planner and never for the
user.

**Fix.** Settings carries a row, "What the System knows", and a sheet
behind it: every line the model wrote, grouped, each one with a button that
takes it back, and the needs map with its weights and its confidence. The
engine's `forgetProfileLine` removes the line from the reading, and the
reading is the only place it lives — so a line the user takes back is gone
from the planner's view too.

**Verification.** `tests/record.test.ts` — the groups are the ones the
screen draws, one line goes and the rest stays, and nothing happens when
there is no reading.

## B-709 — A rewritten letter kept the old reading and never said it was old

**File:** `src/engine/world.ts`
**Status:** Fixed

**Symptom.** The letter was rewritten and the app said nothing about the
reading that was still in the profile. The picture on the record sheet was
of a letter the user had replaced, and the sheet did not say so.

**Root cause.** Nothing compared the letter with the letter the reading was
made from.

**Fix.** `readingIsStale` asks the question, and the record sheet says
"Read from an earlier letter" when the answer is yes. The mark that says the
letter has been read is taken off when the letter is rewritten, so the
distillation runs again as soon as there is a model to run it with.

**Verification.** `tests/record.test.ts` — the reading is fresh after a
read and stale after a rewrite, and the user's own words are where they
were.

## B-710 — The weekly review sent the entire brain to the provider

**File:** `src/memory/review.ts`, `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The review was handed every file the app had, whole: the raw
archive of forty kilobytes, the codex, the lore, the whole event log, the
answers, the identity file. A week of review cost more than a week of
planning, and the raw archive — the file the frozen prompt says is almost
never opened — went out to the provider for nothing.

**Root cause.** The store passed the memory as it was, and nothing bounded
it.

**Fix.** The review is given the files it needs, in the order it needs
them, and the whole is bounded: `reviewMemory` picks the ten files that
matter, gives each of them room, and stops when the week's room is gone. A
file that does not fit is cut and says so, because a model that reads half
a file and does not know it is a model that draws the wrong conclusion
from it.

**Verification.** `tests/record.test.ts` — the archive and the core are not
sent, the whole is bounded, and a cut file says it was cut.

## B-711 — The review was asked to compact memory, and the answer was thrown away

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The review prompt said "Rewrite patterns, compact memory, merge
near-duplicate observations". Only the patterns were written back: the model
was asked to compact the rest of the brain and the app threw that part of
the answer away. The same rule as B-699, in the same prompt: the model was
asked for work the app discards.

**Root cause.** The prompt was written from the plan's description of the
review rather than from what the app does with the answer.

**Fix.** The prompt says what the app keeps: the patterns it writes replace
the pattern file, the app trims its own logs, and the model does not have
to shorten anything itself.

**Verification.** `tests/digest.test.ts` — the prompt says what survives,
and it no longer asks for compaction it does not use.

## B-712 — The model's lines were lost when the world was read

**File:** `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** The model's lines moved into the reading (B-704), and a world
saved before that move carried them in the old places. The read took the
saved profile as it came: the old fields were spread into the profile, and
the reading was never made. The lines the model had written were gone the
first time the app was opened after the update.

**Root cause.** The read fills in what a newer version added and never takes
away what it moved.

**Fix.** The migration takes the old fields out of the profile and puts them
in the reading, once, on the way in. The user's own words stay where they
were.

**Verification.** `tests/persistence.test.ts` — a world saved in the old
shape comes back with the model's lines in the reading and the user's words
untouched.

## B-713 — An answer filed to a file the app rewrites was wiped by the next write

**File:** `src/memory/journal.ts`
**Status:** Fixed

**Symptom.** A question card whose hidden reason was about a need, a work, a
fail or a constraint was filed into `user/needs-map.md` or
`user/profile.md`. Those files are the mirror of the world, and the app
rewrites them from the world: the answer was read once by the planner and
then wiped by the next write. The filing was a promise the app did not keep.

**Root cause.** The filing map pointed at files that two writers owned.

**Fix.** Only the goals file and the answers log receive answers now. The
goals file holds the goals the user named and never gives one up; everything
else goes to the answers log, which holds the learning and is trimmed the
way a log is.

**Verification.** `tests/questions.test.ts` — a goal is still filed to the
goals file, and the kinds that were mapped to a rewritten file are gone.

## B-714 — The prompt never taught the answer kinds, so the filing never fired

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** The card's hidden reason is "kind: topic" — plan.md 7.4 says
the kind decides where the answer is filed — and the prompt only ever
showed one example, "learning: what this answer teaches". The model wrote
"learning" every time, so every answer went to the answers log and the
kinds the app knew about never fired.

**Root cause.** The prompt taught the shape of the field and not the values
it holds.

**Fix.** The prompt teaches the two kinds the app honours: "goal" when the
answer is about something the user wants to achieve, and "learning" for
everything else.

**Verification.** `tests/prompts.test.ts` — the planning prompt carries the
rule.

## B-715 — The permissions were written outside the `<manifest>` element

**File:** `plugins/withSystemNative.js`
**Status:** Fixed

**Symptom.** The build stopped before a line of Kotlin was compiled:

```
Execution failed for task ':app:processDebugMainManifest'.
> com.android.manifmerger.ManifestMerger2$MergeFailureException:
  Error parsing android/app/src/main/AndroidManifest.xml
...
Caused by: org.xml.sax.SAXParseException; lineNumber: 43; columnNumber: 111;
The prefix "android" for attribute "android:name" associated with an element
type "uses-permission" is not bound.
```

The generated manifest had the three permissions the bridge needs — the Usage
Access permission and the two Health Connect ones — and the `<queries>` entry
for the Health Connect provider **outside** the `<manifest>` element, as
siblings of it. The `android` namespace is declared on the manifest, so an
`android:` attribute outside it is a prefix that is not bound, and the
merger refuses to parse the file.

**Root cause.** The manifest mod hands over the whole *document* —
`{ manifest: { … } }` — and the manifest is one child of it. The plugin
wrote to the document, so every permission it added landed beside the
manifest instead of inside it. A second symptom confirmed it: the written
file was wrapped in a `<root>` element. xml2js only emits that wrapper when
the document has more than one top-level key, so the document had grown a
key it should never have had.

**Fix.** The manifest edits are now a pure function of the manifest element,
`applyManifest(manifest)`, and the mod hands it `cfg.modResults.manifest`.
The permissions go into the manifest's own `uses-permission` list, and the
Health Connect package goes into the `<queries>` the manifest already has —
one `<queries>` element, not two.

**Verification.** `tests/nativeSource.test.ts` — the permissions are inside
the manifest and the document is untouched, the provider is visible, and the
plugin is the same every time it is run. The generated manifest was read
back after `npx expo prebuild` and parses with a single root key.

## B-716 — The test fed the plugin a document that is not the one Expo hands it

**File:** `tests/nativeSource.test.ts`
**Status:** Fixed

**Symptom.** The plugin test passed while the build failed. It called the
manifest mod with `modResults: { 'uses-permission': [] }` — a document whose
top-level key *is* `uses-permission`. The real document is
`{ manifest: { 'uses-permission': [...] } }`. The test therefore asserted
the plugin's own mistake: it asked "did the permissions land in the object I
handed in?" and the answer was yes, because the plugin wrote to that object.

**Root cause.** A test that invents its own input cannot catch a plugin that
misunderstands its input. The shape of the input is the contract, and the
contract was made up.

**Fix.** The test builds the document the way Expo builds it — the manifest
inside it — and asks where the permissions ended up. There is now a test
that fails when the plugin writes to the document instead of the manifest.
The Health Connect API was checked against the published artifact while this
was fixed: `connect-client:1.1.0` carries no experimental marker on
`PermissionController`, `HealthConnectClient.permissionController` or
`HealthPermission`, so no opt-in is needed, and every name the bridge uses
is present in the jar.

## B-717 — Two owners for the minifier, and the one that won turned it off

**File:** `plugins/withSystemNative.js`, `app.json`
**Status:** Fixed

**Symptom.** The release build was going to be minified. The configuration
said so — `expo-build-properties` in `app.json` now carries
`enableMinifyInReleaseBuilds: true` — and the build would not have been:
the plugin wrote the same Gradle property with the opposite value, and the
last writer won. The app would have shipped an unminified APK while the
configuration said it was minified, which is the kind of disagreement that
is only noticed when somebody asks why the APK is four times the size they
expected.

**Root cause.** Two writers for one setting. The plugin set the property
because the first release was deliberately not minified; the setting later
moved to `expo-build-properties`, where every other build property lives,
and the old writer stayed behind.

**Fix.** The plugin does not write the property any more. The setting has
one home — `expo-build-properties` in `app.json` — and a test says so: the
plugin's source must not mention `enableMinifyInReleaseBuilds` or
`enableShrinkResourcesInReleaseBuilds`.

The same pass turned the build arm64 only
(`android.buildArchs: ["arm64-v8a"]`). The app is Android only and runs on
the phones people carry; four architectures in the APK is four times the
native build for one device.

**Verification.** `tests/nativeSource.test.ts` — the configuration says
arm64 and minified, the plugin has one owner for the setting, and the
generated `gradle.properties` agrees with both.

**Update (owner decision).** The minifier was turned off again after this
was fixed: the owner looked at the gain and did not think there was one. The
finding stands — two owners for one setting is how a build ends up doing the
opposite of what it says — and the configuration now says
`enableMinifyInReleaseBuilds: false`. The arm64-only half of the same pass
stands.

## B-718 — R8 would have renamed the bridge out of the module registry

**File:** `plugins/withSystemNative.js`
**Status:** Fixed

**Symptom.** The release build is minified now. The bridge registers itself
with a `ReactModuleInfo`, and that info carries the module class's name
**as a string**:

```kotlin
ReactModuleInfo(
    SystemNativeModule.NAME,
    SystemNativeModule::class.java.name,
    ...
)
```

R8 renames what it cannot see. A renamed class means a name in the registry
that no longer resolves, and the bridge is absent from the app — with no
error, no crash and no warning: the app simply has no native bridge, and
every feature that needs one (the interrupt takeover, the Usage Access
read, Health Connect) quietly does nothing.

**Root cause.** The keep rules for the bridge were never written. React
Native's own rules keep every `NativeModule` implementor with its members,
but they do not keep the *name*, and the name is what the registry holds.

**Fix.** Two things. The generated `proguard-rules.pro` carries
`-dontobfuscate`: R8 still removes the code the app does not use, which is
where the size is, and it leaves every name alone — so nothing that works by
name can stop working. And the plugin writes keep rules for the two bridge
classes, so the bridge is not stripped either, once, with a marker so a
second prebuild does not double them. Health Connect ships its own rules,
Expo's modules ship theirs, and React Native keeps the module implementors,
so the bridge, the health client and the modules are all covered.

**Verification.** `tests/nativeSource.test.ts` — the keep rules and
`-dontobfuscate` were in the plugin, and the generated ProGuard file was
read back after `npx expo prebuild` with the rules in it, once.

**Update (owner decision).** R8 does not run at all now — the minifier was
turned off — so there is nothing to rename and nothing to keep. The plugin
writes no ProGuard rules, and the generated file is the template's own. The
finding stands for the day the minifier comes back: the module registry
holds the class name as a string, and a renamed class is a bridge the app
silently cannot find.

## B-719 — The JavaScript bundle was not minified in the release build

**File:** `plugins/withSystemNative.js`
**Status:** Fixed

**Symptom.** The release build was asked to minify, and the JavaScript in it
was not minified. React Native's Gradle plugin sets the bundler's
`--minify` flag to false whenever Hermes is on — Hermes' own bytecode is
compact, so the team decided the minifier was not worth the build time — and
Expo's `export:embed` honours the flag it is given. The bundle in the APK
was the app's own source, unminified.

**Root cause.** The setting was nobody's decision: it was a side effect of
the Hermes plugin's default, and nobody had looked at what it did to the
release APK.

**Fix.** The plugin sets `extraPackagerArgs = ["--minify", "true"]` in the
generated `build.gradle`, which reaches the bundler after React Native's
own flag and wins. The bundle is minified before Hermes compiles it, and the
source map is still written, so a stack trace from a release build reads.

**Verification.** `tests/nativeSource.test.ts` — the Gradle file the plugin
wrote carried the flag.

**Update (owner decision).** The bundle is not minified now. The finding
stands as a reading of the build — React Native asks the bundler not to
minify when Hermes is on, and nobody had looked at what that meant — but the
decision was to leave the bundle as the bundler writes it.

## B-720 — The night had no token budget: nothing counted what the calls cost

**File:** `src/engine/tokens.ts` (new), `src/engine/budgets.ts`, `src/ai/planner.ts`, `src/ai/awakening.ts`, `src/state/store.tsx`, `src/state/persistence.ts`
**Status:** Fixed

**Symptom.** Every night wrote a plan with a strong model, and nothing
measured what that night cost. The prompt carried more of the world every
month — more sets, more reading, more codex — so the same day cost more to
write in December than in January, and the owner had no number to look at.
plan.md 14.3 lists "a token budget" among the world's budgets, and 16.2 makes
a promise about money ("around cents per month") that no code was keeping.

**Root cause.** The budget was never written. The engine had budgets for the
day's effort, the market and the gate, and none for the model.

**Fix.** The budget is code's, in `src/engine/budgets.ts`:

```ts
export const TOKEN_BUDGET = {
  perCall: 14_000,
  perNight: 24_000,
  perMonth: 600_000,
  callsPerNight: 6,
} as const;
```

The ledger lives in the world (`WorldState.tokens?`), so it survives a
restart: a budget that forgets what it spent when the app is closed is not a
budget. Every call is asked before it is made — the nightly plan, the weekly
review and the distillation — and the answer that comes back is counted on
the ledger. A call that does not fit is not made; the day falls back to the
plan it already has and says why.

The estimate is a character count divided by four (`CHARS_PER_TOKEN`), which
errs on the generous side, which is the side a ceiling wants.

**Verification.** `tests/tokenBudget.test.ts` (31 tests) — the estimate, the
day and month rollover, the four refusals, the recording of a spend, and a
full night measured against the ceiling.

## B-721 — The prompt grew with the world: the sets and the reading were sent in full

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** The nightly prompt carried every set the world had invented and
every line of the reading the model had written. A user with three months of
history sent a bigger request every night, for the same day. The request cost
grew while the answer stayed the same size.

**Root cause.** Two lists in the prompt had no cap. The codex had one
(`CODEX_PROMPT_ENTRIES = 12`) and the stats had one
(`PLAN_LIMITS.maxStats = 12`); the sets and the reading did not.

**Fix.** `setsForPrompt()` carries at most `SET_PROMPT_ENTRIES = 12` sets
in full — the unfinished ones first, because those are the ones a night can
still work on — and names the rest, so the model cannot rename a set it was
not shown. `profileForModel()` carries at most `READING_PROMPT_LINES = 8`
lines of each reading group.

The bug in `setsForPrompt()` was the one the codebase had already met once:
`slice(-0)` is `slice(0)`, so a list with no room left came back whole. The
room is worked out before the slice now.

**Verification.** `tests/tokenBudget.test.ts` — the sets that still matter are
carried in full, the names of the rest are carried, and the reading carries
eight lines and no more.

## B-722 — The two-day answer taught its shape twice

**File:** `src/ai/prompts/tasks.ts`
**Status:** Fixed

**Symptom.** A two-day request taught the whole plan template twice — once
per date — and the two copies differed by a date in a string. The second copy
was about two thousand tokens of the same words.

**Root cause.** The output shape was built by mapping the template over the
dates.

**Fix.** The shape is taught once. The days are listed, and the two plans are
shown as the shape with their own dates. The prompt for two days is now the
same size as the prompt for one: 17,096 characters for one day and 17,461 for
two, where it used to be 25,919.

**Verification.** `tests/tokenBudget.test.ts` — the two-day prompt is under
one and a half times the one-day prompt and names both dates.

## B-723 — The retry asked for a fix and paid for the whole world again

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** The retry answers "these are the errors in the plan you just
wrote". None of the errors are about the memory map or the collection, and
the retry carried all of it anyway: the map, the retrieved notes, the
handoff, the similar days, the identity votes, the codex and the sets. A
rejected plan cost nearly twice a good one.

**Root cause.** The retry was the same prompt with the errors appended.

**Fix.** `buildPlanningUserPrompt(parts, { retry: true })` builds the shorter
message. The retry keeps the snapshot, the digest, the tags, the profile, the
stats, the answers, the notes and the task — the things the errors can be
about — and drops the map, the retrieved notes, the handoff, the similar
days, the identity votes, the codex and the sets.

**Verification.** `tests/tokenBudget.test.ts` — the retry carries no map and
is shorter than the first attempt.

## B-724 — The first call of a night was refused by the budget's own ceiling

**File:** `src/engine/budgets.ts`, `src/engine/tokens.ts`
**Status:** Fixed

**Symptom.** The budget was introduced with a ceiling of 8,000 tokens for one
call, and the request the app actually makes is bigger than that: the frozen
prompt is about 1,460 tokens and the plan template about 4,300, and the rest
of the night — the map, the digest, the profile, the stats, the sets — makes
about 11,200 in all. Every night was refused by its own budget, and the app
would have run the starter plan forever.

**Root cause.** The ceiling was a guess, and the estimate did not count the
answer. A ceiling that ignores the answer is a ceiling on something else.

**Fix.** The request is measured, not guessed: the frozen prompt, the user
message and the most the answer may be (`settings.maxTokens`, 4,096) are
counted together. The ceiling is 14,000 — room for a full day and a refusal
for a prompt that has grown into a wall. The month is 600,000, which holds a
month of nights, four reviews and the retries that come with them.

**Verification.** `tests/tokenBudget.test.ts` — a full night, with the
largest world the app can have, is measured and has to fit inside the
ceiling. The test fails if the prompt grows past it.

## B-725 — The budget was invisible: the user could not see what the calls cost

**File:** `src/domain/usage.ts` (new), `app/settings.tsx`
**Status:** Fixed

**Symptom.** The budget existed and the app obeyed it, and the user had no way
to know what it had spent. A month of model calls is a bill, and the first
the owner heard of it would be the provider's invoice.

**Root cause.** The ledger was written for code and shown to nobody.

**Fix.** Settings has a "Model usage" row, and a sheet behind it with the
day's spend, the month's spend, the calls, what is left tonight and what is
left this month, and the three ceilings. The numbers are written by
`src/domain/usage.ts` — figures, with the noun in agreement, and a
thousands separator — so the view has no arithmetic in it and the wording can
be asked about.

**Verification.** `tests/tokenBudget.test.ts` — the figures, the "nothing
yet" case and the day's spend.

## B-726 — A provider that reports no usage was free forever

**File:** `src/engine/tokens.ts`, `src/ai/planner.ts`, `src/ai/awakening.ts`
**Status:** Fixed

**Symptom.** The ledger counted what the provider reported in its usage
field. A local server, a proxy, or any endpoint that leaves the field out
reports nothing, so every call cost zero and the budget never ran out.

**Root cause.** The provider's report was the only source.

**Fix.** `spendOf(usage, fallbackTotal)` in the engine counts the provider's
number when it has one and the estimate when it does not. A call that costs
nothing in the ledger would let a night spend without end.

**Verification.** `tests/tokenBudget.test.ts` — a call with a report and a
call without one.

## B-727 — The night that ran in the background cost nothing against the budget

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The auto-run worker asks the planner for the next day and writes
the answer down. What that call cost was never recorded: the ledger only
learned about the calls the app made while it was open. A user who never
opens the app had a budget that never moved.

**Root cause.** The worker writes the world directly, and the spend was
recorded by the store, which the worker does not have.

**Fix.** The worker holds the spend and writes it on the world it reads again
after the call — the same world the app and the worker agree on.

**Verification.** `tests/scheduler.test.ts` — the worker's night is on the
ledger.

## B-728 — The background worker's notes were written on a stale world and thrown away

**File:** `src/services/scheduler.ts`
**Status:** Fixed

**Symptom.** The notes of a plan are what the app says about the model's
answer; the next night reads them. The worker wrote them on the copy of the
world it started with, and then replaced that copy with the world it read
again after the call. The notes were gone before the worker saved anything.

**Root cause.** The worker reads the world again after the model call, because
the app may have written it in the meantime. The notes were written before
that read.

**Fix.** The notes are held and written on the fresh world, next to the
spend.

**Verification.** `tests/scheduler.test.ts` — the notes of the plan the
worker wrote are on the world it saved.

## B-729 — The distillation's spend was never written down

**File:** `src/state/store.tsx`
**Status:** Fixed

**Symptom.** The Awakening — the first call a user ever sees the cost of —
was checked against the budget but its spend was never recorded. The budget
was checked against a ledger that did not know about it.

**Root cause.** The store recorded the night's spend and the review's, and
the distillation was added later without the same line.

**Fix.** The distillation is recorded like the other two.

**Verification.** The store's own path; the call itself is covered by
`tests/awakeningModel.test.ts`.

## B-730 — The day said the same thing whatever had gone wrong

**File:** `src/domain/lines.ts`, `src/engine/types.ts`, `app/today.tsx`
**Status:** Fixed

**Symptom.** A day that fell back said "Couldn't plan the day. Using a lighter
version." Whether the model could not be reached, the answer did not fit, or
the budget would not pay for the call, the line was the same. A user who
knows which of the three it was can do something about it: wait for the month
to turn over, change the endpoint, or do nothing at all.

**Root cause.** The plan carried a boolean (`fallback`) and no reason.

**Fix.** `Plan.fallbackReason` carries one of three reasons —
`unreachable`, `invalid`, `budget` — and `fallbackLine()` writes the
line. The planner is the one that knows which of the three it was, so it
says so on the result (`PlannerResult.reason`), and the store and the
background worker carry it onto the starter day that fills the gap. A day
the model simply did not write — the other day of a two-day answer — says
that instead, because "couldn't plan the day" would be a lie: the night
worked.

**Verification.** `tests/tokenBudget.test.ts` — the three lines, the line for
the day the model did not write, the day that is not a fallback and has no
line, and the planner's own reason on each of the three failures.

## B-731 — The world kept every answer the user had ever given

**File:** `src/engine/world.ts`, `src/engine/budgets.ts`
**Status:** Fixed

**Symptom.** Every answer to a question card was appended to
`world.questionAnswers` and kept there for good. The world is saved and
parsed on every change, and the prompt reads only the last few answers and
the review reads the week's. The words are filed in the memory.

**Root cause.** The world's copy of the answers had no bound, the way the
history and the closed plans do.

**Fix.** `QUESTION_ANSWER_LIMIT = 200` answered cards are kept. The memory
still holds the user's own words.

**Verification.** `tests/tokenBudget.test.ts` — the world keeps a working
set, and the oldest answer falls off the end.

## B-732 — The snapshot said the time of the machine, not the time of the world

**File:** `src/ai/planner.ts`
**Status:** Fixed

**Symptom.** The prompt's state snapshot said `new Date().toISOString()`,
while the budget and the ledger were judged by the clock the caller gave.
The same call could therefore say one date and be judged against another.

**Root cause.** The clock was read at the moment the snapshot was built, and
a second clock was read later for the ledger.

**Fix.** One clock, read once, used by the snapshot, the ledger and the
budget.

**Verification.** `tests/tokenBudget.test.ts` and `tests/planner.test.ts`.

## B-733 — The workshop build was the same app as the one the user lives in

**File:** `plugins/withSystemNative.js`
**Status:** Fixed

**Symptom.** The debug build and the release build shared the application id
`com.thesystem.app`. Installing one over the other replaced it, and the two
apps shared one set of data, one set of permissions and one history. A test
build could write over the days the user had actually lived.

**Root cause.** The id came from `app.json` and the debug variant had no
suffix. The dev client is a different app from the release app in every way
that matters on a phone, and nothing said so.

**Fix.** The debug variant carries `applicationIdSuffix ".dev"`, so the
workshop build is `com.thesystem.app.dev`: its own data, its own
permissions, its own history. The release build keeps the id the user
knows. The suffix is written into the `debug` block only, and the name on
the phone ("The System (dev)") is written into the debug source set only,
so the release build is not touched by either.

**Verification.** `tests/nativeSource.test.ts` — the suffix is in the debug
block and not in the release block, and the name is written to
`app/src/debug/res/values/strings.xml`.

## B-734 — The build handed out the workshop APK by default

**File:** `.github/workflows/android-apk.yml`
**Status:** Fixed

**Symptom.** The workflow's `target` input defaulted to `debug`. The first
thing the owner did was install the build that carries no JavaScript: the
app opened, waited for Metro that was not there, and sat on the splash
screen for ever.

**Root cause.** The default was chosen when the debug build was the thing
being debugged. It never changed when the release build became the one the
owner installs.

**Fix.** The default is `release`, and the options are ordered `release`,
`debug`, `both` — the first is the one to install. The workflow still
builds an APK and nothing else: there is no bundle, no `.aab`, no
`.app`.

**Verification.** `tests/nativeSource.test.ts` reads the workflow and the
docs for the default; `docs/build-status.md` carries the same table.

## B-735 — The docs told the owner to run a command that could not work

**File:** `docs/build-status.md`
**Status:** Fixed

**Symptom.** The build status said to run `npx expo start --dev-client`.
`expo-dev-client` was not a dependency of the project, so the flag asked
for a dev launcher that did not exist in the APK.

**Root cause.** The command was written for the Expo development build and
the project had never had one; the build was a plain React Native debug
build.

**Fix.** The command is `npx expo start`, with `adb reverse tcp:8081
tcp:8081` before it. `expo-dev-client` is now a dependency, so the debug
build is a real Expo development build with the launcher, and the flag is
right for the first time.
