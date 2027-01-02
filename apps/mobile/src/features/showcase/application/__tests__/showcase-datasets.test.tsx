import type { GridFilterGroup, GridMatch, GridPage, GridQuery } from "@repo/contracts";
import { ApiProvider, createApiClient, type GridQueryPort } from "@repo/query";
import { emptyGridQuery, gridErr, gridOk, gridTransactionCommand, type GridTransactionCommand } from "@repo/ui-kit-logic";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type * as React from "react";
import { z } from "zod";

import { FakeApi, failure } from "../../../../../../../packages/query/test/fake-api";
import { FAKE_CSV, fakeShowcaseClient, type ShowcaseApiRecord } from "../../../../../test/fake-showcase-api";
import {
  readEveryMatchingRow,
  type ShowcaseRowChangeInput,
  useShowcaseCsvExport,
  useShowcaseDatasetFacets,
  useShowcaseDatasetSource,
  figuresOfAnswer,
  useShowcaseDatasetFigures,
  useShowcaseRowCommands,
  useShowcaseWrite,
  withoutExcluded,
} from "../showcase-datasets";

const INVOICE = z.object({ id: z.string(), merchant: z.string() });
const FIRST_PAGE: GridQuery = emptyGridQuery(2);
const PAID: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "status", operator: "eq", value: "paid" }],
};

/** The providers over a fresh fake showcase API, and its record. */
function fakeApi(): {
  readonly wrapper: (props: { readonly children: React.ReactNode }) => React.JSX.Element;
  readonly record: ShowcaseApiRecord;
} {
  const { client, record } = fakeShowcaseClient();
  /** The API provider over the fake. */
  const wrapper = ({ children }: { readonly children: React.ReactNode }): React.JSX.Element => (
    <ApiProvider client={client}>{children}</ApiProvider>
  );
  return { wrapper, record };
}

/** A read port over a fixed list of pages, by page index. */
function pagedPort(total: number | null, sizes: readonly number[]): GridQueryPort<number> {
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    load: async (query: GridQuery) => {
      const index = query.pagination.kind === "offset" ? query.pagination.pageIndex : 0;
      const size = sizes.at(index) ?? 0;
      return gridOk<GridPage<number>>({ rows: Array.from({ length: size }, (): number => index), total, nextCursor: null });
    },
  };
}

describe("the showcase's datasets", () => {
  it("reads a dataset's page through its schema", async () => {
    const { wrapper, record } = fakeApi();
    const { result } = await renderHook(() => useShowcaseDatasetSource("mobile-invoices", INVOICE), { wrapper });

    const page = await result.current.load(FIRST_PAGE, {});

    expect(page).toEqual(
      gridOk({
        rows: [
          { id: "INV-001", merchant: "Acme Coffee" },
          { id: "INV-002", merchant: "Bayview Books" },
        ],
        total: 4,
        nextCursor: null,
      }),
    );
    // The adapter reads the next page ahead, so the first query is the page asked for.
    expect(record.asked.at(0)).toEqual({ datasetId: "mobile-invoices", query: FIRST_PAGE });
  });

  it("counts a dataset's facets", async () => {
    const { wrapper } = fakeApi();
    const { result } = await renderHook(() => useShowcaseDatasetFacets("mobile-invoices"), { wrapper });

    expect(await result.current.facets({ match: { filter: null, search: "" }, fields: ["status"] }, {})).toEqual(
      gridOk({ facets: [] }),
    );
  });

  it("sends the changes a command routes to, and refuses one it does not", async () => {
    const { wrapper, record } = fakeApi();
    const route = (command: GridTransactionCommand): ShowcaseRowChangeInput[] | null =>
      command.transaction.origin === "edit"
        ? [{ datasetId: "mobile-invoices", rowId: "INV-001", changes: { merchant: "Acme" }, version: null }]
        : null;
    const { result } = await renderHook(() => useShowcaseRowCommands(route), { wrapper });
    const edit = gridTransactionCommand({ id: "c1", origin: "edit", commands: [{ type: "set-cells", cells: [] }] });
    const paste = gridTransactionCommand({ id: "c2", origin: "paste", commands: [{ type: "set-cells", cells: [] }] });

    expect((await result.current.execute(edit, {})).kind).toBe("applied");
    expect((await result.current.execute(paste, {})).kind).not.toBe("applied");
    expect(record.changes).toEqual([{ path: "mobile-invoices/INV-001", body: { changes: { merchant: "Acme" }, version: null } }]);
  });

  it("asks the API for a dataset's CSV of the rows a match reaches", async () => {
    const { wrapper, record } = fakeApi();
    const { result } = await renderHook(() => useShowcaseCsvExport("mobile-invoices"), { wrapper });
    let text = "";
    await act(async (): Promise<void> => {
      const file = await result.current({
        match: { sorting: [], filter: PAID, search: "" },
        columns: [{ field: "id", header: "Invoice" }],
        timeZone: "Asia/Kuala_Lumpur",
        signal: new AbortController().signal,
      });
      text = file.text;
    });

    expect(text).toBe(FAKE_CSV);
    expect(record.exports).toEqual([
      {
        sorting: [],
        filter: PAID,
        search: "",
        columns: [{ field: "id", header: "Invoice" }],
        timeZone: "Asia/Kuala_Lumpur",
        // The contract's defaults: a CSV, under the default title.
        format: "csv",
        title: "Export",
      },
    ]);
  });
});

describe("the API's own writes and figures", () => {
  it("adds, moves and removes rows, and says how each ended", async () => {
    const { wrapper, record } = fakeApi();
    const { result } = await renderHook(() => useShowcaseWrite(), { wrapper });

    expect(
      await result.current([{ kind: "add", datasetId: "mobile-invoices", values: { merchant: "Acme" }, draftId: "d" }]),
    ).toEqual({
      kind: "applied",
    });
    expect(
      await result.current([{ kind: "move", datasetId: "mobile-invoices", rowId: "INV-002", beforeRowId: null, version: null }]),
    ).toEqual({
      kind: "applied",
    });
    expect(await result.current([{ kind: "remove", datasetId: "mobile-invoices", rowId: "INV-001", version: null }])).toEqual({
      kind: "applied",
    });
    expect(
      await result.current([
        { kind: "change", datasetId: "mobile-invoices", rowId: "INV-003", changes: { merchant: "Acme" }, version: null },
      ]),
    ).toEqual({
      kind: "applied",
    });
    expect(record.writes.map(({ call }) => call)).toEqual([
      "POST /showcase-datasets/mobile-invoices/rows",
      "POST /showcase-datasets/mobile-invoices/rows/INV-002/move",
      "DELETE /showcase-datasets/mobile-invoices/rows/INV-001",
    ]);
  });

  it("says a write met a change made on the server", async () => {
    const api = new FakeApi(() => failure("CONFLICT", "This row changed"));
    const client = createApiClient({ baseUrl: "https://api.test", fetch: api.fetch, onChangeFailed: (): void => undefined });
    const wrapper = ({ children }: { readonly children: React.ReactNode }): React.JSX.Element => (
      <ApiProvider client={client}>{children}</ApiProvider>
    );
    const { result } = await renderHook(() => useShowcaseWrite(), { wrapper });

    expect(await result.current([{ kind: "remove", datasetId: "mobile-invoices", rowId: "INV-001", version: 1 }])).toEqual({
      kind: "refused",
      reason: "The rows changed on the server. Try again.",
    });
  });

  it("reads a dataset's figures from the API, leaving out those with no value", async () => {
    const { wrapper } = fakeApi();
    const none: GridMatch = {
      filter: { ...PAID, children: [{ kind: "condition", field: "id", operator: "eq", value: "none" }] },
      search: "",
    };
    const { result } = await renderHook(
      () => ({
        all: useShowcaseDatasetFigures("mobile-employees-6", [
          { field: "balance", aggregation: "sum" },
          { field: "id", aggregation: "count" },
        ]),
        empty: useShowcaseDatasetFigures("mobile-employees-6", [{ field: "balance", aggregation: "average" }], none),
        money: useShowcaseDatasetFigures("mobile-product-lines", [{ field: "revenueSen", aggregation: "sum" }]),
      }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.all.get("id:count")).toBe(6);
    });
    expect(result.current.all.get("balance:sum")).toBeGreaterThan(0);
    expect(result.current.money.get("revenueSen:sum")).toBeGreaterThan(0);
    expect(result.current.empty.size).toBe(0);
  });

  it("finds no figures in a pivot, or in an answer without a grand total", () => {
    expect(figuresOfAnswer(undefined).size).toBe(0);
    expect(figuresOfAnswer({ kind: "pivot", groups: [], total: { rowCount: 0, aggregates: [] }, truncated: null }).size).toBe(0);
    expect(
      figuresOfAnswer({
        kind: "groups",
        rowCount: 0,
        childCount: 0,
        total: null,
        idField: "id",
        children: { kind: "rows", rows: [], nextCursor: null },
      }).size,
    ).toBe(0);
  });
});

describe("withoutExcluded", () => {
  it("keeps the filter when no row is taken out", () => {
    expect(withoutExcluded(PAID, "id", [])).toBe(PAID);
  });

  it("takes the unticked rows out, with or without a filter", () => {
    const out = { kind: "condition", field: "id", operator: "notIn", values: ["INV-002"] };
    expect(withoutExcluded(null, "id", ["INV-002"])).toEqual({ kind: "group", combinator: "and", children: [out] });
    expect(withoutExcluded(PAID, "id", ["INV-002"])).toEqual({ kind: "group", combinator: "and", children: [PAID, out] });
  });
});

describe("readEveryMatchingRow", () => {
  const MATCH = { sorting: [], filter: null, search: "" };

  it("reads page after page until a short page", async () => {
    expect(await readEveryMatchingRow(pagedPort(null, [1000, 3]), MATCH, new AbortController().signal)).toHaveLength(1003);
  });

  it("stops at the total, even when the last page is full", async () => {
    expect(await readEveryMatchingRow(pagedPort(1000, [1000, 1000]), MATCH, new AbortController().signal)).toHaveLength(1000);
  });

  it("stops after the most pages an export reads", async () => {
    const full = Array.from({ length: 101 }, (): number => 1000);
    expect(await readEveryMatchingRow(pagedPort(null, full), MATCH, new AbortController().signal)).toHaveLength(100_000);
  });

  it("fails as the read fails", async () => {
    const failing: GridQueryPort<number> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: async () => gridErr({ code: "unavailable", message: "Down" }),
    };
    await expect(readEveryMatchingRow(failing, MATCH, new AbortController().signal)).rejects.toThrow("Down");
  });
});
