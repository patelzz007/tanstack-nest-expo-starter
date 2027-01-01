import type { GridFilterCondition, GridGroupSort } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import type { GridMeasure } from "../../aggregation/measure";
import type { GroupKey } from "../../grouping/group-key";
import { groupRows, type GroupLevel } from "../../grouping/group-rows";
import { localAnalyticsTree, sortAnalyticsGroups, type LocalAnalyticsOptions } from "../analytics-local";
import { analyticsLines, topAnalyticsGroups, type AnalyticsGroup, type AnalyticsLine } from "../analytics-tree";

/** One sale. */
interface Sale {
  readonly id: string;
  readonly region: string | null;
  readonly status: string;
  readonly amount: number | null;
}

const SALES: readonly Sale[] = [
  { id: "s1", region: "North", status: "won", amount: 10 },
  { id: "s2", region: "South", status: "won", amount: 50 },
  { id: "s3", region: "North", status: "lost", amount: 30 },
  { id: "s4", region: null, status: "won", amount: null },
];

const AMOUNT: GridMeasure<Sale> = { id: "amount", kind: "decimal", read: (sale: Sale): number | null => sale.amount };
const LEVELS: readonly GroupLevel<Sale>[] = [
  { field: "region", key: (sale: Sale): string | null => sale.region },
  { field: "status", key: (sale: Sale): string => sale.status },
];

/** The condition of a group from its key and one of its sales. */
function conditionOf(field: string, key: GroupKey, sale: Sale | undefined): GridFilterCondition {
  if (key.kind !== "value") return { kind: "condition", field, operator: "isEmpty" };
  return { kind: "condition", field, operator: "eq", value: sale?.id ?? key.value };
}

/** The options, with these parts replaced. */
function options(parts: Partial<LocalAnalyticsOptions<Sale>> = {}): LocalAnalyticsOptions<Sale> {
  return {
    levels: 2,
    isExpanded: (): boolean => true,
    conditionOf,
    idField: "id",
    sorts: [],
    grandTotal: true,
    ...parts,
  };
}

/** The sales grouped by `levels`. */
function grouped(levels: readonly GroupLevel<Sale>[] = LEVELS): ReturnType<typeof groupRows<Sale>> {
  return groupRows(SALES, { levels, measures: [{ measure: AMOUNT, aggregations: [{ aggregator: "sum" }] }] });
}

/** A line's kind and name. */
function shape(line: AnalyticsLine<Sale>): string {
  if (line.kind === "row") return line.row.id;
  return line.kind === "group" ? line.group.id : line.kind;
}

describe("the grouped view's tree from rows in memory", () => {
  it("maps every group with its counts, its path's conditions and its records", () => {
    const tree = localAnalyticsTree(grouped(), SALES, options());
    const [north] = topAnalyticsGroups(tree);

    expect(tree).toMatchObject({ rowCount: 4, childCount: 3, idField: "id", total: { rowCount: 4 } });
    expect(north).toMatchObject({ id: '["vNorth"]', depth: 0, rowCount: 2, childCount: 2 });
    expect(north?.aggregates).toEqual([
      { measure: "amount", aggregator: "sum", value: expect.objectContaining({ kind: "decimal" }) },
    ]);
    const won =
      north?.children?.kind === "groups"
        ? north.children.groups.find(({ key }) => key.kind === "value" && key.value === "won")
        : undefined;
    expect(won?.conditions).toEqual([
      { kind: "condition", field: "region", operator: "eq", value: "s1" },
      { kind: "condition", field: "status", operator: "eq", value: "s1" },
    ]);
    expect(won).toMatchObject({ depth: 1, childCount: 1, children: { kind: "rows", rows: [SALES.at(0)], more: false } });
    expect(analyticsLines(tree, { subtotals: false }).map(shape)).toEqual([
      '["vNorth"]',
      '["vNorth","vlost"]',
      "s3",
      '["vNorth","vwon"]',
      "s1",
      '["vSouth"]',
      '["vSouth","vwon"]',
      "s2",
      '["n"]',
      '["n","vwon"]',
      "s4",
    ]);
  });

  it("leaves a closed group's children out, and the grand total when it is not asked for", () => {
    const tree = localAnalyticsTree(
      grouped(),
      SALES,
      options({ isExpanded: (id: string): boolean => id === '["vSouth"]', grandTotal: false }),
    );

    expect(tree.total).toBeNull();
    expect(analyticsLines(tree, { subtotals: false }).map(shape)).toEqual([
      '["vNorth"]',
      '["vSouth"]',
      '["vSouth","vwon"]',
      '["n"]',
    ]);
  });

  it("orders each level's groups by its sorts: an aggregate with empty values last, then the key", () => {
    const bySum: GridGroupSort = { by: "aggregate", measure: "amount", aggregator: "sum", direction: "desc", nulls: "last" };
    const tree = localAnalyticsTree(grouped(LEVELS.slice(0, 1)), SALES, options({ levels: 1, sorts: [[bySum]] }));

    expect(topAnalyticsGroups(tree).map(({ id }) => id)).toEqual(['["vSouth"]', '["vNorth"]', '["n"]']);
  });

  it("lists every row in the order given when there is no level", () => {
    const tree = localAnalyticsTree(groupRows(SALES, { levels: [] }), SALES, options({ levels: 0 }));

    expect(tree.childCount).toBe(4);
    expect(analyticsLines(tree, { subtotals: true }).map(shape)).toEqual(["s1", "s2", "s3", "s4"]);
  });
});

describe("the order of sibling groups", () => {
  /** A group with a key, a count and a sum. */
  const group = (value: string | null, rowCount: number, sum: string | null): AnalyticsGroup<Sale> => ({
    id: String(value),
    field: "region",
    key: value === null ? { kind: "null" } : { kind: "value", value },
    path: [],
    depth: 0,
    rowCount,
    childCount: 0,
    conditions: [],
    aggregates:
      sum === null
        ? [{ measure: "amount", aggregator: "sum", value: { kind: "empty" } }]
        : [{ measure: "amount", aggregator: "count", value: { kind: "count", value: Number(sum) } }],
    children: null,
  });
  const groups = [group("b", 2, "5"), group("a", 2, "9"), group(null, 7, null)];
  const ids = (sorted: readonly AnalyticsGroup<Sale>[]): string[] => sorted.map(({ id }) => id);

  it("sorts by count, then by key, nulls where asked, and keeps ties in their order", () => {
    expect(ids(sortAnalyticsGroups(groups, [{ by: "rowCount", direction: "asc" }]))).toEqual(["b", "a", "null"]);
    expect(
      ids(
        sortAnalyticsGroups(groups, [
          { by: "rowCount", direction: "asc" },
          { by: "key", direction: "asc", nulls: "first" },
        ]),
      ),
    ).toEqual(["a", "b", "null"]);
    expect(ids(sortAnalyticsGroups(groups, []))).toEqual(["b", "a", "null"]);
  });

  it("sorts by an aggregate ascending with empty values first, and reads a missing one as empty", () => {
    const byCount: GridGroupSort = { by: "aggregate", measure: "amount", aggregator: "count", direction: "asc", nulls: "first" };
    expect(ids(sortAnalyticsGroups(groups, [byCount]))).toEqual(["null", "b", "a"]);
    expect(ids(sortAnalyticsGroups([group(null, 1, null), group("x", 1, null)], [byCount]))).toEqual(["null", "x"]);
  });
});
