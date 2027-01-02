import { type DataTableColumnDef } from "@repo/ui/components/data-table";
import { columnVisibility } from "@repo/ui/internal/data-grid/features/column-visibility/column-visibility";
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
}

const people: readonly Person[] = [{ id: "1", name: "Aisha", city: "Lagos" }];
const columns: readonly DataTableColumnDef<Person>[] = [
  { id: "pick", header: "Pick", enableHiding: false, cell: () => "·" },
  {
    id: "person",
    header: "Person",
    columns: [
      { accessorKey: "name", header: "Name" },
      { accessorKey: "city", header: "City" },
    ],
  },
];
const idOf = (person: Person): string => person.id;

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

describe("Hide column in the header menu", () => {
  it("is offered for hideable leaf columns only", () => {
    render(
      <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[columnVisibility()]} />,
    );
    expect(screen.getByRole("button", { name: "Options for Name" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Options for City" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Options for Pick" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Options for Person" })).toBeNull();
  });

  it("hides the column from the keyboard, moving focus to the Columns menu where it comes back", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[columnVisibility()]} />,
    );
    screen.getByRole("button", { name: "Options for Name" }).focus();
    await user.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(within(menu).getByRole("menuitem", { name: "Hide column" })).toHaveFocus());
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("columnheader", { name: /^Name/u })).toBeNull();
    expect(announced(container)).toBe("Name hidden. Show it again from the Columns menu");
    await waitFor(() => expect(screen.getByRole("button", { name: "Columns" })).toHaveFocus());
    await user.keyboard("{Enter}");
    await user.click(await screen.findByRole("menuitemcheckbox", { name: "Name" }));
    expect(screen.getByRole("columnheader", { name: /^Name/u })).toBeInTheDocument();
  });

  it("is disabled for the last visible column, with the reason", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[columnVisibility()]}
        initialState={{ columnVisibility: { name: false } }}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Options for City" }));
    const item = await screen.findByRole("menuitem", { name: "Hide column, One column must stay visible" });
    expect(item).toHaveAttribute("aria-disabled", "true");
    await user.click(item);
    expect(screen.getByRole("columnheader", { name: /^City/u })).toBeInTheDocument();
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(announced(container)).toBe("");
  });

  it("renders on the server with the same markup", async () => {
    const hydrated = await hydrateFromServer(
      <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[columnVisibility()]} />,
    );
    expect(hydrated.html).toContain("Options for City");
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
