import type { GridFacetRequest, GridFacets, GridPage, GridQuery } from "@repo/contracts";
import {
  createMemoryGridWarnings,
  gridErr,
  gridOk,
  type GridCallOptions,
  type GridFacetPort,
  type GridLoadError,
  type GridQueryPort,
  type GridResult,
} from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table/data-table";
import { faceting } from "@repo/ui/internal/data-grid/features/faceting/faceting";
import { useGridFacetCounts } from "@repo/ui/internal/data-grid/features/faceting/faceting-context";
import { filterBuilder } from "@repo/ui/internal/data-grid/features/filter-builder/filter-builder";
import { GRID_FILTER_TREE_ID } from "@repo/ui/internal/data-grid/features/filter-builder/filter-tree-slice";
import { filtering } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import { globalSearch } from "@repo/ui/internal/data-grid/features/global-search/global-search";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../test/axe";
import { fakeGrid } from "../../../../../../test/grid-fake";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly tags: readonly string[];
  readonly points: number;
}

const tasks: readonly Task[] = [
  { id: "1", title: "Buy milk", status: "open", tags: ["home", "shop"], points: 1 },
  { id: "2", title: "Walk the dog", status: "done", tags: ["home"], points: 2 },
  { id: "3", title: "Write the report", status: "open", tags: ["work", "work"], points: 3 },
  { id: "4", title: "Read the report", status: "done", tags: [], points: 5 },
];
const columns: readonly DataTableColumnDef<Task>[] = [
  { accessorKey: "title", header: "Title" },
  { accessorKey: "status", header: "Status" },
  { accessorFn: (task) => [...task.tags], id: "tags", header: "Tags" },
  { accessorKey: "points", header: "Points" },
  { id: "owner", accessorFn: () => null, header: "Owner" },
];
const STATUS = [
  { value: "open", label: "Open" },
  { value: "done", label: "Done" },
];
const TAGS = [
  { value: "home", label: "Home" },
  { value: "shop", label: "Shop" },
  { value: "work", label: "Work" },
];
const filters = filtering({
  columns: { status: { kind: "select", options: STATUS }, tags: { kind: "multi-select", options: TAGS } },
  timeZone: "UTC",
});

/** The server the tables of local-count tests read, its counts through the engine the API runs. */
const served = fakeGrid(tasks, { keepOrder: true });

afterEach(() => {
  cleanup();
});

/** The options of the open Status list, as their names read. */
async function statusOptions(user: ReturnType<typeof userEvent.setup>): Promise<readonly string[]> {
  await user.click(screen.getByRole("combobox", { name: /Status/u }));
  await waitFor(() => expect(screen.getAllByRole("option").length).toBeGreaterThan(0));
  const names = screen.getAllByRole("option").map((option) => option.textContent);
  await user.keyboard("{Escape}");
  return names;
}

/** The Tags options as their names read: "Home (2)", in the label pack's words, or "Home" where nothing is counted. */
async function tagOptions(user: ReturnType<typeof userEvent.setup>): Promise<readonly string[]> {
  await user.click(screen.getByRole("button", { name: /^Tags/u }));
  const dialog = await screen.findByRole("dialog");
  const names = within(dialog)
    .getAllByRole("button", { pressed: false })
    .filter((option) => option.dataset.slot === "data-table-filter-option")
    .map((option) => option.getAttribute("aria-label") ?? option.textContent);
  await user.keyboard("{Escape}");
  return names;
}

describe("faceting over the server's counts", () => {
  it("counts each column's options without its own filter, under the search and the other filters", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        source={served.source}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={[filters, globalSearch({ debounceMs: 0 }), faceting({ port: served.facets })]}
        initialState={{ columnFilters: [{ id: "status", value: ["open"] }] }}
      />,
    );
    // The status filter leaves its own options countable (every task), and narrows the tags' counts to the open tasks.
    expect(await statusOptions(user)).toEqual(["All (4)", "Open (2)", "Done (2)"]);
    expect(await tagOptions(user)).toEqual(["Home (1)", "Shop (1)", "Work (1)"]);
    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), "report");
    await waitFor(async () => expect(await statusOptions(user)).toEqual(["All (2)", "Open (1)", "Done (1)"]));
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("counts the rows the filter builder's tree matches, each column without its own conditions", async () => {
    const user = userEvent.setup();
    render(
      <DataTable
        source={served.source}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={[
          filters,
          filterBuilder({
            columns: { status: { kind: "enum", options: STATUS }, points: { kind: "number" } },
            timeZone: "UTC",
          }),
          faceting({ port: served.facets, columns: ["status", "tags"] }),
        ]}
        initialState={{
          columnFilters: [
            {
              id: GRID_FILTER_TREE_ID,
              value: {
                kind: "group",
                combinator: "and",
                children: [
                  { kind: "condition", field: "status", operator: "eq", value: "done" },
                  { kind: "condition", field: "points", operator: "gte", value: 2 },
                ],
              },
            },
          ],
        }}
      />,
    );
    // Status leaves out its own "status is done", so it counts the tasks of 2 points or more: one open, two done.
    expect(await statusOptions(user)).toEqual(["All (3)", "Open (1)", "Done (2)"]);
    expect(await tagOptions(user)).toEqual(["Home (1)", "Shop", "Work"]);
  });

  it("renders the same counts on the server", () => {
    const element = (
      <DataTable
        source={served.source}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={[filters, faceting({ port: served.facets })]}
      />
    );
    expect(renderToString(element)).toContain("Status");
  });
});

/** A server table over `tasks`, every page of all the rows. */
const serverPort: GridQueryPort<Task> = {
  capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
  load: async (_query: GridQuery): Promise<GridResult<GridPage<Task>, GridLoadError>> =>
    gridOk({ rows: [...tasks], total: tasks.length, nextCursor: null }),
};

/** A facet port whose answers the test gives, one request at a time. */
function heldFacetPort(): {
  readonly port: GridFacetPort;
  readonly asked: () => readonly { readonly request: GridFacetRequest; readonly signal: AbortSignal | undefined }[];
  answer(index: number, result: GridResult<GridFacets, GridLoadError>): Promise<void>;
} {
  const pending: {
    request: GridFacetRequest;
    signal: AbortSignal | undefined;
    settle: (result: GridResult<GridFacets, GridLoadError>) => void;
  }[] = [];
  return {
    port: {
      facets: (request: GridFacetRequest, call: GridCallOptions): Promise<GridResult<GridFacets, GridLoadError>> =>
        new Promise((settle) => {
          pending.push({ request, signal: call.signal, settle });
        }),
    },
    asked: () => pending.map(({ request, signal }) => ({ request, signal })),
    answer: async (index, result): Promise<void> => {
      await act(async (): Promise<void> => {
        pending.at(index)?.settle(result);
        await Promise.resolve();
      });
    },
  };
}

const facetsOf = (open: number, done: number): GridFacets => ({
  facets: [
    {
      field: "status",
      values: [
        { value: "open", count: open },
        { value: "done", count: done },
        { value: null, count: 1 },
      ],
      otherCount: 0,
    },
  ],
});

/** Shows the status counts the faceting feature shares. */
function StatusCounts(): React.JSX.Element {
  const facet = useGridFacetCounts("status");
  return <output data-testid="counts">{facet === null ? "none" : `${facet.counts.get("open")}/${facet.total}`}</output>;
}

describe("faceting on a server table", () => {
  it("asks the port with the grid's filter and search, cancels the request before, and shows only the latest answer", async () => {
    const user = userEvent.setup();
    const held = heldFacetPort();
    const warnings = createMemoryGridWarnings();
    render(
      <DataTable
        source={serverPort}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        warnings={warnings}
        features={[
          filters,
          globalSearch({ debounceMs: 0 }),
          faceting({ port: held.port, columns: ["status"] }),
          {
            id: "probe",
            requires: [],
            tableFeatures: {},
            slots: { footer: () => <StatusCounts /> },
          },
        ]}
      />,
    );
    await waitFor(() => expect(held.asked()).toHaveLength(1));
    expect(held.asked().at(0)?.request).toEqual({ match: { filter: null, search: "" }, fields: ["status"] });
    await held.answer(0, gridOk(facetsOf(2, 2)));
    expect(screen.getByTestId("counts")).toHaveTextContent("2/5");

    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), "r");
    await waitFor(() => expect(held.asked()).toHaveLength(2));
    expect(held.asked().at(1)?.request.match.search).toBe("r");
    // Counts of an older request are not shown while the new one is asked for.
    expect(screen.getByTestId("counts")).toHaveTextContent("none");
    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), "e");
    await waitFor(() => expect(held.asked()).toHaveLength(3));
    expect(held.asked().at(1)?.signal?.aborted).toBe(true);
    // The cancelled request answers late: it is ignored.
    await held.answer(1, gridOk(facetsOf(9, 9)));
    expect(screen.getByTestId("counts")).toHaveTextContent("none");
    await held.answer(2, gridOk(facetsOf(1, 0)));
    expect(screen.getByTestId("counts")).toHaveTextContent("1/2");

    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), "x");
    await waitFor(() => expect(held.asked()).toHaveLength(4));
    await held.answer(3, gridErr({ code: "unavailable", message: "offline" }));
    expect(screen.getByTestId("counts")).toHaveTextContent("none");
    expect(warnings.list().map((warning) => warning.subject)).toContain("faceting");
  });

  it("shows no counts without a port, and asks a server for no more columns than the wire allows", async () => {
    const held = heldFacetPort();
    const warnings = createMemoryGridWarnings();
    const many = Array.from({ length: 25 }, (_, index) => `c${index}`);
    render(
      <DataTable
        source={serverPort}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        warnings={warnings}
        features={[filters, faceting({ port: held.port, columns: many })]}
      />,
    );
    await waitFor(() => expect(held.asked()).toHaveLength(1));
    expect(held.asked().at(0)?.request.fields.length).toBeLessThan(many.length);
    expect(warnings.list().map((warning) => [warning.code, warning.subject])).toContainEqual(["invalid-option", "faceting"]);
    cleanup();

    const user = userEvent.setup();
    render(
      <DataTable
        source={serverPort}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={[filters, faceting()]}
      />,
    );
    await waitFor(() => expect(screen.getByRole("combobox", { name: /Status/u })).toBeInTheDocument());
    expect(await statusOptions(user)).toEqual(["All", "Open", "Done"]);
  });

  it("asks nothing when no column is faceted", async () => {
    const held = heldFacetPort();
    render(
      <DataTable
        source={serverPort}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={[filtering(), faceting({ port: held.port })]}
      />,
    );
    await waitFor(() => expect(screen.getByRole("table")).toBeInTheDocument());
    expect(held.asked()).toEqual([]);
    expect(within(screen.getByRole("table")).getAllByRole("row").length).toBeGreaterThan(0);
  });
});

describe("faceting without the filtering feature", () => {
  it("counts the columns it is given for any control that reads them, and none by default", async () => {
    function TagsCounts(): React.JSX.Element {
      const tags = useGridFacetCounts("tags");
      const status = useGridFacetCounts("status");
      return <output data-testid="counts">{`${tags?.counts.get("work")}/${tags?.total}/${status === null}`}</output>;
    }
    const probe = { id: "probe", requires: [], tableFeatures: {}, slots: { footer: () => <TagsCounts /> } };
    render(
      <DataTable
        source={served.source}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={[faceting({ port: served.facets, columns: ["tags"] }), probe]}
      />,
    );
    // A list counts each of its values once per row; the total is what the server counted, a list's values each.
    await waitFor(() => expect(screen.getByTestId("counts")).toHaveTextContent("1/5/true"));
    cleanup();
    render(
      <DataTable
        source={served.source}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={[faceting({ port: served.facets }), probe]}
      />,
    );
    expect(screen.getByTestId("counts")).toHaveTextContent("undefined/undefined/true");
  });
});
