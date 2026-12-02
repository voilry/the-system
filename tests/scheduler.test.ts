/**
 * THE SYSTEM — the auto-run worker.
 *
 * Source of truth: docs/plan.md 5.4 ("The user can set a background auto-run
 * time in Settings so the nightly step happens on its own... This is a
 * best-effort convenience... Complete Day is always the fallback") and 6.3b
 * ("the world never goes dark").
 *
 * The worker runs with no React context: it reads the world off the device,
 * closes the day, writes the next one and puts both back. Two things have to
 * hold whatever happens: a closed day is never lost, and a day is never
 * closed against the user's wishes.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const worker = vi.hoisted(() => ({
  task: undefined as ((...args: unknown[]) => Promise<number>) | undefined,
  world: undefined as unknown,
  memory: undefined as unknown,
  saved: [] as Array<{ world: unknown; memory: unknown }>,
  planNextDay: vi.fn(async (): Promise<unknown> => {
    throw new Error('the model is unreachable');
  }),
}));

vi.mock('expo-task-manager', () => ({
  defineTask: vi.fn((_name: string, fn: (...args: unknown[]) => Promise<number>) => {
    worker.task = fn;
  }),
  isTaskRegisteredAsync: vi.fn(async () => false),
}));

vi.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 1, Failed: 0 },
  registerTaskAsync: vi.fn(async () => undefined),
  unregisterTaskAsync: vi.fn(async () => undefined),
}));

vi.mock('../src/state/persistence', () => ({
  loadWorld: vi.fn(async () => ({ world: worker.world, memory: worker.memory })),
  loadProviderSettings: vi.fn(async () => ({
    baseUrl: 'https://api.example.com/v1',
    apiKey: 'sk-test',
    model: 'a-model',
    maxTokens: 4096,
    temperature: 0.8,
  })),
  saveWorld: vi.fn(async (world: unknown, memory: unknown) => {
    worker.saved.push({ world, memory });
  }),
}));

vi.mock('../src/ai/client', () => ({
  providerReady: vi.fn(() => true),
}));

vi.mock('../src/ai/planner', () => ({
  planNextDay: worker.planNextDay,
}));

import { createMemoryFiles } from '../src/memory/files';
import { activatePlan, createWorld, type WorldState } from '../src/engine/world';
import { addDaysKey, dateKey } from '../src/engine/timers';
import { validPlan } from './fixtures';
import { AUTO_RUN_TASK } from '../src/services/scheduler';

const NOW = Date.now();
const TODAY = dateKey(new Date(NOW));
const TOMORROW = addDaysKey(TODAY, 1);

function openWorld(autoRun: boolean): WorldState {
  const plan = validPlan({ id: 'plan-today', date: TODAY });
  const world = activatePlan(createWorld(NOW), plan, NOW);
  return {
    ...world,
    settings: { ...world.settings, autoRun, autoRunTime: '00:00' },
  };
}

async function runWorker(): Promise<number> {
  if (!worker.task) throw new Error('the worker was never defined');
  return worker.task();
}

describe('the auto-run worker', () => {
  beforeEach(() => {
    worker.saved = [];
    worker.world = openWorld(true);
    worker.memory = createMemoryFiles(NOW);
    worker.planNextDay.mockClear();
    worker.planNextDay.mockImplementation(async () => {
      throw new Error('the model is unreachable');
    });
  });

  it('closes the day even when the model cannot be reached', async () => {
    // The day was lived. The model being down is the model's problem: a
    // planning failure never costs the user a day.
    const result = await runWorker();

    expect(result).toBe(1);
    expect(worker.saved).toHaveLength(1);
    const saved = worker.saved[0]?.world as WorldState;
    expect(saved.days[TODAY]?.state).toBe('closed');
  });

  it('writes the next day when the model cannot be reached', async () => {
    // plan.md 6.3b — the world never goes dark. The starter plan runs the
    // next day.
    await runWorker();

    const saved = worker.saved[0]?.world as WorldState;
    expect(saved.plans[TOMORROW]).toBeDefined();
    expect(saved.plans[TOMORROW]?.state).toBe('validated');
  });

  it('fills in the day the model did not write', async () => {
    // The model answered with one day of a two-day request. The night that
    // was written in the background is the night the app would have written:
    // both days are in the book.
    const world = openWorld(true);
    worker.world = {
      ...world,
      settings: { ...world.settings, planLengthDays: 2 },
    };
    const written = validPlan({ date: TOMORROW });
    worker.planNextDay.mockImplementation(async () => ({
      ok: true,
      plan: written,
      plans: [written],
      issues: [],
      usedFallback: false,
      attempts: 1,
    }));

    await runWorker();

    const saved = worker.saved[0]?.world as WorldState;
    expect(saved.plans[TOMORROW]?.focus).toBe(written.focus);
    expect(saved.plans[addDaysKey(TOMORROW, 1)]).toBeDefined();
  });

  it('does not close anything when the user turned auto-run off', async () => {
    // A device that kept the worker registered after the user turned it off
    // still runs the task for a while. The setting is the truth.
    worker.world = openWorld(false);

    const result = await runWorker();

    expect(result).toBe(1);
    expect(worker.saved).toHaveLength(0);
  });

  it('does not close the day before the auto-run time', async () => {
    const world = openWorld(true);
    worker.world = {
      ...world,
      // The worker compares wall-clock minutes against the setting. The last
      // minute of the day is never reached, so the day is never closed here,
      // whatever time the test runs at.
      settings: { ...world.settings, autoRunTime: '24:00' },
    };

    await runWorker();

    // The world was written back untouched: no day was closed.
    const saved = worker.saved[0]?.world as WorldState | undefined;
    expect(saved?.days[TODAY]?.state).toBe('active');
  });

  it('is the task the app registers', () => {
    expect(AUTO_RUN_TASK).toBe('the-system-auto-run');
  });
});
