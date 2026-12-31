import type { GridFilterGroup } from "@repo/contracts";
import {
  createMemoryGridPreferencesStore,
  createMemoryGridWarnings,
  createSavedFiltersService,
  type GridPreferencesStore,
  savedViewsKey,
} from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table/data-table";
import { savedFilters, savedViews } from "@repo/ui/internal/data-grid/features/saved-views/saved-views";
import type { GridRuntime } from "@repo/ui/internal/data-grid/grid-runtime";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../test/axe";

interface Todo {
  readonly id: string;
  readonly title: string;
}

const TODOS: readonly Todo[] = [
  { id: "1", title: "Buy milk" },
  { id: "2", title: "Walk the dog" },
];
const COLUMNS: readonly DataTableColumnDef<Todo>[] = [{ accessorKey: "title", header: "Title" }];
/** A todo's id. */
const idOf = (todo: Todo): string => todo.id;
const MILK: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "title", operator: "contains", value: "milk" }],
};

/** Buttons that change the grid's state, and the state as text, so a test can see what a view restores. */
function Probe({ runtime }: { readonly runtime: GridRuntime }): React.JSX.Element {
  const { sorting, columnFilters, globalFilter, density } = runtime.state;
  return (
    <div>
      <output data-testid="state">{JSON.stringify({ sorting, columnFilters, globalFilter, density })}</output>
      <button type="button" onClick={(): void => runtime.update("sorting", [{ id: "title", desc: true }], "user")}>
        sort
      </button>
      <button
        type="button"
        onClick={(): void => {
          runtime.update(
            "columnFilters",
            [
              { id: "title", value: "a" },
              { id: "__filter", value: MILK },
            ],
            "user",
          );
          runtime.update("globalFilter", "buy", "user");
        }}
      >
        filter
      </button>
      <button type="button" onClick={(): void => runtime.update("globalFilter", "walk", "user")}>
        search only
      </button>
      <button
        type="button"
        onClick={(): void => {
          runtime.update("sorting", [], "user");
          runtime.update("columnFilters", [{ id: "title", value: "a" }], "user");
          runtime.update("globalFilter", "", "user");
          runtime.update("density", "compact", "user");
        }}
      >
        reset
      </button>
    </div>
  );
}

const VUE = { trigger: "Vues", triggerWithView: (name: string): string => `Vue : ${name}` };

const probe: DataTableFeature = {
  id: "probe",
  requires: [],
  tableFeatures: {},
  slots: { toolbarEnd: (view) => <Probe runtime={view.runtime} /> },
};

interface ProbeState {
  readonly sorting: readonly { readonly id: string; readonly desc: boolean }[];
  readonly columnFilters: readonly { readonly id: string }[];
  readonly globalFilter: string;
  readonly density: string;
}

/** The probe's state. */
function state(): ProbeState {
  return JSON.parse(screen.getByTestId("state").textContent);
}

/** Picks a menu item from the trigger named `trigger`. */
async function pick(trigger: RegExp, item: string | RegExp): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name: trigger }));
  const menu = await screen.findByRole("menu");
  await waitFor(() => expect(within(menu).queryByRole("menuitem", { name: item })).not.toBeNull());
  await userEvent.click(within(menu).getByRole("menuitem", { name: item }));
}

/** Picks a saved entry (a radio item) from the trigger named `trigger`. */
async function choose(trigger: RegExp, name: string): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name: trigger }));
  const menu = await screen.findByRole("menu");
  await userEvent.click(await within(menu).findByRole("menuitemradio", { name }));
}

/** Names the thing being saved in the open dialog and saves it. */
async function saveAs(name: string): Promise<void> {
  const dialog = await screen.findByRole("dialog");
  await userEvent.type(within(dialog).getByLabelText("Name"), name);
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

/** A grid with `features`, the probe last. */
function renderGrid(features: readonly DataTableFeature[]): ReturnType<typeof render> {
  return render(<DataTable data={TODOS} columns={COLUMNS} getRowId={idOf} aria-label="Todos" features={[...features, probe]} />);
}

describe("savedViews", () => {
  it("saves the grid's arrangement as a view and shows it again, slice by slice, leaving the filter tree shown", async () => {
    const store: GridPreferencesStore = createMemoryGridPreferencesStore();
    renderGrid([savedViews({ gridId: "todos", store })]);
    await userEvent.click(screen.getByRole("button", { name: "sort" }));
    await userEvent.click(screen.getByRole("button", { name: "filter" }));
    await pick(/^View/u, "Save as a new view…");
    await saveAs("Mine");
    expect(await screen.findByRole("button", { name: /^View: Mine/u })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "reset" }));
    expect(state()).toMatchObject({ sorting: [], globalFilter: "", density: "compact" });
    await choose(/^View/u, "Mine");
    await waitFor(() =>
      expect(state()).toEqual({
        sorting: [{ id: "title", desc: true }],
        columnFilters: [{ id: "title", value: "a" }],
        globalFilter: "buy",
        density: "default",
      }),
    );
    await expect(store.get(savedViewsKey({ gridId: "todos", userId: null }))).resolves.not.toContain("__filter");

    // The tree shown when a view is applied stays: views do not keep it.
    await userEvent.click(screen.getByRole("button", { name: "filter" }));
    await choose(/^View/u, "Mine");
    await waitFor(() =>
      expect(state().columnFilters).toEqual([
        { id: "title", value: "a" },
        { id: "__filter", value: MILK },
      ]),
    );
  });

  it("opens with the default view, in the browser's storage by default, with its own copy", async () => {
    window.localStorage.clear();
    const { unmount } = renderGrid([savedViews({ gridId: "todos", userId: "ana", labels: VUE })]);
    await userEvent.click(screen.getByRole("button", { name: "sort" }));
    await pick(/^Vue/u, "Save as a new view…");
    await saveAs("Sorted");
    await pick(/^Vue/u, /open the table with/iu);
    unmount();
    renderGrid([savedViews({ gridId: "todos", userId: "ana", labels: VUE })]);
    await waitFor(() => expect(state().sorting).toEqual([{ id: "title", desc: true }]));
    window.localStorage.clear();
  });

  it("leaves the grid as it is when told not to open the default view", async () => {
    const store = createMemoryGridPreferencesStore();
    const first = renderGrid([savedViews({ gridId: "todos", store })]);
    await userEvent.click(screen.getByRole("button", { name: "sort" }));
    await pick(/^View/u, "Save as a new view…");
    await saveAs("Sorted");
    await pick(/^View/u, /open the table with/iu);
    first.unmount();
    renderGrid([savedViews({ gridId: "todos", store, applyDefault: false })]);
    await act(async (): Promise<void> => {
      await Promise.resolve();
    });
    expect(state().sorting).toEqual([]);
  });
});

describe("savedFilters", () => {
  it("saves the filter builder's tree and the search, and applies them again", async () => {
    const store = createMemoryGridPreferencesStore();
    const { container } = renderGrid([savedFilters({ gridId: "todos", store })]);
    expect(await accessibilityViolations(container)).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "filter" }));
    await pick(/^Saved filters/u, /Save the current filter/u);
    await saveAs("Milk");
    await userEvent.click(screen.getByRole("button", { name: "reset" }));
    expect(state().columnFilters).toEqual([{ id: "title", value: "a" }]);

    await choose(/^Saved filters/u, "Milk");
    await waitFor(() =>
      expect(state()).toMatchObject({
        columnFilters: [
          { id: "title", value: "a" },
          { id: "__filter", value: MILK },
        ],
        globalFilter: "buy",
      }),
    );
  });

  it("applies a saved search with no tree by taking the tree out, through the consumer's service", async () => {
    const service = createSavedFiltersService(
      {
        store: createMemoryGridPreferencesStore(),
        warnings: createMemoryGridWarnings(),
        clock: { now: (): number => 1 },
        ids: { next: (): string => "f1" },
      },
      { gridId: "todos", userId: null },
    );
    renderGrid([savedFilters({ gridId: "todos", service, labels: { trigger: "Filtres" } })]);
    await userEvent.click(screen.getByRole("button", { name: "search only" }));
    await pick(/^Filtres/u, /Save the current filter/u);
    await saveAs("Walks");
    await userEvent.click(screen.getByRole("button", { name: "filter" }));
    await choose(/^Filtres/u, "Walks");
    await waitFor(() => expect(state()).toMatchObject({ columnFilters: [{ id: "title", value: "a" }], globalFilter: "walk" }));
    await expect(service.list()).resolves.toMatchObject([{ name: "Walks", filter: null, search: "walk" }]);
  });

  it("puts both controls at the toolbar's start", () => {
    expect(savedViews({ gridId: "g" }).slots?.toolbarStart).toBeDefined();
    expect(savedFilters({ gridId: "g" })).toMatchObject({ id: "savedFilters", tableFeatures: {} });
  });
});
