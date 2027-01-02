# ADR-0054: Every grid query runs on the server, and the showcase's data lives in the API

- **Status:** Accepted (2027-01-01, #51 round 2)
- **Decided by:** Owner: "sorting, filtering & searching should be done on the server regardless of how many rows are
  there. It's not practical to do it on the browser side"; "All the .json files should be placed at the BE, then NestJS
  would create an API (using DDD + CQRS + Hexagonal architecture). FE would consume the API for filtering, searching,
  and sorting. Every FE components should be SSR'd by default"; on whether grouping, aggregation, totals, pivot and the
  Spreadsheet are included: "Everything, Spreadsheet too". Agent: the context's shape, the dataset files and
  variants, the wire schemas, the server-render wait, the test split and the temporary analytics shim.
- **Supersedes:** the part of [ADR-0034](ADR-0034-data-grid-ports.md) that let `DataTable` take `data` and sort, filter
  and search it in the browser beside a `source`, and the spec's idea that only tables above 10,000 rows go to the
  server. The ports of ADR-0034 stay; `source` is now how rows reach a table; `data` goes with the analytics switch.
- **Related:** [ADR-0016](ADR-0016-in-memory-storage.md), [ADR-0034](ADR-0034-data-grid-ports.md),
  [ADR-0046](ADR-0046-data-grid-spreadsheet-model.md), [ADR-0052](ADR-0052-data-grid-server-translation.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51), round 2, item 3

## Context

Before this decision `DataTable` had two query paths. With `data`, TanStack's client row models sorted, filtered,
searched and paged every row in the browser, and about 140 showcase examples worked that way over seeded rows the
admin generated itself. With `source`, a `GridQueryPort` sent one `GridQuery` and showed the page that came back.
Two engines meant two meanings of a filter (the client's catalogue had `multi`, `date` and `enum` kinds the API's did
not), a browser that held every row, and a first paint without rows when the query path needed the network.

## Options

| Option                                                                    | For                                                  | Against                                                              |
| ------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------- |
| Keep both paths, server only above a row count                            | No migration                                         | Two semantics; the owner ruled it out                                |
| Server only; the showcase's rows generated in the browser, sent to a fake | No API change                                        | The browser still holds and queries every row, behind a fake network |
| **Server only; the showcase's datasets served by a NestJS context**       | One semantics, the API's; the browser holds one page | A context, 44 data files and the migration of every example          |

## Decision

- **`source` is how rows reach a table.** The grid builds one `GridQuery` from its state and the port answers a page;
  features that act on the page (selection, pinning, expanding, drafts) stay in the browser. `data` and the client
  query path are gone (round 2): a grouped, pivot or totals view reads through `GridAnalyticsPort` (`analyticsSource`).
- **The showcase's datasets are an API context**, `apps/api/src/contexts/showcase-datasets`, DDD + CQRS + hexagonal:
  a `ShowcaseDataset` aggregate with its allow-list and versioned row changes; queries for the description, a page,
  facets, analytics and the export, and a `ChangeDatasetRowCommand`; a file repository over `data/*.json` and a seeded
  generator for the three datasets too large to store (10,000 to 100,000 rows, identical to what the admin made); the
  platform's in-memory grid and analytics executors over the dataset's catalogue. Changes live in memory until a
  restart.
- **The wire** is `gridContract.showcaseDatasets` in `@repo/contracts`: `GET` and `QUERY /showcase-datasets/:id`,
  `/facets`, `/analytics`, `/export`, and `PATCH /showcase-datasets/:id/rows/:rowId` with the version the editor saw
  (a stale version is a 409). Rows travel as plain JSON; each dataset's row schema is in `@repo/contracts/showcase`,
  and the client parses each page with it. An unknown dataset is a 404; a field the allow-list does not name is a
  `VALIDATION_FAILED` with the path of the part that named it.
- **One semantics.** The API's executor gained what only the browser's had (multi and date kinds, enum choices, search
  over them). The client engine in `@repo/ui-kit-logic` is gone; `@repo/grid-engine` is the one executor (ADR-0056).
- **Writes are commands too.** Besides `PATCH …/rows/:rowId`, a dataset adds a row (`POST …/rows`, the id made by the
  server), removes one at the version seen (`DELETE …/rows/:rowId`) and changes every row a filter and search match
  (`PATCH …/rows`), so no example keeps a row store in the browser. A table that shows part of a dataset (a filter bar
  outside it, one row's revisions) sends that part as a fixed filter the server joins to the table's own.
- **The Spreadsheet** takes the same `source`: the server sorts, filters and searches, and formulas run over the page
  it answers (SPREADSHEET.md). A sheet whose other sheets name rows by position reads its rows once, in the API's
  order, and offers no sort.
- **Sizes are variants.** A dataset an example shows at several sizes is served under one id per size
  (`team-members-487`), a prefix of the stored rows, with its own key figures.
- **Server-rendered by default.** On the server (and while hydrating) `useGridSource` suspends on the port's
  `preload` until its cache holds the first page, so the HTML carries the rows, and the router's query integration
  streams the cache to the browser, which shows them without a fetch. A dataset's description (`useShowcaseDatasetMeta`)
  suspends the same way, for the key figures.
- **The showcase's application layer** (`apps/admin/src/features/showcase/application`) alone knows `@repo/query`; a
  lint rule keeps it out of the examples.
- **Tests** split along the boundary: the API's specs and e2e check the semantics on the real datasets; an example's
  test runs over a fake API behind `fetch` and checks the queries it sends and what it shows; `test:ssr` checks the
  first page is in the HTML; the visual suite runs against the real API, which Playwright starts.

## Consequences

- **Good:** one meaning of every filter, sort and search; the browser never holds a dataset; the first paint has rows;
  the showcase shows the pattern an app follows with its own endpoints.
- **Bad:** the admin's dev server, the visual suite and any demo need the API running (turbo starts it with the
  admin's dev server; Playwright starts it for the visual suite). A table cannot be shown from rows alone: a consumer
  with a local array writes a port (the tests' fakes do).
- **Temporary:** none left from round 1. Every example reads through `source` or `analyticsSource`; `DataTable`
  and `Spreadsheet` take no `data`; TanStack's client sorted, filtered, paginated and faceted row models and the
  client engine are removed on the web and on the phone; a manual order is the API's (a move command), and a pivot,
  its value filters and its overflow column are computed on the server. What a server pivot does not do (groups with
  no records, percent of a row or column, first-seen order, record filters) is warned about, not worked out locally.
- **Shared memory:** the showcase's writes live in one process until it restarts, and every visitor sees them.
- **Not migrated:** nothing. The phone's grids read the API through `useServerGrid` with manual sorting, filtering
  and paging; only the expanded row model stays, to lay out a tree's children a page already holds.

## Look at this again when

- a dataset grows past what one process holds in memory, or changes must outlive a restart (a database adapter
  behind the same repository port);
- a consumer needs a grid over rows it holds without a server (it writes a port, as the tests' fakes do).
