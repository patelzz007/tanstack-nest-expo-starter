import type { GridPage, GridQuery } from "@repo/contracts";
import { gridErr, gridOk, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { globalSearch } from "@repo/ui/internal/data-grid/features/global-search/global-search";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly city: string;
}

const people: readonly Person[] = [
  { id: "1", name: "Aisha", city: "Lagos" },
  { id: "2", name: "Bala", city: "Kano" },
  { id: "3", name: "Chen", city: "Lagos" },
];
const columns: readonly DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "city", header: "City" },
];
const idOf = (person: Person): string => person.id;

/** The names in the body, top to bottom. */
function names(): readonly string[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).queryAllByRole("cell").at(0)?.textContent ?? "");
}

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** Moves the fake clock and runs the microtasks its timers queue. */
async function tick(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/** Types into the search field in one change, as a paste or a fast typist would. */
function typeInto(text: string): void {
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: text } });
}

type Answer = GridResult<GridPage<Person>, GridLoadError>;

/** A read port whose loads the test answers. */
function manualPort(): GridQueryPort<Person> & {
  readonly calls: { readonly query: GridQuery; answer(result: Answer): Promise<void> }[];
} {
  const calls: { readonly query: GridQuery; answer(result: Answer): Promise<void> }[] = [];
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    calls,
    load: (query) =>
      new Promise<Answer>((resolve) => {
        calls.push({
          query,
          answer: async (result: Answer): Promise<void> => {
            await act(async () => {
              resolve(result);
              await Promise.resolve();
            });
          },
        });
      }),
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("DataTable search", () => {
  it("searches once typing pauses, then announces how many rows match", async () => {
    // Only the debounce's timers are fake: Testing Library and React keep their own.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const onGlobalFilterChange = vi.fn();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[globalSearch()]}
        onGlobalFilterChange={onGlobalFilterChange}
      />,
    );
    const field = screen.getByRole("searchbox", { name: "Search rows" });
    expect(screen.getByRole("search", { name: "Search rows" })).toContainElement(field);
    typeInto("la");
    await tick(200);
    typeInto("lag");
    expect(field).toHaveValue("lag");
    await tick(299);
    expect(onGlobalFilterChange).not.toHaveBeenCalled();
    expect(names()).toEqual(["Aisha", "Bala", "Chen"]);
    await tick(1);
    expect(onGlobalFilterChange).toHaveBeenCalledTimes(1);
    expect(onGlobalFilterChange).toHaveBeenLastCalledWith("lag", { slice: "globalFilter", source: "user" });
    expect(names()).toEqual(["Aisha", "Chen"]);
    expect(announced(container)).toBe("2 rows match");
    typeInto("lagx");
    await tick(300);
    expect(screen.getByRole("cell", { name: "No rows match" })).toBeInTheDocument();
    expect(announced(container)).toBe("No rows match");
  });

  it("drops text cleared before the pause, and never searches for blanks", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const onGlobalFilterChange = vi.fn();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[globalSearch()]}
        onGlobalFilterChange={onGlobalFilterChange}
      />,
    );
    typeInto("ch");
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Escape" });
    await tick(500);
    expect(onGlobalFilterChange).not.toHaveBeenCalled();
    typeInto("   ");
    await tick(500);
    expect(onGlobalFilterChange).not.toHaveBeenCalled();
  });

  it("clears at once with Escape or the clear button, keeping focus in the field", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[globalSearch({ debounceMs: 0 })]}
      />,
    );
    const field = screen.getByRole("searchbox");
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
    await user.type(field, "kano");
    await waitFor(() => expect(names()).toEqual(["Bala"]));
    await waitFor(() => expect(announced(container)).toBe("1 row matches"));
    await user.keyboard("{Escape}");
    expect(field).toHaveValue("");
    expect(field).toHaveFocus();
    expect(names()).toEqual(["Aisha", "Bala", "Chen"]);
    await waitFor(() => expect(announced(container)).toBe("Search cleared, 3 rows"));
    await user.type(field, "chen");
    await waitFor(() => expect(names()).toEqual(["Chen"]));
    await user.tab();
    expect(screen.getByRole("button", { name: "Clear search" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(field).toHaveValue("");
    expect(field).toHaveFocus();
    expect(names()).toHaveLength(3);
  });

  it("does not say the same count again while typing narrows nothing, and says a new one", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[globalSearch({ debounceMs: 0 })]}
      />,
    );
    const region = container.querySelector<HTMLElement>('[data-slot="data-table-announcer"]');
    if (region === null) throw new Error("no announcer");
    const said: string[] = [];
    const observer = new MutationObserver((): void => {
      if (region.textContent !== "") said.push(region.textContent);
    });
    observer.observe(region, { childList: true, characterData: true, subtree: true });
    // "L" and "La" both match all three (Bala has an "la"), "Lag" the two in Lagos, and "Lagx" none.
    await user.type(screen.getByRole("searchbox"), "Lag");
    await waitFor(() => expect(names()).toEqual(["Aisha", "Chen"]));
    await waitFor(() => expect(announced(container)).toBe("2 rows match"));
    await user.type(screen.getByRole("searchbox"), "x");
    await waitFor(() => expect(announced(container)).toBe("No rows match"));
    observer.disconnect();
    expect(said).toEqual(["3 rows match", "2 rows match", "No rows match"]);
  });

  it("lets Escape through from an empty field, to close a sheet around it", async () => {
    const user = userEvent.setup();
    const onKeyDown = vi.fn();
    render(
      <div onKeyDown={(event: React.KeyboardEvent) => onKeyDown(event.key)}>
        <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={[globalSearch()]} />
      </div>,
    );
    await user.type(screen.getByRole("searchbox"), "ch");
    await user.keyboard("{Escape}");
    expect(onKeyDown).not.toHaveBeenCalledWith("Escape");
    await user.keyboard("{Escape}");
    expect(onKeyDown).toHaveBeenCalledWith("Escape");
  });

  it("shows a search set from outside, such as a controlled value", async () => {
    /** A table whose search the test sets. */
    function Controlled(): React.JSX.Element {
      const [search, setSearch] = React.useState("bala");
      return (
        <>
          <button type="button" onClick={() => setSearch("")}>
            Reset
          </button>
          <ServedDataTable
            rows={people}
            columns={columns}
            getRowId={idOf}
            aria-label="People"
            features={[globalSearch()]}
            globalFilter={search}
            onGlobalFilterChange={(next: string) => setSearch(next)}
          />
        </>
      );
    }
    const user = userEvent.setup();
    render(<Controlled />);
    const field = screen.getByRole("searchbox");
    expect(field).toHaveValue("bala");
    expect(names()).toEqual(["Bala"]);
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(field).toHaveValue("");
    expect(names()).toHaveLength(3);
  });

  it("sends a server table's search in its query, and announces once the server answers", async () => {
    const user = userEvent.setup();
    const port = manualPort();
    const { container } = render(
      <DataTable
        source={port}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[globalSearch({ debounceMs: 0 })]}
      />,
    );
    await port.calls.at(0)?.answer(gridOk({ rows: [...people], total: 3, nextCursor: null }));
    const field = screen.getByRole("searchbox");
    await user.type(field, " lagos ");
    await waitFor(() => expect(port.calls.at(-1)?.query.search).toBe("lagos"));
    expect(announced(container)).toBe("");
    const lagos = people.filter((person: Person) => person.city === "Lagos");
    await port.calls.at(-1)?.answer(gridOk({ rows: lagos, total: 2, nextCursor: null }));
    await waitFor(() => expect(announced(container)).toBe("2 rows match"));
    await user.type(field, "x");
    await waitFor(() => expect(port.calls.at(-1)?.query.search).toBe("lagos x"));
    await port.calls.at(-1)?.answer(gridOk({ rows: [], total: null, nextCursor: null }));
    await waitFor(() => expect(announced(container)).toBe("Search results updated"));
    await user.clear(field);
    await waitFor(() => expect(port.calls.at(-1)?.query.search).toBe(""));
    await port.calls.at(-1)?.answer(gridOk({ rows: [...people], total: null, nextCursor: null }));
    await waitFor(() => expect(announced(container)).toBe("Search cleared"));
  });

  it("announces nothing itself when the server fails: the table says why, and takes it back once rows come", async () => {
    const user = userEvent.setup();
    const port = manualPort();
    const { container } = render(
      <DataTable
        source={port}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[globalSearch({ debounceMs: 0 })]}
      />,
    );
    await port.calls.at(0)?.answer(gridOk({ rows: [...people], total: 3, nextCursor: null }));
    await user.type(screen.getByRole("searchbox"), "z");
    await waitFor(() => expect(port.calls.at(-1)?.query.search).toBe("z"));
    await port.calls.at(-1)?.answer(gridErr({ code: "unavailable", message: "Down" }));
    expect(container.querySelector('[data-slot="data-table-error"]')).toHaveTextContent("Down");
    await waitFor(() => expect(announced(container)).toBe("Down"));
    // The retry's rows are the table's to show; the search was already settled by the failure.
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await port.calls.at(-1)?.answer(gridOk({ rows: [], total: 0, nextCursor: null }));
    expect(container.querySelector('[data-slot="data-table-error"]')).toBeNull();
    await waitFor(() => expect(announced(container)).toBe(""));
  });

  it("passes axe and renders on the server with the same markup", async () => {
    const element = (
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[globalSearch({ labels: { placeholder: "Find people" } })]}
        initialState={{ globalFilter: "chen" }}
      />
    );
    const { container, unmount } = render(element);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain('value="chen"');
    expect(hydrated.html).toContain('placeholder="Find people"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
