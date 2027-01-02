// The pivot's headers sort and size it as a table's do (#51, round 2): the corner orders the row groups by key, a
// row-totals measure header by its aggregate, the column-totals row header the column groups; the corner and every
// measure header resize, one width per measure, kept in the grid's columnSizing slice and so in its preferences.

import { createMemoryGridPreferencesStore, type GridPreferencesStore, type PivotConfigInput } from "@repo/ui-kit-logic";
import {
  aggregation,
  columnSizing,
  DataTable,
  pivoting,
  sorting,
  useDataTablePreferences,
  type DataTableFeature,
} from "@repo/ui/components/data-table";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { SALE_COLUMNS, SALES, saleId, salesServer } from "../../analytics/__tests__/analytics-fixtures";

// Sum of amount by region and product (see the pivot tests): North 35.20 · (No value) 5.00 · South 0.30; A 20.10 ·
// B 20.40.

const REVENUE = aggregation({ measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }] });

const CROSS_TAB: Omit<PivotConfigInput, "version"> = {
  rows: [{ field: "region" }],
  columns: [{ field: "product" }],
  values: [{ id: "amount", field: "amount", aggregations: ["sum"] }],
};

/** The pivoting feature, in the pivot view with `pivot`. */
function pivotOf(pivot: Omit<PivotConfigInput, "version"> = CROSS_TAB): DataTableFeature {
  return pivoting({ initialView: "pivot", initialConfig: { version: 1, ...pivot } });
}

/** Renders the sales with `features`, inside `dir`. */
function renderSales(features: readonly DataTableFeature[], dir: "ltr" | "rtl" = "ltr"): ReturnType<typeof render> {
  return render(
    <div dir={dir}>
      <DataTable
        analyticsSource={salesServer(SALES).analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={features}
      />
    </div>,
  );
}

/**
 * The sales pivoted over the table's own page of rows (the local pivot model). TODO(#51 local pivot): the server pivot
 * does not yet sort the row groups by a row total the way this test reads them; it moves once it does.
 */
function renderLocalSales(features: readonly DataTableFeature[]): ReturnType<typeof render> {
  return render(<ServedDataTable rows={SALES} columns={SALE_COLUMNS} getRowId={saleId} aria-label="Sales" features={features} />);
}

/** The pivot table. */
function pivotTable(): HTMLElement {
  const table = document.querySelector<HTMLElement>("[data-slot=data-table-pivot]");
  if (table === null) throw new Error("No pivot table.");
  return table;
}

/** The row headers of the body, in order. */
function rowNames(): string[] {
  return [...pivotTable().querySelectorAll("tbody th")].map((cell) => cell.textContent ?? "");
}

/** The grid's one live region. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** The widths of the pivot's columns, in order. */
function colWidths(): string[] {
  return [...pivotTable().querySelectorAll("col")].map((col) => col.getAttribute("style") ?? "");
}

/** The header whose sort toggle reads `name`. */
function sortHeader(name: RegExp): HTMLElement {
  const header = screen.getByRole("button", { name }).closest("th");
  if (header === null) throw new Error(`No header for ${String(name)}.`);
  return header;
}

describe("the pivot's sorting headers", () => {
  it("orders the row groups by a row total, either way, then back to key order, and says so", async () => {
    const { container } = renderLocalSales([REVENUE, sorting(), pivotOf()]);
    const total = within(pivotTable())
      .getAllByRole("button", { name: /^Sum of Amount/u })
      .at(-1);
    if (total === undefined) throw new Error("No total header.");
    expect(within(pivotTable()).getAllByRole("button", { name: /^Sum of Amount/u })).toHaveLength(1);
    fireEvent.click(total);
    expect(rowNames()).toEqual(["North", "(No value)", "South"]);
    expect(total.closest("th")).toHaveAttribute("aria-sort", "descending");
    await waitFor(() => expect(announced(container)).toBe("Sorted by Sum of Amount, descending"));
    fireEvent.click(total);
    expect(rowNames()).toEqual(["South", "(No value)", "North"]);
    fireEvent.click(total);
    expect(rowNames()).toEqual(["North", "South", "(No value)"]);
    expect(total.closest("th")).toHaveAttribute("aria-sort", "none");
    expect(sortHeader(/^Region/u)).toHaveAttribute("aria-sort", "ascending");
    await waitFor(() => expect(announced(container)).toBe("Sum of Amount is no longer sorted"));
  });

  it("orders the row groups by key from the corner", async () => {
    const { container } = renderSales([REVENUE, sorting(), pivotOf()]);
    await waitFor(() => pivotTable());
    fireEvent.click(screen.getByRole("button", { name: /^Region/u }));
    await waitFor(() => expect(rowNames()).toEqual(["South", "North", "(No value)"]));
    expect(sortHeader(/^Region/u)).toHaveAttribute("aria-sort", "descending");
    await waitFor(() => expect(announced(container)).toBe("Sorted by Region, descending"));
  });

  it("orders the column groups by the first measure from the column-totals row", async () => {
    renderSales([REVENUE, sorting(), pivotOf()]);
    await waitFor(() => pivotTable());
    const columnNames = (): string[] =>
      [...pivotTable().querySelectorAll("thead tr:first-child th[scope=colgroup]")].map((cell) => cell.textContent ?? "");
    await waitFor(() => expect(columnNames()).toEqual(["A", "B", "Total"]));
    fireEvent.click(within(pivotTable()).getByRole("button", { name: /^Total/u }));
    await waitFor(() => expect(columnNames()).toEqual(["B", "A", "Total"]));
    expect(sortHeader(/^Total/u)).toHaveAttribute("aria-sort", "descending");
  });

  it("sorts the one slot when nothing pivots across", async () => {
    renderSales([REVENUE, sorting(), pivotOf({ ...CROSS_TAB, columns: [] })]);
    await waitFor(() => pivotTable());
    fireEvent.click(within(pivotTable()).getByRole("button", { name: /^Sum of Amount/u }));
    await waitFor(() => expect(rowNames()).toEqual(["North", "(No value)", "South"]));
    await waitFor(() => expect(within(pivotTable()).queryByRole("button", { name: /^Total/u })).toBeNull());
  });

  it("draws plain headers without the sorting feature", async () => {
    renderSales([REVENUE, pivotOf()]);
    await waitFor(() => pivotTable());
    await waitFor(() => expect(within(pivotTable()).queryByRole("button", { name: /^Sum of Amount/u })).toBeNull());
    await waitFor(() => expect(pivotTable().querySelector("[aria-sort]")).toBeNull());
    await waitFor(() => expect(pivotTable().querySelector("colgroup")).toBeNull());
  });
});

describe("the pivot's column sizing", () => {
  it("sizes the corner and each measure, one width for a measure in every column group", async () => {
    const user = userEvent.setup();
    renderSales([REVENUE, columnSizing(), pivotOf()]);
    await waitFor(() => pivotTable());
    await waitFor(() => expect(pivotTable().style.tableLayout).toBe("fixed"));
    expect(colWidths()).toEqual(["width: 150px;", "width: 150px;", "width: 150px;", "width: 150px;"]);
    const handles = within(pivotTable()).getAllByRole("separator", { name: "Resize Sum of Amount" });
    expect(handles).toHaveLength(3);
    handles.at(0)?.focus();
    await user.keyboard("{ArrowRight}");
    expect(colWidths()).toEqual(["width: 150px;", "width: 160px;", "width: 160px;", "width: 160px;"]);
    expect(handles.at(1)).toHaveAttribute("aria-valuenow", "160");
    await user.keyboard("{Home}");
    expect(handles.at(0)).toHaveAttribute("aria-valuetext", "60 pixels");
    await user.keyboard("{End}");
    expect(handles.at(0)).toHaveAttribute("aria-valuenow", "1000");
    await user.keyboard("{Enter}");
    expect(handles.at(0)).toHaveAttribute("aria-valuenow", "150");
    await user.keyboard("a");
    expect(handles.at(0)).toHaveAttribute("aria-valuenow", "150");
    await waitFor(() => expect(pivotTable().style.width).toBe("600px"));
  });

  it("drags the corner's edge with the pointer, and resets it on a double-click", async () => {
    renderSales([REVENUE, columnSizing(), pivotOf()]);
    await waitFor(() => pivotTable());
    const corner = within(pivotTable()).getByRole("separator", { name: "Resize Region" });
    fireEvent.pointerDown(corner, { button: 2, clientX: 0 });
    fireEvent.pointerDown(corner, { button: 0, clientX: 0 });
    expect(corner).toHaveAttribute("data-resizing", "true");
    fireEvent.pointerMove(document, { clientX: 40 });
    expect(corner).toHaveAttribute("aria-valuenow", "190");
    fireEvent.pointerUp(document);
    expect(corner).not.toHaveAttribute("data-resizing");
    fireEvent.pointerMove(document, { clientX: 90 });
    expect(corner).toHaveAttribute("aria-valuenow", "190");
    fireEvent.doubleClick(corner);
    expect(corner).toHaveAttribute("aria-valuenow", "150");
  });

  it("mirrors the arrows and the drag in right-to-left text, and stops a drag when it unmounts", async () => {
    const view = renderSales([REVENUE, columnSizing(), pivotOf()], "rtl");
    await waitFor(() => pivotTable());
    const corner = within(pivotTable()).getByRole("separator", { name: "Resize Region" });
    fireEvent.keyDown(corner, { key: "ArrowRight" });
    expect(corner).toHaveAttribute("aria-valuenow", "140");
    fireEvent.pointerDown(corner, { button: 0, clientX: 100 });
    fireEvent.pointerMove(document, { clientX: 80 });
    expect(corner).toHaveAttribute("aria-valuenow", "160");
    view.unmount();
    fireEvent.pointerMove(document, { clientX: 0 });
  });

  it("keeps the widths in the grid's preferences, beside the table's", async () => {
    const user = userEvent.setup();
    const store = createMemoryGridPreferencesStore();
    const features = [REVENUE, columnSizing(), pivotOf()];
    /** The sales, their widths kept in `store`. */
    function Sales({ kept }: { readonly kept: GridPreferencesStore }): React.JSX.Element {
      const { preferences, update } = useDataTablePreferences({
        scope: { gridId: "sales" },
        columnIds: ["region", "product", "amount", "quantity"],
        store: kept,
      });
      return (
        <DataTable
          analyticsSource={salesServer(SALES).analytics}
          columns={SALE_COLUMNS}
          getRowId={saleId}
          aria-label="Sales"
          features={features}
          columnSizing={preferences.columns.widths}
          onColumnSizingChange={(widths): void => update((current) => ({ ...current, columns: { ...current.columns, widths } }))}
        />
      );
    }
    const first = render(<Sales kept={store} />);
    await waitFor(() => pivotTable());
    within(pivotTable()).getByRole("separator", { name: "Resize Region" }).focus();
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    await waitFor(async () => expect(await store.get("sales")).toContain('"pivot:rows":200'));
    first.unmount();
    render(<Sales kept={store} />);
    await waitFor(() =>
      expect(within(pivotTable()).getByRole("separator", { name: "Resize Region" })).toHaveAttribute("aria-valuenow", "200"),
    );
  });

  it("has no accessibility violations, sorted and sized", async () => {
    const { container } = renderSales([REVENUE, sorting(), columnSizing(), pivotOf()]);
    await waitFor(() => pivotTable());
    fireEvent.click(within(pivotTable()).getByRole("button", { name: /^Sum of Amount/u }));
    await act(async () => {
      expect(await accessibilityViolations(container)).toEqual([]);
    });
  });
});
