import type { Todo } from "@repo/contracts";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react-native";

import { failure } from "../../../../../../packages/query/test/fake-api";
import { todo, uuid } from "../../../../../../packages/query/test/fixtures";
import { currentServer, currentStorage, setConnected } from "../../../../test/fake-phone";
import { renderApp } from "../../../../test/render-app";

const REFUSAL = "This todo is locked, so it cannot be changed or deleted";
const REASON = "Only an administrator can change or delete it.";
const ann = todo(3, { title: "Call Ann" });

/** Makes the server refuse changes to locked todos, as the API does. */
function guardLocked(): void {
  const server = currentServer();
  const answer = server.handler;
  server.handler = (call): Response | Promise<Response> => {
    const isLocked = server.stored.some(({ id, locked }): boolean => locked === true && call.path === `/todos/${id}`);
    return isLocked && call.method !== "GET" ? failure("CONFLICT", REFUSAL) : answer(call);
  };
}

/**
 * An administrator locks a todo. Open screens hear of it, but in one test of this file only: the stream that jest-expo
 * brings along keeps using the fake timers of the first test that read from one.
 */
async function lock(target: Todo): Promise<void> {
  await act(async (): Promise<void> => {
    currentServer().announce({ type: "todo.updated.v1", todo: { ...target, locked: true } });
  });
}

/** Opens the todos and waits for the rows and the live stream. */
async function openTodos(): Promise<void> {
  await renderApp("/todos");
  await screen.findByRole("checkbox", { name: /^Call Ann/u });
  await waitFor((): void => expect(within(screen.getByTestId("live-badge")).getByText("Live")).toBeOnTheScreen());
}

/** Takes the connection away or gives it back. */
async function connect(isConnected: boolean): Promise<void> {
  await act(async (): Promise<void> => setConnected(isConnected));
}

/** Presses a button by its name. */
async function press(name: string): Promise<void> {
  await fireEvent.press(screen.getByRole("button", { name }));
}

/** The changes the server received, in order. */
function changes(): string[] {
  return currentServer().log.filter((line): boolean => !/^(?:GET|QUERY) /u.test(line));
}

beforeEach(guardLocked);

describe("a locked todo in the list", () => {
  it("has a lock, and cannot be ticked or deleted", async () => {
    await lock(ann);
    await openTodos();

    const box = screen.getByRole("checkbox", { name: "Call Ann, locked" });
    expect(within(box).getByTestId("checkbox-lock", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(box).toBeDisabled();
    expect(box).toHaveProp("accessibilityHint", REASON);
    const remove = screen.getByRole("button", { name: "Delete Call Ann" });
    expect(remove).toBeDisabled();
    expect(remove).toHaveProp("accessibilityHint", REASON);

    const other = screen.getByRole("checkbox", { name: "Buy oats" });
    expect(other).toBeEnabled();
    expect(within(other).queryByTestId("checkbox-lock", { includeHiddenElements: true })).toBeNull();
  });

  it("shows it as soon as it is locked, and stops a deletion that was being asked about", async () => {
    await openTodos();
    await press("Delete Call Ann");
    expect(screen.getByText("“Call Ann” is deleted for everyone.")).toBeOnTheScreen();

    await lock(ann);

    expect(await screen.findByText(`“Call Ann” is locked. ${REASON}`)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
    await press("Keep it");
    expect(await screen.findByRole("checkbox", { name: "Call Ann, locked" })).toBeDisabled();
    expect(changes()).toEqual([]);
  });
});

describe("a locked todo on its own screen", () => {
  it("says why nothing can be changed", async () => {
    await lock(ann);
    await openTodos();
    await press("View Call Ann");

    expect(await screen.findByText("This todo is locked")).toBeOnTheScreen();
    expect(screen.getByText(REASON)).toBeOnTheScreen();
    expect(screen.getByTestId("edit-todo-title")).toHaveProp("editable", false);
    expect(screen.getByRole("checkbox", { name: "Done" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete todo" })).toBeDisabled();
  });
});

describe("a change made offline to a todo that was locked meanwhile", () => {
  it("is taken back and reported once the phone is online, and the next change still goes", async () => {
    await openTodos();
    await connect(false);
    await fireEvent.press(screen.getByRole("checkbox", { name: "Call Ann" }));
    await waitFor((): void => expect(screen.getByRole("checkbox", { name: "Call Ann" })).toBeChecked());
    await fireEvent.press(screen.getByRole("checkbox", { name: "Buy oats" }));
    await waitFor((): void => expect(screen.getByText(/2 changes will be sent/u)).toBeOnTheScreen());

    await lock(ann);
    // The phone cannot know yet.
    expect(screen.getByRole("checkbox", { name: "Call Ann" })).toBeEnabled();
    await connect(true);

    expect(await screen.findByText("The todo was not changed")).toBeOnTheScreen();
    expect(screen.getByText(REFUSAL)).toBeOnTheScreen();
    const box = await screen.findByRole("checkbox", { name: "Call Ann, locked" });
    await waitFor((): void => expect(box).not.toBeChecked());
    await waitFor((): void => expect(changes()).toEqual([`PATCH /todos/${uuid(3)}`, `PATCH /todos/${uuid(2)}`]));
    expect(currentServer().stored).toMatchObject([{ done: false, locked: true }, { done: false }, {}]);
    await waitFor((): void => expect(screen.queryByTestId("offline-banner")).toBeNull());
  });

  it("comes back to the list when it was a deletion, also after a restart", async () => {
    await openTodos();
    await connect(false);
    await press("Delete Call Ann");
    await press("Delete");
    await waitFor((): void => expect(screen.queryByRole("checkbox", { name: /^Call Ann/u })).toBeNull());
    await waitFor((): void => expect(currentStorage().text).toContain(`"params":{"id":"${ann.id}"}`));
    await cleanup();
    await lock(ann);

    await renderApp("/todos");
    await screen.findByText(/1 change will be sent/u);
    await connect(true);

    expect(await screen.findByText("The todo was not deleted")).toBeOnTheScreen();
    expect(screen.getByText(REFUSAL)).toBeOnTheScreen();
    expect(await screen.findByRole("checkbox", { name: "Call Ann, locked" })).toBeOnTheScreen();
    expect(changes()).toEqual([`DELETE /todos/${ann.id}`]);
  });
});
