# ADR-0001: Our own tRPC-style wrapper over the REST API

- **Status:** Accepted (proposed and accepted 2026-12-30)
- **Decided by:** Owner: keep the REST API, and call it the way tRPC is called. The names of the calls are the owner's too.
- **Related:** [ADR-0002](ADR-0002-contracts-package.md), [ADR-0003](ADR-0003-hooks-on-the-endpoint.md),
  [ADR-0007](ADR-0007-query-method-for-searches.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20),
  [#22](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/22)

## Context

Web, admin and mobile all need the API's data. Without something shared, each screen repeats the URL, the cache key, the
parsing, the error handling and the server prefetching, and each repeats them slightly differently.

The API is NestJS with real HTTP methods, and the owner wanted to keep that. The owner also wanted the calling style of
tRPC: `api.todos.list…`, with types that come from the server.

## Options

| Option                                            | For                                                            | Against                                                                                                      |
| ------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Our own wrapper, types from shared contracts**  | tRPC's calling style, REST on the wire, all six methods        | About 2,400 lines of our own to maintain                                                                     |
| tRPC                                              | Maintained by others, well known                               | [Sends only GET and POST](https://trpc.io/docs/rpc), so PUT, PATCH, DELETE and QUERY are lost; replaces REST |
| A client generated from OpenAPI. **Not compared** | No hand-written client; also serves clients in other languages | A generation step and generated files; the document is made from the contracts, so it would be a second copy |
| `fetch` with TanStack Query in each app           | Nothing to build                                               | The repetition above                                                                                         |

## Decision

`packages/query` builds one object from the contracts, `api.<resource>.<action>`. It uses TanStack Query for caching and
plain `fetch` for sending. tRPC is not installed.

## Why

- tRPC cannot keep the HTTP methods, which was the owner's first condition.
- The API stays an ordinary REST API: `curl`, Swagger and a client that knows nothing about this package all work.
- Behaviour that must be the same everywhere (idempotency keys, batching, undoing a refused change, the offline queue)
  has one place.

## Consequences

- **Good:** a wrong path, input or field fails to compile, in the API and in the apps.
- **Good:** the wire format is visible in the network tab.
- **Bad:** we fix its bugs ourselves, and a new TanStack Query version may need work here.
- **Bad:** someone who knows tRPC finds small differences: input is `{ params, query, body }`, not one object.
- **Bad:** a client in another language gets no types from it. Swagger at `/docs` is there for that.

## Look at this again when

- A client outside this repository needs the API: then compare a generated client properly.
- tRPC learns to send other methods.
