# ADR-0016: The demo's data is held in memory

- **Status:** Accepted (proposed and accepted 2026-12-30). Meant to be temporary.
- **Decided by:** Plan. The database is a later piece of work, in
  [#35](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/35).
- **Related:** [ADR-0006](ADR-0006-server-sent-events.md), [ADR-0009](ADR-0009-idempotency-keys.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20), "Demo"

## Context

The wrapper had to be shown working before PostgreSQL is connected.

## Options

| Option                                           | For                                     | Against                                            |
| ------------------------------------------------ | --------------------------------------- | -------------------------------------------------- |
| **Memory, filled from a JSON file at the start** | No setup; running the app edits no file | Everything is lost when the API restarts           |
| Write changes to the JSON file                   | Survives a restart                      | Using the demo would change a file that git tracks |
| Wait for the database                            | The real thing                          | The wrapper would have waited for it               |

## Decision

The todos, the trash, the activity log, the idempotency keys and the live events are in the memory of one API process.

| What                        | At most          | When it is full                                            |
| --------------------------- | ---------------- | ---------------------------------------------------------- |
| Todos                       | 1,000            | Adding is refused with a 409                               |
| Trash                       | 1,000            | The earliest deleted todo goes for good                    |
| Activity                    | 1,000            | The oldest entry goes                                      |
| Idempotency keys            | 10,000, 24 hours | The oldest finished one goes                               |
| Open streams, each endpoint | 500              | The next is refused with a 503, and the client tries again |

## Consequences

- **Good:** `pnpm dev` works right after `pnpm install`.
- **Bad:** run exactly one API process. With two, each would have its own todos, keys and events.
- **Bad:** a deployment resets the data.
- What replaces it: `TodosRepository`, `TodoTrash` and `ActivityLog` for the data, `IdempotencyStore` for the keys, and
  `TodoEvents` with a broker such as Redis or Valkey for the events. Contracts, controllers and clients stay.

## Look at this again when

- PostgreSQL is connected. Do not put anything a person cares about in the API before that.
