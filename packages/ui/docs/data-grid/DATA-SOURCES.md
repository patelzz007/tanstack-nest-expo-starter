# Data grid: data sources and ports

Status: Phase 1 defines the ports and the platform-free adapters. The `@repo/query` adapter and the API's endpoints
follow in later phases.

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
