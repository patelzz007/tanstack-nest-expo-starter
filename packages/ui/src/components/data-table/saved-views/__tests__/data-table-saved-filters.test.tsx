// @vitest-environment jsdom
// The saved-filter menu (FIL-016): save the table's filter and search under a name, list, apply, rename and delete,
// every refusal in words with its recovery, and no hydration mismatch.
import type { GridFilterGroup } from "@repo/contracts";
import {
  createMemoryGridPreferencesStore,
  createMemoryGridWarnings,
  createSavedFiltersService,
  type GridPreferencesStore,
  type SavedFilterEntry,
  type SavedFiltersService,
  savedFiltersKey,
} from "@repo/ui-kit-logic";
import { DataTableSavedFilters } from "@repo/ui/components/data-table/saved-views/data-table-saved-filters";
import type { GridFilterAndSearch } from "@repo/ui/internal/data-grid/features/saved-views/use-saved-filters";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";

const GRID = { gridId: "deals" };
const OPEN: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "done", operator: "eq", value: false }],
};
const NOTHING: GridFilterAndSearch = { filter: null, search: "" };
const OPEN_ONLY: GridFilterAndSearch = { filter: OPEN, search: "" };
const MILK: GridFilterAndSearch = { filter: null, search: "milk" };

/** A service over `store`, with a ticking clock and ids f1, f2, … */
function serviceOver(store: GridPreferencesStore = createMemoryGridPreferencesStore()): SavedFiltersService {
  let time = 0;
  let id = 0;
  return createSavedFiltersService(
    {
      store,
      warnings: createMemoryGridWarnings(),
      clock: { now: (): number => (time += 1) },
      ids: { next: (): string => `f${(id += 1)}` },
    },
    GRID,
  );
}

/** A service that already holds "Open" (the open filter) and "Milk" (a search). */
async function savedOpenAndMilk(store?: GridPreferencesStore): Promise<SavedFiltersService> {
  const service = serviceOver(store);
  await service.execute({ type: "save-saved-filter", name: "Open", ...OPEN_ONLY });
  await service.execute({ type: "save-saved-filter", name: "Milk", ...MILK });
  return service;
}

/** The menu over a service, as a table holds it: applying a saved filter sets the table's filter and search. */
function Harness(props: {
  readonly service: SavedFiltersService;
  readonly initial?: GridFilterAndSearch;
  readonly onApply?: (entry: SavedFilterEntry) => void;
}): React.JSX.Element {
  const [current, setCurrent] = React.useState(props.initial ?? NOTHING);
  return (
    <>
      <button type="button" onClick={(): void => setCurrent(OPEN_ONLY)}>
        show open
      </button>
      <DataTableSavedFilters
        service={props.service}
        current={current}
        locale="en"
        onApply={(entry: SavedFilterEntry): void => {
          props.onApply?.(entry);
          setCurrent({ filter: entry.filter, search: entry.search });
        }}
      />
    </>
  );
}

/** Opens the menu. */
async function openMenu(): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole("button", { name: /^Saved filters/ }));
  return screen.findByRole("menu");
}

/** Picks an action from the menu. */
async function pick(name: string | RegExp): Promise<void> {
  const menu = await openMenu();
  await userEvent.click(within(menu).getByRole("menuitem", { name }));
}

/** Types a name into the open name dialog and saves. */
async function saveName(name: string): Promise<HTMLElement> {
  const dialog = await screen.findByRole("dialog");
  const field = within(dialog).getByLabelText("Name");
  await userEvent.clear(field);
  if (name.length > 0) await userEvent.type(field, name);
  await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  return dialog;
}

describe("DataTableSavedFilters", () => {
  it("offers no save while nothing is filtered, and says why", async () => {
    render(<Harness service={serviceOver()} />);
    const menu = await openMenu();
    await waitFor(() => expect(within(menu).getByRole("menuitem", { name: "No saved filters yet" })).toBeInTheDocument());
    const save = within(menu).getByRole("menuitem", { name: /Save the current filter/ });
    expect(save).toHaveAttribute("aria-disabled", "true");
    expect(save).toHaveTextContent("Filter or search the table first");
  });

  it("saves the table's filter under a name and marks it as the one shown", async () => {
    const service = serviceOver();
    render(<Harness service={service} initial={OPEN_ONLY} />);
    await pick(/Save the current filter/);
    await saveName(" Open deals ");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("status")).toHaveTextContent("Saved the filter “Open deals”");
    expect(screen.getByRole("button", { name: /^Saved filters\s?Open deals$/ })).toBeInTheDocument();
    await expect(service.list()).resolves.toMatchObject([{ name: "Open deals", filter: OPEN, search: "" }]);
  });

  it("lists the filters by name, and applies one in one step", async () => {
    const onApply = vi.fn<(entry: SavedFilterEntry) => void>();
    render(<Harness service={await savedOpenAndMilk()} onApply={onApply} />);
    const menu = await openMenu();
    await waitFor(() => expect(within(menu).getAllByRole("menuitemradio")).toHaveLength(2));
    expect(
      within(menu)
        .getAllByRole("menuitemradio")
        .map((item) => item.textContent),
    ).toEqual(["Milk", "Open"]);
    await userEvent.click(within(menu).getByRole("menuitemradio", { name: "Milk" }));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ name: "Milk", search: "milk" }));
    expect(screen.getByRole("status")).toHaveTextContent("Applied the filter “Milk”");
    expect(screen.getByRole("button", { name: /^Saved filters\s?Milk$/ })).toBeInTheDocument();
  });

  it("marks the saved filter that matches whatever set the table's filter", async () => {
    render(<Harness service={await savedOpenAndMilk()} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Saved filters" })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "show open" }));
    expect(await screen.findByRole("button", { name: /^Saved filters\s?Open$/ })).toBeInTheDocument();
  });

  it("refuses a blank, a too long or a taken name, and a filter already saved, naming it", async () => {
    render(<Harness service={await savedOpenAndMilk()} initial={{ filter: OPEN, search: "x" }} />);
    await pick(/Save the current filter/);
    let dialog = await saveName("");
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Give the filter a name.");
    dialog = await saveName("x".repeat(81));
    expect(await within(dialog).findByText("Use 80 characters or fewer.")).toBeInTheDocument();
    dialog = await saveName("MILK");
    expect(await within(dialog).findByText(/Another saved filter already has this name/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "show open" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /^Saved filters\s?Open$/ })).toBeInTheDocument());
  });

  it("says which saved filter already matches the same rows", async () => {
    const service = await savedOpenAndMilk();
    const stale: SavedFiltersService = {
      ...service,
      execute: (command) =>
        command.type === "save-saved-filter"
          ? Promise.resolve({ ok: false, error: "already-saved", existingId: "f2" })
          : service.execute(command),
    };
    render(<Harness service={stale} initial={{ filter: OPEN, search: "x" }} />);
    await pick(/Save the current filter/);
    const dialog = await saveName("Again");
    expect(await within(dialog).findByText("This filter is already saved as “Milk”.")).toBeInTheDocument();
  });

  it("renames the marked filter", async () => {
    const service = await savedOpenAndMilk();
    render(<Harness service={service} initial={MILK} />);
    await pick("Rename “Milk”…");
    expect(within(await screen.findByRole("dialog")).getByLabelText("Name")).toHaveValue("Milk");
    await saveName("Dairy");
    await waitFor(() => expect(screen.getByRole("button", { name: /^Saved filters\s?Dairy$/ })).toBeInTheDocument());
  });

  it("deletes the marked filter only after asking, and keeps the table's filter", async () => {
    const service = await savedOpenAndMilk();
    render(<Harness service={service} initial={MILK} />);
    await pick("Delete “Milk”…");
    const confirm = await screen.findByRole("alertdialog");
    expect(within(confirm).getByText(/The table keeps its current filter/)).toBeInTheDocument();
    await userEvent.click(within(confirm).getByRole("button", { name: "Delete filter" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Saved filters" })).toBeInTheDocument());
    expect(screen.getByRole("status")).toHaveTextContent("Deleted the filter “Milk”");
    await expect(service.list()).resolves.toMatchObject([{ name: "Open" }]);
  });

  it("puts a failed delete in a notice with try again and dismiss", async () => {
    const base = createMemoryGridPreferencesStore();
    let broken = false;
    const store: GridPreferencesStore = {
      ...base,
      set: (key: string, value: string): Promise<void> => (broken ? Promise.reject(new Error("quota")) : base.set(key, value)),
    };
    const service = await savedOpenAndMilk(store);
    broken = true;
    render(<Harness service={service} initial={MILK} />);
    await pick("Delete “Milk”…");
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete filter" }));
    expect(await screen.findByText(/Your filters could not be saved on this device/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(/could not be saved/)).not.toBeInTheDocument();
    await pick("Delete “Milk”…");
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete filter" }));
    expect(await screen.findByText(/could not be saved/)).toBeInTheDocument();
    broken = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByText(/could not be saved/)).not.toBeInTheDocument());
    await expect(service.list()).resolves.toHaveLength(1);
  });

  it("says filters a newer app wrote cannot be changed, without offering to try again", async () => {
    const store = createMemoryGridPreferencesStore([[savedFiltersKey(GRID), JSON.stringify({ version: 99 })]]);
    const service = serviceOver(store);
    const known: SavedFiltersService = {
      ...service,
      list: (): ReturnType<SavedFiltersService["list"]> =>
        Promise.resolve([{ id: "f1", name: "Milk", ...MILK, createdAt: 1, updatedAt: 1 }]),
    };
    render(<Harness service={known} initial={MILK} />);
    await pick("Delete “Milk”…");
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete filter" }));
    expect(await screen.findByText(/A newer version of the app saved these filters/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("takes copy in another language", async () => {
    render(
      <DataTableSavedFilters
        service={serviceOver()}
        current={NOTHING}
        onApply={(): void => undefined}
        labels={{ trigger: "Filtres", errors: { "name-empty": "Nommez le filtre." } }}
      />,
    );
    expect(screen.getByRole("button", { name: "Filtres" })).toBeInTheDocument();
  });

  it("drops a list that arrives after it unmounted", async () => {
    const service = await savedOpenAndMilk();
    const { unmount } = render(<Harness service={service} />);
    unmount();
    await expect(service.list()).resolves.toHaveLength(2);
  });

  it("has no accessibility violations, open or closed", async () => {
    const { container } = render(<Harness service={await savedOpenAndMilk()} initial={MILK} />);
    await waitFor(() => expect(screen.getByRole("button", { name: /^Saved filters\s?Milk$/ })).toBeInTheDocument());
    expect(await accessibilityViolations(container)).toEqual([]);
    await pick("Rename “Milk”…");
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("renders the trigger on the server, and hydrates without a mismatch before reading the filters", async () => {
    const service = await savedOpenAndMilk();
    const html = renderToString(<Harness service={service} initial={MILK} />);
    expect(html).toContain("Saved filters");
    expect(html).not.toContain("Milk");
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.append(host);
    const errors = vi.spyOn(console, "error").mockImplementation((): void => undefined);
    await act(async () => {
      hydrateRoot(host, <Harness service={service} initial={MILK} />);
    });
    await waitFor(() => expect(host).toHaveTextContent("Milk"));
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    host.remove();
  });
});
