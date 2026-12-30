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
| `test`     | The tests, and the fakes that the apps' tests use as well                     |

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
