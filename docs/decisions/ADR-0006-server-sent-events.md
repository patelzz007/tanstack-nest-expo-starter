# ADR-0006: Live updates use Server-Sent Events and RxJS

- **Status:** Accepted (proposed and accepted 2026-12-30)
- **Decided by:** Plan. The reasons below are from #43.
- **Related:** [ADR-0005](ADR-0005-api-proxy.md), [ADR-0016](ADR-0016-in-memory-storage.md)
- **Source:** [#43](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/43)

## Context

A todo that is changed in one app should appear in the others without a reload.

## Options

| Option                                           | For                                                                 | Against                                                              |
| ------------------------------------------------ | ------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **Server-Sent Events with RxJS**                 | Plain HTTP, so it uses the same proxy; NestJS sends an `Observable` | One direction only; one connection per open screen                   |
| WebSockets                                       | Both directions                                                     | A second kind of connection, for two-way traffic that we do not need |
| Asking again every few seconds. **Not compared** | Nothing to keep open                                                | Late, and most requests find nothing new                             |

## Decision

- The API sends events with `@Sse()` from an RxJS `Subject`, and a `ping` every 15 seconds.
- The client reads the stream with `fetch` and `eventsource-parser`, not with the browser's `EventSource`. React Native
  does not have that, and with `fetch` web and mobile share one implementation.
- A stream that ends is opened again after 1 second, then 2, up to 30, each time with a random part. One that is silent
  for 45 seconds counts as ended.
- After opening again, the resource is fetched anew, because events are not repeated.

## Consequences

- **Good:** no second protocol, port or sign-in to set up. An answer that is final, such as a 403, ends the stream.
- **Good:** mobile closes the stream in the background and opens it when the app returns.
- **Bad:** events reach only the clients of the same API process. Several processes need Redis or Valkey between them.
- **Bad:** one endpoint serves at most 500 open streams, and one visitor can take all of them.
- **Bad:** over HTTP/1.1 a browser opens about six connections per address, so six open tabs stall further requests. Use
  HTTP/2 at the reverse proxy.
- **Bad:** a change made between the server's render and the first connection is not announced. It shows at the next
  fetch.

## Look at this again when

- Something needs two-way traffic at a high rate, such as editing one text together.
- The API runs as more than one process.
