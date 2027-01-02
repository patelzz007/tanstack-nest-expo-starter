import { sorting, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../test/axe";
import { ServedDataTable } from "../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly age: number;
}

const people: readonly Person[] = [
  { id: "1", name: "Chen", age: 30 },
  { id: "2", name: "Aisha", age: 30 },
  { id: "3", name: "Bala", age: 25 },
];
const columns: readonly DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "age", header: "Age", meta: { label: "Age in years" } },
  { id: "note", header: "Note", enableSorting: false, cell: () => "—" },
];

/** The names in the body, top to bottom. */
function names(): readonly string[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell").at(0)?.textContent ?? "");
}

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** Renders the people with the sorting feature. */
function renderPeople(onSortingChange = vi.fn()): { readonly container: HTMLElement } {
  return render(
    <ServedDataTable
      rows={people}
      columns={columns}
      getRowId={(person: Person) => person.id}
      aria-label="People"
      features={[sorting()]}
      onSortingChange={onSortingChange}
    />,
  );
}

describe("DataTable sorting", () => {
  it("sorts by a column on click through its cycle, with aria-sort and an announcement", async () => {
    const user = userEvent.setup();
    const onSortingChange = vi.fn();
    const { container } = renderPeople(onSortingChange);
    const header = screen.getByRole("columnheader", { name: /^Name/u });
    expect(header).toHaveAttribute("aria-sort", "none");
    expect(screen.getByRole("columnheader", { name: "Note" })).not.toHaveAttribute("aria-sort");
    await user.click(within(header).getByRole("button", { name: "Name, Sort" }));
    expect(header).toHaveAttribute("aria-sort", "ascending");
    expect(names()).toEqual(["Aisha", "Bala", "Chen"]);
    expect(announced(container)).toBe("Sorted by Name, ascending");
    expect(onSortingChange).toHaveBeenLastCalledWith([{ id: "name", desc: false }], { slice: "sorting", source: "user" });
    await user.click(within(header).getByRole("button"));
    expect(header).toHaveAttribute("aria-sort", "descending");
    expect(names()).toEqual(["Chen", "Bala", "Aisha"]);
    await user.click(within(header).getByRole("button"));
    expect(header).toHaveAttribute("aria-sort", "none");
    expect(announced(container)).toBe("Name is no longer sorted");
  });

  it("adds a column with Shift, numbering each sort's place, and stays stable for ties", async () => {
    const user = userEvent.setup();
    const { container } = renderPeople();
    const age = screen.getByRole("columnheader", { name: /^Age/u });
    const name = screen.getByRole("columnheader", { name: /^Name/u });
    await user.click(within(age).getByRole("button"));
    expect(names()).toEqual(["Chen", "Aisha", "Bala"]);
    await user.keyboard("{Shift>}");
    await user.click(within(name).getByRole("button"));
    await user.keyboard("{/Shift}");
    expect(names()).toEqual(["Aisha", "Chen", "Bala"]);
    expect(announced(container)).toBe("Sorted by Name, ascending, sort 2 of 2");
    expect(within(name).getByRole("button")).toHaveAccessibleName("Name, Sort, sort 2 of 2");
    expect(container.querySelectorAll('[data-slot="data-table-sort-priority"]')).toHaveLength(2);
    await user.keyboard("{Shift>}");
    await user.click(within(age).getByRole("button"));
    await user.keyboard("{/Shift}");
    expect(announced(container)).toBe("Sorted by Age in years, ascending, sort 1 of 2");
  });

  it("is operated from the keyboard, Shift+Enter adding a column", async () => {
    const user = userEvent.setup();
    renderPeople();
    await user.tab();
    expect(screen.getByRole("button", { name: "Name, Sort" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await user.tab();
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(screen.getByRole("columnheader", { name: /^Name/u })).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getByRole("columnheader", { name: /^Age/u })).toHaveAttribute("aria-sort", "descending");
  });

  it("passes axe and renders on the server with the same markup", async () => {
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={(person: Person) => person.id}
        aria-label="People"
        features={[sorting()]}
        initialState={{ sorting: [{ id: "age", desc: true }] }}
      />,
    );
    expect(await accessibilityViolations(container)).toEqual([]);
    const hydrated = await hydrateFromServer(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={(person: Person) => person.id}
        aria-label="People"
        features={[sorting()]}
        initialState={{ sorting: [{ id: "age", desc: true }] }}
      />,
    );
    expect(hydrated.html).toContain('aria-sort="descending"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
