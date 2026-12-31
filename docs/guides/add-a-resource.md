# Add a resource, from the contract to the screens

This guide adds **notes**: a list that people can add to and delete from. It goes through every layer once, in the order
that keeps the compiler on your side. Copy the blocks as they are; they work together.

| Step | Where                | What you get                                                          |
| ---- | -------------------- | --------------------------------------------------------------------- |
| 1    | `packages/contracts` | The method, path, input and output, once for everyone                 |
| 2    | `apps/api`           | A context in layers, with a controller that fails to compile if wrong |
| 3    | `apps/api/test`      | Proof over real HTTP                                                  |
| 4    | `packages/query`     | `api.notes.list.useQuery()` and the rest                              |
| 5    | each app             | The feature's queries and commands, and changes shown at once         |
| 6    | `apps/web`           | A page whose notes are in the server's HTML                           |
| 7    | `apps/mobile`        | A screen that works offline                                           |
| 8    | `apps/web/test`      | A test of the page without a server                                   |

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

A resource of the API is a bounded context in `apps/api/src/contexts`, in layers that depend inward only. Lint checks
each folder by its name ([ADR-0019](../decisions/ADR-0019-todos-context-ddd-hexagonal-cqrs.md)):

| Folder               | Holds                                                 | Lint refuses                                                                                 |
| -------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `domain/`            | The rules: an aggregate that refuses what they forbid | Any import from outside the folder: no NestJS, Zod, contracts, Node                          |
| `application/`       | Commands, queries and the ports they need             | `infrastructure/`, `presentation/`, `platform/`, `node:`, Zod; the contracts except as types |
| `infrastructure/`    | Adapters of the ports: storage, streams, IDs          | `presentation/`                                                                              |
| `presentation/http/` | Controllers that send a command or a query            | `infrastructure/`                                                                            |
| `<name>.module.ts`   | The composition root: binds each port to its adapter  | Nothing: it is the one file that knows every layer                                           |

**How much of it a resource needs depends on its rules.** The todos have rules of their own (a locked todo cannot be
changed, a todo in the trash can only be restored), so they have all four layers and a `Todo` aggregate in
[domain/todo.ts](../../apps/api/src/contexts/todos/domain/todo.ts). A note has no rule beyond what the contract checks,
so it has no `domain/`: an aggregate that only holds fields would be ceremony
([rule 55](../../rules/01-architecture-and-domain-modeling/55-domain-driven-design-and-hexagonal-integration.md)). It
keeps the other layers, so that HTTP, the use cases and the storage stay apart and lint keeps checking them. Add
`domain/` the day a note gets a rule, such as "only its author may delete it".

Files put straight into `contexts/notes/` are in none of those folders, so lint does not check them. Keep only the
module there, and data files such as the todos' seed. [Rule 56](../../rules/01-architecture-and-domain-modeling/56-selective-cqrs-and-read-models.md)
also allows one class of use cases instead of a handler for each command and query when a resource is this simple.
Notes use the buses of `@nestjs/cqrs`, as the todos do, so that every context reads the same way.

```text
apps/api/src/contexts/notes/
├── application/
│   ├── ports.ts              what the use cases need: the store, the clock, IDs
│   ├── note-errors.ts        why a use case can fail, without HTTP
│   ├── create-note.ts        a command
│   ├── remove-note.ts        a command
│   └── list-notes.ts         a query
├── infrastructure/
│   └── in-memory-notes.ts    the store, until there is a database
├── presentation/http/
│   ├── notes.controller.ts
│   └── note-errors.interceptor.ts
└── notes.module.ts
```

### The application

The ports are what the use cases need, in the form they ask for it. Each is a symbol to inject and an interface of the
same name. They are synchronous: in one API process, a use case that checks and then writes cannot be interleaved with
another. A database will make them asynchronous, with a transaction around each use case.

```ts title="apps/api/src/contexts/notes/application/ports.ts"
import type { Note, Page, PageQuery } from "@repo/contracts";

/** Where the notes are kept. Each method finishes before it returns. */
export const NoteRepository = Symbol("NoteRepository");
export interface NoteRepository {
  /** One page of the notes, the newest first. */
  page(query: PageQuery): Page<Note>;
  /** Whether a note has this ID. */
  has(id: string): boolean;
  /** Keeps a new note. */
  add(note: Note): void;
  /** Forgets a note. False when there was none with this ID. */
  delete(id: string): boolean;
}

/** Where a use case learns the time, so that a test can choose it. */
export const Clock = Symbol("Clock");
export interface Clock {
  /** Now, in epoch milliseconds. */
  now(): number;
}

/** Where a new note gets its ID when the caller did not choose one. */
export const IdGenerator = Symbol("IdGenerator");
export interface IdGenerator {
  /** An ID that no note has had. */
  next(): string;
}
```

A use case that cannot be done throws an error of its own. It knows nothing of HTTP; the controller's interceptor turns
it into the contract's error code.

```ts title="apps/api/src/contexts/notes/application/note-errors.ts"
/** Why a use case of the notes could not do what it was asked. */
export type NoteFailure = "not-found" | "id-taken";

/** A use case that cannot be carried out in the state the notes are in. Nothing changed when it is thrown. */
export class NoteUseCaseError extends Error {
  public override readonly name: string = "NoteUseCaseError";

  public constructor(
    public readonly failure: NoteFailure,
    message: string,
  ) {
    super(message);
  }
}
```

A command changes something, and a query reads. Each is a class that names its result, and a handler that carries it
out. The results are the contract's types, so no shape is written twice.

```ts title="apps/api/src/contexts/notes/application/create-note.ts"
import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { CreateNote, Note } from "@repo/contracts";

import { NoteUseCaseError } from "./note-errors.js";
import { Clock, IdGenerator, NoteRepository } from "./ports.js";

/** Adds a note, under the caller's ID if it chose one. */
export class CreateNoteCommand extends Command<Note> {
  public constructor(public readonly input: CreateNote) {
    super();
  }
}

/** Refuses an ID that is taken, before anything changes. */
@CommandHandler(CreateNoteCommand)
export class CreateNoteHandler implements ICommandHandler<CreateNoteCommand> {
  public constructor(
    @Inject(NoteRepository) private readonly notes: NoteRepository,
    @Inject(IdGenerator) private readonly ids: IdGenerator,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  /** Makes the note and keeps it. */
  public async execute({ input: { id = this.ids.next(), text } }: CreateNoteCommand): Promise<Note> {
    if (this.notes.has(id)) throw new NoteUseCaseError("id-taken", "A note with this ID already exists");

    const note: Note = { id, text, createdAt: this.clock.now() };
    this.notes.add(note);

    return note;
  }
}
```

```ts title="apps/api/src/contexts/notes/application/remove-note.ts"
import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { RemovedNote } from "@repo/contracts";

import { NoteUseCaseError } from "./note-errors.js";
import { NoteRepository } from "./ports.js";

/** Deletes a note. */
export class RemoveNoteCommand extends Command<RemovedNote> {
  public constructor(public readonly id: string) {
    super();
  }
}

/** Fails for a note that does not exist. */
@CommandHandler(RemoveNoteCommand)
export class RemoveNoteHandler implements ICommandHandler<RemoveNoteCommand> {
  public constructor(@Inject(NoteRepository) private readonly notes: NoteRepository) {}

  /** Forgets the note. */
  public async execute({ id }: RemoveNoteCommand): Promise<RemovedNote> {
    if (!this.notes.delete(id)) throw new NoteUseCaseError("not-found", "This note does not exist");

    return { id };
  }
}
```

```ts title="apps/api/src/contexts/notes/application/list-notes.ts"
import { Inject } from "@nestjs/common";
import { type IQueryHandler, Query, QueryHandler } from "@nestjs/cqrs";
import type { Note, Page, PageQuery } from "@repo/contracts";

import { NoteRepository } from "./ports.js";

/** One page of the notes. */
export class ListNotesQuery extends Query<Page<Note>> {
  public constructor(public readonly page: PageQuery) {
    super();
  }
}

/** Reads the page from the store. */
@QueryHandler(ListNotesQuery)
export class ListNotesHandler implements IQueryHandler<ListNotesQuery> {
  public constructor(@Inject(NoteRepository) private readonly notes: NoteRepository) {}

  /** The page that was asked for. */
  public async execute({ page }: ListNotesQuery): Promise<Page<Note>> {
    return this.notes.page(page);
  }
}
```

### The adapter

The adapter implements the port. It may use the platform's pagination and Zod, which the application may not.

```ts title="apps/api/src/contexts/notes/infrastructure/in-memory-notes.ts"
import { EpochMsSchema, type Note, NoteIdSchema, type Page, type PageQuery } from "@repo/contracts";
import { z } from "zod";

import { decodeCursor, pageOf } from "../../../platform/pagination/cursor.js";
import type { NoteRepository } from "../application/ports.js";

/** Where a page ended: the last note that was on it. */
const PositionSchema = z.object({ createdAt: EpochMsSchema, id: NoteIdSchema });
type Position = z.infer<typeof PositionSchema>;

/** Orders notes: the newest first, and by ID when two were made in the same millisecond. */
function compare(left: Position, right: Position): number {
  return right.createdAt - left.createdAt || left.id.localeCompare(right.id);
}

/** The notes, in memory until there is a database. They are lost when the API stops. */
export class InMemoryNotes implements NoteRepository {
  private readonly notes = new Map<string, Note>();

  /** One page of the notes, the newest first. */
  public page({ cursor, limit }: PageQuery): Page<Note> {
    const sorted = [...this.notes.values()].toSorted(compare);
    const start = cursor === undefined ? undefined : decodeCursor(PositionSchema, cursor);
    const left = start === undefined ? sorted : sorted.filter((note): boolean => compare(start, note) < 0);

    return pageOf(left, limit, ({ createdAt, id }): Position => ({ createdAt, id }));
  }

  /** Whether a note has this ID. */
  public has(id: string): boolean {
    return this.notes.has(id);
  }

  /** Keeps a new note. */
  public add(note: Note): void {
    this.notes.set(note.id, note);
  }

  /** Forgets a note. */
  public delete(id: string): boolean {
    return this.notes.delete(id);
  }
}
```

### The controller

The controller has no paths, no validation and no rules: the contract has the first two, and the use cases the last.
Each method sends one command or query. Two things are easy to miss:

- `@Controller()` stays empty. The contract holds the whole path.
- Every constructor parameter needs `@Inject(...)`. The API is built without decorator metadata, so NestJS cannot read
  the types.

```ts title="apps/api/src/contexts/notes/presentation/http/notes.controller.ts"
import { Controller, Inject, UseInterceptors } from "@nestjs/common";
import { CommandBus, QueryBus } from "@nestjs/cqrs";
import { contract, type EndpointRequestInput, type Note, type Page, type RemovedNote } from "@repo/contracts";

import { HttpHandler } from "../../../../platform/contract/http-handler.decorator.js";
import { CreateNoteCommand } from "../../application/create-note.js";
import { ListNotesQuery } from "../../application/list-notes.js";
import { RemoveNoteCommand } from "../../application/remove-note.js";
import { NoteErrorsInterceptor } from "./note-errors.interceptor.js";

const { notes } = contract;
type Notes = typeof notes;

/** The note endpoints of the contract. Each sends one command or query. */
@Controller()
@UseInterceptors(new NoteErrorsInterceptor())
export class NotesController {
  public constructor(
    @Inject(CommandBus) private readonly commands: CommandBus,
    @Inject(QueryBus) private readonly queries: QueryBus,
  ) {}

  /** One page of the notes. */
  @HttpHandler(notes.list)
  public list({ query }: EndpointRequestInput<Notes["list"]>): Promise<Page<Note>> {
    return this.queries.execute(new ListNotesQuery(query));
  }

  /** Adds a note. */
  @HttpHandler(notes.create)
  public create({ body }: EndpointRequestInput<Notes["create"]>): Promise<Note> {
    return this.commands.execute(new CreateNoteCommand(body));
  }

  /** Deletes a note. */
  @HttpHandler(notes.remove)
  public remove({ params }: EndpointRequestInput<Notes["remove"]>): Promise<RemovedNote> {
    return this.commands.execute(new RemoveNoteCommand(params.id));
  }
}
```

The interceptor gives each failure the error code from the contract, and the platform turns that into the right status
and envelope.

```ts title="apps/api/src/contexts/notes/presentation/http/note-errors.interceptor.ts"
import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import type { ErrorCode } from "@repo/contracts";
import { catchError, type Observable, throwError } from "rxjs";

import { ApiException } from "../../../../platform/errors/api-exception.js";
import { type NoteFailure, NoteUseCaseError } from "../../application/note-errors.js";

/** The error code of each reason why a use case could not be carried out. */
const CODES: Readonly<Record<NoteFailure, ErrorCode>> = { "not-found": "NOT_FOUND", "id-taken": "CONFLICT" };

/** The API's error for a failed use case of the notes. Any other error is left as it is. */
function toApiError(error: Error): Error {
  return error instanceof NoteUseCaseError ? new ApiException(CODES[error.failure], error.message) : error;
}

/** Answers a failed use case of the notes with the error code the contract gives it. */
export class NoteErrorsInterceptor<TValue> implements NestInterceptor<TValue, TValue> {
  /** Translates what the handler throws. */
  public intercept(_context: ExecutionContext, next: CallHandler<TValue>): Observable<TValue> {
    return next.handle().pipe(catchError((error: Error): Observable<TValue> => throwError((): Error => toApiError(error))));
  }
}
```

### The module

The module is the one place that chooses the adapters. Moving to a database changes this file and the adapter, not the
use cases or the controller.

```ts title="apps/api/src/contexts/notes/notes.module.ts"
import { randomUUID } from "node:crypto";

import { Module } from "@nestjs/common";

import { Clock as SystemClock } from "../../platform/clock.js";
import { CreateNoteHandler } from "./application/create-note.js";
import { ListNotesHandler } from "./application/list-notes.js";
import { Clock, IdGenerator, NoteRepository } from "./application/ports.js";
import { RemoveNoteHandler } from "./application/remove-note.js";
import { InMemoryNotes } from "./infrastructure/in-memory-notes.js";
import { NotesController } from "./presentation/http/notes.controller.js";

/** The notes, and the one place that binds their ports. The buses come from `CqrsModule.forRoot()` in the app module. */
@Module({
  controllers: [NotesController],
  providers: [
    CreateNoteHandler,
    RemoveNoteHandler,
    ListNotesHandler,
    { provide: NoteRepository, useFactory: (): InMemoryNotes => new InMemoryNotes() },
    { provide: IdGenerator, useValue: { next: (): string => randomUUID() } satisfies IdGenerator },
    { provide: Clock, useExisting: SystemClock },
  ],
})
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

  it("answers a failed use case with the contract's code", async () => {
    const reply = await send(`${url}/${randomUUID()}`, "DELETE");

    expect(reply.status).toBe(404);
    expect(errorOf(reply)).toMatchObject({ code: "NOT_FOUND", message: "This note does not exist" });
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

Test the use cases without HTTP as well, on the real buses with fake ports, as
[todo-commands.spec.ts](../../apps/api/src/contexts/todos/application/todo-commands.spec.ts) does for the todos.
`pnpm coverage` wants every branch of the handlers, the adapter and the interceptor covered.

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

## 5. The feature's application layer

The screens of a feature do not call `@repo/query`. They call the feature's `application/` folder, which holds its
queries, its commands and what they do to the cache. That folder imports only its own files, `@repo/query`,
`@repo/contracts` and React: no screen, UI kit, toast or router
([ADR-0020](../decisions/ADR-0020-clients-hexagon.md)). There is no domain model here: the API decides, and the cache
only holds what it last said.

Lint checks this for the folders it names. Add `notes` to the two `files` globs in `vite.config.ts` that name
`features/todos`:

```ts
files: ["apps/{web,admin,mobile}/src/features/{todos,notes}/**"],
// …
files: ["apps/{web,admin,mobile}/src/features/{todos,notes}/application/**"],
```

The queries are what the screens read. The loader of the web route asks for the same input as `useNotes`, `{}`, or the
browser fetches the notes a second time.

```ts title="apps/web/src/features/notes/application/note-queries.ts"
// The queries of the notes feature. Screens call these and never `@repo/query`.
import type { Note } from "@repo/contracts";
import { api, type ApiClient, joinPages, type PagesResult } from "@repo/query";

/** The notes as a screen gets them: all pages that were loaded, as one array, and the way to the next page. */
export type NotesResult = PagesResult<Note[]>;

/** All notes, page by page. */
export function useNotes(): NotesResult {
  return api.notes.list.useInfiniteQuery({}, { select: joinPages });
}

/** Puts the first page of notes into the server's HTML. A route's loader awaits it. */
export async function loadNotes({ api: calls, queryClient }: ApiClient): Promise<void> {
  await queryClient.prefetchInfiniteQuery(calls.notes.list.infiniteQueryOptions({}));
}
```

The commands are the changes a screen can ask for. The ID of a new note is made here, so that the note can be deleted
before the server has seen it.

```ts title="apps/web/src/features/notes/application/note-commands.ts"
// The commands of the notes feature. Each is shown at once, and taken back with a message when the API refuses it.
// Screens call these and never `@repo/query`.
import { api, useApiClient } from "@repo/query";
import { useCallback } from "react";

/** A change to the notes, ready to use from a screen. It never throws, and stays the same between renders. */
export interface NoteChangeHandle<TInput> {
  readonly run: (input: TInput) => void;
}

/** Adds a note. */
export function useAddNote(): NoteChangeHandle<{ readonly text: string }> {
  const { createId } = useApiClient();
  const { mutate } = api.notes.create.useMutation();
  const run = useCallback(
    ({ text }: { readonly text: string }): void => mutate({ body: { id: createId(), text } }),
    [createId, mutate],
  );

  return { run };
}

/** Deletes a note. */
export function useRemoveNote(): NoteChangeHandle<{ readonly id: string }> {
  const { mutate } = api.notes.remove.useMutation();
  const run = useCallback(({ id }: { readonly id: string }): void => mutate({ params: { id } }), [mutate]);

  return { run };
}
```

### Show changes at once

Without this file the list changes when the server has answered. With it, it changes at once, and on a phone also
offline. It is a guess, which the server's answer replaces.

```ts title="apps/web/src/features/notes/application/note-cache.ts"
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

Code outside a feature imports it only through the feature's `index.ts` (rule 60; `pnpm architecture` refuses a deeper
import). Export what the route and the client's setup use, and nothing else:

```ts title="apps/web/src/features/notes/index.ts"
export { registerNoteUpdates } from "./application/note-cache";
export { loadNotes } from "./application/note-queries";
export { NotesScreen } from "./notes-screen";
```

Call `registerNoteUpdates(client)` in `apps/web/src/lib/api-client.ts`, below `registerTodoUpdates(client)`, imported from
`../features/notes`.

For mobile, put the same three files in `apps/mobile/src/features/notes/application/`, and call `registerNoteUpdates`
in `apps/mobile/src/runtime/app-client.ts`, from the feature's `index.ts`, which exports `NotesScreen` and
`registerNoteUpdates`. Each app has its own ([ADR-0015](../decisions/ADR-0015-todos-in-each-app.md)). Leave `loadNotes`
out on mobile, which renders nothing on a server.

## 6. The web page

The component does not know that a server renders it, nor which endpoint it calls. It shows the three states of a list:
failed, loading and there.

```tsx title="apps/web/src/features/notes/notes-screen.tsx"
import { CreateNoteSchema } from "@repo/contracts";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { type JSX, useState } from "react";

import { useAddNote, useRemoveNote } from "./application/note-commands";
import { useNotes } from "./application/note-queries";

/** Adds a note. The field is empty again at once, because the note is already in the list. */
function AddNote(): JSX.Element {
  const { run: add } = useAddNote();
  const [text, setText] = useState("");
  const isValid = CreateNoteSchema.safeParse({ text }).success;

  return (
    <form
      className="flex gap-2"
      onSubmit={(event): void => {
        event.preventDefault();
        add({ text });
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
export function NotesScreen(): JSX.Element {
  const { data, error, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = useNotes();
  const { run: remove } = useRemoveNote();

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
            <Button variant="outline" aria-label={`Delete ${text}`} onClick={(): void => remove({ id })}>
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

The route's loader is what puts the notes into the HTML.

```tsx title="apps/web/src/routes/notes.tsx"
import { routeHead } from "@repo/seo";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { loadNotes, NotesScreen } from "../features/notes";
import { notesPage } from "../lib/pages";
import { SITE } from "../lib/site";

export const Route = createFileRoute("/notes")({
  loader: ({ context: { client } }): Promise<void> => loadNotes(client),
  head: () => routeHead(SITE, notesPage()),
  component: Notes,
});

/** The notes, for everyone. */
function Notes(): ReactElement {
  return (
    <main className="mx-auto w-full max-w-2xl p-4">
      <NotesScreen />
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

It calls the same queries and commands, and nothing about being offline. A note that is added in a tunnel is in the
list, survives closing the app, and is sent later, because its contract says `queueable: true`.

```tsx title="apps/mobile/src/features/notes/notes-screen.tsx"
import type { Note } from "@repo/contracts";
import { Button } from "@repo/ui-native/components/button";
import { EmptyState, ErrorState } from "@repo/ui-native/components/empty";
import { Spinner } from "@repo/ui-native/components/spinner";
import { TextField } from "@repo/ui-native/components/text-field";
import { type ReactElement, useCallback, useState } from "react";
import { FlatList, type ListRenderItemInfo, Text, View } from "react-native";

import { ScreenFrame } from "../../components/layouts/screen";
import { ScreenTitle } from "../../components/layouts/screen-title";
import { useAddNote, useRemoveNote } from "./application/note-commands";
import { type NotesResult, useNotes } from "./application/note-queries";

/** Adds a note. */
function AddNote(): ReactElement {
  const { run } = useAddNote();
  const [text, setText] = useState("");
  const add = useCallback((): void => {
    if (text.trim() === "") return;
    run({ text });
    setText("");
  }, [run, text]);

  return (
    <View className="flex-row items-start gap-2">
      <TextField label="New note" value={text} onChange={setText} onSubmitEditing={add} className="flex-1" />
      <Button label="Add" accessibilityLabel="Add note" onPress={add} />
    </View>
  );
}

/** One note, with the way to delete it. */
function NoteRow({ note: { id, text } }: { readonly note: Note }): ReactElement {
  const { run } = useRemoveNote();
  const remove = useCallback((): void => run({ id }), [id, run]);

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
  readonly error: NotesResult["error"];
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
  const { data, error, isFetching, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = useNotes();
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
export { NotesScreen as default } from "../features/notes";
```

Two things to do after that:

- When a change is refused, the toast needs a title. Those words belong to the screens, so add
  `["notes.create", "The note was not added"]` and `["notes.remove", "The note was not deleted"]` to
  `apps/mobile/src/features/todos/utils/todo-failures.ts`. Without them it says "A change was not saved".
- Link to the screen from somewhere: `router.push("/notes")`.

## 8. Test the page

`FakeApi` stands behind `fetch`. It checks each answer against the contract and understands batches, so the page cannot
tell it from the real API. `hold` keeps an answer back, which shows what the page looks like before the answer.
The test sits in a `__tests__/` folder beside the screen it tests; `pnpm architecture` refuses a test anywhere else.

```tsx title="apps/web/src/features/notes/__tests__/notes-screen.test.tsx"
import { contract } from "@repo/contracts";
import { ApiProvider, createApiClient } from "@repo/query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vite-plus/test";

import { clientConfig, FakeApi, failure, hold, success } from "../../../../../../packages/query/test/fake-api";
import { uuid } from "../../../../../../packages/query/test/fixtures";
import { registerNoteUpdates } from "../application/note-cache";
import { NotesScreen } from "../notes-screen";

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
      <NotesScreen />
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
