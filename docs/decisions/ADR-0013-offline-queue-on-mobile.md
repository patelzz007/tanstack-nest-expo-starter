# ADR-0013: Only mobile works offline, with AsyncStorage

- **Status:** Accepted (proposed and accepted 2026-12-30)
- **Decided by:** Owner: AsyncStorage, 14 days, and that changes made offline are sent later. That web does not queue is
  the plan's, and was reported to the owner as a difference.
- **Related:** [ADR-0009](ADR-0009-idempotency-keys.md), [ADR-0011](ADR-0011-optimistic-updates.md),
  [ADR-0012](ADR-0012-no-retries-by-default.md)
- **Source:** [#24](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/24),
  [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20), "Mobile"

## Context

A phone loses its connection in a lift, a train or a cellar, and people keep using the app. Closing the app must not lose
what they did.

## Options

| Option                                           | For                                                     | Against                                                                              |
| ------------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **AsyncStorage**                                 | Works in Expo Go; TanStack Query has a persister for it | One text per key; Android cannot read back an entry of more than 2 MB; not encrypted |
| MMKV, or SQLite. **Not compared**                | Faster; no such limit                                   | A native module, which means a build of our own instead of Expo Go for MMKV          |
| Queue on web too, in IndexedDB. **Not compared** | The same behaviour everywhere                           | A tab can be closed for good, and two tabs would share one queue                     |

## Decision

- Results stay for 14 days, and at most the 50 newest are stored. After a restart they are shown and fetched again.
- A change made offline is shown, stored and sent on reconnect, one at a time, in the order it was made.
- A refused change is undone and reported, and the later ones still go.
- An endpoint says in its contract whether it may wait (`queueable`). Uploads and admin calls may not. Neither may sign
  in, passwords, two-factor and deleting an account, once those exist.
- In a browser, a change made while offline fails at once with "You are offline".

## Consequences

- **Good:** the Android emulator run passed: edits offline, a force-stop, a restart, and sending in order.
- **Good:** when the storage is full, stored results are dropped before changes are, because results can be fetched again.
- **Bad:** AsyncStorage is not encrypted. Tokens do not belong in it.
- **Bad:** a change that is always answered with a 502 holds back all later ones. The banner then says "Sending…".
- **Not tested:** iOS, and a real phone.

## Look at this again when

- Stored data becomes private or large, or people ask to work offline in the browser.
