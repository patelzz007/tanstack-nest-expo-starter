// @vitest-environment jsdom
import { createMemoryGridUrlState, encodeGridQueryParams, gridUrlParamNames } from "@repo/ui-kit-logic";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { todo } from "../../../../../../packages/query/test/fixtures";
import { DemoApi } from "../../../../../../packages/query/test/stub-api";
import { createTodoClient } from "../../../../test/todos/client";
import { openPage, type OpenPage, titles } from "../../../../test/todos/open-todos";
import { providersOf } from "../../../../test/todos/providers";
import { loadTodosPage } from "../application/load-todos-page";
import { FIRST_TODO_GRID_QUERY } from "../application/todo-grid-query";
import { TodosScreen } from "../todos-screen";

/** The newest first, which is neither the order of the titles nor that of the last changes. */
const TODOS = [
  todo(3, { title: "Banana", updatedAt: 20 }),
  todo(2, { title: "Cherry", done: true, updatedAt: 30 }),
  todo(1, { title: "Apple", updatedAt: 10 }),
];
const FETCHED = ["Banana", "Cherry", "Apple"];
const HEADINGS = ["Title", "Status", "Added", "Last changed"];

/** The address of a page sorted by `field`. */
function sortedBy(field: string, direction: "asc" | "desc"): Map<string, string> {
  return encodeGridQueryParams(
    { ...FIRST_TODO_GRID_QUERY, sorting: [{ field, direction, nulls: "last" }] },
    FIRST_TODO_GRID_QUERY,
  );
}

/** The heading of a column. */
function heading(name: string): HTMLElement {
  return screen.getByRole("columnheader", { name: new RegExp(`^${name}`, "u") });
}

/** The columns that say they are sorted, and how. */
function sorted(): string[] {
  return HEADINGS.map((name) => `${name} ${heading(name).getAttribute("aria-sort") ?? "none"}`).filter(
    (state) => !state.endsWith(" none"),
  );
}

/** Presses the sorting button of a heading. */
function press(name: string): void {
  fireEvent.click(within(heading(name)).getByRole("button", { name: new RegExp(`^${name}`, "u") }));
}

/** The sorts of the last query the API was asked. */
function lastSorting({ server }: OpenPage): readonly { readonly field: string; readonly direction: string }[] {
  return (server.gridQueries.at(-1)?.sorting ?? []).map(({ field, direction }) => ({ field, direction }));
}

afterEach(cleanup);

describe("the headings", () => {
  it("show no column as sorted while the todos are in the API's order", async () => {
    const page = await openPage(TODOS);

    expect(titles()).toEqual(FETCHED);
    expect(sorted()).toEqual([]);
    expect(lastSorting(page)).toEqual([]);
  });

  it.each([
    { name: "Title", field: "title", ascending: ["Apple", "Banana", "Cherry"], descending: ["Cherry", "Banana", "Apple"] },
    // Two todos of one status go by ID, as the API breaks a tie.
    { name: "Status", field: "done", ascending: ["Apple", "Banana", "Cherry"], descending: ["Cherry", "Apple", "Banana"] },
    { name: "Added", field: "createdAt", ascending: ["Apple", "Cherry", "Banana"], descending: FETCHED },
    {
      name: "Last changed",
      field: "updatedAt",
      ascending: ["Apple", "Banana", "Cherry"],
      descending: ["Cherry", "Banana", "Apple"],
    },
  ])("sort by $name on the API up, then down, and then not at all", async ({ name, field, ascending, descending }) => {
    const page = await openPage(TODOS);

    press(name);
    await waitFor(() => expect(titles()).toEqual(ascending));
    expect(sorted()).toEqual([`${name} ascending`]);
    expect(lastSorting(page)).toEqual([{ field, direction: "asc" }]);
    expect(page.address.read().get("sort")).toMatch(new RegExp(`^${field}:asc`, "u"));

    press(name);
    await waitFor(() => expect(titles()).toEqual(descending));
    expect(sorted()).toEqual([`${name} descending`]);

    press(name);
    await waitFor(() => expect(titles()).toEqual(FETCHED));
    expect(sorted()).toEqual([]);
    expect(page.address.read().has("sort")).toBe(false);
  });

  it("open sorted as the address says", async () => {
    const page = await openPage(TODOS, sortedBy("title", "desc"));

    expect(titles()).toEqual(["Cherry", "Banana", "Apple"]);
    expect(sorted()).toEqual(["Title descending"]);
    expect(lastSorting(page)).toEqual([{ field: "title", direction: "desc" }]);
  });

  it("sort by one column at a time", async () => {
    const page = await openPage(TODOS, sortedBy("title", "desc"));

    press("Added");

    await waitFor(() => expect(sorted()).toEqual(["Added ascending"]));
    expect(lastSorting(page)).toEqual([{ field: "createdAt", direction: "asc" }]);
  });
});

describe("the server", () => {
  // The grid reads its address once it is in the browser, so the server renders the headings of the first query.
  it("renders the first page the route prefetched on the server, with its headings", async () => {
    const { client } = createTodoClient(new DemoApi(TODOS));
    await loadTodosPage({ client, gridQuery: FIRST_TODO_GRID_QUERY, isOpening: true });
    const Providers = providersOf(client);
    const address = createMemoryGridUrlState(gridUrlParamNames(), new Map());

    const html = renderToString(
      <Providers>
        <TodosScreen address={address} />
      </Providers>,
    );

    expect(html).not.toContain("Loading todos…");
    for (const { title } of TODOS) expect(html).toContain(title);
    expect([...html.matchAll(/aria-sort="(?<state>\w+)"/gu)].map(({ groups }) => groups?.["state"])).toEqual([
      "none",
      "none",
      "none",
      "none",
    ]);
    client.queryClient.clear();
  });
});
