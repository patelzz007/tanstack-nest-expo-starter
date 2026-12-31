# Decision records

One file per decision that is costly to change: what was chosen, what else was possible, and what it costs us.
Small implementation details are not here; they are in comments beside the code.

| Record                                                      | Decision                                                                                                         | Decided by      | Status                 |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------- | ---------------------- |
| [ADR-0001](ADR-0001-own-wrapper-over-rest.md)               | Our own tRPC-style wrapper over the REST API                                                                     | Owner           | Accepted               |
| [ADR-0002](ADR-0002-contracts-package.md)                   | Every endpoint is defined once, in `packages/contracts`                                                          | Plan            | Accepted               |
| [ADR-0003](ADR-0003-hooks-on-the-endpoint.md)               | Hooks are called on the endpoint; apps do not import TanStack Query                                              | Owner           | Accepted               |
| [ADR-0004](ADR-0004-response-envelopes.md)                  | One envelope for every answer, and a fixed list of error codes                                                   | Plan            | Accepted               |
| [ADR-0005](ADR-0005-api-proxy.md)                           | Browsers reach the API through `/api` on the web and admin servers                                               | Plan            | Accepted               |
| [ADR-0006](ADR-0006-server-sent-events.md)                  | Live updates use Server-Sent Events and RxJS, not WebSockets                                                     | Plan            | Accepted               |
| [ADR-0007](ADR-0007-query-method-for-searches.md)           | The QUERY method is used for searches and complex filters only                                                   | Owner           | Accepted               |
| [ADR-0008](ADR-0008-two-kinds-of-pages.md)                  | Cursor pages for lists that grow, numbered pages for the table                                                   | Owner and plan  | Accepted               |
| [ADR-0009](ADR-0009-idempotency-keys.md)                    | POST, PATCH and DELETE carry an idempotency key                                                                  | Plan            | Accepted               |
| [ADR-0010](ADR-0010-request-batching.md)                    | Calls of the same moment travel as one request                                                                   | Owner           | Accepted               |
| [ADR-0011](ADR-0011-optimistic-updates.md)                  | Changes are shown at once, and the last write wins                                                               | Owner and plan  | Accepted               |
| [ADR-0012](ADR-0012-no-retries-by-default.md)               | Nothing is retried unless the call asks                                                                          | Owner           | Accepted               |
| [ADR-0013](ADR-0013-offline-queue-on-mobile.md)             | Only mobile works offline, with AsyncStorage, for 14 days                                                        | Owner and plan  | Accepted               |
| [ADR-0014](ADR-0014-url-state-with-the-router.md)           | Filters live in the address through TanStack Router, without nuqs                                                | Owner           | Accepted               |
| [ADR-0015](ADR-0015-todos-in-each-app.md)                   | Each app has its own todos code                                                                                  | Owner           | Accepted               |
| [ADR-0016](ADR-0016-in-memory-storage.md)                   | Todos, keys, trash and events are held in memory until there is a database                                       | Plan            | Accepted               |
| [ADR-0017](ADR-0017-admin-key-until-sign-in.md)             | A key protects the admin endpoints until there is sign-in                                                        | Plan            | Accepted               |
| [ADR-0018](ADR-0018-droplet-behind-our-own-proxy.md)        | Hosting on a DigitalOcean Droplet behind our own reverse proxy                                                   | Owner           | Accepted               |
| [ADR-0019](ADR-0019-todos-context-ddd-hexagonal-cqrs.md)    | The todos are a bounded context with DDD, hexagonal layers and CQRS on `@nestjs/cqrs`                            | Owner and agent | Accepted               |
| [ADR-0020](ADR-0020-clients-hexagon.md)                     | The clients are hexagonal too: ports in `@repo/query`, an application layer in each app's todos                  | Owner and agent | Accepted               |
| [ADR-0021](ADR-0021-shared-auth-package.md)                 | The auth screens share `@repo/auth`, and each app's `features/auth` is layered                                   | Owner and agent | Accepted               |
| [ADR-0022](ADR-0022-mock-sign-in-until-41.md)               | A mock gateway and a mock session cookie stand in for sign-in until #41                                          | Owner and agent | Superseded by ADR-0026 |
| [ADR-0023](ADR-0023-admin-noindex.md)                       | No admin page is indexed: a robots tag on every page, an `X-Robots-Tag` header and an empty sitemap              | Owner and agent | Accepted               |
| [ADR-0024](ADR-0024-phone-session-and-biometric-unlock.md)  | On the phone, the session is in secure storage, and biometric unlock is asked at launch and after the background | Owner and agent | Accepted               |
| [ADR-0025](ADR-0025-links-and-redirects-from-outside.md)    | An emailed link asks before it switches accounts, and a provider's redirect must be https                        | Owner and agent | Accepted               |
| [ADR-0026](ADR-0026-auth-screens-ui-only.md)                | The auth screens ship as UI only, with no mock data, until #41 connects sign-in                                  | Owner and agent | Partly superseded      |
| [ADR-0027](ADR-0027-frontend-features-keep-their-layers.md) | Frontend features keep their layers, as rule 60's recorded exception                                             | Owner           | Accepted               |
| [ADR-0028](ADR-0028-auth-structure-under-rule-60.md)        | The auth features under rule 60: /auth URLs, no navigation ports, `@repo/auth/web` kept                          | Owner and agent | Accepted               |
| [ADR-0029](ADR-0029-local-sign-in-until-41.md)              | Until #41, the apps sign in whoever types an email and a password, with no data of their own                     | Owner and agent | Accepted               |

## Reading them honestly

- **Owner**: the repository owner made this choice. **Plan**: the implementing agent proposed it in the issues, and the
  owner approved it with the rest of the plan on 2026-12-30, without choosing it separately.
- ADR-0001 to ADR-0018 were written on 2026-12-31, after most of the work. They record what the issues and the code show.
- **Agent**: the implementing agent chose it during the work, and the owner did not choose it separately. In ADR-0019
  and ADR-0020 the owner asked for the architecture and chose `@nestjs/cqrs`; the record says which parts are whose.
- ADR-0021 to ADR-0026 record the auth screens (#26). The owner wrote #26 and approved the two new mobile dependencies.
  The plan's other choices, and its questions for the owner, were settled on its defaults by the coordinating agent;
  each record says which parts are the owner's. The owner answered ADR-0024's open question, confirmed ADR-0025 and
  asked for ADR-0026 on 2026-12-31, and for ADR-0029, which replaces its unconnected gateway, on 2027-01-01.
- A record keeps the names of the code as they were when it was accepted. When a later record moves or renames them, it
  says so under "What changed in the older records": ADR-0019 for ADR-0016, ADR-0020 for ADR-0015, ADR-0026 for
  ADR-0021, ADR-0022 and ADR-0024, ADR-0028 for ADR-0021, and ADR-0029 for ADR-0021, ADR-0024 and ADR-0026.
- "Not compared" means that nobody evaluated that option at the time. What is said about it was added while writing the
  record, and is not why the choice was made.

## Adding one

Use the next number and never reuse one. An accepted record is not rewritten: when a decision changes, add a record that
replaces it and set the old one to "Superseded by ADR-N". See
[rule 49](../../rules/00-governance-and-agent-control/49-engineering-governance-grill-documentation-adr-plan-progress.md).
