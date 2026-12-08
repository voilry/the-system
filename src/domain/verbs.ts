/**
 * THE SYSTEM — the verbs.
 *
 * The store owns the IO: it reads the device, it calls the model and it
 * writes the world down. The engine owns the world: every change to it is a
 * pure function over the state. What is left in between is the set of
 * decisions the verbs make before they act — whether the day can close,
 * whether an answer is a new one, whether the day has to bend.
 *
 * Those decisions used to live in the store, where nothing could ask about
 * them and the screens could only trust them. They live here, pure, so a
 * test can hold them and so the screen and the store cannot drift apart.
 */

import type { QuestionCard, UserOverride } from '../engine/types';
import { findQuestionCard } from '../engine/questions';
import { answerQuestion, applyOverride, type QuestionAnswer, type WorldState } from '../engine/world';

/**
 * Can this day still be closed?
 *
 * plan.md 5.2 — the day is sealed by the close, and a day is closed once.
 * The engine refuses a second close, so the screen must not run a ceremony
 * for a day that is already sealed, and the device must not be read for one.
 *
 * Only an active day can close. A day that was never opened was missed, not
 * closed, and a day that is already closed has had its signals read on the
 * day it closed.
 */
export function dayCanClose(state: WorldState, date: string): boolean {
  const day = state.days[date];
  if (!state.plans[date] || !day) return false;
  return day.state === 'active';
}

export interface AnswerVerb {
  /** The world after the answer. */
  state: WorldState;
  /** True when the world took a new answer. */
  fresh: boolean;
  /** The card that was answered, when it can be found. */
  card?: QuestionCard;
  /** The answer as the world filed it: the engine caps a long answer. */
  filed?: QuestionAnswer['answer'];
}

/**
 * The user answered a card.
 *
 * plan.md 7.4 — a card is asked once and the answer that counts has been
 * given. The engine refuses a second answer to the same card, so the memory
 * must refuse it too: the planner reads the memory, and a second line there
 * says the user answered twice.
 *
 * The answer is read back from the world, not from what was typed: the
 * engine caps a long answer, and the memory has to hold the same words the
 * world holds.
 */
export function answerVerb(
  state: WorldState,
  cardId: string,
  answer: QuestionAnswer['answer'],
  now: number,
): AnswerVerb {
  const fresh = !state.questionAnswers.some((entry) => entry.cardId === cardId);
  const next = answerQuestion(state, cardId, answer, now);
  if (!fresh) return { state: next, fresh: false };
  const card = findQuestionCard(next, cardId);
  const filed = next.questionAnswers.find((entry) => entry.cardId === cardId)?.answer;
  return {
    state: next,
    fresh: true,
    ...(card ? { card } : {}),
    ...(filed !== undefined ? { filed } : {}),
  };
}

export interface OverrideVerb {
  /** The world after the user's word. */
  state: WorldState;
  /**
   * True when the model should be asked to rewrite the day.
   *
   * The rewrite is the model's wake and the day's budget is the model's.
   * The day itself has already bent either way.
   */
  rewrite: boolean;
  /** Why the model was not asked, when it was not. */
  reason?: string;
}

/**
 * The user set an override, and the day answers.
 *
 * plan.md 14.2 — the System must respect the user's overrides, with or
 * without a model behind it. plan.md 6.3b — when the model cannot be
 * reached, code runs a scaled-down version of the day so the world never
 * goes dark.
 *
 * The day bends first and always: the code floor is the answer the user is
 * owed. The model's rewrite is a refinement on top of it, and a model that
 * never answers leaves the lighter day in place rather than the day the user
 * said they could not do.
 */
export function overrideVerb(
  state: WorldState,
  override: UserOverride | undefined,
  date: string,
  now: number,
  hasModel: boolean,
): OverrideVerb {
  const next = applyOverride(state, override, date, now);
  if (!override) {
    return { state: next, rewrite: false, reason: 'the override was cleared' };
  }
  if (!hasModel) {
    return { state: next, rewrite: false, reason: 'there is no model to rewrite the day' };
  }
  return { state: next, rewrite: true };
}
