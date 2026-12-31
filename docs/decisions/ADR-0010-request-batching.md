# ADR-0010: Calls of the same moment travel as one request

- **Status:** Accepted (proposed and accepted 2026-12-30)
- **Decided by:** Owner, who asked for batching as tRPC has it. The issue notes that the gain is small over HTTP/2.
- **Related:** [ADR-0005](ADR-0005-api-proxy.md), [ADR-0009](ADR-0009-idempotency-keys.md)
- **Source:** [#44](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/44)

## Context

A screen that opens often makes several calls at once, and deleting ten selected todos makes ten.

## Options

| Option                  | For                                                           | Against                                                     |
| ----------------------- | ------------------------------------------------------------- | ----------------------------------------------------------- |
| **One `POST /batch`**   | Fewer requests; this matters most over HTTP/1.1 and on phones | The answers arrive together; the network tab shows one line |
| A request for each call | Simple; each answer arrives as soon as it is ready            | More requests                                               |

## Decision

Calls made in the same moment go as one request, at most ten. A single call is sent as an ordinary request. Reads and
changes go in separate batches. The API runs each call through its normal route, so validation, keys and errors work as
they do alone, and one failed call does not fail the others.

Never in a batch: live streams, uploads, admin calls, and changes from a phone's offline queue.

## Consequences

- **Good:** screens do nothing for it.
- **Bad:** a slow call holds back the answers of the others. `batch: false` sends a call on its own. The web and admin
  loaders do that for the health check, so that it cannot delay the page.
- **Bad:** changes in a batch run one after another, so that they keep their order. Ten slow ones take ten times as long.
- **Bad:** the API calls itself over HTTP for each call in a batch.
- **Not measured:** whether batching makes any page faster.

## Look at this again when

- HTTP/2 is on in production. If measurements show no gain, turning it off is one default in the client.
