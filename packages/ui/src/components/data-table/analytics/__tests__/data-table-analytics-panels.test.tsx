import { createMemoryGridWarnings, GridDecimal, Money } from "@repo/ui-kit-logic";
import {
  aggregation,
  analytics,
  analyticsCell,
  DataTable,
  grouping,
  pivoting,
  type DataTableColumnDef,
  type DataTableFeature,
  type DataTableKpi,
  type DataTableProps,
} from "@repo/ui/components/data-table";
import { DEFAULT_AGGREGATION_LABELS } from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/registry/cell-registry";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { chartPoints, plottedValue } from "../chart-points";
import { SALE_COLUMNS, saleId, salesServer, type Sale } from "./analytics-fixtures";

// The chart is a lazy chunk; load it once so no assertion waits on Vite transforming it.
beforeAll(async (): Promise<void> => {
  await import("../group-chart");
});

const REVENUE = aggregation({ measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }] });

const KPIS: readonly DataTableKpi[] = [
  {
    id: "revenue",
    label: "Revenue",
    value: { current: 405_000, previous: 360_000 },
    format: { type: "currency", currency: "MYR" },
  },
  { id: "orders", label: "Orders", value: { current: 1234 } },
  { id: "margin", label: "Margin", value: { current: 18.5, previous: 20, polarity: "higher" }, format: { type: "percentage" } },
  { id: "broken", label: "Broken", value: { current: Number.NaN } },
  { id: "unknown", label: "Unknown currency", value: { current: 1 }, format: { type: "currency", currency: "ZZZ" } },
  { id: "badFormat", label: "Bad format", value: { current: 1 }, format: { type: "number", maximumFractionDigits: 99 } },
];

/** Renders the sales with `features`. */
function renderSales(features: readonly DataTableFeature[], props: Partial<DataTableProps<Sale>> = {}): void {
  render(
    <DataTable
      analyticsSource={salesServer().analytics}
      columns={SALE_COLUMNS}
      getRowId={saleId}
      aria-label="Sales"
      features={features}
      warnings={createMemoryGridWarnings()}
      {...props}
    />,
  );
}

/** The card of one key figure. */
function kpiCard(id: string): HTMLElement {
  const card = document.querySelector<HTMLElement>(`[data-kpi-id="${id}"]`);
  if (card === null) {
    throw new Error(`No card ${id}.`);
  }
  return card;
}

describe("the key-figure strip", () => {
  it("writes the consumer's figures through the formatting domain, with the change in words", () => {
    renderSales([analytics()], { kpis: KPIS });
    const strip = screen.getByRole("region", { name: "Key figures" });
    expect(within(strip).getAllByRole("listitem")).toHaveLength(6);
    expect(kpiCard("revenue")).toHaveTextContent("RM 4,050.00");
    expect(kpiCard("revenue")).toHaveTextContent("+12.5%");
    expect(kpiCard("revenue")).toHaveTextContent("Up");
    expect(kpiCard("revenue")).toHaveTextContent("vs previous period");
    expect(kpiCard("orders")).toHaveTextContent("1,234");
    expect(kpiCard("orders")).toHaveTextContent("No previous period to compare with");
    expect(kpiCard("margin")).toHaveTextContent("18.5%");
    expect(kpiCard("margin")).toHaveTextContent("-7.5%");
    expect(kpiCard("margin")).toHaveTextContent("Down");
    expect(kpiCard("broken")).toHaveTextContent("Not available");
    expect(kpiCard("broken")).toHaveAttribute("data-invalid");
    expect(kpiCard("unknown")).toHaveTextContent("Not available");
    expect(kpiCard("badFormat")).toHaveAttribute("data-invalid");
  });

  it("is left out without figures, and without the analytics feature", () => {
    renderSales([analytics()], { kpis: [] });
    expect(screen.queryByRole("region", { name: "Key figures" })).toBeNull();
    renderSales([grouping()], { kpis: KPIS });
    expect(screen.queryByRole("region", { name: "Key figures" })).toBeNull();
  });

  it("stays above the pivot view too", () => {
    renderSales([pivoting({ initialView: "pivot" }), analytics()], { kpis: KPIS.slice(0, 1) });
    expect(screen.getByRole("region", { name: "Key figures" })).toBeInTheDocument();
  });
});

describe("the chart panel", () => {
  it("charts the top-level groups' totals in a lazy chunk, with every figure in words beside it", async () => {
    renderSales([grouping(), REVENUE, analytics({ chart: true })], {
      initialAnalyticsState: { grouping: [{ column: "region" }] },
    });
    const toggle = screen.getByRole("button", { name: "Show chart" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(document.querySelector("[data-slot=chart]")).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Hide chart" })).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByRole("region", { name: "Sum of Amount by Region" });
    expect(
      within(panel)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["North: RM 35.20", "South: RM 0.30", "(No value): RM 5.00"]);
    await waitFor(() => expect(panel.querySelector("[data-slot=chart]")).not.toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Hide chart" }));
    expect(screen.getByRole("button", { name: "Show chart" })).toHaveAttribute("aria-expanded", "false");
  });

  it("says why there is nothing to chart: no groups, or no measure", () => {
    renderSales([grouping(), REVENUE, analytics({ chart: { initiallyOpen: true } })]);
    expect(screen.getByText("Group the rows to chart their totals.")).toBeInTheDocument();
    renderSales([grouping(), analytics({ chart: { initiallyOpen: true, column: "quantity" } })]);
    expect(screen.getByText("Aggregate a column to chart it.")).toBeInTheDocument();
  });

  it("charts the measure and aggregation it is told to", () => {
    const features = [
      grouping(),
      aggregation({
        measures: [
          { column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] },
          { column: "quantity", aggregations: ["sum", "max"] },
        ],
      }),
      analytics({ chart: { initiallyOpen: true, column: "quantity", aggregator: "max" } }),
    ];
    renderSales(features, { initialAnalyticsState: { grouping: [{ column: "product" }] } });
    const panel = screen.getByRole("region", { name: "Maximum of Qty by Product" });
    expect(
      within(panel)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["A: 5", "B: 1"]);
  });

  it("renders a bone of the chart's size on the server", () => {
    const html = renderToString(
      <DataTable
        analyticsSource={salesServer().analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[grouping(), REVENUE, analytics({ chart: { initiallyOpen: true } })]}
        initialAnalyticsState={{ grouping: [{ column: "region" }] }}
      />,
    );
    expect(html).toContain('data-slot="data-table-chart-skeleton"');
    expect(html).not.toContain('data-slot="chart"');
  });

  it("has no serious accessibility violations, open", async () => {
    const { container } = render(
      <DataTable
        analyticsSource={salesServer().analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        caption="Sales"
        features={[grouping(), REVENUE, analytics({ chart: { initiallyOpen: true } })]}
        initialAnalyticsState={{ grouping: [{ column: "region" }] }}
        kpis={KPIS.slice(0, 2)}
      />,
    );
    await waitFor(() => expect(container.querySelector("[data-slot=chart]")).not.toBeNull());
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("plotted heights", () => {
  it("plots decimals, money in major units and counts, and leaves a gap for what is not a number", () => {
    expect(plottedValue({ kind: "decimal", value: GridDecimal.fromBigInt(12n) })).toBe(12);
    expect(plottedValue({ kind: "money", value: Money.ofMinor(3520n, { code: "MYR", exponent: 2 }) })).toBe(35.2);
    expect(plottedValue({ kind: "count", value: 3 })).toBe(3);
    expect(plottedValue({ kind: "empty" })).toBeNull();
    expect(plottedValue({ kind: "division-by-zero" })).toBeNull();
    expect(plottedValue({ kind: "error", code: "aggregator-failed", message: "x" })).toBeNull();
  });
});

describe("chart points", () => {
  it("reads an aggregate a group lacks as no value", () => {
    const points = chartPoints(
      [
        {
          id: "g",
          field: "region",
          key: { kind: "value", value: "East" },
          path: [],
          depth: 0,
          rowCount: 0,
          rowIndexes: [],
          members: [],
          aggregates: [],
          children: [],
        },
      ],
      {
        columnId: "amount",
        label: "Amount",
        source: { kind: "decimal" },
        weightColumnId: null,
        aggregations: [{ request: { aggregator: "sum" }, label: "Sum" }],
        format: undefined,
      },
      "sum",
      () => "East",
      DEFAULT_AGGREGATION_LABELS,
      "en-MY",
    );
    expect(points).toEqual([{ key: "g", name: "East", value: null, text: "—" }]);
  });
});

describe("analyticsCell", () => {
  it("binds a column to a registry renderer with its typed config", () => {
    const columns: readonly DataTableColumnDef<Sale>[] = [
      { accessorKey: "region", header: "Region" },
      {
        accessorKey: "amount",
        header: "Amount",
        cell: analyticsCell(cellRenderer<Sale, "currency">("currency", { currency: "MYR" })),
      },
    ];
    renderSales([analytics()], { columns });
    expect(document.querySelector('[data-row-id="1"]')).toHaveTextContent("NorthRM 10.10");
  });
});
