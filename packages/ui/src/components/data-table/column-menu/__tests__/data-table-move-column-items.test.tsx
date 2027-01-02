import { type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { columnOrdering } from "@repo/ui/internal/data-grid/features/column-ordering/column-ordering";
import { columnPinningFeature, columnSizingFeature, columnVisibilityFeature } from "@tanstack/react-table";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly age: number;
  readonly team?: string;
}

const people: readonly Person[] = [{ id: "1", name: "Aisha", city: "Lagos", age: 31 }];
const columns: readonly DataTableColumnDef<Person>[] = [
  { id: "pick", header: "Pick", enableHiding: false, cell: () => "·" },
  { accessorKey: "name", header: "Name" },
  { accessorKey: "city", header: "City" },
  { accessorKey: "age", header: "Age" },
];
const idOf = (person: Person): string => person.id;

const pinning: DataTableFeature = {
  id: "columnPinning",
  requires: [],
  tableFeatures: { columnPinningFeature, columnSizingFeature, columnVisibilityFeature },
  tableOptions: { enableColumnPinning: true },
};

/** A toolbar button that shows the Team column again, as the Columns menu would. */
const revealTeam: DataTableFeature = {
  id: "revealTeam",
  requires: [],
  tableFeatures: {},
  slots: {
    toolbarStart: (view) => (
      <button type="button" onClick={() => view.runtime.update("columnVisibility", { city: false }, "user")}>
        Reveal
      </button>
    ),
  },
};

/** The column headers' names, in display order. */
function headers(): readonly string[] {
  return screen.getAllByRole("columnheader").map((header) => header.textContent ?? "");
}

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** The items of a column's header menu. */
async function menuOf(user: ReturnType<typeof userEvent.setup>, column: string): Promise<readonly string[]> {
  await user.click(screen.getByRole("button", { name: `Options for ${column}` }));
  const menu = await screen.findByRole("menu");
  return within(menu)
    .getAllByRole("menuitem")
    .map((item) => item.textContent ?? "");
}

describe("Move left and Move right in the header menu", () => {
  it("lists only the moves that can happen, and moves past the next column with an announcement", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[columnOrdering()]} />,
    );
    expect(screen.queryByRole("button", { name: "Options for Pick" })).toBeNull();
    expect(await menuOf(user, "Name")).toEqual(["Move right"]);
    await user.click(screen.getByRole("menuitem", { name: "Move right" }));
    expect(headers()).toEqual(["Pick", "City", "Name", "Age"]);
    expect(announced(container)).toBe("Name moved to position 2 of 3");
    await waitFor(() => expect(screen.getByRole("button", { name: "Options for Name" })).toHaveFocus());
    expect(await menuOf(user, "Name")).toEqual(["Move left", "Move right"]);
    await user.keyboard("{Escape}");
    expect(await menuOf(user, "Age")).toEqual(["Move left"]);
    await user.click(screen.getByRole("menuitem", { name: "Move left" }));
    expect(headers()).toEqual(["Pick", "City", "Age", "Name"]);
  });

  it("swaps the screen's sides in a right-to-left table, read from the page or given", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <div dir="rtl">
        <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[columnOrdering()]} />
      </div>,
    );
    expect(await menuOf(user, "Name")).toEqual(["Move left"]);
    await user.click(screen.getByRole("menuitem", { name: "Move left" }));
    expect(headers()).toEqual(["Pick", "City", "Name", "Age"]);
    unmount();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[columnOrdering({ direction: "rtl" })]}
      />,
    );
    expect(await menuOf(user, "Age")).toEqual(["Move right"]);
  });

  it("moves within the pinned block, past hidden columns, and offers nothing to a column alone in its block", async () => {
    const user = userEvent.setup();
    render(
      <ServedDataTable
        rows={people}
        columns={[...columns, { accessorKey: "team", header: "Team" }]}
        getRowId={idOf}
        aria-label="People"
        features={[pinning, columnOrdering(), revealTeam]}
        initialState={{ columnPinning: { start: ["age"], end: [] }, columnVisibility: { city: false, team: false } }}
      />,
    );
    expect(headers()).toEqual(["Age", "Pick", "Name"]);
    expect(screen.queryByRole("button", { name: "Options for Age" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Options for Name" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Reveal" }));
    expect(headers()).toEqual(["Age", "Pick", "Name", "Team"]);
    expect(await menuOf(user, "Name")).toEqual(["Move right"]);
    await user.click(screen.getByRole("menuitem", { name: "Move right" }));
    expect(headers()).toEqual(["Age", "Pick", "Team", "Name"]);
    expect(screen.queryByRole("button", { name: "Options for Age" })).toBeNull();
  });

  it("passes axe with the menu open and renders on the server with the same markup", async () => {
    const user = userEvent.setup();
    const element = (
      <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[columnOrdering()]} />
    );
    const { container, unmount } = render(element);
    await menuOf(user, "City");
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain("Options for City");
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
