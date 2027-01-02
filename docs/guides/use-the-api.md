# Use the API in a screen

Everything goes through `api`, by resource and action. The types come from the contract, so your editor completes the
rest.

```ts
import { api } from "@repo/query";

api.todos.byId.useQuery({ params: { id } }); //          read one
api.todos.list.useInfiniteQuery(); //                    read a list that grows
api.todos.search.useQuery({ body: { text: "milk" } }); // search
api.todos.update.useMutation(); //                       change something
api.todos.changes.useSubscription({}, { onData }); //    listen
```

The input is `{ params, query, body }`: what is in the path, in the query string and in the body. You pass only the parts
that the endpoint has.

All code blocks below with a file name are from [packages/query/examples](../../packages/query/examples), where they are
type-checked and tested.

| Task                            | Go to                                                             |
| ------------------------------- | ----------------------------------------------------------------- |
| Show something                  | [Read](#read) · [Lists](#lists) · [Search](#search-and-url-state) |
| Change something                | [Change](#change) · [Show it at once](#show-a-change-at-once)     |
| Upload a file                   | [Upload](#upload)                                                 |
| Follow what others do           | [Live updates](#live-updates)                                     |
| Put data into the server's HTML | [Server rendering](#server-rendering)                             |
| Handle what goes wrong          | [Errors](#errors) · [Retries](#retries-and-idempotency)           |
| Understand mobile               | [Offline](#offline-on-mobile)                                     |
| Use the admin features          | [Admin](#admin)                                                   |
| Test a screen                   | [Testing](#testing)                                               |

## How it fits together

```mermaid
flowchart LR
  screen["Screen<br/>useTodoPage(…)"] --> feature["The feature's application/<br/>api.todos.list.useQuery()"]
  feature --> query["@repo/query<br/>cache, batches, keys"]
  query -- "browser" --> proxy["/api on the app's server"]
  query -- "server render, mobile" --> api[NestJS API]
  proxy --> api
  contract([contracts]) -.-> query
  contract -.-> proxy
  contract -.-> api
```

In an app, the calls of a feature live in its `application/` folder, and the screens call that folder: in the todos,
`application/todo-queries.ts` holds the reads and `application/todo-commands.ts` the changes. Lint refuses `@repo/query`
in a screen of the todos ([Dos and don'ts](dos-and-donts.md),
[ADR-0020](../decisions/ADR-0020-clients-hexagon.md)). The examples below call `api` in a component only to stay short.

There are two objects named `api`. They have the same endpoints and different jobs:

| You are in…                        | Use                                 | It has                                                     |
| ---------------------------------- | ----------------------------------- | ---------------------------------------------------------- |
| A component or a hook              | `import { api } from "@repo/query"` | `useQuery`, `useMutation` and the other hooks              |
| A loader, an event handler, a test | `client.api`                        | `queryOptions`, `call`, `queryKey`, `pathKey` and the like |

In a component, `useApiClient()` gives you the client. In a loader it is in the route's `context`.

## Read

```tsx title="packages/query/examples/reads.tsx"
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
```

Data is fresh for 30 seconds. Opening the screen again within that time asks for nothing. Two components that read the
same thing share one request.

Read only what you need, and the component renders less often:

```tsx title="packages/query/examples/reads.tsx"
/** Only a part of the answer. The component renders again when that part changes, not when anything else does. */
export function TodoDone({ id }: { readonly id: string }): JSX.Element {
  const { data } = api.todos.byId.useQuery({ params: { id } }, { select: (todo): boolean => todo.done });

  return <p>{data ? "Done" : "To do"}</p>;
}
```

The options are those of TanStack Query, such as `enabled`, `select` and `refetchInterval`, and three of our own:

| Option         | Default | What it does                                                                                |
| -------------- | ------- | ------------------------------------------------------------------------------------------- |
| `retry`        | `0`     | How often to try again. A number only                                                       |
| `batch`        | `true`  | `false` sends the call as a request of its own                                              |
| `keepPrevious` | `false` | Keeps the previous result on screen, with `isPlaceholderData`, while a new input is loading |

```tsx title="packages/query/examples/reads.tsx"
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
```

With `useSuspenseQuery` the data is always there, and the nearest `<Suspense>` shows the waiting. An error goes to the
nearest error boundary, so there has to be one. [api-health.tsx](../../apps/web/src/components/shared/api-health.tsx) is an example with both.

```tsx title="packages/query/examples/reads.tsx"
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
```

## Lists

There are two ways to page. Take the first unless you need a table.

|                  | `useInfiniteQuery`                 | `useQuery` with `page`                  |
| ---------------- | ---------------------------------- | --------------------------------------- |
| For              | A list that grows: a feed, a phone | A table: go to page 7, sort by a column |
| You get          | All loaded pages                   | One page and `meta.total`               |
| Others add items | Nothing is skipped or repeated     | An item can move to another page        |

Why both exist: [ADR-0008](../decisions/ADR-0008-two-kinds-of-pages.md).

```tsx title="packages/query/examples/lists.tsx"
/** A list that grows. The wrapper passes the cursor from one page to the next. */
export function GrowingTodos(): JSX.Element {
  const { data, hasNextPage, isFetchingNextPage, fetchNextPage } = api.todos.list.useInfiniteQuery(
    { query: { limit: 20 } },
    { select: joinPages },
  );

  return (
    <>
      <ul>
        {data?.map(({ id, title }): JSX.Element => (
          <li key={id}>{title}</li>
        ))}
      </ul>
      {hasNextPage ? (
        <button disabled={isFetchingNextPage} onClick={(): void => void fetchNextPage()}>
          Load more
        </button>
      ) : null}
    </>
  );
}
```

```tsx title="packages/query/examples/lists.tsx"
/** A numbered page in an order of choice. `page` is what turns on `sort`, `order` and `total`. */
export function NumberedTodos(): JSX.Element {
  const [page, setPage] = useState(1);
  const { data, isPlaceholderData } = api.todos.list.useQuery(
    { query: { page, limit: PAGE_SIZE, sort: "title", order: "asc" } },
    { keepPrevious: true }, // The page before stays on screen until this one is there.
  );
  const total = data?.meta.total ?? 0;

  return (
    <>
      <ol aria-busy={isPlaceholderData}>
        {data?.data.map(({ id, title }): JSX.Element => (
          <li key={id}>{title}</li>
        ))}
      </ol>
      <button disabled={page * PAGE_SIZE >= total} onClick={(): void => setPage(page + 1)}>
        Next
      </button>
    </>
  );
}
```

`sort` and `order` need `page`, and `page` cannot be combined with `cursor`. A page past the end gives the last page. At
most 100 items fit on a page.

## Search and URL state

`search` uses the QUERY method: it reads, and its filters are in the body. For you it is a read like any other.

When the input decides which endpoint answers, a hook per endpoint does not work, because hooks may not be called
conditionally. `useApiQuery` takes a function that returns the options instead:

```tsx title="packages/query/examples/reads.tsx"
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
```

`useApiInfiniteQuery` does the same for lists that grow.

On web, keep the filters in the address, so that a filtered list can be shared, reloaded and rendered on the server.
TanStack Router does this with a schema on the route:

```tsx
const SearchSchema = z.object({
  // A value that makes no sense is dropped, so that a mistyped address still opens the page.
  done: z.boolean().optional().catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
});

export const Route = createFileRoute("/todos")({
  validateSearch: SearchSchema,
  loaderDeps: ({ search }) => search,
  // The route turns the address into the page it asks for. `cause` is "stay" when only the filters changed.
  loader: ({ context: { client }, deps, cause }) =>
    loadTodosPage({ client, page: toPageRequest(deps), isOpening: cause !== "stay" }),
  component: Todos,
});

function Todos(): ReactElement {
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  // A new filter starts at the first page.
  const showDone = (): void => void navigate({ search: { ...filters, done: true, page: undefined } });
  …
}
```

This is shortened. The real ones are [routes/todos.tsx](../../apps/web/src/routes/todos.tsx) and
[todos-search.ts](../../apps/web/src/features/todos/models/todos-search.ts). They also handle a text such as `2024`, which the router
reads as a number, and typing, which should not add a step for the Back button with each letter.

On mobile the filters are parameters of Expo Router, checked with Zod in the same way by the route,
[app/todos/index.tsx](../../apps/mobile/src/app/todos/index.tsx), with the schema in
[todo-list-params.ts](../../apps/mobile/src/features/todos/models/todo-list-params.ts).

## Change

| Call      | Method | Send                                               |
| --------- | ------ | -------------------------------------------------- |
| `create`  | POST   | The new record. Make its ID with `createId()`      |
| `update`  | PATCH  | Only the fields that change                        |
| `replace` | PUT    | The whole record, from a form that shows all of it |
| `remove`  | DELETE | Only the ID                                        |

After any change, everything of that resource that is on screen is fetched again. You do not invalidate anything
yourself.

```tsx title="packages/query/examples/changes.tsx"
/** POST. The ID is made here, so that the todo can be shown and changed before the server has answered. */
export function AddTodo(): JSX.Element {
  const { createId } = useApiClient();
  const { mutate } = api.todos.create.useMutation();

  return <button onClick={(): void => mutate({ body: { id: createId(), title: "Buy milk" } })}>Add</button>;
}
```

```tsx title="packages/query/examples/changes.tsx"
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
```

A change that fails shows a toast. A form that shows the reason itself turns that off. The names in `fieldErrors` start
with the part of the input: `body.title`.

```tsx title="packages/query/examples/changes.tsx"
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
```

Several changes at once travel as one request. Give the person one message about all of them:

```tsx title="packages/query/examples/changes.tsx"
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
```

The options are those of TanStack Query, such as `onSuccess` and `onError`, and four of our own:

| Option       | Default | `false` (or a number) means                          |
| ------------ | ------- | ---------------------------------------------------- |
| `toast`      | `true`  | A failure is not reported. Show `error` yourself     |
| `optimistic` | `true`  | The change is shown when the server has answered     |
| `batch`      | `true`  | The change is a request of its own                   |
| `retry`      | `0`     | How often to try again after a failure that may pass |

## Show a change at once

Say once per endpoint what the change does to the cached data. From then on every screen shows it at once, and when the
server refuses it, only this change is taken back.

```ts title="packages/query/examples/optimistic-updates.ts"
import type { Page, Todo } from "@repo/contracts";
import type { ApiClient } from "@repo/query";

/**
 * Says how a change looks before the server has confirmed it. Call it once for every client, right after making it and
 * before the first render. The wrapper takes the change back when the server refuses it.
 */
export function registerTodoUpdates({ api: { todos }, registerOptimisticUpdate }: ApiClient): void {
  registerOptimisticUpdate(todos.update, (cache, { input: { params, body }, madeAt }): void => {
    /** Changes the todo, and returns every other one as it is. */
    const change = (todo: Todo): Todo => (todo.id === params.id ? { ...todo, ...body, updatedAt: madeAt } : todo);

    // `edit` runs for every cached result of the endpoint: each page of each list, whatever was asked for.
    cache.edit(todos.list, (page): Page<Todo> => ({ ...page, data: page.data.map(change) }));
    cache.edit(todos.byId, change);
  });

  registerOptimisticUpdate(todos.remove, (cache, { input: { params } }): void =>
    cache.edit(todos.list, (page): Page<Todo> => ({ ...page, data: page.data.filter(({ id }): boolean => id !== params.id) })),
  );
}
```

Call it where the client is made: `src/lib/api-client.ts` in web and admin, `src/runtime/app-client.ts` on mobile.

Rules for the function:

- **It must give the same result each time.** It runs again whenever new data arrives underneath. Use `madeAt`, not
  `Date.now()`.
- **Return the same object for what does not change.** That is how the wrapper knows that nothing happened.
- **Do not aim for perfect.** When the change is done, the server's version replaces the guess.

A record that is new needs an ID from the client, or it cannot be recognised when the server returns it. The full version,
with sorting, filters and totals, is [todo-cache.ts](../../apps/web/src/features/todos/application/todo-cache.ts).

## Upload

No screen uploads anything yet and the API stores no files. The wrapper and the API's handler are ready and tested. An
upload is described with its rules, and a wrong file is refused before it is sent:

```tsx title="packages/query/examples/upload.tsx"
import { type ContractTree, defineUpload, item } from "@repo/contracts";
import type { JSX } from "react";
import { z } from "zod";

import type { ApiHooksOf } from "../src/api-hooks.js";

// There is no upload in the contract yet, so this shows what one looks like. The API's side is in
// `apps/api/test/upload.e2e-spec.ts`.
export const people = {
  people: {
    avatar: defineUpload({
      path: "/people/:id/avatar",
      input: { params: z.strictObject({ id: z.uuid() }) },
      file: { mimeTypes: ["image/png", "image/jpeg"], maxBytes: 2_000_000 },
      output: item(z.object({ url: z.string() })),
    }),
  },
} satisfies ContractTree;

/** Stands for the `api` of `@repo/query`, which has the endpoint once it is in the contract. */
declare const api: ApiHooksOf<typeof people>;

/** Sends a picture as soon as it is chosen. One of the wrong type or size is refused before it is sent. */
export function AvatarField({ id }: { readonly id: string }): JSX.Element {
  const { mutate, isPending, error } = api.people.avatar.useMutation({ toast: false });

  return (
    <label>
      Picture
      <input
        type="file"
        accept="image/png,image/jpeg"
        disabled={isPending}
        onChange={({ target }): void => {
          const file = target.files?.item(0);
          if (file) mutate({ params: { id }, file });
        }}
      />
      {error === null ? null : <span role="alert">{Object.values(error.fieldErrors).flat().at(0) ?? error.message}</span>}
    </label>
  );
}
```

The handler receives the checked input and the file, which is held in memory:

```ts
@UploadHandler(people.avatar)
public avatar({ params }: EndpointRequestInput<typeof people.avatar>, file: UploadedFile): { url: string } {
  // file.name, file.type, file.size, file.content
}
```

An upload has no time limit, no progress, and is never kept for later on a phone. `fetch` cannot report progress.

## Live updates

The simple way fetches again what is on screen. The fast way writes the event into the cache. Start with the first.

```tsx title="packages/query/examples/live-updates.tsx"
/** The simple way: whenever something changed, fetch again what is on screen. Many events at once cost one fetch. */
export function LiveSign(): JSX.Element {
  const refresh = useRefresh([useApiClient().api.todos]);
  const { status } = api.todos.changes.useSubscription({}, { onData: refresh });

  return <p>{status === "open" ? "Live" : "Not live"}</p>;
}
```

```tsx title="packages/query/examples/live-updates.tsx"
/** The fast way: write what the event says into the cache, without a request. */
export function LiveTitles(): JSX.Element {
  const { api: calls, writeServerData } = useApiClient();
  const { data } = api.todos.list.useQuery();
  api.todos.changes.useSubscription(
    {},
    {
      onData: (change): void => {
        if (change.type !== "todo.updated.v1") return;
        const { todo } = change;
        writeServerData((cache): void =>
          cache.edit(calls.todos.list, (page): Page<Todo> => ({
            ...page,
            data: page.data.map((other): Todo => (other.id === todo.id ? todo : other)),
          })),
        );
      },
    },
  );

  return <p>{data?.data.map(({ title }): string => title).join(", ")}</p>;
}
```

Listen in one place, the screen, and not in each row: every `useSubscription` opens a connection. It closes when the
component goes away, opens again by itself, and then fetches what may have been missed.

| `status`     | Means                                                  |
| ------------ | ------------------------------------------------------ |
| `connecting` | Not open yet, or opening again                         |
| `open`       | Live                                                   |
| `paused`     | The device is offline, or the app is in the background |
| `failed`     | The server refused. It is not tried again              |
| `disabled`   | You passed `enabled: false`                            |

To add a stream: `defineStream` in the contract, and `@StreamHandler` in a controller, which returns an `Observable`. It must
stand before a route such as `/todos/:id`. The controller gets the `Observable` from a port of the application, and an
adapter behind the port holds the stream. See
[todos.controller.ts](../../apps/api/src/contexts/todos/presentation/http/todos.controller.ts), the port in
[todo-changes.ts](../../apps/api/src/contexts/todos/application/ports/todo-changes.ts), its adapter
[todo-change-stream.ts](../../apps/api/src/contexts/todos/infrastructure/todo-change-stream.ts), and
[announce-changes.ts](../../apps/api/src/contexts/todos/application/events/announce-changes.ts), which publishes each
change once it is stored.

## Server rendering

What the route's loader does decides how the page arrives:

```ts title="packages/query/examples/outside-components.ts"
/**
 * A route's loader. What it does with a query decides how the page is rendered on the server:
 * - awaited: it is in the first HTML
 * - started and not awaited: the page is sent without it, and it follows in the same response
 * - not mentioned: only the browser fetches it
 */
export async function loadTodoPage({ api, queryClient }: ApiClient, id: string): Promise<void> {
  // Not in one batch with the todo, because all answers of a batch arrive together.
  void queryClient.prefetchQuery(api.health.check.queryOptions({}, { batch: false }));
  await queryClient.prefetchQuery(api.todos.byId.queryOptions({ params: { id } }));
}
```

| In the loader         | In the component                       | The visitor sees           | For                                            |
| --------------------- | -------------------------------------- | -------------------------- | ---------------------------------------------- |
| `await prefetchQuery` | `useQuery`                             | It is in the first HTML    | What the page is about, and for search engines |
| `void prefetchQuery`  | `useSuspenseQuery` inside `<Suspense>` | The page first, then this  | What the page can do without                   |
| nothing               | `useQuery`                             | A loading state, then this | What opens later, such as a dialog             |

- Ask for exactly the same input in both places. A different input is a different cache entry, and the browser fetches
  again.
- For a list that grows, use `prefetchInfiniteQuery` with `infiniteQueryOptions`.
- `prefetchQuery` never throws. A failure is shown by the component.
- The client is made per request in [router.tsx](../../apps/web/src/router.tsx). A client in a module would show one visitor's
  data to another.

## Errors

Every call fails with a `RequestError`.

| Field         | Holds                                                  |
| ------------- | ------------------------------------------------------ |
| `message`     | A sentence you can show                                |
| `code`        | Why the API refused, such as `NOT_FOUND` or `CONFLICT` |
| `reason`      | What happened to the call, see below                   |
| `status`      | The HTTP status, or 0 when there was no answer         |
| `fieldErrors` | Messages by field, such as `body.title`                |
| `requestId`   | Finds the request in the API's log                     |
| `refusal`     | Why a change was refused, as a code, or `null`         |

`refusal` lets a screen say the reason in its reader's language. `unreadable-match` names the `field` whose filter
the API cannot read; `row-gone` says the row is no longer there. The data grid says both in the language on screen, and
shows `message` for any other refusal.

| `reason`      | Means                                                       |
| ------------- | ----------------------------------------------------------- |
| `rejected`    | The server answered with an error                           |
| `undelivered` | No answer. It may or may not have been done                 |
| `offline`     | Not sent, because the device is offline                     |
| `invalid`     | Not sent, because the input breaks the contract             |
| `unreadable`  | The answer does not match the contract. The versions differ |
| `cancelled`   | Nobody waits for it any more                                |

```ts title="packages/query/examples/outside-components.ts"
/** Reads without the cache, and tells "it does not exist" from every other failure. */
export async function findTodo({ api }: ApiClient, id: string): Promise<Todo | undefined> {
  try {
    return await api.todos.byId.call({ params: { id } });
  } catch (error) {
    if (error instanceof RequestError && error.code === "NOT_FOUND") return undefined;
    throw error;
  }
}

/** What to tell a person. `reason` says what happened, `code` says why the API refused. */
export function explain({ reason, code, message, requestId }: RequestError): string {
  if (reason === "offline") return "You are offline. Try again when you are connected.";
  if (code === "INTERNAL_ERROR") return `Something went wrong. Mention ${requestId} when you report it.`;
  return message;
}
```

In the API, throw an `ApiException` with a code from the contract. Anything else that is thrown is logged, and the caller
only sees "Something went wrong" and the request ID.

```ts
throw new ApiException("CONFLICT", "This todo is locked, so it cannot be changed or deleted");
```

On the wire an answer is one of these. You see them in the network tab, never in code:

```json
{ "success": true, "data": [], "meta": { "nextCursor": null, "limit": 20 } }
{ "success": false, "error": { "code": "NOT_FOUND", "message": "…", "fieldErrors": {}, "requestId": "…" } }
```

## Retries and idempotency

Nothing is tried again unless you ask with `retry`, and never after a 4xx. On a phone, a change that waits is the
exception, see [below](#offline-on-mobile).

POST, PATCH and DELETE carry an `Idempotency-Key` that stays the same for all attempts of one change. If the first attempt
did arrive, the API repeats its answer instead of doing it twice. You do nothing for it. With `call()`, each call is a new
change with a new key, unless you pass `idempotencyKey` yourself.

The API remembers a key for 24 hours, in memory ([ADR-0009](../decisions/ADR-0009-idempotency-keys.md)).

## Batching

Calls of the same moment travel as one `POST /batch`, at most ten, reads and changes apart. In the network tab you see
that one request. Pass `batch: false` for a call that is slow, so that the others do not wait for it.

Admin calls, uploads, streams and the changes of a phone always go alone.

## Offline, on mobile

A screen uses the same hooks. What it can add is a sign, and care when data is cleared:

```tsx title="packages/query/examples/offline.tsx"
/** Says that changes are waiting. A screen needs nothing else for them: `useMutation` is the same as online. */
export function OfflineSign(): JSX.Element | null {
  const isOnline = useOnline();
  const waiting = useWaitingChanges();
  if (isOnline) return null;

  return <p role="status">Offline. {waiting} waiting to be sent.</p>;
}

/** Signs out. Clearing also forgets changes that were not sent, so ask first when there are any. */
export function ClearData({
  client,
  confirm,
}: {
  readonly client: OfflineClient;
  readonly confirm: (text: string) => boolean;
}): JSX.Element {
  const waiting = useWaitingChanges();
  const clear = (): void => {
    if (waiting === 0 || confirm(`${waiting} changes were not sent. Delete them?`)) void client.clear();
  };

  return <button onClick={clear}>Clear local data</button>;
}
```

| What                     | How long, how many                                        |
| ------------------------ | --------------------------------------------------------- |
| Results that were loaded | 14 days, the 50 newest. Gone after an app update          |
| Changes that wait        | Until they are sent. They survive a restart and an update |

When the connection is back, changes are sent one at a time, in the order they were made.

| The server answers…            | Then                                                       |
| ------------------------------ | ---------------------------------------------------------- |
| Yes                            | The next one goes                                          |
| No (a 4xx, or a 500)           | It is taken back, a toast says so, and the next one goes   |
| Nothing, or 429, 502, 503, 504 | It waits and is tried again. The later ones wait behind it |

The last write wins: a change made offline overwrites what others did in the meantime. After more than 24 hours a change
whose answer was lost can be done twice, because the API has forgotten its key.

An endpoint with `queueable: false` fails at once while offline. In a browser every change does.

## The `/api` proxy

In a browser, calls go to `/api` on the app's own server, which passes them on. You notice it only when you add
something:

- A new endpoint in the contract passes by itself.
- A header does not. Only `accept`, `accept-language`, `content-type`, `content-length` and `idempotency-key` pass.
- A change that a browser sends from another site is refused.
- `authenticate` in [routes/api/$.ts](../../apps/admin/src/routes/api/$.ts) adds headers that the browser must not know. The
  session will be read there.

Why it exists: [ADR-0005](../decisions/ADR-0005-api-proxy.md).

## Admin

The admin endpoints have their own constant. Only the admin app imports it.

```tsx title="packages/query/examples/admin.tsx"
/** The admin calls have a constant of their own, which web and mobile never import. */
export function LockButton({ id, isLocked }: { readonly id: string; readonly isLocked: boolean }): JSX.Element {
  const lock = adminApi.lock.useMutation();
  const unlock = adminApi.unlock.useMutation();

  return (
    <button onClick={(): void => (isLocked ? unlock : lock).mutate({ params: { id } })}>{isLocked ? "Unlock" : "Lock"}</button>
  );
}

/** The overview refreshes by itself after any change to a todo, because the two resources are linked. */
export function LockedCount(): JSX.Element {
  const { data } = adminApi.overview.useQuery();

  return <p>{data?.locked ?? 0} locked</p>;
}
```

A locked todo cannot be changed or deleted by anyone, administrators included, until it is unlocked. The API answers 409.

The endpoints are under `/admin` and need `ADMIN_API_KEY`. The admin app's server adds it, in `/api` and while rendering.
**The key does not protect the admin site**: whoever can open the site can use all of it
([ADR-0017](../decisions/ADR-0017-admin-key-until-sign-in.md)).

To add one: describe it in `packages/contracts/src/admin.ts` with PUT or DELETE, add its two lines in
`packages/query/src/admin`, and put `@UseGuards(AdminGuard)` on the controller.

## Helpers

| Helper                               | For                                                                         |
| ------------------------------------ | --------------------------------------------------------------------------- |
| `joinPages`                          | `select: joinPages` gives all items of a growing list as one array          |
| `useApiQuery`, `useApiInfiniteQuery` | The input decides which endpoint answers                                    |
| `useCached`                          | Follow something that is in the cache, without fetching                     |
| `useRefresh`                         | Fetch again after a live event, once for many events                        |
| `useTask`                            | Work of several calls behind one button, such as an export                  |
| `collectFailures`                    | One message about several changes                                           |
| `client.cachedOutputs(calls)`        | Every cached result of an endpoint                                          |
| `client.writeServerData(edit)`       | Write what the server has said into the cache. Pending changes stay visible |
| `client.clear()`                     | Forget everything, for signing out                                          |

```tsx title="packages/query/examples/helpers.tsx"
/** How many todos are loaded, without fetching any. It must return a value that stays the same, so not a new array. */
export function LoadedCount(): JSX.Element {
  const count = useCached(({ cachedOutputs, api: { todos } }): number =>
    cachedOutputs(todos.list).reduce((sum, { data }): number => sum + data.length, 0),
  );

  return <p>{count} loaded</p>;
}

/** Work that is not one call: here, one that reads every page. */
export function CountAll(): JSX.Element {
  const { api: calls } = useApiClient();
  const [result, setResult] = useState("");
  const { start, isPending } = useTask({
    run: async (): Promise<number> => {
      let count = 0;
      let cursor: string | undefined;
      do {
        const { data, meta } = await calls.todos.list.call({ query: { limit: 100, cursor } });
        count += data.length;
        cursor = meta.nextCursor ?? undefined;
      } while (cursor !== undefined);
      return count;
    },
    onSuccess: (count): void => setResult(`${count} in total`),
    onError: ({ message }): void => setResult(message),
  });

  return (
    <button disabled={isPending} onClick={start}>
      {result || "Count"}
    </button>
  );
}
```

## Testing

The fakes in [packages/query/test](../../packages/query/test) stand behind `fetch`, so the whole client runs in your test.

| Fake                       | Use it when                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------- |
| `FakeApi(handler)`         | You decide each answer. `success(endpoint, value)`, `failure(code)` and `hold()` build them |
| `FakeTodoApi(seed)`        | You need todos that behave as in the API, with a live stream: `server.announce(change)`     |
| `StubApi.start(seed)`      | A built app has to call a real server                                                       |
| `FakeStorage`, `FakeState` | You test being offline: `connectivity.set(false)`                                           |

```tsx
const server = new FakeTodoApi([todo(1), todo(2)]);
const client = createApiClient({ ...clientConfig(server), onChangeFailed: ({ error }) => messages.push(error.message) });
render(
  <ApiProvider client={client}>
    <TodoTitle id={uuid(1)} />
  </ApiProvider>,
);

expect(await screen.findByRole("heading", { name: "Todo 1" })).toBeDefined();
expect(server.log).toEqual([`GET /todos/${uuid(1)}`]); // what was sent
```

`server.reachable = false` cuts the connection. `server.requests` has what went over the wire, where a batch counts once,
and `server.calls` has the single calls.

More: [examples.test.tsx](../../packages/query/examples/__tests__/examples.test.tsx) for a screen,
[load-todos-page.test.ts](../../apps/web/src/features/todos/application/__tests__/load-todos-page.test.ts) for a loader,
[fake-phone.ts](../../apps/mobile/test/fake-phone.ts) for mobile, and
[test-app.ts](../../apps/api/test/support/test-app.ts) for the API over HTTP.
