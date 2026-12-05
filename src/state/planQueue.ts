/**
 * THE SYSTEM — the planning queue.
 *
 * Source of truth: docs/plan.md 6.2 (one model call per window), 6.4 (a
 * mid-day wake is rare and budgeted) and 14.3 (the day's budgets).
 *
 * The app asks the model for a plan from more than one place: the night, the
 * morning, the tick that keeps the day honest, the screen that says there is
 * nothing scheduled. Two rules keep those callers from buying two model
 * calls for the same day.
 *
 * 1. One call at a time. The app is one user on one phone: two model calls
 *    at once would cost the user twice for the same night.
 * 2. One call per day. A request for a day that is already being written
 *    joins that call instead of queueing a second one.
 *
 * The second rule is the one that matters when the model is slow. The tick
 * asks for today's plan every thirty seconds, and a call that takes ninety
 * seconds to time out means the tick queues a call every thirty seconds: the
 * queue grows faster than it drains, and the app calls the model forever
 * without ever writing a day. A request that joins the call in flight costs
 * nothing and ends when the call ends.
 *
 * Pure TypeScript, so the rule can be held by a test without a renderer.
 */

/** A task that writes the plan for one day. */
export type PlanTask = () => Promise<void>;

export class PlanQueue {
  /** The call at the end of the line: the one every other call waits for. */
  private tail: Promise<void> | undefined;
  /** The call in flight for each day. */
  private readonly byDate = new Map<string, Promise<void>>();

  /** True when a call for the day is already running or waiting. */
  isRunning(date: string): boolean {
    return this.byDate.has(date);
  }

  /** How many days are waiting or running. */
  get size(): number {
    return this.byDate.size;
  }

  /**
   * Run the task for a day.
   *
   * A call for a day that is already in flight is joined: the caller waits
   * for that call and shares its result, and no second call is made. A call
   * for another day waits for the one in flight and then runs.
   */
  run(date: string, task: PlanTask): Promise<void> {
    const existing = this.byDate.get(date);
    if (existing) return existing;

    const previous = this.tail;
    const next = (async () => {
      if (previous) {
        try {
          await previous;
        } catch {
          // The call that ran before stands or falls on its own. This one
          // still runs.
        }
      }
      await task();
    })();

    this.tail = next;
    this.byDate.set(date, next);

    const settle = (): void => {
      if (this.byDate.get(date) === next) this.byDate.delete(date);
      if (this.tail === next) this.tail = undefined;
    };
    void next.then(settle, settle);

    return next;
  }
}
