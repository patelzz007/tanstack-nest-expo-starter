import { DataTable, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { columnPinning } from "@repo/ui/internal/data-grid/features/column-pinning/column-pinning";
import type { ColumnPinningState } from "@tanstack/react-table";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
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
  { id: "1", name: "Chen", city: "Lagos", age: 30 },
  { id: "2", name: "Aisha", city: "Oslo", age: 7 },
];

const columns: readonly DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name", size: 120 },
  {
    id: "place",
    header: "Place",
    columns: [
      { accessorKey: "city", header: "City", size: 100 },
      { accessorKey: "age", header: "Age", size: 80 },
    ],
  },
  { id: "note", header: "Note", enablePinning: false, cell: () => "—" },
];

const idOf = (person: Person): string => person.id;

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** The leaf header of a column. */
function header(id: string): HTMLElement {
  const found = [...document.querySelectorAll<HTMLElement>(`th[data-column-id="${id}"]`)].at(-1);
  if (found === undefined) throw new Error(`No header for ${id}`);
  return found;
}

/** The leaf column ids in the header's last row, in display order. */
function order(): readonly string[] {
  const rows = screen.getAllByRole("row");
  return [...(rows.at(1)?.querySelectorAll<HTMLElement>("th") ?? [])].map((cell) => cell.dataset.columnId ?? "");
}

/** Renders the people with column pinning. */
function renderPeople(
  props: {
    readonly onColumnPinningChange?: (next: ColumnPinningState) => void;
    readonly features?: readonly DataTableFeature[];
    readonly initialState?: React.ComponentProps<typeof DataTable<Person>>["initialState"];
  } = {},
): ReturnType<typeof render> {
  return render(
    <ServedDataTable
      rows={people}
      columns={columns}
      getRowId={idOf}
      aria-label="People"
      features={props.features ?? [columnPinning()]}
      {...(props.onColumnPinningChange === undefined ? {} : { onColumnPinningChange: props.onColumnPinningChange })}
      {...(props.initialState === undefined ? {} : { initialState: props.initialState })}
    />,
  );
}

/** Opens a column's menu and returns its item names. */
async function menuOf(user: ReturnType<typeof userEvent.setup>, column: string): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: `Options for ${column}` }));
  return screen.findByRole("menu");
}

/** The names of a menu's items. */
function itemsOf(menu: HTMLElement): readonly string[] {
  return within(menu)
    .getAllByRole("menuitem")
    .map((item) => item.textContent);
}

describe("DataTable column pinning", () => {
  it("sizes each column by its own width when pinning moves it, so the header, the cells and the widths line up", () => {
    const { container } = renderPeople({ initialState: { columnPinning: { start: ["age"], end: ["name"] } } });
    expect(order()).toEqual(["age", "city", "note", "name"]);
    const cols = [...container.querySelectorAll<HTMLElement>("colgroup > col")];
    expect(cols.map((col) => col.dataset.columnId)).toEqual(["age", "city", "note", "name"]);
    expect(cols.map((col) => col.style.width)).toEqual(["80px", "100px", "150px", "120px"]);
  });

  it("pins a column to the start from its menu: first, sticky, with the edge shadow, announced", async () => {
    const user = userEvent.setup();
    const onColumnPinningChange = vi.fn();
    const { container } = renderPeople({ onColumnPinningChange });
    expect(itemsOf(await menuOf(user, "Age"))).toEqual(["Pin to start", "Pin to end"]);
    await user.click(screen.getByRole("menuitem", { name: "Pin to start" }));
    expect(onColumnPinningChange).toHaveBeenLastCalledWith(
      { start: ["age"], end: [] },
      { slice: "columnPinning", source: "user" },
    );
    expect(announced(container)).toBe("Age pinned to the start");
    expect(order()).toEqual(["age", "name", "city", "note"]);
    // The column moved, and focus is back on its menu button.
    await waitFor(() => expect(screen.getByRole("button", { name: "Options for Age" })).toHaveFocus());
    expect(header("age")).toHaveAttribute("data-pinned", "start");
    expect(header("age")).toHaveStyle({ position: "sticky" });
    expect(header("age").style.insetInlineStart).toBe("0px");
    expect(header("age").className).toContain("shadow-");
    const cell = container.querySelector<HTMLElement>('td[data-column-id="age"]');
    expect(cell).toHaveAttribute("data-pinned", "start");
    expect(cell?.className).toContain("shadow-");
  });

  it("pins to the end and unpins, listing only the commands that change something", async () => {
    const user = userEvent.setup();
    const { container } = renderPeople();
    await menuOf(user, "Name");
    await user.click(screen.getByRole("menuitem", { name: "Pin to end" }));
    expect(order()).toEqual(["city", "age", "note", "name"]);
    expect(header("name")).toHaveStyle({ position: "sticky" });
    expect(header("name").style.insetInlineEnd).toBe("0px");
    expect(announced(container)).toBe("Name pinned to the end");
    expect(itemsOf(await menuOf(user, "Name"))).toEqual(["Pin to start", "Unpin"]);
    await user.click(screen.getByRole("menuitem", { name: "Unpin" }));
    expect(order()).toEqual(["name", "city", "age", "note"]);
    expect(header("name")).not.toHaveAttribute("data-pinned");
    expect(announced(container)).toBe("Name unpinned");
    await menuOf(user, "Name");
    await user.click(screen.getByRole("menuitem", { name: "Pin to start" }));
    expect(itemsOf(await menuOf(user, "Name"))).toEqual(["Pin to end", "Unpin"]);
  });

  it("offsets each pinned column by the ones before it, the shadow on the inner edge only", () => {
    renderPeople({ initialState: { columnPinning: { start: ["name", "city"], end: ["age"] } } });
    expect(order()).toEqual(["name", "city", "note", "age"]);
    expect(header("name").style.insetInlineStart).toBe("0px");
    expect(header("city").style.insetInlineStart).toBe("120px");
    expect(header("name").className).not.toContain("shadow-");
    expect(header("city").className).toContain("shadow-");
    expect(header("age").style.insetInlineEnd).toBe("0px");
    expect(header("age").className).toContain("shadow-");
  });

  it("pins a group's columns together and keeps its header over them", async () => {
    const user = userEvent.setup();
    renderPeople();
    await menuOf(user, "Place");
    await user.click(screen.getByRole("menuitem", { name: "Pin to start" }));
    expect(order()).toEqual(["city", "age", "name", "note"]);
    const group = screen.getByRole("columnheader", { name: /^Place/u });
    expect(group).toHaveAttribute("colspan", "2");
    expect(group).toHaveAttribute("data-pinned", "start");
    expect(header("age").className).toContain("shadow-");
    expect(itemsOf(await menuOf(user, "Place"))).toEqual(["Pin to end", "Unpin"]);
  });

  it("offers no pinning for a column that opts out", () => {
    renderPeople();
    expect(screen.queryByRole("button", { name: "Options for Note" })).toBeNull();
  });

  it("passes axe and renders on the server with the same markup", async () => {
    const initialState = { columnPinning: { start: ["name"], end: ["age"] } };
    const { container } = renderPeople({ initialState });
    expect(await accessibilityViolations(container)).toEqual([]);
    const hydrated = await hydrateFromServer(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[columnPinning({ labels: { pinStart: "Freeze" } })]}
        initialState={initialState}
      />,
    );
    expect(hydrated.html).toContain('data-pinned="start"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
