# ADR-0019: The todos are a bounded context with DDD, hexagonal layers and CQRS on `@nestjs/cqrs`

- **Status:** Accepted (accepted 2026-12-31)
- **Decided by:** Owner: asked for DDD, hexagonal architecture and CQRS in the todos, and chose `@nestjs/cqrs` 12.2 over
  plain handler classes. The owner also asked to keep a handler for each of the six reads. The layout, the ports and the
  other rules below were proposed by the implementing agent during the work; the owner did not choose them separately.
- **Related:** [ADR-0002](ADR-0002-contracts-package.md), [ADR-0004](ADR-0004-response-envelopes.md),
  [ADR-0006](ADR-0006-server-sent-events.md), [ADR-0016](ADR-0016-in-memory-storage.md),
  [ADR-0020](ADR-0020-clients-hexagon.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20),
  [#49](https://github.com/patelzz007/tanstack-nest-expo-starter/pull/49), rules
  [54](../../rules/01-architecture-and-domain-modeling/54-hexagonal-architecture-and-dependency-boundaries.md),
  [55](../../rules/01-architecture-and-domain-modeling/55-domain-driven-design-and-hexagonal-integration.md) and
  [56](../../rules/01-architecture-and-domain-modeling/56-selective-cqrs-and-read-models.md)

## Context

The todos have rules of their own: a locked todo cannot be changed or deleted by anyone but an administrator, a todo in
the trash can only be restored or deleted for good, and a title has 1 to 200 characters. Every change is written to an
activity log and announced on a live stream. Before this record, `TodosService` and `AdminService` checked those rules,
wrote to the log and the stream, and threw the HTTP errors, beside `TodosRepository` and `TodoTrash` for the storage. A
rule could not be tested without the log, the stream and an HTTP error.

## Options

| Option                                                            | For                                                                                        | Against                                                                              |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| **Domain, application, adapters and controllers; `@nestjs/cqrs`** | Rules in one class with no framework; every use case runs without HTTP; NestJS's own buses | A new dependency; more files than a service; the bus hides which handler runs        |
| The same layers, with plain handler classes                       | No dependency; a call goes straight to its handler                                         | Our own dispatching and event fan-out to write and test. The owner chose the library |
| Keep the services                                                 | Fewest files                                                                               | Rules, storage, log, stream and HTTP stay mixed, which the owner asked to end        |

## Decision

`apps/api/src/contexts/todos` is one bounded context in four layers. Each depends only on the layers inside it, and
`todos.module.ts` is the composition root: the one place that binds each port to its adapter.

```text
presentation/http   controllers send one command or query; an interceptor turns failures into API errors
        │
application         9 commands, 6 queries, 2 event handlers (log, stream), and the ports they need
        │
domain              Todo (aggregate root), TodoTitle, the events and the rule errors. Plain TypeScript
        ▲
infrastructure      in-memory adapters of the ports, record mapping, the RxJS change stream
```

- **The aggregate owns the rules.** `Todo` locks, unlocks, moves to the trash, restores and purges, and refuses what the
  rules forbid with a `TodoRuleError`. It records each change as a domain event, which the handler takes with
  `pullEvents()` after storing the todo. It has no clock: the moment is passed in.
- **Commands return the whole todo.** Pure CQRS has commands return nothing. The contract answers a change with the todo
  as stored, and the clients replace what they showed with it ([ADR-0011](ADR-0011-optimistic-updates.md)), so the
  handlers return it.
- **The ports are synchronous.** Each method finishes before it returns, so a use case that reads, checks and writes
  cannot be interleaved with another one in the one API process. A database will need asynchronous ports, a transaction
  around each use case, and an outbox for the log and the stream.
- **Side effects go through the `EventBus`, synchronously and in-process.** `@nestjs/cqrs` neither awaits an event handler
  nor passes on what it throws. With synchronous adapters the log is written, and then the change is announced, before
  the command answers; `todo-commands.spec.ts` checks that order. What a handler throws is only logged, and the change
  stands.
- **The contract's types are the read models.** Queries and results use `Todo`, `Page`, `TrashedTodo` and the rest from
  `@repo/contracts`, imported as types only, instead of interfaces that repeat them. Validating and encoding stay at
  the edge.
- **Every read has its own thin handler**, also where it only calls a reader, so that each of the six reads looks the
  same. The owner asked for this.
- **Capacity limits stay in the adapters.** The 1,000 todos, the size of the trash and of the log are limits of keeping
  them in memory ([ADR-0016](ADR-0016-in-memory-storage.md)), not rules of a todo. The repository answers `hasRoom()`,
  and the handler refuses a full list with a `TodoUseCaseError`.

Lint rules in `vite.config.ts` hold the direction for every context under `apps/api/src/contexts`:

| Layer             | May not import                                                                               |
| ----------------- | -------------------------------------------------------------------------------------------- |
| `domain/`         | Anything outside its own folder: no framework, RxJS, Zod, contracts, Node or outer layer     |
| `application/`    | `infrastructure/`, `presentation/`, `platform/`, `node:` or Zod; the contracts only as types |
| `infrastructure/` | `presentation/`                                                                              |
| `presentation/`   | `infrastructure/`: a controller sends a command or a query, or injects a port                |

## What changed in the older records

[ADR-0016](ADR-0016-in-memory-storage.md) names what a database would replace as `TodosRepository`, `TodoTrash`,
`ActivityLog` and `TodoEvents`. Those classes are gone. A database now replaces the adapters of the ports `TodoRepository`,
`TodoReader`, `TrashRepository`, `TrashReader`, `OverviewReader`, `ActivityLog` and `ActivityReader`, and a broker the
adapter of `TodoChangePublisher` and `TodoChangeFeed`. `IdempotencyStore` is unchanged. ADR-0016's decision stands, so
it is not superseded.

## Why

- The rules can be read in one file, `domain/todo.ts`, and are tested without NestJS.
- Every use case can be run and tested on the real buses with fake ports, without HTTP.
- Moving to PostgreSQL changes the adapters and the module, not the domain, the handlers or the controllers.

## Consequences

- **Good:** every response, status, error, event, header and limit stayed as it was: the end-to-end tests passed without
  a change when the services were replaced.
- **Good:** a broken rule, a failed use case and an unreadable stored record are told apart: the first two are answered
  with their contract code, the last as an internal error (500).
- **Bad:** 61 files, tests included, where there were 14. A small change to the todos touches more of them.
- **Bad:** the domain keeps its own copy of the 200-character title limit, because it may not import the contract. A
  test fails when the two disagree.
- **Bad:** the event bus would let an asynchronous or failing side effect go by without a word. The ports say that
  theirs must be synchronous and must not fail, but only review holds a new event handler to that.
- **Bad:** sending a command through the bus hides which handler runs. The handlers are named after their commands, and
  `todo-handlers.ts` lists all of them.

## Look at this again when

- PostgreSQL is connected ([#35](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/35)): the ports become
  asynchronous, each use case needs a transaction, and the log and the stream need an outbox written in it.
- A second context is added. It gets a `domain/` only if it has rules of its own (rule 55); the other layers keep HTTP,
  use cases and storage apart either way, as [Add a resource](../guides/add-a-resource.md) shows.
- An event handler has to do slow or remote work. That belongs in a queue or an outbox, not on the event bus.
