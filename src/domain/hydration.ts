/**
 * THE SYSTEM — what the app knows before it opens.
 *
 * Source of truth: docs/plan.md 16.1 (the app is offline-first: the world
 * and the memory are stored on the device and the stored plan runs without a
 * model call) and docs/design.md 15.11 (the Space never shows a state the
 * app did not read).
 *
 * The world is the user's history. A screen that draws before the world has
 * been read draws a state that was never true: an empty shelf, a level of
 * one, a line that says nothing is scheduled. The app is held on the splash
 * until the read ends, and these are the rules that decide what the read
 * means and what the app may do with it.
 *
 * The statuses are kept apart on purpose. A first run, a broken file, a
 * device that would not answer and a read that did not come back are four
 * different things, and they lead to two different answers: open the app on
 * a world of its own, or open it on nothing and say so.
 */

/** How the read of the world ended. */
export type WorldReadStatus =
  /** The read is still running. Nothing may be drawn from it yet. */
  | 'loading'
  /** The world was read. */
  | 'ok'
  /** There was nothing on the device. This is a first run. */
  | 'empty'
  /** The file was there and could not be understood. It can be replaced. */
  | 'corrupt'
  /** The device would not answer. The file may be perfectly good. */
  | 'unreadable'
  /** The read did not come back in time. The file may be perfectly good. */
  | 'timeout';

/**
 * The world in memory is the user's world.
 *
 * A first run has an empty world and it is the user's world: there is
 * nothing to lose and the day can run. A broken file has an empty world and
 * it is the user's world too — the file could not be understood and nothing
 * in it could be kept.
 *
 * A device that would not answer and a read that did not come back are
 * different: the app is running on a world that is not the user's. Nothing
 * may be planned on it, marked on it, or written over the file that may
 * still be there.
 */
export function worldIsPresent(status: WorldReadStatus): boolean {
  return status === 'ok' || status === 'empty' || status === 'corrupt';
}

/**
 * The line the Space shows when the world is not there.
 *
 * "Nothing scheduled." is a lie when the app simply cannot see the day: the
 * day is scheduled, the app did not read it. The line says what is true.
 */
export function missingWorldLine(status: WorldReadStatus): string | undefined {
  if (status === 'timeout' || status === 'unreadable') {
    return 'The app could not read its save.';
  }
  return undefined;
}

/**
 * The line under the storage row in Settings.
 *
 * The row is about what the app is doing with the user's history, so it has
 * to say when the history could not be read and when nothing is being
 * written down.
 */
export function storageNote(
  status: WorldReadStatus,
  saveFailed: boolean,
): string | undefined {
  if (saveFailed) return 'The device refused the last write. Nothing is being written down.';
  if (!worldIsPresent(status)) {
    return 'The app could not read its save. Nothing is being written down.';
  }
  if (status === 'corrupt') return 'The last save could not be read. The app started fresh.';
  return undefined;
}

/**
 * The word on the storage row.
 *
 * A row that says "Saving" when nothing is being saved is a promise the app
 * cannot keep.
 */
export function storageWord(status: WorldReadStatus, saveFailed: boolean): string {
  if (saveFailed || !worldIsPresent(status)) return 'Not saving';
  return 'Saving';
}
