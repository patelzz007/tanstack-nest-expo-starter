import type { Todo } from "@repo/contracts";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { todo } from "../../../../../../packages/query/test/fixtures";
import type { FakeTodoGridApi } from "../../../../test/todos/fake-todo-grid-api";
import { choose, openPage, press, row, select, titles } from "../../../../test/todos/open-todos";

const LOCKED_REASON = "This todo is locked. Only an administrator can change or delete it.";

const rent = todo(4, { title: "Pay the rent", locked: true });
const milk = todo(3, { title: "Buy milk" });
const oats = todo(2, { title: "Buy oats", done: true });
const taxes = todo(1, { title: "File taxes", locked: true });
const ALL = [rent, milk, oats, taxes];

/** What the menu of a row offers. */
async function openMenu(title: string): Promise<HTMLElement> {
  press(`Open the menu of ${title}`, row(title));
  return screen.findByRole("menu");
}

/** The names of what a menu offers. */
function offers(menu: HTMLElement): string[] {
  return within(menu)
    .getAllByRole("menuitem")
    .map(({ textContent }) => textContent);
}

/** An administrator locks a todo while the page is open. */
function lock(server: FakeTodoGridApi, target: Todo): void {
  act(() => server.announce({ type: "todo.updated.v1", todo: { ...target, locked: true } }));
}

/** The bar that acts on the selected todos. */
function bulkBar(): HTMLElement {
  return screen.getByRole("group", { name: "Bulk actions" });
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("a locked todo", () => {
  it("has a lock, and a menu that only views it", async () => {
    await openPage(ALL);
    expect(within(row("Pay the rent")).getByRole("img", { name: "Locked" })).toBeDefined();
    expect(within(row("Buy milk")).queryByRole("img", { name: "Locked" })).toBeNull();

    const menu = await openMenu("Pay the rent");
    expect(offers(menu)).toEqual(["View (locked)"]);

    fireEvent.click(within(menu).getByRole("menuitem"));
    expect(within(await screen.findByRole("dialog", { name: "Pay the rent" })).getByText(LOCKED_REASON)).toBeDefined();
  });

  it("is shown as such once it is locked, and as open again once it is unlocked", async () => {
    const { server } = await openPage(ALL);
    lock(server, milk);
    await waitFor(() => expect(within(row("Buy milk")).getByRole("img", { name: "Locked" })).toBeDefined());

    act(() => server.announce({ type: "todo.updated.v1", todo: { ...milk, locked: false } }));
    await waitFor(() => expect(within(row("Buy milk")).queryByRole("img", { name: "Locked" })).toBeNull());
    expect(offers(await openMenu("Buy milk"))).toEqual(["View", "Edit", "Mark as done", "Delete"]);
  });

  it("has a card with the lock and a menu that only views it", async () => {
    await openPage([rent, milk]);
    const cards = screen.getByRole("list");

    expect(within(cards).getByRole("img", { name: "Locked" })).toBeDefined();
    fireEvent.click(within(cards).getByRole("button", { name: "Open the menu of Pay the rent" }));
    expect(offers(await screen.findByRole("menu"))).toEqual(["View (locked)"]);
  });
});

describe("the selection", () => {
  it("cannot take a locked todo", async () => {
    await openPage(ALL);

    const box = within(row("Pay the rent")).getByRole("checkbox", { name: "Select row Pay the rent" });
    expect(box.getAttribute("aria-disabled") ?? box.getAttribute("data-disabled")).not.toBeNull();
    expect(within(row("Buy milk")).getByRole("checkbox").getAttribute("aria-disabled")).not.toBe("true");
  });

  it("changes none of every matching todo when one of them is locked, and says why", async () => {
    const more = Array.from({ length: 10 }, (_none, index) => todo(10 + index, { title: `Todo ${index}` }));
    const { server } = await openPage([...more, ...ALL]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    press(/^Select all .* matching rows$/u);
    press("Mark as done", bulkBar());
    press("Mark as done", await screen.findByRole("alertdialog"));

    expect(await within(bulkBar()).findByText(/was refused: Some of these todos are locked/u)).toBeDefined();
    expect(server.stored.filter(({ done }) => done)).toEqual([oats]);
  });

  it("stays when someone else changes a todo", async () => {
    const { server } = await openPage(ALL);
    select("Buy milk");
    select("Buy oats");
    act(() => server.announce({ type: "todo.updated.v1", todo: { ...milk, title: "Buy oat milk" } }));
    await waitFor(() => expect(titles()).toContain("Buy oat milk"));
    expect(within(bulkBar()).getByText("2 selected")).toBeDefined();

    press("Mark as done", bulkBar());
    await waitFor(() => expect(server.stored).toMatchObject([{}, { title: "Buy oat milk", done: true }, { done: true }, {}]));
    expect(server.log.filter((line) => line.startsWith("PATCH"))).toEqual([]);
  });
});

describe("a dialog that was open when the todo was locked", () => {
  it("cannot save, says why, and keeps what was typed", async () => {
    const { server } = await openPage(ALL);
    await choose("Buy milk", /^Edit/u);
    const dialog = await screen.findByRole("dialog", { name: "Edit todo" });
    fireEvent.change(within(dialog).getByLabelText("Title"), { target: { value: "Buy oat milk" } });
    lock(server, milk);

    expect(await within(dialog).findByText(LOCKED_REASON)).toBeDefined();
    expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Save changes" }).disabled).toBe(true);
    expect(within(dialog).getByLabelText<HTMLInputElement>("Title").value).toBe("Buy oat milk");
  });

  it("cannot delete, and says why", async () => {
    const { server } = await openPage(ALL);
    await choose("Buy milk", /^Delete/u);
    const dialog = await screen.findByRole("alertdialog", { name: "Delete “Buy milk”?" });
    expect(within(dialog).getByText("It is deleted for everyone. Only an administrator can bring it back.")).toBeDefined();
    lock(server, milk);

    expect(await within(dialog).findByText(LOCKED_REASON)).toBeDefined();
    expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Delete" }).disabled).toBe(true);
  });
});
