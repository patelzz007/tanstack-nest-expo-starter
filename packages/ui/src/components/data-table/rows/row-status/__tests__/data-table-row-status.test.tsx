import { type DataTableColumnDef } from "@repo/ui/components/data-table";
import { rowStatus, type GridRowStatus } from "@repo/ui/internal/data-grid/features/row-status/row-status";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../test/axe";
import { ServedDataTable } from "../../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../../test/server-render";

interface Invoice {
  readonly id: string;
  readonly number: string;
  readonly state: GridRowStatus | null;
}

const invoices: readonly Invoice[] = [
  { id: "1", number: "INV-1", state: "draft" },
  { id: "2", number: "INV-2", state: "saving" },
  { id: "3", number: "INV-3", state: "saved" },
  { id: "4", number: "INV-4", state: "error" },
  { id: "5", number: "INV-5", state: "deleted" },
  { id: "6", number: "INV-6", state: null },
];
const columns: readonly DataTableColumnDef<Invoice>[] = [
  { accessorKey: "number", header: "Number" },
  { id: "state", accessorFn: (invoice: Invoice) => invoice.state, header: "State" },
];

/** The body row of `id`. */
function rowOf(id: string): HTMLElement {
  const row = screen.getAllByRole("row").find((element) => element.getAttribute("data-row-id") === id);
  if (row === undefined) throw new Error(`no row ${id}`);
  return row;
}

/** The invoices table with the status feature. */
const element = (
  <ServedDataTable
    rows={invoices}
    columns={columns}
    getRowId={(invoice: Invoice) => invoice.id}
    aria-label="Invoices"
    features={[
      rowStatus({
        statusOf: (row) => row.getValue<GridRowStatus | null>("state"),
        labels: { status: { error: "Save failed" } },
      }),
    ]}
  />
);

describe("DataTable row status", () => {
  it("shows each row's status as an icon with its words and a tooltip, and marks the row", () => {
    render(element);
    expect(screen.getByRole("columnheader", { name: "Status" })).toBeInTheDocument();
    const statuses = ["Draft", "Saving", "Saved", "Save failed", "Deleted"];
    for (const [index, words] of statuses.entries()) {
      const id = String(index + 1);
      const indicator = within(rowOf(id)).getByText(words).parentElement;
      expect(indicator).toHaveAttribute("title", words);
      expect(rowOf(id)).toHaveAttribute("data-status", invoices.at(index)?.state ?? "");
    }
    expect(rowOf("6")).not.toHaveAttribute("data-status");
    expect(rowOf("6").querySelector('[data-slot="data-table-row-status"]')).toBeNull();
  });

  it("mutes a deleted row and strikes it through, and says it is deleted", () => {
    render(element);
    expect(rowOf("5")).toHaveClass("text-muted-foreground", "[&>td]:line-through");
    expect(within(rowOf("5")).getAllByRole("cell").at(0)).toHaveTextContent("Deleted");
    expect(rowOf("3")).not.toHaveClass("text-muted-foreground");
  });

  it("passes axe and hydrates cleanly", async () => {
    const { container, unmount } = render(element);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain('data-status="deleted"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
