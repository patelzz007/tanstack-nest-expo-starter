// The commands of the todos feature: the changes its screens can ask for. Each is shown at once, waits while the phone
// is offline, and is taken back when the API refuses it. Screens call these and never `@repo/query`. The API decides,
// also whether a todo is locked: what a screen disables is only a hint.
import type { CreateTodo, ReplaceTodo, UpdateTodo } from "@repo/contracts";
import { api, useApiClient } from "@repo/query";
import { useCallback } from "react";

/** A change to the todos, ready to use from a screen. */
export interface TodoChangeHandle<TInput> {
  /**
   * Makes the change. It is shown at once and never throws; a failure is reported, and what was shown is taken back. The
   * function stays the same between renders.
   */
  readonly run: (input: TInput) => void;
}

/** A change to one todo that is there already. */
export type WithId<TBody> = TBody & { readonly id: string };

/** Adds a todo. */
export function useCreateTodo(): TodoChangeHandle<Pick<CreateTodo, "title">> {
  const { createId } = useApiClient();
  const { mutate } = api.todos.create.useMutation();
  const run = useCallback(
    // The ID is made here, so that the todo can be changed before the server has seen it.
    ({ title }: Pick<CreateTodo, "title">): void => mutate({ body: { id: createId(), title } }),
    [createId, mutate],
  );

  return { run };
}

/** Replaces everything about a todo that can be changed, as a form that shows the whole todo does. */
export function useReplaceTodo(): TodoChangeHandle<WithId<ReplaceTodo>> {
  const { mutate } = api.todos.replace.useMutation();
  const run = useCallback(({ id, ...body }: WithId<ReplaceTodo>): void => mutate({ params: { id }, body }), [mutate]);

  return { run };
}

/** Changes some fields of a todo. */
export function useUpdateTodo(): TodoChangeHandle<WithId<UpdateTodo>> {
  const { mutate } = api.todos.update.useMutation();
  const run = useCallback(({ id, ...body }: WithId<UpdateTodo>): void => mutate({ params: { id }, body }), [mutate]);

  return { run };
}

/** Deletes a todo. */
export function useRemoveTodo(): TodoChangeHandle<{ readonly id: string }> {
  const { mutate } = api.todos.remove.useMutation();
  const run = useCallback(({ id }: { readonly id: string }): void => mutate({ params: { id } }), [mutate]);

  return { run };
}
