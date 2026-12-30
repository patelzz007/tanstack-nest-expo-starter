# ADR-0004: One envelope for every answer

- **Status:** Accepted (proposed and accepted 2026-12-30)
- **Decided by:** Plan
- **Related:** [ADR-0002](ADR-0002-contracts-package.md), [ADR-0012](ADR-0012-no-retries-by-default.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20),
  [#21](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/21)

## Context

A client must tell four things apart: an answer, a refusal by our API, an error page of something in between (a reverse
proxy, a hotel's sign-in page), and no answer at all. Only the first two say anything about the change that was sent.

## Options

| Option                                                                               | For                                      | Against                                                                 |
| ------------------------------------------------------------------------------------ | ---------------------------------------- | ----------------------------------------------------------------------- |
| **`{ success, data, meta }` and `{ success, error }`**                               | An answer proves that it is from our API | One level more in every answer                                          |
| The bare value, with errors by status only. **Not compared**                         | Shorter; plain REST                      | A 200 with someone else's JSON is hard to recognise; lists need headers |
| [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) problem details. **Not compared** | A standard for errors                    | Covers errors only                                                      |

## Decision

- Success: `{ success: true, data, meta }`. `meta` of a list holds `nextCursor`, `limit` and, for a numbered page, `total`.
- Failure: `{ success: false, error: { code, message, fieldErrors, requestId } }`, with the HTTP status that belongs to
  the code. The codes are a fixed list in [error.ts](../../packages/contracts/src/error.ts).
- Callers never see the envelope. They receive the value, or a `RequestError`.
- Events of a live stream have no envelope.

## Consequences

- **Good:** the offline queue can tell "refused" from "nobody answered". That decides whether a change is dropped or kept.
- **Good:** an unexpected error reaches the caller as "Something went wrong" and a request ID. The details are only in
  the API's log, under that ID.
- **Bad:** the shape of `/health` changed. Anything that read the old one has to be adjusted.
- **Bad:** a new code is a change for every client. An installed app that does not know it treats the answer as one that
  is not from our API, and goes by its status.

## Look at this again when

- Clients outside this repository ask for a standard error format.
