import { createMemoryGridWarnings, type GridAggregator, type GridWarnings } from "@repo/ui-kit-logic";
import {
  aggregation,
  DataTable,
  grouping,
  type DataTableAnalyticsState,
  type DataTableColumnDef,
  type DataTableFeature,
  type DataTableProps,
} from "@repo/ui/components/data-table";
import { DataTableCellFormatProvider, type DataTableCellDensity } from "@repo/ui/components/data-table-cells/data-table-cells";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { choose, optionNames } from "../../../../../test/choose";
import { bodyLines, rowValues, SALE_COLUMNS, SALES, saleId, type Sale } from "./analytics-fixtures";

const REVENUE: DataTableFeature = aggregation({
  measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }],
});

/** Renders the sales table with `features`, grouped as `initial` says. */
function renderSales(
  features: readonly DataTableFeature[],
  props: Partial<DataTableProps<Sale>> = {},
  warnings: GridWarnings = createMemoryGridWarnings(),
): HTMLElement {
  render(
    <DataTable
      data={SALES}
      columns={SALE_COLUMNS}
      getRowId={saleId}
      aria-label="Sales"
      features={features}
      warnings={warnings}
      {...props}
    />,
  );
  return screen.queryByRole("treegrid", { name: "Sales" }) ?? screen.getByRole("table", { name: "Sales" });
}

/** The grid's one live region. */
function announcer(): HTMLElement {
  return screen.getByText((_, element) => element?.getAttribute("data-slot") === "data-table-announcer");
}

/** The initial state grouped by `columns`. */
function groupedBy(...columns: string[]): Partial<DataTableAnalyticsState> {
  return { grouping: columns.map((column) => ({ column })) };
}

/** Opens the group-by panel. */
function openGroupBy(name: RegExp | string = /^(Group by|Grouped by)/u): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

describe("grouping()", () => {
  it("groups the rows by a column, in key order with the no-value group last, each with its count", () => {
    const table = renderSales([grouping()], { initialAnalyticsState: groupedBy("region") });
    expect(bodyLines(table)).toEqual([
      "▾ Region: North3 rows",
      "#1",
      "#3",
      "#6",
      "▾ Region: South2 rows",
      "#2",
      "#5",
      "▾ Region: (No value)1 row",
      "#4",
    ]);
    const north = within(table).getByRole("rowheader", { name: /North/u }).closest("tr");
    expect(north).toHaveAttribute("data-level", "1");
    expect(north).toHaveAttribute("data-group-id", '["vNorth"]');
  });

  it("nests a second level under the first, with deeper levels and indented rows", () => {
    const table = renderSales([grouping()], { initialAnalyticsState: groupedBy("region", "product") });
    expect(bodyLines(table).slice(0, 6)).toEqual([
      "▾ Region: North3 rows",
      "▾ Product: A2 rows",
      "#1",
      "#6",
      "▾ Product: B1 row",
      "#3",
    ]);
    const product = within(table)
      .getAllByRole("rowheader", { name: /Product: A/u })
      .at(0)
      ?.closest("tr");
    expect(product).toHaveAttribute("data-level", "2");
    // jsdom drops logical properties it does not know, so the indent is read from the server markup.
    const html = renderToString(
      <DataTable
        data={SALES}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[grouping()]}
        initialAnalyticsState={groupedBy("region", "product")}
      />,
    );
    expect(html).toMatch(/data-row-id="1"[^>]*><td[^>]*padding-inline-start:3rem/u);
    expect(html).toContain("padding-inline-start:3rem");
    expect(html).toContain("padding-inline-start:1.75rem");
  });

  it("collapses and expands a group with its toggle, and every group at once", () => {
    const table = renderSales([grouping()], { initialAnalyticsState: groupedBy("region") });
    const toggle = screen.getByRole("button", { name: "Collapse Region: North" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(toggle);
    expect(bodyLines(table).slice(0, 2)).toEqual(["▸ Region: North3 rows", "▾ Region: South2 rows"]);
    expect(screen.getByRole("button", { name: "Expand Region: North" })).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
    expect(bodyLines(table)).toEqual(["▸ Region: North3 rows", "▸ Region: South2 rows", "▸ Region: (No value)1 row"]);
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
    expect(bodyLines(table)).toHaveLength(9);
  });

  it("starts with every group closed when asked", () => {
    const table = renderSales([grouping({ defaultExpanded: false })], { initialAnalyticsState: groupedBy("region") });
    expect(bodyLines(table)).toEqual(["▸ Region: North3 rows", "▸ Region: South2 rows", "▸ Region: (No value)1 row"]);
  });

  it("shows the plain rows, and only the group-by button, when nothing is grouped", () => {
    const table = renderSales([grouping()]);
    expect(bodyLines(table)).toEqual(["#1", "#2", "#3", "#4", "#5", "#6"]);
    expect(screen.queryByRole("button", { name: "Collapse all" })).toBeNull();
  });

  it("hides the control when asked", () => {
    renderSales([grouping({ control: false })], { initialAnalyticsState: groupedBy("region") });
    expect(screen.queryByRole("button", { name: /Grouped by/u })).toBeNull();
  });

  it("adds, moves and removes levels from the panel, and announces each grouping", async () => {
    const user = userEvent.setup();
    const table = renderSales([grouping()]);
    openGroupBy("Group by");
    expect(screen.getByText("The rows are not grouped.")).toBeInTheDocument();
    expect(screen.getByLabelText("Add a level")).toHaveTextContent("Choose…");
    await choose(user, screen.getByLabelText("Add a level"), "Product");
    expect(announcer()).toHaveTextContent("Rows grouped by Product");
    await choose(user, screen.getByLabelText("Add a level"), "Region");
    expect(announcer()).toHaveTextContent("Rows grouped by Product, then Region");
    expect(bodyLines(table).at(0)).toBe("▾ Product: A4 rows");
    fireEvent.click(screen.getByRole("button", { name: "Move Region up a level" }));
    expect(bodyLines(table).at(0)).toBe("▾ Region: North3 rows");
    expect(screen.getByRole("button", { name: "Move Region up a level" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Product down a level" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Move Region down a level" }));
    expect(bodyLines(table).at(0)).toBe("▾ Product: A4 rows");
    fireEvent.click(screen.getByRole("button", { name: "Stop grouping by Product" }));
    fireEvent.click(screen.getByRole("button", { name: "Stop grouping by Region" }));
    await waitFor(() => expect(announcer()).toHaveTextContent("Rows are no longer grouped"));
    expect(bodyLines(table)).toHaveLength(6);
  });

  it("orders a level's groups by name, either way", async () => {
    const user = userEvent.setup();
    const table = renderSales([grouping()], { initialAnalyticsState: groupedBy("region") });
    openGroupBy();
    await choose(user, screen.getByLabelText("Order of Region groups"), "By name, Z to A");
    expect(bodyLines(table).filter((line) => line.startsWith("▾"))).toEqual([
      "▾ Region: South2 rows",
      "▾ Region: North3 rows",
      "▾ Region: (No value)1 row",
    ]);
    await choose(user, screen.getByLabelText("Order of Region groups"), "By name, A to Z");
    expect(bodyLines(table).at(0)).toBe("▾ Region: North3 rows");
  });

  it("lists only the allowed columns, and ignores (with a warning) a level it cannot apply", async () => {
    const user = userEvent.setup();
    const warnings = createMemoryGridWarnings();
    const table = renderSales(
      [grouping({ columns: ["product", "region", "gone"] })],
      {
        initialAnalyticsState: {
          grouping: [{ column: "quantity" }, { column: "gone" }, { column: "region" }, { column: "region" }],
        },
      },
      warnings,
    );
    expect(bodyLines(table).at(0)).toBe("▾ Region: North3 rows");
    expect(warnings.list().map((warning) => warning.message)).toEqual([
      'The rows cannot be grouped by "quantity" (no such groupable column); that level is ignored.',
      'The rows cannot be grouped by "gone" (no such groupable column); that level is ignored.',
      'The rows cannot be grouped by "region" twice; that level is ignored.',
    ]);
    openGroupBy();
    const add = screen.getByLabelText("Add a level");
    expect(add).toHaveTextContent("Choose…");
    expect(await optionNames(user, add)).toEqual(["Product"]);
  });

  it("names a column by its label, its text header or its id", () => {
    const columns: readonly DataTableColumnDef<Sale>[] = [
      { accessorKey: "region", header: () => "Area" },
      { accessorKey: "product", header: "Product", meta: { label: "Item" } },
    ];
    const table = renderSales([grouping()], { columns, initialAnalyticsState: groupedBy("region", "product") });
    expect(bodyLines(table).slice(0, 2)).toEqual(["▾ region: North3 rows", "▾ Item: A2 rows"]);
  });

  it("is controlled through analyticsState, and tells the consumer of each change", () => {
    const onChange = vi.fn();
    const table = renderSales([grouping()], {
      analyticsState: groupedBy("region"),
      onAnalyticsStateChange: onChange,
    });
    fireEvent.click(screen.getByRole("button", { name: "Collapse Region: North" }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ groupExpansion: { default: "expanded", except: ['["vNorth"]'] } }),
      { slice: "groupExpansion", source: "user" },
    );
    expect(bodyLines(table).at(1)).toBe("▾ Region: South2 rows");
  });

  it("shows a blank key as its own group", () => {
    const data: readonly Sale[] = [{ id: "x", region: "  ", product: "A", amount: 1, quantity: 1 }];
    const table = renderSales([grouping()], { data, initialAnalyticsState: groupedBy("region") });
    expect(bodyLines(table)).toEqual(["▾ Region: (Blank)1 row", "#x"]);
  });

  it("says so when there are no rows", () => {
    renderSales([grouping()], { data: [], emptyMessage: "No sales", initialAnalyticsState: groupedBy("region") });
    expect(screen.getByRole("cell", { name: "No sales" })).toHaveAttribute("colspan", "4");
  });
});

describe("aggregation()", () => {
  it("shows each group's exact subtotals in its row, money from minor units", () => {
    const features = [
      grouping(),
      aggregation({
        measures: [
          { column: "amount", kind: "money", currency: "MYR", aggregations: ["sum", "average", "percentOfTotal"] },
          { column: "quantity", aggregations: ["sum"] },
        ],
      }),
    ];
    const table = renderSales(features, { initialAnalyticsState: groupedBy("region") });
    expect(rowValues(table, "Region: North")).toEqual(["", "SumRM 35.20AverageRM 11.73% of total86.9%", "Sum of Qty: 4"]);
    expect(rowValues(table, "Region: South")).toEqual(["", "SumRM 0.30AverageRM 0.15% of total0.7%", "Sum of Qty: 4"]);
    expect(rowValues(table, "Region: \\(No value\\)")).toEqual(["", "SumRM 5.00AverageRM 5.00% of total12.3%", "Sum of Qty: 5"]);
  });

  it("puts a first column's aggregates in the row header, so none is lost", () => {
    const features = [grouping(), aggregation({ measures: [{ column: "region", kind: "category", aggregations: ["count"] }] })];
    const table = renderSales(features, { initialAnalyticsState: groupedBy("product") });
    const header = within(table).getByRole("rowheader", { name: /Product: A/u });
    expect(header).toHaveTextContent("Product: A4 rowsCount of Region: 3");
  });

  it("names what is not a number: an empty group, a zero base and a failed aggregator", () => {
    const fails: GridAggregator = {
      id: "fails",
      accepts: "numeric",
      aggregate: () => {
        throw new Error("no luck");
      },
    };
    const data: readonly Sale[] = [
      { id: "a", region: "East", product: "A", amount: null, quantity: 0 },
      { id: "b", region: "West", product: "A", amount: 100, quantity: 0 },
    ];
    const features = [
      grouping(),
      aggregation({
        measures: [
          {
            column: "amount",
            kind: "money",
            currency: "MYR",
            aggregations: ["sum", "weightedAverage", "fails"],
            weightColumn: "quantity",
          },
        ],
        aggregators: [fails],
      }),
    ];
    const table = renderSales(features, { data, initialAnalyticsState: groupedBy("region") });
    const east = within(table).getByRole("rowheader", { name: /East/u }).closest("tr");
    const west = within(table).getByRole("rowheader", { name: /West/u }).closest("tr");
    expect(within(east ?? table).getAllByText("No value").length).toBeGreaterThan(0);
    const zero = west?.querySelector('[data-aggregator="weightedAverage"]');
    expect(zero).toHaveAttribute("data-kind", "division-by-zero");
    expect(zero).toHaveTextContent("n/aNot defined: the base is zero");
    const failed = west?.querySelector('[data-aggregator="fails"]');
    expect(failed).toHaveAttribute("title", "no luck");
    expect(failed).toHaveTextContent("ErrorError: no luck");
  });

  it("reads a decimal measure through its column format, and a category by its text", () => {
    const features = [
      grouping(),
      aggregation({
        measures: [
          {
            column: "quantity",
            aggregations: [{ aggregator: "average", scale: 4, label: "Mean" }, "median"],
            format: { type: "number", maximumFractionDigits: 3 },
          },
          { column: "product", kind: "category", aggregations: ["distinctCount"] },
        ],
      }),
    ];
    const table = renderSales(features, { initialAnalyticsState: groupedBy("region") });
    expect(rowValues(table, "Region: North")).toEqual(["Distinct of Product: 2", "", "Mean1.333Median1"]);
  });

  it("reads a value that is not a scalar as invalid, never as a number", () => {
    const columns: readonly DataTableColumnDef<Sale>[] = [
      { accessorKey: "region", header: "Region" },
      { id: "odd", accessorFn: (sale: Sale) => ({ sale }), header: "Odd" },
      { id: "flag", accessorFn: () => true, header: "Flag" },
    ];
    const features = [
      grouping(),
      aggregation({
        measures: [
          { column: "odd", aggregations: ["count"] },
          { column: "flag", aggregations: ["count"] },
        ],
      }),
    ];
    const table = renderSales(features, { columns, initialAnalyticsState: groupedBy("region") });
    expect(rowValues(table, "Region: North")).toEqual(["Count of Odd: 0", "Count of Flag: 0"]);
  });

  it("warns after mount about a measure it cannot use, and still renders the rest", () => {
    const warnings = createMemoryGridWarnings();
    const features = [
      grouping(),
      aggregation({
        measures: [
          { column: "amount", kind: "money", currency: "XYZ", aggregations: ["sum"] },
          { column: "quantity", aggregations: ["1bad"], format: { type: "currency", currency: "MYR" } },
          { column: "quantity", aggregations: ["sum"] },
          { column: "missing", aggregations: ["sum"] },
          { column: "region", aggregations: ["sum"], format: { type: "number", maximumFractionDigits: 99 } },
        ],
      }),
    ];
    renderSales(features, { initialAnalyticsState: groupedBy("product") }, warnings);
    expect(warnings.list().map((warning) => warning.message)).toEqual([
      'There is no column "missing" to aggregate; it is left out.',
      'The column "amount" is money in "XYZ", which is not a known ISO 4217 currency; it is not aggregated.',
      'The aggregation "1bad" of the column "quantity" is not a valid request; it is left out.',
      'The column "quantity" is aggregated twice; the first is used.',
      'The format of the column "region" is not valid; the default is used.',
    ]);
  });

  it("orders groups by an aggregate from the panel, either way", async () => {
    const user = userEvent.setup();
    const table = renderSales([grouping(), REVENUE], { initialAnalyticsState: groupedBy("region") });
    openGroupBy();
    const order = screen.getByLabelText("Order of Region groups");
    await choose(user, order, /highest first$/u);
    expect(bodyLines(table).filter((line) => line.startsWith("▾"))).toEqual([
      "▾ Region: North3 rows",
      "▾ Region: (No value)1 row",
      "▾ Region: South2 rows",
    ]);
    expect(order).toHaveTextContent("By Sum of Amount, highest first");
    await choose(user, order, /lowest first$/u);
    expect(bodyLines(table).at(0)).toBe("▾ Region: South2 rows");
  });

  it("filters groups by an aggregate, says how many it hid, and removes the filter", async () => {
    const user = userEvent.setup();
    const table = renderSales([grouping(), REVENUE], { initialAnalyticsState: groupedBy("region", "product") });
    openGroupBy();
    expect(screen.getByText("Every group is shown.")).toBeInTheDocument();
    await choose(user, screen.getByLabelText("Comparison"), "≥");
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "1" } });
    await choose(user, screen.getByLabelText("Level"), "Region");
    fireEvent.click(screen.getByRole("button", { name: "Add filter" }));
    expect(screen.getByRole("note")).toHaveTextContent("1 group (2 rows) hidden by the group filters");
    expect(bodyLines(table).filter((line) => line.includes("South"))).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Remove the filter Sum of Amount ≥ 1" }));
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("filters the deepest level by default", () => {
    const table = renderSales([grouping(), REVENUE], { initialAnalyticsState: groupedBy("region", "product") });
    openGroupBy();
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: "Add filter" }));
    expect(bodyLines(table)).toEqual([
      "▾ Region: North3 rows",
      "▾ Product: B1 row",
      "#3",
      "▾ Region: South2 rows",
      "▾ Region: (No value)1 row",
    ]);
    expect(screen.getByRole("note")).toHaveTextContent("4 groups (5 rows) hidden by the group filters");
  });

  it("refuses a filter value that is not a number, and says why", () => {
    renderSales([grouping(), REVENUE], { initialAnalyticsState: groupedBy("region") });
    openGroupBy();
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "lots" } });
    fireEvent.click(screen.getByRole("button", { name: "Add filter" }));
    expect(screen.getByLabelText("Value")).toHaveAccessibleDescription("Enter a number, such as 100 or -2.5.");
    expect(screen.queryByRole("note")).toBeNull();
    expect(screen.queryByLabelText("Level")).toBeNull();
  });

  it("ignores, with a warning, a controlled filter whose value is not a number", () => {
    const warnings = createMemoryGridWarnings();
    renderSales(
      [grouping(), REVENUE],
      {
        initialAnalyticsState: {
          ...groupedBy("region"),
          groupFilters: [{ id: "f", column: "amount", aggregator: "sum", operator: "gt", value: "x" }],
        },
      },
      warnings,
    );
    expect(warnings.list().map((warning) => warning.message)).toEqual([
      'The group filter "f" compares with "x", which is not a number; it is ignored.',
    ]);
  });

  it("forwards the domain's own warnings", () => {
    const warnings = createMemoryGridWarnings();
    renderSales(
      [grouping(), REVENUE],
      {
        initialAnalyticsState: {
          grouping: [{ column: "region", sort: { by: "aggregate", column: "amount", aggregator: "median", direction: "asc" } }],
        },
      },
      warnings,
    );
    expect(warnings.list().map((warning) => warning.message)).toEqual([
      'Level "region" sorts by amount.median, which the grouping does not compute; it sorts by key instead.',
    ]);
  });
});

describe("aggregation() edge cases", () => {
  it("tones a negative aggregate by its format, and names an aggregator the registry lacks as an error", () => {
    const warnings = createMemoryGridWarnings();
    const data: readonly Sale[] = [{ id: "n", region: "East", product: "A", amount: -250, quantity: -3 }];
    const features = [
      grouping(),
      aggregation({
        measures: [
          {
            column: "amount",
            kind: "money",
            currency: "MYR",
            aggregations: ["sum"],
            format: { type: "currency", currency: "MYR", negative: "tone" },
          },
          { column: "quantity", aggregations: ["nosuch"] },
        ],
      }),
    ];
    const table = renderSales(features, { data, initialAnalyticsState: groupedBy("region") }, warnings);
    const sum = table.querySelector('[data-aggregator="sum"]');
    expect(sum).toHaveTextContent("-RM 2.50");
    expect(sum).toHaveClass("text-destructive-foreground");
    expect(table.querySelector('[data-aggregator="nosuch"]')).toHaveAttribute("title", 'There is no aggregator "nosuch".');
  });

  it("draws an empty header above a column outside a header group", () => {
    const columns: readonly DataTableColumnDef<Sale>[] = [
      { accessorKey: "region", header: "Region" },
      { id: "money", header: "Money", columns: [{ accessorKey: "amount", header: "Amount" }] },
    ];
    renderSales([grouping()], { columns, initialAnalyticsState: groupedBy("region") });
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["", "Money", "Region", "Amount"]);
  });
});

describe("aggregation() without grouping", () => {
  it("shows the plain rows, and ignores grouping state it was given", () => {
    const table = renderSales([REVENUE], { initialAnalyticsState: groupedBy("region") });
    expect(bodyLines(table)).toEqual(["#1", "#2", "#3", "#4", "#5", "#6"]);
    expect(screen.queryByRole("button", { name: /Group/u })).toBeNull();
  });

  it("names a value its format cannot write", () => {
    const features = [
      grouping(),
      aggregation({ measures: [{ column: "quantity", aggregations: ["sum"], format: { type: "currency", currency: "ZZZ" } }] }),
    ];
    const table = renderSales(features, { initialAnalyticsState: groupedBy("region") });
    expect(table.querySelector('[data-aggregator="sum"]')).toHaveAttribute("data-kind", "invalid");
  });

  it("filters by any of the aggregates", async () => {
    const user = userEvent.setup();
    const features = [
      grouping(),
      aggregation({
        measures: [
          { column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] },
          { column: "quantity", aggregations: ["sum"] },
        ],
      }),
    ];
    const table = renderSales(features, { initialAnalyticsState: groupedBy("region") });
    openGroupBy();
    await choose(user, screen.getByLabelText("Aggregate"), "Sum of Qty");
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Add filter" }));
    expect(screen.getByRole("button", { name: "Remove the filter Sum of Qty > 4" })).toBeInTheDocument();
    expect(bodyLines(table).filter((line) => line.startsWith("▾"))).toEqual(["▾ Region: (No value)1 row"]);
  });
});

describe("the analytics view's accessibility and rendering", () => {
  const features = [grouping(), REVENUE];

  it("has no serious accessibility violations, grouped, in both directions", async () => {
    const { container } = render(
      <div dir="rtl">
        <DataTable
          data={SALES}
          columns={SALE_COLUMNS}
          getRowId={saleId}
          caption="Sales"
          features={features}
          initialAnalyticsState={groupedBy("region", "product")}
        />
      </div>,
    );
    expect(await accessibilityViolations(container)).toEqual([]);
    openGroupBy();
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("pads its cells by density", () => {
    const paddings: readonly (readonly [DataTableCellDensity, string])[] = [
      ["compact", "py-1"],
      ["default", "py-2"],
      ["spacious", "py-3"],
    ];
    for (const [density, padding] of paddings) {
      const { unmount } = render(
        <DataTableCellFormatProvider locale="en-MY" density={density}>
          <DataTable
            data={SALES}
            columns={SALE_COLUMNS}
            getRowId={saleId}
            aria-label="Sales"
            features={features}
            initialAnalyticsState={groupedBy("region")}
          />
        </DataTableCellFormatProvider>,
      );
      expect(screen.getByRole("rowheader", { name: /North/u })).toHaveClass(padding);
      expect(document.querySelector('[data-row-id="1"] td')).toHaveClass(padding);
      unmount();
    }
  });

  it("renders on the server and hydrates without a mismatch", () => {
    const tree = (
      <DataTable
        data={SALES}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={features}
        initialAnalyticsState={groupedBy("region")}
      />
    );
    const html = renderToString(tree);
    expect(html).toContain("RM 35.20");
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const onRecoverableError = vi.fn();
    const consoleError = vi.spyOn(console, "error");
    let root: Root | undefined;
    act(() => {
      root = hydrateRoot(container, tree, { onRecoverableError });
    });
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    act(() => {
      root?.unmount();
    });
    container.remove();
  });
});
