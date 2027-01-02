import type { GridPage, GridQuery } from "@repo/contracts";
import { gridOk, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { rowSelection } from "@repo/ui/internal/data-grid/features/row-selection/row-selection";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly locked?: boolean;
}

const people: readonly Person[] = [
  { id: "1", name: "Chen" },
  { id: "2", name: "Aisha" },
  { id: "3", name: "Bala", locked: true },
  { id: "4", name: "Dara" },
];
const columns: readonly DataTableColumnDef<Person>[] = [{ accessorKey: "name", header: "Name" }];
/** A person's id. */
const idOf = (person: Person): string => person.id;
/** A row's name, for the checkboxes' accessible names. */
const byName = rowSelection({ rowLabel: (row) => row.getValue<string>("name") });

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** The ids of the rows marked selected. */
function selectedRows(container: HTMLElement): readonly string[] {
  return [...container.querySelectorAll('tr[data-state="selected"]')].map((row) => row.getAttribute("data-row-id") ?? "");
}

/** Lets the microtask that sets the announcement run. */
async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

/** A read port that answers every query with `rows` and `total`. */
function portOf(rows: readonly Person[], total: number | null, queries: GridQuery[] = []): GridQueryPort<Person> {
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: total !== null },
    load: (query: GridQuery): Promise<GridResult<GridPage<Person>, GridLoadError>> => {
      queries.push(query);
      return Promise.resolve(gridOk({ rows, total, nextCursor: null }));
    },
  };
}

/** A toolbar search box that sets the grid's search, as a search feature would. */
const searchBox: DataTableFeature = {
  id: "testSearch",
  requires: [],
  tableFeatures: {},
  slots: {
    toolbarStart: (view) => (
      <input
        aria-label="Search"
        value={view.runtime.state.globalFilter}
        onChange={(event) => view.runtime.update("globalFilter", event.target.value, "user")}
      />
    ),
  },
};

describe("DataTable row selection", () => {
  it("ticks rows by click, marks them selected, announces the count and reports the slice", async () => {
    const user = userEvent.setup();
    const onRowSelectionChange = vi.fn();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[byName]}
        onRowSelectionChange={onRowSelectionChange}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Select all rows on this page" })).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    await settle();
    expect(screen.getByRole("checkbox", { name: "Select row Chen" })).toBeChecked();
    expect(selectedRows(container)).toEqual(["1"]);
    expect(announced(container)).toBe("1 row selected");
    expect(onRowSelectionChange).toHaveBeenLastCalledWith(
      { kind: "explicit", queryKey: "", ids: new Set(["1"]) },
      { slice: "rowSelection", source: "user" },
    );
    await user.click(screen.getByRole("checkbox", { name: "Select row Aisha" }));
    await settle();
    expect(announced(container)).toBe("2 rows selected");
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    await user.click(screen.getByRole("checkbox", { name: "Select row Aisha" }));
    await settle();
    expect(selectedRows(container)).toEqual([]);
    expect(announced(container)).toBe("No rows selected");
  });

  it("ticks the visible rows between two with Shift, skipping the rows that cannot be selected", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[rowSelection({ enableRow: (row) => row.getValue("name") !== "Bala" })]}
      />,
    );
    expect(screen.getByRole("checkbox", { name: "Select row 3" })).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Select row 1" }));
    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("checkbox", { name: "Select row 4" }));
    await user.keyboard("{/Shift}");
    await settle();
    expect(selectedRows(container)).toEqual(["1", "2", "4"]);
    expect(announced(container)).toBe("3 rows selected");
    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("checkbox", { name: "Select row 2" }));
    await user.keyboard("{/Shift}");
    expect(selectedRows(container)).toEqual(["1"]);
  });

  it("toggles a focused checkbox with Space, and a range with Shift and Space", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[byName]} />,
    );
    await user.tab();
    expect(screen.getByRole("checkbox", { name: "Select all rows on this page" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("checkbox", { name: "Select row Chen" })).toHaveFocus();
    await user.keyboard(" ");
    expect(selectedRows(container)).toEqual(["1"]);
    await user.tab();
    await user.tab();
    await user.keyboard("{Shift>} {/Shift}");
    expect(selectedRows(container)).toEqual(["1", "2", "3"]);
    await user.keyboard(" ");
    expect(selectedRows(container)).toEqual(["1", "2"]);
  });

  it("ticks the page from the header, with a dash for part of it, and unticks it", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[byName]} />,
    );
    const page = screen.getByRole("checkbox", { name: "Select all rows on this page" });
    expect(page).not.toBeChecked();
    await user.click(screen.getByRole("checkbox", { name: "Select row Dara" }));
    expect(page).toHaveAttribute("aria-checked", "mixed");
    await user.click(page);
    await settle();
    expect(page).toBeChecked();
    expect(selectedRows(container)).toEqual(["1", "2", "3", "4"]);
    expect(announced(container)).toBe("4 rows selected");
    // Every row of a local table is on the page, so nothing more matches.
    expect(container.querySelector('[data-slot="data-table-selection-banner"]')).toBeNull();
    await user.click(page);
    expect(selectedRows(container)).toEqual([]);
  });

  it("selects one row at a time in single mode, the header naming the column", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[rowSelection({ mode: "single" })]}
        initialState={{ rowSelection: { kind: "explicit", queryKey: "", ids: new Set(["9"]) } }}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Select" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Select all rows on this page" })).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Select row 1" }));
    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("checkbox", { name: "Select row 3" }));
    await user.keyboard("{/Shift}");
    await settle();
    expect(selectedRows(container)).toEqual(["3"]);
    expect(announced(container)).toBe("1 row selected");
    await user.click(screen.getByRole("checkbox", { name: "Select row 3" }));
    expect(selectedRows(container)).toEqual([]);
  });

  it("turns a full page into every matching row with a known total, and clears it", async () => {
    const user = userEvent.setup();
    const onRowSelectionChange = vi.fn();
    const { container } = render(
      <DataTable
        source={portOf(people.slice(0, 3), 1234)}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[byName]}
        onRowSelectionChange={onRowSelectionChange}
      />,
    );
    const page = await screen.findByRole("checkbox", { name: "Select all rows on this page" });
    await screen.findByRole("checkbox", { name: "Select row Chen" });
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    expect(container.querySelector('[data-slot="data-table-selection-banner"]')).toBeNull();
    await user.click(page);
    expect(screen.getByText("All 3 rows on this page are selected.")).toBeInTheDocument();
    const offer = screen.getByRole("button", { name: "Select all 1,234 matching rows" });
    await user.click(offer);
    await settle();
    expect(screen.getByText("All 1,234 matching rows are selected.")).toBeInTheDocument();
    expect(announced(container)).toBe("1,234 rows selected");
    expect(onRowSelectionChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: "all-matching", excluded: new Set([]), total: 1234 }),
      { slice: "rowSelection", source: "user" },
    );
    const clear = screen.getByRole("button", { name: "Clear selection" });
    expect(clear).toHaveFocus();
    await user.click(screen.getByRole("checkbox", { name: "Select row Aisha" }));
    expect(screen.getByText("1,233 matching rows are selected.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear selection" }));
    await settle();
    expect(selectedRows(container)).toEqual([]);
    expect(announced(container)).toBe("Selection cleared");
    expect(page).toHaveFocus();
    expect(container.querySelector('[data-slot="data-table-selection-banner"]')).toBeNull();
  });

  it("offers every matching row when the server does not count, and unticking the page clears it", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        source={portOf(people.slice(0, 2), null)}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[byName]}
      />,
    );
    const page = await screen.findByRole("checkbox", { name: "Select all rows on this page" });
    await screen.findByRole("checkbox", { name: "Select row Chen" });
    await user.click(page);
    await user.click(screen.getByRole("button", { name: "Select all matching rows" }));
    await settle();
    expect(screen.getByText("All matching rows are selected.")).toBeInTheDocument();
    expect(announced(container)).toBe("All matching rows selected");
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    expect(screen.getByText("All matching rows but the ones unticked are selected.")).toBeInTheDocument();
    expect(page).toHaveAttribute("aria-checked", "mixed");
    await user.click(page);
    await user.click(page);
    await settle();
    expect(selectedRows(container)).toEqual([]);
    expect(announced(container)).toBe("No rows selected");
  });

  it("resets the selection when the search changes", async () => {
    const user = userEvent.setup();
    const queries: GridQuery[] = [];
    const { container } = render(
      <DataTable
        source={portOf(people.slice(0, 2), 50, queries)}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[searchBox, byName]}
      />,
    );
    const page = await screen.findByRole("checkbox", { name: "Select all rows on this page" });
    await screen.findByRole("checkbox", { name: "Select row Chen" });
    await user.click(page);
    await user.click(screen.getByRole("button", { name: "Select all 50 matching rows" }));
    expect(selectedRows(container)).toEqual(["1", "2"]);
    await user.type(screen.getByRole("textbox", { name: "Search" }), "a");
    expect(queries.at(-1)?.search).toBe("a");
    expect(selectedRows(container)).toEqual([]);
    expect(container.querySelector('[data-slot="data-table-selection-banner"]')).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Select row Chen" }));
    await user.clear(screen.getByRole("textbox", { name: "Search" }));
    expect(selectedRows(container)).toEqual([]);
  });

  it("disables the header's checkbox when no row on the page can be selected", () => {
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[rowSelection({ enableRow: () => false, labels: { selectPage: "Pick the page" } })]}
      />,
    );
    expect(screen.getByRole("checkbox", { name: "Pick the page" })).toBeDisabled();
  });

  it("passes axe and renders on the server with the same markup", async () => {
    const element = (
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[byName]}
        initialState={{ rowSelection: { kind: "explicit", queryKey: "", ids: new Set(["2"]) } }}
      />
    );
    const { container, unmount } = render(element);
    expect(within(container).getByRole("checkbox", { name: "Select row Aisha" })).toBeChecked();
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain('data-state="selected"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });

  it("passes axe with the banner offering every matching row", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        source={portOf(people.slice(0, 2), 9)}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[byName]}
      />,
    );
    await screen.findByRole("checkbox", { name: "Select row Chen" });
    await user.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    expect(screen.getByRole("button", { name: "Select all 9 matching rows" })).toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
