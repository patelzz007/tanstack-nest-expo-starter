# Data grid: data sources and ports

Status: Phase 1 defines the ports and the platform-free adapters. "The server" below is the API's side (the todos'
grid endpoints and the million-row fixture).

## Purpose

The grid never fetches. It asks a port for a page and sends commands to another, and the app decides what is behind
them. This keeps `@repo/ui` free of `@repo/query`, TanStack Query and the router, which `pnpm lint` enforces.

## The wire contract

`packages/contracts/src/grid.ts` holds what crosses the network:

- `GridQuerySchema`: `sorting` (each with `direction` and an explicit `nulls` order), `filter` (a tree of groups and
  conditions, or `null`), `search`, `pagination` (`offset` or `cursor`) and `grouping`. Every part is present.
- `GridFilterGroupSchema`: groups join their children with `and` or `or`. A tree nests at most
  `GRID_FILTER_MAX_DEPTH` (4) levels, a group holds at most `GRID_FILTER_MAX_CHILDREN` (20) children, and a filter
  holds at most `GRID_FILTER_MAX_CONDITIONS` (100) conditions. The schema is a fixed chain of levels, so deeper input
  fails without recursion.
- `GridFilterConditionSchema`: each operator family carries only its own operands (`value`, `values`, or `from` and
  `to`). Numbers must be finite. Instants are epoch milliseconds; a date-only value is `YYYY-MM-DD` text.
- `GridPageSchema(rowSchema)`: `rows`, `total` (or `null` when the server does not count) and `nextCursor`.

The API validates a query with these schemas and translates it in its own query code. It never turns a filter into
SQL text.

## The ports

All in `packages/ui-kit-logic/src/data-grid/ports/grid-ports.ts`:

| Port                   | Side  | What it does                                                                                           |
| ---------------------- | ----- | ------------------------------------------------------------------------------------------------------ |
| `GridQueryPort<TRow>`  | Read  | `load(query, { signal })` returns a page or a `GridLoadError`; `capabilities` says what it does itself |
| `GridCommandPort`      | Write | `execute(command, { signal })` returns `applied`, `rejected` or `conflict`, never rows                 |
| `GridPreferencesStore` | —     | Gets, sets and removes serialised preferences by key                                                   |
| `GridClipboard`        | —     | Reads and writes text: TSV and plain text, never HTML                                                  |
| `GridClock`            | —     | The time, in epoch milliseconds                                                                        |
| `GridTimeZoneSource`   | —     | The viewer's IANA zone, and a way to hear when it changes                                              |
| `GridWarnings`         | —     | Where configuration warnings go                                                                        |

Reads and writes are separate (CQRS). After a command, the grid reads again through the read port.

A query from untrusted input (a URL, saved preferences) goes through `createGridQuery`, which returns the query or the
reasons it was refused, as a value.

## The adapters that ship now

In `packages/ui-kit-logic/src/data-grid/adapters/grid-adapters.ts`:

- `createArrayGridQueryPort(rows, { catalog })`: a read port over a local array. Without a catalogue it pages and
  counts, and leaves sorting, filtering and search to the client, as its `capabilities` say. With one it runs the whole
  query as a server would. `createArrayGridFacetPort` and `createMemoryGridUrlState` are its facet and address-bar
  partners.
- `createRuntimeGridTimeZoneSource()` and `createFixedGridTimeZoneSource(zone)`.
- `systemGridClock` and `createFixedGridClock(epochMs)`.
- `consoleGridWarnings` (the default of `DataTable`) and `createMemoryGridWarnings()` for tests.

## How not to use it

- Do not import `@repo/query` in a kit component. Pass a port, or data and callbacks, from the app.
- Do not return rows from a command handler. Return how the command ended, and let the grid read again.

## Decisions

[ADR-0034](../../../../docs/decisions/ADR-0034-data-grid-ports.md),
[ADR-0038](../../../../docs/decisions/ADR-0038-data-grid-dates.md).

## The server

Everything a grid sends a server is a `GridQuery` from `@repo/contracts` (`grid.ts`): the sort order, the filter tree,
the global search, the page and the grouping. A server answers with a `GridPage`: the rows of one page, the total when it
counts, and the cursor of the next page. The todos' grid endpoints are the reference (`gridContract.todoGrid` in
`grid-contract.ts`); the API serves them under `/todos/grid`.

| Endpoint                       | Takes                                                               | Answers                                                                           |
| ------------------------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `QUERY /todos/grid`            | `GridQuery`                                                         | `GridPage<Todo>`                                                                  |
| `QUERY /todos/grid/facets`     | A filter and search, and up to 8 columns                            | Each column's values with their counts, the 100 most frequent and the rest summed |
| `QUERY /todos/grid/export`     | The sort, filter and search, the columns with headings, a time zone | Every matching todo as a CSV file, written as it is sent                          |
| `POST /todos/grid/update`      | A selection scope and the change (`{ done }`)                       | A `GridBulkOutcome`                                                               |
| `POST /todos/grid/remove`      | A selection scope                                                   | A `GridBulkOutcome`                                                               |
| `QUERY /grid-fixtures/records` | `GridQuery`                                                         | `GridPage<GeneratedRecord>`, from a million generated records. Tests only         |

### What a server accepts

- **Only the columns it names.** Each resource has a catalog of the fields a grid may sort, filter, search, count and
  export. Anything else, including `__proto__` and fields that exist on the resource but are not listed, is refused
  with `VALIDATION_FAILED` and the path of the offending part, such as `body.filter.children.0.field`. A server never
  passes a field or a value on to storage as text.
- **Only operators that fit the column.** Text takes `contains`, `startsWith` and the others; numbers and instants take
  `lt`, `between` and the others; `isEmpty` needs text or a column that can be empty. A value of the wrong kind is refused.
- **Bounded queries.** The contract caps the filter's depth and size, the sorts, the search, the set values and the page
  size, so no query is too large to translate.
- **No grouping.** A server grid sends the rows of a page and the client groups them; a query that groups is refused.

### Filters and sorting

A server sorts text without regard to case or accents, and numbers in text by value ("Todo 9" before "Todo 10").
`contains`, `startsWith` and `endsWith` ignore case; `eq` and `in` match the value exactly.
`neq`, `notContains` and `notIn` also match rows where the column is empty, as a person reading the grid expects: SQL's
`<>` would leave them out, so the translation adds `OR column IS NULL`. Every order ends with the ID, so rows with
equal values keep their places from page to page.

### Pages

- **Offset pages** (`{ kind: "offset", pageIndex, pageSize }`) come with the total, so a grid can show page numbers.
- **Cursor pages** (`{ kind: "cursor", cursor, pageSize }`, `cursor: null` for the first) continue after the last row of
  the page before, by its sort values, so rows added or removed before it neither repeat nor skip a row. A cursor
  belongs to its sort, filter and search: reading it with another one is refused, and so is a cursor the server did not
  make. Start again from the first page then.

### Selection, bulk changes and conflicts

A bulk change names its rows with a selection scope: `{ kind: "explicit", ids }`, up to 1,000, or
`{ kind: "all-matching", match, excluded, expectedCount }`, everything the filter and search match less some rows, with
the count the person confirmed. The server reads the selection again when the command runs and answers:

- `applied`, with how many rows changed;
- `conflict`, when picked rows are gone or another number of rows matches than confirmed. Nothing changed; show the new
  count and let the person decide again;
- `rejected`, when a row's own rules refuse the change, such as a locked todo. Nothing changed; the issues name the rows.

Changes are all or nothing, and the last write wins. Send an `Idempotency-Key` so that a retry changes nothing twice;
the same key answers with the first outcome.

### Export

The export endpoint writes every matching row, not only the page a grid holds, so a grid with a server source exports
through it. It refuses a bad query with the usual JSON error before it writes anything. Cells that a spreadsheet would
run as a formula (starting with `=`, `+`, `-`, `@`, a tab or a carriage return) are written with a `'` first, except
plain numbers such as `-5`. Instants are written as ISO 8601 in the time zone the request names, with its offset, so a
person in Kuala Lumpur and one in New York each read their own time.

### The million-row fixture

`QUERY /grid-fixtures/records` serves a million records that are made from their index when read, for tests of a grid
with a large server source. It exists only when the API runs with `GRID_FIXTURES_ENABLED=true`, which the API refuses
in production. Only `id`, `index` and `createdAt` can be sorted; any field can be filtered, and a filtered page reads at
most 100,000 records, so it may come back short or empty with a cursor to go on. The total is known only when nothing
is filtered.

## The client

### Purpose

A grid reads and writes through ports, never through a library. The ports are in `@repo/ui-kit-logic`
(`data-grid/ports/`); the adapters that fill them live at the edges: local arrays in `@repo/ui-kit-logic`, the API in
`@repo/query`, the address bar in each app. The grid and its engine therefore run the same way against a local array,
the todos' endpoint, a million generated records or a test double.

### Scope

This section covers the read side (`GridQueryPort`, `GridLiveQueryPort`, `GridFacetPort`), the write side
(`GridCommandPort`), the address bar (`GridUrlState`) and their adapters. Filtering semantics are in
[FILTERING.md](FILTERING.md); the components that use the ports are documented with them.

### Architecture

| Port                | What it does                                                                            | Adapters                                                                     |
| ------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `GridQueryPort`     | A grid query in, one `GridPage` out, with `capabilities` saying what the source does    | `createArrayGridQueryPort` (ui-kit-logic), `createGridQueryAdapter` (query)  |
| `GridLiveQueryPort` | The same, and `watch(query, listener)`: snapshots with stale and refreshing flags       | `createGridQueryAdapter`                                                     |
| `GridFacetPort`     | A `GridFacetRequest` in, `GridFacets` out, each field without its own conditions        | `createArrayGridFacetPort` (ui-kit-logic), `createGridFacetAdapter` (query)  |
| `GridCommandPort`   | A typed command in, `applied`, `rejected` or `conflict` out, never rows (CQRS)          | `createGridCommandAdapter` (query)                                           |
| `GridUrlState`      | The grid's own address parameters as a `Map`: `read`, `write({ replace })`, `subscribe` | `createMemoryGridUrlState` (ui-kit-logic), `useGridUrlState` (web and admin) |

Dependencies point inwards: `@repo/query` and the apps depend on `@repo/ui-kit-logic`'s ports, and `@repo/ui-kit-logic`
knows no React, DOM, router, TanStack Query or HTTP. `@repo/query` takes only types from it, except the facet adapter,
which calls `withoutGridField`. `@repo/ui` never imports a router: an app hands its grid the address bar.

The local array port and a server answer one query with the same rows: both plan the query with `planGridQuery` from
`@repo/contracts`, which checks it against the field policies, and the local port evaluates the plan
(`runGridQuery`).

### Responsibilities

- **`createArrayGridQueryPort(rows, { catalog })`** runs the whole query in memory, as a server would. Without a
  catalogue it only pages, and its capabilities tell the engine to sort and filter itself.
- **`createGridQueryAdapter(client, source)`** reads through the client's cache: one request for one input however many
  ask, cancellation by `signal`, retries of failures that may pass (2 unless set; a 4xx never), the next page fetched
  ahead (by offset, by cursor, or while pages are full when there is no total), the previous page kept on screen and
  marked `stale` while a new query loads, a `refreshing` flag for a background read, and an optional
  `refreshEveryMs`. Failures map to `aborted`, `forbidden` (401, 403), `invalid-query` (400, 404, or input the contract
  refuses before sending) and `unavailable`.
- **`createGridFacetAdapter(client, select)`** asks once for the fields the filter does not constrain and once per
  constrained field without its conditions, so that picking one option keeps the others countable.
- **`createGridCommandAdapter(client, route)`** turns a command into changes. `gridChange(calls, input, { rowId,
  columnId })` is one call per row, shown at once by the endpoint's registered optimistic update and taken back if
  refused; a 409 `CONFLICT` is a conflict, other refusals are rejections with an issue per field the server named.
  `gridBulkChange(calls, input)` is one call for a whole selection, answered with a `GridBulkOutcome`.
- **`useGridUrlState(names)`** keeps the grid's parameters (`gridUrlParamNames(prefix)`) beside the app's own, writes
  numbers and filters as compact JSON, reads back exactly what the grid wrote, and follows Back and Forward.

### How to use

The todos' grid endpoints take the grid query as it is, so their source is one line:

```ts
import {
  createGridCommandAdapter,
  createGridFacetAdapter,
  createGridQueryAdapter,
  gridBulkChange,
  gridEndpointSource,
} from "@repo/query";

const rows = createGridQueryAdapter(
  client,
  gridEndpointSource((api) => api.todoGrid.page),
);
const facets = createGridFacetAdapter(client, (api) => api.todoGrid.facets);
const commands = createGridCommandAdapter<CompleteTodos>(client, (api, command) => [
  gridBulkChange(api.todoGrid.update, { body: { selection: command.selection, changes: { done: true } } }),
]);
```

An endpoint with its own input says how a grid query becomes that input and how its answer becomes a page:

```ts
const source: GridQuerySource<Page<Todo>, Todo> = {
  read: (api, query, options) => api.todos.search.queryOptions(toSearchInput(query), options),
  page: ({ data, meta }) => ({ rows: data, total: meta.total ?? null, nextCursor: meta.nextCursor }),
  capabilities: { sorting: true, filtering: false, search: true, grouping: false, totals: true },
};
```

The address bar, in a route component of web or admin:

```ts
const url = useGridUrlState(gridUrlParamNames("deals_"));
const query = decodeGridQueryParams(url.read(), catalog, defaults, warnings, "deals_");
// on change: url.write(encodeGridQueryParams(next, defaults, "deals_"), { replace: isTyping });
```

The export endpoint is a download: `await api.todoGrid.export.call({ body: request }, { signal })` gives
`{ text, mediaType, fileName }`.

### How not to use

- Do not call `fetch` or TanStack Query from a grid or a screen: go through a port, so cancellation, retries and the
  cache behave the same everywhere (and apps never import TanStack Query).
- Do not return rows from a command handler, and do not patch the grid's rows after a command: the read port reads them
  again, and an optimistic update belongs to the endpoint (`registerOptimisticUpdate`).
- Do not put the grid's state in a route's `validateSearch` schema: the grid owns its parameters and reads them from
  the history itself, and a strict schema that strips unknown keys does not affect it.
- Do not tie a selection to a page: `createSelectionScope(gridQueryKey(query))` ties it to the rows the query matches.

### Dependencies

`@repo/contracts` (wire schemas, `planGridQuery`, `gridContract`), `@repo/ui-kit-logic` (ports, local adapters, query
domain), `@repo/query` (API adapters), `@tanstack/react-router` in the apps (address bar).

### Examples

The tests are the examples: `packages/query/src/grid/__tests__/` (the API adapters against a fake API),
`packages/ui-kit-logic/src/data-grid/adapters/__tests__/` (local ports) and `apps/{web,admin}/src/lib/__tests__/` (the
address bar on a memory history).

### Testing requirements

An adapter is tested against its port's behaviour, not its library: a fake API (`packages/query/test/fake-api.ts`) for
`@repo/query`, a memory history for the router. Every adapter keeps 100% coverage of all four measures.

### Known limitations

- The todos' `search` and `list` endpoints take page numbers, a title search and one sort, not a grid query; a grid on
  them needs its own `read` and capabilities that leave filtering to the client.
- A change sent by `gridChange` is never cancelled halfway, since the server may have made it; only a command not yet
  sent is cancelled.
- A command of several `gridChange`s is not all or nothing: changes that succeeded stay made and the issues name the
  rows that did not. Use a bulk endpoint for all or nothing.

### Red Flags & Anti-Patterns

- A grid component importing `@repo/query`, a router or `fetch`.
- A source whose `capabilities` claim filtering it does not do: the engine then trusts rows that were never filtered.
- Prefetching or caching in a screen beside the adapter: two caches disagree.
- Reading `location.search` by hand to find the grid's state instead of `GridUrlState`.

## In the DataTable

Every table is a server table (ADR-0054): a `DataTable` with a `source` port. The showcase's examples get theirs
from `apps/admin/src/features/showcase/application` (`useShowcaseDatasetSource`, `useShowcaseDatasetFacets`,
`useShowcaseRowCommands`, `useScopedShowcaseSource`), over `/showcase-datasets/:id` of the API. The table's own read pipeline
(`useGridSource`) turns its state into a `GridQuery` (`gridQueryOf`), asks the port, cancels the load before on every
change (an older answer never replaces a newer one), keeps the previous rows marked stale while the next page loads,
shows loading, refreshing and error states with Retry, and says "of many" when the server does not count. Every
feature that filters, sorts or pages writes the state; none loads on its own.

- **A port that can `peek`** (`createGridQueryAdapter` can) shows the page its cache holds for the query at once, on
  the server and in the hydrating render, and is not asked to load it: a route that prefetched the first page gets
  its rows server-rendered, and the browser fetches nothing again. Retry still loads.
- **A port that can `watch`** is followed instead of loaded (`useSyncExternalStore`), unless the table accumulates
  pages (`infiniteScroll()`): an invalidation of the cache or a background refresh shows by itself, so an app never
  makes a new port to reload. Rows of the query before stay on screen, marked stale, until the new page arrives.

```tsx
import { createGridFacetAdapter, createGridQueryAdapter, gridEndpointSource, useApiClient } from "@repo/query";
import { DataTable, faceting, filtering, pagination, sorting } from "@repo/ui/components/data-table";

function TodoGrid(): JSX.Element {
  const client = useApiClient();
  const source = useMemo(
    () =>
      createGridQueryAdapter(
        client,
        gridEndpointSource((api) => api.todoGrid.page),
      ),
    [client],
  );
  const facets = useMemo(() => createGridFacetAdapter(client, (api) => api.todoGrid.facets), [client]);
  return (
    <DataTable
      source={source}
      columns={columns}
      getRowId={(todo) => todo.id}
      aria-label="Todos"
      features={[filtering({ columns: { status: STATUS_FILTER } }), sorting(), pagination(), faceting({ port: facets })]}
    />
  );
}
```

- **The read port is the typed `source={port}` prop**, not a feature (the coordinator's decision for #51): a port
  injected through a prop keeps the row type without a cast, since the feature list is not typed by the row, and the
  table already owns the one read pipeline. Where a guide or a brief speaks of `dataSource({ port })`, write
  `source={port}`. The app builds the port with `@repo/query`'s adapters (it never imports TanStack Query), memoised
  on the client; its types (`GridQueryPort`, `GridFacetPort`, `GridCommandPort`, …) come from `@repo/query` too.
- **Infinite loading** is the table track's `infiniteScroll()` over the same port (cursor pages).
- **Facets** come from a `GridFacetPort` given to `faceting({ port })`; **export** from `exporting({ serverExport })`;
  neither goes through the read port.
