/**
 * THE SYSTEM — the plan validator.
 *
 * Source of truth: docs/plan.md 6.3 step 7 ("Code checks the plan against
 * schema, budgets, bounds and safety. A local similarity check rejects
 * quests that are too close to recent ones. Failures are bounced back with
 * specific errors for a limited number of retries."), 8 (safety floor),
 * 9 (economy ceilings), 10.5 (prediction calibration) and 13 (frozen rules).
 *
 * The validator is pure: it never mutates and never performs IO.
 */

import {
  DAILY_REWARD_MULTIPLIER,
  INTERRUPT_RULES,
  MARKET_BOUNDS,
  MODE_RULES,
  PLAN_LIMITS,
  PRICE_BOUNDS,
  REWARD_CEILINGS,
  SAFETY_FLOOR,
  STAKE_CEILINGS,
  TIMER_BOUNDS,
  totalQuestMinutes,
} from './budgets';
import { PlanSchema, ID_PATTERN, MAX_ID_LENGTH } from './planSchema';
import { applyCopyRules } from './copy';
import { flattenLine, sanitizeValue } from './sanitize';
import { effortCapMinutes } from './overrides';
import { boundedId } from './planIds';
import { rankIndex } from './economy';
import { isClock, isDateKey } from './timers';
import { effectCanActOn } from './types';
import type {
  ContingencyCondition,
  IntensityMode,
  MarketStockItem,
  PersonaId,
  Plan,
  Quest,
  QuestReward,
  Rank,
  UserOverride,
  ValidationIssue,
  ValidationResult,
} from './types';

export interface ValidationContext {
  mode: IntensityMode;
  /** Titles and objectives of recently issued quests, used for anti-repetition. */
  recentQuestTexts?: string[];
  /**
   * plan.md 17 — "Every quest and dungeon is embedded, and code rejects a
   * new one that is too close to recent ones."
   *
   * The dungeons that ran recently, by name and theme.
   */
  recentDungeons?: Array<{ name: string; theme?: string }>;
  /**
   * The dungeons the other days of the same plan carry.
   *
   * A two-day plan is written in one call, so the second day is written
   * against the first one.
   */
  writtenDungeons?: Array<{ name: string; theme?: string }>;
  /** Recently used reply lines. */
  recentReplyTexts?: string[];
  /** The user has reported an injury or pain. */
  injuryReported?: boolean;
  /** Consecutive days already spent without a rest, recovery or catch-up day. */
  consecutiveNonRestDays?: number;
  /** Which signals the user has agreed to share. */
  sharedUsage?: boolean;
  sharedHealth?: boolean;
  /**
   * The override the user set for the day being written.
   *
   * It moves the effort ceiling: a day written while the user is sick is a
   * lighter day, and code holds the line even when the model ignores it.
   */
  override?: UserOverride;
  /**
   * The rank the user holds today.
   *
   * plan.md 7.2 — "Dungeon rank scales with the user's level". The letter
   * beside the dungeon's name is on the screen, so it has to mean something:
   * a dungeon far above the user's rank is a dungeon the user cannot walk.
   */
  userRank?: Rank;
  /**
   * The persona the plan is written in.
   *
   * design.md 16.10 — the default System voice takes no exclamation marks,
   * and the other personas may use them. The copy rules cannot know whose
   * voice they are judging without it.
   */
  persona?: PersonaId;
  /** Maximum allowed similarity against recent quests. */
  maxSimilarity?: number;
}

const DEFAULT_MAX_SIMILARITY = 0.72;

/**
 * How many copy notes reach the model.
 *
 * The notes travel with the world and are read by the next night. A plan
 * with twenty broken strings would bury the one that matters in a list of
 * the same complaint, so the rest are counted instead of listed.
 */
const COPY_NOTE_LIMIT = 6;

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'on', 'for', 'with', 'your', 'you', 'do',
  'is', 'it', 'at', 'by', 'from', 'as', 'be', 'this', 'that', 'then', 'after', 'before', 'over',
]);

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0 && !STOP_WORDS.has(word))
    .join(' ');
}

/** Local similarity: token Jaccard. Cheap, offline, no model needed. */
export function jaccardSimilarity(a: string, b: string): number {
  const setA = new Set(normalizeText(a).split(' ').filter(Boolean));
  const setB = new Set(normalizeText(b).split(' ').filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) if (setB.has(token)) intersection += 1;
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

const isValidClock = (value: string): boolean => isClock(value);

/**
 * The clock inside a condition, if it has one.
 *
 * Code reads these clocks when the day runs. A condition with a broken
 * clock never holds, and the event it belongs to never fires. The plan
 * needs to be told.
 */
function conditionClockIssue(
  condition: Plan['contingencies'][number]['condition'] | undefined,
): string | undefined {
  if (!condition) return undefined;
  switch (condition.type) {
    case 'time-after':
    case 'time-before':
      return isValidClock(condition.time) ? undefined : 'Condition times must be HH:mm';
    case 'all-quests-done-by':
      return isValidClock(condition.time) ? undefined : 'Condition times must be HH:mm';
    case 'scroll-minutes-after':
    case 'idle-minutes-after':
      return isValidClock(condition.after) ? undefined : 'Condition times must be HH:mm';
    case 'completion-count':
      return isValidClock(condition.before) ? undefined : 'Condition times must be HH:mm';
    default:
      return undefined;
  }
}

/**
 * The number a condition counts on, if it counts on one.
 *
 * A count of zero or less is a condition that is already true: "after 0
 * minutes of scrolling" and "after a streak of -5 days" hold from the first
 * tick. A rule that is true from the start is a rule that fires at once, and
 * the plan meant something else.
 */
function conditionCount(condition: ContingencyCondition): number | undefined {
  switch (condition.type) {
    case 'scroll-minutes-after':
    case 'idle-minutes-after':
      return condition.minutes;
    case 'completion-count':
      return condition.count;
    case 'streak-at-least':
      return condition.days;
    default:
      return undefined;
  }
}

/**
 * Every way a condition can be a condition that never fires.
 *
 * The clock has to be a clock, the count has to be a count, and a rule that
 * waits for a quest the plan does not have waits forever. All three are
 * checked in one place, because the same conditions drive the contingency
 * rules, the wake triggers, the sealed events and the entry condition of a
 * dungeon.
 */
function conditionIssues(
  condition: ContingencyCondition | undefined,
  path: string,
  questIds: ReadonlySet<string>,
  issues: ValidationIssue[],
): void {
  if (!condition) return;
  const clockIssue = conditionClockIssue(condition);
  if (clockIssue) {
    issues.push({ path, message: clockIssue, severity: 'error' });
  }
  const count = conditionCount(condition);
  if (count !== undefined && count < 1) {
    issues.push({
      path,
      message: 'A condition needs a count of at least one',
      severity: 'error',
    });
  }
  if (condition.type === 'quest-completed' && !questIds.has(condition.questId)) {
    issues.push({
      path,
      message: 'The condition waits for a quest this plan does not have',
      severity: 'error',
    });
  }
}

function sumRewards(rewards: QuestReward[]): QuestReward {
  return rewards.reduce(
    (acc, reward) => ({
      xp: acc.xp + reward.xp,
      gold: acc.gold + reward.gold,
      keys: acc.keys + reward.keys,
    }),
    { xp: 0, gold: 0, keys: 0 },
  );
}

function questText(quest: Quest): string {
  return `${quest.title} ${quest.objective} ${quest.needTag}`;
}

/** The dungeon as the anti-repetition sees it: its name and its theme. */
function dungeonText(dungeon: Plan['dungeons'][number]): string {
  return `${dungeon.name} ${dungeon.theme}`;
}

function allQuests(plan: Plan): Quest[] {
  return [...plan.dungeons.flatMap((d) => d.floors), ...plan.quests];
}

/**
 * The quests carried by sealed events.
 *
 * A sealed quest is a quest like any other once its event fires: it is
 * accepted, run, completed and paid.
 */
function sealedQuests(plan: Plan): Quest[] {
  return plan.sealed.flatMap((event) => (event.quest ? [event.quest] : []));
}

/**
 * Every quest the plan carries, with the path its issues are reported under.
 *
 * A sealed quest is a quest like any other once its event fires: it is run,
 * paid, timed and bounded. The rules that hold the visible quests have to
 * hold these too, or a hidden quest is the one place where the safety floor,
 * the effort cap and the anti-repetition never reach.
 */
function carriedQuests(plan: Plan): Array<{
  quest: Quest;
  path: string;
  kind: 'visible' | 'hidden' | 'interrupt';
}> {
  return [
    ...allQuests(plan).map((quest) => ({
      quest,
      path: `quests.${quest.id}`,
      kind: 'visible' as const,
    })),
    ...plan.sealed.flatMap((event) =>
      event.quest
        ? [
            {
              quest: event.quest,
              path: `sealed.${event.id}.quest`,
              kind: event.kind === 'interrupt' ? ('interrupt' as const) : ('hidden' as const),
            },
          ]
        : [],
    ),
  ];
}

/**
 * Every id in the plan is a key in a table the engine keeps.
 *
 * The quest runtimes are keyed by quest id, the question queue by card id,
 * the fired rules by rule id, the spent triggers by trigger id and the shelf
 * by item id. Two entries with the same id in one table are one entry: the
 * second is swallowed, the work it carries never reaches the user, and the
 * day quietly loses a piece of itself.
 *
 * The tables are separate, so the same id in two of them is not a collision.
 * A quest and a card may both be called "one" without the engine confusing
 * them.
 */
function duplicateIdIssues(
  entries: Array<{ id: string; path: string; label: string }>,
  issues: ValidationIssue[],
): void {
  const seen = new Set<string>();
  for (const entry of entries) {
    if (seen.has(entry.id)) {
      issues.push({
        path: `${entry.path}.id`,
        message: `Two ${entry.label} share the id ${entry.id}`,
        severity: 'error',
      });
    }
    seen.add(entry.id);
  }
}

/**
 * The bounds of one question card.
 *
 * A choice card with no options and a slider with no bounds open a sheet
 * that cannot be answered. The card is refused here, whether it sits in the
 * plan's own cards or inside a sealed event.
 */
function questionCardIssues(
  card: Plan['questionCards'][number],
  path: string,
  issues: ValidationIssue[],
): void {
  if (card.type === 'single-choice' || card.type === 'multi-select' || card.type === 'ranking') {
    if (!card.options || card.options.length < 2) {
      issues.push({
        path: `${path}.options`,
        message: 'Choice and ranking cards need at least two options',
        severity: 'error',
      });
    } else if (card.options.length > PLAN_LIMITS.maxQuestionOptions) {
      // A warning, not a rejection. The card still works — the sheet
      // scrolls — but a card with a list of answers under it is not a
      // question, and the log should say so.
      issues.push({
        path: `${path}.options`,
        message: `A card offers ${card.options.length} answers; ${PLAN_LIMITS.maxQuestionOptions} is the shape of a question`,
        severity: 'warning',
      });
    }
  }
  if (card.type === 'slider') {
    if (card.min === undefined || card.max === undefined || card.max <= card.min) {
      issues.push({
        path,
        message: 'A slider needs a min below its max',
        severity: 'error',
      });
    }
  }
}

/**
 * The economy bounds of one quest.
 *
 * A quest carries these whether the user can see it from the start or it is
 * sealed behind an event that fires later. The reward and the stake of a
 * sealed quest are paid and lost the same way, so they carry the same
 * ceilings.
 *
 * plan.md 6.3 — code checks the plan against budgets and bounds. plan.md
 * 8 — "Every quest from every persona still has ... stakes and a reward
 * inside the ceilings."
 */
function questEconomyIssues(
  quest: Quest,
  path: string,
  mode: IntensityMode,
  issues: ValidationIssue[],
): void {
  const ceilings = REWARD_CEILINGS[mode];
  const stakeCeilings = STAKE_CEILINGS[mode];
  if (quest.reward.xp > ceilings.xp || quest.reward.gold > ceilings.gold || quest.reward.keys > ceilings.keys) {
    issues.push({
      path: `${path}.reward`,
      message: `Reward exceeds the ${mode} ceiling (xp ${ceilings.xp}, gold ${ceilings.gold}, keys ${ceilings.keys})`,
      severity: 'error',
    });
  }
  if (!quest.stakes) return;
  if (
    quest.stakes.xp > stakeCeilings.xp ||
    quest.stakes.gold > stakeCeilings.gold ||
    quest.stakes.keys > stakeCeilings.keys
  ) {
    issues.push({
      path: `${path}.stakes`,
      message: `Stakes exceed the ${mode} ceiling (xp ${stakeCeilings.xp}, gold ${stakeCeilings.gold}, keys ${stakeCeilings.keys})`,
      severity: 'error',
    });
  }
  if (quest.stakes.rankStep && mode === 'standard') {
    issues.push({
      path: `${path}.stakes.rankStep`,
      message: 'Standard mode never drops a rank',
      severity: 'error',
    });
  }
}

function containsAny(text: string, phrases: readonly string[]): string | undefined {
  const lower = text.toLowerCase();
  return phrases.find((phrase) => lower.includes(phrase));
}

/** The effect the code can deliver has to match the item the AI wrote. */
function marketEffectMatchesType(item: MarketStockItem): boolean {
  switch (item.type) {
    case 'streak-shield':
      return item.effect === undefined || item.effect.type === 'shield-missed-day';
    case 'quest-reroll':
      return item.effect?.type === 'reroll-quest';
    case 'rest-day-pass':
      return item.effect?.type === 'rest-day';
    case 'xp-boost':
      return item.effect?.type === 'xp-boost';
    case 'cooldown-lift':
      return item.effect?.type === 'lift-cooldown';
    case 'shard-exchange':
      return item.effect === undefined;
    case 'access-unlock':
      return item.effect?.type === 'unlock-dungeon';
    default:
      return false;
  }
}

/**
 * An issue the app can show and the model can read.
 *
 * The path names the place in the plan and the message says what is wrong.
 * Both are written into the next prompt as a list, so neither may carry a
 * line break: a path that breaks is two list items, and a message that
 * breaks can open a section of the prompt the model was never given. The
 * path is also where a model's own text can end up — a key it wrote, a
 * phrase the safety floor caught — so it is put on one line here, once.
 */
function cleanIssue(issue: ValidationIssue): ValidationIssue {
  return {
    path: flattenLine(issue.path, 160),
    message: flattenLine(issue.message, 240),
    severity: issue.severity,
  };
}

/**
 * Is this a name the engine can use as a key?
 *
 * The ids the model writes are held to the rule in the schema. The reply
 * lines are keyed by the id of the quest they belong to, and a key is a name
 * in the same way — it goes into a path, into a table and into the prompt.
 */
function isUsableId(value: string): boolean {
  return value.length > 0 && value.length <= MAX_ID_LENGTH && ID_PATTERN.test(value);
}

/**
 * Validate a plan. Errors reject the plan; warnings are recorded and shown
 * to the planner but do not block the day.
 */
export function validatePlan(input: unknown, context: ValidationContext): ValidationResult {
  const issues: ValidationIssue[] = [];

  /**
   * The answer is text the app has not looked at yet.
   *
   * A line break in a quest title becomes a second line in the user's
   * identity file, and a zero-width mark in a reply line is read by the
   * planner and never by the user. So every string is put back into one
   * clean line before the schema sees it, and the schema's own bounds then
   * hold on the text the user will read.
   *
   * The keys are left alone: a key that is not a usable name is caught by
   * the rules below, which can say which key it was.
   */
  const cleaned = sanitizeValue(input);
  const parsed = PlanSchema.safeParse(cleaned.value);

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      issues.push(
        cleanIssue({
          path: issue.path.join('.') || 'plan',
          message: issue.message,
          severity: 'error',
        }),
      );
    }
    return { ok: false, issues };
  }

  let plan: Plan = { ...(parsed.data as Omit<Plan, 'state'>), state: 'validated' };

  if (cleaned.changed > 0) {
    issues.push({
      path: 'text',
      message: `${cleaned.changed} strings carried characters the app cannot show and were put back into one line`,
      severity: 'warning',
    });
  }

  /* ---------------- copy rules ---------------- */

  /**
   * design.md 16 — the house style.
   *
   * The copy is put back into the style rather than refused: a shouted
   * word and an exclamation mark in the System's voice are fixed, and the
   * note tells the next night what the model wrote. The day is not worth
   * throwing away over a full stop.
   *
   * The rules run first, so every check below judges the copy the user
   * will actually read.
   *
   * The notes are capped. A plan with twenty bad strings would otherwise
   * bury the notes that matter in a list of the same complaint.
   */
  const copy = applyCopyRules(plan, context.persona ?? 'system');
  plan = copy.plan;
  const copyNotes = copy.issues.slice(0, COPY_NOTE_LIMIT);
  for (const issue of copyNotes) {
    issues.push({
      path: `copy.${issue.path}`,
      message: issue.message,
      severity: 'warning',
    });
  }
  if (copy.issues.length > copyNotes.length) {
    issues.push({
      path: 'copy',
      message: `${copy.issues.length - copyNotes.length} more strings broke the copy rules`,
      severity: 'warning',
    });
  }

  const mode = context.mode;
  const ceilings = REWARD_CEILINGS[mode];
  const quests = allQuests(plan);
  const sealed = sealedQuests(plan);
  // Every quest the day carries, visible or sealed. The loops below work on
  // this list, so a rule cannot be written for the visible quests and
  // quietly skipped by the sealed ones.
  const carried = carriedQuests(plan);

  /* ---------------- identity ---------------- */

  /**
   * Every id is a key in a table the engine keeps.
   *
   * The quest runtimes are keyed by quest id, so the visible quests and the
   * sealed ones share one table: a hidden quest that takes the id of a floor
   * overwrites that floor, and the floor the user was about to walk is gone.
   * The same holds for the cards in the queue, the rules that fired, the
   * triggers that were spent and the items on the shelf.
   */
  const questIdOwners = new Map<string, string>();
  for (const quest of quests) {
    if (questIdOwners.has(quest.id)) {
      issues.push({ path: `quests.${quest.id}.id`, message: 'Duplicate quest id', severity: 'error' });
      continue;
    }
    questIdOwners.set(quest.id, `quests.${quest.id}`);
  }
  const visibleQuestIds = new Set(questIdOwners.keys());
  const sealedQuestIds = new Set<string>();
  for (const event of plan.sealed) {
    if (!event.quest) continue;
    const path = `sealed.${event.id}.quest`;
    if (visibleQuestIds.has(event.quest.id)) {
      issues.push({
        path: `${path}.id`,
        message: 'A sealed quest cannot share its id with a quest of the day',
        severity: 'error',
      });
      continue;
    }
    if (sealedQuestIds.has(event.quest.id)) {
      issues.push({
        path: `${path}.id`,
        message: `Two sealed quests share the id ${event.quest.id}`,
        severity: 'error',
      });
      continue;
    }
    sealedQuestIds.add(event.quest.id);
  }
  /**
   * Every quest the plan names, visible or sealed.
   *
   * A condition that waits for a quest outside this set waits for a quest
   * that does not exist, and the rule it belongs to never fires.
   */
  const planQuestIds = new Set([...visibleQuestIds, ...sealedQuestIds]);

  duplicateIdIssues(
    plan.dungeons.map((dungeon) => ({
      id: dungeon.id,
      path: `dungeons.${dungeon.id}`,
      label: 'dungeons',
    })),
    issues,
  );
  duplicateIdIssues(
    plan.sealed.map((event) => ({ id: event.id, path: `sealed.${event.id}`, label: 'sealed events' })),
    issues,
  );
  duplicateIdIssues(
    [
      ...plan.questionCards.map((card) => ({
        id: card.id,
        path: `questionCards.${card.id}`,
        label: 'question cards',
      })),
      ...plan.sealed.flatMap((event) =>
        event.question
          ? [
              {
                id: event.question.id,
                path: `sealed.${event.id}.question`,
                label: 'question cards',
              },
            ]
          : [],
      ),
    ],
    issues,
  );
  duplicateIdIssues(
    plan.contingencies.map((rule) => ({
      id: rule.id,
      path: `contingencies.${rule.id}`,
      label: 'contingency rules',
    })),
    issues,
  );
  duplicateIdIssues(
    plan.wakeTriggers.map((trigger) => ({
      id: trigger.id,
      path: `wakeTriggers.${trigger.id}`,
      label: 'wake triggers',
    })),
    issues,
  );
  duplicateIdIssues(
    plan.marketStock.map((item) => ({
      id: item.id,
      path: `marketStock.${item.id}`,
      label: 'market items',
    })),
    issues,
  );

  /* ---------------- the day itself ---------------- */

  // The plan book is keyed by date, so a key that is not a date is a plan
  // the world can never find again.
  if (!isDateKey(plan.date)) {
    issues.push({
      path: 'date',
      message: 'The day is not a date that exists',
      severity: 'error',
    });
  }

  /* ---------------- decision note ---------------- */

  // plan.md 6.3 step 8 — "a short note on why it planned what it planned".
  // The note goes into the decision log, so a plan without one leaves the
  // log with a hole in it. It is a warning, not a rejection: the day is
  // still a good day without it.
  if (!plan.decision || plan.decision.trim().length === 0) {
    issues.push({
      path: 'decision',
      message: 'The plan carries no reason for what it planned',
      severity: 'warning',
    });
  } else if (plan.decision.length > 400) {
    issues.push({
      path: 'decision',
      message: 'The decision line is too long. It is one sentence',
      severity: 'warning',
    });
  }

  /* ---------------- dungeon shape ---------------- */

  if (plan.dungeons.length > PLAN_LIMITS.maxActiveDungeons) {
    issues.push({
      path: 'dungeons',
      message: `At most ${PLAN_LIMITS.maxActiveDungeons} active dungeon per day`,
      severity: 'error',
    });
  }

  /* ---------------- wake triggers ---------------- */

  // plan.md 6.4 — a mid-day wake is the exception, not the loop. A trigger
  // that is always true would rewrite the day the moment it goes live.
  for (const trigger of plan.wakeTriggers) {
    if (!trigger.condition) {
      issues.push({
        path: `wakeTriggers.${trigger.id}.condition`,
        message: 'A wake trigger needs a condition that can wait for its moment',
        severity: 'error',
      });
      continue;
    }
    if (trigger.condition.type === 'always') {
      issues.push({
        path: `wakeTriggers.${trigger.id}.condition`,
        message: 'A wake trigger cannot be always true. It would rewrite the day at once',
        severity: 'error',
      });
    }
    // The condition is read when the day runs. A condition that can never
    // hold, or that holds from the first tick, is a trigger that misfires.
    conditionIssues(trigger.condition, `wakeTriggers.${trigger.id}.condition`, planQuestIds, issues);
  }

  /* ---------------- dungeon shape ---------------- */

  for (const dungeon of plan.dungeons) {
    if (dungeon.floors.length < PLAN_LIMITS.minFloors || dungeon.floors.length > PLAN_LIMITS.maxFloors) {
      issues.push({
        path: `dungeons.${dungeon.id}.floors`,
        message: `A dungeon has ${PLAN_LIMITS.minFloors} to ${PLAN_LIMITS.maxFloors} floors`,
        severity: 'error',
      });
    }
    const bossFlags = dungeon.floors.map((floor) => floor.isBoss === true);
    if (bossFlags.some(Boolean)) {
      const bossIndex = bossFlags.indexOf(true);
      if (bossIndex !== dungeon.floors.length - 1) {
        issues.push({
          path: `dungeons.${dungeon.id}.floors`,
          message: 'The boss floor must be the last floor',
          severity: 'error',
        });
      }
    }
    if (!isValidClock(dungeon.window.start) || !isValidClock(dungeon.window.end)) {
      issues.push({
        path: `dungeons.${dungeon.id}.window`,
        message: 'Window times must be HH:mm',
        severity: 'error',
      });
    } else if (dungeon.window.start === dungeon.window.end) {
      // A window that opens and shuts at the same minute is a window that
      // never opens. A window that wraps past midnight is a night window,
      // and the engine reads it as one.
      issues.push({
        path: `dungeons.${dungeon.id}.window`,
        message: 'The window cannot be empty',
        severity: 'error',
      });
    }

    /**
     * The dungeon has to be a dungeon.
     *
     * A floor belongs to the dungeon that holds it. A floor with no floor
     * of its own is a quest that sits in the list but never moves the
     * dungeon on, and a floor that points at another dungeon moves that
     * one instead. Either way the dungeon cannot be walked, and the screen
     * shows floors that lead nowhere.
     */
    for (const floor of dungeon.floors) {
      if (floor.floorId !== dungeon.id) {
        issues.push({
          path: `dungeons.${dungeon.id}.floors.${floor.id}.floorId`,
          message: 'A floor belongs to the dungeon that holds it',
          severity: 'error',
        });
      }
    }

    /**
     * The window has to cover the dungeon it holds.
     *
     * A floor that is due at 21:00 cannot live in a dungeon that shuts at
     * noon: the dungeon would close before the boss floor could be walked.
     * The window is the outer gate and the deadline is the inner one, and
     * the inner one has to fit inside the outer one.
     */
    for (const floor of dungeon.floors) {
      const deadline = floor.timer.deadline;
      if (!deadline || !isValidClock(deadline)) continue;
      if (!isValidClock(dungeon.window.end)) continue;
      // A window that wraps past midnight holds every deadline of the day.
      if (dungeon.window.start < dungeon.window.end && deadline > dungeon.window.end) {
        issues.push({
          path: `dungeons.${dungeon.id}.window`,
          message: `The dungeon shuts at ${dungeon.window.end}, before the floor due at ${deadline}`,
          severity: 'error',
        });
      }
    }

    /**
     * The dungeon's own reward.
     *
     * The reward is paid when the dungeon is cleared, so it is a real payout
     * and it sits inside the same ceiling as a quest's reward. It is also
     * part of what the day pays, and the daily budget counts it.
     */
    if (
      dungeon.reward.xp > ceilings.xp ||
      dungeon.reward.gold > ceilings.gold ||
      dungeon.reward.keys > ceilings.keys
    ) {
      issues.push({
        path: `dungeons.${dungeon.id}.reward`,
        message: `The dungeon's reward exceeds the ${mode} ceiling (xp ${ceilings.xp}, gold ${ceilings.gold}, keys ${ceilings.keys})`,
        severity: 'error',
      });
    }

    /**
     * plan.md 7.2 — the rank of the dungeon follows the rank of the user.
     *
     * The letter sits beside the dungeon's name on the screen, so it is a
     * claim about the user. A dungeon two ranks above the user's own is a
     * dungeon the user has not earned the way into yet, and one rank above
     * is a stretch worth walking.
     */
    if (context.userRank !== undefined) {
      const distance = rankIndex(dungeon.rank) - rankIndex(context.userRank);
      if (distance > 1) {
        issues.push({
          path: `dungeons.${dungeon.id}.rank`,
          message: `The dungeon is ranked ${dungeon.rank} and the user is ${context.userRank}. A dungeon may be one rank above the user's own`,
          severity: 'error',
        });
      }
    }

    /**
     * The entry condition of the dungeon.
     *
     * It is the same condition vocabulary the rest of the plan uses, and it
     * is read by code: the dungeon stays locked until it holds. A condition
     * that can never hold is a dungeon that never opens.
     *
     * A condition that waits for a floor of the dungeon itself is a dungeon
     * waiting for its own door: the floor cannot be taken on, and the floor
     * cannot be cleared.
     */
    conditionIssues(
      dungeon.entryCondition,
      `dungeons.${dungeon.id}.entryCondition`,
      planQuestIds,
      issues,
    );
    const entryCondition = dungeon.entryCondition;
    if (
      entryCondition?.type === 'quest-completed' &&
      dungeon.floors.some((floor) => floor.id === entryCondition.questId)
    ) {
      issues.push({
        path: `dungeons.${dungeon.id}.entryCondition`,
        message: 'The dungeon cannot wait for a floor of its own dungeon',
        severity: 'error',
      });
    }
  }

  /**
   * A quest outside a dungeon is outside a dungeon.
   *
   * The floor id is what ties a quest to a dungeon. A standalone quest that
   * carries one is a floor that is not in any list: the screen shows it
   * apart from the dungeon and the dungeon never counts it.
   */
  for (const quest of plan.quests) {
    if (quest.floorId !== undefined) {
      issues.push({
        path: `quests.${quest.id}.floorId`,
        message: 'A quest outside a dungeon carries no floor',
        severity: 'error',
      });
    }
  }

  /**
   * A sealed quest is not a floor.
   *
   * A hidden quest joins the day when its event fires and an interrupt
   * arrives out of turn. Neither is a floor of the dungeon, and a floor id on
   * one of them moves the dungeon on when it is accepted — the dungeon would
   * open for a quest that was never part of it.
   */
  for (const event of plan.sealed) {
    if (event.quest?.floorId !== undefined) {
      issues.push({
        path: `sealed.${event.id}.quest.floorId`,
        message: 'A sealed quest carries no floor',
        severity: 'error',
      });
    }
  }

  /* ---------------- per-quest bounds ---------------- */

  for (const { quest, path, kind } of carried) {
    if (kind === 'interrupt') {
      // Interrupts are small and immediate. Their own bound is tighter than
      // a quest's: three minutes of squats, not three hours of them.
      if (quest.timer.minutes > INTERRUPT_RULES.maxQuestMinutes) {
        issues.push({
          path: `${path}.timer.minutes`,
          message: `Interrupts are small: at most ${INTERRUPT_RULES.maxQuestMinutes} minutes`,
          severity: 'error',
        });
      }
      if (quest.target.value > INTERRUPT_RULES.maxQuestTargetValue) {
        issues.push({
          path: `${path}.target.value`,
          message: `Interrupts are small: at most ${INTERRUPT_RULES.maxQuestTargetValue} repetitions`,
          severity: 'error',
        });
      }
    } else {
      const bounds = TIMER_BOUNDS[quest.timer.kind] ?? TIMER_BOUNDS['start-within'];
      if (quest.timer.minutes < bounds.min || quest.timer.minutes > bounds.max) {
        issues.push({
          path: `${path}.timer.minutes`,
          message: `Timer must be between ${bounds.min} and ${bounds.max} minutes for ${quest.timer.kind}`,
          severity: 'error',
        });
      }
      if (quest.timer.minutes > SAFETY_FLOOR.maxSingleQuestMinutes) {
        issues.push({
          path: `${path}.timer.minutes`,
          message: `A single quest may not exceed ${SAFETY_FLOOR.maxSingleQuestMinutes} minutes`,
          severity: 'error',
        });
      }
    }
    if (quest.timer.kind === 'finish-by') {
      if (!quest.timer.deadline || !isValidClock(quest.timer.deadline)) {
        issues.push({
          path: `${path}.timer.deadline`,
          message: 'A finish-by quest needs a deadline clock time in HH:mm',
          severity: 'error',
        });
      }
    } else if (quest.timer.deadline !== undefined) {
      issues.push({
        path: `${path}.timer.deadline`,
        message: 'Only a finish-by quest carries a deadline',
        severity: 'warning',
      });
    }
    questEconomyIssues(quest, path, mode, issues);
    if (quest.verification === 'usage-data' && context.sharedUsage === false) {
      issues.push({
        path: `${path}.verification`,
        message: 'Usage Access is not shared, so this quest cannot be verified by usage data',
        severity: 'error',
      });
    }
    if (quest.verification === 'health-connect' && context.sharedHealth === false) {
      issues.push({
        path: `${path}.verification`,
        message: 'Health Connect is not shared, so this quest cannot be verified by Health Connect',
        severity: 'error',
      });
    }
    if (quest.target.unit.toLowerCase().includes('minute') && quest.target.value > quest.timer.minutes) {
      issues.push({
        path: `${path}.target.value`,
        message: 'Target minutes cannot exceed the timer',
        severity: 'error',
      });
    }
  }

  /* ---------------- day budgets ---------------- */

  if (quests.length < PLAN_LIMITS.minQuestsPerDay) {
    issues.push({
      path: 'quests',
      message: 'A day must offer at least one quest',
      severity: 'error',
    });
  }
  if (quests.length > PLAN_LIMITS.maxQuestsPerDay) {
    issues.push({
      path: 'quests',
      message: `A day may not offer more than ${PLAN_LIMITS.maxQuestsPerDay} quests`,
      severity: 'error',
    });
  }
  if (plan.quests.length > PLAN_LIMITS.maxStandaloneQuests) {
    issues.push({
      path: 'quests',
      message: `At most ${PLAN_LIMITS.maxStandaloneQuests} quests may sit outside a dungeon`,
      severity: 'error',
    });
  }

  /**
   * How much work the day may ask for.
   *
   * The cap covers every quest the day carries, the sealed ones included: a
   * hidden quest joins the day when its window opens and an interrupt brings
   * its own quest with it, so a day that promises 180 visible minutes and a
   * two-hour bonus is a day that promises more than the cap allows.
   *
   * An override moves the cap. The user says "I am sick" and the day gets
   * smaller, whether or not the model listened.
   */
  const effortCap = effortCapMinutes(context.override);
  const totalMinutes = totalQuestMinutes(carried.map((entry) => entry.quest));
  if (totalMinutes > effortCap) {
    issues.push({
      path: 'quests',
      message: `Daily effort ${totalMinutes} minutes exceeds the ${effortCap} minute cap${context.override ? " for today's override" : ''}, sealed quests included`,
      severity: 'error',
    });
  }

  /**
   * What the day can pay.
   *
   * The sealed quests are counted with the rest: a hidden quest joins the
   * day when its window opens and an interrupt brings its own quest with it.
   * The dungeon's own reward is counted too: it is paid when the dungeon is
   * cleared, so it is part of what the day hands out. The budget is for the
   * whole day, not for the part of it the user can see from the start.
   */
  const totals = sumRewards([
    ...quests.map((quest) => quest.reward),
    ...sealed.map((quest) => quest.reward),
    ...plan.dungeons.map((dungeon) => dungeon.reward),
  ]);
  const dailyCeiling = {
    xp: ceilings.xp * DAILY_REWARD_MULTIPLIER[mode],
    gold: ceilings.gold * DAILY_REWARD_MULTIPLIER[mode],
    keys: ceilings.keys * DAILY_REWARD_MULTIPLIER[mode],
  };
  if (totals.xp > dailyCeiling.xp || totals.gold > dailyCeiling.gold || totals.keys > dailyCeiling.keys) {
    issues.push({
      path: 'quests.reward',
      message: `Daily reward total exceeds the ${mode} daily budget (xp ${dailyCeiling.xp}, gold ${dailyCeiling.gold}, keys ${dailyCeiling.keys}), sealed quests and dungeon rewards included`,
      severity: 'error',
    });
  }

  /* ---------------- sealed content caps ---------------- */

  const interrupts = plan.sealed.filter((event) => event.kind === 'interrupt');
  if (interrupts.length > PLAN_LIMITS.maxInterruptEventsPerDay) {
    issues.push({
      path: 'sealed',
      message: `At most ${PLAN_LIMITS.maxInterruptEventsPerDay} interrupts per day`,
      severity: 'error',
    });
  }
  /**
   * Every sealed event has to be able to arrive.
   *
   * The kind says what the event carries: a hidden quest and an interrupt
   * carry a quest, a question carries a card. An event of the wrong shape is
   * an event the engine walks past — it sits in the plan, it holds a window
   * and a condition, and nothing ever happens.
   *
   * The window is read when the day runs, so a broken clock there means the
   * event never fires and nobody can say why.
   */
  for (const event of plan.sealed) {
    if (event.kind === 'question') {
      if (!event.question) {
        issues.push({
          path: `sealed.${event.id}.question`,
          message: 'A sealed question needs a card',
          severity: 'error',
        });
      }
    } else if (!event.quest) {
      issues.push({
        path: `sealed.${event.id}.quest`,
        message:
          event.kind === 'interrupt'
            ? 'An interrupt needs a quest'
            : 'A hidden quest needs a quest',
        severity: 'error',
      });
    }
    if (!isValidClock(event.window.start) || !isValidClock(event.window.end)) {
      issues.push({
        path: `sealed.${event.id}.window`,
        message: 'Window times must be HH:mm',
        severity: 'error',
      });
    }
    conditionIssues(event.condition, `sealed.${event.id}.condition`, planQuestIds, issues);
  }

  /**
   * Every sealed quest carries the same bounds as a quest the user can see
   * from the start.
   *
   * A sealed quest is paid when it is cleared and it loses its stake when it
   * is dodged, so a reward written outside the ceiling would be a real
   * payout outside the economy. The daily budget counts them too: a hidden
   * quest joins the day when its window opens, and an interrupt brings its
   * own quest with it.
   */
  for (const quest of sealed) {
    questEconomyIssues(quest, `sealed.${quest.id}.quest`, mode, issues);
  }

  const totalQuestions = plan.questionCards.length + plan.sealed.filter((event) => event.kind === 'question').length;
  if (totalQuestions > PLAN_LIMITS.maxQuestionCardsPerDay) {
    issues.push({
      path: 'questionCards',
      message: `At most ${PLAN_LIMITS.maxQuestionCardsPerDay} question cards per day`,
      severity: 'error',
    });
  }
  for (const card of plan.questionCards) {
    questionCardIssues(card, `questionCards.${card.id}`, issues);
  }

  /**
   * A sealed question is a card like any other.
   *
   * The card lives inside a sealed event, so it is not in `questionCards` —
   * but it is shown the same way, on the same sheet, with the same controls.
   * A card with no options opens a sheet with a prompt and nothing else: a
   * dead end the user can only skip. The card is checked where it is found.
   */
  for (const event of plan.sealed) {
    if (event.kind !== 'question') continue;
    if (!event.question) {
      issues.push({
        path: `sealed.${event.id}.question`,
        message: 'A sealed question needs a card',
        severity: 'error',
      });
      continue;
    }
    questionCardIssues(event.question, `sealed.${event.id}.question`, issues);
  }

  /* ---------------- contingencies ---------------- */

  for (const rule of plan.contingencies) {
    // Every contingency effect carries a reference to the sealed event it
    // acts on. The engine runs a rule against the sealed content, and
    // nothing else: a rule that points at a quest or at a card of the day
    // looks complete and does nothing at all.
    const effectRef = rule.effect.refId;
    const event = plan.sealed.find((entry) => entry.id === effectRef);
    if (!event) {
      issues.push({
        path: `contingencies.${rule.id}.effect.refId`,
        message:
          'A contingency points at sealed content that does not exist in this plan',
        severity: 'error',
      });
    } else if (!effectCanActOn(rule.effect.type, event)) {
      // The effect and the content have to fit. A rule that makes the System
      // speak at a question card, or that puts a card in front of the user
      // at a hidden quest, is a rule the engine drops on the floor.
      issues.push({
        path: `contingencies.${rule.id}.effect.refId`,
        message: `A contingency of type "${rule.effect.type}" cannot act on sealed content of kind "${event.kind}"`,
        severity: 'error',
      });
    }
    // The condition is read when the day runs. A condition that can never
    // hold, or that holds from the first tick, is a rule that misfires.
    conditionIssues(rule.condition, `contingencies.${rule.id}.condition`, planQuestIds, issues);
  }

  /* ---------------- reply lines ---------------- */

  /**
   * A reply line is keyed by the id of the quest it belongs to.
   *
   * The key is a name in the same way an id is: it goes into a path, into a
   * table and into the prompt. A key with a line break in it is a path that
   * breaks, so the key is held to the same rule as the ids.
   */
  for (const key of Object.keys(plan.replyLines)) {
    if (!isUsableId(key)) {
      issues.push({
        path: `replyLines.${key}`,
        message:
          'A reply line key must be the id of a quest: letters, digits, dashes, underscores, dots and colons',
        severity: 'error',
      });
    }
  }

  for (const quest of quests) {
    if (!plan.replyLines[quest.id]) {
      issues.push({
        path: `replyLines.${quest.id}`,
        message: 'Every quest needs a set of pre-written reply lines',
        severity: 'error',
      });
    }
  }

  // A sealed quest speaks when it is cleared, and it is cleared in a moment
  // the user did not choose. A warning, not a rejection: the app falls back
  // to the quest's own line, but the plan should have written them.
  for (const quest of sealed) {
    if (!plan.replyLines[quest.id]) {
      issues.push({
        path: `replyLines.${quest.id}`,
        message: 'A sealed quest needs a set of pre-written reply lines',
        severity: 'warning',
      });
    }
  }

  /* ---------------- market stock ---------------- */

  for (const item of plan.marketStock) {
    // Every currency obeys the same range. A shard item that is exempt could
    // be priced at zero, and a free shard exchange is a free guaranteed pull.
    if (item.price < PRICE_BOUNDS.min) {
      issues.push({
        path: `marketStock.${item.id}.price`,
        message: `Price below the floor of ${PRICE_BOUNDS.min}`,
        severity: 'error',
      });
    }
    if (item.price > PRICE_BOUNDS.max) {
      issues.push({
        path: `marketStock.${item.id}.price`,
        message: `Price above the ceiling of ${PRICE_BOUNDS.max}`,
        severity: 'error',
      });
    }
    if (item.effect?.type === 'xp-boost') {
      if (
        item.effect.multiplier > MARKET_BOUNDS.xpBoostMultiplier ||
        item.effect.minutes > MARKET_BOUNDS.xpBoostMinutes
      ) {
        issues.push({
          path: `marketStock.${item.id}.effect`,
          message: `An xp boost may not exceed ${MARKET_BOUNDS.xpBoostMultiplier}x for ${MARKET_BOUNDS.xpBoostMinutes} minutes`,
          severity: 'error',
        });
      }
      // The floor as well as the ceiling. A boost that multiplies nothing, or
      // that lasts no time at all, is a purchase that steals: the code
      // clamps it to one and to an expired clock, and the coins are gone.
      if (item.effect.multiplier <= 1 || item.effect.minutes <= 0) {
        issues.push({
          path: `marketStock.${item.id}.effect`,
          message: 'An xp boost has to multiply xp and last a while',
          severity: 'error',
        });
      }
    }
    if (item.effect?.type === 'lift-cooldown') {
      if (item.effect.minutes > INTERRUPT_RULES.declineCooldownMinutes) {
        issues.push({
          path: `marketStock.${item.id}.effect`,
          message: 'A cooldown lift may not exceed the full decline cooldown',
          severity: 'error',
        });
      }
      if (item.effect.minutes <= 0) {
        issues.push({
          path: `marketStock.${item.id}.effect`,
          message: 'A cooldown lift has to lift something',
          severity: 'error',
        });
      }
    }
    // The code has to be able to deliver what is sold.
    if (item.type === 'access-unlock') {
      issues.push({
        path: `marketStock.${item.id}.type`,
        message: 'Access unlocks are not available yet. Sell another item type.',
        severity: 'error',
      });
    }
    if (!marketEffectMatchesType(item)) {
      issues.push({
        path: `marketStock.${item.id}.effect`,
        message: 'The effect does not match the item type',
        severity: 'error',
      });
    }
    // The effect has to point at something the day actually has. A reroll
    // for a quest the plan does not write is an item the code cannot
    // deliver, and a pass for a day that is not in the book is the same.
    if (item.effect?.type === 'reroll-quest') {
      const questIds = new Set([...quests, ...sealed].map((quest) => quest.id));
      if (!questIds.has(item.effect.questId)) {
        issues.push({
          path: `marketStock.${item.id}.effect`,
          message: 'The reroll names a quest this day does not have',
          severity: 'error',
        });
      }
    }
    if (item.effect?.type === 'rest-day' && item.effect.date !== plan.date) {
      issues.push({
        path: `marketStock.${item.id}.effect`,
        message: `The rest-day pass must name this day, ${plan.date}`,
        severity: 'error',
      });
    }
  }

  /* ---------------- gate pool ---------------- */

  const poolIds = new Set<string>();
  for (const item of plan.gatePool) {
    if (poolIds.has(item.id)) {
      issues.push({
        path: `gatePool.${item.id}.id`,
        message: 'Duplicate gate pool id',
        severity: 'error',
      });
    }
    poolIds.add(item.id);
  }

  const setCounts = new Map<string, number>();
  for (const item of plan.gatePool) {
    const setId = item.id.split(':')[0] ?? item.id;
    setCounts.set(setId, (setCounts.get(setId) ?? 0) + 1);
  }
  for (const [setId, count] of setCounts) {
    if (count < PLAN_LIMITS.minSetSize || count > PLAN_LIMITS.maxSetSize) {
      issues.push({
        path: `gatePool.${setId}`,
        message: `A gate set holds ${PLAN_LIMITS.minSetSize} to ${PLAN_LIMITS.maxSetSize} entries`,
        severity: 'warning',
      });
    }
  }
  if (plan.gatePool.length > 0 && !plan.gatePool.some((item) => item.rarity !== 'common')) {
    issues.push({
      path: 'gatePool',
      message: 'The pool holds nothing above common, so the pity counter can never pay out',
      severity: 'warning',
    });
  }

  /* ---------------- safety floor ---------------- */

  /**
   * The floor reaches every quest the day carries.
   *
   * A sealed quest is the last place the floor has to hold: it arrives
   * unannounced, often at the worst moment, and the user cannot see it coming
   * to refuse it. A hidden quest that asks for twenty reps while an injury is
   * reported is exactly what the floor exists to stop.
   */
  for (const { quest, path } of carried) {
    const text = `${quest.title} ${quest.objective} ${quest.target.unit}`;
    const forbidden = containsAny(text, SAFETY_FLOOR.forbiddenPhrases);
    if (forbidden) {
      issues.push({
        path,
        message: `Safety floor: "${forbidden}" is not allowed`,
        severity: 'error',
      });
    }
    const forbiddenUnit = SAFETY_FLOOR.forbiddenUnits.find((unit) =>
      quest.target.unit.toLowerCase().includes(unit),
    );
    if (forbiddenUnit) {
      issues.push({
        path: `${path}.target.unit`,
        message: `Safety floor: "${forbiddenUnit}" style targets are not allowed`,
        severity: 'error',
      });
    }
    const injuryPhrase = containsAny(text, SAFETY_FLOOR.injuryPhrases);
    if (injuryPhrase) {
      issues.push({
        path,
        message: `Safety floor: "${injuryPhrase}" trains through a reported injury`,
        severity: 'error',
      });
    }
    if (context.injuryReported) {
      const sensitive = SAFETY_FLOOR.injurySensitiveUnits.find((unit) =>
        quest.target.unit.toLowerCase().includes(unit),
      );
      if (sensitive) {
        issues.push({
          path: `${path}.target.unit`,
          message: 'Safety floor: no training load while an injury is reported',
          severity: 'error',
        });
      }
    }
  }

  const highIntensity = carried.filter((entry) => entry.quest.timer.minutes >= 45).length;
  if (highIntensity > SAFETY_FLOOR.maxHighIntensityQuestsPerDay) {
    issues.push({
      path: 'quests',
      message: `Safety floor: at most ${SAFETY_FLOOR.maxHighIntensityQuestsPerDay} long quests per day`,
      severity: 'error',
    });
  }

  const consecutive = context.consecutiveNonRestDays ?? 0;
  if (consecutive >= SAFETY_FLOOR.maxConsecutiveNonRestDays && plan.dayType === 'normal') {
    issues.push({
      path: 'dayType',
      message: 'Rest cadence: the day must be recovery, rest or catch-up',
      severity: 'error',
    });
  }
  if (consecutive >= SAFETY_FLOOR.maxConsecutiveNonRestDays && plan.dayType === 'boss-day') {
    issues.push({
      path: 'dayType',
      message: 'Rest cadence: a boss day cannot follow three full days',
      severity: 'error',
    });
  }

  /* ---------------- prediction calibration ---------------- */

  const meanPrediction =
    quests.length === 0 ? 0 : quests.reduce((sum, quest) => sum + quest.predictedCompletion, 0) / quests.length;
  if (Math.abs(meanPrediction - plan.predictions.dayCompletion) > 0.25) {
    issues.push({
      path: 'predictions.dayCompletion',
      message: 'Day prediction does not match the average quest prediction',
      severity: 'error',
    });
  }
  if (Math.abs(plan.predictions.dayCompletion - modeTargetCompletion(mode)) > 0.3) {
    issues.push({
      path: 'predictions.dayCompletion',
      message: `Day prediction is far from the ${mode} target`,
      severity: 'warning',
    });
  }

  /* ---------------- anti-repetition ---------------- */

  const maxSimilarity = context.maxSimilarity ?? DEFAULT_MAX_SIMILARITY;
  const recent = context.recentQuestTexts ?? [];
  const seenTexts = new Map<string, string>();
  for (const { quest, path } of carried) {
    const text = questText(quest);
    const key = normalizeText(quest.title);
    if (seenTexts.has(key)) {
      issues.push({
        path: `${path}.title`,
        message: 'Two quests in the same plan share a title',
        severity: 'error',
      });
    }
    seenTexts.set(key, quest.id);
    for (const previous of recent) {
      const score = jaccardSimilarity(text, previous);
      if (score >= maxSimilarity) {
        issues.push({
          path: `${path}.title`,
          message: `Too close to a recent quest (similarity ${score.toFixed(2)})`,
          severity: 'error',
        });
        break;
      }
    }
  }

  /**
   * plan.md 17 — the dungeon is checked too.
   *
   * "Every quest and dungeon is embedded, and code rejects a new one that is
   * too close to recent ones." The quest loop above was the whole of it: the
   * dungeon the day is built around could be the same dungeon, with the same
   * name and the same theme, one day after the other. That is the "generic
   * by week two" failure the plan is written against, and the rule was
   * already written down.
   */
  const seenDungeonNames = new Map<string, string>();
  for (const dungeon of plan.dungeons) {
    const key = normalizeText(dungeon.name);
    if (seenDungeonNames.has(key)) {
      issues.push({
        path: `dungeons.${dungeon.id}.name`,
        message: 'Two dungeons in the same plan share a name',
        severity: 'error',
      });
    }
    seenDungeonNames.set(key, dungeon.id);

    const text = dungeonText(dungeon);
    // The dungeons that already ran. The same name is the same dungeon,
    // whatever the theme says.
    for (const previous of context.recentDungeons ?? []) {
      if (normalizeText(previous.name) === key) {
        issues.push({
          path: `dungeons.${dungeon.id}.name`,
          message: 'This dungeon was already run',
          severity: 'error',
        });
        break;
      }
      const score = jaccardSimilarity(text, `${previous.name} ${previous.theme ?? ''}`);
      if (score >= maxSimilarity) {
        issues.push({
          path: `dungeons.${dungeon.id}.name`,
          message: `Too close to a recent dungeon (similarity ${score.toFixed(2)})`,
          severity: 'error',
        });
        break;
      }
    }
    // The other day of the same plan. It has not run yet, but the user
    // would meet the same dungeon two days running.
    for (const written of context.writtenDungeons ?? []) {
      if (normalizeText(written.name) === key) {
        issues.push({
          path: `dungeons.${dungeon.id}.name`,
          message: 'Two days of the same plan share a dungeon',
          severity: 'error',
        });
        break;
      }
    }
  }

  const recentReplies = context.recentReplyTexts ?? [];
  for (const [questId, set] of Object.entries(plan.replyLines)) {
    for (const [variant, line] of Object.entries(set)) {
      for (const previous of recentReplies) {
        if (jaccardSimilarity(line, previous) >= maxSimilarity) {
          issues.push({
            path: `replyLines.${questId}.${variant}`,
            message: `Reply line repeats a recent line (similarity ${jaccardSimilarity(line, previous).toFixed(2)})`,
            severity: 'warning',
          });
          break;
        }
      }
    }
  }

  const hasError = issues.some((issue) => issue.severity === 'error');
  const clean = issues.map(cleanIssue);
  return {
    ok: !hasError,
    plan: hasError ? undefined : plan,
    issues: clean,
  };
}

export function modeTargetCompletion(mode: IntensityMode): number {
  return MODE_RULES[mode].targetCompletion;
}

/**
 * plan.md 6.3b — when the planning call fails, code runs a scaled-down
 * version of the previous plan so the world never goes dark.
 *
 * The fallback is built for the mode the user is in now. The previous plan
 * may have been written for another one: the stakes of a No Mercy day are
 * above the Standard ceiling, and a Standard day never drops a rank. A
 * fallback that carries the old numbers would fail the validator it is
 * supposed to pass, and the day would go dark on the one night the model was
 * unreachable.
 *
 * The same goes for the targets and for the sealed content. A timer that
 * shrinks under a target it used to hold is a quest the validator refuses,
 * and a sealed quest that is left at its old size is work the day never
 * budgeted for.
 */
export function scaleDownPlan(previous: Plan, mode: IntensityMode, override?: UserOverride): Plan {
  const ceilings = REWARD_CEILINGS[mode];
  const stakeCeilings = STAKE_CEILINGS[mode];
  const effortCap = effortCapMinutes(override);
  /**
   * How much the day shrinks.
   *
   * The fallback is always lighter than the day before it, and it fits the
   * cap of the day it runs in. When the cap is a light one — the user is
   * sick — the factor moves with it, so the fallback is scaled down to fit
   * instead of throwing floors away to fit.
   */
  const previousMinutes = [
    ...previous.dungeons.flatMap((dungeon) => dungeon.floors),
    ...previous.quests,
    ...previous.sealed.flatMap((event) => (event.quest ? [event.quest] : [])),
  ].reduce((sum, quest) => sum + quest.timer.minutes, 0);
  const factor = Math.min(0.6, effortCap / Math.max(1, previousMinutes));
  const scaleQuest = (quest: Quest): Quest => {
    const minutes = Math.max(
      TIMER_BOUNDS[quest.timer.kind]?.min ?? 5,
      Math.round(quest.timer.minutes * factor),
    );
    return {
      ...quest,
      timer: {
        ...quest.timer,
        minutes,
      },
      // The target shrinks with the timer when the target is a time: a quest
      // that asks for thirty minutes cannot sit inside a twenty minute timer.
      ...(quest.target.unit.toLowerCase().includes('minute')
        ? { target: { ...quest.target, value: Math.min(quest.target.value, minutes) } }
        : {}),
      reward: {
        xp: Math.min(ceilings.xp, Math.max(1, Math.round(quest.reward.xp * factor))),
        gold: Math.min(ceilings.gold, Math.max(1, Math.round(quest.reward.gold * factor))),
        keys: Math.min(ceilings.keys, quest.reward.keys),
      },
      ...(quest.stakes
        ? {
            stakes: {
              xp: Math.min(stakeCeilings.xp, quest.stakes.xp),
              gold: Math.min(stakeCeilings.gold, quest.stakes.gold),
              keys: Math.min(stakeCeilings.keys, quest.stakes.keys),
              // Standard mode never drops a rank. The flag is dropped with it.
              ...(quest.stakes.rankStep && mode !== 'standard' ? { rankStep: true } : {}),
            },
          }
        : {}),
      predictedCompletion: Math.min(1, quest.predictedCompletion + 0.1),
    };
  };

  /**
   * The dungeon's reward is scaled with the rest of the day.
   *
   * The fallback is paid out of the same daily budget as everything else,
   * and the dungeon's reward is part of that budget. A dungeon that keeps its
   * full reward in a day that was scaled down would push the day over the
   * cap the validator checks.
   */
  const dungeons = previous.dungeons.map((dungeon) => ({
    ...dungeon,
    reward: {
      xp: Math.min(ceilings.xp, Math.round(dungeon.reward.xp * factor)),
      gold: Math.min(ceilings.gold, Math.round(dungeon.reward.gold * factor)),
      keys: Math.min(ceilings.keys, dungeon.reward.keys),
    },
    floors: dungeon.floors.map(scaleQuest),
  }));

  const quests = previous.quests.map(scaleQuest);

  /**
   * The sealed content is scaled with the rest of the day, and the room it
   * takes is reserved before the visible quests are trimmed. A fallback that
   * ignored the sealed quests would promise more work than the cap allows.
   *
   * A sealed quest that cannot fit even on its own is dropped: the bonus is
   * the first thing to go, and the day still runs.
   */
  const sealed = previous.sealed
    .map((event) => ({ ...event, quest: event.quest ? scaleQuest(event.quest) : undefined }))
    .filter((event) => !event.quest || event.quest.timer.minutes + TIMER_BOUNDS['start-within'].min <= effortCap);
  const sealedMinutes = sealed.reduce((sum, event) => sum + (event.quest?.timer.minutes ?? 0), 0);

  const totalMinutes = [...dungeons.flatMap((d) => d.floors), ...quests].reduce(
    (sum, quest) => sum + quest.timer.minutes,
    0,
  );

  // If the scaled plan still exceeds the daily budget, drop trailing quests.
  const trimmed: Quest[] = [];
  const trimmedDungeonFloors = new Map<string, Quest[]>();
  let running = sealedMinutes;
  for (const dungeon of dungeons) {
    const kept: Quest[] = [];
    for (const floor of dungeon.floors) {
      if (running + floor.timer.minutes > effortCap) break;
      kept.push(floor);
      running += floor.timer.minutes;
    }
    trimmedDungeonFloors.set(dungeon.id, kept);
  }
  for (const quest of quests) {
    if (running + quest.timer.minutes > effortCap) break;
    trimmed.push(quest);
    running += quest.timer.minutes;
  }

  const usedIds = new Set<string>();
  const finalDungeonFloors = new Map<string, Quest[]>();
  for (const dungeon of dungeons) {
    const floors = (trimmedDungeonFloors.get(dungeon.id) ?? []).filter((floor) => {
      if (usedIds.has(floor.id)) return false;
      usedIds.add(floor.id);
      return true;
    });
    if (floors.length >= PLAN_LIMITS.minFloors) finalDungeonFloors.set(dungeon.id, floors);
  }

  const keptDungeonFloors = dungeons
    .filter((dungeon) => finalDungeonFloors.has(dungeon.id))
    .map((dungeon) => finalDungeonFloors.get(dungeon.id) as Quest[]);
  const keptQuests = [...keptDungeonFloors.flat(), ...trimmed];

  /**
   * The day prediction is the average of the quests that are actually in the
   * plan.
   *
   * The validator checks exactly that, and a fallback that fails its own
   * check is no fallback at all: the day would fall through to the starter
   * plan and the user's own context would be lost.
   */
  const dayPrediction =
    keptQuests.length === 0
      ? previous.predictions.dayCompletion
      : keptQuests.reduce((sum, quest) => sum + quest.predictedCompletion, 0) / keptQuests.length;

  return {
    ...previous,
    id: boundedId(previous.id, '-fallback'),
    state: 'validated',
    // plan.md 18 — a lighter version of the last plan keeps the day running.
    fallback: true,
    /**
     * The marks of the old day do not travel to the new one.
     *
     * The fallback is a new plan for a new day. It was built by spreading the
     * previous plan, and the previous plan carried the mark that says its
     * Plan reveal has already played. A new day that inherits the mark never
     * shows its reveal: the user gets a day with no ceremony, and the mark
     * says the ceremony is done.
     */
    revealShownAt: undefined,
    amendedAt: undefined,
    dungeons: dungeons
      .filter((dungeon) => finalDungeonFloors.has(dungeon.id))
      .map((dungeon) => ({ ...dungeon, floors: finalDungeonFloors.get(dungeon.id) as Quest[] })),
    quests: trimmed,
    sealed,
    dayType: totalMinutes > effortCap ? 'recovery' : previous.dayType,
    predictions: {
      dayCompletion: Math.min(1, dayPrediction),
    },
  };
}
