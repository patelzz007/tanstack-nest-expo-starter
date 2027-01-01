import type { ErrorCode, Todo } from "@repo/contracts";
import type { AdminClient } from "@repo/query/admin";
import { Toaster, toastMessage } from "@repo/ui/components/toast";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { failure, hold } from "../../../../../../packages/query/test/fake-api";
import { FakeTodoApi } from "../../../../../../packages/query/test/fake-todo-api";
import { todo } from "../../../../../../packages/query/test/fixtures";
import { choose as chooseOption } from "../../../../../../packages/ui/test/choose";
import { createTodoClient } from "../../../../test/todos/client";
import { FakeAdminApi } from "../../../../test/todos/fake-admin-api";
import { providersOf } from "../../../../test/todos/providers";
import { stubResizeObserver } from "../../../../test/todos/resize-observer";
import { TodoToolbarPart } from "../components/todo-toolbar";
import type { TodosSearch } from "../models/todos-search";
import { TodosScreen } from "../todos-screen";

const milk = todo(3, { title: "Buy milk" });
const oats = todo(2, { title: "Buy oats", done: true });
const call = todo(1, { title: "Call Ann" });

type FiltersChange = (filters: TodosSearch, isTyping: boolean) => void;

/** The open page, with what the tests look at. */
interface OpenPage {
  readonly server: FakeTodoApi;
  readonly admin: FakeAdminApi;
  readonly client: AdminClient;
  readonly messages: string[];
  readonly onFiltersChange: ReturnType<typeof vi.fn<FiltersChange>>;
  /** Changes the address from outside, as the Back button does. */
  readonly goTo: (filters: TodosSearch) => void;
}

/** What listens to the address of the open page. */
const address: { go: (filters: TodosSearch) => void } = { go: (): void => undefined };

/** Holds what is in the address, as the router does in the app. */
function Page({
  first,
  onFiltersChange,
}: {
  readonly first: TodosSearch;
  readonly onFiltersChange: FiltersChange;
}): ReactElement {
  const [filters, setFilters] = useState(first);
  useEffect((): void => {
    address.go = setFilters;
  }, []);
  const change = useCallback<FiltersChange>(
    (next, isTyping): void => {
      onFiltersChange(next, isTyping);
      setFilters(next);
    },
    [onFiltersChange],
  );
  return <TodosScreen filters={filters} onFiltersChange={change} />;
}

/** Opens the list of the page on a server, without waiting for an answer. */
function visit(server: FakeTodoApi, first: TodosSearch = {}): OpenPage {
  const admin = FakeAdminApi.addTo(server);
  const { client, messages } = createTodoClient(server);
  const onFiltersChange = vi.fn<FiltersChange>();
  render(
    <>
      <Page first={{ tab: "todos", ...first }} onFiltersChange={onFiltersChange} />
      <Toaster />
    </>,
    { wrapper: providersOf(client) },
  );
  return { server, admin, client, messages, onFiltersChange, goTo: (filters): void => address.go(filters) };
}

/** Opens the page and waits for the first todos and the live stream. */
async function openPage(todos: readonly Todo[] = [milk, oats], first: TodosSearch = {}): Promise<OpenPage> {
  const page = visit(new FakeTodoApi(todos), first);
  await waitFor(() => expect(titles()).not.toEqual([]));
  await screen.findByText("Live");
  return page;
}

/** The titles in `area`, from top to bottom. */
function titlesIn(area: HTMLElement): string[] {
  return within(area)
    .queryAllByRole("button", { name: /, show details$/ })
    .map(({ textContent }) => textContent.replace(", show details", ""));
}

/**
 * The titles in the table, from top to bottom. The cards repeat them below the `sm` width; jsdom has no stylesheet, so
 * both are in the page, and the table is where the tests look unless they are about the cards.
 */
function titles(): string[] {
  return titlesIn(screen.getByRole("table", { name: "Todos" }));
}

/** The row of a todo. */
function row(title: string): HTMLElement {
  return screen.getByRole("row", { name: new RegExp(title) });
}

/** The list of cards, which shows instead of the table below the `sm` width. */
function cards(): HTMLElement {
  const list = document.querySelector<HTMLElement>('[data-slot="data-table-cards"]');
  if (list === null) throw new Error("There are no cards");
  return list;
}

/** The card of a todo. */
function card(title: string): HTMLElement {
  const found = within(cards())
    .getAllByRole("listitem")
    .find(({ textContent }) => textContent.includes(title));
  if (found === undefined) throw new Error(`There is no card of ${title}`);
  return found;
}

/**
 * The bar of the selected todos. An open dialog hides it from assistive technology, not from the eye, so it is found by
 * its place.
 */
function bulkBar(): HTMLElement {
  const bar = document.querySelector<HTMLElement>('[data-slot="data-table-bulk-bar"]');
  if (bar === null) throw new Error("Nothing is selected");
  return bar;
}

/** Presses an action in the bar of the selected todos. */
function bulk(name: string): void {
  press(name, screen.getByRole("group", { name: "Selected todos" }));
}

/** Presses a button. A browser gives it the focus as well. */
function press(name: string, area: HTMLElement = document.body): void {
  const button = within(area).getByRole("button", { name });
  button.focus();
  fireEvent.click(button);
}

/** Opens the menu at the end of a row, or on a card. */
async function openMenu(title: string, area: HTMLElement = row(title)): Promise<HTMLElement> {
  press(`Open the menu of ${title}`, area);
  return screen.findByRole("menu");
}

/** Chooses from the menu of a row, or of a card. */
async function choose(title: string, action: RegExp, area: HTMLElement = row(title)): Promise<void> {
  fireEvent.click(within(await openMenu(title, area)).getByRole("menuitem", { name: action }));
}

/** Selects a row. */
function select(title: string): void {
  fireEvent.click(within(row(title)).getByRole("checkbox", { name: `Select ${title}` }));
}

/** Chooses in the filter with Enter: jsdom has no pointer sequence for a click to select. */
async function filter(label: string): Promise<void> {
  fireEvent.click(screen.getByRole("combobox", { name: /^Status/ }));
  fireEvent.keyDown(await screen.findByRole("option", { name: label }), { key: "Enter" });
}

/** Types into the field with this label. */
function type(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

/** The search field of the table. Its search landmark has the same name, so it is found by its role. */
function searchField(): HTMLInputElement {
  return screen.getByRole<HTMLInputElement>("searchbox", { name: "Search todos" });
}

/** Types into the search field of the table. */
function search(value: string): void {
  fireEvent.change(searchField(), { target: { value } });
}

stubResizeObserver();

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the table", () => {
  it("says that it is loading, and then shows the todos with what is known of them", async () => {
    visit(new FakeTodoApi([milk, oats]));
    expect(screen.getByText("Loading todos…")).toBeDefined();

    await waitFor(() => expect(titles()).toEqual(["Buy milk", "Buy oats"]));

    expect(screen.queryByText("Loading todos…")).toBeNull();
    expect(screen.getByText("1 to 2 of 2 todos")).toBeDefined();
    expect(within(row("Buy milk")).getByText("To do")).toBeDefined();
    expect(within(row("Buy oats")).getByText("Done")).toBeDefined();
    // The only box in a row is the one that selects it.
    expect(within(row("Buy oats")).getAllByRole("checkbox")).toHaveLength(1);
    expect(within(row("Buy oats")).getAllByText(/1970/)).toHaveLength(2);
  });

  it("pages through all todos", async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 12 }, (_none, index) => todo(12 - index, { title: `Todo ${12 - index}` }));
    const { onFiltersChange } = await openPage(many);
    expect(titles()).toHaveLength(10);

    press("Next page");
    await waitFor(() => expect(titles()).toEqual(["Todo 2", "Todo 1"]));
    expect(onFiltersChange).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }), false);

    await chooseOption(user, screen.getByRole("combobox", { name: "Rows per page" }), "20");
    await waitFor(() => expect(titles()).toHaveLength(12));
    expect(onFiltersChange).toHaveBeenLastCalledWith(expect.objectContaining({ page: undefined, size: 20 }), false);
  });

  it("shows the last page when the address asks for one after it", async () => {
    await openPage([milk, oats], { page: 7 });

    expect(titles()).toEqual(["Buy milk", "Buy oats"]);
    expect(screen.getByText("1 to 2 of 2 todos")).toBeDefined();
  });

  it("says so when there are no todos", async () => {
    visit(new FakeTodoApi([]));

    expect(await screen.findByText("Nothing to do yet")).toBeDefined();
  });

  it("tries again after the todos could not be loaded", async () => {
    const server = new FakeTodoApi([milk]);
    const { handler } = server;
    server.handler = (): Response => failure("FORBIDDEN", "Not for you");
    visit(server);
    expect(await screen.findByText("The todos could not be loaded. Not for you.")).toBeDefined();

    server.handler = handler;
    press("Try again");

    await waitFor(() => expect(titles()).toEqual(["Buy milk"]));
  });

  it("says that the list may be old when it could not be refreshed", async () => {
    const { server, client } = await openPage();
    const { handler } = server;
    server.handler = (): Response => failure("FORBIDDEN");
    await act(() => client.queryClient.refetchQueries());
    expect(await screen.findByText(/^This list may be out of date/)).toBeDefined();

    server.handler = handler;
    press("Try again");

    await waitFor(() => expect(screen.queryByText(/^This list may be out of date/)).toBeNull());
    expect(titles()).toEqual(["Buy milk", "Buy oats"]);
  });

  it("follows what others do", async () => {
    const { server } = await openPage([milk]);

    act(() => server.announce({ type: "todo.created.v1", todo: todo(9, { title: "From someone else" }) }));

    await waitFor(() => expect(titles()).toEqual(["From someone else", "Buy milk"]));
  });

  it("remembers which columns were hidden, and the density", async () => {
    await openPage();
    press("Columns");
    fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Added" }));
    await waitFor(() => expect(screen.queryByRole("columnheader", { name: /^Added/ })).toBeNull());
    press("Density");
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Compact" }));
    await waitFor(() => expect(document.querySelector('[data-density="compact"]')).not.toBeNull());
    cleanup();

    await openPage();

    expect(screen.queryByRole("columnheader", { name: /^Added/ })).toBeNull();
    expect(screen.getByRole("columnheader", { name: /^Last changed/ })).toBeDefined();
    expect(document.querySelector('[data-slot="data-table-root"]')?.getAttribute("data-density")).toBe("compact");
  });

  it("has no part of its own in a toolbar outside it", () => {
    const { container } = render(<TodoToolbarPart />);

    expect(container.childElementCount).toBe(0);
  });
});

describe("the cards", () => {
  it("replace the table where it does not fit, with the status and all actions", async () => {
    const { server } = await openPage();
    // The stylesheet shows one or the other at the `sm` width; jsdom has none, so both are here.
    expect(cards().className).toContain("sm:hidden");
    expect(titlesIn(cards())).toEqual(["Buy milk", "Buy oats"]);
    expect(within(card("Buy milk")).getAllByText("To do")).toHaveLength(1);

    await choose("Buy milk", /^Mark as done/, card("Buy milk"));
    await waitFor(() => expect(server.stored).toMatchObject([{ title: "Buy milk", done: true }, {}]));
    // A card that was made anew would have lost the focus, which goes back to the button of its menu.
    const button = within(card("Buy milk")).getByRole("button", { name: "Open the menu of Buy milk" });
    await waitFor(() => expect(document.activeElement).toBe(button));

    await choose("Buy milk", /^Edit/, card("Buy milk"));
    expect(await screen.findByRole("dialog", { name: "Edit todo" })).toBeDefined();
    press("Cancel");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await choose("Buy milk", /^Delete/, card("Buy milk"));
    expect(await screen.findByRole("alertdialog", { name: "Delete “Buy milk”?" })).toBeDefined();
  });
});

describe("adding", () => {
  it("shows the todo at once and makes room for the next", async () => {
    const { server } = await openPage([milk]);
    type("New todo", "  Water the plants ");
    press("Add");

    await waitFor(() => expect(titles()).toEqual(["Water the plants", "Buy milk"]));
    expect(screen.getByLabelText<HTMLInputElement>("New todo").value).toBe("");
    expect(document.activeElement).toBe(screen.getByLabelText("New todo"));
    await waitFor(() => expect(server.stored.map(({ title }) => title)).toEqual(["Water the plants", "Buy milk"]));
  });

  it("asks for a title", async () => {
    await openPage();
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
    server.handler = async (): Promise<Response> => {
      await gate.promise;
      return failure("CONFLICT");
    };
    type("New todo", "Water the plants");
    press("Add");
    await waitFor(() => expect(titles()).toHaveLength(2));
    type("New todo", "Next one");
    gate.resolve(undefined);

    await waitFor(() => expect(messages).toHaveLength(1));
    await waitFor(() => expect(titles()).toEqual(["Buy milk"]));
    expect(screen.getByLabelText<HTMLInputElement>("New todo").value).toBe("Next one");
  });

  it("gives back every title that was refused, one after the other", async () => {
    const { server, messages } = await openPage([milk]);
    const { handler } = server;
    const gate = hold<undefined>();
    server.handler = async (): Promise<Response> => {
      await gate.promise;
      return failure("CONFLICT");
    };
    const field = screen.getByLabelText<HTMLInputElement>("New todo");
    for (const title of ["Water the plants", "Feed the cat"]) {
      type("New todo", title);
      press("Add");
      await waitFor(() => expect(field.value).toBe(""));
    }
    gate.resolve(undefined);
    await waitFor(() => expect(messages).toHaveLength(2));
    await waitFor(() => expect(field.value).toBe("Water the plants"));

    server.handler = handler;
    press("Add");
    await waitFor(() => expect(field.value).toBe("Feed the cat"));
    press("Add");

    await waitFor(() => expect(server.stored).toHaveLength(3));
    expect(field.value).toBe("");
  });
});

describe("changing", () => {
  it("marks a todo as done and as not done from its menu", async () => {
    const { server } = await openPage();
    const menu = await openMenu("Buy milk");
    expect(within(menu).queryByRole("menuitem", { name: /^Mark as not done/ })).toBeNull();
    fireEvent.click(within(menu).getByRole("menuitem", { name: /^Mark as done/ }));

    await waitFor(() => expect(within(row("Buy milk")).getByText("Done")).toBeDefined());
    await waitFor(() => expect(server.stored).toMatchObject([{ title: "Buy milk", done: true }, {}]));
    // A row that was made anew would have lost the focus, which goes back to the button of the menu.
    const button = within(row("Buy milk")).getByRole("button", { name: "Open the menu of Buy milk" });
    await waitFor(() => expect(document.activeElement).toBe(button));
    expect(server.log).toContain(`PATCH /todos/${milk.id}`);

    await choose("Buy milk", /^Mark as not done/);
    await waitFor(() => expect(server.stored).toMatchObject([{ title: "Buy milk", done: false }, {}]));
  });

  it("marks the selected todos as done, and sends nothing for those that are", async () => {
    const { server } = await openPage([milk, oats, call]);
    select("Buy milk");
    select("Buy oats");
    bulk("Mark as done");

    await waitFor(() => expect(server.stored).toMatchObject([{ done: true }, { done: true }, { done: false }]));
    expect(server.log.filter((line) => line.startsWith("PATCH"))).toEqual([`PATCH /todos/${milk.id}`]);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Mark as done" })).toBeNull());
  });

  it("replaces a todo with what was edited", async () => {
    const { server } = await openPage();
    await choose("Buy milk", /^Edit/);
    const dialog = await screen.findByRole("dialog", { name: "Edit todo" });
    type("Title", "Buy oat milk");
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Done" }));
    press("Save changes");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(titles()).toEqual(["Buy oat milk", "Buy oats"]);
    await waitFor(() => expect(server.stored).toMatchObject([{ title: "Buy oat milk", done: true }, {}]));
    expect(server.log).toContain(`PUT /todos/${milk.id}`);
  });

  it("does not save a todo without a title", async () => {
    const { server } = await openPage();
    await choose("Buy milk", /^Edit/);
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
    const { server, messages } = await openPage();
    await choose("Buy milk", /^Edit/);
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
    await waitFor(() => expect(save.disabled).toBe(true));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(server.stored).toMatchObject([{ title: "Buy oat milk" }, {}]);
  });

  it("reports the changes to several todos that were not saved in one message", async () => {
    const showError = vi.spyOn(toastMessage, "error");
    const { server, messages } = await openPage([milk, oats, call]);
    server.refusesChanges = true;
    select("Buy milk");
    select("Call Ann");
    bulk("Mark as done");
    await waitFor(() =>
      expect(showError.mock.calls).toEqual([[{ title: "2 of 2 changes were not saved", description: "The list is locked" }]]),
    );

    select("Buy milk");
    bulk("Mark as done");
    await waitFor(() =>
      expect(showError).toHaveBeenLastCalledWith({ title: "Your change was not saved", description: "The list is locked" }),
    );
    expect(messages).toEqual([]);
  });
});

describe("the focus", () => {
  it("moves to the heading when the row that had it no longer matches the filter", async () => {
    await openPage([milk, call], { done: false });
    await choose("Buy milk", /^Mark as done/);

    await waitFor(() => expect(titles()).toEqual(["Call Ann"]));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "All todos" })));
  });

  it("does so for a card", async () => {
    await openPage([milk, call], { done: false });
    await choose("Buy milk", /^Mark as done/, card("Buy milk"));

    await waitFor(() => expect(titles()).toEqual(["Call Ann"]));
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "All todos" }));
  });

  it("does so after an edit that takes the row away", async () => {
    await openPage([milk, call], { done: false });
    await choose("Buy milk", /^Edit/);
    const dialog = await screen.findByRole("dialog", { name: "Edit todo" });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Done" }));
    press("Save changes");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "All todos" })));
  });

  it("stays with the table when the selected todos were changed", async () => {
    await openPage([milk, call], { done: false });
    select("Buy milk");
    bulk("Mark as done");

    await waitFor(() => expect(titles()).toEqual(["Call Ann"]));
    // The bar that had it is gone with the selection, so the box that selects the page has it.
    expect(document.activeElement).toBe(screen.getByRole("checkbox", { name: "Select all todos on this page" }));
  });
});

describe("deleting", () => {
  it("asks first", async () => {
    const { server } = await openPage();
    await choose("Buy milk", /^Delete/);
    await screen.findByRole("alertdialog", { name: "Delete “Buy milk”?" });

    press("Keep it");

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(server.stored).toEqual([milk, oats]);
    await waitFor(() =>
      expect(document.activeElement).toBe(within(row("Buy milk")).getByRole("button", { name: "Open the menu of Buy milk" })),
    );
  });

  it("removes the todo and moves the focus to the heading", async () => {
    const { server } = await openPage();
    await choose("Buy milk", /^Delete/);
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(titles()).toEqual(["Buy oats"]));
    await waitFor(() => expect(server.stored).toEqual([oats]));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "All todos" })));
  });

  it("asks before deleting the selected todos, and keeps them selected when they stay", async () => {
    const { server } = await openPage([milk, oats, call]);
    select("Buy milk");
    select("Call Ann");
    bulk("Delete");
    await screen.findByRole("alertdialog", { name: "Delete 2 todos?" });
    press("Keep them");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(server.stored).toHaveLength(3);
    // The bar says that nothing was deleted, and the selection stays for another try.
    expect(await screen.findByText("Nothing was deleted.")).toBeDefined();
    expect(within(bulkBar()).getByText("2 rows selected")).toBeDefined();

    bulk("Delete");
    press("Delete", await screen.findByRole("alertdialog"));

    await waitFor(() => expect(titles()).toEqual(["Buy oats"]));
    await waitFor(() => expect(server.stored).toEqual([oats]));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "All todos" })));
    expect(screen.queryByRole("group", { name: "Selected todos" })).toBeNull();
  });

  it("loads the todos that move up when a whole page was deleted", async () => {
    const many = Array.from({ length: 11 }, (_none, index) => todo(11 - index, { title: `Todo ${11 - index}` }));
    const { server } = await openPage(many);
    const { handler } = server;
    const gate = hold<undefined>();
    server.handler = async (received): Promise<Response> => {
      await gate.promise;
      return handler(received);
    };
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all todos on this page" }));
    bulk("Delete");
    press("Delete", await screen.findByRole("alertdialog", { name: "Delete 10 todos?" }));
    expect(await screen.findByText("Loading todos…")).toBeDefined();

    gate.resolve(undefined);

    await waitFor(() => expect(titles()).toEqual(["Todo 1"]));
  });

  it("leaves out selected todos that someone else has deleted", async () => {
    const { server } = await openPage([milk, oats, call]);
    select("Buy milk");
    select("Call Ann");
    bulk("Delete");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete 2 todos?" });

    act(() => server.announce({ type: "todo.removed.v1", id: milk.id }));
    await within(dialog).findByRole("heading", { name: "Delete 1 todo?" });
    act(() => server.announce({ type: "todo.removed.v1", id: call.id }));

    await within(dialog).findByRole("heading", { name: "Nothing to delete" });
    expect(within(dialog).getByText("The selected todos are no longer in the list.")).toBeDefined();
    expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Delete" }).disabled).toBe(true);
    press("Keep them", dialog);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "All todos" })));
  });

  it("no longer asks once the address shows other todos", async () => {
    const { server, goTo } = await openPage([milk, oats, call]);
    select("Buy milk");
    bulk("Delete");
    await screen.findByRole("alertdialog", { name: "Delete 1 todo?" });

    act(() => goTo({ tab: "todos", text: "oats" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "All todos" })));
    expect(server.stored).toHaveLength(3);
  });

  it("reports the todos that were not deleted in one message", async () => {
    const showError = vi.spyOn(toastMessage, "error");
    const { server, messages } = await openPage([milk, oats, call]);
    server.refusesChanges = true;
    select("Buy milk");
    select("Call Ann");
    bulk("Delete");
    press("Delete", await screen.findByRole("alertdialog"));

    await waitFor(() =>
      expect(showError.mock.calls).toEqual([[{ title: "2 of 2 changes were not saved", description: "The list is locked" }]]),
    );
    expect(messages).toEqual([]);
    await waitFor(() => expect(titles()).toHaveLength(3));
  });

  it("speaks of one todo when one is selected", async () => {
    await openPage();
    select("Buy milk");
    bulk("Delete");

    expect(await screen.findByRole("alertdialog", { name: "Delete 1 todo?" })).toBeDefined();
  });
});

describe("locking", () => {
  const lockedMilk = { ...milk, locked: true };

  it("locks a todo from its menu, which then only offers to unlock it", async () => {
    const { server } = await openPage([milk, oats]);

    await choose("Buy milk", /^Lock/);
    await waitFor(() => expect(within(row("Buy milk")).getByText("Locked")).toBeDefined());
    await waitFor(() => expect(server.stored.at(0)?.locked).toBe(true));

    const items = within(await openMenu("Buy milk")).getAllByRole("menuitem");
    expect(items.map(({ textContent }) => textContent)).toEqual(["View", "Unlock"]);
    fireEvent.click(screen.getByRole("menuitem", { name: /^Unlock/ }));
    await waitFor(() => expect(within(row("Buy milk")).queryByText("Locked")).toBeNull());
    await waitFor(() => expect(server.stored.at(0)?.locked).toBe(false));
  });

  it("offers the same on a card", async () => {
    const { server } = await openPage([milk]);

    await choose("Buy milk", /^Lock/, card("Buy milk"));
    await waitFor(() => expect(within(card("Buy milk")).getByText("Locked")).toBeDefined());
    await waitFor(() => expect(server.stored.at(0)?.locked).toBe(true));
    // A card that was made anew would have lost the focus, which goes back to the button of its menu.
    const button = within(card("Buy milk")).getByRole("button", { name: "Open the menu of Buy milk" });
    await waitFor(() => expect(document.activeElement).toBe(button));

    const items = within(await openMenu("Buy milk", card("Buy milk"))).getAllByRole("menuitem");
    expect(items.map(({ textContent }) => textContent)).toEqual(["View", "Unlock"]);
    fireEvent.click(screen.getByRole("menuitem", { name: /^Unlock/ }));
    await waitFor(() => expect(within(card("Buy milk")).queryByText("Locked")).toBeNull());
  });

  it("locks and unlocks the selected todos, and sends nothing for those that already are", async () => {
    const { server } = await openPage([lockedMilk, call]);
    select("Buy milk");
    select("Call Ann");
    bulk("Lock");
    await waitFor(() => expect(server.stored.map(({ locked }) => locked)).toEqual([true, true]));
    expect(server.log.filter((line) => line.startsWith("PUT"))).toEqual([`PUT /admin/todos/${call.id}/lock`]);

    select("Buy milk");
    bulk("Unlock");
    await waitFor(() => expect(server.stored.map(({ locked }) => locked)).toEqual([false, true]));
  });

  it("reports the todos that could not be locked in one message", async () => {
    const showError = vi.spyOn(toastMessage, "error");
    const { server, messages } = await openPage([milk, call]);
    server.refusesChanges = true;
    select("Buy milk");
    select("Call Ann");
    bulk("Lock");

    await waitFor(() =>
      expect(showError.mock.calls).toEqual([[{ title: "2 of 2 changes were not saved", description: "The list is locked" }]]),
    );
    expect(messages).toEqual([]);
  });

  it("cannot save a todo that was locked while its dialog was open, and keeps what was typed", async () => {
    const { server } = await openPage([milk, call]);
    await choose("Buy milk", /^Edit/);
    const dialog = await screen.findByRole("dialog", { name: "Edit todo" });
    type("Title", "Buy oat milk");
    act(() => server.announce({ type: "todo.updated.v1", todo: lockedMilk }));

    expect(await within(dialog).findByText("This todo is locked. Unlock it to change or delete it.")).toBeDefined();
    expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Save changes" }).disabled).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>("Title").value).toBe("Buy oat milk");
  });

  it("cannot delete a todo that was locked while its dialog was open", async () => {
    const { server } = await openPage([milk, call]);
    await choose("Buy milk", /^Delete/);
    const dialog = await screen.findByRole("alertdialog", { name: "Delete “Buy milk”?" });
    act(() => server.announce({ type: "todo.updated.v1", todo: lockedMilk }));

    expect(await within(dialog).findByText("This todo is locked. Unlock it to change or delete it.")).toBeDefined();
    expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Delete" }).disabled).toBe(true);
  });

  it("deletes none of the selected todos once all are locked", async () => {
    const { server } = await openPage([milk, call]);
    select("Buy milk");
    bulk("Delete");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete 1 todo?" });
    act(() => server.announce({ type: "todo.updated.v1", todo: lockedMilk }));

    expect(await within(dialog).findByRole("heading", { name: "Nothing to delete" })).toBeDefined();
    expect(within(dialog).getByText("The selected todos are locked. Unlock them to delete them.")).toBeDefined();
    expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Delete" }).disabled).toBe(true);
  });

  it("skips the locked todos when the selected ones are marked as done, and says so", async () => {
    const { server, messages } = await openPage([lockedMilk, call]);
    select("Buy milk");
    select("Call Ann");

    bulk("Mark as done");

    expect(await screen.findByText("1 locked todo is skipped. Unlock it first to include it.")).toBeDefined();
    await waitFor(() => expect(server.stored.map(({ done }) => done)).toEqual([false, true]));
    expect(messages).toEqual([]);
  });

  it("skips them when the selected ones are deleted, and says so before", async () => {
    const { server } = await openPage([lockedMilk, call]);
    select("Buy milk");
    select("Call Ann");

    bulk("Delete");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete 1 todo?" });
    expect(dialog.textContent).toContain("1 locked todo is skipped. Unlock it first to include it.");
    press("Delete", dialog);

    await waitFor(() => expect(titles()).toEqual(["Buy milk"]));
    await waitFor(() => expect(server.stored).toEqual([lockedMilk]));
  });

  it("does not ask when all of the selected are locked, and keeps them selected", async () => {
    const { server } = await openPage([lockedMilk, { ...call, locked: true }]);
    select("Buy milk");
    select("Call Ann");

    bulk("Delete");

    expect(await screen.findByText("2 locked todos are skipped. Unlock them first to include them.")).toBeDefined();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(within(bulkBar()).getByText("2 rows selected")).toBeDefined();
    expect(server.stored).toHaveLength(2);
  });

  it("notices a lock that came while the question was open", async () => {
    const { server } = await openPage([milk, call]);
    select("Buy milk");
    select("Call Ann");
    bulk("Delete");
    await screen.findByRole("alertdialog", { name: "Delete 2 todos?" });

    act(() => server.announce({ type: "todo.updated.v1", todo: lockedMilk }));

    expect(await screen.findByRole("alertdialog", { name: "Delete 1 todo?" })).toBeDefined();
    // The selection is still there after the update, too.
    expect(within(bulkBar()).getByText("2 rows selected")).toBeDefined();
  });

  it("is told in the details", async () => {
    await openPage([lockedMilk]);

    press("Buy milk, show details", screen.getByRole("table", { name: "Todos" }));

    expect(await screen.findByText("Yes, until an admin unlocks it")).toBeDefined();
  });
});

describe("details", () => {
  it("fetches the todo when it is opened", async () => {
    const { server } = await openPage();
    server.announce({ type: "todo.updated.v1", todo: { ...oats, title: "Buy more oats" } });
    await waitFor(() => expect(titles()).toEqual(["Buy milk", "Buy more oats"]));
    press("Buy more oats, show details", screen.getByRole("table", { name: "Todos" }));

    const dialog = await screen.findByRole("dialog", { name: "Buy more oats" });
    expect(within(dialog).getByText("Done")).toBeDefined();
    await waitFor(() => expect(server.log).toContain(`GET /todos/${oats.id}`));

    press("Close");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("opens from the menu as well", async () => {
    await openPage();
    await choose("Buy milk", /^View/);

    expect(within(await screen.findByRole("dialog", { name: "Buy milk" })).getByText("To do")).toBeDefined();
  });

  it.each<{ code: ErrorCode; title: string }>([
    { code: "NOT_FOUND", title: "This todo was deleted" },
    { code: "FORBIDDEN", title: "The details could not be loaded" },
  ])("says what is wrong after $code, and tries again", async ({ code, title }) => {
    const { server } = await openPage();
    const { handler } = server;
    server.handler = (): Response => failure(code);
    press("Buy milk, show details", screen.getByRole("table", { name: "Todos" }));
    expect(await screen.findByText(title)).toBeDefined();
    expect(screen.getByRole("dialog", { name: "Buy milk" })).toBeDefined();

    server.handler = handler;
    press("Try again");

    await waitFor(() => expect(screen.queryByText(title)).toBeNull());
  });
});

describe("finding", () => {
  it("searches after a pause in typing, and leaves what is typed alone", async () => {
    const { server, onFiltersChange } = await openPage([milk, call]);
    search("ann ");

    await waitFor(() => expect(titles()).toEqual(["Call Ann"]));
    expect(onFiltersChange).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: "ann" }), true);
    expect(searchField().value).toBe("ann ");
    expect(server.log).toContain("QUERY /todos/search?limit=10&page=1");
  });

  it("starts a search at the first page, in one step for the Back button", async () => {
    const many = Array.from({ length: 12 }, (_none, index) => todo(12 - index, { title: `Todo ${12 - index}` }));
    const { onFiltersChange } = await openPage(many, { page: 2 });
    expect(titles()).toEqual(["Todo 2", "Todo 1"]);

    search("Todo 1");

    await waitFor(() => expect(titles()).toEqual(["Todo 12", "Todo 11", "Todo 10", "Todo 1"]));
    // The table also goes back to its first page, which the address already is on.
    expect(onFiltersChange.mock.calls).toEqual([[{ tab: "todos", text: "Todo 1" }, true]]);
  });

  it("keeps the previous todos until the new ones are there", async () => {
    const { server } = await openPage();
    const { handler } = server;
    const gate = hold<undefined>();
    server.handler = async (received): Promise<Response> => {
      await gate.promise;
      return handler(received);
    };
    await filter("Done");
    expect(titles()).toEqual(["Buy milk", "Buy oats"]);

    gate.resolve(undefined);

    await waitFor(() => expect(titles()).toEqual(["Buy oats"]));
    await filter("To do");
    await waitFor(() => expect(titles()).toEqual(["Buy milk"]));
  });

  it("cuts a search that is too long, and shows what it searches for", async () => {
    const { onFiltersChange } = await openPage();
    search("x".repeat(250));

    await waitFor(() => expect(onFiltersChange).toHaveBeenCalledWith(expect.objectContaining({ text: "x".repeat(200) }), true));
    await waitFor(() => expect(searchField().value).toHaveLength(200));
  });

  it("clears a search and a filter that find nothing", async () => {
    const { onFiltersChange } = await openPage([milk, oats], { text: "milk", done: false, page: 1 });
    expect(searchField().value).toBe("milk");
    search("zebra");
    expect(await screen.findByText("No todo matches")).toBeDefined();

    // The search and the filter each have their own "clear".
    press("Clear search");
    press("Clear filters");

    await waitFor(() => expect(titles()).toEqual(["Buy milk", "Buy oats"]));
    expect(onFiltersChange).toHaveBeenLastCalledWith(expect.objectContaining({ text: undefined, done: undefined }), false);
    expect(searchField().value).toBe("");
  });

  it("shows all todos again when the filter alone is taken off", async () => {
    await openPage([milk, oats], { done: true });
    expect(titles()).toEqual(["Buy oats"]);

    await filter("All");

    await waitFor(() => expect(titles()).toEqual(["Buy milk", "Buy oats"]));
  });
});
