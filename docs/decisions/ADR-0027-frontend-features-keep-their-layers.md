# ADR-0027: Frontend features keep their layers

- **Status:** Accepted (accepted 2026-12-31)
- **Decided by:** Owner: chose on 2026-12-31, when rule 60 came in with the v14 rulebook, that the features of web, admin
  and mobile keep their layers. The wording and the folder list below were written by the implementing agent from the
  code as it is; the owner did not choose them separately.
- **Related:** [ADR-0003](ADR-0003-hooks-on-the-endpoint.md), [ADR-0013](ADR-0013-offline-queue-on-mobile.md),
  [ADR-0015](ADR-0015-todos-in-each-app.md), [ADR-0019](ADR-0019-todos-context-ddd-hexagonal-cqrs.md),
  [ADR-0020](ADR-0020-clients-hexagon.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20),
  [#49](https://github.com/patelzz007/tanstack-nest-expo-starter/pull/49),
  [#50](https://github.com/patelzz007/tanstack-nest-expo-starter/pull/50), rule
  [60](../../rules/02-platforms-and-technical-stack/60-frontend-architecture-and-folder-structure.md) §2.2, §18 and §24

## Context

Rule 60 says a frontend feature should not copy the backend's `domain/`, `application/` and `infrastructure/` layers by
default. Its default feature has `components/`, `hooks/`, `api/` (`*.queries.ts`, `*.mutations.ts`,
`*.query-keys.ts`), `models/`, `utils/`, a `*-screen.tsx` and a public `index.ts`. A feature with more layers needs an
exception recorded in an ADR (§24).

The features here already have layers. Each app's todos have an `application/` folder of queries and commands
([ADR-0020](ADR-0020-clients-hexagon.md)), and the sign-in features in #50 have `application/` and `infrastructure/`.
They came from the owner asking for DDD, hexagonal architecture and CQRS on the clients as well as on the API.

Rule 60 accepts offline sync and a security-sensitive boundary as reasons for layers. The phone's todos have an offline
queue ([ADR-0013](ADR-0013-offline-queue-on-mobile.md)) and sign-in holds a session. The todos of web and admin have
neither.

## Options

| Option                                                                       | For                                                                                     | Against                                                                                                                                |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Rule 60's default feature: `api/` in place of `application/`, no other layer | What rule 60 asks; fewer folders                                                        | Undoes [ADR-0020](ADR-0020-clients-hexagon.md); the lint allowlist would be written again; the screens could reach `@repo/query` again |
| Layers only for the phone's offline queue and the sign-in session            | Every layer has a reason rule 60 names                                                  | Two shapes of feature to learn; the todos of web and admin would differ from the phone's                                               |
| **Keep the layers in every feature**                                         | One shape in every app and feature; the lint that keeps screens off `@repo/query` stays | More folders than a small feature needs; differs from rule 60's default, so a reader has to know this record                           |

## Decision

Every feature of web, admin and mobile keeps its layers. A feature has only the folders it needs from this list:

```text
apps/*/src/features/<feature>/
  index.ts               what routes and other features may import
  <feature>-screen.tsx   puts the feature together for a route
  components/            the feature's own UI
  hooks/                 React hooks of that UI
  models/                types and view models
  utils/                 pure helpers
  application/           queries and commands: the only folder of the feature that imports @repo/query
  infrastructure/        builds the feature's adapters and wires them in (its composition root), when it has any
```

- **`application/` imports only its allowlist:** its own files (`./`), `@repo/query`, `@repo/contracts` and `react`.
  It knows no screen, route, UI kit, toast, React Native or Expo.
- **Screens and components call the application's queries and commands.** They do not import TanStack Query or
  `@repo/query`.
- **`infrastructure/` is the composition root.** It builds what the application needs from the platform, such as a store
  or secure storage, and passes it in. Nothing in `application/` imports it.
- **`application/` takes the place of rule 60's `api/`.** Its `*-queries.ts` and `*-commands.ts` do the work of
  `*.queries.ts` and `*.mutations.ts`. There is no `*.query-keys.ts`: `@repo/query` makes the keys from the endpoint
  ([ADR-0003](ADR-0003-hooks-on-the-endpoint.md)), such as `api.todos.pathKey()`.
- **No domain model on the clients.** The rules of a todo are the API's
  ([ADR-0019](ADR-0019-todos-context-ddd-hexagonal-cqrs.md), [ADR-0020](ADR-0020-clients-hexagon.md)).

The rest of rule 60 still applies: a feature's public `index.ts`, no import into another feature's folders, where
`components/`, `hooks/`, `models/` and `utils/` go, its names, thin routes, and its checks.

The `no-restricted-imports` blocks in the root `vite.config.ts` hold it. Under `apps/{web,admin,mobile}/src/features/todos/**`
TanStack Query and `@repo/query` are refused, and under `features/todos/application/**` only the allowlist above may be
imported. The sign-in features get the same blocks in #50.

## Why

- The owner wants the same architecture on the clients as on the API, and one shape in every feature is easier to learn
  than two.
- The allowlist already keeps the cache library out of the screens and the toast out of what decides.
- Two of rule 60's own reasons for layers are here: the phone's offline queue and the sign-in session.

## Consequences

- **Good:** every feature has the same shape on every platform, and lint holds its imports.
- **Good:** a feature's queries and commands are tested without its screens.
- **Bad:** a small feature has more folders than rule 60 would give it.
- **Bad:** rule 60 says otherwise by default, so the project profile names this record as the exception.
- **Bad:** the lint blocks name each feature's folder. A new feature is not checked until it is added to them, as
  [ADR-0020](ADR-0020-clients-hexagon.md) says.

## Look at this again when

- A feature has a layer that only passes calls through: drop that layer from the feature.
- The lint blocks are made to match every feature: remove the last consequence above.
- Screens need to outlive TanStack Query: then the application layer needs results of its own
  ([ADR-0020](ADR-0020-clients-hexagon.md)).
