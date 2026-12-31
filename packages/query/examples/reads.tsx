import { api, useApiQuery } from "@repo/query";
import { type JSX, Suspense } from "react";

/** One todo, with its three states: loading, failed with a way to try again, and there. */
export function TodoTitle({ id }: { readonly id: string }): JSX.Element {
  const { data, error, refetch } = api.todos.byId.useQuery({ params: { id } });

  if (data !== undefined) return <h1>{data.title}</h1>;
  if (error === null) return <p>Loading…</p>;
  return (
    <p role="alert">
      {error.message} <button onClick={(): void => void refetch()}>Try again</button>
    </p>
  );
}

/** Only a part of the answer. The component renders again when that part changes, not when anything else does. */
export function TodoDone({ id }: { readonly id: string }): JSX.Element {
  const { data } = api.todos.byId.useQuery({ params: { id } }, { select: (todo): boolean => todo.done });

  return <p>{data ? "Done" : "To do"}</p>;
}

/** The options that a read takes besides those of TanStack Query. */
export function ApiStatus(): JSX.Element {
  const { data } = api.health.check.useQuery(
    {},
    {
      retry: 2, // Nothing is tried again unless you ask, and never after a 4xx.
      batch: false, // Its own request, so that it cannot hold up others of the same moment.
      refetchInterval: 60_000,
    },
  );

  return <p>API: {data?.status ?? "checking"}</p>;
}

/** Waits for the data in the nearest `<Suspense>`, so `data` is always there. */
function Title({ id }: { readonly id: string }): JSX.Element {
  const { data } = api.todos.byId.useSuspenseQuery({ params: { id } });

  return <h1>{data.title}</h1>;
}

/** Shows the rest of the page while one part is still loading. An error goes to the nearest error boundary. */
export function TodoPanel({ id }: { readonly id: string }): JSX.Element {
  return (
    <Suspense fallback="Loading…">
      <Title id={id} />
    </Suspense>
  );
}

/** Reads the list, or searches it once there is a text. Both endpoints answer with a page of todos. */
export function SearchedTodos({ text }: { readonly text: string }): JSX.Element {
  const { data, isPlaceholderData } = useApiQuery(({ todos }) =>
    text === ""
      ? todos.list.queryOptions({}, { keepPrevious: true })
      : todos.search.queryOptions({ body: { text } }, { keepPrevious: true }),
  );

  return (
    <ul aria-busy={isPlaceholderData}>
      {data?.data.map(({ id, title }): JSX.Element => (
        <li key={id}>{title}</li>
      ))}
    </ul>
  );
}
