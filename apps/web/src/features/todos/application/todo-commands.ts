// The commands of the todos feature: the changes its screens can ask for. Each is shown at once and taken back when the
// API refuses it. The client tells the person when one change fails; for changes made together, the screen passes in how
// to tell them once. Screens call these and never `@repo/query`. The API decides, also whether a todo is locked: what a
// screen disables is only a hint.
import type { CreateTodo, RemovedTodo, ReplaceTodo, Todo, UpdateTodo } from "@repo/contracts";
import { api, useApiClient } from "@repo/query";
import { useCallback } from "react";

import { type ReportFailedChanges, reportTogether } from "./report-failures";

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
  const { createId } = useApiClient();
  const { mutateAsync } = api.todos.create.useMutation();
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
  const { mutate, isPending } = api.todos.replace.useMutation();
  const run = useCallback(
    ({ id, ...body }: WithId<ReplaceTodo>, onSaved: () => void): void => mutate({ params: { id }, body }, { onSuccess: onSaved }),
    [mutate],
  );

  return { run, isPending };
}

/** Changes some fields of a todo. */
export function useUpdateTodo(): TodoChangeHandle<WithId<UpdateTodo>> {
  const { mutate } = api.todos.update.useMutation();
  const run = useCallback(({ id, ...body }: WithId<UpdateTodo>): void => mutate({ params: { id }, body }), [mutate]);

  return { run };
}

/** Changes some fields of several todos, and tells `report` once what failed. */
export function useUpdateTodos(report: ReportFailedChanges): TodoChangeHandle<readonly WithId<UpdateTodo>[]> {
  const { mutateAsync } = api.todos.update.useMutation({ toast: false });
  const run = useCallback(
    (todos: readonly WithId<UpdateTodo>[]): void =>
      void reportTogether(
        todos.map(({ id, ...body }): Promise<Todo> => mutateAsync({ params: { id }, body })),
        report,
      ),
    [mutateAsync, report],
  );

  return { run };
}

/** Deletes a todo. */
export function useRemoveTodo(): TodoChangeHandle<{ readonly id: string }> {
  const { mutate } = api.todos.remove.useMutation();
  const run = useCallback(({ id }: { readonly id: string }): void => mutate({ params: { id } }), [mutate]);

  return { run };
}

/** Deletes several todos, and tells `report` once what failed. */
export function useRemoveTodos(report: ReportFailedChanges): TodoChangeHandle<readonly { readonly id: string }[]> {
  const { mutateAsync } = api.todos.remove.useMutation({ toast: false });
  const run = useCallback(
    (todos: readonly { readonly id: string }[]): void =>
      void reportTogether(
        todos.map(({ id }): Promise<RemovedTodo> => mutateAsync({ params: { id } })),
        report,
      ),
    [mutateAsync, report],
  );

  return { run };
}
