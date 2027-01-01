// The visit plan of a dataset of serviced sites (#51, Advanced scenario 9). Each day's visit is a field of its own,
// `visit-2026-12-21`, holding none, completed, missed, booked or unbooked (to book). A site's coverage (the visits
// done or booked, over the visits due), its visits to book and its missed visits follow from those days: this rule
// works them out whenever a booking or its release changes a day, so the browser never does.

import { type DatasetField, type DatasetRow, isDatasetNumber } from "./showcase-dataset.js";

/** The start of a visit day's field. */
const VISIT_FIELD = "visit-";

/** The fields a visit plan's figures are kept in, worked out from its days. */
const FIGURE_FIELDS: readonly string[] = ["visitsDue", "coverage", "unbooked", "missed"];

/** The field of a day's visit: `visit-2026-12-21`. */
export function visitField(day: string): string {
  return `${VISIT_FIELD}${day}`;
}

/** Whether a dataset's fields make a visit plan: its figures' fields and at least one day. */
export function isVisitPlan(fields: readonly DatasetField[]): boolean {
  const names = new Set(fields.map((field: DatasetField): string => field.name));
  return (
    FIGURE_FIELDS.every((name: string): boolean => names.has(name)) &&
    [...names].some((name: string): boolean => name.startsWith(VISIT_FIELD))
  );
}

/** The days of a row's visits, from its fields. */
function visitDays(row: DatasetRow): string[] {
  return Object.keys(row)
    .filter((name: string): boolean => name.startsWith(VISIT_FIELD))
    .map((name: string): string => name.slice(VISIT_FIELD.length));
}

/** How many of a row's days hold one of `states`. */
function visitsIn(row: DatasetRow, states: readonly string[]): number {
  return visitDays(row).filter((day: string): boolean => states.includes(String(row[visitField(day)]))).length;
}

/**
 * A row with its figures worked out from its days: coverage is the visits done or booked over the visits due, as a
 * percentage to one decimal (0 when none are due), and `unbooked` and `missed` count those days.
 */
export function withVisitFigures(row: DatasetRow): DatasetRow {
  const due = row["visitsDue"];
  const covered = visitsIn(row, ["completed", "booked"]);
  const coverage = isDatasetNumber(due) && due > 0 ? Math.round((covered / due) * 1000) / 10 : 0;
  return { ...row, coverage, unbooked: visitsIn(row, ["unbooked"]), missed: visitsIn(row, ["missed"]) };
}

/** A change of a row's days: the row after it, and the days it changed. */
export interface VisitChange {
  readonly row: DatasetRow;
  readonly days: readonly string[];
}

/** Sets each of `days` that holds `from` to `to`, and works the figures out again. */
function moved(row: DatasetRow, days: readonly string[], from: string, to: string): VisitChange {
  const changed = days.filter((day: string): boolean => row[visitField(day)] === from);
  const next: DatasetRow = { ...row };
  for (const day of changed) next[visitField(day)] = to;
  return { row: withVisitFigures(next), days: changed };
}

/** The row with every visit still to book booked, and the days it booked. */
export function bookVisits(row: DatasetRow): VisitChange {
  return moved(row, visitDays(row), "unbooked", "booked");
}

/** The row with each of `days` that is still booked put back to book (a booking's Undo), and the days it put back. */
export function releaseVisits(row: DatasetRow, days: readonly string[]): VisitChange {
  return moved(row, days, "booked", "unbooked");
}
