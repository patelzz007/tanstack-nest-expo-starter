import {
  analyticsPivotSource,
  createMemoryGridPreferencesStore,
  createMemoryGridWarnings,
  type GridPreferencesStore,
  type GridWarnings,
  type PivotConfigInput,
  type ServerPivotResponse,
  type ServerPivotSource,
} from "@repo/ui-kit-logic";
import {
  DataTable,
  aggregation,
  pivoting,
  usePersistedPivot,
  type DataTableFeature,
  type DataTableProps,
  type PivotingOptions,
} from "@repo/ui/components/data-table";
import { useGridPreferences } from "@repo/ui/internal/data-grid/features/preferences/use-grid-preferences";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { choose, optionNames } from "../../../../../test/choose";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { SALE_COLUMNS, SALES, saleId, salesServer, type Sale } from "../../analytics/__tests__/analytics-fixtures";

// The reference cross-tab of the sales fixture, sum of amount in MYR (worked out by hand from the fixture):
//              A          B          Total
//   North      RM 15.00   RM 20.20   RM 35.20
//   South      RM 0.10    RM 0.20    RM 0.30
//   (No value) RM 5.00    —          RM 5.00
//   Total      RM 20.10   RM 20.40   RM 40.50

const REVENUE = aggregation({ measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }] });

const CROSS_TAB: Omit<PivotConfigInput, "version"> = {
  rows: [{ field: "region" }],
  columns: [{ field: "product" }],
  values: [{ id: "amount", field: "amount", aggregations: ["sum"] }],
};

/** The pivoting feature starting in the pivot view with `pivot`. */
function pivotOf(pivot: Omit<PivotConfigInput, "version">, options: PivotingOptions = {}): DataTableFeature {
  return pivoting({ initialView: "pivot", initialConfig: { version: 1, ...pivot }, ...options });
}

/** Renders the sales with `features`. */
function renderSales(
  features: readonly DataTableFeature[],
  props: Partial<DataTableProps<Sale>> & { readonly rows?: readonly Sale[] } = {},
  warnings: GridWarnings = createMemoryGridWarnings(),
): void {
  const { rows = SALES, ...table } = props;
  render(
    <DataTable
      analyticsSource={salesServer(rows).analytics}
      columns={SALE_COLUMNS}
      getRowId={saleId}
      aria-label="Sales"
      features={features}
      warnings={warnings}
      {...table}
    />,
  );
}

/** The pivot table. */
function pivotTable(): HTMLElement {
  const table = document.querySelector<HTMLElement>("[data-slot=data-table-pivot]");
  if (table === null) {
    throw new Error("No pivot table.");
  }
  return table;
}

/** The text of each body and footer row: its header, then its cells. */
function pivotRowsText(): string[][] {
  return [...pivotTable().querySelectorAll("tbody tr, tfoot tr")].map((row) =>
    [...row.querySelectorAll("th, td")].map((cell) => cell.textContent ?? ""),
  );
}

/** The texts of the headers a cell names, in order. */
function headerTexts(cell: Element): string[] {
  return (cell.getAttribute("headers") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? `#${id}`);
}

/** Opens the pivot settings. */
function openSettings(): void {
  fireEvent.click(screen.getByRole("button", { name: "Pivot settings" }));
}

describe("pivoting()", () => {
  it("switches between the table and the pivot view, and asks for a value before it pivots", () => {
    renderSales([REVENUE, pivoting()]);
    expect(screen.getByRole("button", { name: "Table" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Pivot" }));
    expect(screen.getByRole("button", { name: "Pivot" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Add a value in the pivot settings to see the cross-tab.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Table" }));
    expect(screen.getByRole("table", { name: "Sales" })).toBeInTheDocument();
    // The view it is already on changes nothing, and moves no focus.
    fireEvent.click(screen.getByRole("button", { name: "Table" }));
    expect(screen.getByRole("button", { name: "Table" })).toHaveAttribute("aria-pressed", "true");
  });

  it("builds the cross-tab from the panel, with exact totals", async () => {
    const user = userEvent.setup();
    renderSales([REVENUE, pivoting({ initialView: "pivot" })]);
    openSettings();
    await choose(user, screen.getByLabelText("Add a field (Rows)"), "Region");
    await choose(user, screen.getByLabelText("Add a field (Columns)"), "Product");
    expect(await optionNames(user, screen.getByLabelText("Field"))).toEqual(["Amount"]);
    fireEvent.click(screen.getByRole("button", { name: "Add value" }));
    await waitFor(() =>
      expect(pivotRowsText()).toEqual([
        ["North", "RM 15.00", "RM 20.20", "RM 35.20"],
        ["South", "RM 0.10", "RM 0.20", "RM 0.30"],
        ["(No value)", "RM 5.00", "—No value", "RM 5.00"],
        ["Total", "RM 20.10", "RM 20.40", "RM 40.50"],
      ]),
    );
    await waitFor(() => expect(pivotTable()).toHaveAccessibleName("Pivot of Region by Product"));
  });

  it("names every header of each cell, through nested column groups", async () => {
    renderSales([REVENUE, pivotOf({ ...CROSS_TAB, columns: [{ field: "product" }, { field: "quantity" }] })]);
    const cell = await waitFor(() => pivotTable().querySelector("tbody tr td"));
    expect(cell).not.toBeNull();
    await waitFor(() => expect(headerTexts(cell ?? document.body)).toEqual(["North", "A", "1", "Sum of Amount"]));
    const headers = [...pivotTable().querySelectorAll("thead tr")].map((row) => [...row.children].map((th) => th.textContent));
    expect(headers.at(0)).toEqual(["Region", "A", "B", "Total"]);
    await waitFor(() => expect(pivotTable().querySelectorAll("thead tr")).toHaveLength(3));
  });

  it("keeps every header id valid and unique when a group's key has spaces, on either axis", async () => {
    // "East Coast" and "East Malaysia" share a word: ids made from the keys as they are would hold spaces, and a
    // cell's space-separated `headers` would name ids that do not exist.
    const sales: readonly Sale[] = [
      { id: "1", region: "East Coast", product: "A", amount: 100, quantity: 1 },
      { id: "2", region: "East Malaysia", product: "B", amount: 200, quantity: 2 },
      { id: "3", region: "East Coast", product: "B", amount: 300, quantity: 3 },
    ];
    for (const layout of [CROSS_TAB, { ...CROSS_TAB, rows: [{ field: "product" }], columns: [{ field: "region" }] }]) {
      const { container, unmount } = render(
        <DataTable
          analyticsSource={salesServer(sales).analytics}
          columns={SALE_COLUMNS}
          getRowId={saleId}
          caption="Sales"
          features={[REVENUE, pivotOf(layout)]}
        />,
      );
      await waitFor(() => pivotTable());
      const ids = [...pivotTable().querySelectorAll("[id]")].map((element) => element.id);
      expect(ids.every((id) => !/\s/u.test(id))).toBe(true);
      expect(new Set(ids).size).toBe(ids.length);
      for (const cell of pivotTable().querySelectorAll("td[headers]")) {
        for (const id of (cell.getAttribute("headers") ?? "").split(" ")) {
          expect(document.getElementById(id), `a header named by a cell: ${id}`).not.toBeNull();
        }
      }
      const eastCoast = [...pivotTable().querySelectorAll("tbody td")].find((cell) => headerTexts(cell).includes("East Coast"));
      await waitFor(() => expect(eastCoast === undefined ? [] : headerTexts(eastCoast)).toContain("East Coast"));
      expect(await accessibilityViolations(container)).toEqual([]);
      unmount();
    }
  });

  it("shows several aggregations and values side by side, and a custom label", async () => {
    const user = userEvent.setup();
    renderSales([
      REVENUE,
      pivotOf(
        {
          rows: [{ field: "region" }],
          values: [
            { id: "amount", field: "amount", aggregations: ["sum", "count"] },
            { id: "qty", field: "quantity", aggregations: ["max"], label: "Most units" },
          ],
        },
        { values: ["amount", "quantity"] },
      ),
    ]);
    await waitFor(() => expect(pivotRowsText().at(0)).toEqual(["North", "RM 35.20", "3", "2"]));
    const measures = [...pivotTable().querySelectorAll("thead tr th[scope=col]")].map((th) => th.textContent);
    expect(measures).toEqual(["Region", "Sum of Amount", "Count of Amount", "Most units"]);
    expect(pivotRowsText().at(-1)).toEqual(["Total", "RM 40.50", "6", "5"]);
    openSettings();
    await choose(user, screen.getByLabelText("Aggregate"), "Maximum of Qty");
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Add filter" }));
    expect(screen.getByRole("button", { name: "Remove the filter Maximum of Qty > 2" })).toBeInTheDocument();
    await waitFor(() => expect(pivotRowsText().map((row) => row.at(0))).toEqual(["South", "(No value)", "Total"]));
    await choose(user, screen.getByLabelText("Field"), "Qty");
    fireEvent.click(screen.getByRole("button", { name: "Add value" }));
    expect(screen.getByRole("button", { name: "Remove Sum of Qty" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove Maximum of Qty" }));
    expect(screen.queryByRole("button", { name: /Remove the filter/u })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove Sum of Amount" })).toBeInTheDocument();
  });

  it("cannot add a value when nothing can be aggregated", () => {
    renderSales([pivotOf(CROSS_TAB, { values: [], aggregators: [] })]);
    openSettings();
    expect(screen.getByRole("button", { name: "Add value" })).toBeDisabled();
  });

  it("shows a caption it is given, and a blank key as its own group", async () => {
    const data: readonly Sale[] = [{ id: "b", region: " ", product: "A", amount: 7, quantity: 1 }];
    renderSales([REVENUE, pivotOf({ ...CROSS_TAB, columns: [] })], { rows: data, caption: "Sales by region" });
    await waitFor(() => expect(pivotRowsText().at(0)).toEqual(["(Blank)", "RM 0.07"]));
    expect(screen.getByText("Sales by region").tagName).toBe("CAPTION");
  });

  it("leaves the grand total blank when it is off and nothing pivots by rows", async () => {
    renderSales([REVENUE, pivotOf({ ...CROSS_TAB, rows: [], totals: { grand: false } })]);
    await waitFor(() => expect(pivotRowsText()).toEqual([["All records", "RM 20.10", "RM 20.40", ""]]));
  });

  it("pivots without the aggregation feature, reading any column as a number", async () => {
    renderSales([pivotOf({ rows: [{ field: "product" }], values: [{ id: "q", field: "quantity", aggregations: ["sum"] }] })]);
    await waitFor(() =>
      expect(pivotRowsText()).toEqual([
        ["A", "11"],
        ["B", "2"],
        ["Total", "13"],
      ]),
    );
  });

  it("turns each total off from the panel", async () => {
    renderSales([REVENUE, pivotOf(CROSS_TAB)]);
    openSettings();
    fireEvent.click(screen.getByRole("checkbox", { name: "Grand total" }));
    await waitFor(() => expect(pivotRowsText().at(-1)).toEqual(["Total", "RM 20.10", "RM 20.40", ""]));
    fireEvent.click(screen.getByRole("checkbox", { name: "Row totals" }));
    await waitFor(() => expect(pivotRowsText().at(0)).toEqual(["North", "RM 15.00", "RM 20.20"]));
    fireEvent.click(screen.getByRole("checkbox", { name: "Column totals" }));
    await waitFor(() => expect(pivotRowsText().map((row) => row.at(0))).toEqual(["North", "South", "(No value)"]));
  });

  it("collapses and expands row groups, a collapsed group keeping its subtotals", async () => {
    renderSales([REVENUE, pivotOf({ ...CROSS_TAB, rows: [{ field: "region" }, { field: "product" }], columns: [] })]);
    await waitFor(() =>
      expect(pivotRowsText().map((row) => row.at(0))).toEqual(["North", "A", "B", "South", "A", "B", "(No value)", "A", "Total"]),
    );
    fireEvent.click(screen.getByRole("button", { name: "Collapse Region: North" }));
    await waitFor(() =>
      expect(pivotRowsText().map((row) => row.at(0))).toEqual(["North", "South", "A", "B", "(No value)", "A", "Total"]),
    );
    await waitFor(() => expect(pivotRowsText().at(0)).toEqual(["North", "RM 35.20"]));
    expect(screen.getByRole("button", { name: "Expand Region: North" })).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "Expand Region: North" }));
    await waitFor(() => expect(pivotRowsText()).toHaveLength(9));
  });

  it("collapses a column group into one column of its subtotals", async () => {
    renderSales([REVENUE, pivotOf({ ...CROSS_TAB, columns: [{ field: "quantity" }, { field: "product" }] })]);
    const before = await waitFor(() => pivotTable().querySelectorAll("thead tr:first-child th").length);
    fireEvent.click(screen.getByRole("button", { name: "Collapse Qty: 1" }));
    const quantityOne = await waitFor(() => pivotTable().querySelector("thead tr:first-child th:nth-child(2)"));
    expect(quantityOne).toHaveAttribute("rowspan", "2");
    expect(quantityOne).toHaveAttribute("colspan", "1");
    await waitFor(() => expect(pivotTable().querySelectorAll("thead tr:first-child th")).toHaveLength(before));
    // Qty 1 holds sales 2, 3 and 6: North 2020 + 490 = RM 25.10.
    await waitFor(() => expect(pivotRowsText().at(0)?.at(1)).toBe("RM 25.10"));
  });

  it("orders a dimension by a value, either way, and back by name", async () => {
    const user = userEvent.setup();
    renderSales([REVENUE, pivotOf(CROSS_TAB)]);
    openSettings();
    const order = screen.getByLabelText("Order of Region");
    await choose(user, order, "By Sum of Amount, lowest first");
    await waitFor(() => expect(pivotRowsText().map((row) => row.at(0))).toEqual(["South", "(No value)", "North", "Total"]));
    expect(order).toHaveTextContent("By Sum of Amount, lowest first");
    await choose(user, order, "By Sum of Amount, highest first");
    await waitFor(() => expect(pivotRowsText().at(0)?.at(0)).toBe("North"));
    await choose(user, order, "By name, Z to A");
    await waitFor(() => expect(pivotRowsText().map((row) => row.at(0))).toEqual(["South", "North", "(No value)", "Total"]));
    await choose(user, order, "By name, A to Z");
    await waitFor(() => expect(pivotRowsText().at(0)?.at(0)).toBe("North"));
  });

  it("moves and removes dimensions", async () => {
    const user = userEvent.setup();
    renderSales([REVENUE, pivotOf({ ...CROSS_TAB, rows: [{ field: "region" }, { field: "product" }], columns: [] })]);
    openSettings();
    fireEvent.click(screen.getByRole("button", { name: "Move Product earlier" }));
    await waitFor(() => expect(pivotRowsText().at(0)?.at(0)).toBe("A"));
    fireEvent.click(screen.getByRole("button", { name: "Move Product later" }));
    await waitFor(() => expect(pivotRowsText().at(0)?.at(0)).toBe("North"));
    await choose(user, screen.getByLabelText("Order of Product"), "By name, Z to A");
    await waitFor(() => expect(pivotRowsText().at(1)?.at(0)).toBe("B"));
    expect(screen.getByLabelText("Order of Region")).toHaveTextContent("By name, A to Z");
    fireEvent.click(screen.getByRole("button", { name: "Remove Region" }));
    await waitFor(() =>
      expect(pivotRowsText()).toEqual([
        ["B", "RM 20.40"],
        ["A", "RM 20.10"],
        ["Total", "RM 40.50"],
      ]),
    );
  });

  it("filters row groups by a value, says how many records it hid, and removes the filter", async () => {
    const user = userEvent.setup();
    renderSales([REVENUE, pivotOf(CROSS_TAB)]);
    openSettings();
    await choose(user, screen.getByLabelText("Comparison"), "≥");
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Add filter" }));
    expect(await screen.findByRole("note")).toHaveTextContent("2 records hidden by the filters.");
    await waitFor(() => expect(pivotRowsText().map((row) => row.at(0))).toEqual(["North", "(No value)", "Total"]));
    expect(pivotRowsText().at(-1)).toEqual(["Total", "RM 20.00", "RM 20.20", "RM 40.20"]);
    fireEvent.click(screen.getByRole("button", { name: "Remove the filter Sum of Amount ≥ 5" }));
    await waitFor(() => expect(screen.queryByRole("note")).toBeNull());
  });

  it("refuses a filter value that is not a number", () => {
    renderSales([REVENUE, pivotOf(CROSS_TAB)]);
    openSettings();
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "many" } });
    fireEvent.click(screen.getByRole("button", { name: "Add filter" }));
    expect(screen.getByLabelText("Value")).toHaveAccessibleDescription("Enter a number, such as 100 or -2.5.");
  });

  it("adds an aggregation to a value, removes it, and drops the sort and filters that used it", async () => {
    const user = userEvent.setup();
    renderSales([
      REVENUE,
      pivotOf({
        ...CROSS_TAB,
        rows: [{ field: "region", sort: { by: "value", value: "amount", aggregator: "sum", direction: "asc" } }],
        valueFilters: [{ value: "amount", aggregator: "sum", operator: "gt", operand: "0" }],
      }),
    ]);
    openSettings();
    await choose(user, screen.getByLabelText("Aggregation"), "Count");
    fireEvent.click(screen.getByRole("button", { name: "Add value" }));
    fireEvent.click(screen.getByRole("button", { name: "Add value" }));
    expect(within(screen.getByRole("region", { name: "Values" })).getAllByRole("listitem")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Remove Sum of Amount" }));
    expect(screen.getByLabelText("Order of Region")).toHaveTextContent("By name, A to Z");
    expect(screen.getByText("Every row group is shown.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove Count of Amount" }));
    expect(screen.getByText("Add a value to aggregate.")).toBeInTheDocument();
  });

  it("never drops columns past the limit silently: a note, and a column that holds them", async () => {
    renderSales([REVENUE, pivotOf({ ...CROSS_TAB, maxColumns: 1 })]);
    expect(await screen.findByRole("note")).toHaveTextContent(
      "Showing 1 of 2 columns. The other columns hold 2 records, summed under “more columns”.",
    );
    expect(screen.getByRole("columnheader", { name: "1 more column" })).toBeInTheDocument();
    expect(pivotRowsText().at(0)).toEqual(["North", "RM 15.00", "RM 20.20", "RM 35.20"]);
  });

  it("offers only the allowed fields and aggregators, and pivots every record with no dimensions", async () => {
    const user = userEvent.setup();
    renderSales([
      REVENUE,
      pivotOf(
        { values: [{ id: "amount", field: "amount", aggregations: ["sum"] }] },
        { dimensions: ["region"], aggregators: ["sum", "1bad"] },
      ),
    ]);
    await waitFor(() => expect(pivotRowsText()).toEqual([["All records", "RM 40.50"]]));
    openSettings();
    const add = screen.getByLabelText("Add a field (Rows)");
    expect(add).toHaveTextContent("Choose…");
    expect(await optionNames(user, add)).toEqual(["Region"]);
    expect(await optionNames(user, screen.getByLabelText("Aggregation"))).toEqual(["Sum"]);
    await choose(user, screen.getByLabelText("Add a field (Columns)"), "Region");
    expect(screen.queryByLabelText("Add a field (Rows)")).toBeNull();
    await waitFor(() => expect(pivotRowsText()).toEqual([["All records", "RM 35.20", "RM 0.30", "RM 5.00", "RM 40.50"]]));
  });

  it("reads a decimal, a money measure with its weights and a category by its text, over rows in memory", async () => {
    renderSales([
      aggregation({
        measures: [
          { column: "amount", kind: "money", currency: "MYR", weightColumn: "quantity", aggregations: ["weightedAverage"] },
          { column: "quantity", aggregations: ["sum"] },
          { column: "product", kind: "category", aggregations: ["count"] },
        ],
      }),
      pivotOf({
        rows: [{ field: "region" }],
        values: [
          { id: "amount", field: "amount", aggregations: ["weightedAverage"] },
          { id: "product", field: "product", aggregations: ["count"] },
          { id: "quantity", field: "quantity", aggregations: ["sum"] },
        ],
        totals: { grand: false },
      }),
    ]);
    await waitFor(() => expect(pivotRowsText().at(0)).toHaveLength(4));
  });

  it("aggregates any column as a number when there are no measures", async () => {
    renderSales([
      pivotOf(
        {
          rows: [{ field: "region" }],
          values: [{ id: "q", field: "quantity", aggregations: ["sum"] }],
          totals: { grand: false },
        },
        {},
      ),
      aggregation({ measures: [] }),
    ]);
    await waitFor(() => expect(pivotRowsText().at(0)).toEqual(["North", "4"]));
    await waitFor(() => expect(pivotRowsText().at(-1)).toEqual(["Total", ""]));
  });

  it("warns about an initial pivot it cannot use, and starts empty", () => {
    const warnings = createMemoryGridWarnings();
    renderSales([REVENUE, pivoting({ initialView: "pivot", initialConfig: { version: 1, maxColumns: 0 } })], {}, warnings);
    expect(warnings.list().map((warning) => warning.message)).toEqual([
      expect.stringMatching(/^The initial pivot is not valid \(.+\); an empty pivot is used\.$/u),
    ]);
    expect(screen.getByText("Add a value in the pivot settings to see the cross-tab.")).toBeInTheDocument();
  });

  it("forwards the pivot's warnings, once", async () => {
    const warnings = createMemoryGridWarnings();
    renderSales(
      [
        REVENUE,
        pivotOf({
          ...CROSS_TAB,
          rows: [{ field: "nowhere" }],
          columns: [{ field: "product", sort: { by: "value", value: "amount", aggregator: "median", direction: "asc" } }],
        }),
      ],
      {},
      warnings,
    );
    await waitFor(() => expect(warnings.list()).toHaveLength(2));
    expect(warnings.list().map((warning) => warning.message)).toEqual([
      'The pivot has no field "nowhere"; it is left out.',
      'The dimension "product" sorts by amount.median, which the pivot does not compute; it sorts by key instead.',
    ]);
    openSettings();
    expect(screen.getByText("1. nowhere")).toBeInTheDocument();
    expect(screen.getByLabelText("Order of Product")).toHaveTextContent("By name, A to Z");
  });

  it("has no serious accessibility violations, in both directions, with the panel open", async () => {
    const { container } = render(
      <div dir="rtl">
        <DataTable
          analyticsSource={salesServer(SALES).analytics}
          columns={SALE_COLUMNS}
          getRowId={saleId}
          caption="Sales"
          features={[REVENUE, pivotOf({ ...CROSS_TAB, rows: [{ field: "region" }, { field: "product" }], maxColumns: 1 })]}
        />
      </div>,
    );
    expect(await accessibilityViolations(container)).toEqual([]);
    openSettings();
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("renders what the source holds on the server", () => {
    const html = renderToString(
      <DataTable
        analyticsSource={salesServer(SALES).analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[REVENUE, pivotOf(CROSS_TAB)]}
      />,
    );
    expect(html).toContain("RM 40.50");
    expect(html).toContain('headers="');
  });
});

describe("a server pivot", () => {
  /** The fake server over the sales, as the pivot source DataTable makes of an analytics source. */
  function localSource(): ServerPivotSource {
    return analyticsPivotSource(salesServer().analytics, { filter: null, search: "" });
  }

  it("loads through the port, says so while it loads, and shows the same exact cross-tab", async () => {
    const { aggregate } = localSource();
    renderSales([REVENUE, pivotOf(CROSS_TAB)], { pivotSource: { aggregate } });
    expect(screen.getByRole("status")).toHaveTextContent("Loading the pivot…");
    await waitFor(() => expect(document.querySelector("[data-slot=data-table-pivot]")).not.toBeNull());
    await waitFor(() =>
      expect(pivotRowsText()).toEqual([
        ["North", "RM 15.00", "RM 20.20", "RM 35.20"],
        ["South", "RM 0.10", "RM 0.20", "RM 0.30"],
        ["(No value)", "RM 5.00", "—No value", "RM 5.00"],
        ["Total", "RM 20.10", "RM 20.40", "RM 40.50"],
      ]),
    );
  });

  it("says why there is no pivot when the table's source computes none", () => {
    render(
      <ServedDataTable
        rows={SALES}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[REVENUE, pivotOf(CROSS_TAB)]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This table's source does not compute pivots: give the table an analytics source.",
    );
  });

  it("shows why an answer the source holds does not parse, asking nothing", () => {
    const aggregate = vi.fn<ServerPivotSource["aggregate"]>();
    const peek = (): ServerPivotResponse => ({ groups: [], total: { rowCount: -1, aggregates: [] } });
    renderSales([REVENUE, pivotOf(CROSS_TAB)], { pivotSource: { aggregate, peek } });
    expect(screen.getByRole("alert")).toHaveTextContent(/Request 1: total\.rowCount/u);
    expect(aggregate).not.toHaveBeenCalled();
  });

  it("names an aggregator the server does not compute by its id, and warns that it is left out", async () => {
    const warnings = createMemoryGridWarnings();
    renderSales(
      [REVENUE, pivotOf({ ...CROSS_TAB, values: [{ id: "amount", field: "amount", aggregations: ["sum", "mode"] }] })],
      {},
      warnings,
    );
    await waitFor(() => expect(pivotRowsText().at(-1)).toEqual(["Total", "RM 20.10", "RM 20.40", "RM 40.50"]));
    expect(warnings.list().map((warning) => warning.message)).toEqual([
      'The value "amount" asks for "mode", which the server does not compute.',
    ]);
    openSettings();
    expect(screen.getByRole("button", { name: "Remove mode of Amount" })).toBeInTheDocument();
  });

  it("says what the server left out", async () => {
    const source = localSource();
    const capped: ServerPivotSource = {
      aggregate: (request, options) => source.aggregate({ ...request, maxGroups: 1 }, options),
    };
    renderSales([REVENUE, pivotOf(CROSS_TAB)], { pivotSource: capped });
    await waitFor(() => expect(screen.getByText(/^The server left out \d+ groups past its limit/u)).toBeInTheDocument());
  });

  it("shows why it failed and tries again", async () => {
    const aggregate = vi.fn<ServerPivotSource["aggregate"]>(async () => ({
      groups: [],
      total: { rowCount: -1, aggregates: [] },
    }));
    renderSales([REVENUE, pivotOf(CROSS_TAB)], { pivotSource: { aggregate } });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The pivot could not be loaded.");
    expect(alert).toHaveTextContent(/Request 1: total\.rowCount/u);
    const calls = aggregate.mock.calls.length;
    aggregate.mockRejectedValue(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("offline"));
    expect(aggregate.mock.calls.length).toBeGreaterThan(calls);
    aggregate.mockImplementation(async () => Promise.reject("down"));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("down"));
  });

  it("ignores an answer that arrives after the configuration changed", async () => {
    const waiting: (() => void)[] = [];
    const source = localSource();
    const slow: ServerPivotSource = {
      aggregate: async (request, options) => {
        const response = await source.aggregate(request, options);
        await new Promise<void>((resolve) => {
          waiting.push(resolve);
        });
        return response;
      },
    };
    const failing: ServerPivotSource = { aggregate: async () => Promise.reject(new Error("late")) };
    const { rerender } = render(
      <DataTable
        analyticsSource={salesServer(SALES).analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[REVENUE, pivotOf(CROSS_TAB)]}
        pivotSource={slow}
      />,
    );
    rerender(
      <DataTable
        analyticsSource={salesServer(SALES).analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[REVENUE, pivotOf(CROSS_TAB)]}
        pivotSource={failing}
      />,
    );
    await screen.findByRole("alert");
    await act(async () => {
      for (const resume of waiting) resume();
    });
    expect(screen.getByRole("alert")).toHaveTextContent("late");
  });
});

describe("a server pivot that is replaced", () => {
  it("ignores a rejection that arrives after it was aborted, and sends the value filters to the server", async () => {
    const waiting: (() => void)[] = [];
    const source = analyticsPivotSource(salesServer().analytics, { filter: null, search: "" });
    const slow: ServerPivotSource = {
      aggregate: async (request, options) => {
        await new Promise<void>((resolve) => {
          waiting.push(resolve);
        });
        return source.aggregate(request, options);
      },
    };
    const quick: ServerPivotSource = { aggregate: (request, options) => source.aggregate(request, options) };
    const warnings = createMemoryGridWarnings();
    const features = [
      REVENUE,
      pivotOf({
        ...CROSS_TAB,
        columns: [],
        valueFilters: [{ value: "amount", aggregator: "sum", operator: "gt", operand: "1" }],
      }),
    ];
    const { rerender } = render(
      <DataTable
        analyticsSource={salesServer(SALES).analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={features}
        pivotSource={slow}
        warnings={warnings}
      />,
    );
    rerender(
      <DataTable
        analyticsSource={salesServer(SALES).analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={features}
        pivotSource={quick}
        warnings={warnings}
      />,
    );
    await waitFor(() => expect(document.querySelector("[data-slot=data-table-pivot]")).not.toBeNull());
    await act(async () => {
      for (const resume of waiting) resume();
    });
    expect(screen.queryByRole("alert")).toBeNull();
    // Sum of amount > 1 by region: South (RM 0.30) is left out by the server, and its 2 records counted.
    await waitFor(() => expect(pivotRowsText().map((row) => row.at(0))).toEqual(["North", "(No value)", "Total"]));
    expect(screen.getByRole("note")).toHaveTextContent("2 records hidden by the filters.");
    expect(warnings.list()).toEqual([]);
  });
});

describe("the pivot in the grid preferences", () => {
  /** A table whose pivot is kept in `store`. */
  function PersistedTable({
    store,
    warnings,
  }: {
    readonly store: GridPreferencesStore;
    readonly warnings: GridWarnings;
  }): React.JSX.Element {
    const preferences = useGridPreferences({
      scope: { gridId: "sales" },
      columnIds: ["region", "product", "amount", "quantity"],
      store,
      warnings,
    });
    const { pivot, savePivot } = usePersistedPivot(preferences, warnings);
    return (
      <DataTable
        analyticsSource={salesServer(SALES).analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[REVENUE, pivoting({ initialView: "pivot" })]}
        warnings={warnings}
        analyticsState={pivot === undefined ? {} : { pivot }}
        onAnalyticsStateChange={(next, change) => {
          if (change.slice === "pivot") {
            savePivot(next.pivot);
          }
        }}
      />
    );
  }

  it("saves the pivot and restores it on the next visit", async () => {
    const store = createMemoryGridPreferencesStore();
    const warnings = createMemoryGridWarnings();
    const user = userEvent.setup();
    const first = render(<PersistedTable store={store} warnings={warnings} />);
    openSettings();
    await choose(user, screen.getByLabelText("Add a field (Rows)"), "Region");
    fireEvent.click(screen.getByRole("button", { name: "Add value" }));
    await waitFor(async () => expect(await store.get("sales")).toContain('"pivot"'));
    await waitFor(() => expect(pivotRowsText().at(0)).toEqual(["North", "RM 35.20"]));
    first.unmount();
    render(<PersistedTable store={store} warnings={warnings} />);
    await waitFor(() => expect(document.querySelector("[data-slot=data-table-pivot]")).not.toBeNull());
    await waitFor(() => expect(pivotRowsText().at(-1)).toEqual(["Total", "RM 40.50"]));
    expect(warnings.list()).toEqual([]);
  });

  it("warns about a saved pivot it cannot read, and starts empty", async () => {
    const warnings = createMemoryGridWarnings();
    const store = createMemoryGridPreferencesStore();
    const user = userEvent.setup();
    const seeded = render(<PersistedTable store={store} warnings={createMemoryGridWarnings()} />);
    openSettings();
    await choose(user, screen.getByLabelText("Add a field (Rows)"), "Region");
    await waitFor(async () => expect(await store.get("sales")).toContain('"pivot"'));
    seeded.unmount();
    const text = (await store.get("sales")) ?? "";
    await store.set("sales", text.replace('"version":1,"rows"', '"version":9,"rows"'));
    render(<PersistedTable store={store} warnings={warnings} />);
    await waitFor(() => expect(warnings.list().map((warning) => warning.subject)).toContain("pivoting"));
    expect(warnings.list().at(0)?.message).toMatch(/^The saved pivot cannot be read \(Found version 9/u);
    expect(screen.getByText("Add a value in the pivot settings to see the cross-tab.")).toBeInTheDocument();
  });
});
