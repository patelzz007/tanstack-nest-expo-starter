// The admin commands of the todos feature: lock, unlock, restore, purge and reset. Screens call these and never
// `@repo/query`. The API decides; what a screen shows before it has answered is a guess.
import type { Todo } from "@repo/contracts";
import type { TodosReset } from "@repo/contracts/admin";
import { adminApi } from "@repo/query/admin";
import { useCallback } from "react";

import { type ReportFailedChanges, reportTogether } from "./report-failures";
import type { TodoChangeHandle } from "./todo-commands";

/** Which todo to act on. */
interface TodoReference {
  readonly id: string;
}

/** Whether a todo should be locked. */
export interface LockChange extends TodoReference {
  readonly locked: boolean;
}

/** Locks a todo, so that nobody can change or delete it, or unlocks it again. */
export function useLockTodo(): TodoChangeHandle<LockChange> {
  const { mutate: lock } = adminApi.lock.useMutation();
  const { mutate: unlock } = adminApi.unlock.useMutation();
  const run = useCallback(({ id, locked }: LockChange): void => (locked ? lock : unlock)({ params: { id } }), [lock, unlock]);

  return { run };
}

/** Locks or unlocks several todos, and tells `report` once what failed. */
export function useLockTodos(report: ReportFailedChanges): TodoChangeHandle<readonly LockChange[]> {
  const { mutateAsync: lock } = adminApi.lock.useMutation({ toast: false });
  const { mutateAsync: unlock } = adminApi.unlock.useMutation({ toast: false });
  const run = useCallback(
    (todos: readonly LockChange[]): void =>
      void reportTogether(
        todos.map(({ id, locked }): Promise<Todo> => (locked ? lock : unlock)({ params: { id } })),
        report,
      ),
    [lock, report, unlock],
  );

  return { run };
}

/** Puts a deleted todo back in the list. */
export function useRestoreTodo(): TodoChangeHandle<TodoReference> {
  const { mutate } = adminApi.restore.useMutation();
  const run = useCallback(({ id }: TodoReference): void => mutate({ params: { id } }), [mutate]);

  return { run };
}

/** Deletes a todo in the trash for good. */
export function usePurgeTodo(): TodoChangeHandle<TodoReference> {
  const { mutate } = adminApi.purge.useMutation();
  const run = useCallback(({ id }: TodoReference): void => mutate({ params: { id } }), [mutate]);

  return { run };
}

/** A reset, which is not shown before the server has done it. */
export interface ResetTodosHandle {
  /** Puts the starting data back, and tells `onDone` what there is then. It never throws; a failure is reported. */
  readonly run: (onDone: (result: TodosReset) => void) => void;
  readonly isPending: boolean;
}

/** Puts the starting data back and empties the trash. */
export function useResetTodos(): ResetTodosHandle {
  const { mutate, isPending } = adminApi.reset.useMutation();
  const run = useCallback((onDone: (result: TodosReset) => void): void => mutate({}, { onSuccess: onDone }), [mutate]);

  return { run, isPending };
}
