# ADR-0034: Domain, ports and adapters: the data-source contract with CQRS read and write ports

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phases 1 and 3. Superseded in part: `data` and the
  browser's query path by [ADR-0054](ADR-0054-data-grid-queries-on-the-server.md); the client evaluator, `sortGridRows`
  and the local array ports by [ADR-0056](ADR-0056-grid-engine-one-executor.md). The ports themselves stand.
- **Decided by:** Owner (answer 13: `packages/ui` gets a data-source port and `@repo/query` the adapter; answer 14: a
  router port filled by each app; answer 33: contracts in `@repo/contracts` with todos as the reference; answer 37:
  conflicts are reported and the consumer chooses; answer 38: exporting everything matching goes through a consumer
  callback; Phase 0 answer 3: the wire schema in `@repo/contracts`, the port interfaces in `@repo/ui-kit-logic`, the
  dependencies between them, and the re-exports from `packages/ui`). The owner also asked, when Phases 1 to 13 were
  started on 2027-01-01, that the work follow DDD, CQRS and hexagonal architecture as planned. Agent: the port names
  and shapes, results as values, the command union, the adapters' homes and the lint set; the owner did not choose
  those separately.
- **Related:** [ADR-0003](ADR-0003-hooks-on-the-endpoint.md), [ADR-0007](ADR-0007-query-method-for-searches.md),
  [ADR-0008](ADR-0008-two-kinds-of-pages.md), [ADR-0011](ADR-0011-optimistic-updates.md),
  [ADR-0012](ADR-0012-no-retries-by-default.md), [ADR-0014](ADR-0014-url-state-with-the-router.md),
  [ADR-0019](ADR-0019-todos-context-ddd-hexagonal-cqrs.md), [ADR-0020](ADR-0020-clients-hexagon.md),
  [ADR-0027](ADR-0027-frontend-features-keep-their-layers.md), [ADR-0035](ADR-0035-data-grid-preferences.md),
  [ADR-0036](ADR-0036-data-grid-platforms.md), [ADR-0046](ADR-0046-data-grid-spreadsheet-model.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [architecture](../initiatives/data-grid/DATA-GRID-ARCHITECTURE.md) §3 and §6; rules
  [54](../../rules/01-architecture-and-domain-modeling/54-hexagonal-architecture-and-dependency-boundaries.md),
  [55](../../rules/01-architecture-and-domain-modeling/55-domain-driven-design-and-hexagonal-integration.md) and
  [56](../../rules/01-architecture-and-domain-modeling/56-selective-cqrs-and-read-models.md)

## Context

The grid must load, page, sort, filter, facet, group and aggregate on the server, cancel requests that no longer
matter, and never fetch every row itself. It must also save edits, report a server's rejection or conflict, and keep
its history honest about what the server did.

The repository already has rules for this. Apps never import TanStack Query
([ADR-0003](ADR-0003-hooks-on-the-endpoint.md)). `@repo/query` depends only on its own ports
([ADR-0020](ADR-0020-clients-hexagon.md)). Features keep their `application/` and `infrastructure/` layers
([ADR-0027](ADR-0027-frontend-features-keep-their-layers.md)). URL state goes through TanStack Router
([ADR-0014](ADR-0014-url-state-with-the-router.md)). But nothing stops `packages/ui` from importing `@repo/query`, TanStack
Query or a router: its lint set is `NEUTRAL_PACKAGE` and `NO_NATIVE` (`vite.config.ts:329`).

Today the consumer passes rows and listens to query changes. Each todos screen maps the table's query to the URL and
the endpoint itself (`apps/web/src/features/todos/utils/table-query.ts`,
`apps/admin/src/features/todos/utils/table-query.ts`). There are two query models, neither complete: the flat one
`DataTable` uses (`packages/ui-kit-logic/src/table/query.ts:13-27`) and a bounded filter tree that nothing evaluates
(`packages/ui-kit-logic/src/filters/filters-model.ts`).

`@repo/query` cannot import `@repo/ui` (rule 60 §13.1), and the native kit needs the same types, so the ports cannot
live in `packages/ui`.

## Options

| Option                                                                           | For                                                                                       | Against                                                                          |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| The grid calls TanStack Query                                                    | What the spec's table names                                                               | Breaks [ADR-0003](ADR-0003-hooks-on-the-endpoint.md) and its lint                |
| The consumer passes rows and listens to query changes (today)                    | Simple                                                                                    | Every screen wires paging, cancelling and URL state again                        |
| One data-source port that both loads and saves                                   | One thing to implement                                                                    | A save would answer with rows, so the write side would shape the read model      |
| **A framework-free domain, a read port and a write port, adapters at the edges** | Hexagonal like the API and the clients; testable with memory adapters; CQRS where it pays | `ui-kit-logic` depends on `@repo/contracts`, and `@repo/query` on `ui-kit-logic` |
| A copy of the query shape in each package                                        | No new package dependency                                                                 | Two schemas that drift                                                           |

## Decision

```text
apps/*/src/features/<f>        screens; application/ builds the data source, infrastructure/ the router adapter
        │
        ▼
@repo/ui                       DataTable, Spreadsheet, the engine; web adapters (storage, clipboard, download, worker)
        │   re-exports the port types
        ▼
@repo/ui-kit-logic             data-grid/: the domain (value objects, rules, commands) and the ports, memory adapters
        │                                       ▲
        ▼                                       │ implements GridQueryPort and GridCommandPort
@repo/contracts                grid.ts ◄──── @repo/query: gridSource(endpoint)
```

### The domain

`packages/ui-kit-logic/src/data-grid/` is the domain. It has no React, DOM, router, TanStack Query or I/O.

- **Value objects and entities enforce their invariants when they are made**, by parsing with Zod, so an invalid
  state cannot be represented. `GridQuery`, `GridSort`, `GridFilterGroup`, `GridFilterCondition`, `GridPage`,
  `SelectionScope`, `GridTransaction` and `GridCommand` are the words the code, the tests and the docs share.
- **Rules are pure functions.** Query normalisation, the query's identity, filter evaluation, aggregation, pivot and
  history are pure.
- **Domain errors are values**: `GridResult<T, E>` is `{ ok: true; value }` or `{ ok: false; error }`. Only duplicate
  ids throw ([ADR-0039](ADR-0039-data-grid-errors.md)).

### Commands and queries (CQRS, where it pays)

- **The read side** takes a grid query and gives a page: the read model. It never changes anything.
- **The write side** takes a command: an explicit typed object of the `GridCommand` union (an edit, a transaction, a
  bulk action, an import). A command handler runs it and answers with a `GridCommandResult`: `applied`, `rejected` or
  `conflict`. It never answers with the read model; the grid reloads through the read side.
- **History, undo, redo and server compensation work on commands and transactions**
  ([ADR-0046](ADR-0046-data-grid-spreadsheet-model.md)).
- **Conflicts are reported, and the consumer chooses** (answer 37). The todos reference keeps last write wins
  ([ADR-0011](ADR-0011-optimistic-updates.md)).
- CQRS is not forced onto renderers or formatting, which are presentation.

### The ports

In `packages/ui-kit-logic/src/data-grid/ports/`:

| Port                    | Shape                                                                                                                 | Adapters                                                                                                                              |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `GridQueryPort<TRow>`   | `load(query, { signal })` → `Promise<GridPage<TRow>>`; later, optional facets, aggregates and `exportAll` (answer 38) | An array read port in `ui-kit-logic`; `gridSource(endpoint)` in `@repo/query`                                                         |
| `GridCommandPort<TRow>` | `execute(command, { signal })` → `Promise<GridCommandResult>`: `applied`, `rejected` or `conflict`                    | The consumer's application layer, through `@repo/query`                                                                               |
| `GridPreferencesStore`  | Async `get`, `set` and `remove` of versioned preferences                                                              | Memory, `localStorage`, `sessionStorage`; AsyncStorage on the phone; remote after #41 ([ADR-0035](ADR-0035-data-grid-preferences.md)) |
| `GridClipboard`         | `readText()`, `writeText(text)`: TSV and plain text only (answer 50)                                                  | `navigator.clipboard` in `packages/ui`                                                                                                |
| `GridClock`             | `now()`: epoch ms                                                                                                     | A system clock and a fixed clock in `ui-kit-logic`                                                                                    |
| `GridTimeZoneSource`    | The viewer's IANA time zone ([ADR-0038](ADR-0038-data-grid-dates.md))                                                 | A web adapter in `packages/ui`                                                                                                        |
| `GridWarnings`          | `warn(warning)`, where a warning is a typed value with a `code`                                                       | Console and memory in `ui-kit-logic`                                                                                                  |

The URL-state port comes with the URL-state feature in Phase 3. Its adapter is in each app's
`features/<f>/infrastructure/`, on TanStack Router's `validateSearch`
([ADR-0014](ADR-0014-url-state-with-the-router.md)). The file reader and writer, the PDF renderer and the XLSX workbook
ports are defined by the export and import work ([ADR-0041](ADR-0041-data-grid-exceljs.md),
[ADR-0042](ADR-0042-data-grid-jspdf.md), [ADR-0043](ADR-0043-data-grid-csv.md)), not in Phase 1.

### The adapters, at the edges

- **Memory and console** adapters in `ui-kit-logic`.
- **Web** adapters in `packages/ui`: `localStorage`, `sessionStorage`, `navigator.clipboard`, the download, the Web
  Worker, ExcelJS and the jsPDF save step.
- **The data source** in `@repo/query`: `gridSource(endpoint)` loads with an `AbortSignal`, keeps "no retries by
  default" ([ADR-0012](ADR-0012-no-retries-by-default.md)) and reports conflicts without resolving them.
- **The router** in each app's `features/<f>/infrastructure/`; the data source is built in its `application/`
  ([ADR-0027](ADR-0027-frontend-features-keep-their-layers.md)).
- Third-party libraries sit behind a port or a wrapper that translates their types. The domain never sees them.

### Where things live

- `@repo/contracts` (`packages/contracts/src/grid.ts`): `GridQuerySchema`, `GridPageSchema` and the filter-expression
  schema, with a bound on its depth. Also the todos grid endpoint, the reference (answer 33), and a test-only
  endpoint that generates records for the million-record test (answer 34).
- `@repo/ui-kit-logic` gains a dependency on `@repo/contracts`. Both run on browser, node and React Native, so the
  `repo.runtimes` check passes.
- `@repo/query` gains a dependency on `@repo/ui-kit-logic`, for the port types it implements.
- `packages/ui` re-exports the port types from its component entries
  ([ADR-0031](ADR-0031-data-grid-components.md)).
- The API validates the filter tree with the contract and translates it in its own query code. It never runs SQL
  written by a client.

### Who builds what

- **Phase 1** defines the interfaces the other work plugs into: `GridQueryPort`, `GridCommandPort`, the `GridCommand`
  and `GridCommandResult` base types, `GridRowSelection`, `GridPreferencesStore`, `GridClipboard`, `GridClock`,
  `GridTimeZoneSource` and `GridWarnings`. Its own adapters are the console and memory warnings, the system and fixed
  clocks, and the array read port.
- **The preferences work** builds versioned preferences, migrations, saved views and every storage adapter, the memory
  store included ([ADR-0035](ADR-0035-data-grid-preferences.md)).
- **The spreadsheet work** builds selection, the keyboard map, and the transactions and history on the command model
  ([ADR-0046](ADR-0046-data-grid-spreadsheet-model.md)).
- **Phase 3** builds `gridSource` in `@repo/query`, the URL-state port and the apps' router adapters, and the API's
  translation of the filter tree.

### The lint set

- **`UI_HAS_NO_DATA_ACCESS`** for `packages/ui/src/**` refuses `@repo/query`, `@tanstack/react-query*`,
  `@tanstack/react-router*` and `@tanstack/react-start`.
- **`packages/ui-kit-logic/src/data-grid/**`** refuses `react`, `react-dom` and `react-native`, on top of
  `NEUTRAL_PACKAGE`.
- Each has a sample in the lint-boundary tests of `packages/quality-gates`.

## As built (api and query tracks, 2027-01-01)

- **The wire, in `@repo/contracts`.** It holds:
  - `GridQuery` and `GridPage`;
  - `GridFacetRequest` and `GridFacets`;
  - `GridSelectionScope`, `GridBulkOutcome` and `GridExportRequest`;
  - `gridContract`, which is separate from `contract`, as `adminContract` is;
  - the `download` endpoint kind.

  `planGridQuery` checks a query against an endpoint's `GridFieldPolicies` and gives a typed predicate plan. The
  client evaluates that plan, and the server translates it ([ADR-0052](ADR-0052-data-grid-server-translation.md)).
  Text rules are the API's on both sides: case-insensitive, accent-sensitive, exact `eq` and `in`, and search over the
  whole text.

- **The read-side ports, in `ui-kit-logic/src/data-grid/ports/grid-read-ports.ts`.** These are `GridFacetPort`,
  `GridLiveQueryPort` and `GridUrlState`, beside Phase 1's `grid-ports.ts`. Their local adapters are
  `createArrayGridQueryPort(rows, { catalog })`, which runs the whole query, `createArrayGridFacetPort` and
  `createMemoryGridUrlState`.
- **The adapters, in `@repo/query`.** They are `createGridQueryAdapter` and `gridEndpointSource`, which do caching,
  cancellation, retries except on a 4xx, prefetching the next page and keeping the previous one as `stale`. Beside
  them are `createGridFacetAdapter`, `createGridCommandAdapter` (optimistic, with rollback) and `gridBulkChange`.
  - A 409 is a `conflict`, with empty `cells`: the grid reads again.
  - `@repo/query` imports only types from ui-kit-logic, except `withoutGridField`. It compiles with `module: preserve`
    and bundler resolution.
- **The address bar.** Each app has `useGridUrlState` on TanStack Router, in `src/lib/grid-url-state.ts`. The plan's
  `GridRouter` port became `GridUrlState`.
- **Selection.** `isGridSelectionCurrent` follows `reconcileSelectionScope` (ADR-0046): a selection holds only while
  `gridQueryKey` (filter and search) holds. `gridViewKey` is the whole view.
- **Not built yet:** the engine features that use these ports, and the todos screen on them.

## As built (table track, 2027-01-01)

- **Record commands are typed values.** They live in `@repo/ui-kit-logic` `data-grid/records/`, as
  `GridCommandBase` values:
  - create, with a `draftId` and an `afterRowId`;
  - duplicate;
  - delete, `soft` or `hard`;
  - restore;
  - move, with a `beforeRowId`;
  - a row action;
  - a bulk action.
- **The grid never applies them itself.** It sends them through `GridCommandPort` and gets `gridApplied`,
  `gridRejected` or `gridConflict` back, never rows. Then it reads the rows again through its read port.
- **A bulk target is explicit.** It names the picked rows, or every row the query matches:
  - all-matching carries the query key, the filter, the search, the excluded ids and the confirmed count;
  - it extends the selection scope's `GridBulkTarget`, so `isBulkTargetConfirmed` checks it too;
  - an all-matching action needs the count confirmed first (answer 56).
- Command ids come from one generator, `newGridCommandId`. Over plain http, where the browser has no
  `crypto.randomUUID`, it falls back to a time and a counter. Every feature takes it as `newCommandId`, and so does the
  spreadsheet's `GridIdGenerator` adapter.
- The read side is `useGridSource`, over the same `GridQueryPort`, and the latest query wins. `gridQueryOf` builds the
  query from the table's state, keeps to the contract's bounds (`GRID_MAX_SORTS` and the others), and leaves out
  with a warning what it cannot send.
  - `normalizeGridQuery` is not used here: it reads a query from outside against a field catalogue, which a
    `DataTable` does not have.
  - The selection's key is the query track's `gridQueryKey`.

## As built (wiring track, 2027-01-01)

**The read port is passed to the table as a prop, not as a feature.** The coordinator accepted this.

Why: the feature list is not typed by the row type. A `GridQueryPort<TRow>` passed inside a feature could reach
`useGridSource<TData>` only through a cast, and the strict gate bans casts. The table already owns the one read
pipeline.

How an app wires it: `<DataTable source={port}>`, with the port built by
`createGridQueryAdapter(useApiClient(), gridEndpointSource(…))`. No `dataSource()` feature exists. The demo tracks'
`// TODO(#51 wiring)` markers for `dataSource(…)` became `source={port}`; none is left.

**A read port may peek and watch.** Both are optional:

- `GridQueryPort.peek?(query)` gives the cached page without loading. It is read during render (server render and
  hydration), never fetches, and returns stable rows. Added in `d6065c25`, with `@repo/query`'s side in `56eb4374`.
- `watch?` is honoured through `useSyncExternalStore`, except while pages accumulate.

The web todos page hands the grid `@repo/query`'s adapter unchanged, with no revision counter and no reload context.
The browser client links the `todos` and `todoGrid` resources (`BROWSER_MODE.linkedResources`). So a command on one
todo refreshes the grid, and a bulk change refreshes the todos.

**Other ports built in this track:**

- the todos grid's facet, command and server CSV export ports, over `@repo/query`;
- the status filter translated to the API's boolean (`5a641b4c`);
- `faceting()` takes a `GridFacetPort` and keeps the latest answer. The server total for a select's "All" is the facets'
  sum plus `otherCount`.

## As built (migrate track, reconciled at integration, 2027-01-01)

The wiring and migrate tracks both added `peek`, with different rules. One version is kept (`59ad1971`):

- The structure is the wiring track's: `useLoadedSource` and `useWatchedSource`. A retry (`attempt > 0`) loads even a
  page the port holds, so Try again always asks again.
- The migrate track adds that a held page is kept as the last answer. It is set during render when it differs
  (`sameAnswer`, comparing rows one by one with `sameRows`). A newer query then shows the held page as stale instead
  of an empty body.
- The admin todos port (`apps/admin/src/features/todos/utils/todo-grid-source.ts`) answers its held page from
  `load`, so a retry of a held page is answered (`76a990b2`).

## Consequences

- **Good:** a screen wires a grid in a few lines, and the same grid runs on memory adapters in tests.
- **Good:** the grid's rules are tested without React, and the native kit can use them.
- **Good:** a save never shapes what is read; the grid reloads through the one read path.
- **Bad:** two new package dependencies: `ui-kit-logic` on `contracts`, and `query` on `ui-kit-logic`.
- **Bad:** more types than a grid of local rows needs; the array read port keeps that case short.
- **Bad:** a command's result does not carry the new row, so a save costs a reload of the page.

## Look at this again when

- A second resource uses the grid endpoint shape: generalise from two real uses, not one.
- Reloading after each command is too slow for a screen: an `applied` result could carry the changed rows' versions.
- The API gets a real database and its own grid queries: check the contract still fits them.
