import type { GridPage, GridQuery } from "@repo/contracts";
import {
  createMemoryGridWarnings,
  gridErr,
  gridOk,
  type GridLoadError,
  type GridQueryPort,
  type GridResult,
} from "@repo/ui-kit-logic";
import { DataTable, keyboardNavigation, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import {
  columnFilteringFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
} from "@tanstack/react-table";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../test/axe";
import { ServedDataTable } from "../../../../test/served-data-table";

interface Todo {
  readonly id: string;
  readonly title: string;
}

const todos: readonly Todo[] = [
  { id: "1", title: "Buy milk" },
  { id: "2", title: "Walk the dog" },
  { id: "3", title: "Read a book" },
];
const columns: readonly DataTableColumnDef<Todo>[] = [{ accessorKey: "title", header: "Title" }];
/** A todo's id. */
const idOf = (todo: Todo): string => todo.id;

/** The ids of the body rows on screen. */
function rowIds(): readonly (string | null)[] {
  return screen
    .getAllByRole("row")
    .map((row) => row.getAttribute("data-row-id"))
    .filter((id) => id !== null);
}

const searchable: DataTableFeature = {
  id: "search",
  requires: [],
  tableFeatures: {
    columnFilteringFeature,
    globalFilteringFeature,
    filteredRowModel: createFilteredRowModel(),
    filterFns: { includesString: filterFn_includesString },
  },
};

describe("DataTable state props", () => {
  it("shows a controlled slice and reports its change with the slice and the source", () => {
    const onGlobalFilterChange = vi.fn();
    const probe: DataTableFeature = {
      id: "probe",
      requires: [],
      tableFeatures: {},
      slots: {
        toolbarStart: (view) => (
          <button type="button" onClick={() => view.runtime.update("globalFilter", "dog", "user")}>
            {`search=${view.runtime.state.globalFilter}`}
          </button>
        ),
      },
    };
    render(
      <ServedDataTable
        rows={todos}
        columns={columns}
        getRowId={idOf}
        aria-label="Todos"
        features={[searchable, probe]}
        globalFilter="milk"
        onGlobalFilterChange={onGlobalFilterChange}
      />,
    );
    expect(rowIds()).toEqual(["1"]);
    act(() => screen.getByRole("button", { name: "search=milk" }).click());
    expect(onGlobalFilterChange).toHaveBeenCalledWith("dog", { slice: "globalFilter", source: "user" });
    expect(rowIds()).toEqual(["1"]);
  });

  it("takes every slice pair, the whole state, and the initial state", () => {
    const onStateChange = vi.fn();
    const onDensityChange = vi.fn();
    const probe: DataTableFeature = {
      id: "probe",
      requires: [],
      tableFeatures: {},
      slots: {
        toolbarEnd: (view) => (
          <button type="button" onClick={() => view.runtime.update("density", "compact", "api")}>
            {view.runtime.state.density}
          </button>
        ),
      },
    };
    render(
      <ServedDataTable
        rows={todos}
        columns={columns}
        getRowId={idOf}
        aria-label="Todos"
        features={[probe]}
        sorting={[]}
        onSortingChange={vi.fn()}
        columnFilters={[]}
        onColumnFiltersChange={vi.fn()}
        onGlobalFilterChange={vi.fn()}
        pagination={{ kind: "offset", pageIndex: 0, pageSize: 10 }}
        onPaginationChange={vi.fn()}
        columnVisibility={{}}
        onColumnVisibilityChange={vi.fn()}
        columnOrder={[]}
        onColumnOrderChange={vi.fn()}
        columnSizing={{}}
        onColumnSizingChange={vi.fn()}
        columnPinning={{ start: [], end: [] }}
        onColumnPinningChange={vi.fn()}
        rowPinning={{ top: [], bottom: [] }}
        onRowPinningChange={vi.fn()}
        expanded={{}}
        onExpandedChange={vi.fn()}
        rowSelection={{ kind: "explicit", queryKey: "", ids: new Set([]) }}
        onRowSelectionChange={vi.fn()}
        onDensityChange={onDensityChange}
        collapsedColumnGroups={[]}
        onCollapsedColumnGroupsChange={vi.fn()}
        state={{ density: "spacious" }}
        onStateChange={onStateChange}
        initialState={{ density: "compact" }}
      />,
    );
    const button = screen.getByRole("button", { name: "spacious" });
    act(() => button.click());
    expect(onDensityChange).toHaveBeenCalledWith("compact", { slice: "density", source: "api" });
    expect(onStateChange).toHaveBeenCalledWith(expect.objectContaining({ density: "compact" }), {
      slice: "density",
      source: "api",
    });
    expect(screen.getByRole("button", { name: "spacious" })).toBeInTheDocument();
  });
});

describe("DataTable slots", () => {
  it("renders each feature's parts in their places, and wraps the table", () => {
    const parts: DataTableFeature = {
      id: "parts",
      requires: [],
      tableFeatures: {},
      slots: {
        toolbarStart: () => <span>start</span>,
        toolbarEnd: () => <span>end</span>,
        aboveTable: () => <span>above</span>,
        footer: () => <span>footer</span>,
        overlay: () => <span>overlay</span>,
        wrapTable: (children) => <section aria-label="wrapped">{children}</section>,
        headerEnd: (header) => <span>{`menu ${header.column.id}`}</span>,
        headerAttributes: () => ({ ariaSort: "ascending", className: "from-slot" }),
        wrapHeaderLabel: (label) => <strong>{label}</strong>,
        rowAttributes: (row) => ({ className: "row-slot", data: { status: row.id === "1" ? "draft" : "saved" } }),
        afterRow: (row) => (row.id === "2" ? <p>{`details of ${row.id}`}</p> : null),
      },
    };
    const empty: DataTableFeature = {
      id: "empty",
      requires: [],
      tableFeatures: {},
      slots: { headerAttributes: () => ({ ariaSort: "descending" }), rowAttributes: () => ({}) },
    };
    render(<ServedDataTable rows={todos} columns={columns} getRowId={idOf} aria-label="Todos" features={[parts, empty]} />);
    for (const text of ["start", "end", "above", "footer", "overlay", "menu title", "details of 2"]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    // The start controls keep a readable row of their own before the end controls share it; the end ones sit at the end.
    expect(screen.getByText("start").parentElement).toHaveAttribute("data-slot", "data-table-toolbar-start");
    expect(screen.getByText("start").parentElement).toHaveClass("min-w-[min(100%,36rem)]", "flex-1");
    expect(screen.getByText("end").parentElement).toHaveAttribute("data-slot", "data-table-toolbar-end");
    expect(screen.getByText("end").parentElement).toHaveClass("ms-auto");
    const header = screen.getByRole("columnheader", { name: /Title/u });
    expect(header).toHaveAttribute("aria-sort", "ascending");
    expect(header).toHaveClass("from-slot");
    expect(within(header).getByText("Title").tagName).toBe("STRONG");
    expect(within(screen.getByRole("region", { name: "wrapped" })).getByRole("table")).toBeInTheDocument();
    const first = screen.getAllByRole("row").find((row) => row.getAttribute("data-row-id") === "1");
    expect(first).toHaveAttribute("data-status", "draft");
    expect(first).toHaveClass("row-slot");
    expect(screen.getByText("details of 2").closest("tr")).toHaveAttribute("data-detail-for", "2");
  });

  it("announces through a polite live region, again when the message repeats", async () => {
    const speaker: DataTableFeature = {
      id: "speaker",
      requires: [],
      tableFeatures: {},
      slots: {
        toolbarStart: (view) => (
          <button type="button" onClick={() => view.runtime.announce("Sorted by title")}>
            speak
          </button>
        ),
      },
    };
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable rows={todos} columns={columns} getRowId={idOf} aria-label="Todos" features={[speaker]} />,
    );
    await user.click(screen.getByRole("button", { name: "speak" }));
    const region = container.querySelector('[data-slot="data-table-announcer"]');
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toHaveTextContent("Sorted by title");
    await user.click(screen.getByRole("button", { name: "speak" }));
    expect(region).toHaveTextContent("Sorted by title");
  });
});

describe("DataTable layout and copy", () => {
  it("shows the empty message with neither rows nor a source, and a local table's retry does nothing", () => {
    const retry: DataTableFeature = {
      id: "retry",
      requires: [],
      tableFeatures: {},
      slots: {
        footer: (view) => (
          <button type="button" onClick={view.runtime.data.retry}>
            retry
          </button>
        ),
      },
    };
    render(<DataTable columns={columns} getRowId={idOf} aria-label="Todos" features={[retry]} />);
    act(() => screen.getByRole("button", { name: "retry" }).click());
    expect(screen.getByRole("cell", { name: "No rows" })).toBeInTheDocument();
  });

  it("scrolls in a box with a sticky header when given a height, and counts rows and columns", () => {
    const { container } = render(
      <ServedDataTable rows={todos} columns={columns} getRowId={idOf} caption="Todos" maxHeight={200} className="custom" />,
    );
    const table = screen.getByRole("table", { name: "Todos" });
    expect(table).toHaveAttribute("aria-rowcount", "4");
    expect(table).toHaveAttribute("aria-colcount", "1");
    expect(table).toHaveClass("custom");
    expect(container.querySelector('[data-slot="data-table-viewport"]')).toHaveStyle({ maxHeight: "200px" });
    expect(container.querySelector('[data-slot="data-table-header"]')).toHaveClass("sticky");
    expect(screen.getAllByRole("row").map((row) => row.getAttribute("aria-rowindex"))).toEqual(["1", "2", "3", "4"]);
  });

  it("makes a bounded scroll box a tab stop, so the keyboard can scroll a table with no control in it", async () => {
    const { container, rerender } = render(
      <ServedDataTable rows={todos} columns={columns} getRowId={idOf} aria-label="Todos" maxHeight={200} />,
    );
    const viewport = container.querySelector('[data-slot="data-table-viewport"]');
    expect(viewport).toHaveAttribute("tabindex", "0");
    expect(await accessibilityViolations(container)).toEqual([]);
    rerender(<ServedDataTable rows={todos} columns={columns} getRowId={idOf} aria-label="Todos" />);
    expect(container.querySelector('[data-slot="data-table-viewport"]')).not.toHaveAttribute("tabindex");
    rerender(
      <ServedDataTable
        rows={todos}
        columns={columns}
        getRowId={idOf}
        aria-label="Todos"
        maxHeight={200}
        features={[keyboardNavigation()]}
      />,
    );
    expect(container.querySelector('[data-slot="data-table-viewport"]')).not.toHaveAttribute("tabindex");
  });

  it("says 'no rows match' when the search hides every row, and takes other copy", () => {
    const { rerender } = render(
      <ServedDataTable
        rows={todos}
        columns={columns}
        getRowId={idOf}
        aria-label="Todos"
        features={[searchable]}
        globalFilter="zzz"
      />,
    );
    expect(screen.getByRole("cell", { name: "No rows match" })).toBeInTheDocument();
    rerender(
      <ServedDataTable
        rows={todos}
        columns={columns}
        getRowId={idOf}
        aria-label="Todos"
        features={[searchable]}
        globalFilter="zzz"
        labels={{ noResults: "Rien" }}
      />,
    );
    expect(screen.getByRole("cell", { name: "Rien" })).toBeInTheDocument();
  });
});

type Answer = GridResult<GridPage<Todo>, GridLoadError>;

/** A read port whose loads the test answers. */
function manualPort(): GridQueryPort<Todo> & {
  readonly calls: { readonly query: GridQuery; answer(result: Answer): Promise<void> }[];
} {
  const calls: { readonly query: GridQuery; answer(result: Answer): Promise<void> }[] = [];
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    calls,
    load: (query) =>
      new Promise<Answer>((resolve) => {
        calls.push({
          query,
          answer: async (result: Answer): Promise<void> => {
            await act(async () => {
              resolve(result);
              await Promise.resolve();
            });
          },
        });
      }),
  };
}

/** The element of a `data-slot`. */
function slotOf(slot: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
  if (element === null) throw new Error(`no ${slot}`);
  return element;
}

const serverPaging: DataTableFeature = {
  id: "pagination",
  requires: [],
  tableFeatures: { rowPaginationFeature, paginatedRowModel: createPaginatedRowModel() },
};

describe("DataTable with a read port", () => {
  it("loads with the resolved state, shows the page, and counts the server's total", async () => {
    const port = manualPort();
    render(
      <DataTable
        source={port}
        columns={columns}
        getRowId={idOf}
        aria-label="Todos"
        features={[serverPaging]}
        initialState={{ pagination: { kind: "offset", pageIndex: 2, pageSize: 1 } }}
      />,
    );
    expect(slotOf("data-table-loading")).toHaveTextContent("Loading rows");
    expect(slotOf("data-table-loading")).toHaveClass("sr-only");
    // A page of one row loads as one row of bones, one bone per column, hidden from assistive technology.
    const bones = document.querySelectorAll('[data-slot="data-table-loading-row"]');
    expect(bones).toHaveLength(1);
    expect(bones.item(0).querySelectorAll('[data-slot="skeleton"][aria-hidden="true"]')).toHaveLength(columns.length);
    await waitFor(() => expect(slotOf("data-table-announcer")).toHaveTextContent("Loading rows"));
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
    expect(port.calls).toHaveLength(1);
    expect(port.calls.at(0)?.query.pagination).toEqual({ kind: "offset", pageIndex: 2, pageSize: 1 });
    await port.calls.at(0)?.answer(gridOk({ rows: [{ id: "3", title: "Read a book" }], total: 3, nextCursor: null }));
    expect(rowIds()).toEqual(["3"]);
    await waitFor(() => expect(slotOf("data-table-announcer")).toHaveTextContent(""));
    const table = screen.getByRole("table");
    expect(table).toHaveAttribute("aria-rowcount", "4");
    expect(screen.getAllByRole("row").at(1)).toHaveAttribute("aria-rowindex", "4");
  });

  it("says when it refreshes and when the rows shown are stale, and counts -1 rows when the server does not count", async () => {
    const port = manualPort();
    const pager: DataTableFeature = {
      id: "pager",
      requires: [],
      tableFeatures: {},
      slots: {
        footer: (view) => (
          <button type="button" onClick={() => view.runtime.update("globalFilter", "milk", "user")}>
            narrow
          </button>
        ),
      },
    };
    render(<DataTable source={port} columns={columns} getRowId={idOf} aria-label="Todos" features={[pager]} />);
    await port.calls.at(0)?.answer(gridOk({ rows: todos, total: null, nextCursor: null }));
    expect(screen.getByRole("table")).toHaveAttribute("aria-rowcount", "-1");
    act(() => screen.getByRole("button", { name: "narrow" }).click());
    expect(slotOf("data-table-refreshing")).toHaveTextContent("Showing earlier results while the new ones load");
    // Said, not shown; a line along the top and the dimmed rows show it, and nothing above the table moves.
    expect(slotOf("data-table-refreshing")).toHaveClass("sr-only");
    expect(slotOf("data-table-refresh-line")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("table")).toHaveAttribute("data-refreshing", "true");
    expect(slotOf("data-table-announcer")).toHaveTextContent("");
    await port.calls.at(1)?.answer(gridOk({ rows: [], total: 0, nextCursor: null }));
    expect(screen.getByRole("cell", { name: "No rows match" })).toBeInTheDocument();
    expect(document.querySelector('[data-slot="data-table-refresh-line"]')).toBeNull();
    expect(screen.getByRole("table")).not.toHaveAttribute("data-refreshing");
  });

  it("shows a failed first load with a retry, and a failed refresh above the rows it keeps", async () => {
    const port = manualPort();
    const user = userEvent.setup();
    render(<DataTable source={port} columns={columns} getRowId={idOf} aria-label="Todos" />);
    await port.calls.at(0)?.answer(gridErr({ code: "unavailable", message: "Server down" }));
    expect(slotOf("data-table-error")).toHaveTextContent("Server down");
    await waitFor(() => expect(slotOf("data-table-announcer")).toHaveTextContent("Server down"));
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(slotOf("data-table-refreshing")).toHaveTextContent("Updating rows");
    await port.calls.at(1)?.answer(gridOk({ rows: todos, total: 3, nextCursor: null }));
    expect(rowIds()).toEqual(["1", "2", "3"]);
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("says each state of its rows once, in its one polite region, and nothing else is live", async () => {
    const port = manualPort();
    const user = userEvent.setup();
    const { container } = render(<DataTable source={port} columns={columns} getRowId={idOf} aria-label="Todos" />);
    const region = slotOf("data-table-announcer");
    const said: string[] = [];
    const observer = new MutationObserver((): void => {
      if (region.textContent !== "") said.push(region.textContent);
    });
    observer.observe(region, { childList: true, characterData: true, subtree: true });
    await waitFor(() => expect(region).toHaveTextContent("Loading rows"));
    await port.calls.at(0)?.answer(gridErr({ code: "unavailable", message: "Server down" }));
    await waitFor(() => expect(region).toHaveTextContent("Server down"));
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await port.calls.at(1)?.answer(gridOk({ rows: [], total: 0, nextCursor: null }));
    await waitFor(() => expect(region).toHaveTextContent("No rows"));
    observer.disconnect();
    expect(said).toEqual(["Loading rows", "Server down", "No rows"]);
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(container.querySelectorAll('[aria-live], [role="status"], [role="alert"]')).toHaveLength(1);
  });

  it("keeps the rows of a failed refresh and offers to try again", async () => {
    const port = manualPort();
    const retrying: DataTableFeature = {
      id: "retrying",
      requires: [],
      tableFeatures: {},
      slots: {
        footer: (view) => (
          <button type="button" onClick={view.runtime.data.retry}>
            reload
          </button>
        ),
      },
    };
    const user = userEvent.setup();
    render(<DataTable source={port} columns={columns} getRowId={idOf} aria-label="Todos" features={[retrying]} />);
    await port.calls.at(0)?.answer(gridOk({ rows: todos, total: 3, nextCursor: null }));
    await user.click(screen.getByRole("button", { name: "reload" }));
    await port.calls.at(1)?.answer(gridErr({ code: "unavailable", message: "" }));
    expect(slotOf("data-table-error")).toHaveTextContent("The rows could not be loaded");
    expect(rowIds()).toEqual(["1", "2", "3"]);
    await user.click(within(slotOf("data-table-error")).getByRole("button", { name: "Try again" }));
    expect(port.calls).toHaveLength(3);
  });
});

describe("DataTable selection and the query", () => {
  it("resets the selection when the search changes, and updates an all-matching total", () => {
    const onRowSelectionChange = vi.fn();
    const selecting: DataTableFeature = {
      id: "rowSelection",
      requires: [],
      tableFeatures: { rowSelectionFeature },
      slots: {
        toolbarStart: (view) => (
          <>
            <button
              type="button"
              onClick={() => view.runtime.update("rowSelection", { kind: "explicit", queryKey: "", ids: new Set(["1"]) }, "user")}
            >
              pick
            </button>
            <button
              type="button"
              onClick={() =>
                view.runtime.update(
                  "rowSelection",
                  { kind: "all-matching", queryKey: view.runtime.queryKey, excluded: new Set([]), total: 99 },
                  "user",
                )
              }
            >
              all
            </button>
            <button type="button" onClick={() => view.runtime.update("globalFilter", "o", "user")}>
              narrow
            </button>
          </>
        ),
      },
    };
    render(
      <ServedDataTable
        rows={todos}
        columns={columns}
        getRowId={idOf}
        aria-label="Todos"
        features={[searchable, selecting]}
        onRowSelectionChange={onRowSelectionChange}
      />,
    );
    act(() => screen.getByRole("button", { name: "pick" }).click());
    expect(screen.getAllByRole("row").at(1)).toHaveAttribute("data-state", "selected");
    act(() => screen.getByRole("button", { name: "narrow" }).click());
    expect(onRowSelectionChange).toHaveBeenLastCalledWith(
      { kind: "explicit", queryKey: "", ids: new Set([]) },
      { slice: "rowSelection", source: "reset" },
    );
    act(() => screen.getByRole("button", { name: "all" }).click());
    expect(onRowSelectionChange).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "all-matching", total: 2 }), {
      slice: "rowSelection",
      source: "reset",
    });
  });

  it("warns once about a filter the server cannot take", async () => {
    const port = manualPort();
    const warnings = createMemoryGridWarnings();
    const { rerender } = render(
      <DataTable
        source={port}
        columns={columns}
        getRowId={idOf}
        aria-label="Todos"
        warnings={warnings}
        columnFilters={[{ id: "title", value: { odd: true } }]}
      />,
    );
    rerender(
      <DataTable
        source={port}
        columns={columns}
        getRowId={idOf}
        aria-label="Todos"
        warnings={warnings}
        columnFilters={[{ id: "title", value: { odd: true } }]}
      />,
    );
    await port.calls.at(0)?.answer(gridOk({ rows: [], total: 0, nextCursor: null }));
    expect(warnings.list().map((warning) => warning.code)).toEqual(["filter-without-column"]);
  });
});
