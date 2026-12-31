import type { Todo } from "@repo/contracts";
import { Toaster } from "@repo/ui/components/toast";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { type ReactElement, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { FakeTodoApi } from "../../../../../../packages/query/test/fake-todo-api";
import { todo } from "../../../../../../packages/query/test/fixtures";
import { createTodoClient } from "../../../../test/todos/client";
import { providersOf } from "../../../../test/todos/providers";
import type { TodosSearch } from "../models/todos-search";
import { TodosScreen } from "../todos-screen";

const LOCKED_REASON = "This todo is locked. Only an administrator can change or delete it.";

const rent = todo(4, { title: "Pay the rent", locked: true });
const milk = todo(3, { title: "Buy milk" });
const oats = todo(2, { title: "Buy oats", done: true });
const taxes = todo(1, { title: "File taxes", locked: true });

/** The page with the messages in the corner, as the document has them. */
function Page(): ReactElement {
  const [filters, setFilters] = useState<TodosSearch>({});
  return (
    <>
      <TodosScreen filters={filters} onFiltersChange={setFilters} />
      <Toaster />
    </>
  );
}

/** Opens the page and waits for the todos and the live stream. */
async function openPage(todos: readonly Todo[] = [rent, milk, oats, taxes]): Promise<FakeTodoApi> {
  const server = new FakeTodoApi(todos);
  render(<Page />, { wrapper: providersOf(createTodoClient(server).client) });
  await screen.findByRole("button", { name: "Buy milk, show details" });
  await screen.findByText("Live");
  return server;
}

/** The row of a todo. */
function row(title: string): HTMLElement {
  return screen.getByRole("row", { name: new RegExp(title) });
}

/** Presses a button. */
function press(name: string, area: HTMLElement = document.body): void {
  fireEvent.click(within(area).getByRole("button", { name }));
}

/** What the menu of a row offers. */
async function openMenu(title: string): Promise<HTMLElement> {
  press(`Open the menu of ${title}`);
  return screen.findByRole("menu");
}

/** Ticks a row. */
function select(title: string): void {
  fireEvent.click(within(row(title)).getByRole("checkbox"));
}

/** An administrator locks a todo while the page is open. */
function lock(server: FakeTodoApi, target: Todo): void {
  act(() => server.announce({ type: "todo.updated.v1", todo: { ...target, locked: true } }));
}

/** The changes that were sent. */
function changes({ log }: FakeTodoApi): string[] {
  return log.filter((line) => /^(?:PUT|PATCH|DELETE)/.test(line));
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("a locked todo", () => {
  it("has a lock, and a menu that only views it and says why", async () => {
    await openPage();
    expect(within(row("Pay the rent")).getByRole("img", { name: "Locked" })).toBeDefined();
    expect(within(row("Buy milk")).queryByRole("img", { name: "Locked" })).toBeNull();

    const items = within(await openMenu("Pay the rent")).getAllByRole("menuitem");
    expect(items.map(({ textContent }) => textContent)).toEqual(["ViewLocked: only an administrator can change or delete it"]);

    fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem"));
    expect(within(await screen.findByRole("dialog", { name: "Pay the rent" })).getByText(LOCKED_REASON)).toBeDefined();
  });

  it("is shown as such the moment it is locked, and as open again once it is unlocked", async () => {
    const server = await openPage();
    lock(server, milk);
    await waitFor(() => expect(within(row("Buy milk")).getByRole("img", { name: "Locked" })).toBeDefined());

    act(() => server.announce({ type: "todo.updated.v1", todo: { ...milk, locked: false } }));
    await waitFor(() => expect(within(row("Buy milk")).queryByRole("img", { name: "Locked" })).toBeNull());
    expect(within(await openMenu("Buy milk")).getAllByRole("menuitem")).toHaveLength(4);
  });

  it("has a card without buttons that says why", async () => {
    vi.stubGlobal("matchMedia", (media: string) => ({
      matches: false,
      media,
      addEventListener: (): void => undefined,
      removeEventListener: (): void => undefined,
    }));
    await openPage([rent, milk]);
    expect(screen.queryByRole("table")).toBeNull();

    expect(screen.getAllByText(LOCKED_REASON)).toHaveLength(1);
    expect(screen.getByRole("img", { name: "Locked" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Edit Pay the rent" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete Pay the rent" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mark as done: Pay the rent" })).toBeNull();
    expect(screen.getByRole("button", { name: "Edit Buy milk" })).toBeDefined();
  });
});

describe("the selection", () => {
  it("marks the others as done, and says what it skipped", async () => {
    const server = await openPage();
    select("Pay the rent");
    select("Buy milk");
    select("Buy oats");
    press("Mark as done");

    expect((await screen.findAllByText("1 locked todo was not changed")).length).toBeGreaterThan(0);
    await waitFor(() => expect(changes(server)).toEqual([`PATCH /todos/${milk.id}`]));
  });

  it("deletes the others, and says beforehand which stay", async () => {
    const server = await openPage();
    select("Pay the rent");
    select("Buy milk");
    press("Delete selected");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete 1 todo?" });
    expect(
      within(dialog).getByText(/Only an administrator can bring it back\. 1 locked todo will not be deleted\.$/),
    ).toBeDefined();
    press("Delete", dialog);

    await waitFor(() => expect(server.stored).toEqual([rent, oats, taxes]));
    expect(changes(server)).toEqual([`DELETE /todos/${milk.id}`]);
  });

  it("deletes nothing when all of it is locked", async () => {
    const server = await openPage();
    select("Pay the rent");
    select("File taxes");
    press("Delete selected");

    expect((await screen.findAllByText("2 locked todos were not deleted")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(changes(server)).toEqual([]);
  });

  it("stays when someone else changes a todo", async () => {
    const server = await openPage();
    select("Buy milk");
    select("Buy oats");
    act(() => server.announce({ type: "todo.updated.v1", todo: { ...milk, title: "Buy oat milk" } }));
    await screen.findByRole("button", { name: "Buy oat milk, show details" });
    expect(screen.getByText("2 rows selected")).toBeDefined();

    act(() => server.announce({ type: "todo.removed.v1", id: oats.id }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Buy oats, show details" })).toBeNull());
    press("Mark as done");
    await waitFor(() => expect(changes(server)).toEqual([`PATCH /todos/${milk.id}`]));
  });
});

describe("a dialog that was open when the todo was locked", () => {
  it("cannot save, says why, and keeps what was typed", async () => {
    const server = await openPage();
    fireEvent.click(within(await openMenu("Buy milk")).getByRole("menuitem", { name: /^Edit/ }));
    const dialog = await screen.findByRole("dialog", { name: "Edit todo" });
    fireEvent.change(within(dialog).getByLabelText("Title"), { target: { value: "Buy oat milk" } });
    lock(server, milk);

    expect(await within(dialog).findByText(LOCKED_REASON)).toBeDefined();
    expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Save changes" }).disabled).toBe(true);
    expect(within(dialog).getByLabelText<HTMLInputElement>("Title").value).toBe("Buy oat milk");
  });

  it("cannot delete, and says why", async () => {
    const server = await openPage();
    fireEvent.click(within(await openMenu("Buy milk")).getByRole("menuitem", { name: /^Delete/ }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete “Buy milk”?" });
    expect(within(dialog).getByText("It is deleted for everyone. Only an administrator can bring it back.")).toBeDefined();
    lock(server, milk);

    expect(await within(dialog).findByText(LOCKED_REASON)).toBeDefined();
    expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Delete" }).disabled).toBe(true);
  });

  it("deletes none of the selected todos once all are locked", async () => {
    const server = await openPage();
    select("Buy milk");
    select("Buy oats");
    press("Delete selected");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete 2 todos?" });
    lock(server, milk);
    await within(dialog).findByText(/1 locked todo will not be deleted\.$/);
    lock(server, oats);

    expect(
      await within(dialog).findByText("The selected todos are locked. Only an administrator can delete them."),
    ).toBeDefined();
    expect(within(dialog).getByRole("heading", { name: "Nothing to delete" })).toBeDefined();
    expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Delete" }).disabled).toBe(true);
  });
});
