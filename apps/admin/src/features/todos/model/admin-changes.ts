import type { Todo } from "@repo/contracts";
import type { TodosReset } from "@repo/contracts/admin";
import { useAdminApi } from "@repo/query/admin";
import { useMutation } from "@tanstack/react-query";
import { useCallback } from "react";

import { reportTogether } from "../report-failures";
import type { TodoChangeHandle } from "./todo-changes";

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
  const adminApi = useAdminApi();
  const { mutate: lock } = useMutation(adminApi.lock.mutationOptions());
  const { mutate: unlock } = useMutation(adminApi.unlock.mutationOptions());
  const run = useCallback(({ id, locked }: LockChange): void => (locked ? lock : unlock)({ params: { id } }), [lock, unlock]);

  return { run };
}

/** Locks or unlocks several todos, and reports in one message what failed. */
export function useLockTodos(): TodoChangeHandle<readonly LockChange[]> {
  const adminApi = useAdminApi();
  const { mutateAsync: lock } = useMutation(adminApi.lock.mutationOptions({ toast: false }));
  const { mutateAsync: unlock } = useMutation(adminApi.unlock.mutationOptions({ toast: false }));
  const run = useCallback(
    (todos: readonly LockChange[]): void =>
      void reportTogether(todos.map(({ id, locked }): Promise<Todo> => (locked ? lock : unlock)({ params: { id } }))),
    [lock, unlock],
  );

  return { run };
}

/** Puts a deleted todo back in the list. */
export function useRestoreTodo(): TodoChangeHandle<TodoReference> {
  const { mutate } = useMutation(useAdminApi().restore.mutationOptions());
  const run = useCallback(({ id }: TodoReference): void => mutate({ params: { id } }), [mutate]);

  return { run };
}

/** Deletes a todo in the trash for good. */
export function usePurgeTodo(): TodoChangeHandle<TodoReference> {
  const { mutate } = useMutation(useAdminApi().purge.mutationOptions());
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
  const { mutate, isPending } = useMutation(useAdminApi().reset.mutationOptions());
  const run = useCallback((onDone: (result: TodosReset) => void): void => mutate({}, { onSuccess: onDone }), [mutate]);

  return { run, isPending };
}
