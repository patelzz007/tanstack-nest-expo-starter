import { type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { sortableLabelsOf } from "@repo/ui/components/data-table/toolbar/data-table-column-order-panel";
import { columnOrdering } from "@repo/ui/internal/data-grid/features/column-ordering/column-ordering";
import { DEFAULT_COLUMN_ORDERING_LABELS } from "@repo/ui/internal/data-grid/features/column-ordering/column-ordering-labels";
import { columnVisibility } from "@repo/ui/internal/data-grid/features/column-visibility/column-visibility";
import { columnPinningFeature, columnSizingFeature, columnVisibilityFeature } from "@tanstack/react-table";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly age: number;
  readonly team: string;
}

const people: readonly Person[] = [{ id: "1", name: "Aisha", city: "Lagos", age: 31, team: "Core" }];
const columns: readonly DataTableColumnDef<Person>[] = [
  { id: "pick", header: "Pick", enableHiding: false, cell: () => "·" },
  { accessorKey: "name", header: "Name" },
  { accessorKey: "city", header: "City" },
  { accessorKey: "age", header: "Age" },
  { accessorKey: "team", header: "Team" },
];
const idOf = (person: Person): string => person.id;

/** A stand-in for the pinning feature, so pinned blocks can be tested here. */
const pinning: DataTableFeature = {
  id: "columnPinning",
  requires: [],
  tableFeatures: { columnPinningFeature, columnSizingFeature, columnVisibilityFeature },
  tableOptions: { enableColumnPinning: true },
};

/** The column headers' names, in display order. */
function headers(): readonly string[] {
  return screen.getAllByRole("columnheader").map((header) => header.textContent ?? "");
}

/** The names listed in one block of the panel. */
function listed(block: string): readonly string[] {
  const section = screen.getByRole("region", { name: block });
  return within(section)
    .getAllByRole("listitem")
    .map((item) => item.querySelector("span")?.textContent ?? "");
}

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** Opens the Reorder panel. */
async function openPanel(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: "Reorder" }));
  return screen.findByRole("dialog");
}

/** jsdom has no layout: each sortable item measures as a 40px row, stacked in its list's order. */
function stubLayout(): void {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function rect(this: HTMLElement): DOMRect {
    const item = this.closest<HTMLElement>("[data-column-id]");
    const index = item === null ? 0 : [...(item.parentElement?.children ?? [])].indexOf(item);
    return new DOMRect(0, Math.max(index, 0) * 40, 200, 40);
  });
}

/** The keyboard sensor reacts on the next task. */
async function flush(): Promise<void> {
  await act(async () => {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DataTable Reorder panel", () => {
  it("lists the data columns with hidden ones marked, and moves one with its buttons, focus staying on the button", async () => {
    const user = userEvent.setup();
    const onColumnOrderChange = vi.fn();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[columnVisibility({ headerMenu: false }), columnOrdering({ headerMenu: false })]}
        initialState={{ columnVisibility: { team: false } }}
        onColumnOrderChange={onColumnOrderChange}
      />,
    );
    const panel = await openPanel(user);
    expect(within(panel).getByRole("heading", { name: "Column order" })).toBeInTheDocument();
    expect(listed("Columns")).toEqual(["Name", "City", "Age", "Team (hidden)"]);
    expect(within(panel).getByRole("button", { name: "Move Name up" })).toHaveAttribute("aria-disabled", "true");
    const down = within(panel).getByRole("button", { name: "Move Name down" });
    await user.click(down);
    expect(headers()).toEqual(["Pick", "City", "Name", "Age"]);
    expect(onColumnOrderChange).toHaveBeenLastCalledWith(["pick", "city", "name", "age", "team"], {
      slice: "columnOrder",
      source: "user",
    });
    expect(announced(container)).toBe("Name moved to position 2 of 4");
    await waitFor(() => expect(within(panel).getByRole("button", { name: "Move Name down" })).toHaveFocus());
    await user.keyboard("{Enter}{Enter}");
    expect(listed("Columns")).toEqual(["City", "Age", "Team (hidden)", "Name"]);
    expect(within(panel).getByRole("button", { name: "Move Name down" })).toHaveAttribute("aria-disabled", "true");
    await waitFor(() => expect(within(panel).getByRole("button", { name: "Move Name down" })).toHaveFocus());
    await user.click(within(panel).getByRole("button", { name: "Move Name up" }));
    expect(listed("Columns")).toEqual(["City", "Age", "Name", "Team (hidden)"]);
  });

  it("reorders with dnd-kit from the keyboard: Space lifts, an arrow moves, Space drops, with instructions", async () => {
    stubLayout();
    const user = userEvent.setup();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[columnOrdering({ headerMenu: false })]}
      />,
    );
    await openPanel(user);
    const handle = screen.getByRole("button", { name: "Drag Name" });
    expect(handle).toHaveAttribute("aria-roledescription", "sortable");
    expect(handle).toHaveAccessibleDescription(/To pick up a column, press Space or Enter/u);
    handle.focus();
    fireEvent.keyDown(handle, { code: "Space", key: " " });
    await flush();
    await waitFor(() => expect(document.body).toHaveTextContent("Picked up Name, position 1 of 4"));
    fireEvent.keyDown(document, { code: "ArrowDown", key: "ArrowDown" });
    await flush();
    fireEvent.keyDown(document, { code: "Space", key: " " });
    await flush();
    expect(headers()).toEqual(["Pick", "City", "Name", "Age", "Team"]);
    await waitFor(() => expect(document.body).toHaveTextContent("Name moved to position 2 of 4"));
  });

  it("cancels a keyboard drag with Escape, keeping the order and the panel open", async () => {
    stubLayout();
    const user = userEvent.setup();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[columnOrdering({ headerMenu: false })]}
      />,
    );
    await openPanel(user);
    const handle = screen.getByRole("button", { name: "Drag City" });
    handle.focus();
    fireEvent.keyDown(handle, { code: "Space", key: " " });
    await flush();
    fireEvent.keyDown(document, { code: "ArrowDown", key: "ArrowDown" });
    await flush();
    fireEvent.keyDown(document, { code: "Escape", key: "Escape" });
    await flush();
    expect(headers()).toEqual(["Pick", "Name", "City", "Age", "Team"]);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await waitFor(() => expect(document.body).toHaveTextContent("Moving City was cancelled. It is back at position 2 of 4"));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("keeps pinned columns in their blocks, reordering a block through its pinning", async () => {
    const user = userEvent.setup();
    const onColumnPinningChange = vi.fn();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[pinning, columnOrdering({ headerMenu: false })]}
        initialState={{ columnPinning: { start: ["age", "team"], end: [] } }}
        onColumnPinningChange={onColumnPinningChange}
      />,
    );
    const panel = await openPanel(user);
    expect(listed("Pinned to start")).toEqual(["Age", "Team"]);
    expect(listed("Columns")).toEqual(["Name", "City"]);
    expect(within(panel).queryByRole("region", { name: "Pinned to end" })).toBeNull();
    await user.click(within(panel).getByRole("button", { name: "Move Team up" }));
    expect(onColumnPinningChange).toHaveBeenLastCalledWith(
      { start: ["team", "age"], end: [] },
      {
        slice: "columnPinning",
        source: "user",
      },
    );
    expect(listed("Pinned to start")).toEqual(["Team", "Age"]);
    expect(within(panel).getByRole("button", { name: "Move City down" })).toHaveAttribute("aria-disabled", "true");
  });

  it("resets the order the table started with, pinned blocks included, and is the way back", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[pinning, columnOrdering({ headerMenu: false })]}
        initialState={{ columnOrder: ["pick", "city", "name"], columnPinning: { start: [], end: ["age", "team"] } }}
      />,
    );
    const panel = await openPanel(user);
    const reset = within(panel).getByRole("button", { name: "Reset order" });
    expect(reset).toHaveAttribute("aria-disabled", "true");
    expect(listed("Columns")).toEqual(["City", "Name"]);
    await user.click(within(panel).getByRole("button", { name: "Move City down" }));
    await user.click(within(panel).getByRole("button", { name: "Move Age down" }));
    expect(listed("Pinned to end")).toEqual(["Team", "Age"]);
    expect(reset).not.toHaveAttribute("aria-disabled", "true");
    await user.click(reset);
    expect(listed("Columns")).toEqual(["City", "Name"]);
    expect(listed("Pinned to end")).toEqual(["Age", "Team"]);
    expect(announced(container)).toBe("Column order reset");
    expect(reset).toHaveAttribute("aria-disabled", "true");
  });

  it("passes axe with the panel open and renders on the server with the same markup", async () => {
    const user = userEvent.setup();
    const element = (
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[columnOrdering()]}
        initialState={{ columnOrder: ["team"] }}
      />
    );
    const { container, unmount } = render(element);
    await openPanel(user);
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain("Reorder");
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});

describe("sortableLabelsOf", () => {
  it("words every drag event by column name and position, an unknown id by itself", () => {
    const labels = sortableLabelsOf(
      DEFAULT_COLUMN_ORDERING_LABELS,
      new Map([
        ["name", "Name"],
        ["city", "City"],
      ]),
      ["name", "city"],
    );
    expect(labels.movedOver("name", "city")).toBe("Name is over position 2 of 2");
    expect(labels.movedOutside("city")).toBe("City is over position 2 of 2");
    expect(labels.dropped("name", "name")).toBe("Name was dropped where it was");
    expect(labels.droppedOutside("name")).toBe("Name was dropped where it was");
    expect(labels.pickedUp("ghost")).toBe("Picked up ghost, position 0 of 2");
  });
});
