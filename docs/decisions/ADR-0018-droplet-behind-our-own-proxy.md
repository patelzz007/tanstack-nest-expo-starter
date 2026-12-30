# ADR-0018: Hosting on a DigitalOcean Droplet behind our own proxy

- **Status:** Accepted (accepted 2026-12-30). Nothing is deployed yet.
- **Decided by:** Owner
- **Related:** [ADR-0005](ADR-0005-api-proxy.md), [ADR-0006](ADR-0006-server-sent-events.md),
  [ADR-0007](ADR-0007-query-method-for-searches.md)
- **Source:** [#20](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/20), "Hosting",
  [#46](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/46)

## Context

QUERY and live streams depend on what stands between the browser and the API. A managed platform may refuse an unknown
method, or cut or hold back a long answer, and we could not change that.

## Options

| Option                                        | For                                   | Against                                                        |
| --------------------------------------------- | ------------------------------------- | -------------------------------------------------------------- |
| **A Droplet with Caddy or nginx**             | We decide what passes; tested locally | We look after the server, its updates and its certificates     |
| DigitalOcean App Platform, or a load balancer | Less to look after                    | QUERY and streams would have to be tested first; they were not |
| A Linode VM                                   | Works the same way                    | None found; the owner chose DigitalOcean                       |

## Decision

One Droplet runs the API, web and admin behind Caddy or nginx. Because we control the proxy, QUERY has no second route
with POST.

## Consequences

- **Good:** Caddy 2.11.9 and nginx 1.30.9 passed QUERY and live streams in a local test, on macOS without TLS.
- **Good:** nginx closes a stream after 60 silent seconds. The API sends a ping every 15, so nothing has to be raised.
- **Bad:** `pnpm start` of web and admin is Vite's preview server, which refuses a public host name. #46 has to be solved
  before the first deployment.
- **Not tested:** a real Droplet, TLS, HTTP/2 with TLS, and load.

## Look at this again when

- A load balancer, Cloudflare or a second server is added. Test QUERY and a silent stream through it first.
