import type { ErrorCode, GridQuery } from "@repo/contracts";
import { encodeGridQueryParams } from "@repo/ui-kit-logic";
import { toastMessage } from "@repo/ui/components/toast";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { failure, hold } from "../../../../../../packages/query/test/fake-api";
import { todo } from "../../../../../../packages/query/test/fixtures";
import { DemoApi } from "../../../../../../packages/query/test/stub-api";
import { choose, openPage, press, row, select, titles, type, visit } from "../../../../test/todos/open-todos";
import { FIRST_TODO_GRID_QUERY } from "../application/todo-grid-query";

const milk = todo(3, { title: "Buy milk" });
const oats = todo(2, { title: "Buy oats", done: true });
const call = todo(1, { title: "Call Ann" });

/** The address of a grid query, as the grid writes it. */
function addressOf(query: Partial<GridQuery>): Map<string, string> {
  return encodeGridQueryParams({ ...FIRST_TODO_GRID_QUERY, ...query }, FIRST_TODO_GRID_QUERY);
}

/** The address of the status filter with one choice. */
function statusIs(done: boolean): Map<string, string> {
  return addressOf({
    filter: {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "done", operator: "eq", value: done }],
    },
  });
}

/** Chooses in the status filter with Enter: jsdom has no pointer sequence for a click to select. */
async function filter(label: RegExp): Promise<void> {
  fireEvent.click(screen.getByRole("combobox", { name: /^Status/u }));
  fireEvent.keyDown(await screen.findByRole("option", { name: label }), { key: "Enter" });
}

/** Types into the search box. */
function search(text: string): void {
  fireEvent.change(screen.getByRole("searchbox", { name: "Search todos" }), { target: { value: text } });
}

/** The bar that acts on the selected todos. */
function bulkBar(): HTMLElement {
  return screen.getByRole("group", { name: "Bulk actions" });
}

/** Answers the question a destructive bulk action asks first: `true` goes ahead, `false` cancels. */
async function answerDelete(rows: string, goAhead: boolean): Promise<void> {
  const dialog = await screen.findByRole("alertdialog", { name: `Delete ${rows}?` });
  expect(within(dialog).getByText("This acts on the selected rows only.")).toBeDefined();
  fireEvent.click(within(dialog).getByRole("button", { name: goAhead ? "Delete" : "Cancel" }));
}

/** The last query the grid sent the API. */
function lastQuery(server: DemoApi): GridQuery | undefined {
  return server.gridQueries.at(-1);
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the table", () => {
  it("says that it is loading, and then shows the todos with what is known of them", async () => {
    visit(new DemoApi([milk, oats]));
    expect(screen.getByText("Loading todos…")).toBeDefined();

    await waitFor(() => expect(titles()).toEqual(["Buy milk", "Buy oats"]));

    expect(within(row("Buy milk")).getByText("To do")).toBeDefined();
    expect(within(row("Buy oats")).getByText("Done")).toBeDefined();
    // The only box in a row is the one that selects it.
    expect(within(row("Buy oats")).getAllByRole("checkbox")).toHaveLength(1);
    expect(within(row("Buy oats")).getAllByText(/1970/u)).toHaveLength(2);
  });

  it("asks the API for one page, with nothing narrowed or sorted, and counts by status", async () => {
    const { server } = await openPage([milk, oats]);

    expect(lastQuery(server)).toEqual(FIRST_TODO_GRID_QUERY);
    expect(server.log).toContain("QUERY /todos/grid/facets");
    fireEvent.click(screen.getByRole("combobox", { name: /^Status/u }));
    expect(await screen.findByRole("option", { name: /^To do.*1/u })).toBeDefined();
    expect(screen.getByRole("option", { name: /^Done.*1/u })).toBeDefined();
  });

  it("pages through all todos, and keeps the page in the address", async () => {
    const many = Array.from({ length: 12 }, (_none, index) => todo(12 - index, { title: `Todo ${12 - index}` }));
    const { address } = await openPage(many);
    expect(titles()).toHaveLength(10);

    press("Next page");
    await waitFor(() => expect(titles()).toEqual(["Todo 2", "Todo 1"]));
    expect(address.read().get("page")).toBe("2");

    // The kit's Select: a click opens it on the chosen size, the arrow moves on, Enter picks.
    fireEvent.click(screen.getByLabelText("Rows per page"));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("option", { name: "10" })));
    fireEvent.keyDown(screen.getByRole("option", { name: "10" }), { key: "ArrowDown" });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("option", { name: "20" })));
    fireEvent.keyDown(screen.getByRole("option", { name: "20" }), { key: "Enter" });
    await waitFor(() => expect(titles()).toHaveLength(12));
    expect(address.read().get("size")).toBe("20");
  });

  it("opens on the page of the address", async () => {
    const many = Array.from({ length: 12 }, (_none, index) => todo(12 - index, { title: `Todo ${12 - index}` }));

    await openPage(many, addressOf({ pagination: { kind: "offset", pageIndex: 1, pageSize: 10 } }));

    expect(titles()).toEqual(["Todo 2", "Todo 1"]);
  });

  it("says so when there are no todos", async () => {
    visit(new DemoApi([]));

    expect(await screen.findByText("Nothing to do yet. Add the first todo with the field above.")).toBeDefined();
  });

  it("tries again after the todos could not be loaded", async () => {
    const server = new DemoApi([milk]);
    const { handler } = server;
    server.handler = (): Response => failure("FORBIDDEN", "Not for you");
    visit(server);
    expect(await screen.findByText(/Not for you/u)).toBeDefined();

    server.handler = handler;
    press("Try again");

    await waitFor(() => expect(titles()).toEqual(["Buy milk"]));
  });

  it("follows what others do", async () => {
    const { server } = await openPage([milk]);

    act(() => server.announce({ type: "todo.created.v1", todo: todo(9, { title: "From someone else" }) }));

    await waitFor(() => expect(titles()).toEqual(["From someone else", "Buy milk"]));
  });

  it("hides a column, but never the title", async () => {
    await openPage([milk, oats]);
    press("Columns");
    fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Added" }));
    expect(screen.getByRole("menuitemcheckbox", { name: "Title" }).getAttribute("aria-disabled")).toBe("true");

    await waitFor(() => expect(screen.queryByRole("columnheader", { name: /^Added/u })).toBeNull());
    expect(screen.getByRole("columnheader", { name: /^Last changed/u })).toBeDefined();
  });

  it("exports every matching todo as a file the API makes", async () => {
    const createObjectURL = vi.fn((): string => "blob:todos");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const { server } = await openPage([milk, oats]);

    press("Export as CSV");
    const dialog = await screen.findByRole("dialog", { name: "Export as CSV" });
    fireEvent.click(within(dialog).getByRole("radio", { name: /^Every matching row/u }));
    press("Export", dialog);

    await waitFor(() => expect(server.log).toContain("QUERY /todos/grid/export"));
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledOnce());
  });
});

describe("the cards", () => {
  it("show each todo with its status and its menu, for narrow screens", async () => {
    await openPage([milk, oats]);
    const cards = screen.getByRole("list");

    expect(within(cards).getByText("Buy milk")).toBeDefined();
    expect(within(cards).getByText("To do")).toBeDefined();
    fireEvent.click(within(cards).getByRole("button", { name: "Open the menu of Buy milk" }));
    expect(await screen.findByRole("menuitem", { name: /^Mark as done/u })).toBeDefined();
  });
});

describe("adding", () => {
  it("shows the todo once it is saved, and makes room for the next", async () => {
    const { server } = await openPage([milk]);
    type("New todo", "  Water the plants ");
    press("Add");

    await waitFor(() => expect(titles()).toEqual(["Water the plants", "Buy milk"]));
    expect(screen.getByLabelText<HTMLInputElement>("New todo").value).toBe("");
    expect(document.activeElement).toBe(screen.getByLabelText("New todo"));
    expect(server.stored.map(({ title }) => title)).toEqual(["Water the plants", "Buy milk"]);
  });

  it("asks for a title", async () => {
    await openPage([milk]);
    expect(screen.queryByRole("alert")).toBeNull();

    press("Add");

    expect((await screen.findByRole("alert")).textContent).toBe("Enter a title");
    expect(screen.getByLabelText("New todo").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(screen.getByLabelText("New todo"));

    type("New todo", "Fine");
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("gives the title back when the todo was refused", async () => {
    const { server, messages } = await openPage([milk]);
    server.refusesChanges = true;
    type("New todo", "Water the plants");
    press("Add");

    await waitFor(() => expect(messages).toEqual(["The list is locked"]));
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>("New todo").value).toBe("Water the plants"));
    expect(titles()).toEqual(["Buy milk"]);
  });

  it("does not overwrite what was typed since", async () => {
    const { server, messages } = await openPage([milk]);
    const gate = hold<undefined>();
    const { handler } = server;
    server.handler = async (received): Promise<Response> => {
      if (received.method !== "POST" || received.path !== "/todos") return handler(received);
      await gate.promise;
      return failure("CONFLICT");
    };
    type("New todo", "Water the plants");
    press("Add");
    // The form sends once its check has run: wait until it has, and emptied the field, before typing the next one.
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>("New todo").value).toBe(""));
    expect(titles()).toEqual(["Water the plants", "Buy milk"]);
    type("New todo", "Next one");
    gate.resolve(undefined);

    await waitFor(() => expect(messages).toHaveLength(1));
    expect(titles()).toEqual(["Buy milk"]);
    expect(screen.getByLabelText<HTMLInputElement>("New todo").value).toBe("Next one");
  });
});

describe("changing", () => {
  it("marks a todo as done and as not done from its menu", async () => {
    const { server } = await openPage([milk, oats]);
    press("Open the menu of Buy milk", row("Buy milk"));
    const menu = await screen.findByRole("menu");
    expect(within(menu).queryByRole("menuitem", { name: /^Mark as not done/u })).toBeNull();
    fireEvent.click(within(menu).getByRole("menuitem", { name: /^Mark as done/u }));

    await waitFor(() => expect(within(row("Buy milk")).getByText("Done")).toBeDefined());
    await waitFor(() => expect(server.stored).toMatchObject([{ title: "Buy milk", done: true }, {}]));
    expect(server.log).toContain(`PATCH /todos/${milk.id}`);

    await choose("Buy milk", /^Mark as not done/u);
    await waitFor(() => expect(within(row("Buy milk")).getByText("To do")).toBeDefined());
    await waitFor(() => expect(server.stored).toMatchObject([{ title: "Buy milk", done: false }, {}]));
  });

  it("marks the selected todos as done with one command", async () => {
    const { server } = await openPage([milk, oats, call]);
    select("Buy milk");
    select("Call Ann");
    press("Mark as done", bulkBar());

    await waitFor(() => expect(server.stored).toMatchObject([{ done: true }, { done: true }, { done: true }]));
    expect(server.log.filter((line) => line.includes("/todos/grid/update"))).toHaveLength(1);
    expect(server.log.filter((line) => line.startsWith("PATCH"))).toEqual([]);
    await waitFor(() => expect(within(row("Call Ann")).getByText("Done")).toBeDefined());
  });

  it("marks every matching todo as not done, after saying how many", async () => {
    const many = Array.from({ length: 12 }, (_none, index) => todo(12 - index, { title: `Todo ${12 - index}`, done: true }));
    const { server } = await openPage(many);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    press("Select all 12 matching rows");
    press("Mark as not done", bulkBar());
    const dialog = await screen.findByRole("alertdialog", { name: "Mark as not done 12 rows?" });
    press("Mark as not done", dialog);

    await waitFor(() => expect(server.stored.every(({ done }) => !done)).toBe(true));
  });

  it("says that the selected todos were not changed when the API refuses", async () => {
    const { server } = await openPage([milk, oats, call]);
    server.refusesChanges = true;
    select("Buy milk");
    select("Call Ann");
    press("Mark as done", bulkBar());

    expect(await within(bulkBar()).findByText(/was refused: The list is locked/u)).toBeDefined();
    expect(server.stored).toMatchObject([{ done: false }, { done: true }, { done: false }]);
  });

  it("replaces a todo with what was edited", async () => {
    const { server } = await openPage([milk, oats]);
    await choose("Buy milk", /^Edit/u);
    const dialog = await screen.findByRole("dialog", { name: "Edit todo" });
    type("Title", "Buy oat milk");
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Done" }));
    press("Save changes");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(titles()).toEqual(["Buy oat milk", "Buy oats"]));
    expect(server.stored).toMatchObject([{ title: "Buy oat milk", done: true }, {}]);
    expect(server.log).toContain(`PUT /todos/${milk.id}`);
  });

  it("does not save a todo without a title", async () => {
    const { server } = await openPage([milk, oats]);
    await choose("Buy milk", /^Edit/u);
    await screen.findByRole("dialog");
    type("Title", " ");
    press("Save changes");

    expect((await screen.findByRole("alert")).textContent).toBe("Enter a title");
    expect(document.activeElement).toBe(screen.getByLabelText("Title"));

    press("Cancel");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(server.stored).toEqual([milk, oats]);
  });

  it("keeps the dialog open until an edited todo is saved, and what was typed when it is not", async () => {
    const { server, messages } = await openPage([milk, oats]);
    await choose("Buy milk", /^Edit/u);
    const dialog = await screen.findByRole("dialog", { name: "Edit todo" });
    server.refusesChanges = true;
    type("Title", "Buy oat milk");
    press("Save changes");
    await waitFor(() => expect(messages).toEqual(["The list is locked"]));

    const save = within(dialog).getByRole<HTMLButtonElement>("button", { name: "Save changes" });
    await waitFor(() => expect(save.disabled).toBe(false));
    expect(screen.getByLabelText<HTMLInputElement>("Title").value).toBe("Buy oat milk");

    server.refusesChanges = false;
    fireEvent.click(save);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(server.stored).toMatchObject([{ title: "Buy oat milk" }, {}]);
  });
});

describe("deleting", () => {
  it("asks first, and gives the focus back to the menu when the todo stays", async () => {
    const { server } = await openPage([milk, oats]);
    await choose("Buy milk", /^Delete/u);
    await screen.findByRole("alertdialog", { name: "Delete “Buy milk”?" });

    press("Keep it");

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(server.stored).toEqual([milk, oats]);
    await waitFor(() =>
      expect(document.activeElement).toBe(within(row("Buy milk")).getByRole("button", { name: "Open the menu of Buy milk" })),
    );
  });

  it("removes the todo and moves the focus to the heading", async () => {
    const { server } = await openPage([milk, oats]);
    await choose("Buy milk", /^Delete/u);
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(titles()).toEqual(["Buy oats"]));
    await waitFor(() => expect(server.stored).toEqual([oats]));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Todos" })));
  });

  it("deletes the selected todos with one command", async () => {
    const { server } = await openPage([milk, oats, call]);
    select("Buy milk");
    select("Call Ann");
    press("Delete", bulkBar());
    await answerDelete("2 rows", true);

    await waitFor(() => expect(titles()).toEqual(["Buy oats"]));
    expect(server.stored).toEqual([oats]);
    expect(server.log.filter((line) => line.includes("/todos/grid/remove"))).toHaveLength(1);
  });

  it("asks before it deletes the selected todos, and deletes nothing when the question is cancelled", async () => {
    const { server } = await openPage([milk, oats]);
    select("Buy milk");
    press("Delete", bulkBar());
    await answerDelete("1 row", false);

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(titles()).toEqual(["Buy milk", "Buy oats"]);
    expect(server.log.filter((line) => line.includes("/todos/grid/remove"))).toEqual([]);
  });

  it("loads the todos that move up when a whole page was deleted", async () => {
    const many = Array.from({ length: 11 }, (_none, index) => todo(11 - index, { title: `Todo ${11 - index}` }));
    await openPage(many);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    press("Delete", bulkBar());
    await answerDelete("10 rows", true);

    await waitFor(() => expect(titles()).toEqual(["Todo 1"]));
  });
});

describe("details", () => {
  it("fetches the todo when it is opened", async () => {
    const { server } = await openPage([milk, oats]);
    act(() => server.announce({ type: "todo.updated.v1", todo: { ...oats, title: "Buy more oats" } }));
    await waitFor(() => expect(titles()).toEqual(["Buy milk", "Buy more oats"]));
    await choose("Buy more oats", /^View/u);

    const dialog = await screen.findByRole("dialog", { name: "Buy more oats" });
    expect(within(dialog).getByText("Done")).toBeDefined();
    await waitFor(() => expect(server.log).toContain(`GET /todos/${oats.id}`));

    press("Close");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("opens from the row's View, and not from the title, which is plain text", async () => {
    await openPage([milk, oats]);
    expect(within(row("Buy milk")).queryByRole("link")).toBeNull();
    await choose("Buy milk", /^View/u);

    expect(within(await screen.findByRole("dialog", { name: "Buy milk" })).getByText("To do")).toBeDefined();
  });

  it.each<{ code: ErrorCode; title: string }>([
    { code: "NOT_FOUND", title: "This todo was deleted" },
    { code: "FORBIDDEN", title: "The details could not be loaded" },
  ])("says what is wrong after $code, and tries again", async ({ code, title }) => {
    const { server } = await openPage([milk, oats]);
    const { handler } = server;
    server.handler = (): Response => failure(code);
    await choose("Buy milk", /^View/u);
    expect(await screen.findByText(title)).toBeDefined();
    expect(screen.getByRole("dialog", { name: "Buy milk" })).toBeDefined();

    server.handler = handler;
    press("Try again", screen.getByRole("dialog"));

    await waitFor(() => expect(screen.queryByText(title)).toBeNull());
  });
});

describe("finding", () => {
  it("searches on the API after a pause in typing, and keeps the search in the address", async () => {
    const { server, address } = await openPage([milk, call]);
    search("ann");

    await waitFor(() => expect(titles()).toEqual(["Call Ann"]));
    expect(lastQuery(server)?.search).toBe("ann");
    expect(address.read().get("q")).toBe("ann");
  });

  it("filters by status on the API, as a boolean", async () => {
    const { server } = await openPage([milk, oats]);
    await filter(/^Done/u);

    await waitFor(() => expect(titles()).toEqual(["Buy oats"]));
    expect(lastQuery(server)?.filter).toEqual({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "done", operator: "eq", value: true }],
    });
  });

  it("opens with the filter of the address", async () => {
    await openPage([milk, oats, call], statusIs(false));

    expect(titles()).toEqual(["Buy milk", "Call Ann"]);
  });

  it("clears a filter and a search that find nothing, one after the other", async () => {
    await openPage([milk, oats], statusIs(true));
    search("zebra");
    expect(await screen.findByText("No todo matches")).toBeDefined();

    press("Clear filters");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull());
    expect(titles()).toEqual([]);
    press("Clear search");

    await waitFor(() => expect(titles()).toEqual(["Buy milk", "Buy oats"]));
  });
});

describe("errors", () => {
  it("shows no message of its own for a failed bulk change that the bar reports", async () => {
    const showError = vi.spyOn(toastMessage, "error");
    const { server } = await openPage([milk, oats]);
    server.refusesChanges = true;
    select("Buy milk");
    press("Delete", bulkBar());
    await answerDelete("1 row", true);

    await waitFor(() => expect(within(bulkBar()).queryByText(/was refused: The list is locked/u)).not.toBeNull());
    expect(showError).not.toHaveBeenCalled();
  });
});

describe("the focus", () => {
  it("moves to the heading when the row that had it no longer matches the filter", async () => {
    await openPage([milk, oats, call], statusIs(false));
    await choose("Buy milk", /^Mark as done/u);

    await waitFor(() => expect(titles()).toEqual(["Call Ann"]));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Todos" })));
  });

  it("stays with the table when the selected todos were changed", async () => {
    await openPage([milk, oats, call], statusIs(false));
    select("Buy milk");
    press("Mark as done", bulkBar());

    await waitFor(() => expect(titles()).toEqual(["Call Ann"]));
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });
});

describe("before the API answers", () => {
  /** Holds every change until `release`, then answers it as the fake API does, or refuses it. */
  function holdChanges(server: DemoApi): { release: (refuse?: boolean) => void } {
    const gate = hold<boolean>();
    const { handler } = server;
    server.handler = async (received): Promise<Response> => {
      if (received.method === "GET") return handler(received);
      return (await gate.promise) ? failure("CONFLICT") : handler(received);
    };
    return { release: (refuse = false): void => gate.resolve(refuse) };
  }

  it("shows a mark at once, and keeps it when the API agrees", async () => {
    const { server } = await openPage([milk, oats]);
    const { release } = holdChanges(server);
    await choose("Buy milk", /^Mark as done/u);

    await waitFor(() => expect(within(row("Buy milk")).getByText("Done")).toBeDefined());
    expect(server.stored).toMatchObject([{ title: "Buy milk", done: false }, {}]);
    release();
    await waitFor(() => expect(server.stored).toMatchObject([{ title: "Buy milk", done: true }, {}]));
    expect(within(row("Buy milk")).getByText("Done")).toBeDefined();
  });

  it("takes a mark back when the API refuses it", async () => {
    const { server, messages } = await openPage([milk, oats]);
    const { release } = holdChanges(server);
    await choose("Buy milk", /^Mark as done/u);
    await waitFor(() => expect(within(row("Buy milk")).getByText("Done")).toBeDefined());

    release(true);

    await waitFor(() => expect(within(row("Buy milk")).getByText("To do")).toBeDefined());
    expect(messages).toHaveLength(1);
  });

  it("shows a new todo at the top of the first page, and a deleted one gone, at once", async () => {
    const { server } = await openPage([milk, oats]);
    const { release } = holdChanges(server);
    type("New todo", "Water the plants");
    press("Add");

    await waitFor(() => expect(titles()).toEqual(["Water the plants", "Buy milk", "Buy oats"]));
    expect(server.stored).toHaveLength(2);
    await choose("Buy oats", /^Delete/u);
    press("Delete", await screen.findByRole("alertdialog"));
    await waitFor(() => expect(titles()).toEqual(["Water the plants", "Buy milk"]));
    expect(server.stored).toHaveLength(2);

    release();
    await waitFor(() => expect(server.stored.map(({ title }) => title)).toEqual(["Water the plants", "Buy milk"]));
  });
});

describe("the layout", () => {
  /** The density the table shows its rows in. */
  const densityShown = (): string | null =>
    document.querySelector("[data-slot=data-table-root]")?.getAttribute("data-density") ?? null;

  it("remembers which columns were hidden, and the density", async () => {
    await openPage([milk]);
    press("Columns");
    fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Added" }));
    await waitFor(() => expect(screen.queryByRole("columnheader", { name: /^Added/u })).toBeNull());
    press("Density");
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Compact" }));
    await waitFor(() => expect(densityShown()).toBe("compact"));
    cleanup();

    await openPage([milk]);

    await waitFor(() => expect(screen.queryByRole("columnheader", { name: /^Added/u })).toBeNull());
    expect(screen.getByRole("columnheader", { name: /^Last changed/u })).toBeDefined();
    expect(densityShown()).toBe("compact");
  });
});
