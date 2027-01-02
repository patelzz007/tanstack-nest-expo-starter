import type { GridPage, GridQuery } from "@repo/contracts";
import { createMemoryGridWarnings, gridOk, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table/data-table";
import { filterBuilder, filterChips } from "@repo/ui/internal/data-grid/features/filter-builder/filter-builder";
import { GRID_FILTER_TREE_ID } from "@repo/ui/internal/data-grid/features/filter-builder/filter-tree-slice";
import { filtering } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import { globalSearch } from "@repo/ui/internal/data-grid/features/global-search/global-search";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../test/axe";
import { ServedDataTable } from "../../../../../../test/served-data-table";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly points: number;
  readonly status: string;
  readonly secret: string;
}

const tasks: readonly Task[] = [
  { id: "a", title: "Buy milk", points: 3, status: "open", secret: "x" },
  { id: "b", title: "Walk the dog", points: 5, status: "done", secret: "y" },
  { id: "c", title: "Read", points: 8, status: "open", secret: "z" },
];
const columns: readonly DataTableColumnDef<Task>[] = [
  { accessorKey: "title", header: "Title" },
  { accessorKey: "points", header: "Points" },
  { accessorKey: "status", header: "Status" },
  { accessorKey: "secret", header: "Secret", meta: { access: "hidden" } },
];
const STATUS = [
  { value: "open", label: "Open" },
  { value: "done", label: "Done" },
];
const features = [
  filtering({ columns: { status: { kind: "select", options: STATUS } }, timeZone: "UTC", debounceMs: 0 }),
  globalSearch({ debounceMs: 0 }),
  filterBuilder({
    columns: {
      title: { kind: "text" },
      points: { kind: "number", label: "Effort" },
      status: { kind: "enum", options: STATUS },
      secret: { kind: "text" },
    },
    timeZone: "UTC",
  }),
  filterChips(),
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

/** Builds "Effort is at least 5" through the dialog and applies it. */
async function applyEffortAtLeastFive(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(screen.getByRole("button", { name: "Filter" }));
  const dialog = screen.getByRole("dialog", { name: "Filter rows" });
  await user.click(within(dialog).getByRole("button", { name: "Add condition" }));
  await user.click(within(dialog).getByRole("combobox", { name: "Column" }));
  const options = (await screen.findAllByRole("option")).map((option) => option.textContent);
  expect(options).toEqual(["Title", "Effort", "Status"]);
  await user.click(screen.getByRole("option", { name: "Effort" }));
  await user.click(within(dialog).getByRole("combobox", { name: "Condition" }));
  await user.click(await screen.findByRole("option", { name: "is at least" }));
  await user.type(within(dialog).getByRole("textbox", { name: "Value" }), "5");
  await user.click(within(dialog).getByRole("button", { name: "Apply" }));
}

describe("filterBuilder and filterChips on a DataTable", () => {
  it("filters local rows with the built tree, joined with the column filters and the search, and lists each as a chip", async () => {
    const user = userEvent.setup();
    const warnings = createMemoryGridWarnings();
    render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={features}
        warnings={warnings}
      />,
    );
    expect(rowIds()).toEqual(["a", "b", "c"]);
    expect(warnings.list().map((warning) => [warning.code, warning.subject])).toContainEqual(["filter-without-column", "secret"]);

    await applyEffortAtLeastFive(user);
    expect(rowIds()).toEqual(["b", "c"]);
    expect(screen.getByRole("button", { name: "Filter (1)" })).toBeInTheDocument();
    expect(chips()).toEqual(["Effort is at least 5"]);

    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), "read");
    await waitFor(() => expect(rowIds()).toEqual(["c"]));
    expect(chips()).toEqual(["Search: “read”", "Effort is at least 5"]);

    await user.click(screen.getByRole("button", { name: "Remove filter: Search: “read”" }));
    expect(rowIds()).toEqual(["b", "c"]);
    await user.click(screen.getByRole("button", { name: "Remove filter: Effort is at least 5" }));
    expect(rowIds()).toEqual(["a", "b", "c"]);
    expect(chips()).toEqual([]);
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("names and removes a column filter's chip, and clears everything at once", async () => {
    const user = userEvent.setup();
    render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={features}
        initialState={{
          columnFilters: [
            { id: "status", value: ["open"] },
            {
              id: GRID_FILTER_TREE_ID,
              value: {
                kind: "group",
                combinator: "or",
                children: [
                  { kind: "condition", field: "title", operator: "contains", value: "milk" },
                  { kind: "condition", field: "points", operator: "gt", value: 7 },
                ],
              },
            },
          ],
        }}
      />,
    );
    expect(rowIds()).toEqual(["a", "c"]);
    expect(chips()).toEqual(["Status is any of Open", "Title contains “milk”", "Effort is more than 7"]);
    await user.click(screen.getByRole("button", { name: "Remove filter: Status is any of Open" }));
    expect(chips()).toEqual(["Title contains “milk”", "Effort is more than 7"]);
    await user.click(screen.getByRole("button", { name: "Remove filter: Title contains “milk”" }));
    expect(rowIds()).toEqual(["c"]);
    await user.click(screen.getByRole("button", { name: "Remove filter: Effort is more than 7" }));
    expect(rowIds()).toEqual(["a", "b", "c"]);
  });

  it("clears the column filters, the tree and the search with Clear all", async () => {
    const user = userEvent.setup();
    render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={features}
        initialState={{ columnFilters: [{ id: "status", value: ["open"] }], globalFilter: "milk" }}
      />,
    );
    expect(rowIds()).toEqual(["a"]);
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(rowIds()).toEqual(["a", "b", "c"]);
    expect(chips()).toEqual([]);
  });

  it("sends the tree to a server port with the column filters", async () => {
    const user = userEvent.setup();
    const queries: GridQuery[] = [];
    const port: GridQueryPort<Task> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: (query: GridQuery): Promise<GridResult<GridPage<Task>, GridLoadError>> => {
        queries.push(query);
        return Promise.resolve(gridOk({ rows: tasks, total: 3, nextCursor: null }));
      },
    };
    render(
      <DataTable
        source={port}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={features}
        initialState={{ columnFilters: [{ id: "status", value: ["open"] }] }}
      />,
    );
    await waitFor(() => expect(rowIds()).toHaveLength(3));
    await applyEffortAtLeastFive(user);
    await waitFor(() =>
      expect(queries.at(-1)?.filter).toEqual({
        kind: "group",
        combinator: "and",
        children: [
          { kind: "condition", field: "status", operator: "in", values: ["open"] },
          { kind: "condition", field: "points", operator: "gte", value: 5 },
        ],
      }),
    );
  });
});

describe("filterChips without the filter builder", () => {
  it("names column filters by their filtering control, or the column, and leaves out what cannot be read", () => {
    const due = Date.UTC(2027, 0, 1);
    render(
      <ServedDataTable
        rows={tasks}
        columns={[...columns, { id: "due", accessorFn: () => due, header: "Due" }]}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={[
          filtering({
            columns: {
              title: { kind: "text", label: "Name" },
              status: { kind: "multi-select", options: STATUS },
              due: { kind: "date-range" },
              points: { kind: "select", options: [{ value: "3", label: "Three" }] },
            },
            timeZone: "UTC",
          }),
          filterChips({ labels: { region: "Filtres" } }),
        ]}
        initialState={{
          columnFilters: [
            { id: "title", value: "milk" },
            { id: "status", value: ["done"] },
            { id: "due", value: { from: due, to: due + 86_400_000 } },
            { id: "points", value: 3 },
            { id: "title2", value: "x" },
            { id: "secret", value: "x" },
            { id: "points", value: { odd: true } },
          ],
        }}
      />,
    );
    expect(screen.getByRole("group", { name: "Filtres" })).toBeInTheDocument();
    expect(chips()).toEqual(["Name contains “milk”", "Status is any of Done", "Due is on 1 Jan 2027", "Points is Three"]);
  });
});

describe("filterBuilder in the viewer's zone", () => {
  it("reads days in the viewer's zone when no zone is given, and warns of nothing when every column is there", async () => {
    const user = userEvent.setup();
    const warnings = createMemoryGridWarnings();
    render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        warnings={warnings}
        features={[filtering(), filterBuilder({ columns: { title: { kind: "text" } } }), filterChips()]}
        initialState={{
          columnFilters: [
            {
              id: GRID_FILTER_TREE_ID,
              value: {
                kind: "group",
                combinator: "and",
                children: [{ kind: "condition", field: "title", operator: "contains", value: "dog" }],
              },
            },
          ],
        }}
      />,
    );
    expect(rowIds()).toEqual(["b"]);
    expect(chips()).toEqual(["Title contains “dog”"]);
    await user.click(screen.getByRole("button", { name: "Filter (1)" }));
    expect(screen.getByRole("dialog", { name: "Filter rows" })).toBeInTheDocument();
    expect(warnings.list()).toEqual([]);
  });
});

describe("filterChips with only a search", () => {
  it("shows the search's chip on a grid without column filters", () => {
    render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={[globalSearch(), filterChips()]}
        initialState={{ globalFilter: "milk" }}
      />,
    );
    expect(chips()).toEqual(["Search: “milk”"]);
  });
});
