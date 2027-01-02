import type { GridPage, GridQuery } from "@repo/contracts";
import { gridOk, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { DropdownMenuItem } from "@repo/ui/components/dropdown-menu";
import { columnSizingFeature } from "@tanstack/react-table";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../test/axe";
import { ServedDataTable } from "../../../../test/served-data-table";

interface Item {
  readonly id: string;
  readonly name: string;
  readonly price: number;
}

const items: readonly Item[] = [
  { id: "a", name: "Apple", price: 3 },
  { id: "b", name: "Bread", price: 5 },
];
const columns: readonly DataTableColumnDef<Item>[] = [
  { accessorKey: "name", header: "Name", size: 180 },
  { id: "money", header: "Money", columns: [{ accessorKey: "price", header: "Price", size: 90 }] },
];
/** An item's id. */
const idOf = (item: Item): string => item.id;

describe("DataTable extension points", () => {
  it("gathers every feature's column commands in one labelled header menu, and shows none without commands", async () => {
    const user = userEvent.setup();
    const hide = vi.fn();
    const hiding: DataTableFeature = {
      id: "hiding",
      requires: [],
      tableFeatures: {},
      slots: {
        headerMenuItems: (header) =>
          header.column.id === "price" ? null : <DropdownMenuItem onClick={() => hide(header.column.id)}>Hide</DropdownMenuItem>,
      },
    };
    const pinning: DataTableFeature = {
      id: "pinning",
      requires: [],
      tableFeatures: {},
      slots: { headerMenuItems: (header) => (header.column.id === "name" ? <DropdownMenuItem>Pin</DropdownMenuItem> : false) },
    };
    const { container } = render(
      <ServedDataTable rows={items} columns={columns} getRowId={idOf} aria-label="Items" features={[hiding, pinning]} />,
    );
    expect(screen.queryByRole("button", { name: "Options for Price" })).toBeNull();
    expect(within(screen.getByRole("columnheader", { name: /^Money/u })).getByRole("button")).toHaveAccessibleName(
      "Options for Money",
    );
    await user.click(screen.getByRole("button", { name: "Options for Name" }));
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Hide", "Pin"]);
    expect(within(menu).getByRole("separator")).toBeInTheDocument();
    await user.click(within(menu).getByRole("menuitem", { name: "Hide" }));
    expect(hide).toHaveBeenCalledWith("name");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("lets a feature wrap everything it renders, so its toolbar, cells and overlay share one context", () => {
    const Shared = React.createContext("none");
    /** Reads the shared value where it is rendered. */
    function Reader({ where }: { readonly where: string }): React.JSX.Element {
      return <span>{`${where}: ${React.useContext(Shared)}`}</span>;
    }
    const shared: DataTableFeature = {
      id: "shared",
      requires: [],
      tableFeatures: {},
      slots: {
        wrapRoot: (children) => <Shared.Provider value="shared">{children}</Shared.Provider>,
        toolbarStart: () => <Reader where="toolbar" />,
        overlay: () => <Reader where="overlay" />,
      },
    };
    const reading: readonly DataTableColumnDef<Item>[] = [{ id: "cell", header: "Cell", cell: () => <Reader where="cell" /> }];
    render(<ServedDataTable rows={items} columns={reading} getRowId={idOf} aria-label="Items" features={[shared]} />);
    expect(screen.getByText("toolbar: shared")).toBeInTheDocument();
    expect(screen.getByText("overlay: shared")).toBeInTheDocument();
    expect(screen.getAllByText("cell: shared")).toHaveLength(2);
  });

  it("fixes each column at its size when a feature sizes columns, a group header spanning its columns", () => {
    const sizing: DataTableFeature = { id: "columnSizing", requires: [], tableFeatures: { columnSizingFeature } };
    render(<ServedDataTable rows={items} columns={columns} getRowId={idOf} aria-label="Items" features={[sizing]} />);
    const table = screen.getByRole("table");
    expect(table).toHaveStyle({ width: "270px", tableLayout: "fixed" });
    expect(table).toHaveClass("min-w-full");
    expect(screen.getByRole("columnheader", { name: "Name" })).toHaveStyle({ width: "180px" });
    expect(screen.getByRole("columnheader", { name: "Money" })).toHaveStyle({ width: "90px" });
    expect(screen.getByRole("cell", { name: "Bread" })).toHaveStyle({ width: "180px" });
  });

  it("lets features change the columns from the collapsed groups, wrap each row, and style it", () => {
    const collapsing: DataTableFeature = {
      id: "collapsing",
      requires: [],
      tableFeatures: {},
      transformColumns: (all, collapsed) => (collapsed.includes("money") ? all.slice(0, 1) : all),
    };
    const wrapping: DataTableFeature = {
      id: "wrapping",
      requires: [],
      tableFeatures: {},
      slots: {
        wrapRow: (element, row) => (
          <RowMark key={row.id} id={row.id}>
            {element}
          </RowMark>
        ),
        rowAttributes: () => ({ style: { opacity: 0.5 } }),
      },
    };
    const { rerender } = render(
      <ServedDataTable rows={items} columns={columns} getRowId={idOf} aria-label="Items" features={[collapsing, wrapping]} />,
    );
    expect(screen.getByRole("columnheader", { name: "Price" })).toBeInTheDocument();
    const row = screen.getAllByRole("row").find((element) => element.getAttribute("data-row-id") === "a");
    expect(wrapped).toContain("a");
    expect(row).toHaveStyle({ opacity: "0.5" });
    rerender(
      <ServedDataTable
        rows={items}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        features={[collapsing, wrapping]}
        collapsedColumnGroups={["money"]}
      />,
    );
    expect(screen.queryByRole("columnheader", { name: "Price" })).toBeNull();
  });

  it("appends the next cursor page when the infinite-scroll feature is on", async () => {
    type Answer = GridResult<GridPage<Item>, GridLoadError>;
    const answers: ((result: Answer) => void)[] = [];
    const queries: GridQuery[] = [];
    const port: GridQueryPort<Item> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: (query) => {
        queries.push(query);
        return new Promise<Answer>((resolve) => void answers.push(resolve));
      },
    };
    const more: DataTableFeature = {
      id: "infiniteScroll",
      requires: [],
      tableFeatures: {},
      slots: {
        footer: (view) => (
          <button
            type="button"
            onClick={() =>
              view.runtime.update("pagination", { kind: "cursor", cursor: view.runtime.data.nextCursor, pageSize: 1 }, "user")
            }
          >
            more
          </button>
        ),
      },
    };
    render(
      <DataTable
        source={port}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        features={[more]}
        initialState={{ pagination: { kind: "cursor", cursor: null, pageSize: 1 } }}
      />,
    );
    await act(async () => {
      answers.at(0)?.(gridOk({ rows: items.slice(0, 1), total: 2, nextCursor: "2" }));
      await Promise.resolve();
    });
    act(() => screen.getByRole("button", { name: "more" }).click());
    await act(async () => {
      answers.at(1)?.(gridOk({ rows: items.slice(1), total: 2, nextCursor: null }));
      await Promise.resolve();
    });
    expect(queries.at(1)?.pagination).toEqual({ kind: "cursor", cursor: "2", pageSize: 1 });
    expect(screen.getAllByRole("row").filter((row) => row.getAttribute("data-row-id") !== null)).toHaveLength(2);
  });
});

const wrapped: string[] = [];

/** Notes the row it wraps and renders that row's element, as a sortable item or a menu trigger would. */
function RowMark({ id, children }: { readonly id: string; readonly children: React.ReactElement }): React.ReactElement {
  wrapped.push(id);
  return children;
}
