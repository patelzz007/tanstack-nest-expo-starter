import type { Todo } from "@repo/contracts";
import { api, collectFailures, useApiClient } from "@repo/query";
import { type JSX, useState } from "react";

/** POST. The ID is made here, so that the todo can be shown and changed before the server has answered. */
export function AddTodo(): JSX.Element {
  const { createId } = useApiClient();
  const { mutate } = api.todos.create.useMutation();

  return <button onClick={(): void => mutate({ body: { id: createId(), title: "Buy milk" } })}>Add</button>;
}

/** PATCH: only what changed. DELETE: only the ID. Neither waits, because the change is shown at once. */
export function TodoRow({ todo: { id, title, done } }: { readonly todo: Todo }): JSX.Element {
  const update = api.todos.update.useMutation();
  const remove = api.todos.remove.useMutation();

  return (
    <li>
      <label>
        <input
          type="checkbox"
          checked={done}
          onChange={({ target }): void => update.mutate({ params: { id }, body: { done: target.checked } })}
        />
        {title}
      </label>
      <button onClick={(): void => remove.mutate({ params: { id } })}>Delete {title}</button>
    </li>
  );
}

/** PUT: the whole todo, from a form that shows all of it. The form shows the failure itself, so there is no toast. */
export function EditTodo({ todo, onSaved }: { readonly todo: Todo; readonly onSaved: () => void }): JSX.Element {
  const [title, setTitle] = useState(todo.title);
  const { mutate, error, isPending } = api.todos.replace.useMutation({ toast: false, optimistic: false });
  const save = (): void =>
    mutate({ params: { id: todo.id }, body: { title, done: todo.done } }, { onSuccess: (): void => onSaved() });

  return (
    <form
      onSubmit={(event): void => {
        event.preventDefault();
        save();
      }}
    >
      <input aria-label="Title" value={title} onChange={({ target }): void => setTitle(target.value)} />
      {error === null ? null : <p role="alert">{error.fieldErrors["body.title"]?.at(0) ?? error.message}</p>}
      <button disabled={isPending}>Save</button>
    </form>
  );
}

/** Several changes with one message about all of them, instead of a toast for each. They travel as one request. */
export function FinishAll({ todos }: { readonly todos: readonly Todo[] }): JSX.Element {
  const { mutateAsync } = api.todos.update.useMutation({ toast: false });
  const [message, setMessage] = useState("");
  const finish = async (): Promise<void> => {
    const failures = await collectFailures(
      todos.map(({ id }): Promise<Todo> => mutateAsync({ params: { id }, body: { done: true } })),
    );
    setMessage(failures.length === 0 ? "All done" : `${failures.length} of ${todos.length} were not saved`);
  };

  return (
    <>
      <button onClick={(): void => void finish()}>Finish all</button>
      <p role="status">{message}</p>
    </>
  );
}
