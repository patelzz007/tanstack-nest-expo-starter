# Dos and don'ts

Each one is a mistake that is easy to make here, with what happens when you make it. The tasks themselves are in
[Use the API in a screen](use-the-api.md).

## In a component

### Do call the hooks on `api`. Don't import TanStack Query

```tsx
// ✅
import { api } from "@repo/query";

const { data } = api.todos.byId.useQuery({ params: { id } });
```

```tsx
// ❌ `pnpm lint` refuses the import
import { useQuery } from "@tanstack/react-query";

const { data } = useQuery({ queryKey: ["todo", id], queryFn: () => fetch(`/api/todos/${id}`) });
```

A key of your own is not refreshed by changes and not updated by live events. Why:
[ADR-0003](../decisions/ADR-0003-hooks-on-the-endpoint.md).

If the wrapper lacks something, add it to `packages/query`, so that all apps have it. The devtools are the one exception.

### Do call the feature's queries and commands from a screen of the todos. Don't import `@repo/query` there

```tsx
// ✅ apps/web/src/features/todos/todo-details.tsx
import { useTodo } from "./application/todo-queries";

const { data, error } = useTodo(id);
```

```tsx
// ❌ `pnpm lint` refuses the import in a screen of the todos
import { api } from "@repo/query";
```

Each app's todos keep their reads in `application/todo-queries.ts`, their changes in `application/todo-commands.ts`, and
what both do to the cache in `application/todo-cache.ts`. Only that folder imports `@repo/query`. A screen that called the
wrapper itself would repeat what the feature decides once: which endpoint answers, the options the loader shares, and how
several failures are reported together. The API remains the authority: a lock or a disabled button is a hint to the user,
never the check.

### Do use the imported `api` for hooks. Don't look for them on the client

```tsx
// ✅
api.todos.byId.useQuery({ params: { id } });

// ❌ does not compile: `client.api` has no hooks. It is for loaders and event handlers
useApiClient().api.todos.byId.useQuery({ params: { id } });
```

### Do show the error. Don't treat "no data" as "loading"

```tsx
// ✅
if (data !== undefined) return <h1>{data.title}</h1>;
if (error !== null) return <button onClick={() => void refetch()}>Try again</button>;
return <Skeleton />;

// ❌ loads forever when the API is down, because nothing is retried
if (!data) return <Skeleton />;
```

Check `data` first. When a refresh fails, the old data is still there, and better than an error page.

### Do use `keepPrevious` for a table. Don't let it blink

Without it, each new page or letter in the search box is a new input without data, and the table shows its loading state.

### Don't copy the data into `useState`

```tsx
// ❌ never sees a change, a live event or a refusal
const [todo, setTodo] = useState(data);
```

The cache is the state. A form is the exception: it holds what the person is typing.

## In a sign-in or account screen

### Do call the auth feature's commands and queries. Don't import `@repo/auth/react` or reach the gateway

```tsx
// ✅ apps/web/src/routes/auth/login.tsx
import { useSignInCommands } from "../../features/auth/application/auth-commands";

<SignInForm actions={useSignInCommands()} onNextStep={followStep} />;
```

```tsx
// ❌ `pnpm lint` refuses the import outside features/auth/application, infrastructure and the composition root
import { useAuthGateway } from "@repo/auth/react";

// ❌ `pnpm lint` refuses `context.auth` in a web or admin route
loader: ({ context }) => context.auth.listPasskeys(),
```

The application layer binds the gateway once, and turns each answer into the step the screen shows. A route's loader
hands `context` to an application query instead, as `/account/security` does with `readPasskeys(context)`. Lint
matches only an object named `context`, so `Route.useRouteContext().auth` gets past it: don't write that either. Why:
[ADR-0021](../decisions/ADR-0021-shared-auth-package.md).

### Don't import `@repo/auth/testing` outside tests

It is the tests' fake gateway, with fixed accounts and a known password. No app or package ships it: each app's
`features/auth/infrastructure` wires the local gateway, which keeps only what was typed, and #41 replaces it there and
nowhere else ([ADR-0026](../decisions/ADR-0026-auth-screens-ui-only.md), [ADR-0029](../decisions/ADR-0029-local-sign-in-until-41.md)). Lint refuses the import in every `apps/*/src` and
`packages/*/src`. A test that needs sign-in gets the fake from the app's test setup. On the phone, `@repo/auth/web` is
refused too: it renders HTML.

### Do follow a `returnTo` only through the app's check

```ts
// ✅ web: features/auth/application/access.ts
const href = destinationAfterSignIn(returnTo); // safeReturnTo, or "/"

// ❌ an address anyone can write, followed as it is
navigate({ href: search.returnTo });
```

`ReturnToSchema` accepts only a path on the same site, outside `/auth`.

## Changing things

### Do make the ID of a new record. Don't wait for the server's

```tsx
// ✅ it can be shown, edited and deleted at once, also offline
mutate({ body: { id: createId(), title } });

// ❌ it works, but the todo appears only when the server has answered
mutate({ body: { title } });
```

Use `createId` of `useApiClient()`. `crypto.randomUUID` does not exist on every phone, and in a browser only over HTTPS or on
localhost.

### Do send only what changed with `update`. Don't use `replace` for one field

```tsx
// ✅
update.mutate({ params: { id }, body: { done: true } });

// ❌ also writes the title as this screen last saw it, over a newer one
replace.mutate({ params: { id }, body: { title: todo.title, done: true } });
```

The last write wins, so what you do not send, you cannot overwrite.

### Do show the error or the toast. Don't show both, or neither

A failure shows a toast by itself. With `toast: false` you promise to show `error` yourself.

### Don't invalidate after a change

A change refreshes its own resource when it is done. If two resources show the same records, link them in the client, as
[admin-client.ts](../../packages/query/src/admin/admin-client.ts) does with `linkedResources`.

### Do use `useMutation` in a screen. Don't use `call` for changes there

`call` sends the change and nothing else: it is not shown at once, nothing is refreshed, no toast says that it failed, and
offline it is not kept. It is for loaders, scripts and reads that should pass by the cache.

### Don't rely on the callbacks of `mutate` for several changes

`mutate(input, { onSuccess })` calls back for the last change only, and not at all when the component is gone. Use
`mutateAsync` with `collectFailures`, or `onSuccess` in the options of `useMutation`.

### Do make an optimistic update repeatable

```ts
// ✅
(cache, { input, madeAt }) => cache.edit(todos.byId, (todo) => ({ ...todo, ...input.body, updatedAt: madeAt }));

// ❌ another result each time it runs, and it runs several times
(cache, { input }) => cache.edit(todos.byId, (todo) => ({ ...todo, ...input.body, updatedAt: Date.now() }));
```

Shortened: check the ID as well, as in [optimistic-updates.ts](../../packages/query/examples/optimistic-updates.ts).
Register it once, where the client is made. In a component it would be missing for a change that a phone restored.

## Rendering on the server

### Do ask for the same thing in the loader and the component

```tsx
// ✅
await queryClient.prefetchQuery(client.api.todos.list.queryOptions());
api.todos.list.useQuery();

// ❌ another input is another cache entry: the browser fetches again, and the server's work is lost
await queryClient.prefetchQuery(client.api.todos.list.queryOptions({ query: { limit: 20 } }));
api.todos.list.useQuery();
```

`useApiQuery` with a function that the loader uses too is the safe way. See `todoPageOptions` in
[todo-queries.ts](../../apps/web/src/features/todos/application/todo-queries.ts).

### Do give a streamed call `batch: false`

A call that the page does not wait for must not share a batch with one that it does. All answers of a batch arrive
together, so the slow one would hold up the page.

### Don't create the client in a module

```ts
// ❌ on the server, one visitor's data ends up in the page of the next
export const client = createApiClient(config);
```

`getRouter` makes one per request.

## Contracts and the API

### Do add the endpoint to the contract. Don't call `fetch`

A path that is not in the contract gets a 404 from `/api`, and has no types.

### Do add optional fields. Don't rename or remove any

A phone keeps the version it was built with. It refuses an answer that lacks a field it expects, and says
"The server sent an answer this version of the app does not understand".

### Don't transform in an output

```ts
// ❌ the API cannot turn a Date back into what it was
createdAt: z.string().transform((text) => new Date(text));

// ✅ send the moment as a number, and format it where it is shown
createdAt: EpochMsSchema;
```

### Do set `queueable: false` for what must happen now

Sign-in, passwords, two-factor and deleting an account must never wait on a phone.

### Do throw `ApiException`. Don't put secrets in its message

Its message is shown to people as it is. Any other error is logged and hidden behind a request ID.

### Do use QUERY for a search. Don't use it for a list or one record

GET can be opened as a link and is known by every tool ([ADR-0007](../decisions/ADR-0007-query-method-for-searches.md)).

### Do put a stream before `/:id` in the controller

The other way around, `changes` in `/todos/changes` is taken for an ID and answers 400.

### Do use `@Inject(...)` on every constructor parameter of the API

It is built without decorator metadata, so NestJS cannot tell from the type what to pass.

## Where code goes

Rule 60 ([the frontend architecture](../../rules/02-platforms-and-technical-stack/60-frontend-architecture-and-folder-structure.md))
is checked by two commands, which `pnpm check`, `pnpm ci:local` and CI run. `pnpm lint` refuses the imports; `pnpm architecture`
makes the checks that need more than one file. Each message names the file, the rule, why it exists and what to do instead.

### Do import a feature through its `index.ts`. Don't reach inside it

```tsx
// ✅ apps/web/src/routes/todos.tsx
import { TodosScreen } from "@/features/todos";
```

```tsx
// ❌ `pnpm architecture` refuses it outside features/todos/
import { TodosScreen } from "@/features/todos/todos-screen";
```

The feature can then move its files without breaking the routes and features that use it. Inside a feature, and in a
test, any path is fine. Start a feature with `pnpm generate:feature <name> --app web|admin|mobile` (`--dry-run` to
see the files first): it writes the screen, the `index.ts` and a test, and never overwrites.

### Don't import Prisma, the API or NestJS in a frontend

`pnpm lint` refuses `@prisma/*`, `@repo/database`, `@repo/api`, `@nestjs/*` and paths into `apps/api` in web, admin,
mobile, docs and the packages they use. Take the shapes from `@repo/contracts` and the data from `@repo/query`.

### Do keep Node to the server. Don't import it where a browser or a phone runs the code

`node:*`, Node's built-in modules and Node-only packages such as `@repo/seo/compression` are refused in the apps' code,
except in a TanStack Start app's `src/server.ts` and in `*.server.ts` files, and in the packages that run in a browser or
on a phone.

### Don't declare a contract's schema again

```ts
// ❌ `pnpm architecture` refuses a schema with the name of one that @repo/contracts exports
const TodoSchema = z.object({ id: z.string(), title: z.string() });
```

Import it from `@repo/contracts`. For fields only a screen has, extend it under another name. A route's own search
parameters keep their own schema.

### Keep each platform to its kit

Web code (web, admin, docs, `@repo/ui`) does not import React Native, Expo or `@repo/ui-native`; phone code (mobile,
`@repo/ui-native`) does not import `@repo/ui`, `react-dom` or TanStack Router. Each workspace says where it runs in
`"repo": { "runtimes": [...] }` of its `package.json`, and `pnpm architecture` refuses a dependency on a package that does
not run there too. An entry that runs on fewer platforms than its package, such as `@repo/auth/web`, is named in
`"repo": { "entries": { "./web/*": { "runtimes": [...], "dependencies": [...] } } }` with the dependencies only it
imports; the lint keeps the rest of the package off those dependencies, and the other platform off the entry. A package never imports an app, and no shipped code imports in a circle.

### Don't edit `routeTree.gen.ts`

TanStack Router's generator writes it from `src/routes` on every build and dev server. `pnpm architecture` regenerates it
in a copy and refuses a tree that differs: change the routes, run the build or the dev server, and commit the tree it writes.

### Do put a test in a `__tests__/` folder beside its code. Don't put it in `test/`

```text
apps/web/src/features/todos/components/todo-row.tsx
apps/web/src/features/todos/components/__tests__/todo-row.test.tsx
```

A test beside its code moves and goes away with it. A route's test mirrors the route tree in `src/__tests__/routes/`
(`src/__tests__/app/` on the phone), because TanStack Router reads every file under `src/routes` and Expo Router bundles
every file under `src/app`. A package's `test/` keeps only what tests share: setup files, fakes, mocks and fixtures.
`pnpm architecture` refuses a `*.test.ts(x)` anywhere else, and says where it belongs. The API's `*.spec.ts`, its
`test/*.e2e-spec.ts` and the built-server suites (`*.ssr.ts(x)`) keep their places.

## Operating it

- **Don't run two API processes.** Each would have its own todos, idempotency keys and live events.
- **Don't put the admin site on the public internet.** The key protects the API, not the site.
- **Don't name a secret `VITE_…` or `EXPO_PUBLIC_…`.** Those are in files that anyone can read.
- **Don't store tokens in AsyncStorage.** It is not encrypted.
- **Do call `client.clear()` when a person signs out**, after a warning if `useWaitingChanges()` is above 0. The next person
  would otherwise see their data.
