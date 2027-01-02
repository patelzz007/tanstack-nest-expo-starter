// A records task from the keyboard alone (#51, plan 12.3; spec §11.6): search, sort, select, open and close the row
// actions and the density menu, and resize a column, reaching every control with Tab. Each step is said once through
// the table's one polite region, focus comes back to the control that opened a menu, nothing traps focus, and axe
// passes at the end.
import { type DataTableColumnDef, recordsPreset } from "@repo/ui/components/data-table";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly team: string;
}

const people: readonly Person[] = ["Chen", "Aisha", "Bala", "Dewi", "Emre", "Farah"].map(
  (name: string, index: number): Person => ({ id: `p${String(index)}`, name, team: index % 2 === 0 ? "Ops" : "Sales" }),
);
const columns: readonly DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "team", header: "Team" },
];
/** A person's id. */
const idOf = (person: Person): string => person.id;

/** Presses Tab until `target` has focus, failing after `limit` presses: the control is reachable from the keyboard. */
async function tabTo(user: UserEvent, target: HTMLElement, limit = 40): Promise<void> {
  for (let press = 0; press < limit && document.activeElement !== target; press += 1) await user.tab();
  expect(target).toHaveFocus();
}

/** The body rows' names, in order: the text of each row's Name cell. */
function names(): readonly string[] {
  const at = [...document.querySelectorAll("thead th")].findIndex((header) => header.textContent.startsWith("Name"));
  return [...document.querySelectorAll("tbody tr[data-row-id]")].map((row) => row.children.item(at)?.textContent ?? "");
}

describe("a records table from the keyboard alone", () => {
  it("searches, sorts, selects, opens and closes its menus and resizes, saying each step once", async () => {
    const user = userEvent.setup();
    const edit = vi.fn();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={recordsPreset({
          mobileCards: false,
          globalSearch: { debounceMs: 0 },
          rowSelection: { rowLabel: (row) => row.getValue<string>("name") },
          rowActions: {
            actions: [{ id: "edit", label: "Edit", onSelect: (row) => edit(row.id) }],
            rowLabel: (row) => row.getValue<string>("name"),
          },
        })}
      />,
    );
    const region = container.querySelector<HTMLElement>('[data-slot="data-table-announcer"]');
    if (region === null) throw new Error("no announcer");
    const said: string[] = [];
    const observer = new MutationObserver((): void => {
      if (region.textContent !== "") said.push(region.textContent);
    });
    observer.observe(region, { childList: true, characterData: true, subtree: true });

    await tabTo(user, screen.getByRole("searchbox", { name: "Search rows" }));
    await user.keyboard("Ops");
    await waitFor(() => expect(names()).toEqual(["Chen", "Bala", "Emre"]));
    await waitFor(() => expect(region).toHaveTextContent("3 rows match"));

    // The grid is one Tab stop; the arrows move inside it, Enter goes into a cell with several controls, Tab moves
    // between them and Escape comes back out (DATA-TABLE.md, the keyboard model).
    await tabTo(user, screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(screen.getByRole("columnheader", { name: /^Name/u }));
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: /^Name, Sort/u })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(names()).toEqual(["Bala", "Chen", "Emre"]);
    await waitFor(() => expect(region).toHaveTextContent("Sorted by Name, ascending"));
    const handle = screen.getByRole("separator", { name: "Resize Name" });
    const width = Number(handle.getAttribute("aria-valuenow"));
    await user.keyboard("{Tab}");
    expect(handle).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(Number(handle.getAttribute("aria-valuenow"))).toBeGreaterThan(width);
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(screen.getByRole("columnheader", { name: /^Name/u }));

    await user.keyboard("{ArrowDown}{ArrowLeft}");
    const select = screen.getByRole("checkbox", { name: "Select row Bala" });
    expect(select).toHaveFocus();
    await user.keyboard(" ");
    expect(select).toBeChecked();

    await user.keyboard("{End}");
    const actions = screen.getByRole("button", { name: "Actions for Bala" });
    expect(actions).toHaveFocus();
    await user.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    await waitFor(() => expect(within(menu).getByRole("menuitem", { name: "Edit" })).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(actions).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "Edit" })).toHaveFocus());
    await user.keyboard("{Enter}");
    expect(edit).toHaveBeenCalledWith("p2");
    await waitFor(() => expect(actions).toHaveFocus());

    // No trap: Tab from a cell leaves the grid.
    await user.keyboard("{Tab}");
    expect(screen.getByRole("grid", { name: "People" }).contains(document.activeElement)).toBe(false);

    const density = screen.getByRole("button", { name: "Density" });
    await tabTo(user, density);
    await user.keyboard("{Enter}");
    // A menu opened from the keyboard moves focus to its first item, Compact, once it has opened. An arrow key pressed
    // before then would land on whatever had focus, so the test waits for that focus rather than pressing keys.
    const compact = within(await screen.findByRole("menu")).getByRole("menuitemradio", { name: "Compact" });
    await waitFor(() => expect(compact).toHaveFocus());
    await user.keyboard("{Enter}");
    await waitFor(() => expect(region).toHaveTextContent("Row density set to Compact"));
    await waitFor(() => expect(density).toHaveFocus());

    observer.disconnect();
    expect(said).toEqual([...new Set(said)]);
    expect(said).toEqual(expect.arrayContaining(["3 rows match", "Sorted by Name, ascending", "Row density set to Compact"]));
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
