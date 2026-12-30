import type { CreateTodo, RemovedTodo, ReplaceTodo, Todo, UpdateTodo } from "@repo/contracts";
import { useApi, useApiClient } from "@repo/query";
import { useMutation } from "@tanstack/react-query";
import { useCallback } from "react";

import { reportTogether } from "../report-failures";

/** A change to the todos, ready to use from a screen. */
export interface TodoChangeHandle<TInput> {
  /**
   * Makes the change. It is shown at once and never throws; a failure is reported, and what was shown is taken back. The
   * function stays the same between renders.
   */
  readonly run: (input: TInput) => void;
}

export interface CreateTodoHandle {
  /** As in `TodoChangeHandle`. It calls `onRefused` when this todo was not added, also after others were. */
  readonly run: (input: Pick<CreateTodo, "title">, onRefused: () => void) => void;
}

export interface ReplaceTodoHandle {
  /** As in `TodoChangeHandle`. It calls `onSaved` once the server has the todo, if the screen is still there. */
  readonly run: (input: WithId<ReplaceTodo>, onSaved: () => void) => void;
  readonly isPending: boolean;
}

/** A change to one todo that is there already. */
export type WithId<TBody> = TBody & { readonly id: string };

/** Adds a todo. */
export function useCreateTodo(): CreateTodoHandle {
  const { api, createId } = useApiClient();
  const { mutateAsync } = useMutation(api.todos.create.mutationOptions());
  const run = useCallback(
    // The ID is made here, so that the todo can be changed before the server has seen it.
    ({ title }: Pick<CreateTodo, "title">, onRefused: () => void): void => {
      // The callbacks of `mutate` are only called for the last todo when several are on their way.
      mutateAsync({ body: { id: createId(), title } }).catch(onRefused);
    },
    [createId, mutateAsync],
  );

  return { run };
}

/** Replaces everything about a todo that can be changed, as a form that shows the whole todo does. */
export function useReplaceTodo(): ReplaceTodoHandle {
  const { mutate, isPending } = useMutation(useApi().todos.replace.mutationOptions());
  const run = useCallback(
    ({ id, ...body }: WithId<ReplaceTodo>, onSaved: () => void): void => mutate({ params: { id }, body }, { onSuccess: onSaved }),
    [mutate],
  );

  return { run, isPending };
}

/** Changes some fields of a todo. */
export function useUpdateTodo(): TodoChangeHandle<WithId<UpdateTodo>> {
  const { mutate } = useMutation(useApi().todos.update.mutationOptions());
  const run = useCallback(({ id, ...body }: WithId<UpdateTodo>): void => mutate({ params: { id }, body }), [mutate]);

  return { run };
}

/** Changes some fields of several todos, and reports in one message what failed. */
export function useUpdateTodos(): TodoChangeHandle<readonly WithId<UpdateTodo>[]> {
  const { mutateAsync } = useMutation(useApi().todos.update.mutationOptions({ toast: false }));
  const run = useCallback(
    (todos: readonly WithId<UpdateTodo>[]): void =>
      void reportTogether(todos.map(({ id, ...body }): Promise<Todo> => mutateAsync({ params: { id }, body }))),
    [mutateAsync],
  );

  return { run };
}

/** Deletes a todo. */
export function useRemoveTodo(): TodoChangeHandle<{ readonly id: string }> {
  const { mutate } = useMutation(useApi().todos.remove.mutationOptions());
  const run = useCallback(({ id }: { readonly id: string }): void => mutate({ params: { id } }), [mutate]);

  return { run };
}

/** Deletes several todos, and reports in one message what failed. */
export function useRemoveTodos(): TodoChangeHandle<readonly { readonly id: string }[]> {
  const { mutateAsync } = useMutation(useApi().todos.remove.mutationOptions({ toast: false }));
  const run = useCallback(
    (todos: readonly { readonly id: string }[]): void =>
      void reportTogether(todos.map(({ id }): Promise<RemovedTodo> => mutateAsync({ params: { id } }))),
    [mutateAsync],
  );

  return { run };
}
