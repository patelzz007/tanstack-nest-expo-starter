import { type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { mobileCards } from "@repo/ui/internal/data-grid/features/mobile-cards/mobile-cards";
import { pagination } from "@repo/ui/internal/data-grid/features/pagination/pagination";
import { rowActions } from "@repo/ui/internal/data-grid/features/row-actions/row-actions";
import { rowReorder } from "@repo/ui/internal/data-grid/features/row-reorder/row-reorder";
import { rowSelection } from "@repo/ui/internal/data-grid/features/row-selection/row-selection";
import { rowSelectionFeature } from "@tanstack/react-table";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly status: string;
}

const tasks: readonly Task[] = [
  { id: "1", title: "Buy milk", status: "Open" },
  { id: "2", title: "Walk the dog", status: "Done" },
];

/** The task columns, with a pick column before them and an actions column after. */
function columnsWith(onEdit: (task: Task) => void): readonly DataTableColumnDef<Task>[] {
  return [
    { id: "pick", header: "Pick", cell: ({ row }) => <input type="checkbox" aria-label={`Pick ${row.original.title}`} /> },
    { accessorKey: "title", header: "Title" },
    { accessorKey: "status", header: "Status", meta: { label: "State" } },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <button type="button" onClick={() => onEdit(row.original)}>
          {`Edit ${row.original.title}`}
        </button>
      ),
    },
  ];
}
/** A task's id. */
const idOf = (task: Task): string => task.id;

/** The list of cards. */
const cardList = (): HTMLElement => screen.getByRole("list");

describe("DataTable mobile cards", () => {
  it("shows each row as a card: the first data column as its title, the others as pairs, its controls kept", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const { container } = render(
      <ServedDataTable
        rows={tasks}
        columns={columnsWith(onEdit)}
        getRowId={idOf}
        aria-label="Tasks"
        features={[mobileCards()]}
      />,
    );
    const cards = within(cardList()).getAllByRole("listitem");
    expect(cards).toHaveLength(2);
    const first = cards.at(0);
    if (first === undefined) throw new Error("no card");
    expect(first.querySelector('[data-slot="data-table-card-title"]')).toHaveTextContent("Buy milk");
    expect(within(first).getByRole("term")).toHaveTextContent("State");
    expect(within(first).getByRole("definition")).toHaveTextContent("Open");
    expect(container.querySelector('[data-slot="data-table-wide"]')).toHaveClass("hidden", "md:block");
    expect(cardList()).toHaveClass("md:hidden");
    within(first).getByRole("checkbox", { name: "Pick Buy milk" }).focus();
    await user.tab();
    expect(within(first).getByRole("button", { name: "Edit Buy milk" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onEdit).toHaveBeenCalledWith(tasks.at(0));
  });

  it("shows the cards of the page only, switches at the breakpoint it is given, and marks selected rows", () => {
    const selecting: DataTableFeature = {
      id: "rowSelection",
      requires: [],
      tableFeatures: { rowSelectionFeature },
      slots: {
        toolbarStart: (view) => (
          <button
            type="button"
            onClick={() => view.runtime.update("rowSelection", { kind: "explicit", queryKey: "", ids: new Set(["1"]) }, "user")}
          >
            pick
          </button>
        ),
      },
    };
    render(
      <ServedDataTable
        rows={tasks}
        columns={columnsWith(vi.fn())}
        getRowId={idOf}
        aria-label="Tasks"
        features={[mobileCards({ breakpoint: "lg" }), pagination(), selecting]}
        initialState={{ pagination: { kind: "offset", pageIndex: 0, pageSize: 1 } }}
      />,
    );
    expect(cardList()).toHaveClass("lg:hidden");
    const card = within(cardList()).getByRole("listitem");
    expect(card).toHaveAttribute("data-card-row-id", "1");
    act(() => screen.getByRole("button", { name: "pick" }).click());
    expect(card).toHaveAttribute("data-state", "selected");
  });

  it("leaves the table on every screen when there are no rows, and a card of controls without a title", () => {
    const { container, rerender } = render(
      <ServedDataTable rows={[]} columns={columnsWith(vi.fn())} getRowId={idOf} aria-label="Tasks" features={[mobileCards()]} />,
    );
    expect(screen.queryByRole("list")).toBeNull();
    expect(container.querySelector('[data-slot="data-table-wide"]')).toBeNull();
    expect(screen.getByRole("cell", { name: "No rows" })).toBeInTheDocument();
    const controlsOnly: readonly DataTableColumnDef<Task>[] = [{ id: "only", header: "Only", cell: () => "·" }];
    rerender(
      <ServedDataTable rows={tasks} columns={controlsOnly} getRowId={idOf} aria-label="Tasks" features={[mobileCards()]} />,
    );
    const card = within(cardList()).getAllByRole("listitem").at(0);
    expect(card?.querySelector('[data-slot="data-table-card-title"]')).toBeEmptyDOMElement();
    expect(card?.querySelector("dl")).toBeNull();
  });

  it("passes axe and renders on the server with the same markup", async () => {
    const element = (
      <ServedDataTable
        rows={tasks}
        columns={columnsWith(vi.fn())}
        getRowId={idOf}
        aria-label="Tasks"
        features={[mobileCards()]}
      />
    );
    const { container, unmount } = render(element);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain('data-slot="data-table-cards"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});

describe("DataTable mobile cards with row actions, in either order", () => {
  it.each([
    ["after", (cards: DataTableFeature, actions: DataTableFeature) => [actions, cards]],
    ["before", (cards: DataTableFeature, actions: DataTableFeature) => [cards, actions]],
  ])("shows each card's actions menu with mobileCards listed %s rowActions", (_order, listed) => {
    const features = listed(mobileCards(), rowActions({ actions: [{ id: "edit", label: "Edit", onSelect: () => undefined }] }));
    render(
      <ServedDataTable
        rows={tasks}
        columns={[{ accessorKey: "title", header: "Title" }]}
        getRowId={idOf}
        aria-label="Tasks"
        features={features}
      />,
    );
    expect(within(cardList()).getAllByRole("button", { name: /^Actions for/u })).toHaveLength(2);
  });
});

/** Every order of `items`. */
function permutations<TItem>(items: readonly TItem[]): TItem[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item: TItem, index: number): TItem[][] =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest: TItem[]): TItem[] => [item, ...rest]),
  );
}

describe("DataTable's table wrappers, in every feature order", () => {
  // rowSelection, rowActions and rowReorder each wrap the table in a provider, and mobileCards swaps the table for
  // cards inside every wrapper, so no order can leave a card outside a context it reads.
  const makers: readonly (() => DataTableFeature)[] = [
    () => rowSelection(),
    () => rowActions({ actions: [{ id: "edit", label: "Edit", onSelect: () => undefined }] }),
    () => rowReorder({ onMove: () => undefined }),
    () => mobileCards(),
  ];
  it.each(permutations([0, 1, 2, 3]).map((order: number[]): [string, number[]] => [order.join(""), order]))(
    "renders the cards with their actions menus for the order %s",
    (_name, order) => {
      const features = order.map((index: number): DataTableFeature => {
        const make = makers.at(index);
        if (make === undefined) throw new Error(`no feature ${String(index)}`);
        return make();
      });
      const { unmount } = render(
        <ServedDataTable
          rows={tasks}
          columns={[{ accessorKey: "title", header: "Title" }]}
          getRowId={idOf}
          aria-label="Tasks"
          features={features}
        />,
      );
      expect(within(cardList()).getAllByRole("button", { name: /^Actions for/u })).toHaveLength(2);
      unmount();
    },
  );
});
describe("DataTable mobile cards in batches", () => {
  const many: readonly Task[] = Array.from({ length: 120 }, (_, index): Task => ({
    id: String(index),
    title: `Task ${String(index)}`,
    status: "Open",
  }));

  it("draws the first batch, adds the next on request with focus on its first card, and says how many show", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={many}
        columns={[{ accessorKey: "title", header: "Title" }]}
        getRowId={idOf}
        aria-label="Tasks"
        features={[mobileCards()]}
      />,
    );
    expect(within(cardList()).getAllByRole("listitem")).toHaveLength(50);
    expect(screen.getByText("50 of 120 rows shown")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show 50 more rows" }));
    const cards = within(cardList()).getAllByRole("listitem");
    expect(cards).toHaveLength(100);
    expect(cards.at(50)).toHaveFocus();
    expect(cards.at(50)).toHaveAttribute("data-card-row-id", "50");
    await act(async (): Promise<void> => {
      await Promise.resolve();
    });
    expect(container.querySelector('[data-slot="data-table-announcer"]')?.textContent).toBe("100 of 120 rows shown");
    await user.click(screen.getByRole("button", { name: "Show 20 more rows" }));
    expect(within(cardList()).getAllByRole("listitem")).toHaveLength(120);
    expect(screen.queryByRole("button", { name: /more rows/u })).toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("takes its batch size and its words from the options", () => {
    render(
      <ServedDataTable
        rows={many.slice(0, 3)}
        columns={[{ accessorKey: "title", header: "Title" }]}
        getRowId={idOf}
        aria-label="Tasks"
        features={[mobileCards({ batchSize: 2, labels: { showMore: (count) => `Next ${String(count)}` } })]}
      />,
    );
    expect(within(cardList()).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Next 1" })).toBeInTheDocument();
    expect(screen.getByText("2 of 3 rows shown")).toBeInTheDocument();
  });
});
