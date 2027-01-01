// Spec §11.5: filtering (the filter bar and the filter builder's tree) with sorting and server pagination, through a
// read port, with the race every server grid meets: an answer to an older query arriving after a newer one's.

import type { GridFilterGroup, GridPage, GridQuery } from "@repo/contracts";
import { gridOk, type GridCallOptions, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";
import {
  DataTable,
  filterBuilder,
  filterChips,
  filtering,
  GRID_FILTER_TREE_ID,
  pagination,
  sorting,
  type DataTableColumnDef,
} from "@repo/ui/components/data-table";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly rank: number;
}

const columns: readonly DataTableColumnDef<Task>[] = [
  { accessorKey: "title", header: "Title" },
  { accessorKey: "rank", header: "Rank" },
];
/** A task's id. */
const idOf = (task: Task): string => task.id;
/** The rows a server would answer `label` with: three rows whose titles say which answer they are. */
const rowsOf = (label: string): Task[] =>
  [0, 1, 2].map((index): Task => ({ id: `${label}-${String(index)}`, title: `${label} ${String(index)}`, rank: index }));
const BIG: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "rank", operator: "gte", value: 5 }],
};

/** The ids of the body rows, in order. */
function rowIds(): readonly string[] {
  return [...document.querySelectorAll("tbody tr[data-row-id]")].map((row) => row.getAttribute("data-row-id") ?? "");
}

/** A port that holds every load until the test answers it. */
function heldPort(): {
  readonly port: GridQueryPort<Task>;
  readonly loads: { readonly query: GridQuery; readonly signal: AbortSignal | undefined; answer(label: string): Promise<void> }[];
} {
  const loads: { query: GridQuery; signal: AbortSignal | undefined; answer(label: string): Promise<void> }[] = [];
  return {
    loads,
    port: {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: (query: GridQuery, call: GridCallOptions): Promise<GridResult<GridPage<Task>, GridLoadError>> =>
        new Promise((settle) => {
          loads.push({
            query,
            signal: call.signal,
            answer: async (label: string): Promise<void> => {
              await act(async (): Promise<void> => {
                settle(gridOk({ rows: rowsOf(label), total: 40, nextCursor: null }));
                await Promise.resolve();
              });
            },
          });
        }),
    },
  };
}

describe("the filter builder's tree, the filter bar, sorting and server pages through one port", () => {
  it("sends every part in one query, and never lets an older answer replace a newer one", async () => {
    const user = userEvent.setup();
    const held = heldPort();
    render(
      <DataTable
        source={held.port}
        columns={columns}
        getRowId={idOf}
        aria-label="Tasks"
        features={[
          filtering({ columns: { title: { kind: "text" } }, debounceMs: 0 }),
          filterBuilder({ columns: { rank: { kind: "number" } } }),
          filterChips(),
          sorting(),
          pagination(),
        ]}
        initialState={{ columnFilters: [{ id: GRID_FILTER_TREE_ID, value: BIG }] }}
      />,
    );
    await waitFor(() => expect(held.loads).toHaveLength(1));
    await held.loads.at(0)?.answer("first");
    expect(rowIds()).toEqual(["first-0", "first-1", "first-2"]);

    // An order, then a page: two queries in flight, the first cancelled by the second.
    await user.click(screen.getByRole("button", { name: "Rank, Sort" }));
    await waitFor(() => expect(held.loads).toHaveLength(2));
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(held.loads).toHaveLength(3));
    expect(held.loads.at(1)?.signal?.aborted).toBe(true);
    expect(held.loads.at(2)?.query).toMatchObject({
      sorting: [{ field: "rank", direction: "desc" }],
      filter: BIG,
      pagination: { kind: "offset", pageIndex: 1 },
    });

    // The newer answer arrives first; the older one, late, is ignored.
    await held.loads.at(2)?.answer("newer");
    expect(rowIds()).toEqual(["newer-0", "newer-1", "newer-2"]);
    await held.loads.at(1)?.answer("older");
    expect(rowIds()).toEqual(["newer-0", "newer-1", "newer-2"]);

    // A filter bar value joins the tree with AND, and goes back to the first page.
    await user.type(screen.getByRole("searchbox", { name: "Filter Title" }), "milk");
    await waitFor(() =>
      expect(held.loads.at(-1)?.query).toMatchObject({
        filter: {
          kind: "group",
          combinator: "and",
          children: [
            { field: "title", operator: "contains", value: "milk" },
            { field: "rank", operator: "gte", value: 5 },
          ],
        },
        pagination: { pageIndex: 0 },
      }),
    );
    await held.loads.at(-1)?.answer("milk");
    expect(rowIds()).toEqual(["milk-0", "milk-1", "milk-2"]);
    expect([...document.querySelectorAll('[data-slot="filter-chip"]')].map((chip) => chip.textContent)).toEqual([
      "Title contains “milk”",
      "Rank is at least 5",
    ]);
  });
});
