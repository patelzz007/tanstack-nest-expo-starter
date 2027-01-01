import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { failure } from "../../../../../../../packages/query/test/fake-api";
import { FakeTodoApi } from "../../../../../../../packages/query/test/fake-todo-api";
import { todo } from "../../../../../../../packages/query/test/fixtures";
import { createTodoClient } from "../../../../../test/todos/client";
import { providersOf } from "../../../../../test/todos/providers";
import { TodosByStatus } from "../todos-by-status";

const milk = todo(3, { title: "Buy milk" });
const oats = todo(2, { title: "Buy oats", done: true });
const call = todo(1, { title: "Call Ann" });

/** Renders the panel over a fake API holding `todos`. */
function renderPanel(server: FakeTodoApi): void {
  const { client } = createTodoClient(server);
  render(<TodosByStatus />, { wrapper: providersOf(client) });
}

describe("TodosByStatus", () => {
  it("shows the server's counts by status, and opens a status to its todos", async () => {
    const user = userEvent.setup();
    renderPanel(new FakeTodoApi([milk, oats, call]));
    const table = await screen.findByRole("treegrid", { name: "Todos by status" });
    await within(table).findByRole("rowheader", { name: /^To do/u });
    expect(within(table).getByRole("rowheader", { name: /^To do/u }).textContent).toBe("To do2 rows");
    expect(within(table).getByRole("rowheader", { name: /^Done/u }).textContent).toBe("Done1 row");
    expect(within(table).queryByText("Buy milk")).toBeNull();
    await user.click(within(table).getByRole("button", { name: "Expand To do" }));
    await waitFor(() => expect(within(table).getByText("Buy milk")).not.toBeNull());
    expect(within(table).getByText("Call Ann")).not.toBeNull();
    await user.click(within(table).getByRole("button", { name: "Expand Done" }));
    const done = await within(table).findByRole("row", { name: /Buy oats/u });
    expect(within(done).getByText("Done")).not.toBeNull();
  });

  it("ticks a status to select all its todos, and marks them done in one call after the count", async () => {
    const user = userEvent.setup();
    const server = new FakeTodoApi([milk, oats, call]);
    renderPanel(server);
    const table = await screen.findByRole("treegrid", { name: "Todos by status" });
    await user.click(await within(table).findByRole("checkbox", { name: "Select every row in To do" }));
    const bar = screen.getByRole("group", { name: "Selected todos" });
    expect(bar.textContent).toContain("All 2 selected");
    await user.click(within(bar).getByRole("button", { name: "Mark done" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Mark done" }));
    await waitFor(() => expect(server.calls.some(({ path }) => path === "/todos/grid/update")).toBe(true));
    const update = server.calls.find(({ path }) => path === "/todos/grid/update");
    expect(update?.body).toMatchObject({
      selection: { kind: "all-matching", expectedCount: 2, excluded: [] },
      changes: { done: true },
    });
  });

  it("says so when the server cannot group the todos", async () => {
    const server = new FakeTodoApi([milk]);
    server.handler = () => failure("VALIDATION_FAILED", "The todos cannot be grouped");
    renderPanel(server);
    expect(await screen.findByRole("button", { name: "Try again" })).not.toBeNull();
  });
});
