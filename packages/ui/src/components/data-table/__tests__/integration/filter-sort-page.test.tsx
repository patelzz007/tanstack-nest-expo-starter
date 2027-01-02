// Spec §11.5: filtering + sorting + pagination, together on local rows and against a server port.

import type { GridPage, GridQuery } from "@repo/contracts";
import { gridOk, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";
import { DataTable, filtering, pagination, sorting, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { ServedDataTable } from "../../../../../test/served-data-table";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly rank: number;
}

const tasks: readonly Task[] = Array.from({ length: 30 }, (_, index): Task => ({
  id: `t${String(index)}`,
  title: index % 2 === 0 ? `Milk ${String(index)}` : `Bread ${String(index)}`,
  rank: index,
}));
const columns: readonly DataTableColumnDef<Task>[] = [
  { accessorKey: "title", header: "Title" },
  { accessorKey: "rank", header: "Rank" },
];
/** A task's id. */
const idOf = (task: Task): string => task.id;

/** The ids of the body rows, in order. */
function rowIds(): readonly string[] {
  return [...document.querySelectorAll("tbody tr[data-row-id]")].map((row) => row.getAttribute("data-row-id") ?? "");
}

const features = [filtering({ columns: { title: { kind: "text" } }, debounceMs: 0 }), sorting(), pagination()];

describe("filtering, sorting and pagination together", () => {
  it("filters first, sorts what matches, pages the result and goes back to the first page on a change", async () => {
    const user = userEvent.setup();
    render(<ServedDataTable rows={tasks} columns={columns} getRowId={idOf} aria-label="Tasks" features={features} />);
    expect(rowIds()).toHaveLength(10);
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(rowIds().at(0)).toBe("t10");
    await user.type(screen.getByRole("searchbox", { name: "Filter Title" }), "milk");
    // 15 tasks match; the page went back to the first.
    await waitFor(() => expect(rowIds()).toEqual(["t0", "t2", "t4", "t6", "t8", "t10", "t12", "t14", "t16", "t18"]));
    await user.click(screen.getByRole("button", { name: "Rank, Sort" }));
    // A number sorts descending first: the highest matching rank leads.
    expect(rowIds().slice(0, 3)).toEqual(["t28", "t26", "t24"]);
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(rowIds()).toEqual(["t8", "t6", "t4", "t2", "t0"]);
    expect(screen.getByRole("button", { name: "Next page" })).toHaveAttribute("aria-disabled", "true");
  });

  it("sends the filter, the order and the page to a server port in one query, and shows what comes back", async () => {
    const user = userEvent.setup();
    const queries: GridQuery[] = [];
    const port: GridQueryPort<Task> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: (query: GridQuery): Promise<GridResult<GridPage<Task>, GridLoadError>> => {
        queries.push(query);
        const first = query.pagination.kind === "offset" ? query.pagination.pageIndex * query.pagination.pageSize : 0;
        return Promise.resolve(gridOk({ rows: tasks.slice(first, first + 10), total: 30, nextCursor: null }));
      },
    };
    render(<DataTable source={port} columns={columns} getRowId={idOf} aria-label="Tasks" features={features} />);
    await waitFor(() => expect(rowIds()).toHaveLength(10));
    await user.type(screen.getByRole("searchbox", { name: "Filter Title" }), "milk");
    await user.click(screen.getByRole("button", { name: "Rank, Sort" }));
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(queries.at(-1)?.pagination).toEqual({ kind: "offset", pageIndex: 1, pageSize: 10 }));
    expect(queries.at(-1)).toMatchObject({
      sorting: [{ field: "rank", direction: "desc", nulls: "last" }],
      filter: { kind: "group", combinator: "and", children: [{ field: "title", operator: "contains", value: "milk" }] },
    });
    await waitFor(() => expect(rowIds().at(0)).toBe("t10"));
  });

  it("asks a server for the first page straight away when the order changes on a later page", async () => {
    const user = userEvent.setup();
    const queries: GridQuery[] = [];
    const port: GridQueryPort<Task> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: (query: GridQuery): Promise<GridResult<GridPage<Task>, GridLoadError>> => {
        queries.push(query);
        return Promise.resolve(gridOk({ rows: tasks.slice(0, 10), total: 30, nextCursor: null }));
      },
    };
    render(<DataTable source={port} columns={columns} getRowId={idOf} aria-label="Tasks" features={features} />);
    await waitFor(() => expect(rowIds()).toHaveLength(10));
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(queries.at(-1)?.pagination).toMatchObject({ pageIndex: 1 }));
    await user.click(screen.getByRole("button", { name: "Rank, Sort" }));
    await waitFor(() => expect(queries.at(-1)?.sorting).toHaveLength(1));
    // No query ever asked for the second page of the new order.
    expect(queries.filter((query) => query.sorting.length > 0).map((query) => query.pagination)).toEqual([
      { kind: "offset", pageIndex: 0, pageSize: 10 },
    ]);
  });
});
