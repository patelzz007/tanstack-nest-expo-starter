import {
  type ApiRefusal,
  contract,
  GridBulkOutcomeSchema,
  gridContract,
  type GridSelectionScope,
  type Todo,
} from "@repo/contracts";
import type { GridCommandBase, GridCommandPort } from "@repo/ui-kit-logic";
import { describe, expect, it, vi } from "vite-plus/test";

import { clientConfig, FakeApi, failure, hold, success } from "../../../test/fake-api.js";
import { FakeTodoApi } from "../../../test/fake-todo-api.js";
import { todo, uuid } from "../../../test/fixtures.js";
import { createApiClient } from "../../api-client.js";
import type { Api } from "../../api.js";
import type { ApiClient } from "../../client-parts.js";
import {
  createGridCommandAdapter,
  gridBulkChange,
  gridChange,
  type GridChange,
  type GridCommandAdapterOptions,
} from "../grid-command-adapter.js";

interface SetDone extends GridCommandBase<"set-done"> {
  readonly rowIds: readonly string[];
  readonly done: boolean;
}
interface Archive extends GridCommandBase<"archive"> {
  readonly rowId: string;
}
type TodoCommand = SetDone | Archive;

const ONE = uuid(1);
const TWO = uuid(2);

/** Each row's change of a set-done command; nothing for a command this grid does not know. */
function route(api: Api, command: TodoCommand): readonly GridChange[] | null {
  if (command.type !== "set-done") return null;
  return command.rowIds.map((id) =>
    gridChange(api.todos.update, { params: { id }, body: { done: command.done } }, { rowId: id, columnId: "done" }),
  );
}

/** Shows a change of a todo in its detail at once. */
function registerUpdates({ api, registerOptimisticUpdate }: ApiClient): void {
  registerOptimisticUpdate(api.todos.update, (cache, { input }) => {
    cache.edit(api.todos.byId, (found: Todo): Todo => (found.id === input.params.id ? { ...found, ...input.body } : found));
  });
}

/** A client over a fake API with the optimistic update registered, and the adapter. */
function setUp(api: FakeApi = new FakeTodoApi([todo(1), todo(2)]), options: GridCommandAdapterOptions = {}) {
  const onChangeFailed = vi.fn();
  const client = createApiClient({ ...clientConfig(api), onChangeFailed });
  registerUpdates(client);
  return { api, client, onChangeFailed, port: createGridCommandAdapter(client, route, options) };
}

const setDone = (rowIds: string[], done = true): SetDone => ({ type: "set-done", commandId: "c1", rowIds, done });

describe("createGridCommandAdapter", () => {
  it("applies a command and leaves the change on the server", async () => {
    const api = new FakeTodoApi([todo(1), todo(2)]);
    const { port } = setUp(api);
    expect(await port.execute(setDone([ONE, TWO]), {})).toEqual({ kind: "applied", commandId: "c1" });
    expect(api.stored.map(({ done }) => done)).toEqual([true, true]);
  });

  it("shows the change before the server answers, through the endpoint's optimistic update", async () => {
    const held = hold<Response>();
    const { client, port } = setUp(new FakeApi(async () => held.promise));
    const key = client.api.todos.byId.queryKey({ params: { id: ONE } });
    client.queryClient.setQueryData(key, todo(1));
    const result = port.execute(setDone([ONE]), {});
    await vi.waitFor(() => expect(client.queryClient.getQueryData(key)?.done).toBe(true));
    held.resolve(success(contract.todos.update, todo(1, { done: true })));
    expect(await result).toEqual({ kind: "applied", commandId: "c1" });
  });

  it("reports a conflict for each row someone else changed, and takes the shown change back", async () => {
    const api = new FakeTodoApi([todo(1), todo(2)]);
    api.refusesChanges = true;
    const { client, port, onChangeFailed } = setUp(api);
    const key = client.api.todos.byId.queryKey({ params: { id: ONE } });
    client.queryClient.setQueryData(key, todo(1));
    expect(await port.execute(setDone([ONE]), {})).toEqual({
      kind: "conflict",
      commandId: "c1",
      conflicts: [{ rowId: ONE, columnId: "done", message: "The list is locked" }],
      cells: [],
    });
    expect(client.queryClient.getQueryData(key)?.done).toBe(false);
    expect(onChangeFailed).not.toHaveBeenCalled();
  });

  it("rejects with the cells the server named, or the change's own cell", async () => {
    const named = setUp(
      new FakeApi(() => failure("VALIDATION_FAILED", "Bad", { "body.done": ["Must be a flag"], other: ["No"] })),
    );
    expect(await named.port.execute(setDone([ONE]), {})).toEqual({
      kind: "rejected",
      commandId: "c1",
      reason: "Bad",
      issues: [
        { rowId: ONE, columnId: "done", message: "Must be a flag" },
        { rowId: ONE, columnId: "other", message: "No" },
      ],
    });
    const whole = setUp(new FakeApi(() => failure("NOT_FOUND", "Gone")));
    expect(await whole.port.execute(setDone([ONE]), {})).toMatchObject({
      kind: "rejected",
      issues: [{ rowId: ONE, columnId: "done", message: "Gone" }],
    });
  });

  it("puts no cell on the issue of a change of a whole row", async () => {
    const client = createApiClient(clientConfig(new FakeApi(() => failure("NOT_FOUND", "Gone"))));
    const port = createGridCommandAdapter<Archive>(client, (api, command) => [
      gridChange(api.todos.remove, { params: { id: command.rowId } }, { rowId: command.rowId }),
    ]);
    expect(await port.execute({ type: "archive", commandId: "c2", rowId: ONE }, {})).toMatchObject({
      kind: "rejected",
      issues: [{ rowId: ONE, columnId: null, message: "Gone" }],
    });
  });

  it("gives the worst ending of a command of several changes: a conflict, then a rejection", async () => {
    const byRow = (refuse: "CONFLICT" | "NOT_FOUND"): FakeApi =>
      new FakeApi(({ path }) =>
        path.endsWith(TWO) ? failure(refuse, "No") : success(contract.todos.update, todo(1, { done: true })),
      );
    expect(await setUp(byRow("CONFLICT")).port.execute(setDone([ONE, TWO]), {})).toEqual({
      kind: "conflict",
      commandId: "c1",
      conflicts: [{ rowId: TWO, columnId: "done", message: "No" }],
      cells: [],
    });
    expect(await setUp(byRow("NOT_FOUND")).port.execute(setDone([ONE, TWO]), {})).toEqual({
      kind: "rejected",
      commandId: "c1",
      reason: "No",
      issues: [{ rowId: TWO, columnId: "done", message: "No" }],
    });
  });

  it("rejects a command it cannot carry out, and one cancelled before it was sent, without sending", async () => {
    const { api, port } = setUp();
    expect(await port.execute({ type: "archive", commandId: "c2", rowId: ONE }, {})).toEqual({
      kind: "rejected",
      commandId: "c2",
      reason: 'This grid cannot carry out "archive"',
      issues: [],
    });
    const controller = new AbortController();
    controller.abort();
    expect(await port.execute(setDone([ONE]), { signal: controller.signal })).toEqual({
      kind: "rejected",
      commandId: "c1",
      reason: "The command was cancelled",
      issues: [],
    });
    expect(api.calls).toHaveLength(0);
  });

  it("also reports a failure in the app's toast when asked to", async () => {
    const { port, onChangeFailed } = setUp(new FakeApi(() => failure("NOT_FOUND", "Gone")), { toast: true });
    await port.execute(setDone([ONE]), {});
    expect(onChangeFailed).toHaveBeenCalledTimes(1);
  });
});

describe("gridBulkChange", () => {
  interface CompleteAll extends GridCommandBase<"complete-all"> {
    readonly expectedCount: number;
  }
  const selection: GridSelectionScope = {
    kind: "all-matching",
    match: { filter: null, search: "" },
    excluded: [],
    expectedCount: 2,
  };

  /** The bulk port over an API that answers every bulk change with `answer`. */
  function bulkPort(answer: () => Response): { api: FakeApi; port: GridCommandPort<CompleteAll> } {
    const api = new FakeApi(answer);
    const client = createApiClient(clientConfig(api));
    const port = createGridCommandAdapter<CompleteAll>(client, (calls, command) => [
      gridBulkChange(calls.todoGrid.update, {
        body: { selection: { ...selection, expectedCount: command.expectedCount }, changes: { done: true } },
      }),
    ]);
    return { api, port };
  }
  const command: CompleteAll = { type: "complete-all", commandId: "b1", expectedCount: 2 };

  it("sends one change for the whole selection and applies it", async () => {
    const { api, port } = bulkPort(() => success(gridContract.todoGrid.update, { kind: "applied", affected: 2 }));
    expect(await port.execute(command, {})).toEqual({ kind: "applied", commandId: "b1" });
    expect(api.requests.at(0)).toMatchObject({ method: "POST", path: "/todos/grid/update" });
  });

  it("reports a refusal with the rows the server named", async () => {
    const issues = [{ rowId: ONE, columnId: null, message: "Locked" }];
    const { port } = bulkPort(() =>
      success(gridContract.todoGrid.update, { kind: "rejected", reason: "Some are locked", issues }),
    );
    expect(await port.execute(command, {})).toEqual({ kind: "rejected", commandId: "b1", reason: "Some are locked", issues });
  });

  it("reports a conflict when the rows are not the ones confirmed", async () => {
    const issues = [{ rowId: TWO, columnId: null, message: "Gone" }];
    const outcome = { kind: "conflict", expectedCount: 2, actualCount: 3, issues };
    const { port } = bulkPort(() => success(gridContract.todoGrid.update, GridBulkOutcomeSchema.parse(outcome)));
    expect(await port.execute(command, {})).toEqual({ kind: "conflict", commandId: "b1", conflicts: issues, cells: [] });
  });

  it("rejects without row issues when the server refuses the request itself", async () => {
    const { port } = bulkPort(() => failure("VALIDATION_FAILED", "Bad", { "body.selection": ["Too many"] }));
    expect(await port.execute(command, {})).toEqual({ kind: "rejected", commandId: "b1", reason: "Bad", issues: [] });
  });

  it("keeps the server's code for why it refused, for the grid to say it in its reader's language", async () => {
    const refusal: ApiRefusal = { code: "unreadable-match", field: "secret" };
    const { port } = bulkPort(() => failure("VALIDATION_FAILED", "The rows could not be found", {}, refusal));
    expect(await port.execute(command, {})).toEqual({
      kind: "rejected",
      commandId: "b1",
      reason: "The rows could not be found",
      issues: [],
      because: refusal,
    });
  });
});
