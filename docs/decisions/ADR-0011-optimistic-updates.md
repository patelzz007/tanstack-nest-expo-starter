# ADR-0011: Changes are shown at once, and the last write wins

- **Status:** Accepted (proposed and accepted 2026-12-30)
- **Decided by:** Owner: the last write wins. How a change is shown and undone is the plan's.
- **Related:** [ADR-0009](ADR-0009-idempotency-keys.md), [ADR-0013](ADR-0013-offline-queue-on-mobile.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20), "Mutations and retries" and "Mobile"

## Context

Waiting for the server before a todo is ticked feels slow, and offline it would never be ticked. But what is shown early
may be refused, and two people may change one todo at the same time.

## Options for showing and undoing

| Option                                                                     | For                                  | Against                                                                                |
| -------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------- |
| **Keep the server's version, and apply the pending changes on top**        | Undoing one change leaves the others | More code of our own                                                                   |
| A snapshot per change, put back when it fails (TanStack Query's usual way) | Short and well known                 | Wrong with two pending changes to one record: undoing the first also undoes the second |
| Wait for the server                                                        | Nothing to undo                      | Slow, and useless offline                                                              |

## Options when two people change one record

| Option                                                    | For                      | Against                                                                |
| --------------------------------------------------------- | ------------------------ | ---------------------------------------------------------------------- |
| **The last write wins**                                   | Nothing to ask the user  | The earlier change is overwritten, and nobody is told                  |
| Refuse with 409 when the record changed. **Not compared** | Nothing is lost silently | Each screen needs a way to compare and choose; hard after days offline |

## Decision

- What a change does to the cache is registered once per endpoint, not per screen, so that it also works for a change
  that a phone restored after a restart.
- It is on for every call of an endpoint that has a registered update. `optimistic: false` waits for the server.
- When a change settles, the resource is fetched again, so a wrong guess corrects itself.
- The API does not check what the client saw last. The later change is stored.

## Consequences

- **Good:** ticking five todos quickly, with one refused, takes back only that one.
- **Good:** `PATCH` sends only the fields that changed, so two people who change different fields both keep their change.
- **Bad:** `PUT` replaces everything. Someone who saves an old form overwrites what was changed since.
- **Bad:** a phone that was offline for days can overwrite newer work. This is accepted for todos. It would be wrong for
  stock, money or a document.
- **Bad:** the update has to be written by hand, and must follow the API's own rules for order and filters.

## Look at this again when

- A record is added for which overwriting is a real loss. Give that record a version and refuse an outdated change.
