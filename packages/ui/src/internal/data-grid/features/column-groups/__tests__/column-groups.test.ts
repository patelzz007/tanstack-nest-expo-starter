import type { GridColumnDef } from "@repo/ui/internal/data-grid";
import { columnGroups } from "@repo/ui/internal/data-grid/features/column-groups/column-groups";
import { collapseGridColumnGroups } from "@repo/ui/internal/data-grid/features/column-groups/column-groups-collapse";
import { DEFAULT_COLUMN_GROUPS_LABELS } from "@repo/ui/internal/data-grid/features/column-groups/column-groups-labels";
import { GRID_COLUMN_MAX_DEPTH, isGridGroupColumnDef } from "@repo/ui/internal/data-grid/features/column-helpers/column-defs";
import { describe, expect, it } from "vite-plus/test";

interface Row {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
}

/** The shape of column definitions: leaf ids, and groups as `[id, children]`. */
type Shape = string | readonly [string, readonly Shape[]];

/** The shape of `columns`. */
function shapeOf(columns: readonly GridColumnDef<Row>[]): readonly Shape[] {
  return columns.map((column: GridColumnDef<Row>): Shape => {
    return isGridGroupColumnDef(column) ? [column.id ?? "", shapeOf(column.columns)] : (column.id ?? "");
  });
}

const columns: readonly GridColumnDef<Row>[] = [
  { id: "a", accessorKey: "a" },
  {
    id: "money",
    header: "Money",
    columns: [
      { id: "inner", header: "Inner", columns: [{ id: "b", accessorKey: "b" }] },
      { id: "c", accessorKey: "c" },
    ],
  },
  { id: "fixed", meta: { collapsible: false }, columns: [{ id: "d", accessorKey: "d" }] },
];

describe("collapseGridColumnGroups", () => {
  it("leaves the columns as they are when no group is collapsed", () => {
    expect(collapseGridColumnGroups(columns, [])).toBe(columns);
    expect(shapeOf(collapseGridColumnGroups(columns, ["nothing"]))).toEqual(shapeOf(columns));
  });

  it("keeps a collapsed group's first leaf, with the subgroups on the way to it", () => {
    expect(shapeOf(collapseGridColumnGroups(columns, ["money"]))).toEqual(["a", ["money", [["inner", ["b"]]]], ["fixed", ["d"]]]);
  });

  it("keeps the leaf a group names, and its first when the name is unknown", () => {
    const named = columns.map((column) => (column.id === "money" ? { ...column, meta: { collapsedColumn: "c" } } : column));
    expect(shapeOf(collapseGridColumnGroups(named, ["money"])).at(1)).toEqual(["money", ["c"]]);
    const unknown = columns.map((column) => (column.id === "money" ? { ...column, meta: { collapsedColumn: "zz" } } : column));
    expect(shapeOf(collapseGridColumnGroups(unknown, ["money"])).at(1)).toEqual(["money", [["inner", ["b"]]]]);
  });

  it("keeps a group that opts out open, and an empty group as it is", () => {
    expect(shapeOf(collapseGridColumnGroups(columns, ["fixed"])).at(2)).toEqual(["fixed", ["d"]]);
    expect(shapeOf(collapseGridColumnGroups([{ id: "empty", columns: [] }], ["empty"]))).toEqual([["empty", []]]);
  });

  it("stops at the depth limit, deeper groups left as they are", () => {
    let deep: GridColumnDef<Row> = {
      id: "leaf",
      columns: [
        { id: "x", accessorKey: "a" },
        { id: "y", accessorKey: "b" },
      ],
    };
    for (let level = GRID_COLUMN_MAX_DEPTH; level > 0; level--) deep = { id: `g${String(level)}`, columns: [deep] };
    const shape = JSON.stringify(shapeOf(collapseGridColumnGroups([deep], ["leaf", "g1"]))).match(/"x"|"y"/gu);
    // g1 found no leaf within the limit to keep, and "leaf", past the limit, was not collapsed.
    expect(shape).toEqual(['"x"', '"y"']);
  });
});

describe("columnGroups", () => {
  it("registers no TanStack feature, only its transform and copy", () => {
    const feature = columnGroups({ labels: { expand: (group: string) => `Open ${group}` } });
    expect(feature.id).toBe("columnGroups");
    expect(feature.tableFeatures).toEqual({});
    expect(feature.transformColumns).toBe(collapseGridColumnGroups);
    expect(feature.config?.columnGroups?.labels.expand("Money")).toBe("Open Money");
    expect(DEFAULT_COLUMN_GROUPS_LABELS.collapse("Money")).toBe("Collapse Money");
    expect(DEFAULT_COLUMN_GROUPS_LABELS.collapsed("Money")).toBe("Money collapsed to one column");
    expect(DEFAULT_COLUMN_GROUPS_LABELS.expanded("Money")).toBe("Money expanded");
  });
});
