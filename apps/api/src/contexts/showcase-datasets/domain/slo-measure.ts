// The measure of a dataset of service-level objectives (#51, Advanced scenario 4; D4). Each SLO keeps ninety daily
// levels, an objective and a window; its level is the mean of the window's last days, its budget left is what the
// level's errors leave of the objective's error budget, and its state follows from the budget left. This rule works
// them out when an SLO's objective or window changes, and under a what-if that sets one objective or one window for
// every SLO, so the browser never does.

import { type DatasetField, type DatasetJson, type DatasetRow, isDatasetNumber } from "./showcase-dataset.js";

/** The fields an SLO's measure is worked out from and kept in; its daily levels are stored with it, outside the allow-list. */
const SLO_FIELDS: readonly string[] = ["objective", "window", "level", "budgetLeft", "state"];

/** The fields whose change works the measure out again. */
const INPUT_FIELDS: ReadonlySet<string> = new Set(["objective", "window"]);

/** The budget left, in percent, below which an SLO is at risk. */
const AT_RISK_BELOW = 25;

/** The days each window covers. */
const WINDOW_DAYS: ReadonlyMap<string, number> = new Map([
  ["7d", 7],
  ["28d", 28],
  ["30d", 30],
  ["90d", 90],
]);

/** One objective, one window, or both, set for every SLO; `null` keeps each SLO's own. */
export interface SloWhatIf {
  readonly objective: number | null;
  readonly window: string | null;
}

/** Whether a dataset's fields make a set of SLOs: every listed field the measure reads and writes. */
export function isSloSet(fields: readonly DatasetField[]): boolean {
  const names = new Set(fields.map((field: DatasetField): string => field.name));
  return SLO_FIELDS.every((name: string): boolean => names.has(name));
}

/** The state of an SLO with `budgetLeft` percent of its budget left. */
export function sloState(budgetLeft: number): string {
  if (budgetLeft <= 0) return "exhausted";
  return budgetLeft < AT_RISK_BELOW ? "at-risk" : "healthy";
}

/** The numbers of a stored list, those that are not numbers left out; a lone number reads as a list of one, none stored as none. */
function numbersOf(value: DatasetJson | undefined): number[] {
  return [value ?? []].flat().filter((item: DatasetJson): item is number => isDatasetNumber(item));
}

/**
 * An SLO measured at `objective` over `window`: the level is the mean of the window's last daily levels, to three
 * decimals, and the budget left is what the level's errors leave of the objective's budget, from 0 to 100 % to one
 * decimal. A row that holds no objective or no known window is left as it is.
 */
function measured(row: DatasetRow, objective: DatasetJson | undefined, window: DatasetJson | undefined): DatasetRow {
  const days = WINDOW_DAYS.get(String(window));
  if (!isDatasetNumber(objective) || days === undefined) return row;
  const levels = numbersOf(row["dailyLevels"]).slice(-days);
  const mean = levels.reduce((sum: number, level: number): number => sum + level, 0) / Math.max(1, levels.length);
  const level = Math.round(mean * 1000) / 1000;
  const budget = 100 - objective;
  const spent = budget <= 0 ? 1 : (100 - level) / budget;
  const budgetLeft = Math.round(Math.min(100, Math.max(0, (1 - spent) * 100)) * 10) / 10;
  return { ...row, objective, window: String(window), level, budgetLeft, state: sloState(budgetLeft) };
}

/** An SLO under a what-if: as stored when it sets neither part, otherwise measured again under it. */
export function sloUnder(row: DatasetRow, whatIf: SloWhatIf): DatasetRow {
  if (whatIf.objective === null && whatIf.window === null) return row;
  return measured(row, whatIf.objective ?? row["objective"], whatIf.window ?? row["window"]);
}

/**
 * The write rule of a set of SLOs: a change of an SLO's objective or window measures it again at its new values, so
 * its level, budget left and state follow; a change of any other field leaves the measure as stored.
 */
export function sloAfterWrite(row: DatasetRow, changed: ReadonlySet<string>): DatasetRow {
  const touched = [...changed].some((name: string): boolean => INPUT_FIELDS.has(name));
  return touched ? measured(row, row["objective"], row["window"]) : row;
}
