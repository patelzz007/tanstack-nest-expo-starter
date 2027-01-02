import type { GridFilterCondition } from "@repo/contracts";
import { createMemoryGridWarnings, type GridFilterPreset, type GridQuickFilter } from "@repo/ui-kit-logic";
import { type DataTableColumnDef } from "@repo/ui/components/data-table/data-table";
import { filterBuilder, filterChips } from "@repo/ui/internal/data-grid/features/filter-builder/filter-builder";
import { filtering } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import { globalSearch } from "@repo/ui/internal/data-grid/features/global-search/global-search";
import { quickFilters } from "@repo/ui/internal/data-grid/features/quick-filters/quick-filters-feature";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../test/axe";
import { ServedDataTable } from "../../../../../../test/served-data-table";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly points: number;
  readonly status: string;
}

const tasks: readonly Task[] = [
  { id: "a", title: "Buy milk", points: 3, status: "open" },
  { id: "b", title: "Walk the dog", points: 5, status: "done" },
  { id: "c", title: "Read about milk", points: 8, status: "open" },
];
const columns: readonly DataTableColumnDef<Task>[] = [
  { accessorKey: "title", header: "Title" },
  { accessorKey: "points", header: "Points" },
  { accessorKey: "status", header: "Status" },
];
const STATUS = [
  { value: "open", label: "Open" },
  { value: "done", label: "Done" },
];
const OPEN: GridFilterCondition = { kind: "condition", field: "status", operator: "in", values: ["open"] };
const BIG: GridFilterCondition = { kind: "condition", field: "points", operator: "gte", value: 5 };
const QUICK: readonly GridQuickFilter[] = [
  { id: "open", label: "Not done", node: OPEN },
  { id: "big", label: "Big", node: BIG },
];
const PRESETS: readonly GridFilterPreset[] = [
  { id: "milk", label: "Milk runs", filter: { kind: "group", combinator: "and", children: [OPEN] }, search: "milk" },
];

afterEach(() => {
  cleanup();
});

/** The ids of the body rows, in order. */
function rowIds(): readonly string[] {
  return [...document.querySelectorAll("tbody tr[data-row-id]")].map((row) => row.getAttribute("data-row-id") ?? "");
}

/** The chips' texts. */
function chips(): readonly string[] {
  return [...document.querySelectorAll('[data-slot="filter-chip"]')].map((chip) => chip.textContent);
}

/** A grid with the filter builder, the search, the chips and the quick filters. */
function renderGrid(): ReturnType<typeof render> {
  return render(
    <ServedDataTable
      rows={tasks}
      columns={columns}
      getRowId={(task) => task.id}
      aria-label="Tasks"
      features={[
        filtering({ timeZone: "UTC" }),
        globalSearch({ debounceMs: 0 }),
        filterBuilder({
          columns: { title: { kind: "text" }, points: { kind: "number" }, status: { kind: "enum", options: STATUS } },
          timeZone: "UTC",
        }),
        filterChips(),
        quickFilters({ quickFilters: QUICK, presets: PRESETS, labels: { quickFilters: "Raccourcis" } }),
      ]}
    />,
  );
}

describe("quickFilters", () => {
  it("adds and takes out each quick filter's condition in the grid's filter, the rows following", async () => {
    const user = userEvent.setup();
    const { container } = renderGrid();
    expect(screen.getByRole("group", { name: "Raccourcis" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Not done" }));
    expect(rowIds()).toEqual(["a", "c"]);
    await user.click(screen.getByRole("button", { name: "Big" }));
    expect(rowIds()).toEqual(["c"]);
    expect(chips()).toEqual(["Status is any of Open", "Points is at least 5"]);
    expect(screen.getByRole("button", { name: "Filter (2)" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Not done" }));
    expect(rowIds()).toEqual(["b", "c"]);
    expect(screen.getByRole("button", { name: "Not done" })).toHaveAttribute("aria-pressed", "false");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("applies a preset's filter and search, and clears both when it is clicked again", async () => {
    const user = userEvent.setup();
    renderGrid();
    const preset = screen.getByRole("button", { name: "Milk runs" });
    await user.click(preset);
    expect(preset).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("searchbox", { name: "Search rows" })).toHaveValue("milk");
    expect(rowIds()).toEqual(["a", "c"]);
    await user.click(preset);
    expect(preset).toHaveAttribute("aria-pressed", "false");
    expect(rowIds()).toEqual(["a", "b", "c"]);
  });

  it("is turned off, with a warning, on a grid without the filter builder", () => {
    const warnings = createMemoryGridWarnings();
    render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        warnings={warnings}
        features={[filtering(), quickFilters({ quickFilters: QUICK })]}
      />,
    );
    expect(screen.queryByRole("button", { name: "Not done" })).toBeNull();
    expect(warnings.list().map((warning) => warning.subject)).toContain("quickFilters");
  });
});
