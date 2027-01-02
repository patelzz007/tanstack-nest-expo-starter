import { type DataTableColumnDef } from "@repo/ui/components/data-table";
import { columnVisibility } from "@repo/ui/internal/data-grid/features/column-visibility/column-visibility";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly age: number;
}

const people: readonly Person[] = [
  { id: "1", name: "Aisha", city: "Lagos", age: 31 },
  { id: "2", name: "Bala", city: "Kano", age: 25 },
];
const columns: readonly DataTableColumnDef<Person>[] = [
  { id: "pick", header: "Pick", enableHiding: false, cell: () => "·" },
  { accessorKey: "name", header: "Name", enableHiding: false },
  { accessorKey: "city", header: "City" },
  { accessorKey: "age", header: "Age", meta: { label: "Age in years" } },
];
const idOf = (person: Person): string => person.id;

/** The column headers' names, left to right. */
function headers(): readonly string[] {
  return screen.getAllByRole("columnheader").map((header) => header.textContent ?? "");
}

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** Opens the Columns menu. */
async function openColumns(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: "Columns" }));
  return screen.findByRole("menu");
}

describe("DataTable Columns menu", () => {
  it("lists the data columns ticked when shown, hides and shows them, and stays open", async () => {
    const user = userEvent.setup();
    const onColumnVisibilityChange = vi.fn();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[columnVisibility({ headerMenu: false })]}
        onColumnVisibilityChange={onColumnVisibilityChange}
      />,
    );
    const menu = await openColumns(user);
    const items = within(menu).getAllByRole("menuitemcheckbox");
    expect(items.map((item) => item.textContent)).toEqual(["Name", "City", "Age in years"]);
    expect(items.map((item) => item.getAttribute("aria-checked"))).toEqual(["true", "true", "true"]);
    expect(within(menu).getByRole("menuitemcheckbox", { name: "Name" })).toHaveAttribute("aria-disabled", "true");
    expect(within(menu).getByRole("menuitem", { name: "Show all" })).toHaveAttribute("aria-disabled", "true");
    await user.click(within(menu).getByRole("menuitemcheckbox", { name: "City" }));
    expect(headers()).toEqual(["Pick", "Name", "Age"]);
    expect(onColumnVisibilityChange).toHaveBeenLastCalledWith({ city: false }, { slice: "columnVisibility", source: "user" });
    expect(announced(container)).toBe("City hidden. Show it again from the Columns menu");
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitemcheckbox", { name: "City" })).toHaveAttribute("aria-checked", "false");
    await user.click(within(menu).getByRole("menuitemcheckbox", { name: "City" }));
    expect(headers()).toEqual(["Pick", "Name", "City", "Age"]);
    expect(announced(container)).toBe("City shown");
  });

  it("keeps the last visible column, saying why, and brings every column back with Show all", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={[
          { id: "pick", header: "Pick", enableHiding: false, cell: () => "·" },
          { accessorKey: "city", header: "City" },
          { accessorKey: "age", header: "Age", meta: { label: "Age in years" } },
          { accessorKey: "name", header: "Name" },
        ]}
        getRowId={idOf}
        aria-label="People"
        features={[columnVisibility({ headerMenu: false })]}
        initialState={{ columnVisibility: { name: false, city: false } }}
      />,
    );
    expect(headers()).toEqual(["Pick", "Age"]);
    const menu = await openColumns(user);
    const age = within(menu).getByRole("menuitemcheckbox", { name: "Age in years" });
    expect(age).toHaveAttribute("aria-disabled", "true");
    expect(age).toHaveAccessibleDescription("One column must stay visible");
    await user.click(age);
    expect(headers()).toEqual(["Pick", "Age"]);
    await user.click(within(menu).getByRole("menuitem", { name: "Show all" }));
    expect(headers()).toEqual(["Pick", "City", "Age", "Name"]);
    expect(announced(container)).toBe("All columns shown");
  });

  it("is operated from the keyboard: Enter opens, arrows move, Space toggles, Escape returns focus", async () => {
    const user = userEvent.setup();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[columnVisibility({ headerMenu: false })]}
      />,
    );
    await user.tab();
    expect(screen.getByRole("button", { name: "Columns" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await screen.findByRole("menu");
    // The first column cannot be hidden, so the menu opens on the second.
    await waitFor(() => expect(screen.getByRole("menuitemcheckbox", { name: "City" })).toHaveFocus());
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(screen.getByRole("menuitemcheckbox", { name: "Age in years" })).toHaveFocus());
    await user.keyboard(" ");
    expect(headers()).toEqual(["Pick", "Name", "City"]);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.getByRole("button", { name: "Columns" })).toHaveFocus());
  });

  it("passes axe with its menu open and renders on the server with the same markup", async () => {
    const user = userEvent.setup();
    const element = (
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[columnVisibility()]}
        initialState={{ columnVisibility: { age: false } }}
      />
    );
    const { container, unmount } = render(element);
    await openColumns(user);
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).not.toContain(">Age<");
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
