import { createMemoryGridWarnings, type DocumentValue, type ExportColumnDefinition } from "@repo/ui-kit-logic";
import { columnVisibilityFeature } from "@tanstack/react-table";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import type { GridFeature } from "../../../grid-feature";
import { type GridColumnDef, useGrid } from "../../../use-grid";
import { exportCellInput, type ExportColumnsOptions, exportColumnsOf } from "../export-columns";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly points: number | null;
  readonly done: boolean;
  readonly due: Date;
  readonly tags: readonly string[];
  readonly extra: { readonly note: string };
  readonly mixed: string | number;
}

const TASKS: readonly Task[] = [
  {
    id: "1",
    title: "Buy milk",
    points: 3,
    done: false,
    due: new Date(Date.UTC(2026, 0, 2, 9, 30)),
    tags: ["home", "food"],
    extra: { note: "x" },
    mixed: "a",
  },
  {
    id: "2",
    title: "File taxes",
    points: null,
    done: true,
    due: new Date(Date.UTC(2026, 3, 15)),
    tags: [],
    extra: { note: "y" },
    mixed: 2,
  },
];

const COLUMNS: readonly GridColumnDef<Task>[] = [
  { id: "select", header: () => null },
  { accessorKey: "title", header: "Title" },
  { accessorKey: "points", header: () => "Points", meta: { label: "Story points" } },
  { accessorKey: "done", header: () => "Done" },
  { accessorKey: "due", header: "Due" },
  { accessorKey: "tags", header: "Tags" },
  { accessorKey: "extra", header: "Extra" },
  { accessorKey: "mixed", header: "Mixed" },
];

const visibility: GridFeature = { id: "columnVisibility", requires: [], tableFeatures: { columnVisibilityFeature } };

/** A grid over the tasks with `features`. */
function renderTable(features: readonly GridFeature[]) {
  return renderHook(() =>
    useGrid<Task>({
      data: TASKS,
      columns: COLUMNS,
      getRowId: (task: Task): string => task.id,
      features,
      warnings: createMemoryGridWarnings(),
    }),
  );
}

const OPTIONS: ExportColumnsOptions<Task> = { sample: TASKS, locale: "en-GB", timeZone: "UTC" };

/** The column with `id`. */
function columnOf(columns: readonly ExportColumnDefinition<Task>[], id: string): ExportColumnDefinition<Task> | undefined {
  return columns.find((column: ExportColumnDefinition<Task>): boolean => column.id === id);
}

describe("exportCellInput", () => {
  it("keeps scalars, reads a date as epoch milliseconds and a list as text, and drops anything else", () => {
    expect(exportCellInput("a")).toBe("a");
    expect(exportCellInput(2)).toBe(2);
    expect(exportCellInput(true)).toBe(true);
    expect(exportCellInput(null)).toBeNull();
    expect(exportCellInput(undefined)).toBeUndefined();
    expect(exportCellInput(new Date(5))).toBe(5);
    expect(exportCellInput(["a", 1, false])).toBe("a, 1, false");
    expect(exportCellInput({ note: "x" })).toBeUndefined();
  });
});

describe("exportColumnsOf", () => {
  it("reads every data column, in order, with its name, and leaves out columns without data", () => {
    const { result } = renderTable([]);
    const columns = exportColumnsOf(result.current.table, OPTIONS);
    expect(columns.map((column) => [column.id, column.header])).toEqual([
      ["title", "Title"],
      ["points", "Story points"],
      ["done", "done"],
      ["due", "Due"],
      ["tags", "Tags"],
      ["extra", "Extra"],
      ["mixed", "Mixed"],
    ]);
    expect(columns.every((column) => column.visible === true && column.exportable === true)).toBe(true);
  });

  it("reads each row's value", () => {
    const { result } = renderTable([]);
    const columns = exportColumnsOf(result.current.table, OPTIONS);
    const first = TASKS.at(0);
    expect(first).toBeDefined();
    if (first === undefined) return;
    expect(columns.map((column) => column.value(first))).toEqual([
      "Buy milk",
      3,
      false,
      Date.UTC(2026, 0, 2, 9, 30),
      "home, food",
      undefined,
      "a",
    ]);
  });

  it("reads the value types from the sample: numbers, booleans, text otherwise", () => {
    const { result } = renderTable([]);
    const columns = exportColumnsOf(result.current.table, OPTIONS);
    expect(columns.map((column) => column.type)).toEqual(["text", "number", "boolean", "number", "text", "text", "text"]);
    expect(exportColumnsOf(result.current.table, { ...OPTIONS, sample: [] }).map((column) => column.type)).toEqual(
      columns.map(() => "text"),
    );
  });

  it("takes the consumer's hints, and writes a date as the viewer reads it", () => {
    const { result } = renderTable([]);
    const format = (value: DocumentValue): string => (value.kind === "number" ? `${String(value.number)} pt` : "-");
    const columns = exportColumnsOf(result.current.table, {
      ...OPTIONS,
      timeZone: "Asia/Tokyo",
      hints: { due: { type: "date", widthHint: 18 }, points: { format } },
    });
    const due = columnOf(columns, "due");
    expect(due?.type).toBe("date");
    expect(due?.widthHint).toBe(18);
    expect(due?.format?.({ kind: "date", epochMs: Date.UTC(2026, 0, 2, 9, 30) }, null)).toBe("2 Jan 2026, 18:30");
    expect(due?.format?.({ kind: "text", text: "soon" }, null)).toBe("soon");
    expect(columnOf(columns, "points")?.format?.({ kind: "number", number: 3 }, null)).toBe("3 pt");
    expect(columnOf(columns, "title")?.format).toBeUndefined();
    expect(columnOf(columns, "title")?.widthHint).toBeUndefined();
  });

  it("says which columns are shown when the grid can hide columns", () => {
    const { result } = renderTable([visibility]);
    act(() => {
      result.current.table.setColumnVisibility({ points: false });
    });
    const columns = exportColumnsOf(result.current.table, OPTIONS);
    expect(columns.filter((column) => column.visible === false).map((column) => column.id)).toEqual(["points"]);
    expect(columnOf(columns, "points")?.exportable).toBe(true);
  });
});
