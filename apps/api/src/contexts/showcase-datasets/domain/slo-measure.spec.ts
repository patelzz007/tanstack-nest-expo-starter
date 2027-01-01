import { type DatasetField, type DatasetRow, ShowcaseDataset } from "./showcase-dataset.js";
import { isSloSet, sloAfterWrite, sloState, sloUnder } from "./slo-measure.js";

/** A field of a test dataset; only `objective`, `window` and `muted` are editable. */
function field(name: string, kind: DatasetField["kind"] = "number"): DatasetField {
  return {
    name,
    kind,
    nullable: false,
    sortable: true,
    searchable: false,
    facetable: false,
    editable: ["objective", "window", "muted"].includes(name),
    options: null,
    groupable: false,
    measure: null,
  };
}

const FIELDS: readonly DatasetField[] = [
  field("id", "text"),
  field("objective"),
  field("window", "text"),
  field("dailyLevels", "multi"),
  field("level"),
  field("budgetLeft"),
  field("state", "text"),
  field("muted", "boolean"),
];

/** Ninety days: 83 at 99.9 % and the last 7 at 99 %. */
const DAYS: readonly number[] = [...Array.from({ length: 83 }, () => 99.9), ...Array.from({ length: 7 }, () => 99)];

/** An SLO as stored: its level, budget and state as measured, not worked out from its days. */
const SLO: DatasetRow = {
  id: "SLO-001",
  objective: 99.5,
  window: "90d",
  dailyLevels: [...DAYS],
  level: 99.2,
  budgetLeft: 40,
  state: "healthy",
  muted: false,
};

describe("the measure of a set of SLOs", () => {
  it("knows a set of SLOs by its fields", () => {
    expect(isSloSet(FIELDS)).toBe(true);
    expect(isSloSet(FIELDS.filter(({ name }: DatasetField): boolean => name !== "budgetLeft"))).toBe(false);
  });

  it("names the state from the budget left", () => {
    expect([0, -1, 0.1, 24.9, 25, 100].map(sloState)).toEqual([
      "exhausted",
      "exhausted",
      "at-risk",
      "at-risk",
      "healthy",
      "healthy",
    ]);
  });

  it("keeps an SLO as stored with no what-if, and measures it again under one", () => {
    expect(sloUnder(SLO, { objective: null, window: null })).toBe(SLO);
    // The last 7 days average 99 %: at a 99.5 % objective the errors spend twice the budget.
    expect(sloUnder(SLO, { objective: null, window: "7d" })).toMatchObject({
      objective: 99.5,
      window: "7d",
      level: 99,
      budgetLeft: 0,
      state: "exhausted",
    });
    // Over 90 days the level is 99.83 %: a 99 % objective leaves 83 % of its budget.
    expect(sloUnder(SLO, { objective: 99, window: null })).toMatchObject({
      objective: 99,
      window: "90d",
      level: 99.83,
      budgetLeft: 83,
      state: "healthy",
    });
    expect(sloUnder(SLO, { objective: 99.85, window: null })).toMatchObject({ budgetLeft: 0, state: "exhausted" });
  });

  it("spends the whole budget of a 100 % objective, and leaves a row it cannot measure", () => {
    expect(sloUnder(SLO, { objective: 100, window: null })).toMatchObject({ budgetLeft: 0, state: "exhausted" });
    expect(sloUnder({ ...SLO, window: "14d" }, { objective: 99, window: null })).toEqual({ ...SLO, window: "14d" });
    expect(sloUnder({ ...SLO, objective: null }, { objective: null, window: "7d" })).toEqual({ ...SLO, objective: null });
    expect(sloUnder({ ...SLO, dailyLevels: "none" }, { objective: 99, window: null })).toMatchObject({ level: 0 });
    expect(sloUnder({ id: "SLO-BARE", objective: 99, window: "7d" }, { objective: 99.5, window: null })).toMatchObject({
      level: 0,
    });
    expect(sloUnder({ ...SLO, dailyLevels: 99.5 }, { objective: 99, window: null })).toMatchObject({ level: 99.5 });
  });

  it("measures an SLO again when a write sets its objective or window, and not for another field", () => {
    expect(sloAfterWrite({ ...SLO, window: "7d" }, new Set(["window"]))).toMatchObject({ level: 99, state: "exhausted" });
    expect(sloAfterWrite({ ...SLO, muted: true }, new Set(["muted"]))).toEqual({ ...SLO, muted: true });
  });

  it("is the write rule of a dataset, and a what-if is a view of it that stores nothing", () => {
    const dataset = new ShowcaseDataset({ id: "slos", rowId: "id", fields: FIELDS, rows: [SLO], afterWrite: sloAfterWrite });
    expect(dataset.change("SLO-001", new Map([["muted", true]]), null)).toEqual({ kind: "applied", version: 2 });
    expect(dataset.rows().at(0)).toMatchObject({ level: 99.2, budgetLeft: 40, muted: true });
    expect(dataset.change("SLO-001", new Map([["window", "7d"]]), null)).toEqual({ kind: "applied", version: 3 });
    expect(dataset.rows().at(0)).toMatchObject({ window: "7d", level: 99, budgetLeft: 0, state: "exhausted" });
    expect(dataset.copy("SLO-001", new Map([["window", "90d"]]))).toMatchObject({ kind: "applied", rowId: "SLO-002" });
    expect(dataset.rows().at(1)).toMatchObject({ id: "SLO-002", level: 99.83, budgetLeft: 66, state: "healthy" });
    const values = new Map<string, number | string | boolean | readonly string[]>([
      ["objective", 99],
      ["window", "90d"],
      ["dailyLevels", []],
      ["level", 50],
      ["budgetLeft", 50],
      ["state", "healthy"],
      ["muted", false],
    ]);
    expect(dataset.add(values)).toMatchObject({ kind: "applied", rowId: "SLO-003" });
    expect(dataset.rows().at(2)).toMatchObject({ level: 0, budgetLeft: 0, state: "exhausted" });

    const seen = dataset.seenAs((row: DatasetRow): DatasetRow => sloUnder(row, { objective: 99, window: "90d" }));
    expect(seen.rows().at(0)).toMatchObject({ objective: 99, window: "90d", level: 99.83, state: "healthy" });
    expect(seen.fields).toBe(dataset.fields);
    expect(dataset.rows().at(0)).toMatchObject({ objective: 99.5, window: "7d" });
  });
});
