import type { GridPage, GridQuery } from "@repo/contracts";
import { createMemoryGridWarnings, gridOk, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { DataTableBody, shiftedRowIndex } from "@repo/ui/components/data-table/table/data-table-body";
import { alignClassOf, densityCellClassOf, densityHeadClassOf } from "@repo/ui/components/data-table/table/data-table-cells";
import { DataTableHead } from "@repo/ui/components/data-table/table/data-table-head";
import type { DataTableColumnWindow } from "@repo/ui/components/data-table/table/data-table-windows";
import {
  selectionScopeModel,
  useGrid,
  type GridRuntime,
  type GridTableFeatures,
  type GridView,
} from "@repo/ui/internal/data-grid";
import {
  columnPinningFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  type Row,
  rowExpandingFeature,
  rowPinningFeature,
  rowSortingFeature,
} from "@tanstack/react-table";
import { act, render, screen, within } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { ServedDataTable } from "../../../../test/served-data-table";

interface Item {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly children?: readonly Item[];
}

const items: readonly Item[] = [
  { id: "a", name: "Apple", price: 3, children: [{ id: "a1", name: "Apple slice", price: 1 }] },
  { id: "b", name: "Bread", price: 5 },
  { id: "c", name: "Cheese", price: 9 },
];
const columns: readonly DataTableColumnDef<Item>[] = [
  { accessorKey: "name", header: "Name" },
  {
    id: "money",
    header: "Money",
    columns: [{ accessorKey: "price", header: "Price", meta: { align: "end", description: "in ringgit" } }],
  },
];
/** An item's id. */
const idOf = (item: Item): string => item.id;

const pinning: DataTableFeature = {
  id: "columnPinning",
  requires: [],
  tableFeatures: { columnPinningFeature, columnSizingFeature, columnVisibilityFeature },
};
const rowPinning: DataTableFeature = { id: "rowPinning", requires: [], tableFeatures: { rowPinningFeature } };

describe("DataTable pinning", () => {
  it("sticks pinned columns to their side with an edge shadow, and pinned rows to the top and bottom", () => {
    render(
      <ServedDataTable
        rows={items}
        columns={[...columns, { accessorKey: "id", header: "Id" }]}
        getRowId={idOf}
        getSubRows={(item: Item) => item.children}
        aria-label="Items"
        features={[pinning, rowPinning]}
        selectionModel={selectionScopeModel}
        initialState={{ columnPinning: { start: ["name"], end: ["id"] }, rowPinning: { top: ["c"], bottom: ["a"] } }}
      />,
    );
    const name = screen.getByRole("columnheader", { name: "Name" });
    expect(name).toHaveAttribute("data-pinned", "start");
    expect(name.className).toContain("shadow-");
    expect(screen.getByRole("columnheader", { name: "Id" })).toHaveAttribute("data-pinned", "end");
    const rows = screen.getAllByRole("row").filter((row) => row.getAttribute("data-row-id") !== null);
    expect(rows.map((row) => [row.getAttribute("data-row-id"), row.getAttribute("data-pinned")])).toEqual([
      ["c", "top"],
      ["b", null],
      ["a", "bottom"],
    ]);
    expect(rows.map((row) => row.getAttribute("aria-rowindex"))).toEqual(["3", "4", "5"]);
    const cell = within(rows.at(0) ?? document.body).getByRole("cell", { name: "Cheese" });
    expect(cell).toHaveAttribute("data-pinned", "start");
    expect(cell).toHaveAttribute("aria-colindex", "1");
  });

  it("leaves a block's inner columns without the edge shadow, and needs no edge on a side with no pins", () => {
    const { rerender } = render(
      <ServedDataTable
        rows={items}
        columns={[...columns, { accessorKey: "id", header: "Id" }]}
        getRowId={idOf}
        aria-label="Items"
        features={[pinning]}
        initialState={{ columnPinning: { start: ["name", "price"], end: [] } }}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Name" }).className).not.toContain("shadow-");
    expect(screen.getByRole("columnheader", { name: /^Price/u }).className).toContain("shadow-");
    rerender(
      <ServedDataTable
        rows={items}
        columns={[...columns, { accessorKey: "id", header: "Id" }]}
        getRowId={idOf}
        aria-label="Items"
        features={[
          { ...pinning, id: "columnPinning", requires: ["never-there"] },
          { ...pinning, id: "pin2" },
        ]}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Name" })).not.toHaveAttribute("data-pinned");
  });

  it("puts end-pinned columns right of the scrolling ones, the first casting the shadow", () => {
    render(
      <ServedDataTable
        rows={items}
        columns={[...columns, { accessorKey: "id", header: "Id" }]}
        getRowId={idOf}
        aria-label="Items"
        features={[pinning]}
        initialState={{ columnPinning: { start: [], end: ["price", "id"] } }}
      />,
    );
    expect(screen.getByRole("columnheader", { name: /^Price/u }).className).toContain("shadow-");
    expect(screen.getByRole("columnheader", { name: "Id" }).className).not.toContain("shadow-");
  });

  it("renders a grouped header's placeholder and a column's description for screen readers", () => {
    const menus: DataTableFeature = {
      id: "menus",
      requires: [],
      tableFeatures: {},
      slots: { headerEnd: (header) => <span>{`menu ${header.id}`}</span>, headerAttributes: () => ({}) },
    };
    render(<ServedDataTable rows={items} columns={columns} getRowId={idOf} aria-label="Items" features={[menus]} />);
    expect(screen.getAllByText(/^menu /u)).toHaveLength(3);
    const price = screen.getByRole("columnheader", { name: /^Price, in ringgit/u });
    expect(price).toHaveAttribute("aria-colindex", "2");
    expect(screen.getByRole("columnheader", { name: /^Money/u })).toHaveAttribute("scope", "colgroup");
  });
});

type Answer = GridResult<GridPage<Item>, GridLoadError>;

describe("DataTable with a read port and sorting", () => {
  it("sends each sorted column's null order, and counts rows from the first on a cursor page", async () => {
    const queries: GridQuery[] = [];
    let answer: (result: Answer) => void = (): void => undefined;
    const port: GridQueryPort<Item> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: (query) => {
        queries.push(query);
        return new Promise<Answer>((resolve) => {
          answer = resolve;
        });
      },
    };
    const sorting: DataTableFeature = { id: "sorting", requires: [], tableFeatures: { rowSortingFeature } };
    render(
      <DataTable
        source={port}
        columns={[{ accessorKey: "name", header: "Name", meta: { nulls: "first" } }, ...columns.slice(1)]}
        getRowId={idOf}
        aria-label="Items"
        features={[sorting]}
        initialState={{
          sorting: [
            { id: "name", desc: false },
            { id: "price", desc: true },
          ],
          pagination: { kind: "cursor", cursor: null, pageSize: 2 },
        }}
      />,
    );
    expect(queries.at(0)?.sorting).toEqual([
      { field: "name", direction: "asc", nulls: "first" },
      { field: "price", direction: "desc", nulls: "last" },
    ]);
    await act(async () => {
      answer(gridOk({ rows: items.slice(1), total: null, nextCursor: "2" }));
      await Promise.resolve();
    });
    expect(screen.getAllByRole("row").at(2)).toHaveAttribute("aria-rowindex", "3");
  });
});

describe("the cell classes", () => {
  it("align and pad by density", () => {
    expect(alignClassOf(undefined)).toBe("text-start");
    expect(alignClassOf("center")).toBe("text-center");
    expect(densityCellClassOf("compact")).toBe("px-2 py-1");
    expect(densityHeadClassOf("spacious")).toBe("h-12");
  });
});

/** Renders the head and the body alone, with a window of rows and columns. */
function WindowedParts({ measure }: { readonly measure: (node: HTMLTableSectionElement | null) => void }): React.JSX.Element {
  const grid = useGrid<Item>({
    data: items,
    columns: [
      { accessorKey: "name", header: "Name" },
      { accessorKey: "price", header: "Price" },
    ],
    getRowId: idOf,
    features: [{ id: "expanding", requires: [], tableFeatures: { rowExpandingFeature } }],
    warnings: createMemoryGridWarnings(),
  });
  const runtime: GridRuntime = {
    id: "g",
    state: grid.state,
    update: grid.update,
    features: grid.features,
    config: grid.config,
    events: grid.events,
    warnings: createMemoryGridWarnings(),
    labels: {
      empty: "",
      noResults: "",
      loading: "",
      refreshing: "",
      stale: "",
      error: "Broken",
      retry: "Retry",
      columnMenu: (column: string): string => column,
    },
    data: { kind: "local", error: null, total: 3, stale: false, server: false, nextCursor: null, retry: (): void => undefined },
    selection: grid.selection,
    queryKey: "",
    query: { sorting: [], filter: null, search: "", pagination: { kind: "offset", pageIndex: 0, pageSize: 10 }, grouping: [] },
    announce: (): void => undefined,
    reveal: (): void => undefined,
  };
  const view: GridView<Item> = { table: grid.table, runtime };
  const rows = grid.table.getRowModel().rows;
  const columnWindow: DataTableColumnWindow<Item> = {
    cells: (row) => ({ start: [], center: row.getAllCells().slice(1), end: [] }),
    headers: (depth) => ({
      start: [],
      center: (grid.table.getHeaderGroups().at(depth)?.headers ?? []).slice(1).map((header) => ({ header, colSpan: 1 })),
      end: [],
    }),
    before: 120,
    after: 30,
  };
  return (
    <table aria-label="Windowed">
      <DataTableHead
        view={view}
        slots={[]}
        edges={null}
        columnIndex={new Map([["price", 2]])}
        sticky={false}
        columnWindow={columnWindow}
      />
      <DataTableBody
        view={view}
        slots={[]}
        edges={null}
        columnIndex={new Map([["price", 2]])}
        headerRowCount={1}
        offset={0}
        emptyMessage="none"
        rowWindow={{
          rows: rows.slice(1, 2).map((row: Row<GridTableFeatures, Item>) => ({ row, index: 1 })),
          before: 40,
          after: 40,
          measure,
        }}
        columnWindow={columnWindow}
      />
    </table>
  );
}

describe("the head and body windows", () => {
  it("mount only the window's rows and cells between spacers, at their true indices", () => {
    const measure = vi.fn();
    const { container } = render(<WindowedParts measure={measure} />);
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["Price"]);
    expect(container.querySelectorAll('[data-slot="data-table-spacer"]')).toHaveLength(6);
    const row = container.querySelector('[data-row-id="b"]');
    expect(row).toHaveAttribute("aria-rowindex", "3");
    expect(row?.querySelectorAll("td")).toHaveLength(3);
    expect(measure).toHaveBeenCalled();
  });
});

describe("the rows drawn below rows", () => {
  it("move a row's index past the ones above it, and leave a row the count does not know where it is", () => {
    const below = { before: new Map([["b", 2]]), count: 2 };
    expect(shiftedRowIndex(below, "b", 4)).toBe(6);
    expect(shiftedRowIndex(below, "z", 4)).toBe(4);
  });
});
