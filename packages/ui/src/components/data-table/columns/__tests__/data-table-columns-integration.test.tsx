// Spec §11.5, "column pinning + resizing + horizontal scrolling": the column features working together on one table.

import { type DataTableColumnDef } from "@repo/ui/components/data-table";
import { columnPinning } from "@repo/ui/internal/data-grid/features/column-pinning/column-pinning";
import { columnSizing } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";

interface Row {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly total: number;
}

const rows: readonly Row[] = [
  { id: "1", name: "Chen", city: "Lagos", a: 1, b: 2, c: 3, total: 6 },
  { id: "2", name: "Aisha", city: "Oslo", a: 4, b: 5, c: 6, total: 15 },
];

const columns: readonly DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name", size: 120 },
  { accessorKey: "city", header: "City", size: 100 },
  { accessorKey: "a", header: "A", size: 300 },
  { accessorKey: "b", header: "B", size: 300 },
  { accessorKey: "c", header: "C", size: 300 },
  { accessorKey: "id", header: "Id", size: 80 },
  { accessorKey: "total", header: "Total", size: 90 },
];

/** Every cell of a column, its header first. */
function cellsOf(container: HTMLElement, id: string): readonly HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(`th[data-column-id="${id}"], td[data-column-id="${id}"]`)];
}

/** Renders the wide table with the start and end blocks pinned, in `dir`. */
function renderWide(dir: "ltr" | "rtl" = "ltr"): ReturnType<typeof render> {
  return render(
    <div dir={dir}>
      <ServedDataTable
        rows={rows}
        columns={columns}
        getRowId={(row: Row) => row.id}
        aria-label="Totals"
        features={[columnSizing(), columnPinning()]}
        initialState={{ columnPinning: { start: ["name", "city"], end: ["id", "total"] } }}
      />
    </div>,
  );
}

describe("DataTable column pinning, resizing and horizontal scrolling together", () => {
  it("moves the pinned offsets and the table's width with a resize, and keeps them while scrolling", async () => {
    const user = userEvent.setup();
    const { container } = renderWide();
    const table = screen.getByRole("table");
    expect(table).toHaveStyle({ width: "1290px", tableLayout: "fixed" });
    for (const cell of cellsOf(container, "city")) expect(cell.style.insetInlineStart).toBe("120px");
    for (const cell of cellsOf(container, "id")) expect(cell.style.insetInlineEnd).toBe("90px");

    await user.pointer([
      { keys: "[MouseLeft>]", target: screen.getByRole("separator", { name: "Resize Name" }), coords: { clientX: 100 } },
      { coords: { clientX: 140 } },
      { keys: "[/MouseLeft]" },
    ]);
    expect(table).toHaveStyle({ width: "1330px" });
    for (const cell of cellsOf(container, "name")) {
      expect(cell).toHaveStyle({ width: "160px" });
      expect(cell.style.insetInlineStart).toBe("0px");
    }
    for (const cell of cellsOf(container, "city")) {
      expect(cell.style.insetInlineStart).toBe("160px");
      expect(cell.className).toContain("shadow-");
    }

    // The end block's handles sit on their inline start and grow toward it: ArrowLeft widens Total.
    const total = screen.getByRole("separator", { name: "Resize Total" });
    expect(total).toHaveClass("start-0");
    total.focus();
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    for (const cell of cellsOf(container, "id")) {
      expect(cell.style.insetInlineEnd).toBe("110px");
      expect(cell.className).toContain("shadow-");
    }
    expect(table).toHaveStyle({ width: "1350px" });

    const viewport = container.querySelector<HTMLElement>('[data-slot="data-table-viewport"]');
    expect(viewport).toHaveClass("overflow-auto");
    if (viewport !== null) {
      viewport.scrollLeft = 400;
      fireEvent.scroll(viewport);
    }
    for (const cell of cellsOf(container, "city")) {
      expect(cell).toHaveStyle({ position: "sticky" });
      expect(cell.style.insetInlineStart).toBe("160px");
    }
    for (const cell of cellsOf(container, "total")) {
      expect(cell).toHaveStyle({ position: "sticky" });
      expect(cell.style.insetInlineEnd).toBe("0px");
    }
    for (const cell of cellsOf(container, "a")) expect(cell).not.toHaveAttribute("data-pinned");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("keeps a resized width when the column is pinned, and the same logical offsets right to left", async () => {
    const user = userEvent.setup();
    const { container } = renderWide("rtl");
    const handle = screen.getByRole("separator", { name: "Resize A" });
    await user.pointer([
      { keys: "[MouseLeft>]", target: handle, coords: { clientX: 500 } },
      { coords: { clientX: 450 } },
      { keys: "[/MouseLeft]" },
    ]);
    await user.click(screen.getByRole("button", { name: "Options for A" }));
    await user.click(await screen.findByRole("menuitem", { name: "Pin to start" }));
    for (const cell of cellsOf(container, "a")) {
      expect(cell).toHaveStyle({ width: "350px" });
      expect(cell.style.insetInlineStart).toBe("220px");
      expect(cell.className).toContain("shadow-");
    }
    for (const cell of cellsOf(container, "city")) expect(cell.className).not.toContain("shadow-");
  });
});
