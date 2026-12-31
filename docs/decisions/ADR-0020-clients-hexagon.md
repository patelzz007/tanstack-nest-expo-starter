# ADR-0020: The clients are hexagonal too: ports in `@repo/query`, an application layer in each app's todos

- **Status:** Accepted (accepted 2026-12-31)
- **Decided by:** Owner: asked for DDD, hexagonal architecture and CQRS in the TanStack Query wrapper and the todos as
  well as in the API. How that is done below was proposed by the implementing agent during the work; the owner did not
  choose it separately.
- **Related:** [ADR-0001](ADR-0001-own-wrapper-over-rest.md), [ADR-0003](ADR-0003-hooks-on-the-endpoint.md),
  [ADR-0011](ADR-0011-optimistic-updates.md), [ADR-0013](ADR-0013-offline-queue-on-mobile.md),
  [ADR-0015](ADR-0015-todos-in-each-app.md), [ADR-0019](ADR-0019-todos-context-ddd-hexagonal-cqrs.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20),
  [#49](https://github.com/patelzz007/tanstack-nest-expo-starter/pull/49), rules
  [54](../../rules/01-architecture-and-domain-modeling/54-hexagonal-architecture-and-dependency-boundaries.md) and
  [56](../../rules/01-architecture-and-domain-modeling/56-selective-cqrs-and-read-models.md)

## Context

`@repo/query` runs in a browser, in a server render and on a phone. What it needs from the platform could already be
passed in, but it was declared in several files and given its default where it was used, such as `crypto.randomUUID`
inside `createApiClient`. The hooks of the reads and of the changes were together in `hooks.ts`.

In the apps, each todos feature kept its reads, changes and cache in a `model/` folder, but several screens imported
`@repo/query` as well, and the code that reported failed changes on web and admin called the toast itself. Nothing kept
the decisions of the feature (which endpoint answers, the options a route's loader shares with the screen, how several
failures are told together) apart from the screens.

## Options

| Option                                                                   | For                                                                                   | Against                                                                                                  |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Ports in `@repo/query`, and an application layer in each app's todos** | The core is the same on every platform; a screen asks for a use case, not an endpoint | More files; a screen's result is still TanStack Query's                                                  |
| Screens keep calling `api` directly                                      | Fewest files, and what [ADR-0003](ADR-0003-hooks-on-the-endpoint.md) shows            | The repetition above; a toast or a router can creep into what decides                                    |
| A domain model of the todos in each app                                  | Rules could be checked before a request                                               | A second copy of the API's rules in three apps, which drifts; the API decides anyway                     |
| Results of our own instead of TanStack Query's                           | Screens would not know the library at all                                             | A second set of types for loading, errors and pages, and every TanStack feature to wrap again. Not tried |

## Decision

```text
apps/*/src/features/todos       screens: components; how to tell the person (toasts, words)
        │
        ▼
features/todos/application      todo-queries.ts, todo-commands.ts, todo-cache.ts, report-failures.ts (web, admin)
        │
        ▼
@repo/query                     queries/ (GET, QUERY, streams) · commands/ (POST, PUT, PATCH, DELETE, uploads)
        │                       transport/ · cache/ · offline/, which use only ports.ts
        ▲
adapters                        adapters/standard.ts (browser, server render) · apps/mobile/src/runtime (phone)
                                router/ and proxy/ · chosen in api-client.ts, admin/admin-client.ts, offline-client.ts
```

- **The core uses only ports.** `src/ports.ts` names what it needs: `fetch`, headers, storage, connectivity, app state, IDs
  and failure reports. A browser and a server render get `adapters/standard.ts`; a phone passes its own from
  `apps/mobile/src/runtime/phone-adapters.ts`. The three places where a client is made fill in the ports an app left
  open. Time and the router are deliberately not ports: the cache stamps its data with TanStack Query's own `Date.now`,
  and the core never calls a router.
- **Reads are queries and changes are commands**, in `src/queries` and `src/commands`. What apps call did not change:
  `api.todos.list.useQuery()` reads and `api.todos.update.useMutation()` asks for a change.
- **Each app's todos have an application layer.** `application/todo-queries.ts` holds the reads and what is worked out
  from them, `application/todo-commands.ts` the changes, and `application/todo-cache.ts` what both do to the cache.
  Admin adds `admin-queries.ts`, `admin-commands.ts` and `export-todos.ts`. Screens and routes call these. Inside the feature,
  only this folder imports `@repo/query`.
- **What the person is told is a port of the screens.** On web and admin, `useUpdateTodos` and `useRemoveTodos` take a
  `ReportFailedChanges`, which the screen passes in as `toastFailedChanges` in `utils/failed-changes.ts`. On the phone, the
  runtime implements the client's failure port and names a change with the screens' words in `utils/todo-failures.ts`. The
  application layer knows no toast and no copy.
- **No domain model on the clients.** The rules of a todo are the API's ([ADR-0019](ADR-0019-todos-context-ddd-hexagonal-cqrs.md)).
  What a screen disables, such as a locked todo, is only a hint, and what the cache shows before an answer is a guess
  that the answer replaces ([ADR-0011](ADR-0011-optimistic-updates.md)).

Lint rules in `vite.config.ts` hold it:

| Files                                                                  | May import                                                                            |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `packages/query/src/**`                                                | No React Native, Expo, `node:`, TanStack Router, or `adapters/`, `router/`, `proxy/`  |
| `adapters/`, `router/`, `proxy/` and the three places a client is made | No React Native, Expo or `node:`                                                      |
| `apps/{web,admin,mobile}/src/features/todos/**`                        | No TanStack Query and no `@repo/query`                                                |
| `apps/{web,admin,mobile}/src/features/todos/application/**`            | Only its own files (`./`), `@repo/query`, `@repo/contracts` and `react`: an allowlist |

The last rule is an allowlist, so that an alias path or a UI kit added later is refused without a new pattern.

## What changed in the older records

[ADR-0015](ADR-0015-todos-in-each-app.md) says that about 320 lines of `model/` are the same in web and admin. That folder
is now `application/`, and the repetition is still there. ADR-0015's decision stands, so it is not superseded.

## Why

- The core runs on every platform without knowing which, and a test passes fakes for the ports.
- A screen names what the person wants, such as `useRemoveTodos(toastFailedChanges)`, and the feature decides once how
  that is done.
- Putting the rules on the clients as well would be a second authority, and the API's answer would still replace it.

## Consequences

- **Good:** a screen of the todos cannot import TanStack Query, `@repo/query`, or put a toast into what decides: lint
  refuses it.
- **Good:** the feature's queries and commands are tested without its screens, as in
  [application.test.tsx](../../apps/web/src/features/todos/application/__tests__/application.test.tsx).
- **Bad:** screens still see TanStack Query's results: `ReadResult` and `PagesResult` are `UseQueryResult` and
  `UseInfiniteQueryResult`, with `isPending`, `refetch` and `fetchNextPage`. Changing the cache library would reach the
  screens.
- **Bad:** the application layers of web and admin are nearly the same, as [ADR-0015](ADR-0015-todos-in-each-app.md)
  accepted.
- **Bad:** only the todos have an application layer. The health card, the offline banner, the root route and the files
  that make the client still import `@repo/query` directly, and the app rules name `features/todos`: a new feature is
  not checked until its folder is added to those globs.

## Look at this again when

- A second feature is added to an app: add it to the lint globs, or make them match every feature.
- Screens need to outlive TanStack Query: then give the application layer results of its own.
- A rule really has to be checked on the client before a request, such as offline on the phone. Even then, the API
  decides.
