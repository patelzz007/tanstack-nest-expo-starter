import { createMemoryGridWarnings, gridApplied, type GridCommandResult, type MemoryGridWarnings } from "@repo/ui-kit-logic";
import { detailPanel, rowCommands, rowPinning, rowReorder, rowStatus, sideSheet } from "@repo/ui/components/data-table";
import { type GridColumnDef, type GridFeature, type GridHandle, useGrid } from "@repo/ui/internal/data-grid";
import { columnSizing } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing";
import {
  gridResizeDirectionOf,
  gridResizeHandleId,
  gridTableElementOf,
  autoSizeGridColumns,
  gridColumnBounds,
  gridResetWidth,
  gridHeaderMenuButtonOf,
} from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-actions";
import { DEFAULT_COLUMN_SIZING_LABELS } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-labels";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

interface Item {
  readonly id: string;
  readonly name: string;
}

const columns: readonly GridColumnDef<Item>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "id", header: "Id", size: 2000 },
];

/** A grid of two items with the given sizing feature, or the given features. */
function gridWith(feature: GridFeature | readonly GridFeature[] | null = columnSizing()): {
  readonly result: { readonly current: GridHandle<Item> };
  readonly warnings: MemoryGridWarnings;
} {
  const features: readonly GridFeature[] = feature === null ? [] : [feature].flat();
  const warnings = createMemoryGridWarnings();
  const hook = renderHook(() =>
    useGrid<Item>({
      data: [
        { id: "a", name: "Pear" },
        { id: "b", name: "Fig" },
      ],
      columns,
      getRowId: (item: Item) => item.id,
      features,
      warnings,
    }),
  );
  return { result: hook.result, warnings };
}

describe("columnSizing", () => {
  it("registers TanStack's sizing and resizing, with the grid's default width and bounds", () => {
    const { result } = gridWith();
    const { table, config } = result.current;
    expect(Object.keys(table.options.features)).toEqual(expect.arrayContaining(["columnSizingFeature", "columnResizingFeature"]));
    expect(table.options.columnResizeMode).toBe("onChange");
    expect(table.getColumn("name")?.getSize()).toBe(150);
    expect(table.getColumn("id")?.getSize()).toBe(1000);
    expect(config.columnSizing?.bounds).toEqual({ size: 150, minSize: 60, maxSize: 1000 });
    expect(config.columnSizing?.steps).toEqual({ step: 10, largeStep: 50 });
    expect(config.columnSizing?.labels.resizeHandle("Name")).toBe("Resize Name");
  });

  it("takes its numbers and direction from its options, keeping the default width inside the bounds", () => {
    const { result } = gridWith(columnSizing({ defaultWidth: 20, minWidth: 40, maxWidth: 30, direction: "rtl" }));
    const { table, config } = result.current;
    expect(config.columnSizing?.bounds).toEqual({ size: 40, minSize: 40, maxSize: 40 });
    expect(table.getColumn("name")?.getSize()).toBe(40);
    expect(table.options.columnResizeDirection).toBe("rtl");
  });

  it("warns about a number that is not positive and uses its default", () => {
    const { result, warnings } = gridWith(columnSizing({ step: 0, largeStep: Number.NaN, minWidth: -1 }));
    expect(result.current.config.columnSizing?.steps).toEqual({ step: 10, largeStep: 50 });
    expect(result.current.config.columnSizing?.bounds.minSize).toBe(60);
    expect(warnings.list().map((warning) => warning.subject)).toEqual([
      "columnSizing.minWidth",
      "columnSizing.step",
      "columnSizing.largeStep",
    ]);
  });

  it("has English copy for every message", () => {
    expect(DEFAULT_COLUMN_SIZING_LABELS.width(12)).toBe("12 pixels");
    expect(DEFAULT_COLUMN_SIZING_LABELS.resized("Name", 90)).toBe("Name is 90 pixels wide");
    expect(DEFAULT_COLUMN_SIZING_LABELS.autoSizedAll(1)).toBe("1 column fitted to their content");
    expect(DEFAULT_COLUMN_SIZING_LABELS.autoSizedAll(2)).toBe("2 columns fitted to their content");
    expect(DEFAULT_COLUMN_SIZING_LABELS.wasReset("Name", 150)).toBe("Name is back to its default width, 150 pixels");
  });

  it("finds a handle's header menu button, or none", () => {
    const header = document.createElement("div");
    const handle = document.createElement("div");
    const button = document.createElement("button");
    button.dataset.slot = "data-table-header-menu";
    header.append(handle);
    expect(gridHeaderMenuButtonOf(handle)).toBeNull();
    header.append(button);
    expect(gridHeaderMenuButtonOf(handle)).toBe(button);
    expect(gridHeaderMenuButtonOf(document.createElement("div"))).toBeNull();
    expect(gridHeaderMenuButtonOf(null)).toBeNull();
  });

  it("finds the direction from the nearest dir attribute", () => {
    const outer = document.createElement("div");
    outer.dir = "rtl";
    const inner = document.createElement("span");
    outer.append(inner);
    expect(gridResizeDirectionOf(inner)).toBe("rtl");
    expect(gridResizeDirectionOf(document.createElement("span"))).toBe("ltr");
  });

  it("finds no table when no handle is rendered, and auto-sizes nothing without a table or a rendered cell", () => {
    const { result } = gridWith();
    const { table } = result.current;
    const bounds = { size: 100, minSize: 1, maxSize: 2 };
    expect(gridTableElementOf(document, "grid", table)).toBeNull();
    expect(gridResizeHandleId("grid", "a b")).toBe("grid-resize-a b");
    expect(autoSizeGridColumns(null, table.getAllLeafColumns(), bounds).size).toBe(0);
    expect(autoSizeGridColumns(document.createElement("table"), table.getAllLeafColumns(), bounds).size).toBe(0);
    expect(autoSizeGridColumns(document.createElement("table"), [], bounds).size).toBe(0);
  });

  it("leaves the features' own icon columns at their width, so they get no handle and no width commands", () => {
    const port = { execute: (): Promise<GridCommandResult> => Promise.resolve(gridApplied("command")) };
    const { result } = gridWith([
      columnSizing(),
      detailPanel({ render: () => null }),
      sideSheet({ render: () => null }),
      rowPinning(),
      rowReorder(),
      rowCommands({ port }),
      rowStatus({ statusOf: () => null }),
    ]);
    const columnsOf = result.current.table.getAllLeafColumns();
    expect(columnsOf.length).toBe(8);
    expect(columnsOf.filter((column) => column.getCanResize()).map((column) => column.id)).toEqual(["name", "id"]);
  });

  it("falls back to the feature's width and bounds for a column whose definition has none", () => {
    const bounds = { size: 90, minSize: 50, maxSize: 80 };
    const bare = gridWith(null).result.current.table.getColumn("name");
    expect(bare === undefined ? null : gridColumnBounds(bare, bounds)).toEqual(bounds);
    expect(bare === undefined ? null : gridResetWidth(bare, bounds)).toBe(80);
    const sized = gridWith().result.current.table.getColumn("id");
    expect(sized === undefined ? null : gridResetWidth(sized, bounds)).toBe(1000);
  });
});
