# Add a resource, from the contract to the screens

This guide adds **notes**: a list that people can add to and delete from. It goes through every layer once, in the order
that keeps the compiler on your side. Copy the blocks as they are; they work together.

| Step | Where                | What you get                                              |
| ---- | -------------------- | --------------------------------------------------------- |
| 1    | `packages/contracts` | The method, path, input and output, once for everyone     |
| 2    | `apps/api`           | A handler that does not compile if it breaks the contract |
| 3    | `apps/api/test`      | Proof over real HTTP                                      |
| 4    | `packages/query`     | `api.notes.list.useQuery()` and the rest                  |
| 5    | each app             | Changes that show before the server has answered          |
| 6    | `apps/web`           | A page whose notes are in the server's HTML               |
| 7    | `apps/mobile`        | A screen that works offline                               |
| 8    | `apps/web/test`      | A test of the page without a server                       |

Run `pnpm dev` while you work. It rebuilds `packages/contracts` when you save, which the apps need because they use its
build.

## 1. The contract

`queueable: true` means that a phone may keep the change until it is online. Say `false` for anything that must happen
now, such as a password.

```ts title="packages/contracts/src/notes.ts"
import { z } from "zod";

import { EpochMsSchema } from "./todos.js";

const MAX_NOTE_LENGTH = 500;

/** In small letters, so that one ID cannot name two notes. */
export const NoteIdSchema = z.uuid().toLowerCase();

export const NoteSchema = z.object({
  id: NoteIdSchema,
  text: z.string().min(1).max(MAX_NOTE_LENGTH),
  createdAt: EpochMsSchema,
});
export type Note = z.infer<typeof NoteSchema>;

/** A new note. The client may choose the ID, so that a note made offline can be deleted before the API has seen it. */
export const CreateNoteSchema = z.strictObject({
  id: NoteIdSchema.optional(),
  text: z.string().trim().min(1, { error: "Write something" }).max(MAX_NOTE_LENGTH),
});
export type CreateNote = z.infer<typeof CreateNoteSchema>;

export const NoteParamsSchema = z.strictObject({ id: NoteIdSchema });

export const RemovedNoteSchema = NoteSchema.pick({ id: true });
export type RemovedNote = z.infer<typeof RemovedNoteSchema>;
```

Export it from `packages/contracts/src/index.ts`:

```ts
export * from "./notes.js";
```

Then add the endpoints to `packages/contracts/src/contract.ts`, beside `todos`. `PageQuerySchema` comes from
`./pagination.js` and gives the list `cursor` and `limit`. `prefault({})` lets a caller leave the query out.

```ts
notes: {
  list: defineHttp({
    method: "GET",
    path: "/notes",
    input: { query: PageQuerySchema.prefault({}) },
    output: page(NoteSchema),
    queueable: false,
  }),
  create: defineHttp({
    method: "POST",
    path: "/notes",
    input: { body: CreateNoteSchema },
    output: item(NoteSchema),
    queueable: true,
  }),
  remove: defineHttp({
    method: "DELETE",
    path: "/notes/:id",
    input: { params: NoteParamsSchema },
    output: item(RemovedNoteSchema),
    queueable: true,
  }),
},
```

`packages/query` now fails to compile, because its `createApi` has no `notes`. That is intended: an endpoint cannot be
forgotten there.

The `/api` proxy of web and admin, the batch endpoint and Swagger read the contract, so they need nothing.

## 2. The API

The service knows nothing about HTTP. It throws an `ApiException` with a code from the contract, and the platform turns
that into the right status and envelope.

```ts title="apps/api/src/contexts/notes/notes.service.ts"
import { randomUUID } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";
import {
  type CreateNote,
  EpochMsSchema,
  type Note,
  NoteIdSchema,
  type Page,
  type PageQuery,
  type RemovedNote,
} from "@repo/contracts";
import { z } from "zod";

import { Clock } from "../../platform/clock.js";
import { ApiException } from "../../platform/errors/api-exception.js";
import { decodeCursor, pageOf } from "../../platform/pagination/cursor.js";

/** Where a page ended: the last note that was on it. */
const PositionSchema = z.object({ createdAt: EpochMsSchema, id: NoteIdSchema });
type Position = z.infer<typeof PositionSchema>;

/** Orders notes: the newest first, and by ID when two were made in the same millisecond. */
function compare(left: Position, right: Position): number {
  return right.createdAt - left.createdAt || left.id.localeCompare(right.id);
}

/** The notes, in memory until there is a database. */
@Injectable()
export class NotesService {
  private readonly notes = new Map<string, Note>();

  public constructor(@Inject(Clock) private readonly clock: Clock) {}

  /** One page of the notes, the newest first. */
  public list({ cursor, limit }: PageQuery): Page<Note> {
    const sorted = [...this.notes.values()].toSorted(compare);
    const start = cursor === undefined ? undefined : decodeCursor(PositionSchema, cursor);
    const left = start === undefined ? sorted : sorted.filter((note): boolean => compare(start, note) < 0);

    return pageOf(left, limit, ({ createdAt, id }): Position => ({ createdAt, id }));
  }

  /** Adds a note, under the caller's ID if it chose one. */
  public create({ id = randomUUID(), text }: CreateNote): Note {
    if (this.notes.has(id)) throw new ApiException("CONFLICT", "A note with this ID already exists");

    const note: Note = { id, text, createdAt: this.clock.now() };
    this.notes.set(id, note);

    return note;
  }

  /** Deletes a note. */
  public remove(id: string): RemovedNote {
    if (!this.notes.delete(id)) throw new ApiException("NOT_FOUND", "This note does not exist");

    return { id };
  }
}
```

The controller has no paths and no validation, because both are in the contract. Two things are easy to miss:

- `@Controller()` stays empty. The contract holds the whole path.
- Every constructor parameter needs `@Inject(...)`. The API is built without decorator metadata, so NestJS cannot read
  the types.

```ts title="apps/api/src/contexts/notes/notes.controller.ts"
import { Controller, Inject } from "@nestjs/common";
import { contract, type EndpointRequestInput, type Note, type Page, type RemovedNote } from "@repo/contracts";

import { HttpHandler } from "../../platform/contract/http-handler.decorator.js";
import { NotesService } from "./notes.service.js";

const { notes } = contract;
type Notes = typeof notes;

/** The note endpoints of the contract. */
@Controller()
export class NotesController {
  public constructor(@Inject(NotesService) private readonly service: NotesService) {}

  /** One page of the notes. */
  @HttpHandler(notes.list)
  public list({ query }: EndpointRequestInput<Notes["list"]>): Page<Note> {
    return this.service.list(query);
  }

  /** Adds a note. */
  @HttpHandler(notes.create)
  public create({ body }: EndpointRequestInput<Notes["create"]>): Note {
    return this.service.create(body);
  }

  /** Deletes a note. */
  @HttpHandler(notes.remove)
  public remove({ params }: EndpointRequestInput<Notes["remove"]>): RemovedNote {
    return this.service.remove(params.id);
  }
}
```

```ts title="apps/api/src/contexts/notes/notes.module.ts"
import { Module } from "@nestjs/common";

import { NotesController } from "./notes.controller.js";
import { NotesService } from "./notes.service.js";

@Module({ controllers: [NotesController], providers: [NotesService] })
export class NotesModule {}
```

Add `NotesModule` to the `imports` of `apps/api/src/app.module.ts`, beside `TodosModule`.

You now have validation, error envelopes, idempotency keys, batching and Swagger for these endpoints.

## 3. Test the API

`startApp` starts the whole API on a free port. `parseOutput` fails when an answer does not match the contract.

```ts title="apps/api/test/notes.e2e-spec.ts"
import { randomUUID } from "node:crypto";

import { contract, parseOutput } from "@repo/contracts";

import { errorOf, send, startApp, type TestApp } from "./support/test-app.js";

const { notes } = contract;

describe("notes (e2e)", () => {
  let server: TestApp;
  let url: string;

  beforeEach(async () => {
    server = await startApp();
    url = `${server.origin}/notes`;
  });

  afterEach(async () => {
    await server.app.close();
  });

  it("adds, lists page by page, and deletes", async () => {
    for (const text of ["First", "Second", "Third"]) expect((await send(url, "POST", { text })).status).toBe(201);

    const first = parseOutput(notes.list, (await send(`${url}?limit=2`, "GET")).json);
    const cursor = encodeURIComponent(first.meta.nextCursor ?? "");
    const second = parseOutput(notes.list, (await send(`${url}?limit=2&cursor=${cursor}`, "GET")).json);
    expect([first.data.length, second.data.length, second.meta.nextCursor]).toEqual([2, 1, null]);

    const id = second.data.at(0)?.id ?? "";
    expect(parseOutput(notes.remove, (await send(`${url}/${id}`, "DELETE")).json)).toEqual({ id });
  });

  it("says which field is wrong", async () => {
    const reply = await send(url, "POST", { text: "  " });

    expect(reply.status).toBe(400);
    expect(errorOf(reply)).toMatchObject({ code: "VALIDATION_FAILED", fieldErrors: { "body.text": ["Write something"] } });
  });

  it("adds a note once when the same request arrives twice", async () => {
    const headers = { "idempotency-key": randomUUID() };
    const [first, second] = [
      await send(url, "POST", { text: "Milk" }, headers),
      await send(url, "POST", { text: "Milk" }, headers),
    ];

    expect(second.json).toEqual(first.json);
    expect(parseOutput(notes.list, (await send(url, "GET")).json).data).toHaveLength(1);
  });
});
```

Try it by hand as well:

```sh
curl -X POST http://localhost:4000/notes -H 'content-type: application/json' -d '{"text":"Buy milk"}'
curl http://localhost:4000/notes
```

## 4. The client

Two lines for each endpoint, and the compiler asks for both. Pick the function by what the endpoint does. A read is a
query, and a change is a command; the server decides either way, and the cache only holds what it last said:

| The endpoint…          | Kind    | In `api.ts`      | In `api-hooks.ts` |
| ---------------------- | ------- | ---------------- | ----------------- |
| reads one thing        | query   | `queryCalls`     | `query`           |
| reads a page of a list | query   | `pageQueryCalls` | `pageQuery`       |
| is a live stream       | query   | `streamCalls`    | `stream`          |
| changes something      | command | `commandCalls`   | `command`         |
| receives a file        | command | `uploadCalls`    | `command`         |

The functions themselves are in `packages/query/src/queries` and `packages/query/src/commands`.

In `packages/query/src/api.ts`, take `notes` out of `contract` beside `todos`, and add:

```ts
notes: {
  pathKey: (): readonly ["notes"] => ["notes"],
  list: pageQueryCalls(runtime, ["notes", "list"], notes.list),
  create: commandCalls(runtime, ["notes", "create"], notes.create),
  remove: commandCalls(runtime, ["notes", "remove"], notes.remove),
},
```

In `packages/query/src/api-hooks.ts`:

```ts
notes: {
  list: pageQuery((client) => client.api.notes.list),
  create: command((client) => client.api.notes.create),
  remove: command((client) => client.api.notes.remove),
},
```

The two names in the brackets are the start of the cache key. They must be the same as in the contract, because a change
to `["notes", "create"]` refreshes everything that starts with `["notes"]`.

`api.notes.list.useQuery()` now works in every app, and a change refreshes the list by itself.

## 5. Show changes at once

Without this step the list changes when the server has answered. With it, it changes at once, and on a phone also
offline.

```ts title="apps/web/src/features/notes/note-cache.ts"
import type { Note, Page } from "@repo/contracts";
import type { ApiClient } from "@repo/query";

/** Says how each change to the notes looks before the server has confirmed it. */
export function registerNoteUpdates({ api: { notes }, registerOptimisticUpdate }: ApiClient): void {
  registerOptimisticUpdate(notes.create, (cache, { input: { body }, madeAt }): void => {
    const { id, text } = body;
    // Without an ID of its own, the note could not be recognised when the server returns it.
    if (id === undefined) return;

    // The newest note comes first, so it goes on the first page and leaves the others alone.
    cache.edit(notes.list, (output, { page }): Page<Note> =>
      page === 0 ? { ...output, data: [{ id, text, createdAt: madeAt }, ...output.data] } : output,
    );
  });
  registerOptimisticUpdate(notes.remove, (cache, { input: { params } }): void =>
    cache.edit(notes.list, (output): Page<Note> => ({
      ...output,
      data: output.data.filter(({ id }): boolean => id !== params.id),
    })),
  );
}
```

Call `registerNoteUpdates(client)` in `apps/web/src/lib/api-client.ts`, below `registerTodoUpdates(client)`.

For mobile, put the same file in `apps/mobile/src/features/notes/note-cache.ts` and call it in
`apps/mobile/src/runtime/app-client.ts`. Each app has its own
([ADR-0015](../decisions/ADR-0015-todos-in-each-app.md)).

## 6. The web page

The component does not know that a server renders it. It shows the three states of a list: failed, loading and there.

```tsx title="apps/web/src/features/notes/notes-view.tsx"
import { CreateNoteSchema } from "@repo/contracts";
import { api, joinPages, useApiClient } from "@repo/query";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { type JSX, useState } from "react";

/** Adds a note. The field is empty again at once, because the note is already in the list. */
function AddNote(): JSX.Element {
  const { createId } = useApiClient();
  const { mutate } = api.notes.create.useMutation();
  const [text, setText] = useState("");
  const isValid = CreateNoteSchema.safeParse({ text }).success;

  return (
    <form
      className="flex gap-2"
      onSubmit={(event): void => {
        event.preventDefault();
        mutate({ body: { id: createId(), text } });
        setText("");
      }}
    >
      <Input aria-label="New note" value={text} onChange={({ target }): void => setText(target.value)} />
      <Button type="submit" disabled={!isValid}>
        Add
      </Button>
    </form>
  );
}

/** All notes, page by page. */
export function NotesView(): JSX.Element {
  const { data, error, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = api.notes.list.useInfiniteQuery(
    {},
    { select: joinPages },
  );
  const { mutate: remove } = api.notes.remove.useMutation();

  return (
    <section className="grid gap-4">
      <h1 className="text-2xl font-semibold">Notes</h1>
      <AddNote />
      {data === undefined && error !== null ? (
        <p role="alert">
          {error.message}. <Button onClick={(): void => void refetch()}>Try again</Button>
        </p>
      ) : null}
      {data === undefined && error === null ? <p role="status">Loading…</p> : null}
      <ul className="grid gap-2">
        {data?.map(({ id, text }): JSX.Element => (
          <li key={id} className="flex items-center justify-between gap-2">
            {text}
            <Button variant="outline" aria-label={`Delete ${text}`} onClick={(): void => remove({ params: { id } })}>
              Delete
            </Button>
          </li>
        ))}
      </ul>
      {hasNextPage ? (
        <Button variant="outline" loading={isFetchingNextPage} onClick={(): void => void fetchNextPage()}>
          Load more
        </Button>
      ) : null}
    </section>
  );
}
```

The route's loader is what puts the notes into the HTML. It must ask for exactly what the component asks for, here `{}`,
or the browser fetches the notes a second time.

```tsx title="apps/web/src/routes/notes.tsx"
import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { NotesView } from "../features/notes/notes-view";
import { notesPage } from "../lib/pages";
import { SITE } from "../lib/site";

export const Route = createFileRoute("/notes")({
  loader: async ({ context: { client } }): Promise<void> => {
    await client.queryClient.prefetchInfiniteQuery(client.api.notes.list.infiniteQueryOptions({}));
  },
  head: () => routeHead(SITE, notesPage()),
  component: Notes,
});

/** The notes, for everyone. */
function Notes(): ReactElement {
  return (
    <main className="mx-auto w-full max-w-2xl p-4">
      <NotesView />
    </main>
  );
}
```

Each page describes itself for search engines. Add this to `apps/web/src/lib/pages.ts`, and `"/notes"` to its
`publicPaths()`, in alphabetical order. A test fails if a page is missing there:

```ts
/** The notes. */
export function notesPage(): PageSeo {
  return { path: "/notes", title: `Notes | ${SITE.name}`, description: "Short notes, shared with everyone." };
}
```

`pnpm dev` adds the route to `routeTree.gen.ts`. Open http://localhost:3000/notes and look at the page's source: the notes
are in it.

## 7. The mobile screen

It has the same calls and nothing about being offline. A note that is added in a tunnel is in the list, survives closing
the app, and is sent later, because its contract says `queueable: true`.

```tsx title="apps/mobile/src/features/notes/notes-screen.tsx"
import type { Note } from "@repo/contracts";
import { api, joinPages, type RequestError, useApiClient } from "@repo/query";
import { Button } from "@repo/ui-native/components/button";
import { EmptyState, ErrorState } from "@repo/ui-native/components/empty";
import { Spinner } from "@repo/ui-native/components/spinner";
import { TextField } from "@repo/ui-native/components/text-field";
import { type ReactElement, useCallback, useState } from "react";
import { FlatList, type ListRenderItemInfo, Text, View } from "react-native";

import { ScreenFrame } from "../../components/screen";
import { ScreenTitle } from "../../components/screen-title";

/** Adds a note. */
function AddNote(): ReactElement {
  const { createId } = useApiClient();
  const { mutate } = api.notes.create.useMutation();
  const [text, setText] = useState("");
  const add = useCallback((): void => {
    if (text.trim() === "") return;
    mutate({ body: { id: createId(), text } });
    setText("");
  }, [createId, mutate, text]);

  return (
    <View className="flex-row items-start gap-2">
      <TextField label="New note" value={text} onChange={setText} onSubmitEditing={add} className="flex-1" />
      <Button label="Add" accessibilityLabel="Add note" onPress={add} />
    </View>
  );
}

/** One note, with the way to delete it. */
function NoteRow({ note: { id, text } }: { readonly note: Note }): ReactElement {
  const { mutate } = api.notes.remove.useMutation();
  const remove = useCallback((): void => mutate({ params: { id } }), [id, mutate]);

  return (
    <View className="flex-row items-center gap-2 py-2">
      <Text className="flex-1 text-foreground">{text}</Text>
      <Button label="Delete" variant="outline" size="sm" accessibilityLabel={`Delete ${text}`} onPress={remove} />
    </View>
  );
}

/** Draws one row of the list. */
function renderNote({ item }: ListRenderItemInfo<Note>): ReactElement {
  return <NoteRow note={item} />;
}

interface NotLoadedProps {
  readonly error: RequestError | null;
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}

/** Shown before the first notes are there: still loading, or failed. */
function NotLoaded({ error, isRetrying, onRetry }: NotLoadedProps): ReactElement {
  if (error === null) return <Spinner accessibilityLabel="Loading the notes" />;

  return <ErrorState message={error.message} retryLabel="Try again" onRetry={onRetry} retrying={isRetrying} />;
}

/** All notes. Scrolling to the end loads more. */
export function NotesScreen(): ReactElement {
  const { data, error, isFetching, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = api.notes.list.useInfiniteQuery(
    {},
    { select: joinPages },
  );
  const retry = useCallback((): void => void refetch(), [refetch]);
  const loadMore = useCallback((): void => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  return (
    <ScreenFrame>
      <FlatList
        data={data}
        renderItem={renderNote}
        onEndReached={loadMore}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="grow px-5 py-6"
        ListHeaderComponent={
          <View className="gap-4 pb-4">
            <ScreenTitle title="Notes" parent="/" />
            <AddNote />
          </View>
        }
        ListEmptyComponent={
          data === undefined ? (
            <NotLoaded error={error} isRetrying={isFetching} onRetry={retry} />
          ) : (
            <EmptyState title="No notes yet" message="Add the first one above." />
          )
        }
      />
    </ScreenFrame>
  );
}
```

```ts title="apps/mobile/src/app/notes.tsx"
export { NotesScreen as default } from "../features/notes/notes-screen";
```

Two things to do after that:

- When a change is refused, the toast needs a title. Add `["notes.create", "The note was not added"]` and
  `["notes.remove", "The note was not deleted"]` to `apps/mobile/src/features/todos/todo-failures.ts`. Without them it says
  "A change was not saved".
- Link to the screen from somewhere: `router.push("/notes")`.

## 8. Test the page

`FakeApi` stands behind `fetch`. It checks each answer against the contract and understands batches, so the page cannot
tell it from the real API. `hold` keeps an answer back, which shows what the page looks like before the answer.

```tsx title="apps/web/test/notes.test.tsx"
import { contract } from "@repo/contracts";
import { ApiProvider, createApiClient } from "@repo/query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vite-plus/test";

import { clientConfig, FakeApi, failure, hold, success } from "../../../packages/query/test/fake-api";
import { uuid } from "../../../packages/query/test/fixtures";
import { registerNoteUpdates } from "../src/features/notes/note-cache";
import { NotesView } from "../src/features/notes/notes-view";

const { notes } = contract;

afterEach(cleanup);

it("shows a new note at once, and takes it back when the server refuses it", async () => {
  const answer = hold<Response>();
  const list = { data: [{ id: uuid(1), text: "Old", createdAt: 1 }], meta: { nextCursor: null, limit: 20 } };
  const server = new FakeApi(({ method }) => (method === "POST" ? answer.promise : success(notes.list, list)));
  const messages: string[] = [];
  const client = createApiClient({
    ...clientConfig(server),
    onChangeFailed: ({ error }): void => void messages.push(error.message),
  });
  registerNoteUpdates(client);
  render(
    <ApiProvider client={client}>
      <NotesView />
    </ApiProvider>,
  );
  expect(await screen.findByText("Old")).toBeDefined();

  fireEvent.change(screen.getByRole("textbox", { name: "New note" }), { target: { value: "Milk" } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(await screen.findByText("Milk")).toBeDefined();

  answer.resolve(failure("CONFLICT", "The list is full"));
  await waitFor(() => expect(screen.queryByText("Milk")).toBeNull());
  expect(messages).toEqual(["The list is full"]);
});
```

## Before you open the pull request

- [ ] `pnpm check` passes. It formats, lints, type-checks and tests
- [ ] `pnpm coverage` passes. New code needs tests for every branch
- [ ] `pnpm test:ssr` passes, and `/notes` is in the list of pages it asks for
- [ ] You tried the page with the API stopped, and the screen in flight mode

Next: [Use the API in a screen](use-the-api.md) and [Dos and don'ts](dos-and-donts.md).
