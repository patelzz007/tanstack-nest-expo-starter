import type { GridPage, GridQuery } from "@repo/contracts";
import { gridOk, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { filterChips } from "@repo/ui/internal/data-grid/features/filter-builder/filter-builder";
import { filtering } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { ServedDataTable } from "../../../../../test/served-data-table";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly done: boolean;
  readonly points: number;
}

const tasks: readonly Task[] = [
  { id: "1", title: "Buy milk", done: false, points: 1 },
  { id: "2", title: "Walk the dog", done: true, points: 2 },
  { id: "3", title: "Write report", done: false, points: 2 },
];
const columns: readonly DataTableColumnDef<Task>[] = [
  { accessorKey: "title", header: "Title" },
  { accessorKey: "done", header: "Done" },
  { accessorKey: "points", header: "Points" },
];
const features = [
  filtering({
    columns: {
      done: {
        kind: "select",
        valueType: "boolean",
        options: [
          { value: "false", label: "To do" },
          { value: "true", label: "Done" },
        ],
      },
      points: {
        kind: "select",
        valueType: "number",
        options: [
          { value: "1", label: "One" },
          { value: "2", label: "Two" },
        ],
      },
    },
  }),
];

afterEach(() => {
  cleanup();
});

/** The ids of the body rows, in order. */
function rowIds(): readonly string[] {
  return [...document.querySelectorAll("tbody tr[data-row-id]")].map((row) => row.getAttribute("data-row-id") ?? "");
}

/** Picks `option` in the select named `name`. */
async function pick(user: ReturnType<typeof userEvent.setup>, name: RegExp, option: string): Promise<void> {
  await user.click(screen.getByRole("combobox", { name }));
  await user.click(await screen.findByRole("option", { name: option }));
}

describe("a select filter on a boolean or number column", () => {
  it("keeps the picked value as the column's own type, so local rows match and the select shows it", async () => {
    const user = userEvent.setup();
    render(
      <ServedDataTable rows={tasks} columns={columns} getRowId={(task) => task.id} aria-label="Tasks" features={features} />,
    );
    await pick(user, /Done/u, "Done");
    expect(rowIds()).toEqual(["2"]);
    expect(screen.getByRole("combobox", { name: /Done/u })).toHaveTextContent("Done");
    await pick(user, /Points/u, "Two");
    expect(rowIds()).toEqual(["2"]);
    await pick(user, /Done/u, "All");
    expect(rowIds()).toEqual(["2", "3"]);
  });

  it("sends an equals condition with the typed value to a server", async () => {
    const user = userEvent.setup();
    const queries: GridQuery[] = [];
    const port: GridQueryPort<Task> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: (query: GridQuery): Promise<GridResult<GridPage<Task>, GridLoadError>> => {
        queries.push(query);
        return Promise.resolve(gridOk({ rows: [...tasks], total: 3, nextCursor: null }));
      },
    };
    render(<DataTable source={port} columns={columns} getRowId={(task) => task.id} aria-label="Tasks" features={features} />);
    await waitFor(() => expect(rowIds()).toHaveLength(3));
    await pick(user, /Done/u, "To do");
    await waitFor(() =>
      expect(queries.at(-1)?.filter).toEqual({
        kind: "group",
        combinator: "and",
        children: [{ kind: "condition", field: "done", operator: "eq", value: false }],
      }),
    );
  });

  it("shows a typed value the state holds, and filters local rows by it", () => {
    render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={features}
        initialState={{ columnFilters: [{ id: "points", value: 1 }] }}
      />,
    );
    expect(screen.getByRole("combobox", { name: /Points/u })).toHaveTextContent("One");
    expect(rowIds()).toEqual(["1"]);
  });
});

describe("the chip of a typed select value", () => {
  it("names the option the value picks", () => {
    render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={[...features, filterChips()]}
        initialState={{ columnFilters: [{ id: "done", value: false }] }}
      />,
    );
    expect([...document.querySelectorAll('[data-slot="filter-chip"]')].map((chip) => chip.textContent)).toEqual([
      "Done is To do",
    ]);
  });
});
