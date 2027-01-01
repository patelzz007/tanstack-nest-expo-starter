import {
  crmPreset,
  DataTable,
  financialPreset,
  inventoryPreset,
  matrixPreset,
  scorecardPreset,
  type DataTableColumnDef,
  type ScorecardPresetOptions,
} from "@repo/ui/components/data-table";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";

/** One store's month: a region, a name and sales in sen. */
interface Store {
  readonly id: string;
  readonly region: string;
  readonly name: string;
  readonly sales: number;
}

const STORES: readonly Store[] = [
  { id: "s1", region: "North", name: "Ipoh", sales: 1000 },
  { id: "s2", region: "North", name: "Alor Setar", sales: 2500 },
  { id: "s3", region: "South", name: "Melaka", sales: 700 },
];

const COLUMNS: readonly DataTableColumnDef<Store>[] = [
  { accessorKey: "region", header: "Region" },
  { accessorKey: "name", header: "Store" },
  { accessorKey: "sales", header: "Sales", meta: { align: "end" } },
];

const MEASURES: ScorecardPresetOptions = {
  measures: [{ column: "sales", kind: "money", currency: "MYR", aggregations: ["sum"] }],
};

/** A store's id. */
const idOf = (store: Store): string => store.id;
/** The ids of the features in a list. */
const idsOf = (features: readonly { readonly id: string }[]): readonly string[] => features.map((feature) => feature.id);

beforeEach(() => {
  // jsdom lays nothing out: a 400 by 800 viewport, so a row window has rows to mount.
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(400);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(800);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("the scenario presets", () => {
  it("scorecard: sections, totals and the key-figure strip, the chart off, and rules when given", async () => {
    expect(idsOf(scorecardPreset(MEASURES))).toEqual(["grouping", "aggregation", "totals", "analytics"]);
    const rules: ScorecardPresetOptions["rules"] = [
      { id: "low", columnId: "sales", condition: { kind: "threshold", operator: "lt", value: 800 }, style: { tone: "danger" } },
    ];
    const features = scorecardPreset({ ...MEASURES, rules, grouping: { control: false }, analytics: { chart: true } });
    expect(idsOf(features)).toEqual(["grouping", "aggregation", "totals", "analytics", "conditionalFormatting"]);
    const { container } = render(
      <DataTable
        data={STORES}
        columns={COLUMNS}
        getRowId={idOf}
        aria-label="Stores"
        features={scorecardPreset(MEASURES)}
        initialAnalyticsState={{ grouping: [{ column: "region" }] }}
        kpis={[{ id: "sales", label: "Sales", value: { current: 4200 }, format: { type: "currency", currency: "MYR" } }]}
      />,
    );
    expect(screen.getByRole("region", { name: "Key figures" })).toHaveTextContent("RM 42.00");
    expect(screen.queryByRole("button", { name: "Show chart" })).toBeNull();
    expect(within(screen.getByRole("table", { name: "Stores" })).getByRole("rowheader", { name: /^Grand total/u })).toBeDefined();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("financial: a subtotal row under each group and a sticky grand total, panels and rules only when given", async () => {
    expect(idsOf(financialPreset(MEASURES))).toEqual(["grouping", "aggregation", "totals"]);
    expect(
      idsOf(
        financialPreset({
          ...MEASURES,
          analytics: { chart: false },
          rules: [
            {
              id: "r",
              columnId: "sales",
              condition: { kind: "threshold", operator: "gt", value: 0 },
              style: { weight: "strong" },
            },
          ],
        }),
      ),
    ).toEqual(["grouping", "aggregation", "totals", "analytics", "conditionalFormatting"]);
    const { container } = render(
      <DataTable
        data={STORES}
        columns={COLUMNS}
        getRowId={idOf}
        aria-label="Stores"
        features={financialPreset({ ...MEASURES, totals: { sticky: false } })}
        initialAnalyticsState={{ grouping: [{ column: "region" }] }}
      />,
    );
    const table = screen.getByRole("table", { name: "Stores" });
    expect(table.querySelectorAll("[data-slot=data-table-subtotal-row]")).toHaveLength(2);
    expect(table.querySelector("[data-slot=data-table-total-row]")).toHaveTextContent("RM 42.00");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("matrix: pinned, windowed columns and rows, the grid's keys, and a detail panel when given", async () => {
    expect(idsOf(matrixPreset())).toEqual(["columnPinning", "virtualization", "keyboardNavigation"]);
    expect(idsOf(matrixPreset({ columnPinning: false, virtualization: false, keyboardNavigation: false }))).toEqual([]);
    const features = matrixPreset({
      detailPanel: { render: (row) => <p>Panel of {row.id}</p> },
      virtualization: { rows: false },
    });
    expect(idsOf(features)).toEqual(["detailPanel", "columnPinning", "virtualization", "keyboardNavigation"]);
    const { container } = render(
      <DataTable
        data={STORES}
        columns={COLUMNS}
        getRowId={idOf}
        aria-label="Stores"
        features={features}
        initialState={{ columnPinning: { start: ["name"], end: [] } }}
      />,
    );
    const grid = screen.getByRole("grid", { name: "Stores" });
    expect(grid.querySelector('[data-row-id="s1"] [data-column-id="name"]')).toHaveAttribute("data-pinned", "start");
    fireEvent.click(within(grid).getAllByRole("button", { name: "Show details for Ipoh" }).at(0) ?? grid);
    expect(screen.getByText("Panel of s1")).toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("crm and inventory: records without pages or cards, with windowed rows, and a side sheet when given", async () => {
    const records = ["globalSearch", "sorting", "columnVisibility", "columnOrdering", "columnSizing", "rowSelection", "density"];
    expect(idsOf(crmPreset())).toEqual([...records, "keyboardNavigation", "virtualization"]);
    expect(idsOf(inventoryPreset({ virtualization: false, keyboardNavigation: false }))).toEqual(records);
    // The records preset lists the cards first, inside the row menus and the selection (06d1e94a).
    expect(idsOf(inventoryPreset({ mobileCards: {} }))).toEqual([
      "mobileCards",
      ...records,
      "keyboardNavigation",
      "virtualization",
    ]);
    const features = crmPreset({ sideSheet: { render: (row) => <p>Sheet of {row.id}</p> } });
    expect(idsOf(features).at(-1)).toBe("sideSheet");
    const { container } = render(
      <DataTable data={STORES} columns={COLUMNS} getRowId={idOf} aria-label="Stores" features={features} />,
    );
    const grid = screen.getByRole("grid", { name: "Stores" });
    expect(grid.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(3);
    expect(screen.queryByRole("navigation", { name: /pagination/iu })).toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
