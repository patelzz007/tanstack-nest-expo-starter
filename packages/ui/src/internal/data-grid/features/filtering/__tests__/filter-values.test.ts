import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { useGrid, type GridColumnDef, type GridFeature } from "@repo/ui/internal/data-grid";
import {
  dateRangeOfDays,
  daysOfDateRange,
  filterFn_gridDateRange,
  selectedOptionOf,
  selectFilterValueOf,
} from "@repo/ui/internal/data-grid/features/filtering/filter-values";
import { filtering } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import { hasTableFeature } from "@repo/ui/internal/data-grid/grid-columns";
import type { ColumnFiltersState } from "@tanstack/react-table";
import { renderHook } from "@testing-library/react";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly points: number;
  readonly due: number | null;
}

/** Epoch milliseconds of a UTC moment. */
const at = (iso: string): number => Date.parse(iso);

const tasks: readonly Task[] = [
  { id: "a", title: "Buy Milk", status: "open", points: 3, due: at("2027-01-01T10:00:00Z") },
  { id: "b", title: "Walk the dog", status: "done", points: 5, due: at("2027-01-02T00:00:00Z") },
  { id: "c", title: "Read", status: "open", points: 5, due: null },
];
const columns: readonly GridColumnDef<Task>[] = [
  { accessorKey: "title", header: "Title" },
  { accessorKey: "status", header: "Status" },
  { accessorKey: "points", header: "Points" },
  { accessorKey: "due", header: "Due" },
  { id: "own", accessorFn: (task: Task) => task.title, header: "Own", filterFn: (row, _id, value) => row.id === value },
];

/** The ids of the rows `filters` keep. */
function kept(filters: ColumnFiltersState, features: readonly GridFeature[] = [filtering()]): readonly string[] {
  const { result } = renderHook(() =>
    useGrid<Task>({
      data: tasks,
      columns,
      getRowId: (task: Task) => task.id,
      features,
      warnings: createMemoryGridWarnings(),
      initialState: { columnFilters: filters },
    }),
  );
  return result.current.table.getRowModel().rows.map((row) => row.id);
}

describe("column filter values", () => {
  it("keeps rows whose text contains the filter's, case aside", () => {
    expect(kept([{ id: "title", value: "milk" }])).toEqual(["a"]);
  });

  it("keeps rows whose value is one of a list's, equal to a number's, and in a date range", () => {
    expect(kept([{ id: "status", value: ["done", "closed"] }])).toEqual(["b"]);
    expect(kept([{ id: "points", value: 5 }])).toEqual(["b", "c"]);
    const firstOfJanuary = { from: at("2027-01-01T00:00:00Z"), to: at("2027-01-02T00:00:00Z") };
    expect(kept([{ id: "due", value: firstOfJanuary }])).toEqual(["a"]);
    expect(kept([{ id: "due", value: { from: null, to: null } }])).toEqual(["a", "b"]);
    expect(kept([{ id: "due", value: { from: at("2027-01-02T00:00:00Z"), to: null } }])).toEqual(["b"]);
  });

  it("lets a column's own filter function win, and filters nothing when the feature is off", () => {
    expect(kept([{ id: "own", value: "c" }])).toEqual(["c"]);
    expect(kept([{ id: "title", value: "milk" }], [])).toEqual(["a", "b", "c"]);
  });

  it("registers TanStack's column filtering only when it is on", () => {
    const { result } = renderHook(() =>
      useGrid<Task>({
        data: tasks,
        columns,
        getRowId: (task: Task) => task.id,
        features: [filtering({ columns: { status: { kind: "select", options: [] } }, timeZone: "UTC", debounceMs: -1 })],
        warnings: createMemoryGridWarnings(),
      }),
    );
    expect(hasTableFeature(result.current.table, "columnFilteringFeature")).toBe(true);
    expect(result.current.config.filtering).toMatchObject({
      columns: [{ id: "status", editor: { kind: "select", options: [] } }],
      timeZone: "UTC",
    });
  });

  it("reads a value that is not a range as an open range of dated rows", () => {
    expect(filterFn_gridDateRange.resolveFilterValue?.("nonsense")).toEqual([Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]);
  });
});

describe("day ranges in the viewer's zone", () => {
  it("turns days into instants from the first day's start to the next day after the last", () => {
    expect(dateRangeOfDays({ from: "2027-01-01", to: "2027-01-01" }, "Asia/Kuala_Lumpur")).toEqual({
      from: at("2026-12-31T16:00:00Z"),
      to: at("2027-01-01T16:00:00Z"),
    });
    expect(dateRangeOfDays({ from: null, to: "2026-12-31" }, "America/New_York")).toEqual({
      from: null,
      to: at("2027-01-01T05:00:00Z"),
    });
    expect(dateRangeOfDays({ from: null, to: null }, "UTC")).toBeNull();
    expect(daysOfDateRange({ from: at("2026-12-31T16:00:00Z"), to: null }, "Asia/Kuala_Lumpur")).toEqual({
      from: "2027-01-01",
      to: null,
    });
  });

  it("gives back the same days in any zone", () => {
    const day = fc
      .date({ min: new Date("2000-01-01T00:00:00Z"), max: new Date("2040-12-31T00:00:00Z"), noInvalidDate: true })
      .map((date: Date): string => date.toISOString().slice(0, 10));
    const zone = fc.constantFrom("UTC", "Asia/Kuala_Lumpur", "America/New_York", "Pacific/Chatham", "Europe/London");
    fc.assert(
      fc.property(fc.option(day, { nil: null }), fc.option(day, { nil: null }), zone, (from, to, timeZone) => {
        const range = dateRangeOfDays({ from, to }, timeZone);
        expect(range === null ? { from: null, to: null } : daysOfDateRange(range, timeZone)).toEqual({ from, to });
      }),
      { numRuns: 80 },
    );
  });
});

describe("select filter values", () => {
  it("keeps text as a list of one, and a number or boolean as itself, falling back to text", () => {
    expect(selectFilterValueOf("open", "text")).toEqual(["open"]);
    expect(selectFilterValueOf("2", "text")).toEqual(["2"]);
    expect(selectFilterValueOf("2", "number")).toBe(2);
    expect(selectFilterValueOf(" ", "number")).toEqual([" "]);
    expect(selectFilterValueOf("many", "number")).toEqual(["many"]);
    expect(selectFilterValueOf("true", "boolean")).toBe(true);
    expect(selectFilterValueOf("false", "boolean")).toBe(false);
  });

  it("reads the option a value picks, or none", () => {
    expect(selectedOptionOf(["open"])).toBe("open");
    expect(selectedOptionOf([])).toBeNull();
    expect(selectedOptionOf(2)).toBe("2");
    expect(selectedOptionOf(false)).toBe("false");
    expect(selectedOptionOf({ from: 1, to: 2 })).toBeNull();
  });
});
