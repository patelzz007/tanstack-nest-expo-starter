// Spec §11.5: URL state with saved preferences. A saved view, applied, is what the address says; an address opened
// later shows the same grid; and Back leaves the view for what was there before.

import { createMemoryGridPreferencesStore, createMemoryGridUrlState, gridUrlParamNames } from "@repo/ui-kit-logic";
import {
  filterBuilder,
  filtering,
  globalSearch,
  pagination,
  savedViews,
  sorting,
  urlState,
  type DataTableColumnDef,
  type DataTableFeature,
} from "@repo/ui/components/data-table";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { ServedDataTable } from "../../../../../test/served-data-table";

interface Task {
  readonly id: string;
  readonly title: string;
  readonly rank: number;
}

const tasks: readonly Task[] = Array.from({ length: 12 }, (_, index): Task => ({
  id: `t${String(index)}`,
  title: index % 2 === 0 ? `Milk ${String(index)}` : `Bread ${String(index)}`,
  rank: index,
}));
const columns: readonly DataTableColumnDef<Task>[] = [
  { accessorKey: "title", header: "Title" },
  { accessorKey: "rank", header: "Rank" },
];

/** The ids of the body rows, in order. */
function rowIds(): readonly string[] {
  return [...document.querySelectorAll("tbody tr[data-row-id]")].map((row) => row.getAttribute("data-row-id") ?? "");
}

/** The grid's features over an address and a store of views. */
function featuresOver(
  address: ReturnType<typeof createMemoryGridUrlState>,
  store: ReturnType<typeof createMemoryGridPreferencesStore>,
): readonly DataTableFeature[] {
  return [
    filtering({ columns: { title: { kind: "text" } }, debounceMs: 0 }),
    globalSearch({ debounceMs: 0 }),
    filterBuilder({ columns: { rank: { kind: "number" } } }),
    sorting(),
    pagination(),
    savedViews({ gridId: "tasks", store, applyDefault: false }),
    urlState({ state: address }),
  ];
}

describe("the address and saved views together", () => {
  it("writes an applied view to the address, opens the same grid from it, and steps back from it", async () => {
    const user = userEvent.setup();
    const store = createMemoryGridPreferencesStore();
    const address = createMemoryGridUrlState(gridUrlParamNames());
    const { unmount } = render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={featuresOver(address, store)}
      />,
    );
    await user.type(screen.getByRole("searchbox", { name: "Filter Title" }), "milk");
    await user.click(screen.getByRole("button", { name: "Rank, Sort" }));
    await waitFor(() => expect(rowIds()).toEqual(["t10", "t8", "t6", "t4", "t2", "t0"]));

    // Save it as a view, then go back to the plain grid.
    await user.click(screen.getByRole("button", { name: /^View/u }));
    await user.click(await within(await screen.findByRole("menu")).findByRole("menuitem", { name: "Save as a new view…" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Milk by rank");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.clear(screen.getByRole("searchbox", { name: "Filter Title" }));
    await user.click(screen.getByRole("button", { name: /^Rank/u }));
    await user.click(screen.getByRole("button", { name: /^Rank/u }));
    await waitFor(() => expect(Object.fromEntries(address.read())).toEqual({}));

    // Applying the view writes what it shows to the address.
    await user.click(screen.getByRole("button", { name: /^View/u }));
    await user.click(await within(await screen.findByRole("menu")).findByRole("menuitemradio", { name: "Milk by rank" }));
    await waitFor(() =>
      expect(Object.fromEntries(address.read())).toEqual({
        v: "1",
        sort: "rank:desc:last",
        f: JSON.stringify(["&", ["title", "contains", "milk"]]),
      }),
    );
    const link = new Map(address.read());

    // Back leaves the view for the plain grid.
    act(() => address.back());
    await waitFor(() => expect(rowIds().at(0)).toBe("t0"));
    expect(rowIds()).toHaveLength(10);
    unmount();
    cleanup();

    // The address opened later (a shared link) shows the view's grid.
    const opened = createMemoryGridUrlState(gridUrlParamNames(), link);
    render(
      <ServedDataTable
        rows={tasks}
        columns={columns}
        getRowId={(task) => task.id}
        aria-label="Tasks"
        features={featuresOver(opened, store)}
      />,
    );
    await waitFor(() => expect(rowIds()).toEqual(["t10", "t8", "t6", "t4", "t2", "t0"]));
    expect(screen.getByRole("searchbox", { name: "Filter Title" })).toHaveValue("milk");
  });
});
