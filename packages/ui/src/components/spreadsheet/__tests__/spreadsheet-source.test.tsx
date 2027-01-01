// A sheet the server fills (`source`): the sort, filter and search the person picks go out in the grid query, the
// rows come back in the server's order, and a formula about its own row follows its record. The server here is a
// test double that records each query and answers what the test tells it to; it never sorts or filters for the sheet.
import type { GridPage, GridQuery } from "@repo/contracts";
import {
  gridErr,
  gridOk,
  staticGridPlatform,
  type GridLoadError,
  type GridQueryCapabilities,
  type GridQueryPort,
  type GridResult,
} from "@repo/ui-kit-logic";
import { Spreadsheet, type SpreadsheetColumn, type SpreadsheetProps } from "@repo/ui/components/spreadsheet";
import { act, render } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { counterIds, screen, shown, useViewport, waitFor, within } from "./spreadsheet-fixtures";

useViewport();

/** One budget line as the server holds it. */
interface Entry {
  readonly id: string;
  readonly item: string;
  readonly amount: number;
}

const RENT: Entry = { id: "rent", item: "Rent", amount: 1200 };
const FOOD: Entry = { id: "food", item: "Food", amount: 400 };
const FUN: Entry = { id: "fun", item: "Fun", amount: 100 };

/** Item, Amount, and Double: a formula about the record's own row, wherever the server puts it. */
const COLUMNS: readonly SpreadsheetColumn<Entry>[] = [
  { id: "item", header: "Item", accessor: (entry) => entry.item, type: "text" },
  { id: "amount", header: "Amount", accessor: (entry) => entry.amount, type: "number" },
  {
    id: "double",
    header: "Double",
    accessor: (_entry, position) => `=B${String(position.rowNumber)}*2`,
    type: "number",
    formulas: true,
    readOnly: true,
  },
];

const EVERYTHING: GridQueryCapabilities = { sorting: true, filtering: true, search: true, grouping: false, totals: true };

/** What the test double answers a query with. */
type Answer = (
  query: GridQuery,
) => GridResult<GridPage<Entry>, GridLoadError> | Promise<GridResult<GridPage<Entry>, GridLoadError>>;

/** A page of `rows`, counted as `total`. */
function page(rows: readonly Entry[], total: number = rows.length): GridResult<GridPage<Entry>, GridLoadError> {
  return gridOk({ rows: [...rows], total, nextCursor: null });
}

/** A read port that records every query and answers with `answer`. */
function server(
  answer: Answer,
  capabilities: GridQueryCapabilities = EVERYTHING,
): { readonly port: GridQueryPort<Entry>; readonly asked: GridQuery[] } {
  const asked: GridQuery[] = [];
  return {
    asked,
    port: {
      capabilities,
      load: async (query) => {
        asked.push(query);
        return answer(query);
      },
    },
  };
}

/** Renders a sheet over `port`. */
function renderSource(
  port: GridQueryPort<Entry>,
  overrides: Partial<SpreadsheetProps<Entry>> = {},
): { readonly user: UserEvent } {
  const user = userEvent.setup();
  render(
    <Spreadsheet<Entry>
      source={port}
      columns={COLUMNS}
      getRowId={(entry) => entry.id}
      platform={staticGridPlatform("other")}
      ids={counterIds()}
      {...overrides}
    />,
  );
  return { user };
}

/** The bar's row count. */
function count(): string {
  return within(screen.getByRole("group", { name: "Sort and filter the rows" })).getByText(/rows?|Loading|Updating|loaded/u)
    .textContent;
}

/** Opens the select named `name` and picks `option`. */
async function pick(user: UserEvent, name: RegExp, option: string): Promise<void> {
  await user.click(screen.getByRole("combobox", { name }));
  await user.click(await screen.findByRole("option", { name: option }));
}

/** The last query the server was asked. */
function last(asked: readonly GridQuery[]): GridQuery | undefined {
  return asked.at(-1);
}

describe("a sheet the server fills", () => {
  it("asks for the first page in the server's order and shows the rows it answers", async () => {
    const { port, asked } = server(() => page([RENT, FOOD, FUN]));
    renderSource(port);
    expect(count()).toBe("Loading rows…");
    await waitFor(() => expect(shown("A1")).toBe("Rent"));
    expect(asked).toEqual([
      { sorting: [], filter: null, search: "", pagination: { kind: "offset", pageIndex: 0, pageSize: 1000 }, grouping: [] },
    ]);
    expect(shown("C1")).toBe("2400");
    expect(count()).toBe("3 rows");
  });

  it("sends the sort to the server and keeps each row's formula on its own record", async () => {
    const { port, asked } = server((query) => page(query.sorting.length === 0 ? [RENT, FOOD, FUN] : [FUN, FOOD, RENT]));
    const { user } = renderSource(port, { pageSize: 50 });
    await waitFor(() => expect(shown("A1")).toBe("Rent"));
    await pick(user, /Sort by/u, "Amount, smallest first");
    await waitFor(() => expect(shown("A1")).toBe("Fun"));
    expect(last(asked)?.sorting).toEqual([{ field: "amount", direction: "asc", nulls: "last" }]);
    expect(last(asked)?.pagination).toEqual({ kind: "offset", pageIndex: 0, pageSize: 50 });
    expect(shown("C1")).toBe("200");
    expect(shown("C3")).toBe("2400");
    await pick(user, /Sort by/u, "Item, Z to A");
    await waitFor(() => expect(last(asked)?.sorting).toEqual([{ field: "item", direction: "desc", nulls: "last" }]));
    await pick(user, /Sort by/u, "Sheet order");
    await waitFor(() => expect(shown("A1")).toBe("Rent"));
    expect(last(asked)?.sorting).toEqual([]);
    expect(screen.queryByRole("option", { name: /Double/u })).toBeNull();
  });

  it("filters text on the server, after a pause in typing", async () => {
    const { port, asked } = server((query) => page(query.filter === null ? [RENT, FOOD, FUN] : [FOOD]));
    const { user } = renderSource(port);
    await waitFor(() => expect(shown("A1")).toBe("Rent"));
    await pick(user, /Filter by/u, "Item");
    expect(screen.getByRole("combobox", { name: /Condition/u })).toHaveTextContent("contains");
    await user.type(screen.getByRole("textbox", { name: "Filter value" }), "oo");
    await waitFor(() => expect(shown("A1")).toBe("Food"));
    expect(last(asked)?.filter).toEqual({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "item", operator: "contains", value: "oo" }],
    });
    expect(asked.filter((query) => query.filter !== null)).toHaveLength(1);
    await pick(user, /Condition/u, "is");
    await waitFor(() =>
      expect(last(asked)?.filter?.children).toEqual([{ kind: "condition", field: "item", operator: "eq", value: "oo" }]),
    );
    await pick(user, /Filter by/u, "No filter");
    await waitFor(() => expect(last(asked)?.filter).toBeNull());
    expect(screen.queryByRole("textbox", { name: "Filter value" })).toBeNull();
  });

  it("filters numbers only once the words read as a number, and says so", async () => {
    const { port, asked } = server(() => page([RENT, FOOD, FUN]));
    const { user } = renderSource(port);
    await waitFor(() => expect(shown("A1")).toBe("Rent"));
    await pick(user, /Filter by/u, "Amount");
    const value = screen.getByRole("textbox", { name: "Filter value" });
    await user.type(value, "lots");
    expect(value).toHaveAttribute("aria-invalid", "true");
    expect(value).toHaveAccessibleDescription("Type a number to filter by.");
    await user.clear(value);
    await user.type(value, "300");
    await pick(user, /Condition/u, "is more than");
    await waitFor(() =>
      expect(last(asked)?.filter?.children).toEqual([{ kind: "condition", field: "amount", operator: "gt", value: 300 }]),
    );
    expect(value).toHaveAttribute("aria-invalid", "false");
    expect(asked.some((query) => JSON.stringify(query.filter).includes("lots"))).toBe(false);
  });

  it("searches on the server and clears everything at once", async () => {
    const { port, asked } = server((query) => page(query.search === "" ? [RENT, FOOD, FUN] : [RENT]));
    const { user } = renderSource(port, { initialQuery: { sort: { columnId: "amount", direction: "desc" } } });
    await waitFor(() => expect(shown("A1")).toBe("Rent"));
    expect(asked.at(0)?.sorting).toEqual([{ field: "amount", direction: "desc", nulls: "last" }]);
    await user.type(screen.getByRole("searchbox", { name: "Search the rows" }), " rent ");
    await waitFor(() => expect(last(asked)?.search).toBe("rent"));
    await waitFor(() => expect(count()).toBe("1 row"));
    await user.click(screen.getByRole("button", { name: "Clear sort and filter" }));
    await waitFor(() => expect(last(asked)).toMatchObject({ sorting: [], filter: null, search: "" }));
    expect(screen.queryByRole("button", { name: "Clear sort and filter" })).toBeNull();
  });

  it("says when it holds only the first rows of more", async () => {
    const { port } = server(() => page([RENT, FOOD], 2345));
    renderSource(port, { pageSize: 2 });
    await waitFor(() => expect(count()).toBe("The first 2 rows of 2,345"));
  });

  it("says the rows are updating while a new query is on its way", async () => {
    let release: () => void = () => undefined;
    const { port } = server((query) =>
      query.search === ""
        ? page([RENT, FOOD, FUN])
        : new Promise((resolve) => {
            release = () => resolve(page([RENT]));
          }),
    );
    const { user } = renderSource(port);
    await waitFor(() => expect(shown("A1")).toBe("Rent"));
    await user.type(screen.getByRole("searchbox", { name: "Search the rows" }), "r");
    await waitFor(() => expect(count()).toBe("Updating rows…"));
    await act(async () => release());
    await waitFor(() => expect(count()).toBe("1 row"));
  });

  it("says why the rows did not come and loads them again on Try again", async () => {
    let fail = true;
    const { port, asked } = server(() => (fail ? gridErr({ code: "unavailable", message: "offline" }) : page([RENT])));
    const { user } = renderSource(port);
    await waitFor(() => expect(count()).toContain("The rows could not be loaded: offline"));
    fail = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(shown("A1")).toBe("Rent"));
    expect(asked).toHaveLength(2);
  });

  it("offers only what the port can do", async () => {
    const { port } = server(() => page([RENT]), { ...EVERYTHING, sorting: false, filtering: false, search: false });
    renderSource(port);
    await waitFor(() => expect(count()).toBe("1 row"));
    expect(screen.queryByRole("combobox", { name: /Sort by|Filter by/u })).toBeNull();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("shows no test for a filter the server cannot run", async () => {
    const { port, asked } = server(() => page([RENT]));
    renderSource(port, { initialQuery: { filter: { columnId: "double", operator: "eq", value: "1" } } });
    await waitFor(() => expect(count()).toBe("1 row"));
    expect(asked.at(0)?.filter).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Filter value" })).toBeNull();
    expect(screen.getByRole("button", { name: "Clear sort and filter" })).toBeDefined();
  });

  it("is an empty sheet with neither records nor a source", () => {
    render(<Spreadsheet<Entry> columns={COLUMNS} getRowId={(entry) => entry.id} platform={staticGridPlatform("other")} />);
    expect(screen.getByRole("grid")).toHaveAttribute("aria-rowcount", "1");
    expect(screen.queryByRole("group", { name: "Sort and filter the rows" })).toBeNull();
  });
});
