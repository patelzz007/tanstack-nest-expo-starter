import { type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { columnGroups } from "@repo/ui/internal/data-grid/features/column-groups/column-groups";
import { columnPinning } from "@repo/ui/internal/data-grid/features/column-pinning/column-pinning";
import { columnSizing } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Item {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly tax: number;
  readonly paid: number;
}

const items: readonly Item[] = [{ id: "1", name: "Pear", price: 3, tax: 1, paid: 4 }];

const columns: readonly DataTableColumnDef<Item>[] = [
  { accessorKey: "name", header: "Name" },
  {
    id: "money",
    header: "Money",
    columns: [
      {
        id: "charges",
        header: "Charges",
        columns: [
          { accessorKey: "price", header: "Price" },
          { accessorKey: "tax", header: "Tax" },
        ],
      },
      { accessorKey: "paid", header: "Paid" },
    ],
  },
  { id: "single", header: "Single", columns: [{ accessorKey: "id", header: "Id" }] },
];

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** The ids of the leaf columns on screen, in order. */
function leaves(container: HTMLElement): readonly string[] {
  return [...container.querySelectorAll<HTMLElement>("tbody td[data-column-id]")].map((cell) => cell.dataset.columnId ?? "");
}

/** Renders the items with column groups. */
function renderItems(features: readonly DataTableFeature[] = [columnGroups()], onChange = vi.fn()): ReturnType<typeof render> {
  return render(
    <ServedDataTable
      rows={items}
      columns={columns}
      getRowId={(item: Item) => item.id}
      aria-label="Items"
      features={features}
      onCollapsedColumnGroupsChange={onChange}
    />,
  );
}

describe("DataTable column groups", () => {
  it("collapses a group to its first column and expands it again, announcing each and keeping focus", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = renderItems([columnGroups()], onChange);
    expect(leaves(container)).toEqual(["name", "price", "tax", "paid", "id"]);
    const toggle = screen.getByRole("button", { name: "Collapse Money" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await user.click(toggle);
    expect(onChange).toHaveBeenLastCalledWith(["money"], { slice: "collapsedColumnGroups", source: "user" });
    expect(leaves(container)).toEqual(["name", "price", "id"]);
    const expand = screen.getByRole("button", { name: "Expand Money" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    expect(expand).toHaveFocus();
    expect(announced(container)).toBe("Money collapsed to one column");
    expect(screen.getByRole("columnheader", { name: /^Money/u })).toHaveAttribute("colspan", "1");
    await user.keyboard("{Enter}");
    expect(leaves(container)).toEqual(["name", "price", "tax", "paid", "id"]);
    expect(announced(container)).toBe("Money expanded");
    expect(screen.getByRole("button", { name: "Collapse Money" })).toHaveFocus();
  });

  it("names a group's header by its label alone, beside its toggle and resize handle", () => {
    renderItems([columnGroups(), columnSizing()]);

    expect(screen.getByRole("columnheader", { name: "Money" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Charges" })).toBeInTheDocument();
    expect(screen.getByRole("separator", { name: "Resize Money" })).toBeInTheDocument();
  });

  it("collapses nested groups on their own, and gives a one-column group no toggle", async () => {
    const user = userEvent.setup();
    const { container } = renderItems();
    await user.click(screen.getByRole("button", { name: "Collapse Charges" }));
    expect(leaves(container)).toEqual(["name", "price", "paid", "id"]);
    await user.click(screen.getByRole("button", { name: "Collapse Money" }));
    expect(leaves(container)).toEqual(["name", "price", "id"]);
    await user.click(screen.getByRole("button", { name: "Expand Money" }));
    expect(leaves(container)).toEqual(["name", "price", "paid", "id"]);
    expect(screen.queryByRole("button", { name: "Collapse Single" })).toBeNull();
  });

  it("keeps the column a group names, starts collapsed from the slice, and respects an opt-out", () => {
    const named: readonly DataTableColumnDef<Item>[] = [
      {
        id: "money",
        header: "Money",
        meta: { collapsedColumn: "paid" },
        columns: [{ accessorKey: "price" }, { accessorKey: "paid" }],
      },
      { id: "open", header: "Open", meta: { collapsible: false }, columns: [{ accessorKey: "name" }, { accessorKey: "tax" }] },
    ];
    const { container } = render(
      <ServedDataTable
        rows={items}
        columns={named}
        getRowId={(item: Item) => item.id}
        aria-label="Items"
        features={[columnGroups()]}
        initialState={{ collapsedColumnGroups: ["money", "open"] }}
      />,
    );
    expect(leaves(container)).toEqual(["paid", "name", "tax"]);
    expect(screen.getByRole("button", { name: "Expand Money" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Open$/u })).toBeNull();
  });

  it("pins a collapsed group with its kept column", async () => {
    const user = userEvent.setup();
    const { container } = renderItems([columnGroups(), columnPinning()]);
    await user.click(screen.getByRole("button", { name: "Collapse Money" }));
    await user.click(screen.getByRole("button", { name: "Options for Money" }));
    await user.click(await screen.findByRole("menuitem", { name: "Pin to end" }));
    expect(leaves(container)).toEqual(["name", "id", "price"]);
    await user.click(screen.getByRole("button", { name: "Expand Money" }));
    expect(leaves(container)).toEqual(["name", "tax", "paid", "id", "price"]);
  });

  it("passes axe and renders on the server with the same markup", async () => {
    const { container } = renderItems();
    expect(await accessibilityViolations(container)).toEqual([]);
    const hydrated = await hydrateFromServer(
      <ServedDataTable
        rows={items}
        columns={columns}
        getRowId={(item: Item) => item.id}
        aria-label="Items"
        features={[columnGroups()]}
        initialState={{ collapsedColumnGroups: ["money"] }}
      />,
    );
    expect(hydrated.html).toContain('aria-label="Expand Money"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
