// Widths a person sets are kept in the grid's preferences (spec §9): the DataTable's `columnSizing` slice is the
// preferences document's `columns.widths`, so a width dragged, typed or reset is there the next time the grid mounts.

import { createMemoryGridPreferencesStore, type GridPreferencesStore } from "@repo/ui-kit-logic";
import { columnSizing, type DataTableColumnDef, useDataTablePreferences } from "@repo/ui/components/data-table";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { describe, expect, it } from "vite-plus/test";

import { ServedDataTable } from "../../../../../test/served-data-table";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly city: string;
}

const people: readonly Person[] = [{ id: "1", name: "Aisha", city: "Lagos" }];
const columns: readonly DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "city", header: "City" },
];
const FEATURES = [columnSizing()];

/** The people table, its widths kept in `store`. */
function People({ store }: { readonly store: GridPreferencesStore }): React.JSX.Element {
  const { preferences, update } = useDataTablePreferences({ scope: { gridId: "people" }, columnIds: ["name", "city"], store });
  return (
    <ServedDataTable
      rows={people}
      columns={columns}
      getRowId={(person: Person): string => person.id}
      aria-label="People"
      features={FEATURES}
      columnSizing={preferences.columns.widths}
      onColumnSizingChange={(widths): void => update((current) => ({ ...current, columns: { ...current.columns, widths } }))}
    />
  );
}

/** A column's width, as its handle says. */
function width(name: string): string | null {
  return screen.getByRole("separator", { name: `Resize ${name}` }).getAttribute("aria-valuenow");
}

describe("DataTable column widths in preferences", () => {
  it("keeps a width set from the keyboard or the width field, and forgets it on reset", async () => {
    const user = userEvent.setup();
    const memory = createMemoryGridPreferencesStore();
    const saved: string[] = [];
    const store: GridPreferencesStore = {
      ...memory,
      set: (key: string, value: string): Promise<void> => {
        saved.push(value);
        return memory.set(key, value);
      },
    };
    const first = render(<People store={store} />);
    screen.getByRole("separator", { name: "Resize Name" }).focus();
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(width("Name")).toBe("200");
    await user.click(screen.getByRole("button", { name: "Options for City" }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Set width…" }));
    const field = within(await screen.findByRole("dialog")).getByRole("textbox", { name: "Width in pixels" });
    await user.clear(field);
    await user.type(field, "240{Enter}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    first.unmount();

    const second = render(<People store={store} />);
    await waitFor(() => expect(width("Name")).toBe("200"));
    expect(width("City")).toBe("240");
    await user.click(screen.getByRole("button", { name: "Options for City" }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Reset all widths" }));
    expect(width("Name")).toBe("150");
    second.unmount();
    // The reset was kept too: the last document saved names no width.
    await waitFor(() => expect(saved.at(-1)).toContain('"widths":{}'));
  });
});
