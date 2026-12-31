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

- `createArrayGridQueryPort(rows)`: a read port over a local array. It pages and counts; sorting, filtering, search and
  grouping are left to the client, as its `capabilities` say.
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
