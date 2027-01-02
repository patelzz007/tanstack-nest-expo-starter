// The title edits in its cell (#51): F2, typing and Enter save it on the API; the contract's rules stop an empty one
// before it is sent; a refusal or a conflict puts the old title back and the cell says why; a locked todo's title
// stays as it is. The page passes an axe scan while a title is being edited.

import type { ErrorCode, Todo } from "@repo/contracts";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { failure } from "../../../../../../packages/query/test/fake-api";
import { FakeTodoApi } from "../../../../../../packages/query/test/fake-todo-api";
import { todo } from "../../../../../../packages/query/test/fixtures";
import { accessibilityViolations } from "../../../../../../packages/ui/test/axe";
import { createTodoClient } from "../../../../test/todos/client";
import { FakeAdminApi } from "../../../../test/todos/fake-admin-api";
import { providersOf } from "../../../../test/todos/providers";
import { stubResizeObserver } from "../../../../test/todos/resize-observer";
import { TodosScreen } from "../todos-screen";

const milk = todo(2, { title: "Buy milk" });
const taxes = todo(1, { title: "File taxes", locked: true });

/** Opens the page on a server with `todos`, and waits for them. */
async function openPage(todos: readonly Todo[] = [milk, taxes]): Promise<{ server: FakeTodoApi; container: HTMLElement }> {
  const server = new FakeTodoApi(todos);
  FakeAdminApi.addTo(server);
  const { container } = render(<TodosScreen filters={{ tab: "todos" }} onFiltersChange={(): void => undefined} />, {
    wrapper: providersOf(createTodoClient(server).client),
  });
  await screen.findByText("Live");
  await waitFor(() => expect(titleCell(milk.id).textContent).toContain(milk.title));
  return { server, container };
}

/** The table's title cell of the todo `id`. */
function titleCell(id: string): HTMLElement {
  const cell = document.querySelector<HTMLElement>(`table tr[data-row-id="${id}"] > td[data-column-id="title"]`);
  if (cell === null) throw new Error(`There is no title cell of ${id}`);
  return cell;
}

/** Edits the title of the todo `id` from the keyboard: F2, the new title, and Enter. */
async function retitle(id: string, title: string): Promise<void> {
  const user = userEvent.setup();
  act(() => titleCell(id).focus());
  await user.keyboard("{F2}");
  await user.keyboard(`{Control>}a{/Control}{Backspace}${title}{Enter}`);
}

/** The titles the API was sent. */
function sentTitles(server: FakeTodoApi): readonly string[] {
  return server.calls.flatMap(({ method, body }) => (method === "PATCH" ? [JSON.stringify(body)] : []));
}

stubResizeObserver();

// jsdom has no layout: the grid scrolls the focused cell into view.
beforeEach(() => {
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    configurable: true,
    writable: true,
    value: (): void => undefined,
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("a todo's title", () => {
  it("is saved on the API after F2, typing and Enter", async () => {
    const { server, container } = await openPage();

    await retitle(milk.id, "Buy oat milk");

    await waitFor(() => expect(server.stored.find(({ id }) => id === milk.id)?.title).toBe("Buy oat milk"));
    expect(sentTitles(server)).toEqual([JSON.stringify({ title: "Buy oat milk" })]);
    expect(titleCell(milk.id).textContent).toContain("Buy oat milk");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("is not sent when it is empty, and the cell says why in the contract's words", async () => {
    const { server } = await openPage();

    await retitle(milk.id, " ");

    const editor = screen.getByRole("textbox", { name: "Title of Buy milk" });
    expect(editor.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(editor.getAttribute("aria-describedby") ?? "")?.textContent).toBe("Enter a title");
    expect(sentTitles(server)).toEqual([]);
  });

  it.each<{ code: ErrorCode; reason: string; shown: string }>([
    { code: "CONFLICT", reason: "Changed meanwhile", shown: "not saved: someone else changed it" },
    { code: "FORBIDDEN", reason: "Only an admin can change it", shown: "Only an admin can change it" },
  ])("goes back after $code, and its cell says why", async ({ code, reason, shown }) => {
    const { server } = await openPage();
    const { handler } = server;
    server.handler = (call): Response | Promise<Response> => (call.method === "PATCH" ? failure(code, reason) : handler(call));

    await retitle(milk.id, "Buy oat milk");

    await waitFor(() => expect(titleCell(milk.id).textContent).toContain(shown));
    expect(titleCell(milk.id).textContent).toContain(milk.title);
  });

  it("stays as it is on a locked todo", async () => {
    const { server } = await openPage();

    await retitle(taxes.id, "Pay taxes");

    expect(titleCell(taxes.id).textContent).toContain(taxes.title);
    expect(sentTitles(server)).toEqual([]);
  });
});
