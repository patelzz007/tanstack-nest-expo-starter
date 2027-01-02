import {
  GRID_MAX_EXPANDED_GROUPS,
  GRID_MAX_GROUP_CURSORS,
  GRID_MAX_GROUP_PAGE_SIZE,
  GRID_MAX_TOP_PAGE_INDEX,
  GridAnalyticsGroupsRequestSchema,
  type GridGroupFilter,
  type GridAnalyticsMeasure,
  type GridGroupSort,
  type GridSort,
} from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { groupPathId, type GroupKey } from "../../grouping/group-key";
import {
  analyticsGroupsRequest,
  groupPathOfId,
  levelGroupSorts,
  showMoreOf,
  type AnalyticsRequestInput,
} from "../analytics-request";

const amount: GridAnalyticsMeasure = {
  id: "amount",
  field: "amount",
  aggregations: ["sum", "average"],
  scale: 2,
  rounding: "half-even",
};
const byAmount: GridSort = { field: "amount", direction: "desc", nulls: "last" };
const byRegion: GridSort = { field: "region", direction: "asc", nulls: "first" };
const byName: GridSort = { field: "name", direction: "asc", nulls: "last" };

/** A request's input, with these parts replaced. */
function input(parts: Partial<AnalyticsRequestInput> = {}): AnalyticsRequestInput {
  return {
    match: { filter: null, search: "" },
    levels: [{ field: "region", sort: [{ by: "rowCount", direction: "desc" }] }],
    measures: [amount],
    sorting: [],
    grandTotal: true,
    expansion: { default: "collapsed", except: [] },
    pageSize: 50,
    shown: new Map(),
    having: [],
    ...parts,
  };
}

describe("a grouped view's request", () => {
  it("reads a group id back into its path, and refuses text that is not one", () => {
    const path: GroupKey[] = [{ kind: "value", value: "North" }, { kind: "null" }, { kind: "empty" }];

    expect(groupPathOfId(groupPathId(path))).toEqual(path);
    expect(groupPathOfId("[]")).toEqual([]);
    expect(groupPathOfId("not json")).toBeNull();
    expect(groupPathOfId('{"a":1}')).toBeNull();
    expect(groupPathOfId('["x"]')).toBeNull();
  });

  it("orders a level's groups by the sorting entries that reach it, by key or by a measure's first aggregate", () => {
    const level = { field: "region", sort: [] };

    expect(levelGroupSorts(level, [byName, byAmount, byRegion], [amount])).toEqual([
      { by: "aggregate", measure: "amount", aggregator: "sum", direction: "desc", nulls: "last" },
      { by: "key", direction: "asc", nulls: "first" },
    ]);
  });

  it("keeps a level's own order when no entry reaches it, and a measure with no aggregation reaches none", () => {
    const own: GridGroupSort[] = [{ by: "rowCount", direction: "desc" }];
    const empty: GridAnalyticsMeasure = { ...amount, aggregations: [] };

    expect(levelGroupSorts({ field: "region", sort: own }, [byName], [amount])).toEqual(own);
    expect(levelGroupSorts({ field: "region", sort: [] }, [byAmount], [empty])).toEqual([]);
  });

  it("puts a level's own order first, the entries that reach it after, each target once", () => {
    const own: GridGroupSort[] = [
      { by: "aggregate", measure: "amount", aggregator: "average", direction: "desc", nulls: "last" },
      { by: "key", direction: "desc", nulls: "last" },
    ];

    expect(levelGroupSorts({ field: "region", sort: own }, [byAmount, byRegion], [amount])).toEqual([
      ...own,
      { by: "aggregate", measure: "amount", aggregator: "sum", direction: "desc", nulls: "last" },
    ]);
    const bySum: GridGroupSort[] = [{ by: "aggregate", measure: "amount", aggregator: "sum", direction: "asc", nulls: "first" }];
    expect(levelGroupSorts({ field: "region", sort: bySum }, [byAmount], [amount])).toEqual(bySum);
  });

  it("orders by no aggregate whose first aggregator a server does not compute", () => {
    const running = { id: "amount", field: "amount", aggregations: ["runningTotal", "sum"] };
    expect(levelGroupSorts({ field: "region", sort: [] }, [byAmount], [running])).toEqual([]);
  });

  it("asks for the levels, measures, order, open groups and page sizes, as the contract takes them", () => {
    const north = groupPathId([{ kind: "value", value: "North" }]);
    const request = analyticsGroupsRequest(
      input({
        sorting: [byAmount],
        expansion: { default: "collapsed", except: [north, "[]", "broken"] },
        shown: new Map([
          [north, 120],
          ["[]", 9999],
          ["broken", 5],
        ]),
        pageSize: 0,
      }),
    );

    expect(GridAnalyticsGroupsRequestSchema.safeParse(request).success).toBe(true);
    expect(request).toMatchObject({
      levels: [
        {
          field: "region",
          sort: [
            { by: "rowCount", direction: "desc" },
            { by: "aggregate", measure: "amount" },
          ],
        },
      ],
      rowSorting: [byAmount],
      expansion: { default: "collapsed", except: [[{ kind: "value", value: "North" }]] },
      pageSizes: [1],
      groupPageSizes: [
        { path: [{ kind: "value", value: "North" }], pageSize: 120 },
        { path: [], pageSize: GRID_MAX_GROUP_PAGE_SIZE },
      ],
      cursors: [],
    });
  });

  it("asks for a numbered page of the top level for a pager, its size first, and no top-level show more", () => {
    const north = groupPathId([{ kind: "value", value: "North" }]);
    const shown = new Map([
      [north, 120],
      ["[]", 9999],
    ]);
    const request = analyticsGroupsRequest(input({ shown, pageSize: 50, topPage: { pageIndex: 2.7, pageSize: 3 } }));

    expect(GridAnalyticsGroupsRequestSchema.safeParse(request).success).toBe(true);
    expect(request).toMatchObject({
      pageSizes: [3, 50],
      groupPageSizes: [{ path: [{ kind: "value", value: "North" }], pageSize: 120 }],
      topPage: { pageIndex: 2 },
    });
    const far = analyticsGroupsRequest(input({ topPage: { pageIndex: -1, pageSize: 0 } }));
    expect(far).toMatchObject({ pageSizes: [1, expect.any(Number)], topPage: { pageIndex: 0 } });
    expect(analyticsGroupsRequest(input({ topPage: { pageIndex: 1e9, pageSize: 3 } })).topPage).toEqual({
      pageIndex: GRID_MAX_TOP_PAGE_INDEX,
    });
    expect(Object.hasOwn(analyticsGroupsRequest(input({})), "topPage")).toBe(false);
  });

  it("sends the group filters of the levels it asks for, and none when there are none", () => {
    const filter: GridGroupFilter = { depth: 0, measure: "amount", aggregator: "sum", operator: "gt", value: "10" };
    const deeper: GridGroupFilter = { ...filter, depth: 1 };
    const request = analyticsGroupsRequest(input({ having: [filter, deeper] }));
    expect(request.having).toEqual([filter]);
    expect(GridAnalyticsGroupsRequestSchema.safeParse(request).success).toBe(true);
    expect(Object.hasOwn(analyticsGroupsRequest(input({ having: [deeper] })), "having")).toBe(false);
  });

  it("keeps the newest open groups and page sizes when there are more than a request carries", () => {
    const ids = Array.from({ length: GRID_MAX_EXPANDED_GROUPS + 5 }, (_, index: number): string =>
      groupPathId([{ kind: "value", value: String(index) }]),
    );
    const request = analyticsGroupsRequest(
      input({ expansion: { default: "expanded", except: ids }, shown: new Map(ids.map((id: string) => [id, 10])) }),
    );

    expect(request.expansion.except).toHaveLength(GRID_MAX_EXPANDED_GROUPS);
    expect(request.expansion.except.at(0)).toEqual([{ kind: "value", value: "5" }]);
    expect(request.groupPageSizes).toHaveLength(GRID_MAX_GROUP_CURSORS);
  });

  it("shows one page more of a group, up to the largest page", () => {
    const shown = showMoreOf(new Map([["a", 50]]), "a", 50, 50);
    expect(shown.get("a")).toBe(100);
    expect(showMoreOf(shown, "b", GRID_MAX_GROUP_PAGE_SIZE, 50).get("b")).toBe(GRID_MAX_GROUP_PAGE_SIZE);
    expect([...showMoreOf(shown, "a", 100, 50).keys()]).toEqual(["a"]);
  });
});
