# Pivoting

## Purpose

The pivot module turns records into a cross-tab: row groups down the side, column groups across the top, and in every
cell one or more aggregates of one or more values. Row, column and grand totals come with it. It is a module of its
own, not a grouping option (spec §5.6). Every number in it is exact, and **it never drops a record without counting
it**.

## Scope

This guide covers `packages/ui-kit-logic/src/data-grid/pivot/`:

| File              | What it holds                                                                                         |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| `pivot-config.ts` | `PivotConfigSchema` (version 1), `migratePivotConfig`, `parsePivotConfigJson`, `serializePivotConfig` |
| `pivot.ts`        | `pivotRows`, which turns rows, a configuration and fields into a `PivotResult`                        |

The module also holds `server-pivot.ts`, which builds the same `PivotResult` from a server's aggregates (see
[On the server](#on-the-server)). The `pivoting()` table feature lives in `packages/ui` and has its own section,
[In DataTable](#in-datatable). Formatting and export are the formatting and export modules' work.

The old `table/pivot.ts` (`pivotDataTableRows`), which allowed one dimension of each kind and used float aggregates, was
deleted in plan 13.6. `pivotRows` replaces it.

## Architecture

```mermaid
flowchart LR
  config["PivotConfig (saved, versioned)"] --> resolve["resolve against fields + registry (warnings)"]
  rows --> filter["record filters (counted: filteredOut)"]
  filter --> screen["value filters on row groups (counted: hiddenByValueFilter)"]
  screen --> axes["groupRows ×2: row axis, column axis"]
  axes --> limit["column limit (truncation + overflow)"]
  axes --> cells["cell(row, column, value, aggregator), on demand and remembered"]
```

- **The configuration is data.** `PivotConfig` is plain JSON-safe data with a `version`, so it can be saved in a view,
  put in a URL or sent to a server.
  - Every list and string in it is bounded (`PIVOT_LIMITS`): 8 dimensions, 32 values, 16 aggregations a value, 1,000
    filter keys and 10,000 collapsed ids.
  - Duplicates (a value id, a dimension field, an aggregator listed twice, a filter key) are parse issues, not crashes.
  - Parsing builds fresh objects, so `__proto__` in saved JSON is dropped.
- **Fields bind the configuration to the rows.** Each `PivotField<TRow>` has an `id`, an optional
  `dimension(row) → key` and an optional `measure` (a decimal, money or category measure). The configuration names
  fields by id.
- **The two axes are group trees** built with `groupRows`. They get its stable ids, null and empty buckets,
  deterministic order and `ensureKeys`.
- **Every cell is computed from its own records**, never from other cells. Cells are computed on demand and
  remembered, so a pivot with 10,000 cells is cheap until it is drawn.

## Responsibilities

**The configuration:**

- `rows` and `columns`: dimensions, each with a `field`, a `sort` and optional `ensureKeys` (buckets shown with no
  records).
  - `sort: { by: "key" }` is the default: ascending, with the null and empty buckets last.
  - `sort: { by: "value" }` sorts by one value's aggregate: row totals for a row dimension, column totals for a
    column dimension.
  - `sort: { by: "first-seen" }` keeps the order the keys first appear in.
- `values`: each value has an `id`, a measure `field` and one or more `aggregations`, plus an optional `scale`,
  `rounding`, `percentOf` (`grand`, `row` or `column`) and `label`.
- `filters`: record filters by key, `include` and `exclude`, on any dimension field.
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

| Warning                | When                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| `unknown-field`        | A dimension, value or filter names a field that does not exist                                   |
| `not-a-dimension`      | The field has no `dimension` reader                                                              |
| `not-a-measure`        | A value's field has no `measure`                                                                 |
| `unknown-aggregator`   | An aggregation is not in the registry. A value left with none is dropped                         |
| `unknown-sort-value`   | A dimension sorts by an aggregate the pivot does not compute. It sorts by key instead            |
| `unknown-value-filter` | A value filter on an aggregate the pivot does not compute, or on a row level that does not exist |
| `columns-truncated`    | There are more leaf columns than `maxColumns`                                                    |

`result.config` is the configuration as applied. Only two fields with one id throw (`DuplicatePivotFieldError`).

**Cells and totals.**

- `cell(rowId, columnId, valueId, aggregator)` returns `{ value: AggregateValue, rowCount }`.
  - A `null` row id means every row, which gives the column totals. A `null` column id means every column, which gives
    the row totals. `cell(null, null, …)` is the grand total.
  - An unknown id holds no records.
- `count(rowId, columnId)` is a cell's record count.
- `percentOfTotal` divides by the grand total, by the cell's row total (`percentOf: "row"`) or by its column total
  (`percentOf: "column"`).
- `runningTotal` adds up across the columns of one depth, left to right, within a row. In the row-total column it is
  the row's own sum.

**Empty buckets.**

- A record with no value under a dimension goes to the null bucket (`["n"]`), and one with a blank value to the empty
  bucket (`["e"]`). Neither is dropped.
- A cell with no records is `{ value: { kind: "empty" }, rowCount: 0 }`.
- `ensureKeys` gives a dimension buckets that appear even with no records.

**Collapse.** A collapsed group is drawn as a leaf in `rows.leaves` or `columns.leaves`, and its cells hold its
subtotals.

**The column limit never hides data.**

- `columns.leaves` holds the first `maxColumns` leaf columns in display order.
- `truncation` gives `limit`, `totalColumns`, `shownColumns`, `hiddenColumns` and `hiddenRecords`.
- `overflow(rowId, valueId, aggregator)` aggregates the row's records in the hidden columns, so a renderer can show a
  "more" column.
- The row totals still cover every column.

**Every record is accounted for:**

```text
counts.input = counts.filteredOut + counts.hiddenByValueFilter + counts.included
counts.included = Σ count(row leaf, shown column leaf) + truncation.hiddenRecords
```

A value filter is evaluated on the records that pass the record filters, before it hides any. It then removes the row
groups it hid, with their records, from the whole pivot: cells, totals and columns.

## How to use it

```ts
import { migratePivotConfig, pivotRows, type PivotField } from "@repo/ui-kit-logic";

const fields: readonly PivotField<Sale>[] = [
  { id: "region", dimension: (sale) => sale.region },
  { id: "quarter", dimension: (sale) => sale.quarter },
  { id: "revenue", measure: { kind: "money", unit: { code: "MYR", exponent: 2 }, read: (sale) => sale.amountMinor } },
];

const saved = migratePivotConfig({
  version: 1,
  rows: [{ field: "region", sort: { by: "value", value: "rev", aggregator: "sum", direction: "desc" } }],
  columns: [{ field: "quarter", ensureKeys: ["Q1", "Q2", "Q3", "Q4"] }],
  values: [{ id: "rev", field: "revenue", aggregations: ["sum", "percentOfTotal"], scale: 4, percentOf: "row" }],
});
if (saved.ok) {
  const pivot = pivotRows(sales, saved.config, { fields });
  for (const row of pivot.rows.leaves) {
    for (const column of pivot.columns.leaves) {
      const { value } = pivot.cell(row.id, column.id, "rev", "sum"); // Money, exact
    }
    const rowTotal = pivot.cell(row.id, null, "rev", "sum");
    const more = pivot.truncation === null ? null : pivot.overflow(row.id, "rev", "sum");
  }
}
```

To save a configuration, use `serializePivotConfig(config)`. To read it back, use `parsePivotConfigJson(text)`, which
reports `invalid-json`, `unsupported-version` or `invalid` with the issues.

## On the server

`loadServerPivot(source, config, { signal, lookup })` asks a `ServerPivotSource` (the `GridAggregateSource` port
with the consumer's query bound) for one aggregate request per pair of row and column depths, at most
`(rows + 1) × (columns + 1)`, and builds a `PivotResult` that matches `pivotRows` cell for cell. A test compares
the two over the reference dataset. Some parts of a configuration cannot be sent, and each is a warning, never a
silent difference:

- record filters and value filters (filter on the server, in the query);
- `percentOf: "row"` and `"column"` (only the share of the grand total is computed);
- sorting by first-seen order (the server's order is used);
- the aggregates of truncated columns (the overflow gives the record count, and an empty value).

## In DataTable

`pivoting(options?)` adds a pivot view to a `DataTable`, with a "Table" and "Pivot" switch. The pivot settings panel
lists the dimensions for rows and columns, the values and their aggregations, totals, and value filters.
`pivotPreset({ aggregation, … })` opens the table in the pivot view, with the measures, so money pivots in its
currency.

```tsx
import { aggregation, DataTable, pivoting } from "@repo/ui/components/data-table";

<DataTable
  source={sales}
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

- **On the server.** Pass `pivotSource` and the view loads through `loadServerPivot`, with loading, failed (with a
  retry) and ready states. A late answer to an old configuration is ignored. With `analyticsSource` (a
  `GridAnalyticsPort`; see [GROUPING-AND-AGGREGATION.md](GROUPING-AND-AGGREGATION.md)), the pivot loads through it
  (`analyticsPivotSource` in ui-kit-logic), with the table's filter and search, so `pivotSource` is not needed.
- **Sorting from the headers.** With `sorting()`, the headers order the pivot the way a table's headers do, and each
  says its order through `aria-sort`:
  - The corner orders the row groups by key, ascending then descending.
  - A measure header of the row totals (or of the one column, when nothing pivots across) orders the row groups by that
    aggregate: descending, then ascending, then back to key order.
  - The column-totals row header orders the column groups by the first measure, in the same cycle.

  Every level of the axis takes the order. It is the `pivot` slice's dimension `sort`, so it is saved with the pivot.
  A row sort goes to the server; the column groups are ordered over the server's aggregates. The cycle is
  `pivot-sort-cycle.ts` in ui-kit-logic.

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
- Do not put field ids from user input into code. Fields are the consumer's own list, and saved configurations refer
  to them by id.
- Do not use the pivot to keep data private. It shows the records it is given, so the API must decide which those are.

## Dependencies

- The grid's own `grouping/`, `aggregation/`, `decimal/` and `money/` modules.
- `zod`.
- No third-party pivot library.

## Examples

Take the reference dataset in `pivot/__tests__/pivot.test.ts`: amounts by region down and quarter across.

|           | Q1    | Q2           | Q3  | total  |
| --------- | ----- | ------------ | --- | ------ |
| North     | 150.5 | 25.25        | —   | 175.75 |
| South     | 10    | — (1 record) | 0.1 | 10.1   |
| (null)    | —     | 5            | —   | 5      |
| **total** | 160.5 | 30.25        | 0.1 | 190.85 |

- With `maxColumns: 2`, Q3 is hidden. `truncation` is `{ limit: 2, totalColumns: 3, shownColumns: 2,
  hiddenColumns: 1, hiddenRecords: 1 }`, and `overflow(South)` is 0.1.
- A `percentOfTotal` for North × Q1 is 0.7886 of the grand total, 0.8563 of the row total and 0.9377 of the column
  total.
- A `runningTotal` along North is 150.5, 175.75 and 175.75.

## Testing requirements

- `pivot/__tests__/pivot.test.ts` uses a hand-computed reference dataset. It covers every cell and total, several
  values and aggregations, money, categories, the three percentage bases, running totals, sorting, record and value
  filters, `ensureKeys`, collapse on both axes, truncation and overflow, every warning, and duplicate fields.
- `pivot/__tests__/pivot-config.test.ts` covers the defaults, the bounds, the duplicates, the version handling,
  prototype safety and the save-and-read round trip.
- **Property tests (fast-check):**
  - The pivot never loses a record: the cells, the truncated count and the filtered counts always add up to the input.
  - For every row, the shown cells plus the overflow equal the row total.
  - Any valid configuration survives a save and a read unchanged.
- **Coverage:** 100% on all four measures.

## Known limitations

- **Running totals** follow the column axis, within a row. There is no running total down the rows.
- **Value filters** apply to row groups only.
- **The column limit** applies to columns only. Rows are expected to be virtualised.
- **Speed.** On the development Mac, a pivot of 100,000 records with two row levels and 40 columns takes about 0.3 s to
  build, and about 0.5 s for all 14,000 cells with two aggregations each. It was measured once, during development. The
  figures for Phase 11 belong in `PERFORMANCE.md`.
- **The formats and the export** of a pivot are the formatting and export modules' work.
- **The settings panel has no record filters.** Filter the records before they reach the table, or in the server
  query.
- **A server pivot refetches the whole plan** when an axis is collapsed.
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
