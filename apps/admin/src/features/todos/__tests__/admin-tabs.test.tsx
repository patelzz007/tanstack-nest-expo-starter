// @vitest-environment jsdom
import type { Todo } from "@repo/contracts";
import type { Activity } from "@repo/contracts/admin";
import { Toaster } from "@repo/ui/components/toast";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { type ReactElement, useState } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { failure, hold } from "../../../../../../packages/query/test/fake-api";
import { FakeTodoApi } from "../../../../../../packages/query/test/fake-todo-api";
import { todo, uuid } from "../../../../../../packages/query/test/fixtures";
import { createTodoClient } from "../../../../test/todos/client";
import { FakeAdminApi } from "../../../../test/todos/fake-admin-api";
import { providersOf } from "../../../../test/todos/providers";
import { stubResizeObserver } from "../../../../test/todos/resize-observer";
import { describeActivity } from "../components/activity-entry";
import { TimeAgo } from "../components/time-ago";
import type { TodosSearch } from "../models/todos-search";
import { TodosScreen } from "../todos-screen";

const DAY_MS = 24 * 60 * 60 * 1000;
const milk = todo(3, { title: "Buy milk", createdAt: 2 * DAY_MS });
const oats = todo(2, { title: "Buy oats", done: true, createdAt: DAY_MS + 5 });
const call = todo(1, { title: "Call Ann", createdAt: DAY_MS });

/** The open page, with what the tests look at. */
interface OpenPage {
  readonly server: FakeTodoApi;
  readonly admin: FakeAdminApi;
  readonly messages: string[];
  /** Every address the page had, the present one last. */
  readonly addresses: TodosSearch[];
}

/** Holds what is in the address, as the router does in the app. */
function Page({ first, addresses }: { readonly first: TodosSearch; readonly addresses: TodosSearch[] }): ReactElement {
  const [filters, setFilters] = useState(first);
  return (
    <TodosScreen
      filters={filters}
      onFiltersChange={(next): void => {
        addresses.push(next);
        setFilters(next);
      }}
    />
  );
}

/** Opens the page. `prepare` sets the server up before the first call. */
function visit(first: TodosSearch, todos: readonly Todo[], prepare: (admin: FakeAdminApi) => void = () => undefined): OpenPage {
  const server = new FakeTodoApi(todos);
  const admin = FakeAdminApi.addTo(server);
  prepare(admin);
  const { client, messages } = createTodoClient(server);
  const addresses: TodosSearch[] = [];
  render(
    <>
      <Page first={first} addresses={addresses} />
      <Toaster />
    </>,
    { wrapper: providersOf(client) },
  );
  return { server, admin, messages, addresses };
}

/** Puts deleted todos in the trash, the first one deleted last. */
function trashOf(...todos: readonly Todo[]): (admin: FakeAdminApi) => void {
  return (admin): void => {
    admin.trash = todos.map((deleted) => ({ ...deleted, deletedAt: Date.now() - 60_000 }));
  };
}

/** Presses a button. A browser gives it the focus as well. */
function press(name: string | RegExp, area: HTMLElement = document.body): void {
  const button = within(area).getByRole("button", { name });
  button.focus();
  fireEvent.click(button);
}

/** The number on one of the cards at the top. */
function stat(label: string): string | null | undefined {
  const cards = document.querySelectorAll("[data-slot=stat-card]");
  return [...cards].find(({ textContent }) => textContent.startsWith(label))?.textContent;
}

/** The sentences of the log on screen. */
function sentences(): (string | null | undefined)[] {
  return screen.queryAllByRole("listitem").map((entry) => entry.querySelector("p")?.textContent);
}

/** The titles in the trash. */
function trashed(): (string | null | undefined)[] {
  return within(screen.getByRole("group", { name: "Deleted todos" }))
    .queryAllByRole("listitem")
    .map((entry) => entry.querySelector("p")?.textContent);
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the tabs", () => {
  // The todos tab has the DataTable, which needs a ResizeObserver. The overview's chart draws at its first size without one.
  stubResizeObserver();

  it("open what the address names, and keep the search for when the admin comes back", async () => {
    const { addresses } = visit({ text: "milk" }, [milk]);
    expect(screen.getByRole("tab", { name: "Overview" }).getAttribute("aria-selected")).toBe("true");

    fireEvent.click(screen.getByRole("tab", { name: "Todos" }));
    expect(await screen.findByRole("row", { name: /Buy milk/ })).toBeDefined();
    fireEvent.click(screen.getByRole("tab", { name: "Overview" }));

    expect(addresses.map(({ tab, text }) => ({ tab, text }))).toEqual([
      { tab: "todos", text: "milk" },
      { tab: undefined, text: "milk" },
    ]);
  });

  it("say how much is in the trash", async () => {
    visit({ tab: "activity" }, [], trashOf(milk, oats));

    expect(await screen.findByRole("tab", { name: "Trash 2" })).toBeDefined();
  });

  it("say that the site has no sign-in yet", () => {
    visit({}, []);

    expect(screen.getByText(/There is no sign-in yet/)).toBeDefined();
  });
});

describe("a moment", () => {
  it("is in UTC in the first HTML, because the server does not know the zone of the visitor", () => {
    vi.stubEnv("TZ", "Asia/Tokyo");
    expect(renderToString(<TimeAgo epochMs={Date.UTC(2026, 0, 2, 20)} />)).toContain("Jan 2, 2026");
    vi.unstubAllEnvs();
  });
});

describe("the overview", () => {
  it("shows the numbers, the days and what happened last", async () => {
    visit({}, [milk, { ...oats, locked: true }, call], (admin) => {
      trashOf(todo(9))(admin);
      for (const index of [1, 2, 3, 4, 5, 6]) admin.record("created", todo(index));
    });
    expect(screen.getByText("Loading the overview…")).toBeDefined();
    expect(screen.getByText("Loading the activity…")).toBeDefined();

    await waitFor(() => expect(stat("Todos")).toContain("32 to do, 1 done"));
    expect(stat("Completed")).toContain("33%1 of 3 done");
    expect(stat("Locked")).toContain("1");
    expect(stat("In the trash")).toContain("1");
    expect(screen.getByText("Jan 2, 1970 to Jan 3, 1970, in UTC. Days without a new todo are left out.")).toBeDefined();

    const table = within(await screen.findByRole("table", { hidden: true }));
    expect(table.getAllByRole("row", { hidden: true }).map(({ textContent }) => textContent)).toEqual([
      "DayAdded",
      "Jan 2, 19702",
      "Jan 3, 19701",
    ]);
    await waitFor(() => expect(sentences()).toEqual(["6", "5", "4", "3", "2"].map((index) => `Added “Todo ${index}”`)));
  });

  it("names a single day once", async () => {
    visit({}, [milk]);

    expect(await screen.findByText("Jan 3, 1970, in UTC. Days without a new todo are left out.")).toBeDefined();
  });

  it("says so when there is nothing yet", async () => {
    visit({}, []);

    expect(await screen.findByText("By day, in UTC.")).toBeDefined();
    expect(await screen.findByText("There are no todos yet, so there is nothing to show.")).toBeDefined();
    expect(await screen.findByText("Nothing has happened yet")).toBeDefined();
    expect(stat("Completed")).toContain("0%");
  });

  it("leads to all of the activity", async () => {
    const { addresses } = visit({}, []);

    press("Show all");

    expect(addresses.at(-1)?.tab).toBe("activity");
    expect(await screen.findByText(/Every change from the web, mobile and admin apps/)).toBeDefined();
  });

  it("follows what others do, and says when the numbers may be old", async () => {
    const { server, admin } = visit({}, [milk]);
    await waitFor(() => expect(stat("Todos")).toContain("1 to do"));
    await screen.findByText("Live");

    act(() => server.announce({ type: "todo.created.v1", todo: call }));
    await waitFor(() => expect(stat("Todos")).toContain("2 to do"));

    admin.refusesAdmin = true;
    act(() => server.announce({ type: "todo.created.v1", todo: oats }));
    expect(await screen.findByText("These numbers may be out of date")).toBeDefined();
    expect(await screen.findByText("This activity may be out of date")).toBeDefined();
    expect(stat("Todos")).toContain("2 to do");
  });

  it("tries again after it could not be loaded", async () => {
    const { admin } = visit({}, [milk], (server) => {
      server.refusesAdmin = true;
    });
    const alerts = await waitFor(() => {
      const found = screen.getAllByRole("alert");
      expect(found.map(({ textContent }) => textContent)).toEqual([
        expect.stringContaining("The overview could not be loaded"),
        expect.stringContaining("The activity could not be loaded"),
      ]);
      return found;
    });

    admin.refusesAdmin = false;
    for (const alert of alerts) press("Try again", alert);

    await waitFor(() => expect(stat("Todos")).toContain("1 to do"));
    expect(await screen.findByText("Nothing has happened yet")).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("starting over", () => {
  it("asks first, and then puts the starting data back", async () => {
    const { server, admin } = visit({}, [milk, oats], trashOf(call));
    act(() => server.announce({ type: "todo.removed.v1", id: milk.id }));

    press("Reset the todos");
    press("Keep everything", await screen.findByRole("alertdialog", { name: "Reset the todos?" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(server.stored).toEqual([oats]);

    press("Reset the todos");
    press("Reset", await screen.findByRole("alertdialog"));

    expect(await screen.findByText("There are 2 todos, and the trash is empty.")).toBeDefined();
    expect(server.stored).toEqual([milk, oats]);
    expect(admin.trash).toEqual([]);
    await waitFor(() => expect(sentences()).toEqual(["Put the starting data back"]));
  });

  it("says why when it was refused", async () => {
    const { server, messages } = visit({}, [milk]);
    server.refusesChanges = true;

    press("Reset the todos");
    press("Reset", await screen.findByRole("alertdialog"));

    await waitFor(() => expect(messages).toEqual(["The list is locked"]));
  });
});

describe("the activity", () => {
  it("shows earlier entries on request, and nothing more after the last", async () => {
    visit({ tab: "activity" }, [], (admin) => {
      for (const index of [1, 2, 3, 4, 5, 6, 7]) admin.record("created", todo(index));
    });
    await waitFor(() => expect(sentences()).toHaveLength(6));

    press("Show earlier activity");

    await waitFor(() => expect(sentences()).toHaveLength(7));
    expect(sentences().at(-1)).toBe("Added “Todo 1”");
    expect(screen.queryByRole("button", { name: "Show earlier activity" })).toBeNull();
  });

  const about = { id: uuid(1), title: "Buy milk", done: false };
  it.each<{ change: Pick<Activity, "action" | "todo" | "previous">; sentence: string }>([
    { change: { action: "created", todo: about, previous: null }, sentence: "Added “Buy milk”" },
    { change: { action: "updated", todo: about, previous: null }, sentence: "Changed “Buy milk”" },
    { change: { action: "updated", todo: null, previous: null }, sentence: "Changed a todo" },
    {
      change: { action: "updated", todo: about, previous: { title: "Milk", done: false } },
      sentence: "Renamed “Milk” to “Buy milk”",
    },
    {
      change: { action: "updated", todo: about, previous: { title: "Milk", done: true } },
      sentence: "Renamed “Milk” to “Buy milk” and marked it as not done",
    },
    {
      change: { action: "updated", todo: { ...about, done: true }, previous: { title: "Buy milk", done: false } },
      sentence: "Marked “Buy milk” as done",
    },
    {
      change: { action: "updated", todo: about, previous: { title: "Buy milk", done: false } },
      sentence: "Saved “Buy milk” without a change",
    },
    { change: { action: "deleted", todo: about, previous: null }, sentence: "Moved “Buy milk” to the trash" },
    { change: { action: "restored", todo: about, previous: null }, sentence: "Restored “Buy milk” from the trash" },
    { change: { action: "purged", todo: about, previous: null }, sentence: "Deleted “Buy milk” for good" },
    { change: { action: "locked", todo: about, previous: null }, sentence: "Locked “Buy milk”" },
    { change: { action: "unlocked", todo: about, previous: null }, sentence: "Unlocked “Buy milk”" },
    { change: { action: "reset", todo: null, previous: null }, sentence: "Put the starting data back" },
  ])("says “$sentence”", ({ change, sentence }) => {
    expect(describeActivity({ id: 1, at: 0, ...change })).toBe(sentence);
  });
});

describe("the trash", () => {
  it("follows another admin, who deletes a todo for good", async () => {
    const { server, admin } = visit({ tab: "trash" }, [], trashOf(milk, oats));
    await waitFor(() => expect(trashed()).toEqual(["Buy milk", "Buy oats"]));
    await screen.findByText("Live");

    admin.trash = admin.trash.slice(1);
    act(() => server.announce({ type: "todos.changed.v1" }));

    await waitFor(() => expect(trashed()).toEqual(["Buy oats"]));
  });

  it("restores a todo and moves the focus to the list", async () => {
    const { server } = visit({ tab: "trash" }, [], trashOf(milk, oats));
    expect(screen.getByText("Loading the trash…")).toBeDefined();
    await waitFor(() => expect(trashed()).toEqual(["Buy milk", "Buy oats"]));

    press("Restore Buy milk");

    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Deleted todos" }));
    await waitFor(() => expect(trashed()).toEqual(["Buy oats"]));
    await waitFor(() => expect(server.stored).toEqual([milk]));
    expect(await screen.findByRole("tab", { name: "Trash 1" })).toBeDefined();
  });

  it("asks before deleting for good", async () => {
    const { admin } = visit({ tab: "trash" }, [], trashOf(milk));
    await waitFor(() => expect(trashed()).toEqual(["Buy milk"]));

    press("Delete for good: Buy milk");
    press("Keep it", await screen.findByRole("alertdialog", { name: "Delete “Buy milk” for good?" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Delete for good: Buy milk" })));
    expect(admin.trash).toHaveLength(1);

    press("Delete for good: Buy milk");
    press("Delete for good", await screen.findByRole("alertdialog"));

    expect(await screen.findByText("The trash is empty")).toBeDefined();
    await waitFor(() => expect(admin.trash).toEqual([]));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("group", { name: "Deleted todos" })));
  });

  it("puts a todo back in the list when it could not be restored", async () => {
    const { server, messages } = visit({ tab: "trash" }, [], trashOf(milk));
    await waitFor(() => expect(trashed()).toEqual(["Buy milk"]));
    server.refusesChanges = true;

    press("Restore Buy milk");

    await waitFor(() => expect(messages).toEqual(["The list is locked"]));
    await waitFor(() => expect(trashed()).toEqual(["Buy milk"]));
  });

  it("shows earlier deletions, and that they load when all others have left", async () => {
    const many = [7, 6, 5, 4, 3, 2, 1].map((index) => todo(index));
    const { server } = visit({ tab: "trash" }, [], trashOf(...many));
    await waitFor(() => expect(trashed()).toHaveLength(6));
    expect(screen.getByRole("button", { name: "Show earlier deletions" })).toBeDefined();
    const { handler } = server;
    const gate = hold<undefined>();
    server.handler = async (received): Promise<Response> => {
      await gate.promise;
      return handler(received);
    };

    for (const { title } of many.slice(0, 6)) press(`Restore ${title}`);
    await waitFor(() => expect(trashed()).toEqual([]));
    expect(screen.getByText("Loading the trash…")).toBeDefined();
    expect(screen.queryByText("The trash is empty")).toBeNull();
    gate.resolve(undefined);

    await waitFor(() => expect(trashed()).toEqual(["Todo 1"]));
  });

  it("tries again after it could not be loaded, and says when it may be old", async () => {
    const { server, admin } = visit({ tab: "trash" }, [milk], (prepared) => {
      prepared.refusesAdmin = true;
    });
    expect(await screen.findByText("The trash could not be loaded")).toBeDefined();

    admin.refusesAdmin = false;
    press("Try again");
    expect(await screen.findByText("The trash is empty")).toBeDefined();
    await screen.findByText("Live");

    admin.refusesAdmin = true;
    act(() => admin.remove(milk.id));
    expect(await screen.findByText("The trash may be out of date")).toBeDefined();
    expect(server.stored).toEqual([]);
  });
});

describe("the export", () => {
  stubResizeObserver();

  /** Keeps the files that the page offers for download, with their names. */
  function catchFiles(): { readonly name: string; readonly blob: Blob }[] {
    const files: { name: string; blob: Blob }[] = [];
    let latest: Blob | undefined;
    vi.spyOn(URL, "createObjectURL").mockImplementation((file) => {
      if (file instanceof Blob) latest = file;
      return "blob:file";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function keep(this: HTMLAnchorElement): void {
      if (latest !== undefined) files.push({ name: this.download, blob: latest });
    });
    return files;
  }

  /** Opens the CSV export, picks `rows` and exports. */
  async function exportRows(rows: RegExp): Promise<HTMLElement> {
    press("Export as CSV");
    const dialog = await screen.findByRole("dialog", { name: "Export as CSV" });
    fireEvent.click(within(dialog).getByRole("radio", { name: rows }));
    press("Export", dialog);
    return dialog;
  }

  it("asks the API for every todo that matches, in the table's search, status and order", async () => {
    const files = catchFiles();
    const { server } = visit({ tab: "todos", text: "buy", done: false, sort: "title", order: "asc" }, [oats, milk, call]);
    await screen.findByRole("row", { name: /Buy milk/ });

    await exportRows(/^Every matching row/u);

    await waitFor(() => expect(files).toHaveLength(1));
    expect(files.at(0)?.name).toBe("todos.csv");
    expect(server.calls.find(({ path }) => path === "/todos/grid/export")?.body).toMatchObject({
      search: "buy",
      // The status filter's "to-do" is the API's `done` false.
      filter: { kind: "group", combinator: "and", children: [{ field: "done", operator: "eq", value: false }] },
      sorting: [{ field: "title", direction: "asc" }],
      columns: [
        { field: "title", header: "Title" },
        { field: "done", header: "Status" },
        { field: "createdAt", header: "Added" },
        { field: "updatedAt", header: "Last changed" },
      ],
    });
  });

  it("writes the todos on this page itself, without asking the API", async () => {
    const files = catchFiles();
    const { server } = visit({ tab: "todos", text: "buy", sort: "title", order: "asc" }, [oats, milk, call]);
    await screen.findByRole("row", { name: /Buy milk/ });

    await exportRows(/^This page/u);

    await waitFor(() => expect(files).toHaveLength(1));
    const lines = (await files.at(0)?.blob.text())?.replace(/^\uFEFF/u, "").split("\r\n");
    expect(lines?.at(0)).toBe("Title,Status,Added,Last changed");
    expect(lines?.slice(1).map((line) => line.split(",").at(0))).toEqual(["Buy milk", "Buy oats"]);
    expect(server.calls.some(({ path }) => path === "/todos/grid/export")).toBe(false);
  });

  it("says in its dialog when the API refuses, with Try again", async () => {
    catchFiles();
    const { server, messages } = visit({ tab: "todos" }, [milk]);
    await screen.findByRole("row", { name: /Buy milk/ });
    server.handler = () => failure("RATE_LIMITED", "Too many calls");

    const dialog = await exportRows(/^Every matching row/u);

    expect(await within(dialog).findByText("The file could not be exported.")).toBeDefined();
    expect(within(dialog).getByRole("button", { name: "Try again" })).toBeDefined();
    expect(messages).toEqual([]);
  });
});
