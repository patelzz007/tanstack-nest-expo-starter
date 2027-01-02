import type { GridPage, GridQuery } from "@repo/contracts";
import { createMemoryGridWarnings, gridOk, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { filtering, type FilteringOptions } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import type { ColumnFiltersState } from "@tanstack/react-table";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly tag: string;
  readonly due: number;
}

const tasks: readonly Task[] = [
  { id: "1", title: "Buy milk", status: "open", tag: "home", due: Date.parse("2027-01-04T03:00:00Z") },
  { id: "2", title: "Walk the dog", status: "done", tag: "home", due: Date.parse("2027-01-10T03:00:00Z") },
  { id: "3", title: "Write report", status: "open", tag: "work", due: Date.parse("2027-01-20T03:00:00Z") },
];
const columns: readonly DataTableColumnDef<Task>[] = [
  { accessorKey: "title", header: "Title" },
  { accessorKey: "status", header: "Status" },
  { accessorKey: "tag", header: "Tag" },
  { accessorKey: "due", header: "Due", meta: { label: "Due date" } },
];
/** A task's id. */
const idOf = (task: Task): string => task.id;

const editors: FilteringOptions["columns"] = {
  title: { kind: "text" },
  status: {
    kind: "select",
    options: [
      { value: "open", label: "Open" },
      { value: "done", label: "Done" },
    ],
  },
  tag: {
    kind: "multi-select",
    label: "Tags",
    options: [
      { value: "home", label: "Home" },
      { value: "work", label: "Work" },
    ],
  },
  due: { kind: "date-range" },
};

/** The ids of the body rows on screen. */
function rowIds(): readonly string[] {
  return screen.getAllByRole("row").flatMap((row) => {
    const id = row.getAttribute("data-row-id");
    return id === null ? [] : [id];
  });
}

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** Picks an option of an open Base UI select. */
function pick(name: string): void {
  const option = screen.getByRole("option", { name });
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  });
}

/** Renders the tasks with every kind of filter. */
function renderTasks(onColumnFiltersChange = vi.fn(), initial: ColumnFiltersState = []): { readonly container: HTMLElement } {
  return render(
    <ServedDataTable
      rows={tasks}
      columns={columns}
      getRowId={idOf}
      aria-label="Tasks"
      features={[filtering({ columns: editors, timeZone: "Asia/Kuala_Lumpur", debounceMs: 0 })]}
      initialState={{ columnFilters: initial }}
      onColumnFiltersChange={onColumnFiltersChange}
    />,
  );
}

describe("DataTable column filters", () => {
  it("narrows by text after typing pauses, marks the header and says how many rows match", async () => {
    const user = userEvent.setup();
    const { container } = renderTasks();
    const field = screen.getByRole("searchbox", { name: "Filter Title" });
    await user.type(field, "  MILK ");
    await waitFor(() => expect(rowIds()).toEqual(["1"]));
    expect(screen.getByRole("columnheader", { name: "Title, filtered" })).toBeInTheDocument();
    await waitFor(() => expect(announced(container)).toBe("1 row matches"));
    await user.click(screen.getByRole("button", { name: "Clear the Title filter" }));
    expect(rowIds()).toEqual(["1", "2", "3"]);
    expect(field).toHaveFocus();
    await user.type(field, "o");
    await waitFor(() => expect(rowIds()).toEqual(["2", "3"]));
    await user.keyboard("{Escape}");
    expect(rowIds()).toEqual(["1", "2", "3"]);
    expect(field).toHaveValue("");
    await user.keyboard("{Escape}");
    expect(screen.getByRole("columnheader", { name: "Title" })).toBeInTheDocument();
  });

  it("narrows to one choice of a select, kept as a list of one, and back to all", () => {
    const onColumnFiltersChange = vi.fn();
    renderTasks(onColumnFiltersChange);
    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Status/u })));
    pick("Done");
    expect(rowIds()).toEqual(["2"]);
    expect(onColumnFiltersChange).toHaveBeenLastCalledWith([{ id: "status", value: ["done"] }], {
      slice: "columnFilters",
      source: "user",
    });
    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Status/u })));
    pick("All");
    expect(rowIds()).toEqual(["1", "2", "3"]);
  });

  it("narrows to any of several choices, and clears them", async () => {
    const user = userEvent.setup();
    renderTasks();
    await user.click(screen.getByRole("button", { name: "Tags" }));
    await user.click(screen.getByRole("button", { name: "Work" }));
    expect(rowIds()).toEqual(["3"]);
    await user.click(screen.getByRole("button", { name: "Home" }));
    expect(rowIds()).toEqual(["1", "2", "3"]);
    await user.click(screen.getByRole("button", { name: "Clear the Tags filter" }));
    expect(screen.getByRole("columnheader", { name: "Tag" })).toBeInTheDocument();
  });

  it("narrows to a range of days in the viewer's zone, as instants", async () => {
    const user = userEvent.setup();
    const onColumnFiltersChange = vi.fn();
    const kualaLumpurDay = (day: string): number => Date.parse(`${day}T00:00:00+08:00`);
    renderTasks(onColumnFiltersChange, [
      { id: "due", value: { from: kualaLumpurDay("2027-01-04"), to: kualaLumpurDay("2027-01-11") } },
    ]);
    expect(rowIds()).toEqual(["1", "2"]);
    const trigger = screen.getByRole("button", { name: /Due date/u });
    expect(trigger).toHaveTextContent("Jan 4, 2027 – Jan 10, 2027");
    await user.click(trigger);
    const day = (date: string): HTMLElement => {
      const button = document.querySelector<HTMLElement>(`button[data-day="${date}"]`);
      if (button === null) throw new Error(`no ${date}`);
      return button;
    };
    await user.click(day("2027-01-20"));
    expect(onColumnFiltersChange).toHaveBeenLastCalledWith(
      [{ id: "due", value: { from: kualaLumpurDay("2027-01-04"), to: kualaLumpurDay("2027-01-21") } }],
      { slice: "columnFilters", source: "user" },
    );
    await user.click(screen.getByRole("button", { name: "Clear dates" }));
    expect(onColumnFiltersChange).toHaveBeenLastCalledWith([], { slice: "columnFilters", source: "user" });
  });

  it("is operated from the keyboard: the select's list and the multi-select's options", async () => {
    const user = userEvent.setup();
    renderTasks();
    screen.getByRole("combobox", { name: /Status/u }).focus();
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(screen.getByRole("option", { name: "Done" })).toBeInTheDocument());
    // The list opens asynchronously; step down until "Done" is the highlighted option, whatever the first key found.
    const done = screen.getByRole("option", { name: "Done" });
    for (let step = 0; step < 4 && !done.hasAttribute("data-highlighted"); step += 1) {
      await user.keyboard("{ArrowDown}");
    }
    expect(done).toHaveAttribute("data-highlighted");
    await user.keyboard("{Enter}");
    expect(rowIds()).toEqual(["2"]);
    screen.getByRole("button", { name: "Tags" }).focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Tags" })).toHaveFocus());
    await user.tab();
    await user.keyboard(" ");
    expect(screen.getByRole("button", { name: "Home" })).toHaveAttribute("aria-pressed", "true");
    expect(rowIds()).toEqual(["2"]);
  });

  it("clears every filter at once, says so, and keeps focus in the filters", async () => {
    const user = userEvent.setup();
    const { container } = renderTasks(vi.fn(), [
      { id: "status", value: ["open"] },
      { id: "title", value: "write" },
    ]);
    expect(rowIds()).toEqual(["3"]);
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(rowIds()).toEqual(["1", "2", "3"]);
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
    expect(screen.getByRole("searchbox", { name: "Filter Title" })).toHaveFocus();
    await waitFor(() => expect(announced(container)).toBe("Every filter was removed. 3 rows match"));
  });

  it("warns about a filter for a column the table does not have, and shows no bar without filters", () => {
    const warnings = createMemoryGridWarnings();
    const { container } = render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={idOf}
        aria-label="Tasks"
        warnings={warnings}
        features={[filtering({ columns: { owner: { kind: "text" } } })]}
      />,
    );
    expect(warnings.list().map((warning) => [warning.code, warning.subject])).toEqual([["filter-without-column", "owner"]]);
    expect(container.querySelector('[data-slot="data-table-filters"]')).toBeNull();
  });

  it("passes axe and renders on the server with the same markup", async () => {
    const element = (
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={idOf}
        aria-label="Tasks"
        features={[filtering({ columns: editors })]}
        initialState={{
          columnFilters: [
            { id: "status", value: ["open"] },
            { id: "tag", value: ["home", "work", "x"] },
            { id: "due", value: { from: Date.parse("2027-01-01T00:00:00Z"), to: null } },
          ],
        }}
      />
    );
    const { container, unmount } = render(element);
    expect(within(screen.getByRole("group", { name: "Filters" })).getByRole("combobox")).toHaveTextContent("Open");
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain("Jan 1, 2027 – …");
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});

type Answer = GridResult<GridPage<Task>, GridLoadError>;

/** A read port and the loads it was asked for. */
interface ManualPort extends GridQueryPort<Task> {
  readonly calls: { readonly query: GridQuery; answer(result: Answer): Promise<void> }[];
}

/** A read port whose loads the test answers. */
function manualPort(): ManualPort {
  const calls: { readonly query: GridQuery; answer(result: Answer): Promise<void> }[] = [];
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    calls,
    load: (query) =>
      new Promise<Answer>((resolve) => {
        calls.push({
          query,
          answer: async (result: Answer): Promise<void> => {
            await act(async () => {
              resolve(result);
              await Promise.resolve();
            });
          },
        });
      }),
  };
}

describe("DataTable column filters on a server table", () => {
  it("sends text as 'contains' and choices as 'in', and says how many rows match once they load", async () => {
    const user = userEvent.setup();
    const port = manualPort();
    const { container } = render(
      <DataTable
        source={port}
        columns={columns}
        getRowId={idOf}
        aria-label="Tasks"
        features={[filtering({ columns: editors, debounceMs: 0 })]}
        initialState={{ columnFilters: [{ id: "tag", value: ["work"] }] }}
      />,
    );
    await port.calls.at(-1)?.answer(gridOk({ rows: tasks, total: 3, nextCursor: null }));
    await user.type(screen.getByRole("searchbox", { name: "Filter Title" }), "re");
    await waitFor(() =>
      expect(port.calls.at(-1)?.query.filter).toEqual({
        kind: "group",
        combinator: "and",
        children: [
          { kind: "condition", field: "tag", operator: "in", values: ["work"] },
          { kind: "condition", field: "title", operator: "contains", value: "re" },
        ],
      }),
    );
    expect(announced(container)).toBe("");
    await port.calls.at(-1)?.answer(gridOk({ rows: tasks.slice(2), total: null, nextCursor: null }));
    await waitFor(() => expect(announced(container)).toBe("The rows were filtered"));
  });
});
