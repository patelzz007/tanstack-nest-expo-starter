import { createMemoryGridWarnings, type GridCoreEvent } from "@repo/ui-kit-logic";
import {
  columnFilteringFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  filterFn_equals,
  filterFn_includesString,
  globalFilteringFeature,
  rowExpandingFeature,
  rowPaginationFeature,
  rowPinningFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_basic,
} from "@tanstack/react-table";
import { act, renderHook } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { gridVisibleCells, gridVisibleLeafColumns, hasTableFeature } from "../grid-columns";
import {
  collectGridSlots,
  composeGridTableFeatures,
  type GridFeature,
  gridFeatureSignature,
  type GridInitialStateContext,
} from "../grid-feature";
import { createInitialGridState, type GridState } from "../grid-state";
import { firstPageAfter, type GridColumnDef, type UseGridOptions, useGrid, visibleByAccess } from "../use-grid";

interface Todo {
  readonly id: string;
  readonly title: string;
}

const data: readonly Todo[] = [
  { id: "1", title: "Buy milk" },
  { id: "2", title: "Walk the dog" },
];
const columns: readonly GridColumnDef<Todo>[] = [{ accessorKey: "title", header: "Title", meta: { label: "Title" } }];

/** Renders `useGrid` over the todos with `features`. */
function renderGrid(features: readonly GridFeature[], overrides: Partial<UseGridOptions<Todo>> = {}) {
  const warnings = createMemoryGridWarnings();
  const rendered = renderHook(() =>
    useGrid<Todo>({ data, columns, getRowId: (todo: Todo): string => todo.id, features, warnings, ...overrides }),
  );
  return { ...rendered, warnings };
}

const sorting: GridFeature = { id: "sorting", requires: [], tableFeatures: { rowSortingFeature } };

describe("useGrid", () => {
  it("builds a table with no optional TanStack feature when the list is empty", () => {
    const { result, warnings } = renderGrid([]);
    const { table } = result.current;
    expect(Object.keys(table.options.features).includes("rowSortingFeature")).toBe(false);
    expect(table.getRowModel().rows.map((row) => row.id)).toEqual(["1", "2"]);
    expect(table.getAllLeafColumns().map((column) => column.columnDef.meta?.label)).toEqual(["Title"]);
    expect(result.current.features.list()).toEqual([]);
    expect(warnings.list()).toEqual([]);
  });

  it("starts from the features' initial slices, later features first, and the consumer's over both", () => {
    const dense: GridFeature = {
      id: "dense",
      requires: [],
      tableFeatures: {},
      initialState: { density: "compact", globalFilter: "a" },
    };
    const roomy: GridFeature = { id: "roomy", requires: [], tableFeatures: {}, initialState: { density: "spacious" } };
    expect(renderGrid([dense, roomy]).result.current.state).toMatchObject({ density: "spacious", globalFilter: "a" });
    const chosen = renderGrid([dense], { initialState: { density: "default" } }).result.current.state;
    expect(chosen).toMatchObject({ density: "default", globalFilter: "a" });
  });

  it("lets a feature read outside state over every initial slice, with the columns and the configuration, once", () => {
    const read = vi.fn((context: GridInitialStateContext): Partial<GridState> => ({
      globalFilter: `${context.base.globalFilter}:${context.columns.map((column) => column.id).join(",")}`,
    }));
    const outside: GridFeature = {
      id: "outside",
      requires: [],
      tableFeatures: {},
      initialStateOf: read,
      config: { __grid: true },
    };
    const later: GridFeature = {
      id: "later",
      requires: [],
      tableFeatures: {},
      initialStateOf: (): Partial<GridState> => ({ density: "compact" }),
    };
    const { result, rerender } = renderGrid([outside, later], { initialState: { globalFilter: "a" } });
    rerender();
    expect(result.current.state).toMatchObject({ globalFilter: "a:title", density: "compact" });
    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.calls.at(0)?.at(0)?.config).toMatchObject({ __grid: true });
  });

  it("registers an active feature's TanStack parts", () => {
    const { result } = renderGrid([sorting]);
    expect(Object.keys(result.current.table.options.features).includes("rowSortingFeature")).toBe(true);
    expect(result.current.features.has("sorting")).toBe(true);
  });

  it("merges the active features' configuration, and leaves out a feature that is off", () => {
    const configured: GridFeature = { id: "configured", requires: [], tableFeatures: {}, config: { __grid: true } };
    const stranded: GridFeature = { id: "stranded", requires: ["missing"], tableFeatures: {}, config: { __grid: true } };
    expect(renderGrid([configured]).result.current.config).toEqual({ __grid: true });
    expect(renderGrid([stranded]).result.current.config).toEqual({});
    expect(renderGrid([]).result.current.config).toEqual({});
  });

  it("turns off a feature whose dependency is missing, and warns once", () => {
    const multiSort: GridFeature = { id: "multiSort", requires: ["sorting"], tableFeatures: {} };
    const { result, warnings, rerender } = renderGrid([multiSort]);
    rerender();
    expect(result.current.features.has("multiSort")).toBe(false);
    expect(warnings.list().map((warning) => warning.code)).toEqual(["feature-missing-dependency"]);
  });

  it("sets features up after mount and cleans them up on unmount, with events", () => {
    const log: string[] = [];
    const counted: GridFeature = {
      id: "counted",
      requires: [],
      tableFeatures: {},
      setup: ({ events }): (() => void) => {
        log.push("setup");
        const off = events.on("warning", () => undefined);
        return (): void => {
          off();
          log.push("cleanup");
        };
      },
    };
    const plain: GridFeature = { id: "plain", requires: [], tableFeatures: {} };
    const seen: GridCoreEvent["type"][] = [];
    const { result, unmount } = renderGrid([counted, plain]);
    const { events } = result.current;
    events.on("feature-cleanup", (event) => seen.push(event.type));
    expect(log).toEqual(["setup"]);
    unmount();
    expect(log).toEqual(["setup", "cleanup"]);
    expect(seen).toEqual(["feature-cleanup", "feature-cleanup"]);
    expect(events.listenerCount()).toBe(1);
  });

  it("throws when two rows share an id", () => {
    vi.spyOn(console, "error").mockImplementation((): void => undefined);
    expect(() => renderGrid([], { getRowId: (): string => "same" })).toThrow('Two rows have the id "same".');
  });

  it("throws when two columns share an id", () => {
    vi.spyOn(console, "error").mockImplementation((): void => undefined);
    const twice: readonly GridColumnDef<Todo>[] = [
      { accessorKey: "title", header: "Title" },
      { accessorKey: "title", header: "Again" },
    ];
    expect(() => renderGrid([], { columns: twice })).toThrow('Two columns have the id "title".');
  });
});

describe("firstPageAfter", () => {
  /** The introspection of a grid with `ids` active. */
  const featuresOf = (ids: readonly string[]) => ({ has: (id: string) => ids.includes(id), list: () => ids, disabled: () => [] });
  const onPage3 = createInitialGridState({ pagination: { kind: "offset", pageIndex: 3, pageSize: 10 } });

  it("opens the first page when a paged grid's order, filters or search change", () => {
    expect(firstPageAfter(featuresOf(["pagination"]), "sorting", onPage3)).toEqual({
      pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
    });
    const cursor = createInitialGridState({ pagination: { kind: "cursor", cursor: "c2", pageSize: 25 } });
    expect(firstPageAfter(featuresOf(["infiniteScroll"]), "globalFilter", cursor)).toEqual({
      pagination: { kind: "cursor", cursor: null, pageSize: 25 },
    });
  });

  it("leaves the page alone for other slices, on the first page, and in a grid without pages", () => {
    expect(firstPageAfter(featuresOf(["pagination"]), "columnSizing", onPage3)).toEqual({});
    expect(firstPageAfter(featuresOf(["pagination"]), "columnFilters", createInitialGridState())).toEqual({});
    expect(firstPageAfter(featuresOf(["sorting"]), "sorting", onPage3)).toEqual({});
  });
});

describe("composeGridTableFeatures and gridFeatureSignature", () => {
  it("merges the parts and keeps the column metadata helper", () => {
    const composed = composeGridTableFeatures([{ rowSortingFeature }, {}]);
    expect(Object.keys(composed).toSorted()).toEqual(["columnMeta", "rowSortingFeature"]);
  });

  it("merges the function registries by name, so two features' filter functions both stay", () => {
    const own = filterFn_equals;
    const composed = composeGridTableFeatures([
      { filterFns: { includesString: filterFn_includesString } },
      { filterFns: { equals: own }, sortFns: { basic: sortFn_basic } },
      { rowSortingFeature },
    ]);
    expect(Object.keys(composed.filterFns ?? {})).toEqual(["includesString", "equals"]);
    expect(Object.keys(composed.sortFns ?? {})).toEqual(["basic"]);
    expect(composed.aggregationFns).toBeUndefined();
  });

  it("changes exactly when the feature ids change", () => {
    expect(gridFeatureSignature([sorting])).toBe("sorting");
    expect(gridFeatureSignature([])).toBe("");
    expect(gridFeatureSignature([sorting, { ...sorting, id: "paging" }])).toBe("sorting|paging");
  });
});

describe("a grid with features in a component", () => {
  it("renders on the server without running setup", async () => {
    const { renderToString } = await import("react-dom/server");
    const setup = vi.fn((): undefined => undefined);
    const feature: GridFeature = { id: "spy", requires: [], tableFeatures: {}, setup };
    /** A component that renders the grid's row count. */
    function Count(): React.JSX.Element {
      const { table } = useGrid<Todo>({
        data,
        columns,
        getRowId: (todo: Todo): string => todo.id,
        features: [feature],
        warnings: createMemoryGridWarnings(),
      });
      return <output>{table.getRowModel().rows.length}</output>;
    }
    expect(renderToString(<Count />)).toBe("<output>2</output>");
    expect(setup).not.toHaveBeenCalled();
  });
});

describe("useGrid state", () => {
  it("keeps every slice in one store and hands TanStack the resolved values", () => {
    const { result } = renderGrid([sorting]);
    act(() => result.current.table.getColumn("title")?.toggleSorting(true));
    expect(result.current.state.sorting).toEqual([{ id: "title", desc: true }]);
    expect(result.current.table.store.state.sorting).toEqual([{ id: "title", desc: true }]);
  });

  it("reports a controlled slice's change to its pair and keeps showing the controlled value", () => {
    const onChange = vi.fn();
    const { result } = renderGrid([sorting], { slices: { sorting: { value: [], onChange } } });
    act(() => result.current.table.getColumn("title")?.toggleSorting(false));
    expect(onChange).toHaveBeenCalledWith([{ id: "title", desc: false }], { slice: "sorting", source: "user" });
    expect(result.current.state.sorting).toEqual([]);
  });

  it("turns TanStack's page and tick updaters into the grid's pagination and selection", () => {
    const paging: GridFeature = {
      id: "pagination",
      requires: [],
      tableFeatures: { rowPaginationFeature, rowSelectionFeature },
    };
    const { result } = renderGrid([paging], { initialState: { pagination: { kind: "offset", pageIndex: 0, pageSize: 1 } } });
    act(() => result.current.table.setPageIndex(1));
    expect(result.current.state.pagination).toEqual({ kind: "offset", pageIndex: 1, pageSize: 1 });
    act(() => result.current.table.getRow("2").toggleSelected(true));
    expect(result.current.state.rowSelection).toEqual({ kind: "explicit", queryKey: "", ids: new Set(["2"]) });
    expect(result.current.table.getRow("2").getIsSelected()).toBe(true);
    act(() => result.current.table.setRowSelection({}));
    expect(result.current.state.rowSelection).toEqual({ kind: "explicit", queryKey: "", ids: new Set([]) });
  });

  it("forwards the other TanStack slices to the store", () => {
    const all: GridFeature = {
      id: "all",
      requires: [],
      tableFeatures: {
        columnFilteringFeature,
        globalFilteringFeature,
        columnVisibilityFeature,
        columnOrderingFeature,
        columnSizingFeature,
        columnPinningFeature,
        rowPinningFeature,
        rowExpandingFeature,
      },
    };
    const { result } = renderGrid([all]);
    const { table } = result.current;
    act(() => {
      table.setColumnFilters([{ id: "title", value: "milk" }]);
      table.setGlobalFilter("dog");
      table.setColumnVisibility({ title: false });
      table.setColumnOrder(["title"]);
      table.setColumnSizing({ title: 90 });
      table.setColumnPinning({ start: ["title"], end: [] });
      table.setRowPinning({ top: ["1"], bottom: [] });
      table.setExpanded({ 1: true });
    });
    expect(result.current.state).toMatchObject({
      columnFilters: [{ id: "title", value: "milk" }],
      globalFilter: "dog",
      columnVisibility: { title: false },
      columnOrder: ["title"],
      columnSizing: { title: 90 },
      columnPinning: { start: ["title"], end: [] },
      rowPinning: { top: ["1"], bottom: [] },
      expanded: { 1: true },
    });
    expect(gridVisibleLeafColumns(table)).toEqual([]);
    expect(gridVisibleCells(table.getRow("1"))).toEqual([]);
  });

  it("lists every column and cell when no feature hides columns", () => {
    const { result } = renderGrid([]);
    const { table } = result.current;
    expect(hasTableFeature(table, "columnVisibilityFeature")).toBe(false);
    expect(gridVisibleLeafColumns(table).map((column) => column.id)).toEqual(["title"]);
    expect(gridVisibleCells(table.getRow("1")).map((cell) => cell.column.id)).toEqual(["title"]);
  });

  it("lets the server page the rows: manual modes and the server's count", () => {
    const paging: GridFeature = { id: "pagination", requires: [], tableFeatures: { rowPaginationFeature } };
    const { result } = renderGrid([paging], { server: { rowCount: 40 } });
    expect(result.current.table.options.manualPagination).toBe(true);
    expect(result.current.table.getRowCount()).toBe(40);
    const unknown = renderGrid([paging], { server: { rowCount: null } });
    expect(unknown.result.current.table.options.rowCount).toBeUndefined();
  });

  it("takes the whole state and its callback", () => {
    const onStateChange = vi.fn();
    const { result } = renderGrid([sorting], { state: { sorting: [{ id: "title", desc: false }] }, onStateChange });
    expect(result.current.state.sorting).toEqual([{ id: "title", desc: false }]);
    act(() => result.current.table.resetSorting(true));
    expect(onStateChange).toHaveBeenCalledWith(expect.objectContaining({ sorting: [] }), { slice: "sorting", source: "user" });
  });
});

describe("useGrid feature parts", () => {
  it("adds the features' columns around the consumer's, drops hidden ones, and merges options, config and defaults", () => {
    const marker: GridFeature = {
      id: "marker",
      requires: [],
      tableFeatures: { rowSortingFeature },
      tableOptions: { enableMultiSort: false },
      config: {},
      columnDefaults: () => ({ size: 77 }),
      slots: {
        leadingColumns: () => [{ id: "lead", header: "Lead" }],
        trailingColumns: () => [{ id: "trail", header: "Trail" }],
      },
    };
    const secret: readonly GridColumnDef<Todo>[] = [...columns, { id: "secret", header: "Secret", meta: { access: "hidden" } }];
    const { result } = renderGrid([marker, { id: "plain", requires: [], tableFeatures: {} }], { columns: secret });
    const { table, slots } = result.current;
    expect(table.getAllLeafColumns().map((column) => column.id)).toEqual(["lead", "title", "trail"]);
    expect(table.options.enableMultiSort).toBe(false);
    expect(table.getColumn("title")?.columnDef.size).toBe(77);
    expect(slots).toHaveLength(1);
  });

  it("leaves out hidden columns inside groups too, and a group with none left", () => {
    const grouped: readonly GridColumnDef<Todo>[] = [
      {
        id: "money",
        header: "Money",
        columns: [
          { id: "price", header: "Price" },
          { id: "cost", header: "Cost", meta: { access: "hidden" } },
        ],
      },
      { id: "secrets", header: "Secrets", columns: [{ id: "key", header: "Key", meta: { access: "hidden" } }] },
    ];
    const { result } = renderGrid([], { columns: grouped });
    expect(result.current.table.getAllLeafColumns().map((column) => column.id)).toEqual(["price"]);
    expect(
      result.current.table
        .getHeaderGroups()
        .at(0)
        ?.headers.map((header) => header.column.id),
    ).toEqual(["money"]);
  });

  it("stops looking inside groups past the depth limit", () => {
    /** Groups nested `levels` deep around one hidden column. */
    const nest = (levels: number): GridColumnDef<Todo> =>
      levels === 0
        ? { id: "deep", header: "Deep", meta: { access: "hidden" } }
        : { id: `g${String(levels)}`, header: "Group", columns: [nest(levels - 1)] };
    expect(visibleByAccess([nest(9)]).map((column) => column.id)).toEqual(["g9"]);
    expect(visibleByAccess([nest(3)])).toEqual([]);
  });

  it("walks tree rows for their ids, so a tick on a child is kept", () => {
    interface Node {
      readonly id: string;
      readonly children?: readonly Node[];
    }
    const tree: readonly Node[] = [{ id: "p", children: [{ id: "c" }] }];
    const selecting: GridFeature = {
      id: "rowSelection",
      requires: [],
      tableFeatures: { rowSelectionFeature, rowExpandingFeature },
    };
    const { result } = renderHook(() =>
      useGrid<Node>({
        data: tree,
        columns: [{ id: "id", accessorKey: "id" }],
        getRowId: (node: Node): string => node.id,
        getSubRows: (node: Node) => node.children,
        features: [selecting],
        warnings: createMemoryGridWarnings(),
        initialState: { rowSelection: { kind: "all-matching", queryKey: "", excluded: new Set(["p"]), total: 2 } },
      }),
    );
    expect(result.current.table.store.state.rowSelection).toEqual({ c: true });
  });
});

describe("collectGridSlots and the composers", () => {
  it("skip features with no slots", () => {
    expect(collectGridSlots([{ id: "a", requires: [], tableFeatures: {} }])).toEqual([]);
  });

  it("add no columns for a feature whose slots have none", () => {
    const toolbarOnly: GridFeature = { id: "toolbar", requires: [], tableFeatures: {}, slots: { toolbarStart: () => null } };
    const { result } = renderGrid([toolbarOnly]);
    expect(result.current.table.getAllLeafColumns().map((column) => column.id)).toEqual(["title"]);
  });
});
