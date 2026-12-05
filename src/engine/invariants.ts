/**
 * THE SYSTEM — the world's rules about itself.
 *
 * Source of truth: docs/plan.md 5 (the day loop), 7 (the game layer), 8
 * (the modes and the economy), 14 (the states code owns).
 *
 * The engine is pure, and a pure engine can be asked a question about its
 * own result: is this world still a world? A purse that went negative, a
 * day that is open and closed at once, a plan that is active and not in
 * the book, a card that is queued twice — those are states the app can
 * never show, and a state the app can never show should be impossible
 * rather than unlikely.
 *
 * Three things live here:
 *
 * - `worldViolations` asks whether a world is sound. It is the question the
 *   tests ask after every step of a day, and the question the migration
 *   asks of a world an older build wrote.
 * - `repairWorld` fixes what can be fixed without guessing. A world read
 *   from the disk is repaired before it is used, so one broken field costs
 *   one field and not the user's history.
 * - `isWorldConsistent` is the short answer to the same question, for the
 *   places that only need yes or no.
 *
 * The rules are deliberately about states the *app* can show. Nothing here
 * judges whether a day was a good day, whether a plan was a good plan or
 * whether the System was kind. It only asks whether the world is a shape
 * the rest of the code knows how to read.
 */

import { DAY_BUDGET_LIMITS, WORLD_HISTORY_LIMIT } from './budgets';
import { bankedXpFor, levelForXp, rankForLevel, rankIndex } from './economy';
import { dateKey } from './timers';
import { SIGNAL_LOG_LIMIT, type WorldState } from './world';
import type {
  DayState,
  DungeonState,
  IntensityMode,
  PersonaId,
  PlanState,
  QuestState,
  WorldPhase,
} from './types';

/**
 * One broken rule.
 *
 * The rule is a stable name, so a test can ask for it by name and a log
 * can point at the thing that broke.
 */
export interface Violation {
  /** The rule that was broken. */
  rule: string;
  /** What was wrong, in plain words. */
  detail: string;
}

const DAY_STATES: readonly DayState[] = ['planned', 'active', 'closed', 'missed'];

const QUEST_STATES: readonly QuestState[] = [
  'offered',
  'accepted',
  'in-progress',
  'completed',
  'partial',
  'declined',
  'expired',
  'rerolled',
];

const DUNGEON_STATES: readonly DungeonState[] = [
  'locked',
  'discovered',
  'open',
  'entered',
  'floor-cleared',
  'boss',
  'cleared',
  'collapsed',
  'abandoned',
];

const PLAN_STATES: readonly PlanState[] = [
  'drafting',
  'validated',
  'active',
  'amended',
  'closed',
  'reviewed',
];

const INTERRUPT_STATES = ['armed', 'shown', 'accepted', 'declined', 'expired'] as const;

const MODES: readonly IntensityMode[] = ['standard', 'hard', 'no-mercy'];
const PERSONAS: readonly PersonaId[] = ['system', 'sarcastic', 'cute'];
const PHASES: readonly WorldPhase[] = [
  'awakening',
  'calibration',
  'growth',
  'plateau',
  'maintenance',
];

const OVERRIDES = ['sick', 'travel', 'exams', 'leave-me-alone'] as const;

/** A date key, the way the app writes one: YYYY-MM-DD. */
export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year === undefined || month === undefined || day === undefined) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  );
}

/** A clock time, the way the app writes one: HH:mm. */
export function isClock(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return false;
  const [hours, minutes] = value.split(':').map(Number);
  if (hours === undefined || minutes === undefined) return false;
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

/**
 * Every way the world can be wrong.
 *
 * The list is empty when the world is sound. The rules are read in the
 * order a reader would ask them: the purse, the day, the quests, the
 * plans, the cards, the ledger, the records.
 */
export function worldViolations(state: WorldState): Violation[] {
  const out: Violation[] = [];
  const add = (rule: string, detail: string): void => {
    out.push({ rule, detail });
  };

  /* ---------------- the purse ---------------- */

  const economy = state.economy;
  const counted = [
    'xp',
    'gold',
    'keys',
    'shards',
    'bankedXp',
    'bankedGold',
    'weekXpLost',
    'weekGoldLost',
    'pityCount',
    'streakShields',
    'streak',
  ] as const;
  for (const key of counted) {
    const value = economy[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      add('purse', `${key} is ${String(value)}`);
    }
  }
  if (!Number.isInteger(economy.level) || economy.level < 1) {
    add('purse', `the level is ${String(economy.level)}`);
  } else if (economy.level !== levelForXp(economy.xp)) {
    add('purse', `the level is ${economy.level} but ${economy.xp} xp makes it ${levelForXp(economy.xp)}`);
  }
  if (economy.xp >= 0 && economy.bankedXp !== bankedXpFor(economy.xp)) {
    add('purse', `the banked xp is ${economy.bankedXp} but the pool makes it ${bankedXpFor(economy.xp)}`);
  }
  if (economy.gold >= 0 && economy.bankedGold !== economy.gold) {
    add('purse', `the banked gold is ${economy.bankedGold} but the purse holds ${economy.gold}`);
  }
  if (
    Number.isInteger(economy.level) &&
    economy.level >= 1 &&
    rankIndex(economy.rank) > rankIndex(rankForLevel(economy.level))
  ) {
    add('purse', `the rank ${economy.rank} is above what level ${economy.level} earns`);
  }
  if (economy.weekKey !== '' && !/^\d{4}-W\d{2}$/.test(economy.weekKey)) {
    add('purse', `the week key is ${economy.weekKey}`);
  }

  /* ---------------- the days ---------------- */

  const openDays: string[] = [];
  for (const [date, day] of Object.entries(state.days)) {
    if (!isDateKey(date)) add('day', `the day ${date} is not keyed by a date`);
    if (day.date !== date) add('day', `the day ${date} says it is ${String(day.date)}`);
    if (!DAY_STATES.includes(day.state)) add('day', `the day ${date} is in an unknown state`);
    if (day.state === 'closed' && typeof day.closedAt !== 'number') {
      add('day', `the closed day ${date} has no closing time`);
    }
    if (day.state === 'active' && typeof day.openedAt !== 'number') {
      add('day', `the open day ${date} has no opening time`);
    }
    if (day.state === 'missed' && day.openedAt !== undefined) {
      add('day', `the missed day ${date} was opened`);
    }
    if (day.openedAt !== undefined && day.state !== 'closed') openDays.push(date);
  }
  if (openDays.length > 1) {
    add('day', `${openDays.length} days are open at once: ${openDays.sort().join(', ')}`);
  }

  /* ---------------- the quests ---------------- */

  for (const [id, runtime] of Object.entries(state.questRuntimes)) {
    if (runtime.questId !== id) add('quest', `the quest ${id} says it is ${String(runtime.questId)}`);
    if (!QUEST_STATES.includes(runtime.state)) {
      add('quest', `the quest ${id} is in an unknown state`);
    }
    if (
      typeof runtime.pausedMinutes !== 'number' ||
      !Number.isFinite(runtime.pausedMinutes) ||
      runtime.pausedMinutes < 0
    ) {
      add('quest', `the quest ${id} has ${String(runtime.pausedMinutes)} paused minutes`);
    }
    if ((runtime.declines ?? 0) < 0) add('quest', `the quest ${id} was dodged ${runtime.declines} times`);
    if (runtime.state === 'completed' && typeof runtime.completedAt !== 'number') {
      add('quest', `the completed quest ${id} has no finishing time`);
    }
    if (runtime.state === 'in-progress' && typeof runtime.startedAt !== 'number') {
      add('quest', `the running quest ${id} has no starting time`);
    }
    if (runtime.state === 'accepted' && typeof runtime.acceptedAt !== 'number') {
      add('quest', `the accepted quest ${id} has no accepting time`);
    }
  }

  // A day that is closed has no quest still running. The close expires what
  // was not done, and the world keeps the record.
  for (const [date, plan] of Object.entries(state.plans)) {
    const day = state.days[date];
    if (!day || day.state !== 'closed') continue;
    const quests = [...plan.quests, ...plan.dungeons.flatMap((dungeon) => dungeon.floors)];
    for (const quest of quests) {
      const runtime = state.questRuntimes[quest.id];
      if (!runtime) continue;
      if (runtime.state === 'accepted' || runtime.state === 'in-progress') {
        add('quest', `the quest ${quest.id} of the closed day ${date} is still ${runtime.state}`);
      }
    }
  }

  /* ---------------- the chains ---------------- */

  for (const [id, runtime] of Object.entries(state.dungeonRuntimes)) {
    if (runtime.dungeonId !== id) {
      add('dungeon', `the chain ${id} says it is ${String(runtime.dungeonId)}`);
    }
    if (!DUNGEON_STATES.includes(runtime.state)) {
      add('dungeon', `the chain ${id} is in an unknown state`);
    }
    if (
      !Number.isInteger(runtime.currentFloorIndex) ||
      runtime.currentFloorIndex < 0
    ) {
      add('dungeon', `the chain ${id} stands on floor ${String(runtime.currentFloorIndex)}`);
    }
  }

  /* ---------------- the book ---------------- */

  const activePlans = Object.entries(state.plans).filter(([, plan]) => plan.state === 'active');
  for (const [date, plan] of Object.entries(state.plans)) {
    if (!isDateKey(date)) add('plan', `the plan ${date} is not keyed by a date`);
    if (plan.date !== date) add('plan', `the plan ${date} says it is ${String(plan.date)}`);
    if (!PLAN_STATES.includes(plan.state)) add('plan', `the plan ${date} is in an unknown state`);
  }
  if (activePlans.length > 1) {
    add('plan', `${activePlans.length} plans are live at once: ${activePlans.map(([date]) => date).sort().join(', ')}`);
  }
  if (state.activePlanDate) {
    const plan = state.plans[state.activePlanDate];
    if (!plan) {
      add('plan', `the live day points at ${state.activePlanDate}, which is not in the book`);
    } else if (plan.state !== 'active' && plan.state !== 'amended') {
      add('plan', `the live day points at a plan in the state ${plan.state}`);
    }
  } else if (activePlans.length === 1) {
    add('plan', `a plan is live but the day does not point at it`);
  }

  /* ---------------- the interrupts ---------------- */

  const interruptIds = new Set<string>();
  for (const interrupt of state.interrupts) {
    if (!INTERRUPT_STATES.includes(interrupt.state)) {
      add('interrupt', `the interrupt ${interrupt.id} is in an unknown state`);
    }
    if (interruptIds.has(interrupt.id)) {
      add('interrupt', `two interrupts share the id ${interrupt.id}`);
    }
    interruptIds.add(interrupt.id);
    if (
      (interrupt.state === 'shown' || interrupt.state === 'accepted') &&
      typeof interrupt.firedAt !== 'number'
    ) {
      add('interrupt', `the interrupt ${interrupt.id} has spoken but has no time`);
    }
  }

  /* ---------------- the cards ---------------- */

  const queued = new Set<string>();
  for (const id of state.questionQueue) {
    if (queued.has(id)) add('question', `the card ${id} is queued twice`);
    queued.add(id);
    if (state.questionSkips.includes(id)) add('question', `the card ${id} is queued and skipped`);
  }
  const answered = new Set<string>();
  for (const answer of state.questionAnswers) {
    if (answered.has(answer.cardId)) add('question', `the card ${answer.cardId} has two answers`);
    answered.add(answer.cardId);
    if (state.questionSkips.includes(answer.cardId)) {
      add('question', `the card ${answer.cardId} is answered and skipped`);
    }
  }

  /* ---------------- the ledger ---------------- */

  if (state.budget) {
    if (!isDateKey(state.budget.date)) add('budget', `the ledger belongs to ${state.budget.date}`);
    const used = state.budget.used;
    for (const kind of ['nudges', 'interrupts', 'questions', 'midDayWakes'] as const) {
      const spent = used[kind];
      if (typeof spent !== 'number' || !Number.isFinite(spent) || spent < 0) {
        add('budget', `the day spent ${String(spent)} ${kind}`);
      } else if (spent > DAY_BUDGET_LIMITS[kind]) {
        add('budget', `the day spent ${spent} ${kind} of ${DAY_BUDGET_LIMITS[kind]}`);
      }
    }
  }

  /* ---------------- the records ---------------- */

  const codexIds = new Set<string>();
  for (const entry of state.codex) {
    if (codexIds.has(entry.id)) add('codex', `two entries share the id ${entry.id}`);
    codexIds.add(entry.id);
  }
  if (state.codexSets.length > 0) {
    const setIds = new Set(state.codexSets.map((set) => set.id));
    for (const entry of state.codex) {
      if (!setIds.has(entry.setId)) add('codex', `the entry ${entry.id} belongs to no set`);
    }
  }

  if (state.history.length > WORLD_HISTORY_LIMIT) {
    add('history', `the world keeps ${state.history.length} digests of ${WORLD_HISTORY_LIMIT}`);
  }
  const historyDates = new Set<string>();
  for (const digest of state.history) {
    if (historyDates.has(digest.date)) add('history', `two digests share the date ${digest.date}`);
    historyDates.add(digest.date);
  }

  if (state.signals.length > SIGNAL_LOG_LIMIT) {
    add('signal', `the world keeps ${state.signals.length} signals of ${SIGNAL_LOG_LIMIT}`);
  }

  if (state.missedTally) {
    if (state.missedTally.xpLost < 0 || state.missedTally.goldLost < 0) {
      add('missed', 'the missed days cost a negative amount');
    }
    const dates = new Set<string>();
    for (const date of state.missedTally.dates) {
      if (!isDateKey(date)) add('missed', `the missed day ${date} is not a date`);
      if (dates.has(date)) add('missed', `the missed day ${date} is counted twice`);
      dates.add(date);
    }
  }

  /* ---------------- the user ---------------- */

  if (!MODES.includes(state.profile.mode)) add('profile', `the mode is ${String(state.profile.mode)}`);
  if (!PERSONAS.includes(state.profile.persona)) {
    add('profile', `the persona is ${String(state.profile.persona)}`);
  }
  if (!PHASES.includes(state.profile.worldPhase)) {
    add('profile', `the phase is ${String(state.profile.worldPhase)}`);
  }
  if (
    typeof state.profile.createdAt !== 'string' ||
    state.profile.createdAt === '' ||
    Number.isNaN(Date.parse(state.profile.createdAt))
  ) {
    add('profile', `the profile was created on ${String(state.profile.createdAt)}`);
  }

  if (!isClock(state.settings.wakeTime)) add('settings', `the morning is ${state.settings.wakeTime}`);
  if (!isClock(state.settings.completeDayTime)) {
    add('settings', `the close is ${state.settings.completeDayTime}`);
  }
  if (!isClock(state.settings.autoRunTime)) add('settings', `the worker runs at ${state.settings.autoRunTime}`);
  if (state.settings.revealPlanAt !== 'morning' && state.settings.revealPlanAt !== 'close') {
    add('settings', `the reveal is ${String(state.settings.revealPlanAt)}`);
  }
  if (state.settings.planLengthDays !== 1 && state.settings.planLengthDays !== 2) {
    add('settings', `the plan is ${String(state.settings.planLengthDays)} days long`);
  }
  if (state.settings.override !== undefined && !OVERRIDES.includes(state.settings.override)) {
    add('override', `the override is ${String(state.settings.override)}`);
  }

  if (state.boost) {
    if (
      typeof state.boost.multiplier !== 'number' ||
      !Number.isFinite(state.boost.multiplier) ||
      state.boost.multiplier < 1 ||
      state.boost.multiplier > 1.5
    ) {
      add('boost', `the boost multiplies by ${String(state.boost.multiplier)}`);
    }
    if (typeof state.boost.until !== 'number' || !Number.isFinite(state.boost.until)) {
      add('boost', `the boost ends at ${String(state.boost.until)}`);
    }
  }

  return out;
}

/** Is the world sound? The short answer to the same question. */
export function isWorldConsistent(state: WorldState): boolean {
  return worldViolations(state).length === 0;
}

/**
 * Fix what can be fixed without guessing.
 *
 * A world read from the disk may be half a write, an older build's shape,
 * or a file somebody edited by hand. The repairs here are the ones that
 * cannot lose anything: a number that is negative becomes zero, a record
 * that is keyed wrongly is keyed right, a card that is queued twice is
 * queued once.
 *
 * What cannot be repaired without guessing is not touched: two days open
 * at once is reported, not silently settled, because only the user knows
 * which of the two days was the real one.
 */
export function repairWorld(state: WorldState, now: number = Date.now()): WorldState {
  let next = state;

  /* The purse. */
  const economy = { ...next.economy };
  for (const key of [
    'xp',
    'gold',
    'keys',
    'shards',
    'bankedXp',
    'bankedGold',
    'weekXpLost',
    'weekGoldLost',
    'pityCount',
    'streakShields',
    'streak',
  ] as const) {
    const value = economy[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) economy[key] = 0;
  }
  economy.level = Number.isInteger(economy.level) && economy.level >= 1 ? economy.level : 1;
  economy.level = levelForXp(economy.xp);
  economy.bankedXp = bankedXpFor(economy.xp);
  economy.bankedGold = economy.gold;
  if (rankIndex(economy.rank) > rankIndex(rankForLevel(economy.level))) {
    economy.rank = rankForLevel(economy.level);
  }
  if (economy.weekKey !== '' && !/^\d{4}-W\d{2}$/.test(economy.weekKey)) economy.weekKey = '';
  next = { ...next, economy };

  /* The days. */
  const days: WorldState['days'] = {};
  for (const [date, day] of Object.entries(next.days)) {
    if (!isDateKey(date)) continue;
    const repaired: WorldState['days'][string] = { ...day, date };
    if (repaired.state === 'closed' && typeof repaired.closedAt !== 'number') {
      repaired.closedAt = repaired.openedAt ?? now;
    }
    if (repaired.state === 'active' && typeof repaired.openedAt !== 'number') {
      repaired.openedAt = now;
    }
    if (repaired.state === 'missed') repaired.openedAt = undefined;
    days[date] = repaired;
  }
  next = { ...next, days };

  /* The quests. */
  const questRuntimes: WorldState['questRuntimes'] = {};
  for (const runtime of Object.values(next.questRuntimes)) {
    if (typeof runtime.questId !== 'string' || runtime.questId === '') continue;
    if (!QUEST_STATES.includes(runtime.state)) continue;
    if (questRuntimes[runtime.questId]) continue;
    const repaired = {
      ...runtime,
      pausedMinutes:
        typeof runtime.pausedMinutes === 'number' && runtime.pausedMinutes >= 0
          ? runtime.pausedMinutes
          : 0,
      declines: (runtime.declines ?? 0) >= 0 ? runtime.declines : 0,
    };
    questRuntimes[runtime.questId] = repaired;
  }
  next = { ...next, questRuntimes };

  /* The chains. */
  const dungeonRuntimes: WorldState['dungeonRuntimes'] = {};
  for (const runtime of Object.values(next.dungeonRuntimes)) {
    if (typeof runtime.dungeonId !== 'string' || runtime.dungeonId === '') continue;
    if (!DUNGEON_STATES.includes(runtime.state)) continue;
    if (dungeonRuntimes[runtime.dungeonId]) continue;
    dungeonRuntimes[runtime.dungeonId] = {
      ...runtime,
      currentFloorIndex:
        Number.isInteger(runtime.currentFloorIndex) && runtime.currentFloorIndex >= 0
          ? runtime.currentFloorIndex
          : 0,
    };
  }
  next = { ...next, dungeonRuntimes };

  /* The book. */
  const plans: WorldState['plans'] = {};
  for (const [date, plan] of Object.entries(next.plans)) {
    if (!isDateKey(date)) continue;
    plans[date] = { ...plan, date };
  }
  next = { ...next, plans };
  if (next.activePlanDate && !next.plans[next.activePlanDate]) {
    next = { ...next, activePlanDate: undefined };
  }

  /* The interrupts. */
  const interrupts: WorldState['interrupts'] = [];
  const interruptIds = new Set<string>();
  for (const interrupt of next.interrupts) {
    if (typeof interrupt.id !== 'string' || interrupt.id === '') continue;
    if (!INTERRUPT_STATES.includes(interrupt.state)) continue;
    if (interruptIds.has(interrupt.id)) continue;
    interruptIds.add(interrupt.id);
    interrupts.push({ ...interrupt });
  }
  next = { ...next, interrupts };

  /* The cards. */
  const questionQueue: string[] = [];
  for (const id of next.questionQueue) {
    if (questionQueue.includes(id)) continue;
    if (next.questionSkips.includes(id)) continue;
    questionQueue.push(id);
  }
  const questionAnswers: WorldState['questionAnswers'] = [];
  const answered = new Set<string>();
  for (const answer of next.questionAnswers) {
    if (answered.has(answer.cardId)) continue;
    answered.add(answer.cardId);
    questionAnswers.push(answer);
  }
  const questionSkips = [...new Set(next.questionSkips)];
  next = { ...next, questionQueue, questionAnswers, questionSkips };

  /* The ledger. */
  if (next.budget) {
    const used = { ...next.budget.used };
    for (const kind of ['nudges', 'interrupts', 'questions', 'midDayWakes'] as const) {
      const spent = used[kind];
      if (typeof spent !== 'number' || !Number.isFinite(spent) || spent < 0) {
        used[kind] = 0;
      } else if (spent > DAY_BUDGET_LIMITS[kind]) {
        used[kind] = DAY_BUDGET_LIMITS[kind];
      }
    }
    next = {
      ...next,
      budget: {
        ...next.budget,
        used,
        date: isDateKey(next.budget.date) ? next.budget.date : dateKey(new Date(now)),
      },
    };
  }

  /* The records. */
  const codex: WorldState['codex'] = [];
  const codexIds = new Set<string>();
  for (const entry of next.codex) {
    if (codexIds.has(entry.id)) continue;
    codexIds.add(entry.id);
    codex.push(entry);
  }
  const history: WorldState['history'] = [];
  const historyDates = new Set<string>();
  for (const digest of next.history) {
    if (historyDates.has(digest.date)) continue;
    historyDates.add(digest.date);
    history.push(digest);
  }
  next = {
    ...next,
    codex,
    history: history.slice(-WORLD_HISTORY_LIMIT),
    signals: next.signals.slice(-SIGNAL_LOG_LIMIT),
  };

  return next;
}
