# @repo/query

Reads and changes the API's data, called the way tRPC is: `api.todos.list.useQuery()`. It holds everything the apps know
about TanStack Query, HTTP, the cache and being offline. The types come from `@repo/contracts`, so nothing is declared twice.

```tsx
import { api } from "@repo/query";

const { data, error } = api.todos.byId.useQuery({ params: { id } });
const { mutate } = api.todos.update.useMutation();

mutate({ params: { id }, body: { done: true } }); // shown at once, taken back if the server refuses
```

- **[Use the API in a screen](../../docs/guides/use-the-api.md)**: every feature with code
- **[Add a resource](../../docs/guides/add-a-resource.md)**: from the contract to web and mobile
- **[Dos and don'ts](../../docs/guides/dos-and-donts.md)**
- **[Run, deploy and troubleshoot](../../docs/guides/run-deploy-and-troubleshoot.md)**
- **[Why it is built this way](../../docs/decisions/README.md)**

## Structure

| Import                | Runs on         | Contains                                                        | Who may import it |
| --------------------- | --------------- | --------------------------------------------------------------- | ----------------- |
| `@repo/query`         | Everywhere      | `api` with its hooks, the client, `ApiProvider`, `RequestError` | Every app         |
| `@repo/query/router`  | Browser, server | `connectRouter`: sends what the server fetched to the browser   | Web, admin        |
| `@repo/query/proxy`   | Server          | `forwardToApi`: the `/api` route                                | Web, admin        |
| `@repo/query/offline` | Phone           | The stored cache, the queue of changes, `OfflineProvider`       | Mobile            |
| `@repo/query/admin`   | Browser, server | `adminApi` and its client                                       | Admin only        |

The API does not import this package.

| Folder     | Holds                                                                         |
| ---------- | ----------------------------------------------------------------------------- |
| `src`      | The code. A new endpoint needs one line in `api.ts` and one in `api-hooks.ts` |
| `examples` | The code of the guides, type-checked and tested                               |
| `test`     | The fakes and fixtures that this package's tests and the apps' tests use      |

Each test sits in a `__tests__/` folder beside the code it tests, such as `src/transport/__tests__/http.test.ts`
(rule 11). The build reads `tsconfig.build.json`, which leaves them out of `dist`.

### Inside `src`

The package is hexagonal ([ADR-0020](../../docs/decisions/ADR-0020-clients-hexagon.md)). Reads are queries and changes
are commands, each in its own folder: `api.todos.list.useQuery()` reads, and `api.todos.update.useMutation()` asks the
server for a change. The core (the calls, the cache, the offline queue and the streams) depends only on the ports in
`src/ports.ts`. It imports no adapter, nothing of React Native or Node, and no router. Each platform's adapters are
chosen where a client is made:

```text
an app's features/<name>/application   queries, commands, cache: the part of a feature that imports this package
        │
queries/ · commands/                   the calls and hooks an app uses
        │
transport/ · cache/ · offline/         the core, which uses only ports.ts
        ▲
adapters/ · router/ · proxy/           browser and server render; a phone's come from apps/mobile/src/runtime
```

| In `src`                                                              | Holds                                                                                         |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `ports.ts`                                                            | What the core needs: `fetch`, headers, storage, connectivity, app state, IDs, failure reports |
| `adapters/`                                                           | The adapters of a browser and a server render. A phone's are in `apps/mobile/src/runtime`     |
| `api-client.ts`, `admin/admin-client.ts`, `offline/offline-client.ts` | Where a client is made: each port the app left open gets its adapter                          |
| `queries/`                                                            | The reads (GET and QUERY) and the streams: their calls, their hooks, `useCached`              |
| `commands/`                                                           | The changes (POST, PUT, PATCH, DELETE and uploads): their calls and their hooks               |
| `transport/`                                                          | From the contract to HTTP: requests, batches and streams, over the `fetch` port               |
| `cache/`                                                              | TanStack Query as the cache: changes shown over what the server last said                     |
| `offline/`                                                            | The stored cache and the queue of waiting changes, over the storage port                      |
| `router/`, `proxy/`                                                   | Adapters that use the core: the router's server rendering, and the `/api` route               |

TanStack Query is the cache, not the source of truth: the API decides, and its answer replaces whatever was shown.
Lint holds the boundaries: the core may not import an adapter, the router, React Native, Expo or `node:`, and inside
each app's `features/todos` only the `application/` folder may import `@repo/query`. Add a new feature to those lint
globs, as [Add a resource](../../docs/guides/add-a-resource.md) shows.

## Getting started

```sh
pnpm --filter @repo/query build
pnpm --filter @repo/query test
pnpm --filter @repo/query typecheck   # also the examples
```

The apps use the build in `dist`. `pnpm dev` rebuilds it when you save.

## Key conventions

| What                | Default                                                                           |
| ------------------- | --------------------------------------------------------------------------------- |
| Fresh for           | 30 seconds                                                                        |
| Retries             | 0. `retry: 2` asks for two. Never after a 4xx                                     |
| A change            | Is shown at once if an update is registered, and refreshes its resource when done |
| A failed change     | Calls the client's `onChangeFailed`, which shows the toast                        |
| Calls of one moment | Travel as one request, at most ten                                                |
| A call may take     | 30 seconds, and a batch of changes longer. Uploads and streams have no limit      |

- Only this package imports TanStack Query. `pnpm lint` checks it.
- Nothing here knows how a feature's screens use the cache. What a change does to it is in the app.
- General rules: [rules](../../rules/README.md).

This package reads no environment variables. The apps pass in the addresses and keys; see
[the list](../../docs/guides/run-deploy-and-troubleshoot.md#environment-variables).
