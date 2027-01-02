import { isScoreTree, scoreAfterWrite, scoreRollUp, scoreStatus } from "./score-roll-up.js";
import {
  type DatasetField,
  type DatasetFieldKind,
  type DatasetJson,
  type DatasetNewValue,
  type DatasetRow,
  ShowcaseDataset,
} from "./showcase-dataset.js";

/** A field of a kind, editable unless said. */
function field(name: string, kind: DatasetFieldKind, editable = false): DatasetField {
  return {
    name,
    kind,
    nullable: name === "parentId",
    sortable: true,
    searchable: false,
    facetable: false,
    editable,
    options: null,
    groupable: false,
    measure: null,
  };
}

const TREE_FIELDS: readonly DatasetField[] = [
  field("id", "text"),
  field("parentId", "text"),
  field("kind", "text"),
  field("weight", "number", true),
  field("score", "number", true),
  field("status", "text"),
  field("offTrackKpis", "number"),
];

/** A node of the tree. */
function node(
  id: string,
  parentId: string | null,
  kind: string,
  weight: number,
  score: number,
  offTrackKpis: number,
): DatasetRow {
  return { id, parentId, kind, weight, score, status: scoreStatus(score), offTrackKpis, history: [score, 50, 40] };
}

/** One perspective over one objective over two KPIs, and an empty perspective, each rolled up. */
function tree(): ShowcaseDataset {
  return new ShowcaseDataset({
    id: "strategy-scorecard",
    rowId: "id",
    parentField: "parentId",
    fields: TREE_FIELDS,
    rows: [
      node("P1", null, "perspective", 60, 70, 0),
      node("P1.O1", "P1", "objective", 100, 70, 0),
      node("P1.O1.K1", "P1.O1", "kpi", 50, 80, 0),
      node("P1.O1.K2", "P1.O1", "kpi", 50, 60, 0),
      node("P2", null, "perspective", 40, 90, 0),
    ],
    afterWrite: scoreAfterWrite,
    rollUp: scoreRollUp("parentId", "id"),
  });
}

/** The stored row of an id. */
function rowOf(dataset: ShowcaseDataset, id: string): DatasetRow | undefined {
  return dataset.rows().find((row: DatasetRow): boolean => row["id"] === id);
}

/** The score, status, off-track count and first month of some nodes. */
function figures(dataset: ShowcaseDataset, ids: readonly string[]): readonly (readonly (DatasetJson | undefined)[])[] {
  return ids.map((id: string) => {
    const row = rowOf(dataset, id);
    return [row?.["score"], row?.["status"], row?.["offTrackKpis"], row?.["history"]];
  });
}

describe("the roll-up of a scorecard tree", () => {
  it("knows a scorecard by its kind, weight, score, status and off-track count", () => {
    expect(isScoreTree(TREE_FIELDS)).toBe(true);
    expect(isScoreTree(TREE_FIELDS.filter((one: DatasetField): boolean => one.name !== "offTrackKpis"))).toBe(false);
  });

  it("reads a status from a score: on track from 75, at risk from 55, off track below", () => {
    expect([75, 74.9, 55, 54.9].map(scoreStatus)).toEqual(["on-track", "at-risk", "at-risk", "off-track"]);
  });

  it("scores every node above a KPI whose score changes, by weight, with their statuses and counts", () => {
    const dataset = tree();
    expect(dataset.change("P1.O1.K2", new Map([["score", 20]]), 1)).toEqual({ kind: "applied", version: 2 });

    expect(figures(dataset, ["P1.O1.K2", "P1.O1", "P1"])).toEqual([
      [20, "off-track", 1, [20, 50, 40]],
      [50, "off-track", 1, [50, 50, 40]],
      [50, "off-track", 1, [50, 50, 40]],
    ]);
    expect([dataset.versionOf("P1.O1"), dataset.versionOf("P1"), dataset.versionOf("P2")]).toEqual([2, 2, 1]);
  });

  it("leaves a node's other fields, and every node when nothing above a write moves", () => {
    const dataset = tree();
    dataset.change("P1.O1.K1", new Map([["weight", 50]]), null);
    expect([dataset.versionOf("P1.O1"), dataset.versionOf("P1")]).toEqual([1, 1]);
    dataset.change("P1.O1.K1", new Map([["weight", 150]]), null);
    expect(figures(dataset, ["P1.O1"])).toEqual([[75, "on-track", 0, [75, 50, 40]]]);
    expect(rowOf(dataset, "P1.O1.K1")?.["status"]).toBe("on-track");
  });

  it("refuses a score set on a node scored from its children, and says where to change it", () => {
    expect(tree().change("P1.O1", new Map([["score", 99]]), null)).toEqual({
      kind: "rejected",
      issues: new Map([["score", "This score is worked out from the scores under it: change a KPI's score instead"]]),
    });
  });

  it("scores the nodes above a KPI added, copied, removed or put back", () => {
    const dataset = tree();
    const added = dataset.add(
      new Map<string, DatasetNewValue>([
        ["parentId", "P1.O1"],
        ["kind", "kpi"],
        ["weight", 100],
        ["score", 10],
        ["status", "off-track"],
        ["offTrackKpis", 1],
      ]),
    );
    expect(added.kind).toBe("applied");
    expect(figures(dataset, ["P1.O1"])).toEqual([[40, "off-track", 1, [40, 50, 40]]]);
    if (added.kind !== "applied") throw new Error("The KPI was not added");

    dataset.remove(added.rowId, null);
    expect(figures(dataset, ["P1.O1"])).toEqual([[70, "at-risk", 0, [70, 50, 40]]]);
    dataset.restore(added.rowId);
    expect(figures(dataset, ["P1"])).toEqual([[40, "off-track", 1, [40, 50, 40]]]);
    dataset.copy("P1.O1.K1", new Map([["score", 100]]));
    expect(figures(dataset, ["P1.O1"])).toEqual([[52, "off-track", 1, [52, 50, 40]]]);
  });

  it("keeps a node's score when its children weigh nothing, and stops at a missing parent or a cycle", () => {
    const rollUp = scoreRollUp("parentId", "id");
    const weightless = [node("P", null, "perspective", 100, 42, 0), node("K", "P", "kpi", 0, 90, 0)];
    expect(rollUp.above(weightless, node("K", "P", "kpi", 0, 90, 0))).toEqual([
      { ...node("P", null, "perspective", 100, 42, 0), history: [42, 50, 40] },
    ]);
    expect(rollUp.above([], node("K", "gone", "kpi", 1, 1, 0))).toEqual([]);
    const cycle = [node("A", "B", "objective", 1, 10, 0), node("B", "A", "objective", 1, 20, 0)];
    expect(rollUp.above(cycle, cycle.at(0) ?? {})).toHaveLength(2);
  });

  it("works out a KPI written without a score change, or a node with no history, as it is", () => {
    const kpi = node("K", "P", "kpi", 1, 30, 0);
    expect(scoreAfterWrite(kpi, new Set(["weight"]))).toBe(kpi);
    const bare: DatasetRow = { id: "K", parentId: "P", kind: "kpi", weight: 1, score: 90, status: "off-track", offTrackKpis: 1 };
    expect(scoreAfterWrite(bare, new Set(["score"]))).toEqual({ ...bare, status: "on-track", offTrackKpis: 0 });
    expect(scoreAfterWrite({ ...bare, score: "none" }, new Set(["score"]))).toMatchObject({ score: 0, status: "off-track" });
    expect(scoreAfterWrite({ ...bare, history: null }, new Set(["score"]))).toMatchObject({ history: null });
    expect(scoreAfterWrite({ ...bare, history: "90" }, new Set(["score"]))).toMatchObject({ history: "90" });
  });
});
