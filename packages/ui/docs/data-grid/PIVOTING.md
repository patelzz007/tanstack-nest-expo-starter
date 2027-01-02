# Pivoting

## Purpose

The pivot module turns records into a cross-tab: row groups down the side, column groups across the top, and in every
cell one or more aggregates of one or more values. Row, column and grand totals come with it. It is a module of its
own, not a grouping option (spec §5.6). Every number in it is exact, and **it never drops a record without counting
it**.

Since #51 (round 2) the server computes every pivot: the API's analytics endpoint, through `@repo/grid-engine`, the one
executor. Nothing is pivoted in the browser; this module plans the requests, checks the configuration and reads the
answers into a `PivotResult`.

## Scope

This guide covers `packages/ui-kit-logic/src/data-grid/pivot/`:

| File              | What it holds                                                                                                   |
| ----------------- | --------------------------------------------------------------------------------------------------------------- |
| `pivot-config.ts` | `PivotConfigSchema` (version 1), `migratePivotConfig`, `parsePivotConfigJson`, `serializePivotConfig`           |
| `pivot.ts`        | The read model: `PivotResult`, its axes, cells, counts, truncation and warnings                                 |
| `server-pivot.ts` | `resolvePivotConfig`, `planServerPivot`, `loadServerPivot`, `peekServerPivot`, `preloadServerPivot` and friends |

`analytics/analytics-pivot.ts` (`analyticsPivotSource`) carries each request to a `GridAnalyticsPort`. The
`pivoting()` table feature lives in `packages/ui` and has its own section, [In DataTable](#in-datatable). Formatting
and export are the formatting and export modules' work.

## Architecture

```mermaid
flowchart LR
  config["PivotConfig (saved, versioned)"] --> resolve["resolvePivotConfig against the table's fields (warnings)"]
  resolve --> plan["planServerPivot: one request per row depth × column depth"]
  plan --> server["the analytics endpoint (grid-engine): value filters, groups, aggregates"]
  server --> read["serverPivotResult: axes, cells, counts"]
  read --> limit["column limit: a second round (columnScope) for the overflow column"]
```

- **The configuration is data.** `PivotConfig` is plain JSON-safe data with a `version`, so it can be saved in a view,
  put in a URL or sent to a server.
  - Every list and string in it is bounded (`PIVOT_LIMITS`): 8 dimensions, 32 values, 16 aggregations a value, 1,000
    filter keys and 10,000 collapsed ids.
  - Duplicates (a value id, a dimension field, an aggregator listed twice, a filter key) are parse issues, not crashes.
  - Parsing builds fresh objects, so `__proto__` in saved JSON is dropped.
- **The table's fields bind the configuration.** A `PivotFieldSet` names the dimension fields and the measure fields
  (DataTable builds it from its columns). The configuration names fields by id.
- **Every cell is computed by the server from its own records**, never from other cells.
- **Value filters run on the server.** They go with every request (`valueFilters`, on the row levels), so a hidden
  row group counts nowhere, and the server says how many records it hid (`hidden.rowCount`).
- **The overflow column is exact.** When there are more leaf columns than `maxColumns`, a second round asks, per row
  depth, for the aggregates of the hidden column groups only (`columnScope`).

## Responsibilities

**The configuration:**

- `rows` and `columns`: dimensions, each with a `field` and a `sort`. (`ensureKeys`, buckets shown with no records, is
  in the schema for saved views, but a server pivot does not add them, and warns.)
  - `sort: { by: "key" }` is the default: ascending, with the null bucket last.
  - `sort: { by: "value" }` sorts by one value's aggregate: row totals for a row dimension, column totals for a
    column dimension.
  - `sort: { by: "first-seen" }` is read as key order, with a warning.
- `values`: each value has an `id`, a measure `field` and one or more `aggregations`, plus an optional `scale`,
  `rounding`, `percentOf` (only `grand` is computed) and `label`.
- `filters`: record filters by key. A server pivot does not send them (the table's query filters the records), and
  warns.
- `valueFilters`: hide the row groups at `depth` (the deepest level by default) whose aggregate fails a comparison
  with an exact decimal `operand`.
- `totals`: flags for the renderer. Totals are always computed.
- `maxColumns`: the column limit, 200 by default and at most 10,000.
- `collapsed`: the ids of the collapsed row and column groups.

**Versioning.** `migratePivotConfig(saved)` reads any saved version and returns the current one. Version 1 is the
first. A configuration with no version, or with a version this release cannot read, is refused with
`unsupported-version` rather than misread. When version 2 comes, it adds one step here that turns a version 1 into a
version 2.

**What the pivot cannot use is left out with a warning, never thrown.**

| Warning                | When                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------- |
| `unknown-field`        | A dimension names a field the table does not offer; record filters; `ensureKeys` (a server adds no groups)    |
| `not-a-measure`        | A value's field is not a measure field                                                                        |
| `unknown-aggregator`   | An aggregation the server does not compute, or a `percentOf` other than `grand`. A value with none is dropped |
| `unknown-sort-value`   | A dimension sorts by an aggregate the pivot does not compute, or by first-seen order. It sorts by key instead |
| `unknown-value-filter` | A value filter on an aggregate the pivot does not compute, or on a row level that does not exist              |
| `columns-truncated`    | There are more leaf columns than `maxColumns`; the overflow column sums the rest                              |

`result.config` is the configuration as applied.

**Cells and totals.**

- `cell(rowId, columnId, valueId, aggregator)` returns `{ value: AggregateValue, rowCount }`.
  - A `null` row id means every row, which gives the column totals. A `null` column id means every column, which gives
    the row totals. `cell(null, null, …)` is the grand total.
  - An unknown id holds no records.
- `count(rowId, columnId)` is a cell's record count.
- `percentOfTotal` divides by the grand total.

**Empty buckets.**

- A record with no value (or an empty text) under a dimension goes to the null bucket (`["n"]`). It is not dropped.
  A value of spaces only is its own group, named "(Blank)", as in the grouped view.
- A cell with no records is `{ value: { kind: "empty" }, rowCount: 0 }`; a count of no records is 0.

**Collapse.** A collapsed group is drawn as a leaf in `rows.leaves` or `columns.leaves`, and its cells hold its
subtotals.

**The column limit never hides data.**

- `columns.leaves` holds the first `maxColumns` leaf columns in display order.
- `truncation` gives `limit`, `totalColumns`, `shownColumns`, `hiddenColumns` and `hiddenRecords`.
- `overflow(rowId, valueId, aggregator)` is the server's aggregate of the row's records in the hidden columns (the
  second round), so a renderer can show a "more" column.
- The row totals still cover every column.

**Every record is accounted for:**

```text
counts.input = counts.filteredOut + counts.hiddenByValueFilter + counts.included
counts.included = Σ count(row leaf, shown column leaf) + truncation.hiddenRecords
```

A value filter is evaluated on the records that pass the query's filter and search, before it hides any. The server
then leaves the row groups it hid, with their records, out of the whole pivot: cells, totals and columns.

## How to use it

```ts
import { analyticsPivotSource, iso4217CurrencyMinorUnitLookup, loadServerPivot, migratePivotConfig } from "@repo/ui-kit-logic";

const saved = migratePivotConfig({
  version: 1,
  rows: [{ field: "region", sort: { by: "value", value: "rev", aggregator: "sum", direction: "desc" } }],
  columns: [{ field: "quarter" }],
  values: [{ id: "rev", field: "revenue", aggregations: ["sum", "percentOfTotal"], scale: 4 }],
});
if (saved.ok) {
  // `analytics` is the table's GridAnalyticsPort (createGridAnalyticsAdapter in @repo/query); the match binds its query.
  const source = analyticsPivotSource(analytics, { filter: null, search: "" });
  const loaded = await loadServerPivot(source, saved.config, { signal, lookup: iso4217CurrencyMinorUnitLookup });
  if (loaded.ok) {
    const pivot = loaded.value;
    for (const row of pivot.rows.leaves) {
      for (const column of pivot.columns.leaves) {
        const { value } = pivot.cell(row.id, column.id, "rev", "sum"); // Money, exact
      }
      const rowTotal = pivot.cell(row.id, null, "rev", "sum");
      const more = pivot.truncation === null ? null : pivot.overflow(row.id, "rev", "sum");
    }
  }
}
```

To save a configuration, use `serializePivotConfig(config)`. To read it back, use `parsePivotConfigJson(text)`, which
reports `invalid-json`, `unsupported-version` or `invalid` with the issues.

## On the server

`loadServerPivot(source, config, { signal, lookup, fields? })` asks a `ServerPivotSource` for one aggregate request
per pair of row and column depths, at most `(rows + 1) × (columns + 1)`, then, when columns are past the limit, one
request per row depth for the overflow. With `fields`, the configuration is checked first (`resolvePivotConfig`).
What a server cannot apply is a warning, never a silent difference:

- record filters (filter on the server, in the query);
- `percentOf: "row"` and `"column"` (only the share of the grand total is computed);
- sorting by first-seen order (the server's order is used);
- `ensureKeys` (only the groups with records are shown).

**A server render carries the pivot.** `preloadServerPivot` starts every request of both rounds through the source's
`preload` (the analytics port's, which fills the query cache) and waits for them; `peekServerPivot` reads the pivot
from what the source holds, at once, or gives `null`. DataTable waits on the first during a server render and reads
the second while rendering, so the HTML has the cross-tab and a hydrated page does not ask again.

## In DataTable

`pivoting(options?)` adds a pivot view to a `DataTable`, with a "Table" and "Pivot" switch. The pivot settings panel
lists the dimensions for rows and columns, the values and their aggregations, totals, and value filters.
`pivotPreset({ aggregation, … })` opens the table in the pivot view, with the measures, so money pivots in its
currency. The table's `analyticsSource` computes it; a table without one says so in the pivot view.

```tsx
import { aggregation, DataTable, pivoting } from "@repo/ui/components/data-table";

<DataTable
  source={sales}
  analyticsSource={salesAnalytics}
  columns={columns}
  getRowId={(sale) => sale.id}
  aria-label="Sales"
  features={[
    aggregation({ measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }] }),
    pivoting({
      initialView: "pivot",
      initialConfig: {
        version: 1,
        rows: [{ field: "region" }],
        columns: [{ field: "quarter" }],
        values: [{ id: "amount", field: "amount" }],
      },
    }),
  ]}
/>;
```

- **Headers.** Column groups are nested header rows; every cell names its row and column headers with `headers`,
  so a screen reader reads "North, Q1, Sum of Amount". Both axes expand and collapse from their headers.
- **Never silent.** When `maxColumns` hides columns, a "more" column holds their overflow and a note says how many
  columns and records are hidden. Hidden row groups (value filters) are counted too.
- **While a new answer loads**, the last pivot stays on screen, marked busy (`aria-busy`), so the header or toggle
  that was pressed keeps focus. The first load shows a loading state; a failure shows why, with a retry.
- **Saved views.** The configuration is the analytics state's `pivot` slice. `usePersistedPivot(preferences,
  warnings)` reads it from, and saves it to, the grid preferences' pivot blob. A saved configuration that cannot be
  read is a warning, and the pivot starts empty.

  ```tsx
  const preferences = useGridPreferences({ scope: { gridId: "sales" }, columnIds, store, warnings });
  const { pivot, savePivot } = usePersistedPivot(preferences, warnings);
  <DataTable
    …
    analyticsState={pivot === undefined ? {} : { pivot }}
    onAnalyticsStateChange={(next, change) => change.slice === "pivot" && savePivot(next.pivot)}
  />;
  ```

- **Another source.** `pivotSource` (a `ServerPivotSource`) replaces the one DataTable makes of `analyticsSource`
  (`analyticsPivotSource`, with the table's filter and search). A late answer to an old configuration is ignored.
- **Sorting from the headers.** With `sorting()`, the headers order the pivot the way a table's headers do, and each
  says its order through `aria-sort`:
  - The corner orders the row groups by key, ascending then descending.
  - A measure header of the row totals (or of the one column, when nothing pivots across) orders the row groups by that
    aggregate: descending, then ascending, then back to key order.
  - The column-totals row header orders the column groups by the first measure, in the same cycle.

  Every level of the axis takes the order. It is the `pivot` slice's dimension `sort`, so it is saved with the pivot.
  The server sorts both axes. The cycle is `pivot-sort-cycle.ts` in ui-kit-logic.

- **Column sizing.** With `columnSizing()`, the corner and every measure header have the table's resize handle: drag,
  the arrow keys, Home and End. Enter or a double-click resets the width, since a pivot has no content to fit to. The
  widths live in the grid's `columnSizing` slice under keys no column takes: `pivot:rows` and
  `pivot:value:<value>:<aggregator>` (`pivot-widths.ts`). They persist, and go into saved views, with the table's.
  The preferences reconcile keeps them.

## How not to use it

- Do not build cell totals by adding up cells. Ask for `cell(rowId, null, …)` or `cell(null, columnId, …)`.
  Averages and medians of cells are wrong.
- Do not cap the columns yourself by slicing. Set `maxColumns` and draw `overflow`, so nothing vanishes.
- Do not store `PivotResult` objects. Store the configuration and pivot again.
- Do not put field ids from user input into code. Fields are the table's columns, and saved configurations refer to
  them by id.
- Do not use the pivot to keep data private. It shows the records the API gives it, so the API must decide which those
  are.

## Dependencies

- The grid's own `grouping/` (group keys), `aggregation/`, `decimal/` and `money/` modules, and `@repo/contracts`.
- `zod`.
- No third-party pivot library.

## Examples

Take the reference dataset in `pivot/__tests__/server-pivot.test.ts`: amounts by region down and quarter across.

|           | Q1    | Q2           | Q3  | total  |
| --------- | ----- | ------------ | --- | ------ |
| North     | 150.5 | 25.25        | —   | 175.75 |
| South     | 10    | — (1 record) | 0.1 | 10.1   |
| (null)    | —     | 5            | —   | 5      |
| **total** | 160.5 | 30.25        | 0.1 | 190.85 |

- With `maxColumns: 2`, Q3 is hidden. `truncation` is `{ limit: 2, totalColumns: 3, shownColumns: 2,
  hiddenColumns: 1, hiddenRecords: 1 }`, and `overflow(South)` is 0.1, from the second round.

## Testing requirements

- `pivot/__tests__/server-pivot.test.ts` answers the plan with an in-memory double (`local-aggregate-source.ts` over
  `group-rows.ts`, both test-only). It covers the plan, value filters and their hidden count, both rounds, the
  overflow, every warning, peek and preload, empty cells and answers that do not parse.
- `pivot/__tests__/pivot-config.test.ts` covers the defaults, the bounds, the duplicates, the version handling,
  prototype safety and the save-and-read round trip.
- `@repo/grid-engine`'s `grid-pivot` tests cover what the server computes: groups, aggregates, value filters,
  column scope and their refusals.
- In `packages/ui`, the pivot tests render DataTable over the fake server (`test/grid-fake.ts`), and
  `data-table-pivot.server.test.tsx` renders one on the server, waiting for both rounds.
- **Coverage:** 100% on all four measures.

## Known limitations

- **Running totals and the row and column percentage bases** are not computed by the server.
- **Value filters** apply to row groups only.
- **The column limit** applies to columns only. Rows are expected to be virtualised.
- **The formats and the export** of a pivot are the formatting and export modules' work.
- **The settings panel has no record filters.** Filter the records before they reach the table, or in the server
  query.
- **A pivot refetches the whole plan** when an axis is collapsed (from the cache, when it holds the answers).
- **One width per measure.** A measure's aggregation has one width in every column group and the totals. A single
  column group cannot be sized on its own, since groups come and go with the data.
- **Do not name a table column `pivot:…`.** Those ids are kept for the pivot's widths.
- **`useGridPreferences` is not yet in the package entry.** It lives in `internal/data-grid`; until it is exported,
  only code inside `packages/ui` can save a pivot this way.

## Red Flags & Anti-Patterns

- A pivot column list cut with `slice(0, n)` and nothing to say what was cut.
- Totals computed from rounded cells.
- A configuration read with `JSON.parse` and used without `migratePivotConfig`.
- A saved configuration with no `version`.
- A float anywhere between a record and a cell.
- A throw for an unknown field in a saved view. It is a warning, and the rest of the view still works.
