# @repo/query

TanStack Query over the REST API, called the way tRPC is: `api.<resource>.<action>`. The types come from
`@repo/contracts`, so nothing is declared twice.

| Entry                 | For                                                             |
| --------------------- | --------------------------------------------------------------- |
| `@repo/query`         | The client, `ApiProvider`, `useApi` and `useSubscription`       |
| `@repo/query/offline` | A phone: the stored cache and the queue of changes made offline |
| `@repo/query/admin`   | The client with the admin calls as well                         |
| `@repo/query/proxy`   | Server only: the `/api` route of a web app                      |

The apps run on the built `dist` of this package and of the contracts. `pnpm dev` rebuilds it on save.

## Calling an endpoint

```tsx
const api = useApi();

// Reads
useQuery(api.todos.byId.queryOptions({ params: { id } }));
useInfiniteQuery(api.todos.list.infiniteQueryOptions({ query: { limit: 20 } }));
useQuery(api.todos.search.queryOptions({ body: { text: "milk" } })); // sent with the QUERY method

// Changes
const update = useMutation(api.todos.update.mutationOptions());
update.mutate({ params: { id }, body: { done: true } });

// Live events
useSubscription(api.todos.changes.subscriptionOptions({}, { onData }));

// Keys, for refreshing by hand
queryClient.invalidateQueries({ queryKey: api.todos.pathKey() });
```

Input is `{ params, query, body }`, each only where the endpoint has it. Outside a component, such as in a route
loader, take `api` from the client and use `call` or `queryClient.ensureQueryData`.

## Defaults

- Data is fresh for 30 seconds.
- Nothing is retried unless the call asks (`retry: 2`), and a 4xx never is.
- A change invalidates its resource's queries when it settles.
- A failed change calls the client's `onChangeFailed`, which shows the toast. A call turns that off with
  `toast: false`.
- POST, PATCH and DELETE carry an `Idempotency-Key`, so sending one again changes nothing twice.
- Calls made in the same tick travel as one `POST /batch`. A call turns that off with `batch: false`.

## Showing a change before the server confirms it

Register it once per client, right after creating it. It also applies to changes restored after a restart.

```ts
registerOptimisticUpdate(api.todos.remove, (cache, { input: { params } }) => removeTodo(cache, api, params.id));
```

A single call opts out with `optimistic: false`.

## Adding an endpoint

1. **Describe it** in `packages/contracts/src/contract.ts` with `defineHttp`, `defineStream` or `defineUpload`: method,
   path, the input parts it reads and the output (`item(schema)` or `page(schema)`). Set `queueable` to whether a phone
   may hold the change until it is online. An admin-only endpoint goes in `admin.ts` instead.
2. **Add its line** in `src/api.ts` (`src/admin/` for an admin endpoint). The compiler asks for it.
3. **Handle it** in `apps/api` with `@HttpHandler(contract.<resource>.<action>)`, `@StreamHandler` or
   `@UploadHandler`. The handler takes `EndpointRequestInput<...>`; a wrong input or result fails to compile.
4. **Call it** as above.

The web apps' `/api` proxy forwards every path in the contract it is given, so it needs no change. A stream that shares
a path shape with an `/:id` route must be declared before it in the controller.
