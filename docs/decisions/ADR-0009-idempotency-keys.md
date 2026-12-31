# ADR-0009: POST, PATCH and DELETE carry an idempotency key

- **Status:** Accepted (proposed and accepted 2026-12-30; DELETE added while building the offline queue)
- **Decided by:** Plan
- **Related:** [ADR-0012](ADR-0012-no-retries-by-default.md), [ADR-0013](ADR-0013-offline-queue-on-mobile.md),
  [ADR-0016](ADR-0016-in-memory-storage.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20),
  [#21](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/21)

## Context

When a connection drops, the client does not know whether its change arrived. Sending it again may add a second todo. Not
sending it again may lose the first. A phone meets this daily.

## Options

| Option                                          | For                                            | Against                                                             |
| ----------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------- |
| **A key per change, remembered by the API**     | Sending again is safe for every kind of change | The API has to store its answers                                    |
| Never send a change again                       | Nothing to build                               | No offline queue; the user has to check and repeat                  |
| Only IDs chosen by the client. **Not compared** | No store                                       | Solves adding only, and the second attempt answers "already exists" |

## Decision

The client makes one UUID per change and sends it as `Idempotency-Key`: the same for each attempt, and after a restart of
the phone. The API remembers its answer for 24 hours and repeats it.

- The same key with different content is refused with 409, `IDEMPOTENCY_KEY_REUSED`.
- A failed change is not remembered, so it can be tried again with the same key.
- Two requests with one key at the same moment run the change once.
- PUT has no key: replacing a record twice gives the same record.
- DELETE has one, which the issue did not ask for. Without it, the second attempt finds nothing and reports a failure for
  something that worked.

## Consequences

- **Good:** screens do nothing for it. The client adds the key, and the API's handler decorator honours it.
- **Bad:** the keys are in memory. After a restart of the API a repeated change is made again.
- **Bad:** a phone that comes back after more than 24 hours is not protected either.
- **Bad:** a key is not tied to a user. Add the user to it together with sign-in.
- **Bad:** repeating the admin's "restore" (a PUT) says that the todo is not in the trash.

## Look at this again when

- There is a database: store the key in the same transaction as the change.
