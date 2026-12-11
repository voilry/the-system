/**
 * THE SYSTEM — the record of the user.
 *
 * Source of truth: docs/plan.md 10.3 ("A profile on the user, written slowly
 * and used constantly: goals, constraints, patterns, what works, what fails,
 * what to avoid"), 10.4 (the needs map) and 16.4 ("The user can see and
 * toggle which signals are shared").
 *
 * The world holds two different things about the user: what the user said
 * and what the System read out of it. They are kept apart in the world, and
 * this module is where they are put side by side — for the planner's prompt,
 * for the files, and for the screen that shows the user what the app has
 * written down.
 *
 * A record the user cannot see is a record they cannot correct, and a
 * record they cannot correct is a record they cannot trust.
 */

import {
  profileBaseline,
  profileGoals,
  profileReading,
  profileSchedule,
  type NeedArea,
  type Profile,
  type ProfileLineKind,
} from '../engine/world';

/**
 * The record as the planner and the files read it.
 *
 * The goals are the user's own and the ones the System read, together. The
 * baseline and the schedule are the user's, and the System's reading fills
 * in only what the user left empty.
 */
export interface ProfileRecord {
  goals: string[];
  baseline: string;
  schedule: string;
  constraints: string[];
  works: string[];
  fails: string[];
  avoid: string[];
  observations: string[];
  needsMap: NeedArea[];
}

/** The record, as the planner reads it. */
export function profileRecord(profile: Profile): ProfileRecord {
  const reading = profileReading(profile);
  return {
    goals: profileGoals(profile),
    baseline: profileBaseline(profile),
    schedule: profileSchedule(profile),
    constraints: reading.constraints,
    works: reading.works,
    fails: reading.fails,
    avoid: reading.avoid,
    observations: reading.observations,
    needsMap: profile.needsMap,
  };
}

/** One group of the System's picture of the user. */
export interface RecordGroup {
  /** Which part of the picture this is. */
  kind: ProfileLineKind;
  /** What the group is called on the screen. */
  label: string;
  /** The lines in it. */
  lines: string[];
}

/**
 * The System's picture of the user, in the order the screen shows it.
 *
 * The user's own words are not here: the letter, the goals and the schedule
 * the user wrote are edited in their own sheets. This is what the System
 * made of them.
 */
export function recordGroups(profile: Profile): RecordGroup[] {
  const reading = profileReading(profile);
  const groups: RecordGroup[] = [];

  const push = (kind: ProfileLineKind, label: string, lines: string[]): void => {
    const kept = lines.map((line) => line.trim()).filter((line) => line.length > 0);
    if (kept.length === 0) return;
    groups.push({ kind, label, lines: kept });
  };

  push('goals', 'Goals it added', reading.goals);
  push('baseline', 'Baseline it read', reading.baseline ? [reading.baseline] : []);
  push('schedule', 'Schedule it read', reading.schedule ? [reading.schedule] : []);
  push('constraints', 'Constraints', reading.constraints);
  push('works', 'What works', reading.works);
  push('fails', 'What fails', reading.fails);
  push('avoid', 'What to avoid', reading.avoid);
  push('observations', 'Observations', reading.observations);

  return groups;
}

/**
 * How many lines the System's picture holds.
 *
 * The row on the Settings screen is one line, and a count is what a row can
 * honestly carry. The words are in the sheet behind it.
 */
export function recordSize(profile: Profile): number {
  return recordGroups(profile).reduce((total, group) => total + group.lines.length, 0);
}
