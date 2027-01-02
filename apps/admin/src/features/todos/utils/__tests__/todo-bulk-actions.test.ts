import type { Todo } from "@repo/contracts";
import type { GridBulkActionCommand, GridRecordTarget } from "@repo/ui-kit-logic";
import { toastMessage } from "@repo/ui/components/toast";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { todo } from "../../../../../../../packages/query/test/fixtures";
import { KEPT_REASON, ONLY_SHOWN_REASON, runTodoBulkAction, TODO_BULK_ACTION, type TodoBulkCalls } from "../todo-bulk-actions";

const milk = todo(1, { title: "Buy milk" });
const oats = todo(2, { title: "Buy oats", done: true });
const call = todo(3, { title: "Call Ann", locked: true });
const SHOWN = [milk, oats, call];

/** The calls of a screen, recorded. `isRemoved` is what the question about deleting is answered with. */
function record(isRemoved = true): TodoBulkCalls & { readonly asked: (readonly Todo[])[] } {
  const asked: (readonly Todo[])[] = [];
  return {
    shown: SHOWN,
    markDone: vi.fn<TodoBulkCalls["markDone"]>(),
    setLocked: vi.fn<TodoBulkCalls["setLocked"]>(),
    askToRemove: (todos): Promise<boolean> => {
      asked.push(todos);
      return Promise.resolve(isRemoved);
    },
    asked,
  };
}

/** A command for the todos with these ids. */
function command(actionId: string, ...todos: readonly Todo[]): GridBulkActionCommand {
  return { type: "row.bulk-action", commandId: "c1", actionId, target: { kind: "rows", rowIds: todos.map(({ id }) => id) } };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a bulk action", () => {
  it("marks the open todos as done, and says which locked ones it skipped", async () => {
    const showInfo = vi.spyOn(toastMessage, "info");
    const calls = record();
    const locked = { ...milk, id: "locked", locked: true };

    const result = await runTodoBulkAction(command(TODO_BULK_ACTION.done, milk, oats), { ...calls, shown: [...SHOWN, locked] });
    expect(result).toEqual({ kind: "applied", commandId: "c1" });
    expect(calls.markDone).toHaveBeenCalledExactlyOnceWith([milk]);
    expect(showInfo).not.toHaveBeenCalled();

    await runTodoBulkAction(command(TODO_BULK_ACTION.done, milk, locked), { ...calls, shown: [...SHOWN, locked] });
    expect(showInfo).toHaveBeenCalledExactlyOnceWith({
      title: "Locked todos stay as they are",
      description: "1 locked todo is skipped. Unlock it first to include it.",
    });
  });

  it("locks the free todos and unlocks the locked ones", async () => {
    const calls = record();

    expect(await runTodoBulkAction(command(TODO_BULK_ACTION.lock, milk, call), calls)).toMatchObject({ kind: "applied" });
    expect(await runTodoBulkAction(command(TODO_BULK_ACTION.unlock, milk, call), calls)).toMatchObject({ kind: "applied" });
    expect(vi.mocked(calls.setLocked).mock.calls).toEqual([
      [[milk], true],
      [[call], false],
    ]);
  });

  it("deletes after asking, and says so when the todos were kept", async () => {
    const deleting = record(true);
    expect(await runTodoBulkAction(command(TODO_BULK_ACTION.remove, milk, call), deleting)).toEqual({
      kind: "applied",
      commandId: "c1",
    });
    expect(deleting.asked).toEqual([[milk, call]]);

    const keeping = record(false);
    expect(await runTodoBulkAction(command(TODO_BULK_ACTION.remove, milk), keeping)).toEqual({
      kind: "rejected",
      commandId: "c1",
      reason: KEPT_REASON,
      issues: [],
    });
  });

  it("does not ask when every selected todo is locked", async () => {
    const calls = record();

    expect(await runTodoBulkAction(command(TODO_BULK_ACTION.remove, call), calls)).toMatchObject({
      kind: "rejected",
      reason: "1 locked todo is skipped. Unlock it first to include it.",
    });
    expect(calls.asked).toEqual([]);
  });

  it("is refused for every todo that matches, which this page does not have", async () => {
    const calls = record();
    const target: GridRecordTarget = {
      kind: "all-matching",
      queryKey: "key",
      excludedRowIds: [],
      count: 40,
      filter: null,
      search: "",
    };

    const result = await runTodoBulkAction({ ...command(TODO_BULK_ACTION.done), target }, calls);

    expect(result).toMatchObject({ kind: "rejected", reason: ONLY_SHOWN_REASON });
    expect(calls.markDone).not.toHaveBeenCalled();
  });
});
