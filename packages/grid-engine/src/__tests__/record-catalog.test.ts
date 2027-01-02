import type { GridAnalyticsGroupsRequest } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { groupsRequest, pivotRequest } from "../../test/analytics-rows.js";
import type { GridScalar } from "../grid-catalog.js";
import { analyseRows, type GridRecord, type RecordField, recordCatalog } from "../record-catalog.js";

/** A field of the given kind: sortable and groupable when its kind allows, searchable when it holds text. */
function field(name: string, kind: RecordField["kind"], measure: RecordField["measure"] = null): RecordField {
  const list = kind === "multi";
  return { name, kind, sortable: !list, searchable: kind === "text" || list, groupable: !list && kind !== "date", measure };
}

const FIELDS: readonly RecordField[] = [
  field("id", "text"),
  field("day", "date"),
  field("amount", "number", { kind: "money", currency: "MYR" }),
  field("at", "instant"),
  field("open", "boolean"),
  field("tags", "multi"),
];
const CATALOG = recordCatalog(FIELDS, "id");
const FULL: GridRecord = { id: "a", day: "2026-03-07", amount: 120, at: 5, open: true, tags: ["x", "", 3, "y"] };
const ODD: GridRecord = { id: "b", day: "07/03/2026", amount: "120", at: Number.NaN, open: "yes", tags: "x" };

/** What each field reads from a row. */
function readAll(row: GridRecord): readonly GridScalar[] {
  return FIELDS.map(({ name }: RecordField): GridScalar => CATALOG.fields.get(name)?.read(row) ?? null);
}

describe("recordCatalog", () => {
  it("reads each field as its kind, and a multi field as its texts joined", () => {
    expect(readAll(FULL)).toEqual(["a", "2026-03-07", 120, 5, true, "x, y"]);
    expect(CATALOG.fields.get("tags")?.readList?.(FULL)).toEqual(["x", "y"]);
  });

  it("reads a value of another kind, a missing one and an inherited name as empty", () => {
    expect(readAll(ODD)).toEqual(["b", null, null, null, null, null]);
    expect(readAll({ id: "c", tags: [] })).toEqual(["c", null, null, null, null, null]);
    expect(
      recordCatalog([field("toString", "text")], "toString")
        .fields.get("toString")
        ?.read({}),
    ).toBeNull();
  });

  it("lets only the id be never empty, searches the text fields and keeps the measures", () => {
    expect(CATALOG.fields.get("id")?.nullable).toBe(false);
    expect(CATALOG.fields.get("day")?.nullable).toBe(true);
    expect(CATALOG.searchFields.map(({ name }): string => name)).toEqual(["id", "tags"]);
    expect(CATALOG.fields.get("amount")?.measure).toEqual({ kind: "money", currency: "MYR" });
  });
});

describe("analyseRows", () => {
  it("groups and pivots, as the request asks", () => {
    const rows = [FULL, { ...FULL, id: "b", open: false, amount: 30 }];
    const levels = [{ field: "open", sort: [] }];
    const measures: GridAnalyticsGroupsRequest["measures"] = [
      { id: "amount", field: "amount", aggregations: ["sum"], scale: 0, rounding: "half-even" },
    ];
    const groups = analyseRows(rows, CATALOG, groupsRequest({ levels, measures }));
    const pivot = analyseRows(
      rows,
      CATALOG,
      pivotRequest({
        groupBy: [{ field: "open", sort: { by: "key", direction: "asc", nulls: "last" } }],
        pivotBy: [],
        measures: [{ id: "amount", field: "amount", aggregations: [{ aggregator: "sum" }] }],
      }),
    );

    expect(groups.kind).toBe("groups");
    expect(pivot.kind).toBe("pivot");
  });
});
