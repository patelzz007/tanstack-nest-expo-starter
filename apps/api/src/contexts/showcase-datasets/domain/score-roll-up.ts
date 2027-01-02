// The roll-up of a scorecard tree (#51, Advanced scenario 14): perspectives over objectives over KPIs. A KPI's score is
// entered; every node above it is scored from its children, as the weighted average of their scores by their weights,
// to one decimal place. A node's status follows from its score (on track from 75, at risk from 55, off track below),
// its off-track count is its own for a KPI (1 when off track) and its children's summed above, and the first month of
// its history is its score now. This rule works them out on every write, so a changed score moves every node above it
// and the browser works out nothing. A node's change this month is stored, not worked out, so a write leaves it.

import {
  type DatasetField,
  type DatasetJson,
  type DatasetRollUp,
  type DatasetRow,
  type DatasetWriteRule,
  isDatasetNumber,
  isDatasetText,
} from "./showcase-dataset.js";

/** The score from which a node is on track. */
export const ON_TRACK_FROM = 75;

/** The score from which a node is at risk, below on track; a lower one is off track. */
export const AT_RISK_FROM = 55;

/** The fields a scorecard tree keeps, by kind. */
const TREE_FIELDS: ReadonlyMap<string, string> = new Map([
  ["kind", "text"],
  ["weight", "number"],
  ["score", "number"],
  ["status", "text"],
  ["offTrackKpis", "number"],
]);

/** The kind of node whose score is entered, not worked out. */
const KPI = "kpi";

/** Whether a tree's fields make a scorecard: nodes with a kind, a weight, a score, a status and an off-track count. */
export function isScoreTree(fields: readonly DatasetField[]): boolean {
  const kinds = new Map(fields.map((field: DatasetField): [string, string] => [field.name, field.kind]));
  return [...TREE_FIELDS].every(([name, kind]): boolean => kinds.get(name) === kind);
}

/** The status of a node with `score`. */
export function scoreStatus(score: number): string {
  if (score >= ON_TRACK_FROM) return "on-track";
  return score >= AT_RISK_FROM ? "at-risk" : "off-track";
}

/** A number of a row's field, or 0 when it holds none. */
function numberOf(row: DatasetRow, name: string): number {
  const value = row[name];
  return isDatasetNumber(value) ? value : 0;
}

/** Whether a value is a list, as the JSON of a row's history is: an object whose prototype is the array one. */
function isList(value: DatasetJson | undefined): value is DatasetJson[] {
  return value !== null && value !== undefined && Object.getPrototypeOf(value) === Array.prototype;
}

/** `row` with its status, off-track count and this month's history worked out from `score`, its off-track KPIs `offTrack`. */
function scored(row: DatasetRow, score: number, offTrack: number): DatasetRow {
  const history: DatasetJson | undefined = row["history"];
  const months = isList(history) ? history : null;
  return {
    ...row,
    score,
    status: scoreStatus(score),
    offTrackKpis: offTrack,
    ...(months === null ? {} : { history: [score, ...months.slice(1)] }),
  };
}

/** A KPI whose score was written, with the status, count and history its score gives; any other row as it is. */
export const scoreAfterWrite: DatasetWriteRule = (row: DatasetRow, changed: ReadonlySet<string>): DatasetRow => {
  if (row["kind"] !== KPI || !changed.has("score")) return row;
  const score = numberOf(row, "score");
  return scored(row, score, scoreStatus(score) === "off-track" ? 1 : 0);
};

/** The weighted average of the children's scores by their weights, to one decimal place; `null` when they weigh nothing. */
function rolledScore(children: readonly DatasetRow[]): number | null {
  const weight = children.reduce((sum: number, child: DatasetRow): number => sum + numberOf(child, "weight"), 0);
  if (weight === 0) return null;
  const weighed = children.reduce(
    (sum: number, child: DatasetRow): number => sum + numberOf(child, "weight") * numberOf(child, "score"),
    0,
  );
  return Math.round((weighed / weight) * 10) / 10;
}

/**
 * The roll-up rule over the tree whose parent ids are in `parentField`: a node's score is its children's, so only a
 * KPI's score is written, and every node above a written, added or removed one is scored again from its children.
 */
export function scoreRollUp(parentField: string, rowId: string): DatasetRollUp {
  return {
    refused: (row: DatasetRow, changed: ReadonlySet<string>): ReadonlyMap<string, string> =>
      row["kind"] !== KPI && changed.has("score")
        ? new Map([["score", "This score is worked out from the scores under it: change a KPI's score instead"]])
        : new Map(),
    above: (rows: readonly DatasetRow[], from: DatasetRow): readonly DatasetRow[] => {
      const now = new Map(rows.map((row: DatasetRow): [string, DatasetRow] => [String(row[rowId]), row]));
      const changed: DatasetRow[] = [];
      const seen = new Set<string>();
      for (let parent = from[parentField]; isDatasetText(parent) && !seen.has(parent);) {
        seen.add(parent);
        const node = now.get(parent);
        if (node === undefined) break;
        const children = [...now.values()].filter((row: DatasetRow): boolean => row[parentField] === parent);
        const score = rolledScore(children) ?? numberOf(node, "score");
        const offTrack = children.reduce((sum: number, child: DatasetRow): number => sum + numberOf(child, "offTrackKpis"), 0);
        const next = scored(node, score, offTrack);
        now.set(parent, next);
        changed.push(next);
        parent = node[parentField];
      }
      return changed;
    },
  };
}
