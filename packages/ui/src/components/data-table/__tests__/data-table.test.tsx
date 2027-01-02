import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { rowSortingFeature } from "@tanstack/react-table";
import { render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../test/axe";
import { ServedDataTable } from "../../../../test/served-data-table";

interface Invoice {
  readonly id: string;
  readonly number: string;
  readonly amount: number;
}

const invoices: readonly Invoice[] = [
  { id: "a", number: "INV-1", amount: 120 },
  { id: "b", number: "INV-2", amount: 80 },
];

const columns: readonly DataTableColumnDef<Invoice>[] = [
  { accessorKey: "number", header: "Number" },
  { accessorKey: "amount", header: "Amount", meta: { align: "end" }, cell: ({ getValue }) => `RM ${String(getValue())}` },
];

/** The invoice id of a row. */
const idOf = (invoice: Invoice): string => invoice.id;

describe("DataTable with no features", () => {
  it("renders a named table with a header and a row per record, addressed by id", () => {
    render(<ServedDataTable rows={invoices} columns={columns} getRowId={idOf} caption="Invoices" />);
    const table = screen.getByRole("table", { name: "Invoices" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual(["Number", "Amount"]);
    const rows = within(table).getAllByRole("row");
    expect(rows.map((row) => row.getAttribute("data-row-id"))).toEqual([null, "a", "b"]);
    expect(within(table).getByRole("cell", { name: "RM 120" })).toHaveClass("text-end");
    expect(within(table).getByRole("cell", { name: "INV-1" })).toHaveClass("text-start");
  });

  it("says so when there are no rows", () => {
    render(<ServedDataTable rows={[]} columns={columns} getRowId={idOf} aria-label="Invoices" emptyMessage="No invoices yet" />);
    const cell = screen.getByRole("cell", { name: "No invoices yet" });
    expect(cell).toHaveAttribute("colspan", "2");
  });

  it("says 'No rows' by default", () => {
    render(<ServedDataTable rows={[]} columns={columns} getRowId={idOf} aria-label="Invoices" />);
    expect(screen.getByRole("cell", { name: "No rows" })).toBeInTheDocument();
  });

  it("has no serious accessibility violations", async () => {
    const { container } = render(<ServedDataTable rows={invoices} columns={columns} getRowId={idOf} caption="Invoices" />);
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("renders on the server to the same table", () => {
    const html = renderToString(<ServedDataTable rows={invoices} columns={columns} getRowId={idOf} aria-label="Invoices" />);
    expect(html).toContain('aria-label="Invoices"');
    expect(html).toContain("INV-2");
    expect(html).toContain('data-row-id="b"');
  });

  it("renders grouped headers, with an empty placeholder above an ungrouped column", () => {
    const grouped: readonly DataTableColumnDef<Invoice>[] = [
      { accessorKey: "number", header: "Number" },
      { id: "money", header: "Money", columns: [{ accessorKey: "amount", header: "Amount" }] },
    ];
    render(<ServedDataTable rows={invoices} columns={grouped} getRowId={idOf} aria-label="Invoices" />);
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["", "Money", "Number", "Amount"]);
  });

  it("throws when two rows share an id", () => {
    vi.spyOn(console, "error").mockImplementation((): void => undefined);
    expect(() =>
      render(<ServedDataTable rows={invoices} columns={columns} getRowId={(): string => "x"} aria-label="Invoices" />),
    ).toThrow('Two rows have the id "x".');
  });
});

describe("DataTable features", () => {
  it("warns through the given port about a feature whose dependency is missing, and still renders", () => {
    const warnings = createMemoryGridWarnings();
    const orphan: DataTableFeature = { id: "sortMenu", requires: ["sorting"], tableFeatures: {} };
    render(
      <ServedDataTable
        rows={invoices}
        columns={columns}
        getRowId={idOf}
        aria-label="Invoices"
        features={[orphan]}
        warnings={warnings}
      />,
    );
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(warnings.list().map((warning) => warning.subject)).toEqual(["sortMenu"]);
  });

  it("warns to the console by default", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation((): void => undefined);
    const orphan: DataTableFeature = { id: "sortMenu", requires: ["sorting"], tableFeatures: {} };
    render(<ServedDataTable rows={invoices} columns={columns} getRowId={idOf} aria-label="Invoices" features={[orphan]} />);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("[data-grid] feature-missing-dependency"));
  });

  it("remounts the table when the feature list changes, and runs each feature's setup once", () => {
    const setups: string[] = [];
    const sorting: DataTableFeature = {
      id: "sorting",
      requires: [],
      tableFeatures: { rowSortingFeature },
      setup: (): undefined => void setups.push("sorting"),
    };
    const warnings = createMemoryGridWarnings();
    const { rerender } = render(
      <ServedDataTable rows={invoices} columns={columns} getRowId={idOf} aria-label="Invoices" warnings={warnings} />,
    );
    rerender(
      <ServedDataTable
        rows={invoices}
        columns={columns}
        getRowId={idOf}
        aria-label="Invoices"
        warnings={warnings}
        features={[sorting]}
      />,
    );
    rerender(
      <ServedDataTable
        rows={invoices}
        columns={columns}
        getRowId={idOf}
        aria-label="Invoices"
        warnings={warnings}
        features={[sorting]}
      />,
    );
    expect(setups).toEqual(["sorting"]);
    expect(screen.getAllByRole("row")).toHaveLength(3);
  });
});
