import type { GridPage, GridQuery } from "@repo/contracts";
import { createMemoryGridWarnings, gridOk, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { infiniteScroll } from "@repo/ui/internal/data-grid/features/infinite-scroll/infinite-scroll";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Item {
  readonly id: string;
  readonly name: string;
}

const items: readonly Item[] = Array.from({ length: 23 }, (_, index): Item => ({
  id: String(index + 1),
  name: `Item ${String(index + 1)}`,
}));
const columns: readonly DataTableColumnDef<Item>[] = [{ accessorKey: "name", header: "Name" }];
/** An item's id. */
const idOf = (item: Item): string => item.id;
const CURSOR_FIRST: GridQuery["pagination"] = { kind: "cursor", cursor: null, pageSize: 10 };

type Answer = GridResult<GridPage<Item>, GridLoadError>;

/** A read port and the loads it was asked for. */
interface ManualPort extends GridQueryPort<Item> {
  readonly calls: { readonly query: GridQuery; answer(result: Answer): Promise<void> }[];
}

/** A read port whose loads the test answers. */
function manualPort(): ManualPort {
  const calls: { readonly query: GridQuery; answer(result: Answer): Promise<void> }[] = [];
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: false },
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

/** Answers the latest load with `page`. */
async function answerLast(port: ManualPort, page: GridPage<Item>): Promise<void> {
  await port.calls.at(-1)?.answer(gridOk(page));
}

/** The ids of the body rows on screen. */
function rowCount(): number {
  return screen.getAllByRole("row").filter((row) => row.hasAttribute("data-row-id")).length;
}

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** The load-more status's text. */
function status(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-load-more"] [role="status"]')?.textContent ?? "";
}

/** An observer the test makes report an intersection. */
class FakeObserver {
  public static readonly made: FakeObserver[] = [];
  public observed = 0;
  public disconnected = false;
  public readonly callback: (entries: readonly Pick<IntersectionObserverEntry, "isIntersecting">[]) => void;
  public constructor(callback: (entries: readonly Pick<IntersectionObserverEntry, "isIntersecting">[]) => void) {
    this.callback = callback;
    FakeObserver.made.push(this);
  }
  public observe(): void {
    this.observed += 1;
  }
  public disconnect(): void {
    this.disconnected = true;
  }
}

/** The observer watching now. */
function liveObserver(): FakeObserver | undefined {
  return FakeObserver.made.findLast((observer) => observer.observed > 0 && !observer.disconnected);
}

const originalObserver = globalThis.IntersectionObserver;
afterEach(() => {
  vi.stubGlobal("IntersectionObserver", originalObserver);
  FakeObserver.made.length = 0;
});

/** Renders the items' table with infinite loading from `port`. */
function renderInfinite(port: ManualPort, features: readonly DataTableFeature[] = [infiniteScroll()]): HTMLElement {
  return render(
    <DataTable
      source={port}
      columns={columns}
      getRowId={idOf}
      aria-label="Items"
      features={features}
      initialState={{ pagination: CURSOR_FIRST }}
    />,
  ).container;
}

describe("DataTable infinite loading", () => {
  it("appends the next cursor page from the button, says so, and stops at the end", async () => {
    const user = userEvent.setup();
    const port = manualPort();
    const container = renderInfinite(port);
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
    await answerLast(port, { rows: items.slice(0, 10), total: null, nextCursor: "c2" });
    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(port.calls.at(-1)?.query.pagination).toEqual({ kind: "cursor", cursor: "c2", pageSize: 10 });
    expect(status(container)).toBe("Loading more…");
    expect(screen.getByRole("button", { name: "Load more" })).toHaveAttribute("aria-disabled", "true");
    await answerLast(port, { rows: items.slice(10, 20), total: null, nextCursor: "c3" });
    expect(rowCount()).toBe(20);
    expect(announced(container)).toBe("10 more rows loaded");
    screen.getByRole("button", { name: "Load more" }).focus();
    await user.keyboard("{Enter}");
    await answerLast(port, { rows: items.slice(20), total: null, nextCursor: null });
    expect(rowCount()).toBe(23);
    expect(status(container)).toBe("All 23 rows loaded");
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("loads when the sentinel below the table nears the window", async () => {
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    const port = manualPort();
    renderInfinite(port);
    expect(liveObserver()).toBeUndefined();
    await answerLast(port, { rows: items.slice(0, 10), total: null, nextCursor: "c2" });
    act(() => liveObserver()?.callback([{ isIntersecting: false }]));
    expect(port.calls).toHaveLength(1);
    act(() => liveObserver()?.callback([{ isIntersecting: true }]));
    expect(port.calls.at(-1)?.query.pagination).toEqual({ kind: "cursor", cursor: "c2", pageSize: 10 });
    expect(liveObserver()).toBeUndefined();
  });

  it("loads when its own scrolling box nears the end", async () => {
    const port = manualPort();
    const { container } = render(
      <DataTable
        source={port}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        features={[infiniteScroll({ margin: 50 })]}
        initialState={{ pagination: CURSOR_FIRST }}
        maxHeight={200}
      />,
    );
    await answerLast(port, { rows: items.slice(0, 10), total: null, nextCursor: "c2" });
    const viewport = container.querySelector<HTMLElement>('[data-slot="data-table-viewport"]');
    if (viewport === null) throw new Error("no viewport");
    Object.defineProperty(viewport, "scrollHeight", { configurable: true, value: 1000 });
    Object.defineProperty(viewport, "clientHeight", { configurable: true, value: 200 });
    Object.defineProperty(viewport, "scrollTop", { configurable: true, writable: true, value: 100 });
    fireEvent.scroll(viewport);
    expect(port.calls).toHaveLength(1);
    viewport.scrollTop = 760;
    fireEvent.scroll(viewport);
    expect(port.calls.at(-1)?.query.pagination).toEqual({ kind: "cursor", cursor: "c2", pageSize: 10 });
  });

  it("keeps the button where no observer exists", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const user = userEvent.setup();
    const port = manualPort();
    renderInfinite(port);
    await answerLast(port, { rows: items.slice(0, 10), total: null, nextCursor: "c2" });
    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(port.calls).toHaveLength(2);
  });

  it("starts from the first page again when the query changes", async () => {
    const user = userEvent.setup();
    const port = manualPort();
    const searcher: DataTableFeature = {
      id: "searcher",
      requires: [],
      tableFeatures: {},
      slots: {
        toolbarStart: (view) => (
          <button type="button" onClick={() => view.runtime.update("globalFilter", "item", "user")}>
            narrow
          </button>
        ),
      },
    };
    const container = renderInfinite(port, [infiniteScroll({ labels: { loaded: (added) => `+${String(added)}` } }), searcher]);
    await answerLast(port, { rows: items.slice(0, 10), total: null, nextCursor: "c2" });
    await user.click(screen.getByRole("button", { name: "Load more" }));
    await answerLast(port, { rows: items.slice(10, 20), total: null, nextCursor: "c3" });
    expect(announced(container)).toBe("+10");
    await user.click(screen.getByRole("button", { name: "narrow" }));
    expect(port.calls.at(-1)?.query).toMatchObject({ search: "item", pagination: CURSOR_FIRST });
    await answerLast(port, { rows: items.slice(0, 1), total: null, nextCursor: null });
    expect(rowCount()).toBe(1);
    expect(status(container)).toBe("The only row is loaded");
  });

  it("starts on the first cursor page, so its first load is already one, and sends nothing else", () => {
    const warnings = createMemoryGridWarnings();
    const port = manualPort();
    render(
      <DataTable
        source={port}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        warnings={warnings}
        features={[infiniteScroll()]}
      />,
    );
    expect(port.calls.map((call) => call.query.pagination)).toEqual([CURSOR_FIRST]);
    expect(warnings.list()).toEqual([]);
  });

  it("warns and moves a grid given an offset pagination to cursor pages, and only warns on local rows", async () => {
    const warnings = createMemoryGridWarnings();
    const port = manualPort();
    const { unmount } = render(
      <DataTable
        source={port}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        warnings={warnings}
        features={[infiniteScroll()]}
        initialState={{ pagination: { kind: "offset", pageIndex: 0, pageSize: 10 } }}
      />,
    );
    expect(port.calls.map((call) => call.query.pagination)).toEqual([
      { kind: "offset", pageIndex: 0, pageSize: 10 },
      CURSOR_FIRST,
    ]);
    expect(warnings.list().map((warning) => warning.code)).toEqual(["invalid-option"]);
    unmount();
    const local = createMemoryGridWarnings();
    const { container } = render(
      <DataTable
        data={items}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        warnings={local}
        features={[infiniteScroll()]}
      />,
    );
    expect(local.list().map((warning) => warning.message)).toEqual(["Infinite loading needs a source; local rows all show."]);
    expect(container.querySelector('[data-slot="data-table-load-more"]')).toBeNull();
  });

  it("passes axe and renders on the server with the same markup", async () => {
    const port = manualPort();
    renderInfinite(port);
    await answerLast(port, { rows: items.slice(0, 10), total: null, nextCursor: "c2" });
    expect(await accessibilityViolations(document.body)).toEqual([]);
    const hydrated = await hydrateFromServer(
      <DataTable
        source={manualPort()}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        features={[infiniteScroll()]}
        initialState={{ pagination: CURSOR_FIRST }}
      />,
    );
    expect(hydrated.html).toContain('data-slot="data-table-load-more"');
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
