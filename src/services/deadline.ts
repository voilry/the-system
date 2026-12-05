/**
 * THE SYSTEM — bounded waits.
 *
 * Some of the calls the day depends on go out to the device: the usage
 * digest, the health summary, the notification that rides along with an
 * interrupt, the overlay that takes the screen over. A promise that never
 * settles is not an error — it is a promise that never settles, and the thing
 * waiting for it waits forever.
 *
 * The day cannot be held hostage by a bridge that does not answer. Every such
 * wait is bounded: when the answer does not come in time, the wait ends and
 * the day carries on without it. The digest is a summary; the notification is
 * a nudge; the overlay is the strongest path and the takeover is the one that
 * always works. None of them is worth a day that cannot be closed.
 */

/** How long a device call is given before the day carries on without it. */
export const DEFAULT_DEADLINE_MS = 4000;

/**
 * Wait for a promise, with a deadline.
 *
 * The fallback is what the caller gets when the answer does not come in
 * time. It is written by the caller, so the fallback is the shape the caller
 * already knows how to read — a refused digest, a false overlay, an empty
 * line.
 */
export async function withDeadline<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const guard = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  try {
    // A rejection after the deadline has already answered is handled here:
    // the race attaches to both promises, so nothing is left unhandled.
    return await Promise.race([work, guard]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
