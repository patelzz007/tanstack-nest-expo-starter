import { type DataTableColumnDef, keyboardNavigation } from "@repo/ui/components/data-table";
import { detailPanel } from "@repo/ui/internal/data-grid/features/detail-panel/detail-panel";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../test/axe";
import { ServedDataTable } from "../../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../../test/server-render";

interface Order {
  readonly id: string;
  readonly customer: string;
  readonly total: number;
}

const orders: readonly Order[] = [
  { id: "o1", customer: "Chen", total: 30 },
  { id: "o2", customer: "Aisha", total: 12 },
  { id: "o3", customer: "Bala", total: 0 },
];
const columns: readonly DataTableColumnDef<Order>[] = [
  { accessorKey: "customer", header: "Customer" },
  { accessorKey: "total", header: "Total" },
];
/** An order's id. */
const idOf = (order: Order): string => order.id;

/** The feature with a panel listing the order's total, for orders with one. */
const panel = detailPanel({
  render: (row) => <p>{`Total ${String(row.getValue<number>("total"))}`}</p>,
  canExpand: (row) => row.getValue<number>("total") > 0,
});

describe("DataTable detail panel", () => {
  it("opens a labelled panel below its row from the toggle, moving focus into it, and closes from the toggle", async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    render(
      <ServedDataTable
        rows={orders}
        columns={columns}
        getRowId={idOf}
        aria-label="Orders"
        features={[panel]}
        onExpandedChange={onExpandedChange}
      />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(2);
    const toggle = screen.getByRole("button", { name: "Show details for Chen" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).not.toHaveAttribute("aria-controls");
    await user.click(toggle);
    const region = screen.getByRole("region", { name: "Details for Chen" });
    expect(region).toHaveTextContent("Total 30");
    expect(region).toHaveFocus();
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute("aria-controls", region.id);
    expect(region.closest("tr")).toHaveAttribute("data-detail-for", "o1");
    expect(onExpandedChange).toHaveBeenLastCalledWith({ o1: true }, { slice: "expanded", source: "user" });
    await user.click(toggle);
    expect(screen.queryByRole("region")).toBeNull();
    expect(toggle).toHaveFocus();
  });

  it("stays open when the rows change but keep their ids, such as after an edit", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ServedDataTable rows={orders} columns={columns} getRowId={idOf} aria-label="Orders" features={[panel]} />,
    );
    await user.click(screen.getByRole("button", { name: "Show details for Chen" }));
    expect(screen.getByRole("region", { name: "Details for Chen" })).toHaveTextContent("Total 30");

    // A new array with a changed order: the same ids, so the open panel stays open and shows the new value.
    const edited = orders.map((order) => (order.id === "o1" ? { ...order, total: 45 } : order));
    rerender(<ServedDataTable rows={edited} columns={columns} getRowId={idOf} aria-label="Orders" features={[panel]} />);
    // The table resets some state a moment after its rows change; let that moment pass.
    await act(async (): Promise<void> => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByRole("region", { name: "Details for Chen" })).toHaveTextContent("Total 45");
    expect(screen.getByRole("button", { name: "Show details for Chen" })).toHaveAttribute("aria-expanded", "true");

    // A row that is gone takes its panel with it.
    rerender(<ServedDataTable rows={edited.slice(1)} columns={columns} getRowId={idOf} aria-label="Orders" features={[panel]} />);
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("closes with Escape or its close button, putting focus back on the toggle", async () => {
    const user = userEvent.setup();
    render(<ServedDataTable rows={orders} columns={columns} getRowId={idOf} aria-label="Orders" features={[panel]} />);
    const toggle = screen.getByRole("button", { name: "Show details for Aisha" });
    toggle.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("region", { name: "Details for Aisha" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region")).toBeNull();
    expect(toggle).toHaveFocus();
    await user.keyboard(" ");
    const region = screen.getByRole("region", { name: "Details for Aisha" });
    await user.keyboard("{Tab}");
    expect(within(region).getByRole("button", { name: "Close details for Aisha" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(region).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("region")).toBeNull();
    expect(toggle).toHaveFocus();
  });

  it("leaves Escape alone when something inside the panel handled it, and opens every row by default", async () => {
    const user = userEvent.setup();
    const everyRow = detailPanel({
      render: () => <input aria-label="Note" onKeyDown={(event) => event.key === "Escape" && event.preventDefault()} />,
      rowLabel: (row) => `order ${row.id}`,
      labels: { toggle: (row) => `More about ${row}` },
    });
    render(<ServedDataTable rows={orders} columns={columns} getRowId={idOf} aria-label="Orders" features={[everyRow]} />);
    await user.click(screen.getByRole("button", { name: "More about order o3" }));
    await user.click(screen.getByRole("textbox", { name: "Note" }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("region", { name: "Details for order o3" })).toBeInTheDocument();
  });

  it("takes a row of its own, indexed after its row's, which the rows after it and the row count include", async () => {
    const { container } = render(
      <ServedDataTable
        rows={orders}
        columns={columns}
        getRowId={idOf}
        aria-label="Orders"
        features={[keyboardNavigation(), panel]}
        initialState={{ expanded: { o1: true, o2: true } }}
      />,
    );
    const grid = screen.getByRole("grid", { name: "Orders" });
    const rows = within(grid).getAllByRole("row");
    expect(rows.map((row) => row.getAttribute("aria-rowindex"))).toStrictEqual(["1", "2", "3", "4", "5", "6"]);
    expect(grid).toHaveAttribute("aria-rowcount", String(rows.length));
    const region = screen.getByRole("region", { name: "Details for Chen" });
    expect(region.closest("tr")).toHaveAttribute("aria-rowindex", "3");
    expect(container.querySelector('tr[data-row-id="o2"]')).toHaveAttribute("aria-rowindex", "4");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("takes no focus for a panel open from the start, passes axe, and hydrates cleanly", async () => {
    const element = (
      <ServedDataTable
        rows={orders}
        columns={columns}
        getRowId={idOf}
        aria-label="Orders"
        features={[panel]}
        initialState={{ expanded: { o2: true } }}
      />
    );
    const { container, unmount } = render(element);
    expect(screen.getByRole("region", { name: "Details for Aisha" })).not.toHaveFocus();
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain("Total 12");
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
