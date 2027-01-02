// The first page's bones (#51 polish; rule 07 "a skeleton shaped like the content"): a few rows, one bone per column,
// end-aligned bones at the end, hidden from assistive technology but for the loading words, and axe clean.
import type { GridQueryPort } from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { LOADING_ROW_LIMIT } from "../data-table-loading-rows";

interface Item {
  readonly id: string;
  readonly name: string;
  readonly price: number;
}

/** A port whose first page never comes. */
const pending: GridQueryPort<Item> = {
  capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
  load: () => new Promise(() => undefined),
};

const columns: readonly DataTableColumnDef<Item>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "price", header: "Price", meta: { align: "end" } },
];

/** The id of an item. */
const idOf = (item: Item): string => item.id;

/** The bone rows drawn. */
function boneRows(container: HTMLElement): readonly HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('[data-slot="data-table-loading-row"]')];
}

describe("DataTableLoadingRows", () => {
  it("draws at most a few rows of bones shaped like the columns, the numbers' at the end", async () => {
    const { container } = render(<DataTable source={pending} columns={columns} getRowId={idOf} aria-label="Items" />);
    const rows = boneRows(container);
    expect(rows).toHaveLength(LOADING_ROW_LIMIT);
    expect(rows.at(0)).not.toHaveAttribute("aria-hidden");
    expect(rows.slice(1).every((row: HTMLElement): boolean => row.getAttribute("aria-hidden") === "true")).toBe(true);
    const bones = rows.at(0)?.querySelectorAll('[data-slot="skeleton"]');
    expect(bones).toHaveLength(2);
    expect(bones?.item(1)).toHaveClass("ms-auto");
    expect(rows.at(0)).toHaveClass("skeleton-region");
    expect(container.querySelector('[data-slot="data-table-loading"]')).toHaveTextContent("Loading rows");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("draws as many rows as a smaller page, and a cursor page as the most", () => {
    const small = render(
      <DataTable
        source={pending}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        initialState={{ pagination: { kind: "offset", pageIndex: 0, pageSize: 2 } }}
      />,
    );
    expect(boneRows(small.container)).toHaveLength(2);
    small.unmount();
    const cursor = render(
      <DataTable
        source={pending}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        initialState={{ pagination: { kind: "cursor", cursor: null, pageSize: 50 } }}
      />,
    );
    expect(boneRows(cursor.container)).toHaveLength(LOADING_ROW_LIMIT);
  });

  it("spans one bone over the row when no column is visible yet", () => {
    const { container } = render(<DataTable source={pending} columns={[]} getRowId={idOf} aria-label="Items" />);
    const cell = boneRows(container).at(0)?.querySelector("td");
    expect(cell).toHaveAttribute("colspan", "1");
    expect(cell?.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(1);
    expect(container.querySelector('[data-slot="data-table-loading"]')).toHaveTextContent("Loading rows");
  });
});
