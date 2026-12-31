// The cross-platform boundary (spec §7, Phase 12), from the app's side: the grid's wire contract (@repo/contracts) and
// the shared data grid domain (@repo/ui-kit-logic) load and run under the app's Jest, with no DOM, and inside the
// Hermes-like runtime the native kit's tests use.
import { countGridFilterConditions, GRID_MAX_PAGE_SIZE, GridPageSchema, GridQuerySchema } from "@repo/contracts";
import {
  CurrencyFormatSpecSchema,
  createGridQuery,
  createRuntimeGridTimeZoneSource,
  createSelectionScope,
  reconcileSelectionScope,
  toggleSelectionScopeRow,
  formatCurrencyValue,
  formatInstantValue,
  formatResultText,
  resolveDisplayRegion,
} from "@repo/ui-kit-logic";
import { z } from "zod";

import { hasDom, withHermesRuntime } from "../../../../../packages/ui-native/test/hermes-runtime";

const QUERY = {
  sorting: [{ field: "createdAt", direction: "desc", nulls: "last" }],
  filter: null,
  search: "kopi",
  pagination: { kind: "cursor", cursor: null, pageSize: 25 },
  grouping: [],
};

describe("the grid's contract and domain in the phone app", () => {
  it("runs where there is no DOM", () => {
    expect(hasDom()).toBe(false);
  });

  it("parses a query and a page with the wire schemas, and refuses one past its bounds", () => {
    expect(GridQuerySchema.safeParse(QUERY).success).toBe(true);
    expect(
      GridQuerySchema.safeParse({ ...QUERY, pagination: { kind: "offset", pageIndex: 0, pageSize: GRID_MAX_PAGE_SIZE + 1 } })
        .success,
    ).toBe(false);
    expect(
      GridPageSchema(z.object({ id: z.string() })).safeParse({ rows: [{ id: "o1" }], total: null, nextCursor: null }).success,
    ).toBe(true);
    expect(
      countGridFilterConditions({
        kind: "group",
        combinator: "or",
        children: [{ kind: "condition", field: "status", operator: "isEmpty" }],
      }),
    ).toBe(1);
  });

  it("builds the query value object, and resets a selection when what matches changes", () => {
    const picked = toggleSelectionScopeRow(createSelectionScope("orders?search=kopi"), "o1");

    expect(createGridQuery(QUERY).ok).toBe(true);
    expect(reconcileSelectionScope(picked, "orders?search=kopi").reset).toBe(false);
    expect(reconcileSelectionScope(picked, "orders?search=teh").reset).toBe(true);
  });

  it("writes an amount and an instant in the phone's own zone, on Hermes's Intl", () => {
    const written = withHermesRuntime(() => {
      const region = resolveDisplayRegion({
        locale: "en-MY",
        viewerTimeZone: createRuntimeGridTimeZoneSource().current(),
      });
      return {
        amount: formatResultText(
          formatCurrencyValue(-199_990, "MYR", CurrencyFormatSpecSchema.parse({ negative: "tone" }), "en-MY"),
          "",
        ),
        source: region.source,
        updated: formatResultText(
          formatInstantValue(Date.UTC(2026, 11, 31, 17), "date", { ...region, timeZone: "Asia/Kuala_Lumpur" }),
          "",
        ),
      };
    });

    expect(written).toEqual({ amount: "-RM 1,999.90", source: "viewer", updated: "1 Jan 2027" });
  });
});
