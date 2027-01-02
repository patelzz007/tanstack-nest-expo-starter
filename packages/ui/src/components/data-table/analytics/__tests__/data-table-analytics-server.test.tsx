import type {
  GridAnalyticsGroupRow,
  GridAnalyticsGroupsRequest,
  GridAnalyticsGroupsResult,
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridFilterCondition,
  GridGroupKey as GroupKey,
} from "@repo/contracts";
import {
  gridApplied,
  type GridBulkActionCommand,
  type GridCommandPort,
  type GridCommandResult,
  type GridLoadError,
  type GridResult,
  type GridWarning,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  aggregation,
  bulkActions,
  columnSizing,
  DataTable,
  exporting,
  grouping,
  pagination,
  rowSelection,
  sorting,
  totals,
  type DataTableFeature,
  type DataTableProps,
  type GridAnalyticsPort,
} from "@repo/ui/components/data-table";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { renderOnServerThenHydrate } from "../../../../../test/server-render";
import { memorySink, textOf } from "../../../../internal/data-grid/features/exporting/__tests__/export-fixtures";
import type { DataTableServerExport } from "../../../../internal/data-grid/features/exporting/export-plan";
import { analyticsBulkView } from "../use-analytics-selection";
import { bodyLines, SALE_COLUMNS, SALES, saleId, type Sale } from "./analytics-fixtures";

const NORTH: GroupKey = { kind: "value", value: "North" };
const SOUTH: GroupKey = { kind: "value", value: "South" };
const NONE: GroupKey = { kind: "null" };

/** The condition of a region's group. */
function regionIs(value: string): GridFilterCondition {
  return { kind: "condition", field: "region", operator: "eq", value };
}

/** A region's group row with its sum in sen. */
function regionGroup(
  key: GroupKey,
  conditions: readonly GridFilterCondition[],
  rows: readonly Sale[] | null,
  sum: number,
  parts: Partial<GridAnalyticsGroupRow<Sale>> = {},
): GridAnalyticsGroupRow<Sale> {
  return {
    key,
    path: [key],
    conditions,
    rowCount: rows?.length ?? 2,
    childCount: rows?.length ?? 2,
    aggregates: [{ measure: "amount", aggregator: "sum", value: { kind: "money", currency: "MYR", minor: String(sum) } }],
    children: rows === null ? null : { kind: "rows", rows, nextCursor: null },
    ...parts,
  };
}

const NORTH_ROWS = SALES.filter((sale: Sale): boolean => sale.region === "North");

/** The server's answer: North open with its three sales, South and the blank region closed. */
function answerOf(north: Partial<GridAnalyticsGroupRow<Sale>> = {}): GridAnalyticsGroupsResult<Sale> {
  return {
    kind: "groups",
    rowCount: 6,
    childCount: 3,
    total: {
      aggregates: [{ measure: "amount", aggregator: "sum", value: { kind: "money", currency: "MYR", minor: "4050" } }],
    },
    idField: "id",
    children: {
      kind: "groups",
      nextCursor: null,
      groups: [
        regionGroup(NORTH, [regionIs("North")], NORTH_ROWS, 3520, north),
        regionGroup(SOUTH, [regionIs("South")], null, 30),
        regionGroup(NONE, [{ kind: "condition", field: "region", operator: "isEmpty" }], null, 500, { rowCount: 1 }),
      ],
    },
  };
}

type AnalyseResult = GridResult<GridAnalyticsResult<Sale>, GridLoadError>;

/** A port that answers every request with `answer` (or what `answerFor` says), keeping the requests. */
function serverPort(
  answerFor: (request: GridAnalyticsRequest, call: number) => AnalyseResult = () => ({ ok: true, value: answerOf() }),
  peek?: GridAnalyticsResult<Sale>,
): { readonly port: GridAnalyticsPort<Sale>; readonly requests: GridAnalyticsRequest[] } {
  const requests: GridAnalyticsRequest[] = [];
  return {
    requests,
    port: {
      analyse: (request: GridAnalyticsRequest): Promise<AnalyseResult> => {
        requests.push(request);
        return Promise.resolve(answerFor(request, requests.length));
      },
      ...(peek === undefined ? {} : { peek: (): GridAnalyticsResult<Sale> => peek }),
    },
  };
}

/** The last grouped request the port received. */
function lastGroups(requests: readonly GridAnalyticsRequest[]): GridAnalyticsGroupsRequest {
  const last = requests.findLast((request: GridAnalyticsRequest): boolean => request.kind === "groups");
  if (last?.kind !== "groups") throw new Error("No grouped request.");
  return last;
}

/** A command port that applies every command, keeping them. */
function commandPort(): { readonly port: GridCommandPort<GridBulkActionCommand>; readonly commands: GridBulkActionCommand[] } {
  const commands: GridBulkActionCommand[] = [];
  return {
    commands,
    port: {
      execute: (command: GridBulkActionCommand): Promise<GridCommandResult> => {
        commands.push(command);
        return Promise.resolve(gridApplied(command.commandId));
      },
    },
  };
}

const REVENUE: DataTableFeature = aggregation({
  measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }],
});

/** Renders the sales table over `port`, grouped by region, with `extra` features. */
function renderServer(
  port: GridAnalyticsPort<Sale>,
  extra: readonly DataTableFeature[] = [],
  props: Partial<DataTableProps<Sale>> = {},
): ReturnType<typeof render> {
  return render(
    <DataTable
      columns={SALE_COLUMNS}
      getRowId={saleId}
      aria-label="Sales"
      analyticsSource={port}
      features={[sorting(), grouping(), REVENUE, totals({ grandTotal: true }), ...extra]}
      initialAnalyticsState={{ grouping: [{ column: "region" }] }}
      {...props}
    />,
  );
}

/** The grouped table, once the server's groups are drawn. */
async function groupedTable(): Promise<HTMLElement> {
  const table = await screen.findByRole("treegrid", { name: "Sales" });
  await within(table).findByRole("rowheader", { name: /^Region: North/u });
  return table;
}

/** The grid's one live region. */
function announcer(container: HTMLElement): HTMLElement {
  const region = container.querySelector<HTMLElement>('[data-slot="data-table-announcer"]');
  if (region === null) throw new Error("No live region.");
  return region;
}

describe("the analytics view over a server", () => {
  it("asks the server for the groups, their measures and the grand total, and draws its answer as a treegrid", async () => {
    const { port, requests } = serverPort();
    renderServer(port);
    const table = await groupedTable();
    expect(lastGroups(requests)).toMatchObject({
      kind: "groups",
      levels: [{ field: "region", sort: [] }],
      measures: [{ id: "amount", field: "amount", aggregations: ["sum"], scale: 2, rounding: "half-even" }],
      grandTotal: true,
    });
    expect(bodyLines(table)).toEqual([
      "▾ Region: North3 rows",
      "#1",
      "#3",
      "#6",
      "▸ Region: South2 rows",
      "▸ Region: (No value)1 row",
    ]);
    const north = within(table)
      .getByRole("rowheader", { name: /^Region: North/u })
      .closest("tr");
    expect(north).toHaveAttribute("aria-level", "1");
    expect(north).toHaveAttribute("aria-expanded", "true");
    expect(
      within(table)
        .getByRole("rowheader", { name: /^Region: South/u })
        .closest("tr"),
    ).toHaveAttribute("aria-expanded", "false");
    expect(table.querySelector('tr[data-row-id="1"]')).toHaveAttribute("aria-level", "2");
    expect(
      within(table)
        .getByRole("rowheader", { name: /^Grand total/u })
        .closest("tr"),
    ).toHaveTextContent("RM 40.50");
  });

  it("opens and closes a group through the request, and by the arrow keys", async () => {
    const { port, requests } = serverPort();
    renderServer(port);
    await groupedTable();
    const toggle = screen.getByRole("button", { name: "Collapse Region: North" });
    fireEvent.keyDown(toggle, { key: "ArrowRight" });
    fireEvent.keyDown(toggle, { key: "ArrowLeft" });
    await waitFor(() => expect(lastGroups(requests).expansion).toEqual({ default: "expanded", except: [[NORTH]] }));
    fireEvent.keyDown(screen.getByRole("button", { name: "Expand Region: South" }), { key: "Enter" });
    fireEvent.keyDown(screen.getByRole("button", { name: "Expand Region: South" }), { key: "ArrowLeft" });
    fireEvent.keyDown(screen.getByRole("button", { name: "Expand Region: South" }), { key: "ArrowRight" });
    await waitFor(() => expect(lastGroups(requests).expansion.except).toHaveLength(2));
  });

  it("sorts the groups by a measure's aggregate, or by their key, from the header, several with Shift", async () => {
    const { port, requests } = serverPort();
    const { container } = renderServer(port);
    await groupedTable();
    fireEvent.click(screen.getByRole("button", { name: /^Amount/u }));
    await waitFor(() =>
      expect(lastGroups(requests).levels.at(0)?.sort).toEqual([
        { by: "aggregate", measure: "amount", aggregator: "sum", direction: "desc", nulls: "last" },
      ]),
    );
    expect(lastGroups(requests).rowSorting).toEqual([{ field: "amount", direction: "desc", nulls: "last" }]);
    await waitFor(() => expect(announcer(container)).toHaveTextContent("Sorted by Amount, descending"));
    fireEvent.click(screen.getByRole("button", { name: /^Region/u }), { shiftKey: true });
    await waitFor(() =>
      expect(
        lastGroups(requests)
          .levels.at(0)
          ?.sort.map((sort) => sort.by),
      ).toEqual(["aggregate", "key"]),
    );
    expect(screen.getByRole("columnheader", { name: /^Amount/u })).toHaveAttribute("aria-sort", "descending");
  });

  it("pages the top-level groups by number with a pager, the server cutting and counting them", async () => {
    const { port, requests } = serverPort((request: GridAnalyticsRequest) => ({
      ok: true,
      value: {
        ...answerOf(),
        childCount: 7,
        ...(request.kind === "groups" && request.topPage?.pageIndex === 2
          ? { children: { ...answerOf().children, groups: [regionGroup(SOUTH, [regionIs("South")], null, 30)] } }
          : {}),
      },
    }));
    renderServer(port, [pagination({ pageSizes: [3, 5] })], {
      initialState: { pagination: { kind: "offset", pageIndex: 0, pageSize: 3 } },
    });
    await groupedTable();
    expect(lastGroups(requests)).toMatchObject({ topPage: { pageIndex: 0 }, pageSizes: [3, 50] });
    expect(screen.getByText("1–3 of 7")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Show more/u })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Last page" }));
    await waitFor(() => expect(lastGroups(requests).topPage).toEqual({ pageIndex: 2 }));
    expect(await screen.findByText("7–7 of 7")).toBeInTheDocument();
  });

  it("shows more of a group whose page ends before its records do", async () => {
    const { port, requests } = serverPort(() => ({
      ok: true,
      value: answerOf({ childCount: 80, rowCount: 80, children: { kind: "rows", rows: NORTH_ROWS, nextCursor: "next" } }),
    }));
    renderServer(port);
    const table = await groupedTable();
    fireEvent.click(within(table).getByRole("button", { name: "Show more (3 of 80 shown)" }));
    await waitFor(() => expect(lastGroups(requests).groupPageSizes).toEqual([{ path: [NORTH], pageSize: 53 }]));
  });

  it("selects a whole group by query, tri-state up the tree, and the bulk bar acts on it after the count", async () => {
    const user = userEvent.setup();
    const { port } = serverPort();
    const commands = commandPort();
    const { container } = renderServer(port, [
      rowSelection(),
      bulkActions({ port: commands.port, actions: [{ id: "archive", label: "Archive" }], newCommandId: () => "c1" }),
    ]);
    await groupedTable();
    const everything = screen.getByRole("checkbox", { name: "Select every matching row" });
    await user.click(screen.getByRole("checkbox", { name: "Select every row in Region: South" }));
    expect(screen.getByRole("checkbox", { name: "Select every row in Region: South" })).toBeChecked();
    expect(everything).toHaveAttribute("aria-checked", "mixed");
    await waitFor(() => expect(announcer(container)).toHaveTextContent("2 rows selected"));
    await user.click(screen.getByRole("checkbox", { name: "Select every row in Region: North" }));
    await user.click(screen.getByRole("checkbox", { name: "Select row 3" }));
    expect(screen.getByRole("checkbox", { name: "Select every row in Region: North" })).toHaveAttribute("aria-checked", "mixed");
    expect(screen.getByRole("row", { name: /^Select row 1/u })).toHaveAttribute("aria-selected", "true");

    const bar = screen.getByRole("group", { name: "Bulk actions" });
    expect(bar).toHaveTextContent("All 4 selected");
    await user.click(within(bar).getByRole("button", { name: "Archive" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Archive 4 rows?");
    await user.click(within(dialog).getByRole("button", { name: "Archive" }));
    await waitFor(() => expect(commands.commands).toHaveLength(1));
    expect(commands.commands.at(0)?.target).toMatchObject({
      kind: "all-matching",
      count: 4,
      excludedRowIds: ["3"],
      filter: {
        kind: "group",
        combinator: "and",
        children: [{ kind: "group", combinator: "or", children: [regionIs("South"), regionIs("North")] }],
      },
    });
    await waitFor(() => expect(everything).not.toBeChecked());
    expect(everything).not.toHaveAttribute("aria-checked", "mixed");
  });

  it("selects every matching row from the header, and clears it from the bar", async () => {
    const user = userEvent.setup();
    const { port } = serverPort();
    const commands = commandPort();
    renderServer(port, [rowSelection(), bulkActions({ port: commands.port, actions: [{ id: "archive", label: "Archive" }] })]);
    await groupedTable();
    await user.click(screen.getByRole("checkbox", { name: "Select every matching row" }));
    expect(screen.getByRole("checkbox", { name: "Select every row in Region: South" })).toBeChecked();
    const bar = screen.getByRole("group", { name: "Bulk actions" });
    expect(bar).toHaveTextContent("All 6 selected");
    await user.click(within(bar).getByRole("button", { name: "Clear" }));
    expect(screen.getByRole("checkbox", { name: "Select every matching row" })).not.toBeChecked();
    expect(screen.queryByRole("group", { name: "Bulk actions" })).toBeNull();
  });

  it("acts on picked records by id when no group is ticked", async () => {
    const user = userEvent.setup();
    const { port } = serverPort();
    const commands = commandPort();
    renderServer(port, [
      rowSelection(),
      bulkActions({ port: commands.port, actions: [{ id: "archive", label: "Archive" }], newCommandId: () => "c2" }),
    ]);
    await groupedTable();
    await user.click(screen.getByRole("checkbox", { name: "Select row 6" }));
    await user.click(within(screen.getByRole("group", { name: "Bulk actions" })).getByRole("button", { name: "Archive" }));
    await waitFor(() => expect(commands.commands.at(0)?.target).toEqual({ kind: "rows", rowIds: ["6"] }));
  });

  it("refuses, and says why, a tick that no query could carry", async () => {
    const user = userEvent.setup();
    const many: GridFilterCondition = {
      kind: "condition",
      field: "region",
      operator: "in",
      values: Array.from({ length: 1001 }, (_, index: number): string => `r${String(index)}`),
    };
    const { port } = serverPort(() => ({ ok: true, value: answerOf({ conditions: [many] }) }));
    const { container } = renderServer(port, [rowSelection()]);
    await groupedTable();
    const north = screen.getByRole("checkbox", { name: "Select every row in Region: North" });
    await user.click(north);
    expect(north).not.toBeChecked();
    await waitFor(() => expect(announcer(container)).toHaveTextContent("That selection is too complex"));
  });

  it("starts a new selection when the grouping changes", async () => {
    const user = userEvent.setup();
    const { port } = serverPort();
    const view = renderServer(port, [rowSelection()]);
    await groupedTable();
    await user.click(screen.getByRole("checkbox", { name: "Select every row in Region: South" }));
    view.rerender(
      <DataTable
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        analyticsSource={port}
        features={[sorting(), grouping(), REVENUE, totals({ grandTotal: true }), rowSelection()]}
        analyticsState={{ grouping: [{ column: "product" }] }}
      />,
    );
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Select every matching row" })).not.toBeChecked());
  });

  it("shows placeholders while the groups load, then says the load failed and tries again", async () => {
    const { port, requests } = serverPort((_request, call) =>
      call === 1 ? { ok: false, error: { code: "unavailable", message: "down" } } : { ok: true, value: answerOf() },
    );
    const { container } = renderServer(port);
    expect(container.querySelectorAll('[data-slot="data-table-loading-row"]')).toHaveLength(3);
    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(retry);
    await groupedTable();
    expect(requests).toHaveLength(2);
  });

  it("keeps the groups it has, under an error banner, when a later load fails", async () => {
    const { port } = serverPort((_request, call) =>
      call === 1 ? { ok: true, value: answerOf() } : { ok: false, error: { code: "unavailable", message: "down" } },
    );
    const { container } = renderServer(port);
    await groupedTable();
    fireEvent.click(screen.getByRole("button", { name: "Collapse Region: North" }));
    await waitFor(() => expect(container.querySelector('[data-slot="data-table-error"]')).not.toBeNull());
    expect(screen.getByRole("rowheader", { name: /^Region: South/u })).toBeInTheDocument();
  });

  it("says so when the server finds no rows", async () => {
    const { port } = serverPort(() => ({
      ok: true,
      value: {
        kind: "groups",
        rowCount: 0,
        childCount: 0,
        total: null,
        idField: "id",
        children: { kind: "groups", groups: [], nextCursor: null },
      },
    }));
    const { container } = renderServer(port);
    expect(await screen.findByRole("cell", { name: "No rows" })).toBeInTheDocument();
    await waitFor(() => expect(announcer(container)).toHaveTextContent("No rows"));
  });

  it("says nothing of no rows while its groups are closed and none of their records is loaded", async () => {
    const closed = answerOf({ children: null });
    const { port } = serverPort(() => ({ ok: true, value: closed }));
    const { container } = renderServer(port, [], {
      initialAnalyticsState: { grouping: [{ column: "region" }], groupExpansion: { default: "collapsed", except: [] } },
    });
    await groupedTable();
    await waitFor(() => expect(announcer(container)).toBeEmptyDOMElement());
  });

  it("renders the groups a port already holds on the server, and hydrates without a mismatch", () => {
    const { port, requests } = serverPort(undefined, answerOf());
    const report = renderOnServerThenHydrate(
      <DataTable
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        analyticsSource={port}
        features={[sorting(), grouping(), REVENUE, totals({ grandTotal: true }), rowSelection()]}
        initialAnalyticsState={{ grouping: [{ column: "region" }] }}
      />,
    );
    expect(report.html).toContain("North");
    expect(report.html).toContain("RM 40.50");
    expect(report.recoverableErrors).toBe(0);
    expect(report.consoleErrors).toBe(0);
    expect(requests).toHaveLength(0);
    report.unmount();
  });

  it("has no accessibility violations, grouped and selectable", async () => {
    const { port } = serverPort();
    const { container } = renderServer(port, [rowSelection()]);
    await groupedTable();
    await act(async () => {
      expect(await accessibilityViolations(container)).toEqual([]);
    });
  });

  it("sends the group filters to the server, on the deepest level unless they name one, and warns of one it cannot", async () => {
    const warn = vi.fn<(warning: GridWarning) => void>();
    const { port, requests } = serverPort();
    renderServer(port, [], {
      warnings: { warn },
      initialAnalyticsState: {
        grouping: [{ column: "region" }],
        groupFilters: [
          { id: "f1", column: "amount", aggregator: "sum", operator: "gt", value: "1.50" },
          { id: "f2", column: "amount", aggregator: "sum", operator: "lte", value: "-0", depth: 0 },
          { id: "f3", column: "amount", aggregator: "median", operator: "gt", value: "1" },
          { id: "f4", column: "amount", aggregator: "sum", operator: "gt", value: "lots" },
          { id: "f5", column: "amount", aggregator: "sum", operator: "gt", value: "1", depth: 1 },
        ],
      },
    });
    await groupedTable();
    expect(lastGroups(requests).having).toEqual([
      { depth: 0, measure: "amount", aggregator: "sum", operator: "gt", value: "1.5" },
      { depth: 0, measure: "amount", aggregator: "sum", operator: "lte", value: "0" },
    ]);
    const messages = warn.mock.calls.map(([warning]): string => warning.message);
    expect(messages).toContain(
      'The group filter "f3" reads "median" of "amount", which the server is not asked for; it is ignored.',
    );
    expect(messages).toContain('The group filter "f4" compares with "lots", which is not a number; it is ignored.');
  });

  it("asks for a percentage of the parent's total, at the places a percentage needs", async () => {
    const { port, requests } = serverPort();
    const shares = aggregation({
      measures: [
        {
          column: "amount",
          kind: "money",
          currency: "MYR",
          aggregations: ["sum", { aggregator: "percentOfTotal", percentOf: "parent" }],
        },
      ],
    });
    render(
      <DataTable
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        analyticsSource={port}
        features={[grouping(), shares]}
        initialAnalyticsState={{ grouping: [{ column: "region" }] }}
      />,
    );
    await groupedTable();
    expect(lastGroups(requests).measures).toEqual([
      {
        id: "amount",
        field: "amount",
        aggregations: ["sum", "percentOfTotal"],
        scale: 10,
        rounding: "half-even",
        percentOf: "parent",
      },
    ]);
  });

  it("opens and closes a group by the arrow keys mirrored in right-to-left text", async () => {
    const { port, requests } = serverPort();
    render(
      <div dir="rtl">
        <DataTable
          columns={SALE_COLUMNS}
          getRowId={saleId}
          aria-label="Sales"
          analyticsSource={port}
          features={[grouping(), REVENUE]}
          initialAnalyticsState={{ grouping: [{ column: "region" }] }}
        />
      </div>,
    );
    await groupedTable();
    fireEvent.keyDown(screen.getByRole("button", { name: "Collapse Region: North" }), { key: "ArrowRight" });
    await waitFor(() => expect(lastGroups(requests).expansion.except).toEqual([[NORTH]]));
  });

  it("asks for measures the server computes, with their scale and rounding, and warns about the others", async () => {
    const warn = vi.fn();
    const { port, requests } = serverPort();
    renderServer(port, [], {
      warnings: { warn },
      features: [
        grouping(),
        aggregation({
          measures: [
            {
              column: "amount",
              kind: "money",
              currency: "MYR",
              aggregations: ["sum", { aggregator: "average", scale: 4, rounding: "half-up" }, "median", "weightedAverage"],
              weightColumn: "quantity",
            },
            { column: "quantity", aggregations: ["runningTotal", "weightedAverage"] },
          ],
        }),
      ],
    });
    await groupedTable();
    expect(lastGroups(requests)).toMatchObject({
      measures: [
        {
          id: "amount",
          aggregations: ["sum", "average", "median", "weightedAverage"],
          scale: 4,
          rounding: "half-up",
          weightField: "quantity",
        },
      ],
      grandTotal: false,
    });
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining(`"runningTotal" of "quantity"`) }),
    );
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining(`weighted average of "quantity" needs a weightColumn`) }),
    );
  });

  it("asks for a level's own order, by key or by an aggregate the request has", async () => {
    const { port, requests } = serverPort();
    renderServer(port, [], {
      features: [grouping()],
      initialAnalyticsState: {
        grouping: [
          { column: "region", sort: { by: "key", direction: "desc" } },
          { column: "product", sort: { by: "aggregate", column: "amount", aggregator: "sum", direction: "asc" } },
        ],
      },
    });
    await screen.findByRole("treegrid", { name: "Sales" });
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    expect(lastGroups(requests).levels).toEqual([
      { field: "region", sort: [{ by: "key", direction: "desc", nulls: "last" }] },
      { field: "product", sort: [] },
    ]);
    expect(lastGroups(requests).measures).toEqual([]);
  });

  it("orders a level by an aggregate the request has, and by nothing for one it lacks", async () => {
    const { port, requests } = serverPort();
    renderServer(port, [], {
      initialAnalyticsState: {
        grouping: [
          { column: "region", sort: { by: "aggregate", column: "amount", aggregator: "sum", direction: "desc" } },
          { column: "product", sort: { by: "aggregate", column: "amount", aggregator: "max", direction: "asc" } },
        ],
      },
    });
    await screen.findByRole("treegrid", { name: "Sales" });
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    expect(lastGroups(requests).levels).toEqual([
      { field: "region", sort: [{ by: "aggregate", measure: "amount", aggregator: "sum", direction: "desc", nulls: "last" }] },
      { field: "product", sort: [] },
    ]);
  });

  it("pages the records of an ungrouped answer by number with a pager", async () => {
    const { port, requests } = serverPort(() => ({
      ok: true,
      value: {
        kind: "groups",
        rowCount: 9,
        childCount: 9,
        total: null,
        idField: "id",
        children: { kind: "rows", rows: SALES.slice(0, 5), nextCursor: null },
      },
    }));
    renderServer(port, [pagination({ pageSizes: [5] })], {
      initialAnalyticsState: { grouping: [] },
      initialState: { pagination: { kind: "offset", pageIndex: 0, pageSize: 5 } },
    });
    expect(await screen.findByText("1–5 of 9")).toBeInTheDocument();
    expect(lastGroups(requests)).toMatchObject({ levels: [], topPage: { pageIndex: 0 }, pageSizes: [5, 50] });
  });

  it("shows more of the records of an ungrouped answer", async () => {
    const { port, requests } = serverPort(() => ({
      ok: true,
      value: {
        kind: "groups",
        rowCount: 9,
        childCount: 9,
        total: null,
        idField: "id",
        children: { kind: "rows", rows: SALES, nextCursor: "n" },
      },
    }));
    renderServer(port, [], { initialAnalyticsState: { grouping: [] } });
    const more = await screen.findByRole("button", { name: "Show more (6 of 9 shown)" });
    expect(more.closest("tr")).not.toHaveAttribute("aria-level");
    expect(screen.getByRole("table", { name: "Sales" })).toBeInTheDocument();
    fireEvent.click(more);
    await waitFor(() => expect(lastGroups(requests).groupPageSizes).toEqual([{ path: [], pageSize: 56 }]));
  });

  it("sizes its columns like the plain table, from the head's resize handles", async () => {
    const { port } = serverPort();
    renderServer(port, [columnSizing()], { columnSizing: { amount: 240 } });
    const table = await groupedTable();
    expect(table.style.tableLayout).toBe("fixed");
    expect(table.querySelector("colgroup")).not.toBeNull();
    expect(table.querySelector('col[data-column-id="amount"]')).toHaveStyle({ width: "240px" });
    expect(within(table).getAllByRole("separator").length).toBeGreaterThan(0);
  });

  it("lets every other change through the bulk bar's view of the grid", async () => {
    const { port, requests } = serverPort();
    const probe: DataTableFeature = {
      id: "probe",
      requires: [],
      tableFeatures: {},
      slots: {
        toolbarStart: (view) => (
          <Button
            onClick={() => {
              const bulk = analyticsBulkView(view, {
                checkOf: () => "unchecked",
                isRowSelected: () => false,
                toggleGroup: () => undefined,
                toggleRow: () => undefined,
                plan: null,
                count: 0,
                clear: () => undefined,
              });
              bulk.runtime.update("sorting", [{ id: "product", desc: true }], "user");
            }}
          >
            Probe
          </Button>
        ),
      },
    };
    renderServer(port, [probe]);
    await groupedTable();
    fireEvent.click(screen.getByRole("button", { name: "Probe" }));
    await waitFor(() =>
      expect(lastGroups(requests).rowSorting).toEqual([{ field: "product", direction: "desc", nulls: "last" }]),
    );
  });
});

/** The rows of a JSON export, as short text: a group row is `name@depth`, a record `#id@depth`; then the totals. */
function exportedLines(text: string): string[] {
  const parsed: {
    readonly rows: readonly { readonly kind: string; readonly id?: string; readonly label?: string; readonly depth: number }[];
    readonly totals: { readonly label: string } | null;
  } = JSON.parse(text);
  const rows = parsed.rows.map(
    (row): string => `${row.kind === "data" ? `#${row.id ?? ""}` : (row.label ?? "")}@${String(row.depth)}`,
  );
  return parsed.totals === null ? rows : [...rows, parsed.totals.label];
}

describe("the export of an analytics view over a server", () => {
  it("writes this page as the view draws it: the groups from the answer, the open one's records, then the grand total", async () => {
    const user = userEvent.setup();
    const sink = memorySink();
    const { port } = serverPort();
    renderServer(port, [exporting({ formats: ["json"], sink })]);
    await groupedTable();
    await user.click(screen.getByRole("button", { name: "Export as JSON" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("radio", { name: /^Every matching row/u })).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(sink.files).toHaveLength(1));
    expect(exportedLines(textOf(sink.files.at(0)))).toEqual([
      "Region: North@0",
      "#1@1",
      "#3@1",
      "#6@1",
      "Region: South@0",
      "Region: (No value)@0",
      "Grand total",
    ]);
  });

  it("asks the server export for every matching row in the formats it writes, and offers only this page in the others", async () => {
    const user = userEvent.setup();
    const sink = memorySink();
    const file = { name: "Sales.csv", mediaType: "text/csv", bytes: new TextEncoder().encode("Region\r\nNorth") };
    const serverExport = vi.fn<DataTableServerExport>(() => Promise.resolve({ kind: "file", file }));
    const { port } = serverPort();
    renderServer(port, [exporting({ formats: ["csv", "json"], sink, serverExport, serverFormats: ["csv"] })]);
    await groupedTable();
    await user.click(screen.getByRole("button", { name: "Export" }));
    await user.click(await screen.findByRole("menuitem", { name: "JSON" }));
    const json = await screen.findByRole("dialog");
    expect(within(json).queryByRole("radio", { name: /^Every matching row/u })).toBeNull();
    await user.click(within(json).getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Export" }));
    await user.click(await screen.findByRole("menuitem", { name: "CSV" }));
    const csv = await screen.findByRole("dialog");
    await user.click(within(csv).getByRole("radio", { name: "Every matching row (6 rows)" }));
    await user.click(within(csv).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(sink.files).toHaveLength(1));
    expect(serverExport).toHaveBeenCalledOnce();
    expect(textOf(sink.files.at(0))).toBe("Region\r\nNorth");
  });

  it("opens on every matching row where the grid asks it to, in the formats the server writes", async () => {
    const user = userEvent.setup();
    const sink = memorySink();
    const file = { name: "Sales.xlsx", mediaType: "application/octet-stream", bytes: new Uint8Array([1]) };
    const serverExport = vi.fn<DataTableServerExport>(() => Promise.resolve({ kind: "file", file }));
    const { port } = serverPort();
    renderServer(port, [
      exporting({ formats: ["xlsx", "json"], sink, serverExport, serverFormats: ["xlsx"], defaultRows: "all-matching" }),
    ]);
    await groupedTable();
    await user.click(screen.getByRole("button", { name: "Export" }));
    await user.click(await screen.findByRole("menuitem", { name: "JSON" }));
    const json = await screen.findByRole("dialog");
    expect(within(json).getByRole("radio", { name: /^This page/u })).toBeChecked();
    await user.click(within(json).getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Export" }));
    await user.click(await screen.findByRole("menuitem", { name: "Excel (XLSX)" }));
    const xlsx = await screen.findByRole("dialog");
    expect(within(xlsx).getByRole("radio", { name: "Every matching row (6 rows)" })).toBeChecked();
    await user.click(within(xlsx).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(sink.files).toHaveLength(1));
    expect(serverExport).toHaveBeenCalledWith(expect.objectContaining({ format: "xlsx" }));
  });

  it("writes no grand total when the server sent none, and names a group of a level it does not know by its key", async () => {
    const user = userEvent.setup();
    const sink = memorySink();
    const answer: GridAnalyticsGroupsResult<Sale> = { ...answerOf(), total: null };
    const { port, requests } = serverPort(() => ({ ok: true, value: answer }));
    // Without the grouping and totals features, a group is named by its key and the default copy names the total.
    renderServer(port, [], {
      features: [REVENUE, exporting({ formats: ["json"], sink })],
      initialAnalyticsState: { grouping: [] },
    });
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    await act(async (): Promise<void> => {
      await Promise.resolve();
    });
    await user.click(screen.getByRole("button", { name: "Export as JSON" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(sink.files).toHaveLength(1));
    const lines = exportedLines(textOf(sink.files.at(0)));
    expect(lines.at(0)).toBe(": North@0");
    expect(lines).not.toContain("Grand total");
  });
});
