// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { type ReactElement, useState } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { FakeTodoApi } from "../../../../../../packages/query/test/fake-todo-api";
import { todo } from "../../../../../../packages/query/test/fixtures";
import { createTodoClient } from "../../../../test/todos/client";
import { providersOf } from "../../../../test/todos/providers";
import { stubResizeObserver } from "../../../../test/todos/resize-observer";
import { loadTodosPage } from "../application/load-todos-page";
import { ListPanel } from "../components/list-panel";
import { toOrder, toPageRequest, type TodosSearch, withoutDefaults, toPageLoad } from "../models/todos-search";
import { withGridChange } from "../utils/table-query";

/** The newest first, which is neither the order of the titles nor that of the last changes. */
const TODOS = [
  todo(3, { title: "Banana", updatedAt: 20 }),
  todo(2, { title: "Cherry", done: true, updatedAt: 30 }),
  todo(1, { title: "Apple", updatedAt: 10 }),
];
const FETCHED = ["Banana", "Cherry", "Apple"];
const HEADINGS = ["Title", "Status", "Added", "Last changed"];

/** Every address the page had, the present one last, as its query string would have it. */
type Addresses = object[];

/** The address without the parts that have no value, which the router leaves out as well. */
function toAddress(search: TodosSearch): object {
  return JSON.parse(JSON.stringify(search));
}

/** Holds the address, as the router does in the app. */
function Page({ first, addresses }: { readonly first: TodosSearch; readonly addresses: Addresses }): ReactElement {
  const [search, setSearch] = useState(first);
  return (
    <ListPanel
      filters={search}
      onFiltersChange={(next): void => {
        addresses.push(toAddress(next));
        setSearch(next);
      }}
    />
  );
}

/** Opens the page at an address and waits for its rows. */
async function open(first: TodosSearch = {}): Promise<{ server: FakeTodoApi; addresses: Addresses }> {
  const server = new FakeTodoApi(TODOS);
  const addresses: Addresses = [];
  render(<Page first={first} addresses={addresses} />, { wrapper: providersOf(createTodoClient(server).client) });
  await screen.findByRole("row", { name: /Banana/u });
  return { server, addresses };
}

/** The heading of a column. Its sort button says "Sort" after the name, to a screen reader. */
function heading(name: string): HTMLElement {
  return screen.getByRole("columnheader", { name: new RegExp(`^${name}(, Sort)?$`, "u") });
}

/** The columns that say they are sorted, and how. */
function sorted(): string[] {
  return HEADINGS.map((name) => `${name} ${heading(name).getAttribute("aria-sort")}`).filter((state) => !state.endsWith(" none"));
}

/** The titles on screen, from top to bottom. */
function titles(): string[] {
  return screen.getAllByRole("row").flatMap(({ textContent }) => FETCHED.filter((title) => textContent.includes(title)));
}

function press(name: string): void {
  fireEvent.click(within(heading(name)).getByRole("button"));
}

afterEach(cleanup);
stubResizeObserver();

describe("the headings", () => {
  it("show no column as sorted while the todos are as they were fetched", async () => {
    const { server } = await open();

    expect(titles()).toEqual(FETCHED);
    expect(sorted()).toEqual([]);
    expect(server.log.filter((line) => line.includes("/todos?"))).toEqual(["GET /todos?limit=10&page=1"]);
  });

  it.each([
    { name: "Title", sort: "title", ascending: ["Apple", "Banana", "Cherry"], descending: ["Cherry", "Banana", "Apple"] },
    { name: "Status", sort: "done", ascending: ["Banana", "Apple", "Cherry"], descending: ["Cherry", "Banana", "Apple"] },
    { name: "Added", sort: "createdAt", ascending: ["Apple", "Cherry", "Banana"], descending: FETCHED },
    {
      name: "Last changed",
      sort: "updatedAt",
      ascending: ["Apple", "Banana", "Cherry"],
      descending: ["Cherry", "Banana", "Apple"],
    },
  ])("sort by $name up, then down, and then not at all", async ({ name, sort, ascending, descending }) => {
    const { addresses } = await open();

    press(name);
    await waitFor(() => expect(titles()).toEqual(ascending));
    expect(sorted()).toEqual([`${name} ascending`]);

    press(name);
    await waitFor(() => expect(titles()).toEqual(descending));
    expect(sorted()).toEqual([`${name} descending`]);

    press(name);
    await waitFor(() => expect(titles()).toEqual(FETCHED));
    expect(sorted()).toEqual([]);

    expect(addresses).toEqual([{ sort, order: "asc" }, { sort, order: "desc" }, {}]);
  });

  it("start with ascending on another column", async () => {
    const { addresses } = await open({ sort: "title", order: "desc" });

    press("Added");

    expect(sorted()).toEqual(["Added ascending"]);
    expect(addresses).toEqual([{ sort: "createdAt", order: "asc" }]);
  });

  it("keep the search and the page size, and go back to the first page", async () => {
    const { addresses } = await open({ text: "a", page: 2, size: 20, sort: "title", order: "desc" });

    press("Title");

    expect(addresses).toEqual([{ text: "a", size: 20 }]);
  });
});

describe("the choice of order beside the cards", () => {
  /** Chooses an order in the list with Enter: jsdom has no pointer sequence for a click to select. */
  async function choose(label: string): Promise<void> {
    fireEvent.click(screen.getByRole("combobox", { name: /^Sort:/u }));
    fireEvent.keyDown(await screen.findByRole("option", { name: label }), { key: "Enter" });
  }

  it("sorts, and has no order in the address for the one the todos arrive in", async () => {
    const { addresses } = await open({ page: 2 });
    const choice = screen.getByRole("combobox", { name: /^Sort:/u });
    expect(choice.textContent).toContain("Newest first");

    await choose("Title, A to Z");
    await waitFor(() => expect(titles()).toEqual(["Apple", "Banana", "Cherry"]));
    expect(choice.textContent).toContain("Title, A to Z");

    await choose("Newest first");
    await waitFor(() => expect(titles()).toEqual(FETCHED));
    expect(sorted()).toEqual([]);
    expect(addresses).toEqual([{ sort: "title", order: "asc" }, {}]);
  });
});

describe("the server", () => {
  it.each<{ search: TodosSearch; states: string[] }>([
    { search: {}, states: ["none", "none", "none", "none"] },
    { search: { sort: "createdAt", order: "desc" }, states: ["none", "none", "descending", "none"] },
  ])("renders the headings of $search as the browser does", async ({ search, states }) => {
    const { client } = createTodoClient(new FakeTodoApi(TODOS));
    await loadTodosPage({ client, ...toPageLoad({ ...search, tab: "todos" }), isOpening: true });
    const Providers = providersOf(client);

    const html = renderToString(
      <Providers>
        <ListPanel filters={search} onFiltersChange={(): void => undefined} />
      </Providers>,
    );

    expect([...html.matchAll(/aria-sort="(?<state>\w+)"/gu)].map(({ groups }) => groups?.["state"])).toEqual(states);
    client.queryClient.clear();
  });
});

describe("the order in the address", () => {
  it.each<{ search: TodosSearch; order: ReturnType<typeof toOrder> }>([
    { search: {}, order: undefined },
    { search: { sort: "title" }, order: { sort: "title", order: "desc" } },
    { search: { order: "asc" }, order: { sort: "createdAt", order: "asc" } },
    { search: { sort: "done", order: "asc" }, order: { sort: "done", order: "asc" } },
  ])("of $search is read as the API reads it", ({ search, order }) => {
    expect(toOrder(search)).toEqual(order);
    expect(toPageRequest(search)).toEqual({ filters: {}, page: 1, limit: 10, ...order });
  });

  it("stays when it is the one the todos arrive in, because a column was chosen", () => {
    expect(toAddress(withoutDefaults({ sort: "createdAt", order: "desc", page: 1, size: 10 }))).toEqual({
      sort: "createdAt",
      order: "desc",
    });
  });

  it("is dropped when the table sorts by something the API cannot", () => {
    const change = withGridChange({}, { slice: "sorting", value: [{ id: "colour", desc: false }] });

    expect(toAddress(change)).toEqual({ order: "asc" });
  });
});
