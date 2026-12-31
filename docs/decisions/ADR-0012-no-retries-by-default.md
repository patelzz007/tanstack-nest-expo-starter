# ADR-0012: Nothing is retried unless the call asks

- **Status:** Accepted (proposed and accepted 2026-12-30)
- **Decided by:** Owner: 0 by default, set per call where wanted
- **Related:** [ADR-0009](ADR-0009-idempotency-keys.md), [ADR-0013](ADR-0013-offline-queue-on-mobile.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20), "Mutations and retries"

## Context

TanStack Query retries a failed query three times with growing pauses, which is about seven seconds in which the screen
still looks as if it is loading. An early draft of the issue had two answers on this, "0 by default" and "reads twice".
The owner settled it at 0.

## Options

| Option                           | For                                    | Against                                        |
| -------------------------------- | -------------------------------------- | ---------------------------------------------- |
| **0, and a number per call**     | A failure shows at once, with a button | A short hiccup is visible to the user          |
| Reads twice, changes never       | Hides short hiccups                    | A broken API looks slow for longer             |
| TanStack Query's own three times | Nothing to decide                      | As above, longer; and it repeats a 404 as well |

## Decision

`retry` is 0 and takes a number. A 4xx is never retried, whatever the number: the server understood the request and said
no. Every screen shows a failed query with a "Try again" button.

One exception: a change that waits in a phone's queue is sent again without a limit while nobody has decided about it. That
covers no answer, a 429, and a 502, 503 or 504. A 500 is a decision, so it counts as refused unless the call set `retry`.

## Consequences

- **Good:** problems are visible while developing, instead of hidden behind a second attempt.
- **Good:** an API that is in trouble does not get three times the traffic.
- **Bad:** each screen must have an error state with a way to try again.
- **Bad:** the exception goes against the sentence "never for a 4xx" in #20, for a 429 only. Dropping a change made
  offline because the API was busy would be worse.

## Look at this again when

- Logs show many failures that a second attempt would have solved.
