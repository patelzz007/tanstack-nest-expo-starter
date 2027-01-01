import type { GridPage, GridQuery } from "@repo/contracts";
import { createMemoryGridWarnings, gridOk, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { pagination } from "@repo/ui/internal/data-grid/features/pagination/pagination";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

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

/** The ids of the body rows on screen. */
function rowIds(): readonly string[] {
  return screen.getAllByRole("row").flatMap((row) => {
    const id = row.getAttribute("data-row-id");
    return id === null ? [] : [id];
  });
}

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** The pager's range and page text. */
function pagerText(container: HTMLElement): readonly string[] {
  return ["range", "page"].map((part) => container.querySelector(`[data-slot="data-table-pager-${part}"]`)?.textContent ?? "");
}

/** A pager button by its name. */
const button = (name: string): HTMLElement => screen.getByRole("button", { name });

type Answer = GridResult<GridPage<Item>, GridLoadError>;

/** A read port and the loads it was asked for. */
interface ManualPort extends GridQueryPort<Item> {
  readonly calls: { readonly query: GridQuery; answer(result: Answer): Promise<void> }[];
}

/** A read port whose loads the test answers. */
function manualPort(): ManualPort {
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

/** Answers the latest load with `rows`. */
async function answerLast(port: ManualPort, page: GridPage<Item>): Promise<void> {
  await port.calls.at(-1)?.answer(gridOk(page));
}

/** A feature with a button that changes the search, to change the query. */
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

describe("DataTable pagination of local rows", () => {
  it("pages by offset, stops at the ends with focus kept, and announces each page", async () => {
    const user = userEvent.setup();
    const onPaginationChange = vi.fn();
    const { container } = render(
      <DataTable
        data={items}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        features={[pagination()]}
        onPaginationChange={onPaginationChange}
      />,
    );
    expect(rowIds()).toHaveLength(10);
    expect(pagerText(container)).toEqual(["1–10 of 23", "Page 1 of 3"]);
    expect(button("First page")).toHaveAttribute("aria-disabled", "true");
    expect(button("Previous page")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("navigation", { name: "Pages" })).toBeInTheDocument();
    await user.click(button("Next page"));
    expect(rowIds().at(0)).toBe("11");
    expect(announced(container)).toBe("Page 2 of 3");
    expect(onPaginationChange).toHaveBeenLastCalledWith(
      { kind: "offset", pageIndex: 1, pageSize: 10 },
      {
        slice: "pagination",
        source: "user",
      },
    );
    await user.click(button("Last page"));
    expect(pagerText(container)).toEqual(["21–23 of 23", "Page 3 of 3"]);
    expect(button("Last page")).toHaveFocus();
    expect(button("Last page")).toHaveAttribute("aria-disabled", "true");
    await user.click(button("Next page"));
    expect(rowIds().at(0)).toBe("21");
    await user.click(button("Previous page"));
    expect(rowIds().at(0)).toBe("11");
    await user.click(button("First page"));
    expect(rowIds().at(0)).toBe("1");
    expect(announced(container)).toBe("Page 1 of 3");
  });

  it("is operated from the keyboard", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable data={items} columns={columns} getRowId={idOf} aria-label="Items" features={[pagination()]} />,
    );
    button("Next page").focus();
    await user.keyboard("{Enter}");
    expect(pagerText(container)).toEqual(["11–20 of 23", "Page 2 of 3"]);
    await user.tab();
    expect(button("Last page")).toHaveFocus();
    await user.keyboard(" ");
    expect(pagerText(container).at(1)).toBe("Page 3 of 3");
    await user.tab({ shift: true });
    await user.tab({ shift: true });
    expect(button("Previous page")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(pagerText(container).at(1)).toBe("Page 2 of 3");
  });

  it("starts again from the first page with a new page size, and offers the sizes it was given", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        data={items}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        features={[pagination({ pageSizes: [5, 20], labels: { rowsPerPage: "Per page" } }), searcher]}
        initialState={{ pagination: { kind: "offset", pageIndex: 1, pageSize: 10 } }}
      />,
    );
    const select = screen.getByRole("combobox", { name: "Per page" });
    expect(select).toHaveTextContent("10");
    await user.click(select);
    expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual(["5", "10", "20"]);
    await user.click(screen.getByRole("option", { name: "20" }));
    expect(pagerText(container)).toEqual(["1–20 of 23", "Page 1 of 2"]);
    expect(announced(container)).toBe("20 rows per page, page 1");
    // The grid says it once, in its one polite region; the page-size choice adds no region of its own.
    expect(container.querySelectorAll("[aria-live]")).toHaveLength(1);
    await user.click(button("narrow"));
    expect(pagerText(container)).toEqual(["1–20 of 23", "Page 1 of 2"]);
  });

  it("warns about page sizes it cannot use, and about a cursor on local rows, which it pages by offset", () => {
    const warnings = createMemoryGridWarnings();
    const { container } = render(
      <DataTable
        data={items}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        warnings={warnings}
        features={[pagination({ pageSizes: [0] })]}
        initialState={{ pagination: { kind: "cursor", cursor: null, pageSize: 10 } }}
      />,
    );
    expect(warnings.list().map((warning) => [warning.code, warning.subject])).toEqual([
      ["invalid-option", "pagination"],
      ["invalid-option", "pagination.pageSizes"],
    ]);
    expect(pagerText(container)).toEqual(["1–10 of 23", "Page 1 of 3"]);
    expect(screen.getByRole("button", { name: "Last page" })).toBeInTheDocument();
  });

  it("goes back to the first page when the search changes", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataTable
        data={items}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        features={[pagination(), searcher]}
        initialState={{ pagination: { kind: "offset", pageIndex: 2, pageSize: 10 } }}
      />,
    );
    expect(pagerText(container).at(1)).toBe("Page 3 of 3");
    await user.click(button("narrow"));
    expect(pagerText(container).at(1)).toBe("Page 1 of 3");
  });

  it("passes axe and renders on the server with the same markup", async () => {
    const element = (
      <DataTable
        data={items}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        features={[pagination()]}
        initialState={{ pagination: { kind: "offset", pageIndex: 1, pageSize: 10 } }}
      />
    );
    const { container, unmount } = render(element);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain("11–20 of 23");
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});

describe("DataTable pagination through a read port", () => {
  it("asks the server for each offset page and shows its total", async () => {
    const user = userEvent.setup();
    const port = manualPort();
    const { container } = render(
      <DataTable source={port} columns={columns} getRowId={idOf} aria-label="Items" features={[pagination()]} />,
    );
    expect(pagerText(container)).toEqual(["", "Page 1"]);
    await answerLast(port, { rows: items.slice(0, 10), total: 23, nextCursor: null });
    expect(pagerText(container)).toEqual(["1–10 of 23", "Page 1 of 3"]);
    await user.click(button("Last page"));
    expect(port.calls.at(-1)?.query.pagination).toEqual({ kind: "offset", pageIndex: 2, pageSize: 10 });
    await answerLast(port, { rows: items.slice(20), total: 23, nextCursor: null });
    expect(rowIds()).toEqual(["21", "22", "23"]);
    expect(screen.getAllByRole("row").at(1)).toHaveAttribute("aria-rowindex", "22");
  });

  it("reads 'of many' when the server does not count, goes on while pages are full, and has no last page", async () => {
    const user = userEvent.setup();
    const port = manualPort();
    const { container } = render(
      <DataTable source={port} columns={columns} getRowId={idOf} aria-label="Items" features={[pagination()]} />,
    );
    await answerLast(port, { rows: items.slice(0, 10), total: null, nextCursor: null });
    expect(pagerText(container)).toEqual(["1–10 of many", "Page 1"]);
    expect(button("Last page")).toHaveAttribute("aria-disabled", "true");
    await user.click(button("Next page"));
    expect(announced(container)).toBe("Rows 11–20");
    await answerLast(port, { rows: items.slice(10, 13), total: null, nextCursor: null });
    expect(pagerText(container)).toEqual(["11–13 of many", "Page 2"]);
    expect(button("Next page")).toHaveAttribute("aria-disabled", "true");
  });

  it("pages by cursor, going back through the cursors it passed", async () => {
    const user = userEvent.setup();
    const port = manualPort();
    const { container } = render(
      <DataTable
        source={port}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        features={[pagination()]}
        initialState={{ pagination: { kind: "cursor", cursor: null, pageSize: 10 } }}
      />,
    );
    expect(screen.queryByRole("button", { name: "Last page" })).toBeNull();
    await answerLast(port, { rows: items.slice(0, 10), total: 23, nextCursor: "c2" });
    await user.click(button("Next page"));
    expect(port.calls.at(-1)?.query.pagination).toEqual({ kind: "cursor", cursor: "c2", pageSize: 10 });
    expect(announced(container)).toBe("Page 2 of 3");
    await answerLast(port, { rows: items.slice(10, 20), total: 23, nextCursor: "c3" });
    await user.click(button("Next page"));
    await answerLast(port, { rows: items.slice(20), total: 23, nextCursor: null });
    expect(pagerText(container)).toEqual(["21–23 of 23", "Page 3 of 3"]);
    expect(button("Next page")).toHaveAttribute("aria-disabled", "true");
    await user.click(button("Previous page"));
    expect(port.calls.at(-1)?.query.pagination).toEqual({ kind: "cursor", cursor: "c2", pageSize: 10 });
    await answerLast(port, { rows: items.slice(10, 20), total: 23, nextCursor: "c3" });
    await user.click(button("First page"));
    expect(port.calls.at(-1)?.query.pagination).toEqual({ kind: "cursor", cursor: null, pageSize: 10 });
  });

  it("shows a restored cursor's rows without a place, and starts again on a new page size or query", async () => {
    const user = userEvent.setup();
    const port = manualPort();
    const { container } = render(
      <DataTable
        source={port}
        columns={columns}
        getRowId={idOf}
        aria-label="Items"
        features={[pagination(), searcher]}
        initialState={{ pagination: { kind: "cursor", cursor: "saved", pageSize: 10 } }}
      />,
    );
    await answerLast(port, { rows: items.slice(0, 4), total: null, nextCursor: "after" });
    expect(pagerText(container)).toEqual(["4 rows on this page", ""]);
    await user.click(button("Next page"));
    expect(announced(container)).toBe("Next page");
    await answerLast(port, { rows: items.slice(4, 8), total: null, nextCursor: null });
    await user.click(button("Previous page"));
    expect(port.calls.at(-1)?.query.pagination).toEqual({ kind: "cursor", cursor: "saved", pageSize: 10 });
    await user.click(button("narrow"));
    expect(port.calls.at(-1)?.query.pagination).toEqual({ kind: "cursor", cursor: null, pageSize: 10 });
    await answerLast(port, { rows: [], total: 0, nextCursor: null });
    expect(pagerText(container)).toEqual(["", "Page 1 of 1"]);
    await user.click(screen.getByRole("combobox", { name: "Rows per page" }));
    await user.click(await screen.findByRole("option", { name: "50" }));
    expect(port.calls.at(-1)?.query.pagination).toEqual({ kind: "cursor", cursor: null, pageSize: 50 });
  });
});
