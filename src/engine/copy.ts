/**
 * THE SYSTEM — the copy rules.
 *
 * Source of truth: docs/design.md 16 (Copy and text rules) and
 * docs/plan.md 7.6 (personas and voice).
 *
 * The model writes the words; the app renders them in the house style
 * regardless (design.md 16.12). The style therefore has to live in one
 * place: a rule written inside a view is a rule two screens can disagree
 * about.
 *
 * Two kinds of rule live here.
 *
 * The checks are what a plan is judged against. A plan that breaks one is
 * told what it broke, and the note reaches the next night.
 *
 * The repairs are what the app does to the copy itself. A shouted word and
 * an exclamation mark in the System's voice are put back rather than
 * refused: a whole day is not worth throwing away over a full stop, and the
 * design says the UI renders the copy in these styles regardless.
 */

import type { PersonaId, Plan, Quest, ReplyLineSet } from './types';

/**
 * The kinds of copy the app shows.
 *
 * The kind says what the text is allowed to be: a title is short and in
 * sentence case, a line the System says is short, body text is one or two
 * sentences, and a name is a name.
 */
export type CopyKind = 'title' | 'line' | 'body' | 'name';

export const COPY_LIMITS = {
  /** design.md 16.3 — "Titles are 4 words or fewer." */
  titleWords: 4,
  /** design.md 16.3 — "The System line is 10 words or fewer." */
  lineWords: 10,
  /** design.md 16.3 — "Body text is one or two sentences." */
  bodySentences: 2,
} as const;

/**
 * The words the app keeps in capitals.
 *
 * The names of the platform's own things are not the app shouting, they
 * are the names of things. The currency is not one of them: design.md
 * 16.9 says "xp", never "XP".
 */
const ALLOWED_CAPS = new Set(['API', 'NFC', 'URL', 'JSON', 'POST', 'AM', 'PM', 'TV', 'US', 'UK', 'ID']);

/**
 * The phrases the app capitalises on purpose.
 *
 * The glossary's own terms are names: the Gate, the Codex, Health Connect,
 * Usage Access, Complete Day, The System. A check for title case has to
 * know them, or it will tell the app to uncapitalise its own nouns.
 *
 * The canonical form is the second half of the pair: a name is written the
 * same way every time it appears.
 */
const PROPER_PHRASES: Array<readonly [string, string]> = [
  ['health connect', 'Health Connect'],
  ['usage access', 'Usage Access'],
  ['complete day', 'Complete Day'],
  ['the system', 'The System'],
  ['no mercy', 'No Mercy'],
];

/**
 * The words a title may keep in lower case.
 *
 * A title in title case is a title the design says not to write, but the
 * repair cannot uncapitalise every word: "Read Tolkien" would become
 * "Read tolkien", which is worse than the mistake it fixes. So only the
 * words that are never a name are lowered, and the rest are left for the
 * check to report and the next night to write better.
 */
const COMMON_WORDS = new Set([
  'a', 'an', 'and', 'answer', 'are', 'as', 'at', 'back', 'be', 'body', 'book',
  'books', 'break', 'breathe', 'build', 'but', 'by', 'call', 'car', 'clean',
  'clear', 'close', 'code', 'cook', 'day', 'desk', 'dishes', 'do', 'down',
  'dress', 'drink', 'dungeon', 'eat', 'email', 'empty', 'end', 'even', 'every',
  'feed', 'fill', 'finish', 'first', 'floor', 'focus', 'fold', 'for', 'from',
  'garden', 'give', 'head', 'in', 'into', 'is', 'it', 'its', 'jog', 'journal',
  'keep', 'key', 'kitchen', 'learn', 'legs', 'let', 'lift', 'listen', 'lock',
  'mail', 'make', 'meal', 'meditate', 'morning', 'move', 'my', 'night', 'notes',
  'of', 'on', 'open', 'or', 'out', 'over', 'page', 'pages', 'pay', 'phone',
  'plan', 'play', 'practice', 'push', 'put', 'quest', 'read', 'relic', 'reply',
  'rest', 'review', 'room', 'run', 'ship', 'shoulders', 'sit', 'sleep', 'sort',
  'stand', 'start', 'stretch', 'study', 'table', 'take', 'that', 'the', 'then',
  'this', 'through', 'tidy', 'to', 'train', 'try', 'under', 'until', 'up',
  'use', 'walk', 'wash', 'water', 'watch', 'window', 'with', 'work', 'write',
  'yard', 'your',
]);

/** How many words a piece of copy has. */
export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * The noun in the number it belongs to.
 *
 * "minute" for one and "minutes" for the rest. The noun is the only thing
 * that changes when the number does.
 */
export function pluralNoun(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural;
}

/**
 * The number and the noun, together.
 *
 * Every line the app writes with a number in it goes through this, so the
 * number and the noun cannot fall apart. "1 minute left." is a line;
 * "1 minutes left." says two things at once and both are wrong.
 */
export function countNoun(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${pluralNoun(count, singular, plural)}`;
}

/**
 * The verb that agrees with the number.
 *
 * "1 floor is down." and "2 floors are down." A line with the number on one
 * side of the verb and the noun on the other has to be built from both.
 */
export function verbFor(count: number): 'is' | 'are' {
  return count === 1 ? 'is' : 'are';
}

/**
 * The countable units the app knows how to write.
 *
 * The plan writes the unit of a target; the app knows how many there are.
 * The unit is put back into the number it is written for, so the hero
 * numeral on the quest screen never says "1 squats".
 *
 * The list is deliberately short. A unit the app does not know is left
 * exactly as the plan wrote it: a wrong guess about a word is worse than a
 * word the user has read before.
 */
const COUNTABLE_UNITS: Array<[one: string, many: string]> = [
  ['rep', 'reps'],
  ['pushup', 'pushups'],
  ['squat', 'squats'],
  ['situp', 'situps'],
  ['lunge', 'lunges'],
  ['plank', 'planks'],
  ['burpee', 'burpees'],
  ['jumping jack', 'jumping jacks'],
  ['pull-up', 'pull-ups'],
  ['push-up', 'push-ups'],
  ['page', 'pages'],
  ['chapter', 'chapters'],
  ['problem', 'problems'],
  ['question', 'questions'],
  ['episode', 'episodes'],
  ['round', 'rounds'],
  ['block', 'blocks'],
  ['set', 'sets'],
  ['drill', 'drills'],
  ['stretch', 'stretches'],
  ['breath', 'breaths'],
  ['line', 'lines'],
  ['word', 'words'],
  ['glass', 'glasses'],
  ['sip', 'sips'],
  ['step', 'steps'],
  ['minute', 'minutes'],
  ['hour', 'hours'],
  ['mile', 'miles'],
  ['kilometre', 'kilometres'],
  ['kilometer', 'kilometers'],
];

const UNIT_FORMS = new Map<string, { one: string; many: string }>();
for (const [one, many] of COUNTABLE_UNITS) {
  UNIT_FORMS.set(one, { one, many });
  UNIT_FORMS.set(many, { one, many });
}

/**
 * The unit of a target, in the number it belongs to.
 *
 * design.md 15.3 — the target is the hero numeral: "20 squats" with 20 in
 * `display-xl`. The plan writes the unit and the number; the app knows how
 * many there are, so the app puts the unit back into the number.
 *
 * A unit the app does not know is left exactly as it was written.
 */
export function targetUnit(value: number, unit: string): string {
  const forms = UNIT_FORMS.get(unit.trim().toLowerCase());
  if (!forms) return unit;
  return value === 1 ? forms.one : forms.many;
}

/** How many sentences a piece of copy has. */
export function sentenceCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/[.!?]+(?:\s|$)/).filter((part) => part.trim().length > 0).length;
}

/** How many exclamation marks a piece of copy has. */
export function exclamationCount(text: string): number {
  return (text.match(/!/g) ?? []).length;
}

/** A word in a piece of copy. */
interface Word {
  text: string;
  start: number;
  end: number;
}

/** The words of a piece of copy, with where they sit in it. */
function wordsOf(text: string): Word[] {
  const words: Word[] = [];
  for (const match of text.matchAll(/[A-Za-z][A-Za-z'’-]*/g)) {
    const start = match.index ?? 0;
    words.push({ text: match[0], start, end: start + match[0].length });
  }
  return words;
}

/** The letters of a word, without the marks around them. */
function lettersOf(word: string): string {
  return word.replace(/[^A-Za-z]/g, '');
}

/**
 * The word is written in capitals.
 *
 * A single capital letter is a rank (design.md 16.9 — the only all-caps
 * exception the design allows), and the names of the platform's own things
 * are names, not shouting.
 */
function isShouted(word: string): boolean {
  const letters = lettersOf(word);
  if (letters.length < 2) return false;
  if (letters !== letters.toUpperCase()) return false;
  return !ALLOWED_CAPS.has(letters);
}

/**
 * A word of capitals is there. design.md 16.2 — no ALL CAPS.
 *
 * The platform's own acronyms are left alone: they are not the app
 * shouting, they are the names of things.
 */
export function hasAllCaps(text: string): boolean {
  return wordsOf(text).some((word) => isShouted(word.text));
}

/** A run of words that names something the app owns. */
interface ProperRun {
  start: number;
  end: number;
  canonical: string[];
}

/** The runs of the words that name something the app owns. */
function properRuns(words: Word[]): ProperRun[] {
  const runs: ProperRun[] = [];
  const lower = words.map((word) => word.text.toLowerCase());
  for (const [phrase, canonical] of PROPER_PHRASES) {
    const parts = phrase.split(' ');
    for (let start = 0; start + parts.length <= words.length; start += 1) {
      let hit = true;
      for (let offset = 0; offset < parts.length; offset += 1) {
        if (lower[start + offset] !== parts[offset]) {
          hit = false;
          break;
        }
      }
      if (hit) {
        runs.push({ start, end: start + parts.length - 1, canonical: canonical.split(' ') });
      }
    }
  }
  return runs;
}

/**
 * The phrase is capitalised on every word. design.md 16.2.
 *
 * A name may be capitalised — plan.md's own example is a dungeon called "The
 * Hollow Court" — so the names of the world are exempt, and so are the
 * glossary's own terms.
 */
export function isTitleCased(text: string): boolean {
  const words = wordsOf(text);
  if (words.length < 2) return false;
  const runs = properRuns(words);
  const named = new Set<number>();
  for (const run of runs) {
    for (let index = run.start; index <= run.end; index += 1) named.add(index);
  }
  const plain = words.filter((_word, index) => !named.has(index));
  // A title made only of names is a name, not a title in title case.
  if (plain.length < 2) return false;
  return plain.every((word) => /^[A-Z]/.test(word.text));
}

/**
 * What the copy breaks.
 *
 * The messages are the ones the planner is shown, so they say what to do
 * rather than what is wrong: "Titles are four words or fewer" tells the
 * model more than "title too long".
 */
export function copyIssues(text: string, kind: CopyKind, persona: PersonaId): string[] {
  const issues: string[] = [];
  if (!text.trim()) return issues;
  if (hasAllCaps(text)) issues.push('Copy must not use all caps');
  if (kind === 'title' && isTitleCased(text)) issues.push('Titles are sentence case');
  if (exclamationCount(text) > 0) {
    // design.md 16.10 — no exclamation marks in the default System voice.
    // The other personas may use them, but sparingly.
    if (persona === 'system') issues.push('The System voice takes no exclamation marks');
    else if (exclamationCount(text) > 1) issues.push('One exclamation mark at most');
  }
  if (kind === 'title' && wordCount(text) > COPY_LIMITS.titleWords) {
    issues.push('Titles are four words or fewer');
  }
  if (kind === 'line' && wordCount(text) > COPY_LIMITS.lineWords) {
    issues.push('The System line is ten words or fewer');
  }
  if (kind === 'body' && sentenceCount(text) > COPY_LIMITS.bodySentences) {
    issues.push('Body text is one or two sentences');
  }
  return issues;
}

/**
 * The copy without its exclamation marks.
 *
 * The mark becomes a full stop, because a line that ended on an
 * exclamation mark ends on a full stop when the System says it.
 */
export function withoutExclamation(text: string): string {
  return text
    .replace(/!+\.+/g, '.')
    .replace(/!+/g, '.')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** The word with its first letter in capitals. */
function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * The word in lower case.
 *
 * The currency's own name is the one word the design writes in lower case
 * on purpose: "xp", never "XP" (design.md 16.9).
 */
function lowerCase(word: string): string {
  return lettersOf(word) === 'XP' ? 'xp' : word.toLowerCase();
}

/**
 * Put a piece of copy back into the house style.
 *
 * Three repairs, and all of them are safe. A shouted word is put in
 * sentence case, the currency's own name is put in lower case, and a
 * title's function words are lowered. Nothing is cut: a title that is too
 * long is a warning for the next night, not a sentence with its end sliced
 * off.
 */
export function normalizeCopy(text: string, persona: PersonaId, kind: CopyKind = 'body'): string {
  const words = wordsOf(text);
  const runs = properRuns(words);
  const named = new Map<number, { run: ProperRun; offset: number }>();
  for (const run of runs) {
    for (let index = run.start; index <= run.end; index += 1) {
      named.set(index, { run, offset: index - run.start });
    }
  }

  const firstUpper = /^[A-Z]/.test(words[0]?.text ?? '');
  let out = text;

  // The words are replaced from the end, so the offsets stay right.
  for (let index = words.length - 1; index >= 0; index -= 1) {
    const word = words[index]!;
    const run = named.get(index);
    let replacement = word.text;

    if (run) {
      // A name is written the same way every time it appears.
      replacement = run.run.canonical[run.offset] ?? word.text;
    } else if (kind === 'name') {
      // A name is written in its own case: "The Hollow Court".
      if (isShouted(word.text)) {
        replacement = lettersOf(word.text) === 'XP' ? 'xp' : capitalize(word.text);
      } else if (/^[a-z]/.test(word.text)) replacement = capitalize(word.text);
    } else if (isShouted(word.text)) {
      replacement = lowerCase(word.text);
      // The sentence starts again with a capital.
      if (index === 0 && firstUpper && replacement !== 'xp') replacement = capitalize(replacement);
    } else if (
      kind === 'title' &&
      index > 0 &&
      /^[A-Z]/.test(word.text) &&
      COMMON_WORDS.has(word.text.toLowerCase())
    ) {
      replacement = word.text.toLowerCase();
    }

    if (replacement !== word.text) {
      out = out.slice(0, word.start) + replacement + out.slice(word.end);
    }
  }

  if (kind === 'title') {
    // A title starts with a capital.
    out = out.replace(/^(\s*)([a-z])/, (_match, space: string, letter: string) =>
      `${space}${letter.toUpperCase()}`,
    );
  }
  if (persona === 'system') out = withoutExclamation(out);
  return out;
}

export interface CopyIssue {
  path: string;
  message: string;
}

export interface PlanCopyResult {
  /** The plan with its copy in the house style. */
  plan: Plan;
  /** What the copy broke, if anything. */
  issues: CopyIssue[];
}

/**
 * Put a whole plan into the house style, and say what it broke.
 *
 * Every string the user can read goes through one function, so the checks
 * and the repairs cannot drift apart: a string that is checked is a string
 * that is repaired, and a string that is repaired is a string that was
 * checked.
 */
export function applyCopyRules(plan: Plan, persona: PersonaId): PlanCopyResult {
  const issues: CopyIssue[] = [];
  const fix = (path: string, text: string, kind: CopyKind): string => {
    for (const message of copyIssues(text, kind, persona)) {
      issues.push({ path, message });
    }
    return normalizeCopy(text, persona, kind);
  };

  const fixQuest = (quest: Quest, path: string): Quest => ({
    ...quest,
    title: fix(`${path}.title`, quest.title, 'title'),
    objective: fix(`${path}.objective`, quest.objective, 'body'),
    cue: fix(`${path}.cue`, quest.cue, 'body'),
    identityVote: fix(`${path}.identityVote`, quest.identityVote, 'body'),
    twoMinute: {
      ...quest.twoMinute,
      title: fix(`${path}.twoMinute.title`, quest.twoMinute.title, 'title'),
      objective: fix(`${path}.twoMinute.objective`, quest.twoMinute.objective, 'body'),
    },
  });

  const fixReplies = (set: ReplyLineSet, path: string): ReplyLineSet => ({
    onTime: fix(`${path}.onTime`, set.onTime, 'line'),
    late: fix(`${path}.late`, set.late, 'line'),
    partial: fix(`${path}.partial`, set.partial, 'line'),
    streak: fix(`${path}.streak`, set.streak, 'line'),
    personalBest: fix(`${path}.personalBest`, set.personalBest, 'line'),
    dodged: fix(`${path}.dodged`, set.dodged, 'line'),
  });

  const replyLines: Record<string, ReplyLineSet> = {};
  for (const [questId, set] of Object.entries(plan.replyLines)) {
    replyLines[questId] = fixReplies(set, `replyLines.${questId}`);
  }

  const normalised: Plan = {
    ...plan,
    focus: fix('focus', plan.focus, 'line'),
    ...(plan.decision !== undefined
      ? { decision: fix('decision', plan.decision, 'body') }
      : {}),
    dungeons: plan.dungeons.map((dungeon) => ({
      ...dungeon,
      // A dungeon is named, so its name may be capitalised: plan.md's own
      // example is "The Hollow Court".
      name: fix(`dungeons.${dungeon.id}.name`, dungeon.name, 'name'),
      theme: fix(`dungeons.${dungeon.id}.theme`, dungeon.theme, 'body'),
      floors: dungeon.floors.map((quest) =>
        fixQuest(quest, `dungeons.${dungeon.id}.floors.${quest.id}`),
      ),
    })),
    quests: plan.quests.map((quest) => fixQuest(quest, `quests.${quest.id}`)),
    sealed: plan.sealed.map((event) => ({
      ...event,
      ...(event.systemLine !== undefined
        ? { systemLine: fix(`sealed.${event.id}.systemLine`, event.systemLine, 'line') }
        : {}),
      ...(event.quest ? { quest: fixQuest(event.quest, `sealed.${event.id}.quest`) } : {}),
      ...(event.question
        ? {
            question: {
              ...event.question,
              prompt: fix(
                `sealed.${event.id}.question.prompt`,
                event.question.prompt,
                'body',
              ),
              ...(event.question.options
                ? {
                    options: event.question.options.map((option) => ({
                      ...option,
                      label: fix(
                        `sealed.${event.id}.question.options.${option.id}`,
                        option.label,
                        'body',
                      ),
                    })),
                  }
                : {}),
            },
          }
        : {}),
    })),
    questionCards: plan.questionCards.map((card) => ({
      ...card,
      prompt: fix(`questionCards.${card.id}.prompt`, card.prompt, 'body'),
      ...(card.options
        ? {
            options: card.options.map((option) => ({
              ...option,
              label: fix(`questionCards.${card.id}.options.${option.id}`, option.label, 'body'),
            })),
          }
        : {}),
    })),
    replyLines,
    gateTheme: fix('gateTheme', plan.gateTheme, 'body'),
    gatePool: plan.gatePool.map((item) => ({
      ...item,
      // A collectible is named, like a dungeon.
      name: fix(`gatePool.${item.id}.name`, item.name, 'name'),
      description: fix(`gatePool.${item.id}.description`, item.description, 'body'),
      ...(item.hint !== undefined
        ? { hint: fix(`gatePool.${item.id}.hint`, item.hint, 'body') }
        : {}),
    })),
    marketStock: plan.marketStock.map((item) => ({
      ...item,
      // A thing on the shelf is described, not named: "Streak shield".
      name: fix(`marketStock.${item.id}.name`, item.name, 'title'),
      description: fix(`marketStock.${item.id}.description`, item.description, 'body'),
    })),
  };

  return { plan: normalised, issues };
}
