import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react-native";

import { failure, hold, type ReceivedCall } from "../../../../../../packages/query/test/fake-api";
import { todo, uuid } from "../../../../../../packages/query/test/fixtures";
import { currentServer, currentStorage, setConnected } from "../../../../test/fake-phone";
import { renderApp, type RenderedApp } from "../../../../test/render-app";
import { SENDING_DELAY_MS } from "../../../components/shared/offline-banner";

/** The titles in the list, from top to bottom. */
function titles(): string[] {
  return screen
    .queryAllByRole("button", { name: /^Edit / })
    .map(({ props }): string => String(props["accessibilityLabel"]).replace("Edit ", ""));
}

/** Waits until the list shows these todos. */
async function expectTitles(...expected: readonly string[]): Promise<void> {
  await waitFor((): void => expect(titles()).toEqual(expected));
}

/** Opens the todos and waits for the first page. */
async function openTodos(url = "/todos"): Promise<RenderedApp> {
  const app = await renderApp(url);
  await waitFor((): void => expect(titles()).not.toEqual([]));
  return app;
}

/** Presses a button by its name. */
async function press(name: string): Promise<void> {
  await fireEvent.press(screen.getByRole("button", { name }));
}

/** Types a title into the form above the list and adds it. */
async function add(title: string): Promise<void> {
  await fireEvent.changeText(screen.getByTestId("new-todo-title"), title);
  await press("Add todo");
}

/** Takes the connection away or gives it back. */
async function connect(isConnected: boolean): Promise<void> {
  await act(async (): Promise<void> => setConnected(isConnected));
}

/** Makes the server refuse the calls that match, with a reason, until it is told to stop. */
function refuse(matches: (call: ReceivedCall) => boolean): () => void {
  const server = currentServer();
  const answer = server.handler;
  server.handler = (call): Response | Promise<Response> =>
    matches(call) ? failure("FORBIDDEN", "The server is confused") : answer(call);
  return (): void => {
    server.handler = answer;
  };
}

/** The changes the server received, in order. */
function changes(): string[] {
  return currentServer().log.filter((line): boolean => !/^(?:GET|QUERY) /u.test(line));
}

describe("the list", () => {
  it("loads page by page", async () => {
    await openTodos();
    expect(titles()).toEqual(["Call Ann", "Buy oats"]);

    await press("Load more");

    await expectTitles("Call Ann", "Buy oats", "Buy milk");
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("loads the next page when the end comes near, once", async () => {
    await openTodos();
    const page = hold<undefined>();
    const server = currentServer();
    const answer = server.handler;
    server.handler = async (call): Promise<Response> => {
      await page.promise;
      return answer(call);
    };

    await fireEvent(screen.getByTestId("todo-list"), "endReached");
    expect(await screen.findByLabelText("Loading more todos")).toBeOnTheScreen();
    await fireEvent(screen.getByTestId("todo-list"), "endReached");
    await act(async (): Promise<void> => page.resolve(undefined));

    await expectTitles("Call Ann", "Buy oats", "Buy milk");
    expect(server.log.filter((line): boolean => line.includes("cursor="))).toHaveLength(1);
  });

  it("does not repeat a next page that failed until it is asked to", async () => {
    await openTodos();
    const recover = refuse(({ path }): boolean => path.includes("cursor="));

    await press("Load more");
    expect(await screen.findByText("The server is confused")).toBeOnTheScreen();
    const asked = currentServer().calls.length;
    await fireEvent(screen.getByTestId("todo-list"), "endReached");
    expect(currentServer().calls).toHaveLength(asked);
    expect(screen.queryByText("This list may be out of date")).toBeNull();

    recover();
    await press("Load more");
    await expectTitles("Call Ann", "Buy oats", "Buy milk");
  });

  it("shows that it is loading, then why it could not, and tries again", async () => {
    const recover = refuse(({ path }): boolean => path.startsWith("/todos?"));
    await renderApp("/todos");
    expect(screen.getByLabelText("Loading the todos")).toBeOnTheScreen();
    expect(await screen.findByText("The server is confused")).toBeOnTheScreen();

    recover();
    await press("Try again");

    await expectTitles("Call Ann", "Buy oats");
  });

  it("says when there is nothing yet", async () => {
    for (const { id } of currentServer().stored) currentServer().announce({ type: "todo.removed.v1", id });

    await renderApp("/todos");

    expect(await screen.findByText("No todos yet")).toBeOnTheScreen();
  });

  it("says when what it shows may be old", async () => {
    await openTodos();
    const recover = refuse(({ path }): boolean => path.startsWith("/todos?"));

    await connect(false);
    await connect(true);
    expect(await screen.findByText("This list may be out of date")).toBeOnTheScreen();
    expect(titles()).toEqual(["Call Ann", "Buy oats"]);

    recover();
    await press("Try again");
    await waitFor((): void => expect(screen.queryByText("This list may be out of date")).toBeNull());
  });

  it("follows what others change", async () => {
    await openTodos();
    await waitFor((): void => expect(within(screen.getByTestId("live-badge")).getByText("Live")).toBeOnTheScreen());

    await act(async (): Promise<void> => {
      currentServer().announce({ type: "todo.updated.v1", todo: todo(3, { title: "Call Ann today", updatedAt: 9 }) });
    });

    await expectTitles("Call Ann today", "Buy oats");
  });

  it("goes back home, also when a link opened it", async () => {
    const app = await openTodos();

    await press("Back");

    await waitFor((): void => expect(app.pathname()).toBe("/"));
  });
});

describe("changing todos", () => {
  it("adds one at once and empties the field", async () => {
    await openTodos();

    await add("Water the plants");

    // The list is read again after the change, and two todos fit on its page.
    await expectTitles("Water the plants", "Call Ann");
    expect(screen.getByTestId("new-todo-title")).toHaveProp("value", "");
    await waitFor((): void => expect(changes()).toEqual(["POST /todos"]));
  });

  it("does not add one without a title", async () => {
    await openTodos();

    await add(" ");

    expect(titles()).toEqual(["Call Ann", "Buy oats"]);
    expect(screen.getByTestId("new-todo-title")).toHaveProp("value", " ");
    expect(changes()).toEqual([]);
  });

  it("ticks one", async () => {
    await openTodos();

    await fireEvent.press(screen.getByRole("checkbox", { name: "Call Ann" }));

    await waitFor((): void => expect(screen.getByRole("checkbox", { name: "Call Ann" })).toBeChecked());
    await waitFor((): void => expect(changes()).toEqual([`PATCH /todos/${uuid(3)}`]));
  });

  it("deletes one after asking", async () => {
    await openTodos();

    await press("Delete Call Ann");
    await press("Keep it");
    expect(titles()).toEqual(["Call Ann", "Buy oats"]);

    await press("Delete Call Ann");
    await press("Delete");

    await waitFor((): void => expect(titles()).not.toContain("Call Ann"));
    await waitFor((): void => expect(changes()).toEqual([`DELETE /todos/${uuid(3)}`]));
  });

  it("puts back what the server refused, and says which change it was", async () => {
    await openTodos();
    currentServer().refusesChanges = true;

    await fireEvent.press(screen.getByRole("checkbox", { name: "Call Ann" }));

    expect(await screen.findByText("The todo was not changed")).toBeOnTheScreen();
    expect(screen.getByText("The list is locked")).toBeOnTheScreen();
    expect(screen.getByRole("checkbox", { name: "Call Ann" })).not.toBeChecked();
  });
});

describe("finding todos", () => {
  it("searches once the typing stops, with the filter in the same request", async () => {
    await openTodos();

    await fireEvent.changeText(screen.getByTestId("todo-search"), "b");
    await fireEvent.changeText(screen.getByTestId("todo-search"), "buy");
    await expectTitles("Buy oats", "Buy milk");
    await fireEvent.press(screen.getByText("To do"));
    await expectTitles("Buy milk");

    const searches = currentServer().calls.filter(({ method }): boolean => method === "QUERY");
    expect(searches.map(({ body }) => body)).toEqual([{ text: "buy" }, { text: "buy", done: false }]);
  });

  it("goes back to all todos", async () => {
    await openTodos("/todos?text=milk&done=false");
    expect(titles()).toEqual(["Buy milk"]);
    expect(screen.getByTestId("todo-search")).toHaveProp("value", "milk");

    await fireEvent.changeText(screen.getByTestId("todo-search"), "");
    await fireEvent.press(screen.getByText("All"));

    await expectTitles("Call Ann", "Buy oats");
  });

  it("says when nothing matches", async () => {
    await renderApp("/todos?text=nothing");

    expect(await screen.findByText("No todo matches")).toBeOnTheScreen();
  });

  it("ignores what it cannot read in a link", async () => {
    await openTodos("/todos?done=perhaps");

    expect(titles()).toEqual(["Call Ann", "Buy oats"]);
  });

  it("says that a new search needs a connection", async () => {
    await openTodos();
    await connect(false);

    await fireEvent.changeText(screen.getByTestId("todo-search"), "milk");

    expect(await screen.findByText(/This search needs a connection/u)).toBeOnTheScreen();
    expect(titles()).toEqual(["Call Ann", "Buy oats"]);
  });
});

describe("one todo", () => {
  it("opens from the list, is changed and goes back", async () => {
    const app = await openTodos();
    await press("Edit Call Ann");
    await waitFor((): void => expect(app.pathname()).toBe(`/todos/${uuid(3)}`));

    await fireEvent.changeText(screen.getByTestId("edit-todo-title"), "Call Bob");
    await fireEvent.press(within(screen.getByTestId("todo-screen")).getByRole("checkbox", { name: "Done" }));
    await press("Save changes");

    await waitFor((): void => expect(app.pathname()).toBe("/todos"));
    await expectTitles("Call Bob", "Buy oats");
    await waitFor((): void => expect(changes()).toEqual([`PUT /todos/${uuid(3)}`]));
    expect(currentServer().stored.at(0)).toMatchObject({ title: "Call Bob", done: true });
  });

  it("goes back to the list when a link opened it", async () => {
    const app = await renderApp(`/todos/${uuid(1)}`);
    expect(await screen.findByTestId("edit-todo-title")).toHaveProp("value", "Buy milk");

    await press("Back");

    await waitFor((): void => expect(app.pathname()).toBe("/todos"));
  });

  it("is deleted from its own screen", async () => {
    const app = await renderApp(`/todos/${uuid(1)}`);
    await screen.findByTestId("edit-todo-title");

    await press("Delete todo");
    await press("Delete");

    await waitFor((): void => expect(app.pathname()).toBe("/todos"));
    await waitFor((): void => expect(changes()).toEqual([`DELETE /todos/${uuid(1)}`]));
  });

  it.each([uuid(9), "not-an-id"])("says that %s does not exist", async (id) => {
    await renderApp(`/todos/${id}`);

    expect(await screen.findByText("This todo does not exist")).toBeOnTheScreen();
  });

  it("says why it could not be loaded, and tries again", async () => {
    const recover = refuse(({ path }): boolean => path === `/todos/${uuid(1)}`);
    await renderApp(`/todos/${uuid(1)}`);
    expect(screen.getByLabelText("Loading the todo")).toBeOnTheScreen();
    expect(await screen.findByText("The server is confused")).toBeOnTheScreen();

    recover();
    await press("Try again");

    expect(await screen.findByTestId("edit-todo-title")).toHaveProp("value", "Buy milk");
  });

  it("says when it may be old", async () => {
    await renderApp(`/todos/${uuid(1)}`);
    await screen.findByTestId("edit-todo-title");
    const recover = refuse(({ path }): boolean => path === `/todos/${uuid(1)}`);

    await connect(false);
    await connect(true);
    expect(await screen.findByText("This may be out of date")).toBeOnTheScreen();

    recover();
    await press("Try again");
    await waitFor((): void => expect(screen.queryByText("This may be out of date")).toBeNull());
  });

  it("says when it is not on the phone", async () => {
    setConnected(false);

    await renderApp(`/todos/${uuid(1)}`);

    expect(await screen.findByText("Not on this phone yet")).toBeOnTheScreen();
  });
});

describe("without a connection", () => {
  it("keeps changes through a restart and sends them in order", async () => {
    await openTodos();
    await connect(false);
    expect(screen.getByText("You are offline. Changes you make are sent when you are back online.")).toBeOnTheScreen();

    await add("Made offline");
    await expectTitles("Made offline", "Call Ann", "Buy oats");
    await fireEvent.press(screen.getByRole("checkbox", { name: "Made offline" }));
    await waitFor((): void => expect(screen.getByText(/2 changes will be sent/u)).toBeOnTheScreen());
    await waitFor((): void => expect(currentStorage().text).toContain('"body":{"done":true}'));
    await cleanup();

    await openTodos();
    await expectTitles("Made offline", "Call Ann", "Buy oats");
    expect(await screen.findByText(/2 changes will be sent/u)).toBeOnTheScreen();
    expect(changes()).toEqual([]);

    await connect(true);
    await waitFor((): void => expect(screen.queryByTestId("offline-banner")).toBeNull());
    await waitFor((): void => expect(changes()).toEqual(["POST /todos", expect.stringMatching(/^PATCH /u)]));
    expect(currentServer().stored.at(0)).toMatchObject({ title: "Made offline", done: true });
  });

  it("says in one message which changes the server refused", async () => {
    await openTodos();
    await connect(false);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Call Ann" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "Buy oats" }));
    await press("Delete Call Ann");
    await press("Delete");
    await waitFor((): void => expect(screen.getByText(/3 changes will be sent/u)).toBeOnTheScreen());
    currentServer().refusesChanges = true;

    await connect(true);

    expect(await screen.findByText("3 changes were not saved")).toBeOnTheScreen();
    expect(
      screen.getByText("The todo was not changed: The list is locked\nThe todo was not deleted: The list is locked"),
    ).toBeOnTheScreen();
  });

  it("says that the todos are not on the phone", async () => {
    setConnected(false);

    await renderApp("/todos");

    expect(await screen.findByText("Not on this phone yet")).toBeOnTheScreen();
  });

  it("says that changes are on their way when the server does not answer", async () => {
    await openTodos();
    currentServer().reachable = false;

    await add("Waiting");

    await expectTitles("Waiting", "Call Ann", "Buy oats");
    expect(screen.queryByTestId("offline-banner")).toBeNull();
    await waitFor((): void => expect(screen.getByText("Sending 1 change…")).toBeOnTheScreen(), {
      timeout: SENDING_DELAY_MS * 2,
    });
  });

  it("says once that the phone's storage is full", async () => {
    currentStorage().capacity = 0;
    await openTodos();
    expect(await screen.findByText("This phone could not save your data")).toBeOnTheScreen();
    await press("Dismiss");
    await waitFor((): void => expect(screen.queryByText("This phone could not save your data")).toBeNull());

    await add("Not saved");
    await expectTitles("Not saved", "Call Ann");
    // The router's test library runs on fake timers.
    await act(async (): Promise<void> => jest.advanceTimersByTimeAsync(300));

    expect(screen.queryByText("This phone could not save your data")).toBeNull();
  });
});
