# ADR-0007: The QUERY method is for searches only

- **Status:** Accepted (proposed and accepted 2026-12-30)
- **Decided by:** Owner: use QUERY for complex filters only, and GET for everything else that reads
- **Related:** [ADR-0001](ADR-0001-own-wrapper-over-rest.md), [ADR-0018](ADR-0018-droplet-behind-our-own-proxy.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20), "Methods"

## Context

A search with several filters does not fit well into a query string: it has nested values, a limited length, and it ends
up in access logs. QUERY ([RFC 10008](https://www.infoq.com/news/2026/09/http-query-method/)) is a method that only
reads, as GET does, and has a body, as POST does. It is new, so not every tool knows it.

## Options

| Option                                      | For                                           | Against                                                       |
| ------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------- |
| **QUERY for searches, GET for other reads** | Says what it does; filters are validated JSON | Everything between the browser and the API has to let it pass |
| POST for searches                           | Works everywhere                              | Looks like a change to proxies, to the batch and to a reader  |
| GET with everything in the query string     | Can be opened as a link, and cached by HTTP   | Nested filters need an encoding of our own; length limits     |
| QUERY for every read                        | One rule                                      | Gives up what GET does well, for nothing                      |

## Decision

`todos.search` is `QUERY /todos/search`: the filters are in the body, the page is in the query string. `list` and `byId`
are GET. There is no second route with POST for tools that do not know QUERY.

## Consequences

- **Good:** a search is treated as a read. It needs no idempotency key and no check of its origin, and it shares a batch
  with other reads.
- **Good:** Swagger shows the route, because the document is OpenAPI 3.2. Older versions have no place for it.
- **Bad:** a host, firewall or CDN that refuses unknown methods breaks search and nothing else. Caddy 2.11.9 and nginx
  1.30.9 were tested and pass it. A load balancer or Cloudflare in front was not tested.
- **Bad:** older `curl` scripts and HTTP tools need the method written out: `curl -X QUERY`.

## Look at this again when

- Something is put in front of the Droplet, such as a load balancer or a CDN.
