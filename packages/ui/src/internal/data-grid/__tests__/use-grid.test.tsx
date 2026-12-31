import { createMemoryGridWarnings, type GridCoreEvent } from "@repo/ui-kit-logic";
import { rowSortingFeature } from "@tanstack/react-table";
import { renderHook } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { composeGridTableFeatures, type GridFeature, gridFeatureSignature } from "../grid-feature";
import { type GridColumnDef, type UseGridOptions, useGrid } from "../use-grid";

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

describe("composeGridTableFeatures and gridFeatureSignature", () => {
  it("merges the parts and keeps the column metadata helper", () => {
    const composed = composeGridTableFeatures([{ rowSortingFeature }, {}]);
    expect(Object.keys(composed).toSorted()).toEqual(["columnMeta", "rowSortingFeature"]);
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
