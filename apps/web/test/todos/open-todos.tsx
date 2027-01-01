// Opens the todos page on a fake API with the grid's endpoints, and what its tests look at.

import type { Todo } from "@repo/contracts";
import type { ApiClient } from "@repo/query";
import { createMemoryGridUrlState, gridUrlParamNames, type GridUrlParams, type MemoryGridUrlState } from "@repo/ui-kit-logic";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect } from "vite-plus/test";

import { TodosScreen } from "../../src/features/todos/todos-screen";
import { createTodoClient } from "./client";
import { FakeTodoGridApi } from "./fake-todo-grid-api";
import { providersOf } from "./providers";

/** The open page, with what the tests look at. */
export interface OpenPage {
  readonly server: FakeTodoGridApi;
  readonly client: ApiClient;
  readonly messages: string[];
  /** The address bar, as the grid keeps it. */
  readonly address: MemoryGridUrlState;
}

/** Opens the page on `server` at `params`, without waiting for an answer. */
export function visit(server: FakeTodoGridApi, params: GridUrlParams = new Map()): OpenPage {
  const { client, messages } = createTodoClient(server);
  const address = createMemoryGridUrlState(gridUrlParamNames(), params);
  render(<TodosScreen address={address} />, { wrapper: providersOf(client) });
  return { server, client, messages, address };
}

/** The titles on screen, from top to bottom. */
export function titles(): string[] {
  const table = screen.queryByRole("table");
  return (table === null ? [] : within(table).queryAllByRole("button", { name: /, show details$/u })).map(({ textContent }) =>
    textContent.replace(", show details", ""),
  );
}

/** Opens the page and waits for the first todos and the live stream. */
export async function openPage(todos: readonly Todo[], params: GridUrlParams = new Map()): Promise<OpenPage> {
  const page = visit(new FakeTodoGridApi(todos), params);
  await waitFor(() => expect(titles()).not.toEqual([]));
  await screen.findByText("Live");
  return page;
}

/** The row of a todo in the table. */
export function row(title: string): HTMLElement {
  return screen.getByRole("row", { name: new RegExp(title, "u") });
}

/** Presses a button. A browser gives it the focus as well. */
export function press(name: string | RegExp, area: HTMLElement = document.body): void {
  const button = within(area).getByRole("button", { name });
  button.focus();
  fireEvent.click(button);
}

/** Chooses from the menu at the end of a todo's row. */
export async function choose(title: string, action: RegExp): Promise<void> {
  press(`Open the menu of ${title}`, row(title));
  const menu = await screen.findByRole("menu");
  fireEvent.click(within(menu).getByRole("menuitem", { name: action }));
}

/** Selects a todo's row. */
export function select(title: string): void {
  fireEvent.click(within(row(title)).getByRole("checkbox", { name: `Select row ${title}` }));
}

/** Types into the field with this label. */
export function type(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
