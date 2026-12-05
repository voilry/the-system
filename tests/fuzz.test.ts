/**
 * THE SYSTEM — the day, driven at random.
 *
 * Source of truth: docs/plan.md 5 (the day loop), 7 (the quests, the chains
 * and the sealed content), 14 (the states code owns).
 *
 * The engine is pure, so a day can be played without a phone, a user or a
 * model. This test plays a day: it takes the actions a user can take, in
 * an order nobody would choose, and asks the world after every one of them
 * whether it is still a world.
 *
 * The seed is fixed, so a failure is a failure that can be played again:
 * the same seed, the same day, the same order.
 */

import { describe, expect, it } from 'vitest';

import { mulberry32 } from '../src/engine/economy';
import { worldViolations } from '../src/engine/invariants';
import { dateKey } from '../src/engine/timers';
import {
  acceptInterrupt,
  acceptQuest,
  activatePlan,
  amendPlan,
  answerQuestion,
  buyMarketItem,
  closeDay,
  completeQuest,
  createWorld,
  declineInterrupt,
  declineQuest,
  evaluateSealedEvents,
  expireQuests,
  markMissedDays,
  partialQuest,
  pullGate,
  setOverride,
  skipQuestion,
  startQuest,
  updateSettings,
  useTwoMinuteVersion,
  type WorldState,
} from '../src/engine/world';
import { richPlan } from './fixtures';

/** A moment on the first of January, local time. */
const START = new Date(2026, 0, 1, 7, 0).getTime();
const MINUTE = 60_000;

interface Action {
  name: string;
  run: (state: WorldState, now: number, rng: () => number) => WorldState;
}

/**
 * Every action a day can take.
 *
 * The list is deliberately broad: an action that the engine refuses is just
 * as interesting as one it accepts, because a refusal that changes the
 * world is a bug.
 */
function actions(): Action[] {
  return [
    {
      name: 'accept a quest',
      run: (state, now, rng) => {
        const id = pickQuest(state, rng);
        return id ? acceptQuest(state, id, now) : state;
      },
    },
    {
      name: 'start a quest',
      run: (state, now, rng) => {
        const id = pickQuest(state, rng);
        return id ? startQuest(state, id, now) : state;
      },
    },
    {
      name: 'complete a quest',
      run: (state, now, rng) => {
        const id = pickQuest(state, rng);
        return id ? completeQuest(state, id, now, rng) : state;
      },
    },
    {
      name: 'complete half a quest',
      run: (state, now, rng) => {
        const id = pickQuest(state, rng);
        return id ? partialQuest(state, id, now) : state;
      },
    },
    {
      name: 'dodge a quest',
      run: (state, now, rng) => {
        const id = pickQuest(state, rng);
        return id ? declineQuest(state, id, now) : state;
      },
    },
    {
      name: 'take the two-minute version',
      run: (state, now, rng) => {
        const id = pickQuest(state, rng);
        return id ? useTwoMinuteVersion(state, id, now) : state;
      },
    },
    {
      name: 'expire what is overdue',
      run: (state, now) => expireQuests(state, now),
    },
    {
      name: 'let the day speak',
      run: (state, now) =>
        evaluateSealedEvents(state, {
          now,
          scrollMinutes: 0,
          idleMinutes: 0,
          completions: Object.values(state.questRuntimes).filter(
            (runtime) => runtime.state === 'completed',
          ).length,
          streak: state.economy.streak,
        }),
    },
    {
      name: 'answer the System',
      run: (state, now) => {
        const interrupt = state.interrupts.find((entry) => entry.state === 'shown');
        return interrupt ? acceptInterrupt(state, interrupt.id, now) : state;
      },
    },
    {
      name: 'ignore the System',
      run: (state, now) => {
        const interrupt = state.interrupts.find((entry) => entry.state === 'shown');
        return interrupt ? declineInterrupt(state, interrupt.id, now) : state;
      },
    },
    {
      name: 'answer a card',
      run: (state, now) => {
        const card = state.questionQueue[0];
        if (!card) return state;
        return answerQuestion(state, card, 'morning', now);
      },
    },
    {
      name: 'skip a card',
      run: (state) => {
        const card = state.questionQueue[0];
        return card ? skipQuestion(state, card) : state;
      },
    },
    {
      name: 'close the day',
      run: (state, now) => {
        const date = state.activePlanDate;
        if (!date) return state;
        return closeDay(state, date, undefined, now).state;
      },
    },
    {
      name: 'say the day is lighter',
      run: (state, _now, rng) => {
        const options = ['sick', 'travel', 'exams', 'leave-me-alone'] as const;
        return setOverride(state, options[Math.floor(rng() * options.length)] ?? 'sick');
      },
    },
    {
      name: 'change the hours',
      run: (state, _now, rng) => {
        const wake = rng() > 0.5 ? '07:00' : '09:30';
        const close = rng() > 0.5 ? '21:00' : '23:45';
        return updateSettings(state, { wakeTime: wake, completeDayTime: close });
      },
    },
    {
      name: 'buy something',
      run: (state, now) => {
        const item = state.marketStock.find((entry) => !entry.sold);
        if (!item) return state;
        const result = buyMarketItem(state, item.id, now);
        return result.state;
      },
    },
    {
      name: 'pull from the Gate',
      run: (state, now, rng) => pullGate(state, now, rng),
    },
    {
      name: 'ask the model to rewrite the day',
      run: (state, now) => {
        const date = state.activePlanDate;
        if (!date) return state;
        const next = richPlan({
          id: 'plan-rewrite',
          date,
          focus: 'A smaller day.',
          quests: [
            {
              ...richPlan().quests[0]!,
              id: 'r1',
              title: 'A smaller thing',
              objective: 'Do less of it.',
            },
          ],
        });
        return amendPlan(state, next, now);
      },
    },
    {
      name: 'miss a day',
      run: (state, now) => markMissedDays(state, '2026-01-03', now).state,
    },
  ];
}

function pickQuest(state: WorldState, rng: () => number): string | undefined {
  const ids = Object.keys(state.questRuntimes);
  if (ids.length === 0) return undefined;
  return ids[Math.floor(rng() * ids.length)];
}

describe('a day driven at random', () => {
  it('leaves the world a world after every action', () => {
    const failures: string[] = [];

    for (let seed = 1; seed <= 60; seed += 1) {
      const rng = mulberry32(seed);
      let now = START;
      let state = activatePlan(createWorld(now), richPlan(), now);
      const steps = actions();

      for (let step = 0; step < 60; step += 1) {
        // The clock moves. A day that never moves is not a day.
        now += Math.floor(rng() * 45) * MINUTE;
        const action = steps[Math.floor(rng() * steps.length)];
        if (!action) continue;
        try {
          state = action.run(state, now, rng);
        } catch (error) {
          failures.push(
            `seed ${seed} step ${step}: ${action.name} threw ${error instanceof Error ? error.message : String(error)}`,
          );
          break;
        }
        const violations = worldViolations(state);
        if (violations.length > 0) {
          failures.push(
            `seed ${seed} step ${step}: ${action.name} broke ${violations
              .map((violation) => `${violation.rule} (${violation.detail})`)
              .join('; ')}`,
          );
          break;
        }
      }
    }

    expect(failures).toEqual([]);
  });
});

describe('a week driven at random', () => {
  it('leaves the world a world from one day to the next', () => {
    const failures: string[] = [];

    for (let seed = 1; seed <= 30; seed += 1) {
      const rng = mulberry32(seed * 7 + 1);
      let now = START;
      let state = createWorld(now);
      const steps = actions();

      for (let day = 0; day < 7; day += 1) {
        const date = dateKey(new Date(now));

        // The day before has to be settled before the next one opens: the
        // app's return flow closes it, and the worker closes it when the
        // user is away.
        const open = Object.keys(state.days).find(
          (key) => state.days[key]?.state === 'active',
        );
        if (open) {
          state = closeDay(state, open, undefined, now).state;
        }

        state = activatePlan(state, richPlan({ id: `plan-${day}`, date }), now);

        for (let step = 0; step < 20; step += 1) {
          now += Math.floor(rng() * 45) * MINUTE;
          const action = steps[Math.floor(rng() * steps.length)];
          if (!action) continue;
          try {
            state = action.run(state, now, rng);
          } catch (error) {
            failures.push(
              `seed ${seed} day ${day} step ${step}: ${action.name} threw ${error instanceof Error ? error.message : String(error)}`,
            );
            break;
          }
          const violations = worldViolations(state);
          if (violations.length > 0) {
            failures.push(
              `seed ${seed} day ${day} step ${step}: ${action.name} broke ${violations
                .map((violation) => `${violation.rule} (${violation.detail})`)
                .join('; ')}`,
            );
            if (process.env.FUZZ_DEBUG) {
              console.log('days', JSON.stringify(state.days));
              console.log('runtimes', JSON.stringify(state.questRuntimes));
              console.log(
                'plan quests',
                JSON.stringify(
                  Object.fromEntries(
                    Object.entries(state.plans).map(([key, plan]) => [
                      key,
                      [
                        ...plan.quests.map((quest) => quest.id),
                        ...plan.dungeons.flatMap((dungeon) =>
                          dungeon.floors.map((floor) => floor.id),
                        ),
                      ],
                    ]),
                  ),
                ),
              );
              console.log('history', state.history.map((digest) => digest.date));
            }
            break;
          }
        }

        // The night. The day is closed, the clock moves on, and the days the
        // user was away are marked the way the app marks them.
        now += 14 * 60 * MINUTE;
        state = markMissedDays(state, dateKey(new Date(now)), now).state;
        const violations = worldViolations(state);
        if (violations.length > 0) {
          failures.push(
            `seed ${seed} day ${day}: the night broke ${violations
              .map((violation) => `${violation.rule} (${violation.detail})`)
              .join('; ')}`,
          );
          break;
        }
      }
    }

    expect(failures).toEqual([]);
  });
});
