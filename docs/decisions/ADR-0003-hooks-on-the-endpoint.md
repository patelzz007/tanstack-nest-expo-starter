# ADR-0003: Hooks are called on the endpoint

- **Status:** Accepted (accepted 2026-12-31). It replaces the calling style that #20 was approved with.
- **Decided by:** Owner: "Calling them inside the model is a strict no no.. Everything should be inside the 'wrapper'
  itself."
- **Related:** [ADR-0001](ADR-0001-own-wrapper-over-rest.md), [ADR-0015](ADR-0015-todos-in-each-app.md)
- **Source:** the owner's review of [#49](https://github.com/patelzz007/tanstack-nest-expo-starter/pull/49)

## Context

The first version handed out options, and each app passed them to TanStack Query's own hooks:

```ts
import { useQuery } from "@tanstack/react-query"; // in every feature

useQuery(api.todos.byId.queryOptions({ params: { id } }));
```

So each app knew two libraries, the wrapper and the one below it, and nothing kept a feature from calling `useQuery` with
a key and a `fetch` of its own.

## Options

| Option                                                             | For                                                                                                                                         | Against                                              |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **`api.todos.byId.useQuery(input)`**                               | One import; the wrapper cannot be bypassed by habit; reads like tRPC's classic hooks                                                        | The wrapper has to offer each hook that an app needs |
| `useQuery(api.todos.byId.queryOptions(input))` (the first version) | Works with every hook of TanStack Query, new ones too; what [tRPC recommends today](https://trpc.io/docs/client/tanstack-react-query/setup) | Each feature imports TanStack Query                  |

## Decision

Features call the hooks on the endpoint. App code does not import from `@tanstack/react-query`. `queryOptions` stays for
code that is not a component, such as a route's loader, where a hook cannot be called.

The hooks are on a constant, `import { api } from "@repo/query"`, and find their client through the provider. Hooks on the
result of another hook, `useApi().todos.byId.useQuery()`, are refused by the React compiler and by `vp lint`: "Hooks must
be the same function on every render". The client has an `api` as well, with everything that is not a hook.

A lint rule refuses TanStack Query in `apps/*/src`, except its devtools.

## Consequences

- **Good:** a feature has one thing to learn and one import. Replacing or updating TanStack Query is work in one package.
- **Bad:** a hook or type that the wrapper does not pass on has to be added there first.
- **Bad:** tRPC went the other way. It calls its hook style "classic, deprecated", because options work with TanStack
  Query's own hooks. We accept that, because a single entry point matters more here than following tRPC.
- **Bad:** examples from TanStack Query's own documentation have to be translated.

## Look at this again when

- Features often need something from TanStack Query that the wrapper does not offer.
