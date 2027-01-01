// The commands of the todos feature: the changes its screens can ask for. Each is shown at once and taken back when the
// API refuses it. The client tells the person when one fails. Once a change has settled, the todos grid reads its page
// again, also when the screen that asked for it is gone. Screens call these and never `@repo/query`. The API decides, also whether a todo is locked: what a screen
// disables is only a hint.
import type { CreateTodo, ReplaceTodo, UpdateTodo } from "@repo/contracts";
import { api, useApiClient } from "@repo/query";
import { useCallback } from "react";

import { useReloadTodoGrid } from "./todo-grid";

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
  const reload = useReloadTodoGrid();
  const { mutateAsync } = api.todos.create.useMutation({ onSettled: reload });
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
  const reload = useReloadTodoGrid();
  const { mutate, isPending } = api.todos.replace.useMutation({ onSettled: reload });
  const run = useCallback(
    ({ id, ...body }: WithId<ReplaceTodo>, onSaved: () => void): void => mutate({ params: { id }, body }, { onSuccess: onSaved }),
    [mutate],
  );

  return { run, isPending };
}

/** Changes some fields of a todo. */
export function useUpdateTodo(): TodoChangeHandle<WithId<UpdateTodo>> {
  const reload = useReloadTodoGrid();
  const { mutate } = api.todos.update.useMutation({ onSettled: reload });
  const run = useCallback(({ id, ...body }: WithId<UpdateTodo>): void => mutate({ params: { id }, body }), [mutate]);

  return { run };
}

/** Deletes a todo. */
export function useRemoveTodo(): TodoChangeHandle<{ readonly id: string }> {
  const reload = useReloadTodoGrid();
  const { mutate } = api.todos.remove.useMutation({ onSettled: reload });
  const run = useCallback(({ id }: { readonly id: string }): void => mutate({ params: { id } }), [mutate]);

  return { run };
}
