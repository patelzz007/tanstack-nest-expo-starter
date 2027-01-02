import type { GridPage, GridQuery } from "@repo/contracts";
import {
  createMemoryGridUrlState,
  createMemoryGridWarnings,
  type GridFieldDefinition,
  gridOk,
  type GridLoadError,
  type GridQueryPort,
  type GridResult,
  gridUrlParamNames,
} from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table/data-table";
import { filterBuilder } from "@repo/ui/internal/data-grid/features/filter-builder/filter-builder";
import { filtering } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import { globalSearch } from "@repo/ui/internal/data-grid/features/global-search/global-search";
import { pagination } from "@repo/ui/internal/data-grid/features/pagination/pagination";
import { sorting } from "@repo/ui/internal/data-grid/features/sorting/sorting";
import { gridUrlFieldsOf, urlState } from "@repo/ui/internal/data-grid/features/url-state/url-state";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { ServedDataTable } from "../../../../../../test/served-data-table";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly rank: number;
  readonly status: string;
  readonly due: number;
  readonly owner: string;
}

const DAY = 86_400_000;
const tasks: readonly Task[] = Array.from({ length: 30 }, (_, index): Task => ({
  id: `t${String(index)}`,
  title: index % 2 === 0 ? `Milk ${String(index)}` : `Bread ${String(index)}`,
  rank: index,
  status: index % 3 === 0 ? "done" : "open",
  due: index * DAY,
  owner: index < 15 ? "ana" : "bo",
}));
const columns: readonly DataTableColumnDef<Task>[] = [
  { accessorKey: "title", header: "Title" },
  { accessorKey: "rank", header: "Rank" },
  { accessorKey: "status", header: "Status" },
  { accessorKey: "due", header: "Due" },
  { accessorKey: "owner", header: "Owner" },
];
const STATUS = [
  { value: "open", label: "Open" },
  { value: "done", label: "Done" },
];

afterEach(() => {
  cleanup();
});

/** The ids of the body rows, in order. */
function rowIds(): readonly string[] {
  return [...document.querySelectorAll("tbody tr[data-row-id]")].map((row) => row.getAttribute("data-row-id") ?? "");
}

/** The grid's features over `address`. */
function featuresOver(address: ReturnType<typeof createMemoryGridUrlState>, prefix?: string): readonly DataTableFeature[] {
  return [
    filtering({
      columns: {
        title: { kind: "text" },
        status: { kind: "multi-select", options: STATUS },
        due: { kind: "date-range" },
        owner: { kind: "select", options: [{ value: "ana", label: "Ana" }] },
      },
      timeZone: "UTC",
      debounceMs: 0,
    }),
    globalSearch({ debounceMs: 0 }),
    filterBuilder({ columns: { rank: { kind: "number" }, status: { kind: "enum", options: STATUS } }, timeZone: "UTC" }),
    sorting(),
    pagination(),
    urlState(prefix === undefined ? { state: address } : { state: address, prefix }),
  ];
}

/** The address as an object, for reading in a test. */
function paramsOf(address: ReturnType<typeof createMemoryGridUrlState>): Record<string, string> {
  return Object.fromEntries(address.read());
}

describe("urlState", () => {
  it("writes each change to the address, only what differs from the grid's first state", async () => {
    const user = userEvent.setup();
    const address = createMemoryGridUrlState(gridUrlParamNames());
    render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={featuresOver(address)}
      />,
    );
    expect(paramsOf(address)).toEqual({});
    await user.click(screen.getByRole("button", { name: "Rank, Sort" }));
    await waitFor(() => expect(paramsOf(address)).toEqual({ v: "1", sort: "rank:desc:last" }));
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(paramsOf(address)).toMatchObject({ page: "2" }));
    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), "milk");
    await waitFor(() => expect(paramsOf(address)).toMatchObject({ q: "milk" }));
    // The first state, the sort and the page are steps; the search's first letter (which also took the page back to
    // the first) is one more, and the letters after it replaced it.
    expect(address.history().map((params) => params.get("q") ?? "")).toEqual(["", "", "", "milk"]);
    await user.clear(screen.getByRole("searchbox", { name: "Search rows" }));
    await user.click(screen.getByRole("button", { name: /^Rank/u }));
    await user.click(screen.getByRole("button", { name: /^Rank/u }));
    await waitFor(() => expect(paramsOf(address)).toEqual({}));
  });

  it("opens with what the address says: order, filters, the builder's tree, search and page", async () => {
    const address = createMemoryGridUrlState(
      gridUrlParamNames("t."),
      new Map([
        ["t.v", "1"],
        ["t.sort", "rank:desc:last"],
        [
          "t.f",
          JSON.stringify([
            "&",
            ["title", "contains", "milk"],
            ["status", "in", "open"],
            ["due", "gte", 0],
            ["due", "lt", 20 * DAY],
            ["rank", "gte", 4],
          ]),
        ],
        ["t.page", "2"],
        ["t.size", "2"],
      ]),
    );
    render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={featuresOver(address, "t.")}
      />,
    );
    // Milk (even), open (not a multiple of 3), due before day 20, rank 4 or more: 4, 8, 10, 14 and 16. By rank,
    // highest first, two to a page: the second page.
    await waitFor(() => expect(rowIds()).toEqual(["t10", "t8"]));
    expect(screen.getByRole("searchbox", { name: "Filter Title" })).toHaveValue("milk");
    expect(screen.getByRole("button", { name: "Filter (1)" })).toBeInTheDocument();
    expect(paramsOf(address)).toMatchObject({ "t.sort": "rank:desc:last", "t.size": "2" });
  });

  it("follows Back and Forward, and reads a bad address as the grid's own state with warnings", async () => {
    const user = userEvent.setup();
    const warnings = createMemoryGridWarnings();
    const address = createMemoryGridUrlState(gridUrlParamNames());
    render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        warnings={warnings}
        features={featuresOver(address)}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(paramsOf(address)).toMatchObject({ page: "2" }));
    expect(rowIds().at(0)).toBe("t10");
    act(() => address.back());
    await waitFor(() => expect(rowIds().at(0)).toBe("t0"));
    act(() => address.write(new Map([["v", "9"]]), { replace: false }));
    await waitFor(() => expect(warnings.list().map((warning) => warning.subject)).toContain("v"));
    act(() =>
      address.write(
        new Map([
          ["v", "1"],
          ["sort", "nope:asc:last"],
          ["f", JSON.stringify(["|", ["rank", "gt", 25], ["rank", "lt", 1]])],
        ]),
        { replace: false },
      ),
    );
    await waitFor(() => expect(rowIds()).toEqual(["t0", "t26", "t27", "t28", "t29"]));
    expect(warnings.list().map((warning) => warning.code)).toContain("sort-without-column");
  });

  it("renders the address's search on the server, as the first client render does", () => {
    const address = createMemoryGridUrlState(
      gridUrlParamNames(),
      new Map([
        ["v", "1"],
        ["q", "milk"],
      ]),
    );
    const html = renderToString(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={featuresOver(address)}
      />,
    );
    expect(html).toContain("Milk 0");
    expect(html).not.toContain("Bread 1");
  });
});

describe("gridUrlFieldsOf", () => {
  it("names every column, filterable with the kind the builder or the filter bar gives it, sortable as the table allows", () => {
    const seen: { fields: readonly GridFieldDefinition<null>[] } = { fields: [] };
    const probe: DataTableFeature = {
      id: "probe",
      requires: [],
      tableFeatures: {},
      slots: {
        footer: (view): null => {
          seen.fields = gridUrlFieldsOf(view);
          return null;
        },
      },
    };
    render(
      <ServedDataTable
        rows={tasks}
        columns={[...columns, { id: "note", accessorFn: () => "", header: "Note", enableSorting: false }]}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={[
          filtering({
            columns: {
              status: { kind: "multi-select", options: STATUS },
              due: { kind: "date-range" },
              owner: { kind: "select", valueType: "number", options: [{ value: "1", label: "One" }] },
            },
          }),
          filterBuilder({ columns: { rank: { kind: "number" } } }),
          sorting(),
          probe,
        ]}
      />,
    );
    const { fields } = seen;
    expect(fields.map((field) => [field.id, field.kind, field.filterable, field.sortable])).toEqual([
      ["title", "text", false, true],
      ["rank", "number", true, true],
      ["status", "multi", true, true],
      ["due", "instant", true, true],
      ["owner", "number", true, true],
      ["note", "text", false, false],
    ]);
    expect(fields.at(0)?.read(null)).toBeNull();
  });
});

describe("urlState without filters", () => {
  it("keeps only the order on a grid that only sorts, dropping a filter nothing can show", async () => {
    const address = createMemoryGridUrlState(
      gridUrlParamNames(),
      new Map([
        ["v", "1"],
        ["sort", "rank:desc:last"],
        ["f", JSON.stringify(["&", ["title", "contains", "milk"]])],
      ]),
    );
    render(
      <ServedDataTable
        rows={tasks.slice(0, 3)}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={[sorting(), urlState({ state: address })]}
      />,
    );
    await waitFor(() => expect(rowIds()).toEqual(["t2", "t1", "t0"]));
  });
});

describe("urlState on the first render", () => {
  it("renders the linked grid on the server, and a server table's first load is the linked query", async () => {
    const address = createMemoryGridUrlState(
      gridUrlParamNames(),
      new Map([
        ["v", "1"],
        ["sort", "rank:desc:last"],
        ["q", "milk"],
        ["f", JSON.stringify(["&", ["done", "eq", true]])],
      ]),
    );
    const features = [
      filtering({
        columns: { done: { kind: "select", valueType: "boolean", options: [{ value: "true", label: "Done" }] } },
        debounceMs: 0,
      }),
      globalSearch({ debounceMs: 0 }),
      sorting(),
      pagination(),
      urlState({ state: address }),
    ];
    const withDone: readonly DataTableColumnDef<Task>[] = [
      ...columns,
      { id: "done", accessorFn: (task) => task.rank % 2 === 0, header: "Done" },
    ];
    // The server holds whether each task is done, which the browser computes for the column.
    const served = tasks.map((task: Task): Task & { readonly done: boolean } => ({ ...task, done: task.rank % 2 === 0 }));
    const html = renderToString(
      <ServedDataTable rows={served} columns={withDone} getRowId={(task) => task.id} aria-label="Tasks" features={features} />,
    );
    // Even milk tasks are done; the highest rank first.
    expect(html).toContain("Milk 28");
    expect(html).not.toContain("Bread 1");
    expect(html.indexOf("Milk 28")).toBeLessThan(html.indexOf("Milk 26"));

    const queries: GridQuery[] = [];
    const port: GridQueryPort<Task> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: (query: GridQuery): Promise<GridResult<GridPage<Task>, GridLoadError>> => {
        queries.push(query);
        return Promise.resolve(gridOk({ rows: tasks.slice(0, 2), total: 2, nextCursor: null }));
      },
    };
    render(<DataTable source={port} columns={withDone} getRowId={(task) => task.id} aria-label="Tasks" features={features} />);
    await waitFor(() => expect(rowIds()).toHaveLength(2));
    expect(queries).toHaveLength(1);
    expect(queries.at(0)).toMatchObject({
      sorting: [{ field: "rank", direction: "desc" }],
      search: "milk",
      filter: { kind: "group", combinator: "and", children: [{ field: "done", operator: "eq", value: true }] },
    });
    // What the address says is not written again.
    expect(address.history()).toHaveLength(1);
  });
});

describe("urlState defaults", () => {
  it("counts the consumer's first order as the default, with each column's place for empty values, so it is not written", async () => {
    const user = userEvent.setup();
    const withNulls: readonly DataTableColumnDef<Task>[] = columns.map((column) =>
      column.id === undefined && column.header === "Due" ? { ...column, meta: { nulls: "first" } } : column,
    );
    for (const ordered of [[sorting(), globalSearch({ debounceMs: 0 })], [globalSearch({ debounceMs: 0 })]]) {
      const address = createMemoryGridUrlState(
        gridUrlParamNames(),
        new Map([
          ["v", "1"],
          ["q", "milk"],
        ]),
      );
      render(
        <ServedDataTable
          rows={tasks}
          columns={withNulls}
          getRowId={(task) => task.id}
          aria-label="Tasks"
          features={[...ordered, urlState({ state: address })]}
          initialState={{
            sorting: [
              { id: "due", desc: true },
              { id: "rank", desc: false },
            ],
          }}
        />,
      );
      await user.clear(screen.getByRole("searchbox", { name: "Search rows" }));
      await waitFor(() => expect(Object.fromEntries(address.read())).toEqual({}));
      cleanup();
    }
  });
});
