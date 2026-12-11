/**
 * THE SYSTEM — what the weekly review is given to read.
 *
 * Source of truth: docs/plan.md 12.1 ("The AI works like an agent with a
 * folder of small files, so it only loads what it needs"), 12.3 (the size
 * budgets) and 16.4 ("The planner sees a summarized digest, never a raw app
 * list").
 *
 * The review is the one call that reads the brain. It was handed every file
 * the app had — the raw archive of forty kilobytes, the codex, the lore, the
 * whole event log — and it was handed them whole. The review cost more than
 * the week it was reviewing, and the raw archive went out to a provider for
 * no reason: the review needs the patterns, the profile and the answers, not
 * the history of every quest ever run.
 *
 * So the files are picked, in the order the review needs them, and the
 * whole is bounded. A file that does not fit is cut and says so, because a
 * model that reads half a file and does not know it is a model that draws
 * the wrong conclusion from it.
 */

import { byteSize, type MemoryFile } from './files';

/**
 * How much of the brain the review may carry.
 *
 * The review runs once a week. A day of planning is a few thousand tokens;
 * this is the week's reading, and it is bounded so a year of notes cannot
 * make the call unaffordable.
 */
export const REVIEW_MEMORY_BUDGET = 24_000;

/**
 * How much one file may carry.
 *
 * The profile and the answers are the ones that matter, and they are first.
 * One file cannot take the whole room.
 */
export const REVIEW_FILE_BUDGET = 6_000;

/**
 * The files the review reads, in the order it needs them.
 *
 * The profile is first: it is who the user is. The patterns and the answers
 * are the evidence. The world bible is not here — the review may unlock a
 * title or a set, but it does not need the codex to do it — and the raw
 * archive never is: the frozen prompt says the raw archive is almost never
 * opened.
 */
export const REVIEW_FILES = [
  'user/profile.md',
  'user/patterns.md',
  'user/answers.md',
  'user/needs-map.md',
  'user/goals.md',
  'user/identity.md',
  'world/stats.md',
  'quests/history-summary.md',
  'scratch/notes-to-self.md',
  'ops/events.md',
] as const;

/** One file the review is given. */
export interface ReviewFile {
  path: string;
  body: string;
}

/**
 * The files the review is given, bounded.
 *
 * The files come in the order they matter and stop when the room is gone.
 */
export function reviewMemory(
  files: MemoryFile[],
  budget: number = REVIEW_MEMORY_BUDGET,
): ReviewFile[] {
  const out: ReviewFile[] = [];
  let left = Math.max(0, Math.floor(budget));

  for (const path of REVIEW_FILES) {
    if (left <= 0) break;
    const file = files.find((entry) => entry.path === path);
    if (!file) continue;
    const body = file.body.trim();
    if (body.length === 0) continue;

    const room = Math.min(left, REVIEW_FILE_BUDGET);
    // A file that does not fit is cut, and the cut says so. The model is
    // told what it is reading; a silent cut is a wrong conclusion waiting
    // to happen.
    const cut = body.length > room ? `${body.slice(0, room).trimEnd()}\n[cut]` : body;
    out.push({ path, body: cut });
    left -= byteSize(cut);
  }

  return out;
}
