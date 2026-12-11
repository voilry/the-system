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
  reads: 0,
  onRead: undefined as
    | ((read: number, base: { world: unknown; memory: unknown }) => {
        bundle: { world: unknown; memory: unknown } | null;
        status: string;
      })
    | undefined,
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
  // The device holds one copy of the world: a read gives back what was
  // written last.
  loadWorld: vi.fn(async () => {
    const last = worker.saved[worker.saved.length - 1];
    const base = last
      ? { world: last.world, memory: last.memory }
      : { world: worker.world, memory: worker.memory };
    worker.reads += 1;
    if (worker.onRead) return worker.onRead(worker.reads, base);
    return { bundle: base, status: 'ok' };
  }),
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
    worker.reads = 0;
    worker.onRead = undefined;
    worker.world = openWorld(true);
    worker.memory = createMemoryFiles(NOW);
    worker.planNextDay.mockClear();
    worker.planNextDay.mockImplementation(async () => {
      throw new Error('the model is unreachable');
    });
  });

  /** What the device holds after the worker has run. */
  function lastWorld(): WorldState {
    const saved = worker.saved[worker.saved.length - 1];
    if (!saved) throw new Error('the worker wrote nothing down');
    return saved.world as WorldState;
  }

  it('closes the day even when the model cannot be reached', async () => {
    // The day was lived. The model being down is the model's problem: a
    // planning failure never costs the user a day.
    const result = await runWorker();

    expect(result).toBe(1);
    expect(lastWorld().days[TODAY]?.state).toBe('closed');
  });

  it('writes the close down before it asks the model', async () => {
    // The model call can take a minute, and a background task that is killed
    // mid-call must not take the closed day with it. The first write is the
    // closed day, and it happens before the model is asked anything.
    const order: string[] = [];
    worker.planNextDay.mockImplementation(async () => {
      order.push(`the model was asked after ${worker.saved.length} writes`);
      throw new Error('the model is unreachable');
    });

    await runWorker();

    const first = worker.saved[0]?.world as WorldState;
    expect(first.days[TODAY]?.state).toBe('closed');
    // The close is on the device before the call starts.
    expect(order).toEqual(['the model was asked after 1 writes']);
    expect(worker.saved).toHaveLength(2);
  });

  it('does not throw away what the app wrote while the model was thinking', async () => {
    // The call takes a minute. The app may have written the world in the
    // meantime: a setting changed, a quest cleared. The worker's copy is
    // stale, and saving it would throw the user's work away.
    worker.planNextDay.mockImplementation(async () => {
      const closed = worker.saved[worker.saved.length - 1]?.world as WorldState;
      worker.saved.push({
        world: { ...closed, settings: { ...closed.settings, wakeTime: '05:00' } },
        memory: worker.memory,
      });
      throw new Error('the model is unreachable');
    });

    await runWorker();

    // The setting the app changed is still there, and the next day was
    // written on top of it.
    expect(lastWorld().settings.wakeTime).toBe('05:00');
    expect(lastWorld().plans[TOMORROW]).toBeDefined();
  });

  it('leaves the world alone when the app has the day open again', async () => {
    // The app is in front of the user and it owns the world. The worker puts
    // nothing down over it.
    worker.planNextDay.mockImplementation(async () => {
      const open = openWorld(true);
      worker.saved.push({ world: open, memory: worker.memory });
      throw new Error('the model is unreachable');
    });

    await runWorker();

    expect(worker.saved).toHaveLength(2);
    expect(lastWorld().days[TODAY]?.state).toBe('active');
    expect(lastWorld().plans[TOMORROW]).toBeUndefined();
  });

  it('writes the next day when the model cannot be reached', async () => {
    // plan.md 6.3b — the world never goes dark. The starter plan runs the
    // next day.
    await runWorker();

    expect(lastWorld().plans[TOMORROW]).toBeDefined();
    expect(lastWorld().plans[TOMORROW]?.state).toBe('validated');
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

    expect(lastWorld().plans[TOMORROW]?.focus).toBe(written.focus);
    expect(lastWorld().plans[addDaysKey(TOMORROW, 1)]).toBeDefined();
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

    // Nothing was written at all. The worker had nothing to say, and the
    // app owns the file: a worker that writes its old copy back over the
    // world throws away whatever the app wrote in the meantime.
    expect(worker.saved).toHaveLength(0);
  });

  it('writes nothing back when the auto-run time has not come', async () => {
    // The same early exit, with the app's own work in the file. The worker
    // must not put its older copy over it.
    const world = openWorld(true);
    worker.world = {
      ...world,
      settings: { ...world.settings, autoRunTime: '24:00' },
    };

    await runWorker();

    expect(worker.saved).toHaveLength(0);
  });

  it('marks the missed days on the world that is on the device', async () => {
    // No day was open, so the only thing the worker has to say is the days
    // the user was away. It says it on the world that is on the device now,
    // not on the copy it started with.
    const away = addDaysKey(TODAY, -2);
    const world = activatePlan(createWorld(NOW), validPlan({ id: 'plan-old', date: away }), NOW);
    worker.world = {
      ...world,
      settings: { ...world.settings, autoRun: true, autoRunTime: '00:00' },
      days: {
        ...world.days,
        [away]: { ...world.days[away]!, state: 'closed' },
      },
    };

    await runWorker();

    expect(worker.saved.length).toBeGreaterThan(0);
    const written = lastWorld();
    // The day the user never opened is gone.
    expect(written.days[addDaysKey(TODAY, -1)]?.state).toBe('missed');
  });

  it('keeps what the app wrote while the worker was away', async () => {
    // The app writes the world while the worker is thinking. The worker's
    // last write is made on the world that is on the device, so the app's
    // change survives.
    const away = addDaysKey(TODAY, -2);
    const world = activatePlan(createWorld(NOW), validPlan({ id: 'plan-old', date: away }), NOW);
    worker.world = {
      ...world,
      settings: { ...world.settings, autoRun: true, autoRunTime: '00:00' },
      days: {
        ...world.days,
        [away]: { ...world.days[away]!, state: 'closed' },
      },
    };
    // The app writes the world after the worker has read it.
    worker.onRead = (read, base) => {
      if (read !== 2) return { bundle: base, status: 'ok' };
      const changed = base.world as WorldState;
      return {
        bundle: {
          world: { ...changed, settings: { ...changed.settings, wakeTime: '05:00' } },
          memory: base.memory,
        },
        status: 'ok',
      };
    };

    await runWorker();

    // The setting the app changed is still there.
    expect(lastWorld().settings.wakeTime).toBe('05:00');
  });

  it('writes down what the night cost', async () => {
    // plan.md 14.3 — the token budget. The night that runs in the background
    // is a night like any other, and what it cost is written on the world
    // that is saved. A budget that only counts the calls the app made is not
    // a budget.
    const written = validPlan({ date: TOMORROW });
    worker.planNextDay.mockImplementation(async () => ({
      ok: true,
      plan: written,
      plans: [written],
      issues: [],
      usedFallback: false,
      attempts: 1,
      spent: {
        promptTokens: 5200,
        completionTokens: 1800,
        totalTokens: 7000,
        calls: 1,
      },
    }));

    await runWorker();

    expect(lastWorld().tokens?.dayTokens).toBe(7000);
    expect(lastWorld().tokens?.calls).toBe(1);
  });

  it('keeps the notes of the plan it wrote', async () => {
    // The notes are what the app says about the model's answer. The next
    // night reads them, so they have to survive the worker: they used to be
    // written on the copy the task started with, which was thrown away when
    // the world was read again.
    const written = validPlan({ date: TOMORROW });
    worker.planNextDay.mockImplementation(async () => ({
      ok: true,
      plan: written,
      plans: [written],
      issues: [],
      notes: ['The focus line was too long.'],
      usedFallback: false,
      attempts: 1,
    }));

    await runWorker();

    expect(lastWorld().planNotes).toEqual(['The focus line was too long.']);
  });

  it('is the task the app registers', () => {
    expect(AUTO_RUN_TASK).toBe('the-system-auto-run');
  });
});
