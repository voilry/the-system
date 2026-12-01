/**
 * THE SYSTEM — the MAP.
 *
 * Source of truth: docs/plan.md 12.1 — "MAP: an index of every file with a
 * one-line description and last-updated time, regenerated automatically by
 * code so it never drifts."
 */

import type { MemoryFile } from './files';

export interface MapEntry {
  path: string;
  description: string;
  updatedAt: string;
  size: number;
}

export interface MemoryMap {
  entries: MapEntry[];
  rendered: string;
}

export function generateMap(files: MemoryFile[]): MemoryMap {
  const entries: MapEntry[] = [...files]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((file) => ({
      path: file.path,
      description: file.description,
      updatedAt: file.updatedAt,
      size: file.size,
    }));

  const rendered = entries
    .map((entry) => `- ${entry.path} — ${entry.description} (updated ${entry.updatedAt})`)
    .join('\n');

  return { entries, rendered };
}

/** The tiny state snapshot the planner always gets. */
export interface StateSnapshot {
  level: number;
  rank: string;
  streak: number;
  activeQuests: number;
  whyThisRun: string;
  time: string;
  /** The user's override for the day, if one is on. */
  override?: string;
}

export function renderSnapshot(snapshot: StateSnapshot): string {
  return [
    `level: ${snapshot.level}`,
    `rank: ${snapshot.rank}`,
    `streak: ${snapshot.streak}`,
    `active quests: ${snapshot.activeQuests}`,
    `why this run: ${snapshot.whyThisRun}`,
    ...(snapshot.override ? [`override: ${snapshot.override}`] : []),
    `time: ${snapshot.time}`,
  ].join('\n');
}
