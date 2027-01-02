# Decision records

One file per decision that is costly to change: what was chosen, what else was possible, and what it costs us.
Small implementation details are not here; they are in comments beside the code.

| Record                                                      | Decision                                                                                                         | Decided by            | Status                 |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------- | ---------------------- |
| [ADR-0001](ADR-0001-own-wrapper-over-rest.md)               | Our own tRPC-style wrapper over the REST API                                                                     | Owner                 | Accepted               |
| [ADR-0002](ADR-0002-contracts-package.md)                   | Every endpoint is defined once, in `packages/contracts`                                                          | Plan                  | Accepted               |
| [ADR-0003](ADR-0003-hooks-on-the-endpoint.md)               | Hooks are called on the endpoint; apps do not import TanStack Query                                              | Owner                 | Accepted               |
| [ADR-0004](ADR-0004-response-envelopes.md)                  | One envelope for every answer, and a fixed list of error codes                                                   | Plan                  | Accepted               |
| [ADR-0005](ADR-0005-api-proxy.md)                           | Browsers reach the API through `/api` on the web and admin servers                                               | Plan                  | Accepted               |
| [ADR-0006](ADR-0006-server-sent-events.md)                  | Live updates use Server-Sent Events and RxJS, not WebSockets                                                     | Plan                  | Accepted               |
| [ADR-0007](ADR-0007-query-method-for-searches.md)           | The QUERY method is used for searches and complex filters only                                                   | Owner                 | Accepted               |
| [ADR-0008](ADR-0008-two-kinds-of-pages.md)                  | Cursor pages for lists that grow, numbered pages for the table                                                   | Owner and plan        | Accepted               |
| [ADR-0009](ADR-0009-idempotency-keys.md)                    | POST, PATCH and DELETE carry an idempotency key                                                                  | Plan                  | Accepted               |
| [ADR-0010](ADR-0010-request-batching.md)                    | Calls of the same moment travel as one request                                                                   | Owner                 | Accepted               |
| [ADR-0011](ADR-0011-optimistic-updates.md)                  | Changes are shown at once, and the last write wins                                                               | Owner and plan        | Accepted               |
| [ADR-0012](ADR-0012-no-retries-by-default.md)               | Nothing is retried unless the call asks                                                                          | Owner                 | Accepted               |
| [ADR-0013](ADR-0013-offline-queue-on-mobile.md)             | Only mobile works offline, with AsyncStorage, for 14 days                                                        | Owner and plan        | Accepted               |
| [ADR-0014](ADR-0014-url-state-with-the-router.md)           | Filters live in the address through TanStack Router, without nuqs                                                | Owner                 | Accepted               |
| [ADR-0015](ADR-0015-todos-in-each-app.md)                   | Each app has its own todos code                                                                                  | Owner                 | Accepted               |
| [ADR-0016](ADR-0016-in-memory-storage.md)                   | Todos, keys, trash and events are held in memory until there is a database                                       | Plan                  | Accepted               |
| [ADR-0017](ADR-0017-admin-key-until-sign-in.md)             | A key protects the admin endpoints until there is sign-in                                                        | Plan                  | Accepted               |
| [ADR-0018](ADR-0018-droplet-behind-our-own-proxy.md)        | Hosting on a DigitalOcean Droplet behind our own reverse proxy                                                   | Owner                 | Accepted               |
| [ADR-0019](ADR-0019-todos-context-ddd-hexagonal-cqrs.md)    | The todos are a bounded context with DDD, hexagonal layers and CQRS on `@nestjs/cqrs`                            | Owner and agent       | Accepted               |
| [ADR-0020](ADR-0020-clients-hexagon.md)                     | The clients are hexagonal too: ports in `@repo/query`, an application layer in each app's todos                  | Owner and agent       | Accepted               |
| [ADR-0021](ADR-0021-shared-auth-package.md)                 | The auth screens share `@repo/auth`, and each app's `features/auth` is layered                                   | Owner and agent       | Accepted               |
| [ADR-0022](ADR-0022-mock-sign-in-until-41.md)               | A mock gateway and a mock session cookie stand in for sign-in until #41                                          | Owner and agent       | Superseded by ADR-0026 |
| [ADR-0023](ADR-0023-admin-noindex.md)                       | No admin page is indexed: a robots tag on every page, an `X-Robots-Tag` header and an empty sitemap              | Owner and agent       | Accepted               |
| [ADR-0024](ADR-0024-phone-session-and-biometric-unlock.md)  | On the phone, the session is in secure storage, and biometric unlock is asked at launch and after the background | Owner and agent       | Accepted               |
| [ADR-0025](ADR-0025-links-and-redirects-from-outside.md)    | An emailed link asks before it switches accounts, and a provider's redirect must be https                        | Owner and agent       | Accepted               |
| [ADR-0026](ADR-0026-auth-screens-ui-only.md)                | The auth screens ship as UI only, with no mock data, until #41 connects sign-in                                  | Owner and agent       | Partly superseded      |
| [ADR-0027](ADR-0027-frontend-features-keep-their-layers.md) | Frontend features keep their layers, as rule 60's recorded exception                                             | Owner                 | Accepted               |
| [ADR-0028](ADR-0028-auth-structure-under-rule-60.md)        | The auth features under rule 60: /auth URLs, no navigation ports, `@repo/auth/web` kept                          | Owner and agent       | Accepted               |
| [ADR-0029](ADR-0029-local-sign-in-until-41.md)              | Until #41, the apps sign in whoever types an email and a password, with no data of their own                     | Owner and agent       | Accepted               |
| [ADR-0030](ADR-0030-data-grid-engine.md)                    | One data grid engine on TanStack Table v9's feature registration                                                 | Owner, spec and agent | Accepted               |
| [ADR-0031](ADR-0031-data-grid-components.md)                | Two public components, DataTable and Spreadsheet; the old ones moved to `components/legacy/`, then deleted       | Owner and agent       | Accepted               |
| [ADR-0032](ADR-0032-data-grid-feature-registration.md)      | Grid features are registration functions bundled by presets; a missing dependency warns                          | Owner and agent       | Accepted               |
| [ADR-0033](ADR-0033-data-grid-state.md)                     | Grid state: a controlled pair per slice, a whole-state pair, one store                                           | Owner and agent       | Accepted               |
| [ADR-0034](ADR-0034-data-grid-ports.md)                     | The grid's domain, ports and adapters, with CQRS read and write ports                                            | Owner and agent       | Accepted               |
| [ADR-0035](ADR-0035-data-grid-preferences.md)               | Versioned grid preferences and saved views behind an async store                                                 | Owner and agent       | Accepted               |
| [ADR-0036](ADR-0036-data-grid-platforms.md)                 | The grid shares logic with native; each platform keeps its own rendering                                         | Owner and agent       | Accepted               |
| [ADR-0037](ADR-0037-data-grid-react-compiler.md)            | The grid's React Compiler opt-out stays                                                                          | Owner                 | Accepted               |
| [ADR-0038](ADR-0038-data-grid-dates.md)                     | Grid dates are epoch ms, shown in the viewer's time zone without a hydration mismatch                            | Owner and agent       | Accepted               |
| [ADR-0039](ADR-0039-data-grid-errors.md)                    | The grid throws only for duplicate ids and warns for everything else                                             | Owner                 | Accepted               |
| [ADR-0040](ADR-0040-data-grid-decimal-and-money.md)         | big.js for decimal maths, integer minor units for money, any ISO 4217 currency                                   | Owner                 | Accepted               |
| [ADR-0041](ADR-0041-data-grid-exceljs.md)                   | ExcelJS for XLSX, imported dynamically                                                                           | Owner                 | Accepted               |
| [ADR-0042](ADR-0042-data-grid-jspdf.md)                     | jsPDF and jspdf-autotable in `ui-kit-logic`, loaded on demand                                                    | Owner                 | Accepted               |
| [ADR-0043](ADR-0043-data-grid-csv.md)                       | Our own CSV parser in place of Papa Parse                                                                        | Owner                 | Accepted               |
| [ADR-0044](ADR-0044-data-grid-fast-check.md)                | fast-check for property-based tests                                                                              | Owner                 | Accepted               |
| [ADR-0045](ADR-0045-data-grid-visual-regression.md)         | Visual regression with Playwright                                                                                | Agent                 | Accepted               |
| [ADR-0046](ADR-0046-data-grid-spreadsheet-model.md)         | The spreadsheet is typed records with A1 addressing, edited in transactions                                      | Owner and agent       | Accepted               |
| [ADR-0047](ADR-0047-data-grid-formula-engine.md)            | The formula engine is ours, extended                                                                             | Owner                 | Accepted               |
| [ADR-0048](ADR-0048-data-grid-virtualisation.md)            | One grid renderer, virtualised with TanStack Virtual's core class                                                | Spec and agent        | Accepted               |
| [ADR-0049](ADR-0049-nested-component-folders.md)            | Low-level components in `@repo/ui` may be nested folders                                                         | Owner                 | Accepted               |
| [ADR-0050](ADR-0050-reui-data-grid-not-vendored.md)         | The ReUI data-grid is no longer vendored or synced                                                               | Owner                 | Accepted               |
| [ADR-0051](ADR-0051-data-grid-import-export.md)             | The grid's import and export: one table document, a port per format                                              | Owner and agent       | Accepted               |
| [ADR-0052](ADR-0052-data-grid-server-translation.md)        | The API translates grid queries from an allow-list into a typed predicate                                        | Owner and agent       | Accepted               |
| [ADR-0053](ADR-0053-data-grid-performance-measurement.md)   | How the data grid's performance is measured                                                                      | Owner and agent       | Accepted               |
| [ADR-0054](ADR-0054-data-grid-queries-on-the-server.md)     | Every grid query runs on the server, and the showcase's data lives in the API                                    | Owner and agent       | Accepted               |
| [ADR-0055](ADR-0055-native-grid-server-source.md)           | The native grid reads from a server source                                                                       | Owner and agent       | Accepted               |
| [ADR-0056](ADR-0056-grid-engine-one-executor.md)            | `@repo/grid-engine` is the one executor of grid queries, and it runs only on the server                          | Owner and agent       | Accepted               |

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
- ADR-0030 to ADR-0050 record the data grid
  ([#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51)). They were written at the Phase 0 gate on
  2027-01-01, from the owner's answers in #51 and the
  [Phase 0 answers](../initiatives/data-grid/OWNER-ANSWERS-PHASE0.md), before the code; each says in which phase it is
  built. **Spec** there means the owner's specification in #51. Each record says which parts are the owner's, the
  spec's or the agent's. Their paths are as they were on `main` at `3a6d0ec2`, before Phase 1 moved the old components.
- A record keeps the names of the code as they were when it was accepted. When a later record moves or renames them, it
  says so under "What changed in the older records": ADR-0019 for ADR-0016, ADR-0020 for ADR-0015, ADR-0026 for
  ADR-0021, ADR-0022 and ADR-0024, ADR-0028 for ADR-0021, and ADR-0029 for ADR-0021, ADR-0024 and ADR-0026.
- "Not compared" means that nobody evaluated that option at the time. What is said about it was added while writing the
  record, and is not why the choice was made.

## Adding one

Use the next number and never reuse one. An accepted record is not rewritten: when a decision changes, add a record that
replaces it and set the old one to "Superseded by ADR-N". See
[rule 49](../../rules/00-governance-and-agent-control/49-engineering-governance-grill-documentation-adr-plan-progress.md).

ADR-0030 to ADR-0056 are new in the unmerged data grid PR (#51) and are not yet on `main`. Until that PR merges they are
drafts of the PR, so they are corrected in place, with "As built" sections, instead of being superseded.
