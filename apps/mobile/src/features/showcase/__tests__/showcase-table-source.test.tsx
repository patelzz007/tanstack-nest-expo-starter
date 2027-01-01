import type { GridFilterGroup, GridQuery } from "@repo/contracts";
import {
  emptyGridQuery,
  gridApplied,
  gridOk,
  gridRejected,
  type GridCommandPort,
  type GridQueryPort,
  gridTransactionCommand,
  type GridTransactionCommand,
  type SelectionScope,
} from "@repo/ui-kit-logic";
import type { DataTableServerExportAnswer, DataTableServerExportRequest } from "@repo/ui-native/components/data-table";
import { act, renderHook } from "@testing-library/react-native";
import type * as React from "react";
import { z } from "zod";

import { FAKE_CSV, type ShowcaseApiRecord, ShowcaseApiProvider } from "../../../../test/fake-showcase-api";
import {
  changeShowcaseRows,
  showcaseRowChangesOf,
  useShowcaseBulkTarget,
  useShowcaseServerExport,
  useShowcaseTable,
} from "../examples/showcase-table-source";

interface Invoice {
  readonly id: string;
}

const INVOICE = z.object({ id: z.string() });
const PAID: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "status", operator: "eq", value: "paid" }],
};
const CAPABILITIES = { sorting: true, filtering: true, search: true, grouping: false, totals: true };

/** An invoice's id. */
function invoiceId(row: Invoice): string {
  return row.id;
}

/** A read port that answers every query with `rows`, and records the queries. */
function fixedPort(rows: readonly Invoice[]): GridQueryPort<Invoice> & { readonly queries: GridQuery[] } {
  const queries: GridQuery[] = [];
  return {
    capabilities: CAPABILITIES,
    queries,
    load: async (query: GridQuery) => {
      queries.push(query);
      return gridOk({ rows, total: rows.length, nextCursor: null });
    },
  };
}

/** A command port that answers with `answer` (or throws when it is `null`), and records the commands. */
function commandPort(answer: "applied" | "rejected" | null): GridCommandPort<GridTransactionCommand> & {
  readonly sent: GridTransactionCommand[];
} {
  const sent: GridTransactionCommand[] = [];
  return {
    sent,
    execute: async (command: GridTransactionCommand) => {
      sent.push(command);
      if (answer === null) throw new Error("Offline");
      return answer === "applied" ? gridApplied(command.commandId) : gridRejected(command.commandId, "No");
    },
  };
}

/** The API provider over a fresh fake, whose record lands in `held`. */
function wrapperOf(held: ShowcaseApiRecord[]): (props: { readonly children: React.ReactNode }) => React.JSX.Element {
  return ({ children }: { readonly children: React.ReactNode }): React.JSX.Element => (
    <ShowcaseApiProvider
      record={(record: ShowcaseApiRecord): void => {
        held.push(record);
      }}
    >
      {children}
    </ShowcaseApiProvider>
  );
}

/** An export request for `format`. */
function exportRequest(
  format: DataTableServerExportRequest["format"],
  excludedIds: readonly string[],
): DataTableServerExportRequest {
  return {
    format,
    query: { sorting: [], filter: PAID, search: "" },
    excludedIds,
    fields: ["id", "merchant"],
    fileName: "invoices",
    signal: new AbortController().signal,
  };
}

describe("showcaseRowChangesOf", () => {
  it("sends one change a row, one field naming its column", () => {
    const command = gridTransactionCommand({
      id: "t1",
      origin: "edit",
      commands: [
        {
          type: "set-cells",
          cells: [
            { rowId: "1", columnId: "header", value: "Cover" },
            { rowId: "2", columnId: "target", value: 4 },
            { rowId: "2", columnId: "limit", value: 9 },
          ],
        },
      ],
    });
    expect(showcaseRowChangesOf("mobile-sections", command)).toEqual([
      { datasetId: "mobile-sections", rowId: "1", columnId: "header", changes: { header: "Cover" }, version: null },
      { datasetId: "mobile-sections", rowId: "2", changes: { target: 4, limit: 9 }, version: null },
    ]);
  });

  it("refuses a transaction with a command a table does not send here", () => {
    const command = gridTransactionCommand({ id: "t2", origin: "rows", commands: [{ type: "delete-rows", rowIds: ["1"] }] });
    expect(showcaseRowChangesOf("mobile-sections", command)).toBeNull();
  });
});

describe("changeShowcaseRows", () => {
  it("sends one transaction for every row and field, and says whether it was applied", async () => {
    const applied = commandPort("applied");
    expect(await changeShowcaseRows(applied, ["1", "2"], { status: "Done" })).toBe(true);
    expect(applied.sent.at(0)?.transaction).toEqual(
      expect.objectContaining({
        origin: "bulk-action",
        commands: [
          {
            type: "set-cells",
            cells: [
              { rowId: "1", columnId: "status", value: "Done" },
              { rowId: "2", columnId: "status", value: "Done" },
            ],
          },
        ],
      }),
    );
    expect(await changeShowcaseRows(commandPort("rejected"), ["1"], { status: "Done" })).toBe(false);
    expect(await changeShowcaseRows(commandPort(null), ["1"], { status: "Done" })).toBe(false);
  });

  it("sends nothing for no rows", async () => {
    const port = commandPort("applied");
    expect(await changeShowcaseRows(port, [], { status: "Done" })).toBe(false);
    expect(port.sent).toEqual([]);
  });
});

describe("useShowcaseBulkTarget", () => {
  const ROWS: readonly Invoice[] = [{ id: "INV-001" }, { id: "INV-002" }];
  const QUERY: GridQuery = { ...emptyGridQuery(5), filter: PAID };

  it("reaches the ticked rows until every matching row is selected", async () => {
    const port = fixedPort(ROWS);
    const { result } = await renderHook(() => useShowcaseBulkTarget(port, invoiceId));
    expect(await result.current.idsOf([{ id: "INV-009" }])).toEqual(["INV-009"]);

    const explicit: SelectionScope = { kind: "explicit", queryKey: "k", ids: new Set(["INV-009"]) };
    await act(async (): Promise<void> => {
      result.current.onSelectionChange(explicit);
      await Promise.resolve();
    });
    expect(await result.current.idsOf([{ id: "INV-009" }])).toEqual(["INV-009"]);
    expect(port.queries).toEqual([]);
  });

  it("reads every matching row, less the unticked ones, by the table's query", async () => {
    const port = fixedPort(ROWS);
    const { result } = await renderHook(() => useShowcaseBulkTarget(port, invoiceId));
    const all: SelectionScope = { kind: "all-matching", queryKey: "k", excluded: new Set(["INV-003"]), total: 3 };
    await act(async (): Promise<void> => {
      result.current.onQueryChange(QUERY);
      result.current.onSelectionChange(all);
      await Promise.resolve();
    });

    expect(await result.current.idsOf([])).toEqual(["INV-001", "INV-002"]);
    expect(port.queries.at(0)?.filter).toEqual({
      kind: "group",
      combinator: "and",
      children: [PAID, { kind: "condition", field: "id", operator: "notIn", values: ["INV-003"] }],
    });
  });

  it("reaches the ticked rows when the table has not said its query", async () => {
    const port = fixedPort(ROWS);
    const { result } = await renderHook(() => useShowcaseBulkTarget(port, invoiceId));
    await act(async (): Promise<void> => {
      result.current.onSelectionChange({ kind: "all-matching", queryKey: "k", excluded: new Set(), total: 2 });
      await Promise.resolve();
    });
    expect(await result.current.rowsOf([{ id: "INV-001" }])).toEqual([{ id: "INV-001" }]);
  });
});

describe("useShowcaseServerExport", () => {
  it("has the API write the CSV of the match, less the unticked rows, each field under its header", async () => {
    const held: ShowcaseApiRecord[] = [];
    const port = fixedPort([]);
    const headerOf = (field: string): string => field.toUpperCase();
    const { result } = await renderHook(() => useShowcaseServerExport("mobile-invoices", port, "id", headerOf), {
      wrapper: wrapperOf(held),
    });
    let answer: DataTableServerExportAnswer<Invoice> | null = null;
    await act(async (): Promise<void> => {
      answer = await result.current(exportRequest("csv", ["INV-002"]));
    });

    expect(answer).toEqual({
      kind: "file",
      file: { format: "csv", filename: "invoices.csv", mimeType: "text/csv", text: FAKE_CSV },
    });
    expect(held.at(0)?.exports.at(0)).toEqual(
      expect.objectContaining({
        columns: [
          { field: "id", header: "ID" },
          { field: "merchant", header: "MERCHANT" },
        ],
        filter: {
          kind: "group",
          combinator: "and",
          children: [PAID, { kind: "condition", field: "id", operator: "notIn", values: ["INV-002"] }],
        },
      }),
    );
  });

  it("reads the rows through the read port for the formats the API does not write", async () => {
    const port = fixedPort([{ id: "INV-001" }]);
    const { result } = await renderHook(() => useShowcaseServerExport("mobile-invoices", port), { wrapper: wrapperOf([]) });
    let answer: DataTableServerExportAnswer<Invoice> | null = null;
    await act(async (): Promise<void> => {
      answer = await result.current(exportRequest("json", []));
    });

    expect(answer).toEqual({ kind: "rows", rows: [{ id: "INV-001" }] });
    expect(port.queries.at(0)?.filter).toEqual(PAID);
  });
});

describe("useShowcaseTable", () => {
  it("gives a dataset's read, facet, command and export ports", async () => {
    const { result } = await renderHook(() => useShowcaseTable("mobile-invoices", INVOICE), { wrapper: wrapperOf([]) });
    expect(result.current).toEqual({
      source: expect.objectContaining({ load: expect.any(Function) }),
      facets: expect.objectContaining({ facets: expect.any(Function) }),
      commands: expect.objectContaining({ execute: expect.any(Function) }),
      serverExport: expect.any(Function),
    });
    let applied = false;
    await act(async (): Promise<void> => {
      applied = await changeShowcaseRows(result.current.commands, ["INV-001"], { merchant: "Acme" });
    });
    expect(applied).toBe(true);
  });
});
