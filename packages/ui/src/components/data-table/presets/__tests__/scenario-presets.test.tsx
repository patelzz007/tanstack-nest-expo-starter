import { type CommitOutcome, createMemoryGridPreferencesStore } from "@repo/ui-kit-logic";
import {
  crmPreset,
  DataTable,
  financialPreset,
  inventoryPreset,
  matrixPreset,
  scorecardPreset,
  type DataTableColumnDef,
  type FilterBuilderOptions,
  type FilteringOptions,
  type ScorecardPresetOptions,
} from "@repo/ui/components/data-table";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import { accessibilityViolations } from "../../../../../test/axe";
import { fakeGrid } from "../../../../../test/grid-fake";
import { ServedDataTable } from "../../../../../test/served-data-table";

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
/** The fake server over the stores: sales are money in ringgit. */
const STORE_SERVER = fakeGrid(STORES, { fields: { sales: { kind: "money", currency: "MYR" } } });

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
    expect(idsOf(scorecardPreset(MEASURES))).toEqual(["grouping", "aggregation", "columnSizing", "totals", "analytics"]);
    const rules: ScorecardPresetOptions["rules"] = [
      { id: "low", columnId: "sales", condition: { kind: "threshold", operator: "lt", value: 800 }, style: { tone: "danger" } },
    ];
    const features = scorecardPreset({ ...MEASURES, rules, grouping: { control: false }, analytics: { chart: true } });
    expect(idsOf(features)).toEqual(["grouping", "aggregation", "columnSizing", "totals", "analytics", "conditionalFormatting"]);
    const { container } = render(
      <DataTable
        analyticsSource={STORE_SERVER.analytics}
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
    expect(
      within(screen.getByRole("treegrid", { name: "Stores" })).getByRole("rowheader", { name: /^Grand total/u }),
    ).toBeDefined();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("financial: a subtotal row under each group and a sticky grand total, panels and rules only when given", async () => {
    expect(idsOf(financialPreset(MEASURES))).toEqual(["grouping", "aggregation", "columnSizing", "totals"]);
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
    ).toEqual(["grouping", "aggregation", "columnSizing", "totals", "analytics", "conditionalFormatting"]);
    const { container } = render(
      <DataTable
        analyticsSource={STORE_SERVER.analytics}
        columns={COLUMNS}
        getRowId={idOf}
        aria-label="Stores"
        features={financialPreset({ ...MEASURES, totals: { sticky: false } })}
        initialAnalyticsState={{ grouping: [{ column: "region" }] }}
      />,
    );
    const table = screen.getByRole("treegrid", { name: "Stores" });
    expect(table.querySelectorAll("[data-slot=data-table-subtotal-row]")).toHaveLength(2);
    expect(table.querySelector("[data-slot=data-table-total-row]")).toHaveTextContent("RM 42.00");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("financial and scorecard: the grouped view's columns resize, at the widths the preset is given", () => {
    for (const preset of [financialPreset, scorecardPreset]) {
      const { unmount } = render(
        <ServedDataTable
          rows={STORES}
          columns={COLUMNS}
          getRowId={idOf}
          aria-label="Stores"
          features={preset({ ...MEASURES, columnSizing: { defaultWidth: 180 } })}
          initialAnalyticsState={{ grouping: [{ column: "region" }] }}
        />,
      );
      const table = screen.getByRole("treegrid", { name: "Stores" });
      expect(table.querySelector("col")).toHaveStyle({ width: "180px" });
      expect(within(table).getAllByRole("separator").length).toBeGreaterThan(0);
      unmount();
    }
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
      <ServedDataTable
        rows={STORES}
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
      <ServedDataTable rows={STORES} columns={COLUMNS} getRowId={idOf} aria-label="Stores" features={features} />,
    );
    const grid = screen.getByRole("grid", { name: "Stores" });
    expect(grid.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(3);
    expect(screen.queryByRole("navigation", { name: /pagination/iu })).toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("crm: the filter builder (with the filtering it needs) and the saved views, each on only when given", async () => {
    const records = ["globalSearch", "sorting", "columnVisibility", "columnOrdering", "columnSizing", "rowSelection", "density"];
    const builder: FilterBuilderOptions = {
      columns: { region: { kind: "enum", options: [{ value: "North", label: "North" }] } },
    };
    const store = createMemoryGridPreferencesStore();
    const features = crmPreset({ filterBuilder: builder, savedViews: { gridId: "stores", store }, keyboardNavigation: false });
    expect(idsOf(features)).toEqual([
      "globalSearch",
      "filtering",
      ...records.slice(1),
      "virtualization",
      "filterBuilder",
      "savedViews",
    ]);
    // Filters of its own are kept, not replaced.
    const filters: FilteringOptions = { columns: { region: { kind: "select", options: [{ value: "North", label: "North" }] } } };
    expect(idsOf(crmPreset({ filtering: filters, filterBuilder: builder })).filter((id) => id === "filtering")).toHaveLength(1);
    const { container } = render(
      <ServedDataTable rows={STORES} columns={COLUMNS} getRowId={idOf} aria-label="Stores" features={features} />,
    );
    expect(screen.getByRole("button", { name: /^Filter/u })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /View/u })).toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("inventory: an Import button for CSV and XLSX when given a schema and a committer", async () => {
    const commit = vi.fn(async (): Promise<CommitOutcome> => ({ kind: "committed", rejected: [] }));
    const features = inventoryPreset({
      importing: {
        schema: z.object({ name: z.string() }),
        fields: [{ id: "name", label: "Store", type: "text" }],
        onImport: { supportsAtomic: true, commit },
      },
    });
    expect(idsOf(features).at(-1)).toBe("importing");
    expect(idsOf(inventoryPreset())).not.toContain("importing");
    const { container } = render(
      <ServedDataTable rows={STORES} columns={COLUMNS} getRowId={idOf} aria-label="Stores" features={features} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Import/u }));
    const dialog = await screen.findByRole("dialog");
    // The file picker takes delimited text and workbooks, not JSON.
    const picker = dialog.querySelector('input[type="file"]');
    expect(picker?.getAttribute("accept")).toMatch(/csv/u);
    expect(picker?.getAttribute("accept")).toMatch(/xlsx/u);
    expect(picker?.getAttribute("accept")).not.toMatch(/json/u);
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
