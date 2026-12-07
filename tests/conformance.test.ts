/**
 * THE SYSTEM — the conformance pass.
 *
 * Source of truth: docs/plan.md 14.2 ("States (owned by code; the AI reads,
 * it does not set)") and §13 ("A rule the engine cannot run is not in the
 * schema").
 *
 * Two things are held here.
 *
 * The first is the plan's own state machine. The table in
 * `src/engine/stateMachines.ts` says where a plan may go, and for a long
 * time the engine wrote the new state by hand and the table was a document
 * nobody ran. A rule that is written down and not run is a rule that is
 * broken by the next edit, so the engine asks the table now and the test
 * asks the engine.
 *
 * The second is that nothing is exported that nothing reads. A module that
 * exports a helper no screen and no test uses is a rule nobody runs: the
 * copy of a rule that lives beside the real one, waiting to drift.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { activatePlan, amendPlan, applyWeeklyReview, closeDay, createWorld } from '../src/engine/world';
import { canTransitionPlan, transitionPlan } from '../src/engine/stateMachines';
import type { Plan, WeeklyReviewOutput } from '../src/engine/types';
import { validPlan } from './fixtures';

const ROOT = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe("the plan's own state machine", () => {
  it('moves the plan the way the table says', () => {
    // plan.md 14.2 — the plan moves validated → active → amended → closed.
    expect(canTransitionPlan('validated', 'active')).toBe(true);
    expect(canTransitionPlan('active', 'amended')).toBe(true);
    expect(canTransitionPlan('amended', 'closed')).toBe(true);
    expect(canTransitionPlan('closed', 'active')).toBe(false);
    expect(canTransitionPlan('drafting', 'active')).toBe(false);
  });

  it('takes the plan through its states when the day runs', () => {
    const start = new Date(2026, 0, 1, 7, 0).getTime();
    const plan = validPlan({ date: '2026-01-01' });
    const world = createWorld(start);
    world.plans[plan.date] = plan;

    const live = activatePlan(world, plan, start);
    expect(live.plans[plan.date]?.state).toBe('active');

    const amended = amendPlan(live, validPlan({ date: '2026-01-01', id: 'plan-2' }), start + 1000);
    expect(amended.plans[plan.date]?.state).toBe('amended');

    const closed = closeDay(amended, '2026-01-01', undefined, start + 2000);
    expect(closed.state.plans['2026-01-01']?.state).toBe('closed');
  });

  it('refuses to put a closed plan back on the stage', () => {
    // The day goes live once and a plan that is closed stays closed. The
    // engine used to write "active" by hand and the day would have opened a
    // second time over the work the user had already done.
    const start = new Date(2026, 0, 1, 7, 0).getTime();
    const plan = validPlan({ date: '2026-01-01' });
    const world = createWorld(start);
    world.plans[plan.date] = plan;

    const live = activatePlan(world, plan, start);
    const closed = closeDay(live, '2026-01-01', undefined, start + 1000);
    const reopened = activatePlan(closed.state, plan, start + 2000);

    expect(reopened).toBe(closed.state);
    expect(reopened.plans[plan.date]?.state).toBe('closed');
  });

  it('says why a move is refused', () => {
    const refused = transitionPlan('closed', 'active');
    expect(refused.ok).toBe(false);
    expect(refused.state).toBe('closed');
  });
});

describe('the dead code audit', () => {
  /**
   * The names the app exports.
   *
   * Only the values are checked: a type is a promise about a shape and costs
   * nothing to keep, but a function nobody calls is a rule that runs
   * nowhere.
   */
  const SOURCES = [...walk(join(ROOT, 'app')), ...walk(join(ROOT, 'src'))]
    .filter(
      // The theme's barrel re-exports the parts on purpose; a name that is
      // mentioned only there is still dead.
      (file) => !file.endsWith(join('theme', 'index.ts')),
    )
    .map((file) => ({ file, text: readFileSync(file, 'utf8') }));

  const EVERYTHING = [
    ...walk(join(ROOT, 'app')),
    ...walk(join(ROOT, 'src')),
    ...walk(join(ROOT, 'tests')),
  ].map((file) => ({ file, text: readFileSync(file, 'utf8') }));

  it('exports nothing that nothing reads', () => {
    const dead: string[] = [];
    for (const source of SOURCES) {
      const names = [
        ...source.text.matchAll(/export (?:async )?(?:function|const|class) (\w+)/g),
      ].map((match) => match[1] ?? '');
      for (const name of names) {
        if (!name) continue;
        const pattern = new RegExp(`\\b${name}\\b`, 'g');
        const uses = EVERYTHING.reduce((count, other) => {
          const occurrences = other.text.match(pattern)?.length ?? 0;
          // The declaration itself does not count as a use.
          return count + (other.file === source.file ? Math.max(0, occurrences - 1) : occurrences);
        }, 0);
        if (uses === 0) dead.push(`${relative(ROOT, source.file)}: ${name}`);
      }
    }
    expect(dead).toEqual([]);
  }, 60_000);
});

describe('the plan that never reaches the stage', () => {
  it('keeps a staged plan waiting for its date', () => {
    // A plan written ahead of its date waits in the book, and the day opens
    // when the user comes back for it.
    const plan: Plan = validPlan({ date: '2026-01-02' });
    const world = createWorld(new Date(2026, 0, 1, 7, 0).getTime());
    world.plans[plan.date] = plan;

    expect(world.plans[plan.date]?.state).toBe('validated');
    expect(world.activePlanDate).toBeUndefined();
  });
});

describe('the week the review read', () => {
  it('marks the plans the review covered', () => {
    // plan.md 14.2 — a plan moves to `reviewed` when the weekly review has
    // read it. The state was in the table and in the type and nothing ever
    // reached it, so the week a plan belongs to was invisible to the world.
    const start = new Date(2026, 0, 1, 7, 0).getTime();
    const plan = validPlan({ date: '2026-01-01' });
    const world = createWorld(start);
    world.plans[plan.date] = plan;

    const live = activatePlan(world, plan, start);
    const closed = closeDay(live, '2026-01-01', undefined, start + 1000);
    expect(closed.state.plans['2026-01-01']?.state).toBe('closed');

    const output: WeeklyReviewOutput = { needsMap: [], stats: [], titles: [], sets: [] };
    const reviewed = applyWeeklyReview(closed.state, output, '2026-01-02', ['2026-01-01']);
    expect(reviewed.plans['2026-01-01']?.state).toBe('reviewed');
    expect(reviewed.lastReviewAt).toBe('2026-01-02');
  });

  it('leaves a plan that was not reviewed alone', () => {
    const start = new Date(2026, 0, 1, 7, 0).getTime();
    const plan = validPlan({ date: '2026-01-01' });
    const world = createWorld(start);
    world.plans[plan.date] = plan;

    const live = activatePlan(world, plan, start);
    const closed = closeDay(live, '2026-01-01', undefined, start + 1000);

    const output: WeeklyReviewOutput = { needsMap: [], stats: [], titles: [], sets: [] };
    const reviewed = applyWeeklyReview(closed.state, output, '2026-01-02', ['2026-01-08']);
    expect(reviewed.plans['2026-01-01']?.state).toBe('closed');
  });
});
