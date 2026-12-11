/**
 * THE SYSTEM — the question cards.
 *
 * Source of truth: docs/plan.md 7.4 ("Each card carries a hidden reason
 * ('learning: evening energy') so the answer is filed to the right memory
 * location. The user taps, the answer is stored, and it feeds the plan.").
 *
 * These are the rules around an answer: what the user picked is what is
 * filed, the reason says where it is filed, and the next plan reads it.
 */

import { describe, expect, it } from 'vitest';

import { answerLabel, answerTopic, findQuestionCard, recentAnswers } from '../src/engine/questions';
import { dateKey } from '../src/engine/timers';
import type { QuestionCard } from '../src/engine/types';
import { answerQuestion, createWorld } from '../src/engine/world';
import { journalAnswer } from '../src/memory/journal';
import { createMemoryFiles, migrateMemory } from '../src/memory/files';
import { validPlan } from './fixtures';

const NOW = new Date(2026, 0, 1, 7, 0).getTime();

const choice: QuestionCard = {
  id: 'c1',
  type: 'single-choice',
  prompt: 'When are you most awake?',
  options: [
    { id: 'morning', label: 'Morning' },
    { id: 'night', label: 'Night' },
  ],
  reason: 'learning: evening energy',
};

function worldWithCard(card: QuestionCard = choice) {
  const world = createWorld(NOW);
  const plan = validPlan({ questionCards: [card] });
  world.plans[plan.date] = plan;
  world.activePlanDate = plan.date;
  return world;
}

describe('the answer', () => {
  it('is the label the user picked, not the id', () => {
    expect(answerLabel(choice, 'morning')).toBe('Morning');
  });

  it('joins the labels of a multi-select', () => {
    const card: QuestionCard = { ...choice, type: 'multi-select' };
    expect(answerLabel(card, ['morning', 'night'])).toBe('Morning, Night');
  });

  it('carries the unit of a slider', () => {
    const card: QuestionCard = { ...choice, type: 'slider', unit: 'hours' };
    expect(answerLabel(card, 7)).toBe('7 hours');
  });

  it('keeps the order of a ranking', () => {
    const card: QuestionCard = { ...choice, type: 'ranking' };
    expect(answerLabel(card, { night: 1, morning: 2 })).toBe('1. Night, 2. Morning');
  });

  it('keeps free text as it was written', () => {
    const card: QuestionCard = { ...choice, type: 'short-text' };
    expect(answerLabel(card, '  too tired after work  ')).toBe('too tired after work');
  });
});

describe('the hidden reason', () => {
  it('names the kind and the topic', () => {
    expect(answerTopic('learning: evening energy')).toEqual({
      kind: 'learning',
      topic: 'evening energy',
    });
  });

  it('falls back to a learning when there is no kind', () => {
    expect(answerTopic('evening energy')).toEqual({
      kind: 'learning',
      topic: 'evening energy',
    });
  });
});

describe('the filing', () => {
  it('writes the answer where the reason says', () => {
    const files = createMemoryFiles(NOW);
    const filed = journalAnswer(files, choice, 'Morning', NOW);
    const answers = filed.find((file) => file.path === 'user/answers.md');
    expect(answers?.body).toContain('- evening energy: Morning');
  });

  it('files a goal where a goal belongs', () => {
    const files = createMemoryFiles(NOW);
    const card: QuestionCard = { ...choice, reason: 'goal: sleep more' };
    const filed = journalAnswer(files, card, 'Sleep more', NOW);
    const goals = filed.find((file) => file.path === 'user/goals.md');
    expect(goals?.body).toContain('- sleep more: Sleep more');
    const answers = filed.find((file) => file.path === 'user/answers.md');
    expect(answers?.body).not.toContain('sleep more');
  });

  it('keeps the rest of the file untouched', () => {
    const files = createMemoryFiles(NOW);
    const before = files.find((file) => file.path === 'user/answers.md')?.body ?? '';
    const filed = journalAnswer(files, choice, 'Morning', NOW);
    const after = filed.find((file) => file.path === 'user/answers.md')?.body ?? '';
    expect(after.startsWith(before.trim())).toBe(true);
  });

  it('keeps an answer that names a file the app rewrites', () => {
    // The profile file and the needs map are the mirror of the world, and
    // the app rewrites them. An answer filed there was wiped by the next
    // write, so it goes to the answers log instead.
    const files = createMemoryFiles(NOW);
    const card: QuestionCard = { ...choice, reason: 'works: evening walks' };
    const filed = journalAnswer(files, card, 'Evening walks', NOW);
    const answers = filed.find((file) => file.path === 'user/answers.md');
    expect(answers?.body).toContain('- evening walks: Evening walks');
    const profile = filed.find((file) => file.path === 'user/profile.md');
    expect(profile?.body).not.toContain('Evening walks');
  });
});

describe('the card', () => {
  it('is found in the plan that wrote it', () => {
    const world = worldWithCard();
    expect(findQuestionCard(world, 'c1')?.prompt).toBe('When are you most awake?');
  });

  it('is found in a sealed event too', () => {
    const world = createWorld(NOW);
    const plan = validPlan({
      sealed: [
        {
          id: 's1',
          kind: 'question',
          window: { start: '06:00', end: '12:00' },
          question: choice,
        },
      ],
    });
    world.plans[plan.date] = plan;
    expect(findQuestionCard(world, 'c1')?.id).toBe('c1');
  });

  it('is not found when it does not exist', () => {
    expect(findQuestionCard(createWorld(NOW), 'nope')).toBeUndefined();
  });
});

describe('what the plan reads', () => {
  it('gets the answers the user gave', () => {
    const world = answerQuestion(worldWithCard(), 'c1', 'morning', NOW);
    const notes = recentAnswers(world);
    expect(notes).toHaveLength(1);
    expect(notes[0]?.answer).toBe('Morning');
    expect(notes[0]?.prompt).toBe('When are you most awake?');
  });

  it('gets only the last answers', () => {
    // Fourteen different cards over fourteen days. The same card twice is
    // one answer, not two.
    let world = createWorld(NOW);
    for (let index = 0; index < 14; index += 1) {
      const card: QuestionCard = { ...choice, id: `c${index}` };
      const date = `2026-01-${String(index + 1).padStart(2, '0')}`;
      world.plans[date] = validPlan({ date, questionCards: [card] });
      world = answerQuestion(world, card.id, 'morning', NOW + index);
    }
    expect(recentAnswers(world)).toHaveLength(10);
    expect(recentAnswers(world, 3)).toHaveLength(3);
  });

  it('is filed once, even when the card is opened twice', () => {
    // A card that is opened twice is one answer. The planner reads the
    // answers as a record of what the user said.
    let world = answerQuestion(worldWithCard(), 'c1', 'morning', NOW);
    world = answerQuestion(world, 'c1', 'night', NOW + 1000);
    expect(world.questionAnswers).toHaveLength(1);
    expect(world.questionAnswers[0]?.answer).toBe('morning');
    expect(recentAnswers(world)).toHaveLength(1);
  });

  it('leaves the queue even when the answer is refused', () => {
    let world = answerQuestion(worldWithCard(), 'c1', 'morning', NOW);
    world = { ...world, questionQueue: ['c1'] };
    world = answerQuestion(world, 'c1', 'night', NOW + 1000);
    expect(world.questionQueue).not.toContain('c1');
  });

  it('gets no answers at all when the limit is zero', () => {
    // `slice(-0)` is `slice(0)`, which is the whole list. A limit of zero is
    // a limit of zero.
    const world = answerQuestion(worldWithCard(), 'c1', 'morning', NOW);
    expect(recentAnswers(world, 0)).toHaveLength(0);
    expect(recentAnswers(world, -3)).toHaveLength(0);
  });

  it('files the answer under the local day', () => {
    // The day the user answered is their day, not the day it was in
    // Greenwich. An answer given late at night east of Greenwich belongs to
    // the new day.
    const at = new Date(2026, 0, 1, 23, 30).getTime();
    const world = answerQuestion(worldWithCard(), 'c1', 'morning', at);
    const notes = recentAnswers(world);
    expect(notes[0]?.date).toBe(dateKey(new Date(at)));
  });
});

describe('the memory files', () => {
  it('gain a file that a later version added', () => {
    const files = createMemoryFiles(NOW).filter((file) => file.path !== 'user/answers.md');
    const migrated = migrateMemory(files);
    expect(migrated.some((file) => file.path === 'user/answers.md')).toBe(true);
  });

  it('keep the files the user already had', () => {
    const files = createMemoryFiles(NOW);
    expect(migrateMemory(files)).toHaveLength(files.length);
  });
});
