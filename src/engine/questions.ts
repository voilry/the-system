/**
 * THE SYSTEM — the question cards.
 *
 * Source of truth: docs/plan.md 7.4 ("Each card carries a hidden reason
 * ('learning: evening energy') so the answer is filed to the right memory
 * location. The user taps, the answer is stored, and it feeds the plan.").
 *
 * The card is written by the plan. The answer is given by the user. This
 * module is the seam between the two: it finds the card a card id belongs
 * to, turns a raw answer into something a person wrote, and reads the
 * reason the plan hid on the card.
 *
 * Pure: the world goes in, plain data comes out.
 */

import type { QuestionCard } from './types';
import { dateKey } from './timers';
import type { QuestionAnswer, WorldState } from './world';

/** How many answers the planner is given at once. */
export const ANSWER_HISTORY_LIMIT = 10;

/**
 * The card with this id, wherever it lives.
 *
 * A card belongs to a day. With a two-day plan book the newest plan is not
 * necessarily the one that asked, so the card is looked for in every plan
 * the world holds.
 */
export function findQuestionCard(
  state: WorldState,
  cardId: string,
): QuestionCard | undefined {
  const dates = Object.keys(state.plans).sort().reverse();
  for (const date of dates) {
    const plan = state.plans[date];
    const found = plan?.questionCards.find((entry) => entry.id === cardId);
    if (found) return found;
    const sealed = plan?.sealed.find((entry) => entry.question?.id === cardId);
    if (sealed?.question) return sealed.question;
  }
  return undefined;
}

/**
 * The reason the plan hid on the card.
 *
 * The reason is written as "kind: topic" — "learning: evening energy",
 * "goal: sleep more". The kind says where the answer belongs, and the topic
 * says what the answer is about. A reason without a colon is a topic on its
 * own, and the kind is then the default one.
 */
export function answerTopic(reason: string): { kind: string; topic: string } {
  const text = reason.trim();
  const separator = text.indexOf(':');
  if (separator < 0) return { kind: 'learning', topic: text || 'the question' };
  const kind = text.slice(0, separator).trim().toLowerCase();
  const topic = text.slice(separator + 1).trim();
  return { kind: kind || 'learning', topic: topic || 'the question' };
}

/**
 * The answer as a person wrote it.
 *
 * A single choice is filed by its id, because that is what the card
 * carries, but what the user picked is the label. The memory and the
 * planner both read this, so they read the words the user chose.
 */
export function answerLabel(
  card: QuestionCard,
  answer: QuestionAnswer['answer'],
): string {
  if (typeof answer === 'number') {
    return card.unit ? `${answer} ${card.unit}` : String(answer);
  }
  if (typeof answer === 'string') {
    const option = card.options?.find((entry) => entry.id === answer);
    if (option) return option.label;
    return answer.trim();
  }
  if (Array.isArray(answer)) {
    return answer
      .map((id) => {
        const option = card.options?.find((entry) => entry.id === id);
        return option ? option.label : id;
      })
      .join(', ');
  }
  // A ranking is a record of ids and their places.
  return Object.entries(answer)
    .map(([id, place]) => {
      const option = card.options?.find((entry) => entry.id === id);
      return `${place}. ${option ? option.label : id}`;
    })
    .join(', ');
}

/**
 * The answers the user gave, newest last.
 *
 * plan.md 7.4 — the answer feeds the plan. These are the lines the planner
 * reads, so the question cards are not a conversation that ends in a void.
 */
export interface AnswerNote {
  /** The day the answer was given. */
  date: string;
  prompt: string;
  answer: string;
  reason: string;
}

export function recentAnswers(state: WorldState, limit = ANSWER_HISTORY_LIMIT): AnswerNote[] {
  // The number of answers is a number of answers. `slice(-0)` is
  // `slice(0)`, which is the whole list, so a limit of zero has to be
  // caught before the slice.
  const count = Math.max(0, Math.floor(limit));
  if (count === 0) return [];
  const answers = state.questionAnswers.slice(-count);
  const notes: AnswerNote[] = [];
  for (const entry of answers) {
    const card = findQuestionCard(state, entry.cardId);
    if (!card) continue;
    notes.push({
      // The day the answer was given is a local day. A user east of
      // Greenwich who answers at one in the morning gave that answer on the
      // new day, not on the day before it.
      date: dateKey(new Date(entry.at)),
      prompt: card.prompt,
      answer: answerLabel(card, entry.answer),
      reason: card.reason,
    });
  }
  return notes;
}
