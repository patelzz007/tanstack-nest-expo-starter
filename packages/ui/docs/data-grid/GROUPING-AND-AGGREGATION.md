# Grouping and aggregation

## Purpose

This guide covers the grid's grouping and aggregation domain. It sorts rows into a tree of groups and computes the
counts, subtotals and grand totals of each group exactly. No float is involved, so a total of 0.1 and 0.2 is 0.3 and
an average of money is never off by a fraction of a cent.

## Scope

These parts are in place, all of them in `@repo/ui-kit-logic` under `src/data-grid/`:

| Module         | What it holds                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------------- |
| `decimal/`     | `GridDecimal`, the exact decimal number (over big.js), and the rounding modes                        |
| `money/`       | `Money` in integer minor units, `CurrencyUnit`, and the `CurrencyMinorUnitLookup` port               |
| `aggregation/` | Measures, the built-in and custom aggregators, `AggregateValue`, and the server aggregation contract |
| `grouping/`    | Group keys, `groupRows`, expand and collapse (`flattenGroupTree`), and the in-memory server adapter  |

The table features that draw groups and totals in `DataTable` are in `packages/ui`, and have their own section,
[In DataTable](#in-datatable). Pivoting has a guide of its own, [PIVOTING.md](PIVOTING.md).

## Architecture

```mermaid
flowchart LR
  rows["rows (any shape)"] --> measure["GridMeasure: read each cell once"]
  measure --> classified["ClassifiedMeasure: value | blank | invalid"]
  classified --> sample["MeasureSample of any row set"]
  sample --> engine["computeAggregate + AggregatorRegistry"]
  engine --> value["AggregateValue (decimal | money | count | empty | division-by-zero | error)"]
  rows --> group["groupRows: levels, sorts, having"]
  classified --> group
  group --> tree["GroupNode tree + GroupTotals"]
```

- **The domain is framework-free.** It uses no React, DOM, router or TanStack Query and does no I/O. It runs in the
  browser, in Node and on the phone.
- **The objects are value objects.** `GridDecimal` and `Money` are immutable and can only be built through
  constructors that check their input. Aggregates are tagged unions, so a result is never a bare float.
- **Errors are values.** A bad cell, an unknown aggregator or a division by zero comes back as data. Only a duplicate
  id throws (`DuplicateAggregatorIdError`, `DuplicateMeasureIdError`), because it would make results ambiguous.
- **big.js is hidden.** Only `decimal/decimal.ts` imports it, through a private constructor. Its global settings are
  never touched.
- **The ports are interfaces in this package:**
  - `CurrencyMinorUnitLookup` gives a currency's exponent. The grid's adapter is
    `iso4217CurrencyMinorUnitLookup` (`data-grid/adapters/`), over the formatting module's ISO 4217 table; any object
    with `minorUnitExponent(code)` will do.
  - `GridAggregateSource<TQuery>` is server aggregation. The pivot tests answer through an in-memory double
    (`pivot/__tests__/local-aggregate-source.ts`); the HTTP adapters are in `@repo/query`.

## Responsibilities

**Reading cells.** Each measure's cells are read once (`classifyMeasure`). The same rules apply to every aggregator:

| Cell                                                         | Rule                                                                                                                                                 |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `null`, `undefined`, or text that is empty once trimmed      | **Skipped and counted** in `stats.nulls`                                                                                                             |
| Not decimal notation (`"abc"`, `"1,000"`, `NaN`, `Infinity`) | **Reported**: counted in `stats.invalid`, with the first 10 in `stats.invalidSamples` (row, reason, preview). Never coerced to 0                     |
| A number                                                     | Read through its shortest round-trip text: `0.1` is exactly 0.1, and `2 ** 60` is `1152921504606847000`                                              |
| Text or a bigint                                             | Exact, at any size                                                                                                                                   |
| A money cell                                                 | Must be whole minor units. A fraction is `not-an-integer`. A float past `Number.MAX_SAFE_INTEGER` is `unsafe-integer`; pass a bigint or text instead |
| Text longer than 400 characters, or past `1e±1000`           | `too-long` or `out-of-range` (`DECIMAL_LIMITS`)                                                                                                      |

**The aggregators.** Each one reads only valid values.

| Id                | Result                                                                                                                                                                             | Nothing to read |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `sum`             | Exact                                                                                                                                                                              | `empty`         |
| `average`         | Sum ÷ count, rounded                                                                                                                                                               | `empty`         |
| `min`, `max`      | Exact, with no spread of large arrays                                                                                                                                              | `empty`         |
| `count`           | The number of valid values                                                                                                                                                         | `count` 0       |
| `distinctCount`   | Distinct values: `1.0` and `1` are one value, and a category is compared by its text                                                                                               | `count` 0       |
| `median`          | The middle value, or the mean of the middle two, rounded                                                                                                                           | `empty`         |
| `percentOfTotal`  | A **fraction** (0.25 is 25%) of the grand total, or of the parent's total with `percentOf: "parent"`. A zero total gives `division-by-zero`                                        | `empty`         |
| `runningTotal`    | The total of the preceding siblings plus this group's own sum                                                                                                                      | `empty`         |
| `weightedAverage` | Σ(value × weight) ÷ Σ weight, over the values whose weight is valid. A zero weight total gives `division-by-zero`. A measure without `weight` gives an `unsupported-measure` error | `empty`         |

**Rounding.** Results that divide (`average`, `median`, `percentOfTotal`, `weightedAverage`) are rounded to the
request's `scale` (default 10, at most 100) with its `rounding` mode. The default mode is `half-even`; the others are
`half-up`, `toward-zero` and `away-from-zero`. Money is always rounded once, to a whole minor unit, with that same mode.
Sums, minimums, maximums and running totals are exact.

**Money.**

- `Money` holds a `bigint` of minor units and a `CurrencyUnit`, which is the code and the ISO 4217 exponent (0–4).
- Decimal text converts both ways exactly (`Money.parse`, `toDecimalString`). Text with more places than the currency
  is an error unless a rounding mode is named.
- `allocate` and `split` share an amount out by largest remainder, so the parts always add up: 100.00 into three
  parts is 33.34, 33.33 and 33.33.
- Mixing currencies is a `currency-mismatch` error value.
- A money measure has one currency. It aggregates in minor units and its results are `Money`.

**Grouping (`groupRows`).**

- **Keys:** `null` and `undefined` go to the **null bucket**, and blank text goes to the **empty bucket**. Every other
  value is compared by its text, so `1` and `"1"` are one key.
- **Ids:** a group's id is the JSON array of its path's key tokens, such as `["vNorth","n"]`. The same data always
  gives the same ids.
- **Subtotals** come from each group's own source rows, never from its children, so there is no average of averages.
  The grand total is in `result.total`.
- **Order:** groups are sorted `by: "key"` by default, ascending, with numbers compared as numbers and the null and
  empty buckets last. A level can also sort `by: "aggregate"` (ties go by key, then by first appearance) or keep
  `by: "first-seen"` order. The result never depends on the input order.
- **`ensureKeys`** gives a level buckets that exist with no rows, such as every month of a year.
- **`having` filters** hide the groups of one level whose aggregate fails a comparison. Anything that is not a number
  fails. The groups they hid, and those groups' rows, are counted in `result.hidden`. Totals, percentages and running
  totals are computed before the filter hides anything.
- **Bounds:** at most 8 levels. Any more are ignored, with a warning in `result.warnings`.

**Expand and collapse.** `flattenGroupTree(groups, collapsed)` lists the lines a grid draws. A collapsed group shows
only its header, which still carries its count and subtotals.

**Server aggregation.**

- The grid sends a `GridAggregateRequest` (levels, optional pivot columns, measures, totals, `maxGroups`) beside its
  query.
- In the response, decimals are canonical text and minor units are integer text. The wire carries no floats, and
  every list is bounded.
- The request and response schemas are in `@repo/contracts` (`GridAggregateRequestSchema`, `GridAggregateResponseSchema`),
  so a server validates with the same ones.
- `readGridAggregateResponse` checks a response and turns it into `AggregateValue`s. A value it cannot read becomes an
  `invalid-response` error.

## How to use it

```ts
import { classifyMeasure, computeAggregate, findAggregate, groupRows, sampleMeasure, type GridMeasure } from "@repo/ui-kit-logic";

interface Sale {
  readonly region: string | null;
  readonly amountMinor: number; // whole sen
  readonly quantity: number;
}

const revenue: GridMeasure<Sale> = {
  id: "revenue",
  kind: "money",
  unit: { code: "MYR", exponent: 2 },
  read: (sale) => sale.amountMinor,
  weight: (sale) => sale.quantity,
};

const result = groupRows(sales, {
  levels: [
    {
      field: "region",
      key: (sale) => sale.region,
      sort: { by: "aggregate", measure: "revenue", aggregator: "sum", direction: "desc" },
    },
  ],
  measures: [{ measure: revenue, aggregations: [{ aggregator: "sum" }, { aggregator: "percentOfTotal", scale: 4 }] }],
});

for (const group of result.groups) {
  const sum = findAggregate(group.aggregates, "revenue", "sum"); // { kind: "money", value: Money } | { kind: "empty" } | …
}
```

To aggregate a flat list, use `aggregateRows(rows, measure, requests)`. To aggregate any set of rows, classify once and
sample by index: `computeAggregate(sampleMeasure(classified, indexes), request)`.

DataTable offers no custom aggregators: a server computes every aggregate, and it runs named aggregations only, never
code sent from the browser (#51, D5).

## In DataTable

Four features put the domain on a `DataTable`. They are exported from `@repo/ui/components/data-table`:

| Feature                     | What it adds                                                                                                         |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `grouping(options?)`        | Group rows, expand and collapse each group, and a "Group by" menu (`control: false` hides it)                        |
| `aggregation({ measures })` | The measures: which column, decimal or money (with its currency), and which aggregations each group shows            |
| `totals(options?)`          | The grand total (in the footer, `sticky` by default) and where subtotals go: `"header"`, `"row"`, `"both"`, `"none"` |
| `conditionalFormatting(…)`  | Row and cell styles from the domain's rules (see [FORMATTING.md](FORMATTING.md)); tones, never raw colours           |

`analyticsPreset({ measures, … })` returns grouping, aggregation, totals, the chart panel and, given `rules`,
conditional formatting, as one feature list.

```tsx
import { aggregation, DataTable, grouping, totals } from "@repo/ui/components/data-table";

<DataTable
  analyticsSource={salesAnalytics}
  columns={columns}
  getRowId={(sale) => sale.id}
  aria-label="Sales"
  features={[
    grouping({ defaultExpanded: false }),
    aggregation({ measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum", "count"] }] }),
    totals({ subtotals: "header" }),
  ]}
  initialAnalyticsState={{ grouping: [{ column: "region" }, { column: "product" }] }}
/>;
```

- **State.** The grouping levels, the expanded groups, the group filters (`having`), the view and the pivot are the
  analytics state. Pass `analyticsState` to control a slice, `initialAnalyticsState` to start one, and listen with
  `onAnalyticsStateChange(next, change)`, which names the slice that changed.
- **Exact numbers.** A money cell is in minor units; every subtotal and total is the domain's exact aggregate,
  written by the formatting domain in the viewer's locale. An empty group reads "—", never 0.
- **Group filters.** A filter of the "Group by" menu hides groups by an aggregate (for example a sum of at least
  RM 5). It compares money in the currency's major units, so "5" means RM 5. Hidden groups are counted in a note
  under the table, never dropped in silence.
- **Accessibility.** Each group row has a row header naming the level and value ("Region: North"), its toggle is a
  button with `aria-expanded`, and the indent is `padding-inline-start`, so right-to-left tables indent from the
  right. The grand total is a row header in the footer. All three densities apply to group and total rows.
- **Speed.** The group tree is built once per change of rows, levels, filters or measures (a test counts the calls),
  not on every render.
- **Key figures and charts** above a grouped table are the analytics panels; see [RENDERERS.md](RENDERERS.md).
- **The head is the table's own.** The grouped view draws `DataTableHead` and `DataTableColGroup`, so `sorting()`,
  `columnSizing()` and the column menu work as in a plain table. Widths persist in the same `columnSizing` slice.
- **Sorting.** A press on a grouping level's column orders that level's groups by key; a press on a measure's column
  orders every level's groups by that measure's first aggregation, and the records inside them by the column. Shift
  adds a sort, as in a plain table. The sort is the grid's one `sorting` slice, so it is in the address and in saved
  views. A level with an order of its own (`sort` in its grouping state, or from the "Group by" menu) keeps it first:
  the header then only breaks that level's ties, and still orders the records inside its groups.
- **Selection.** With `rowSelection()`, each record, each group and the header have a checkbox. A group's tick selects
  every record it matches, loaded or not, open or closed. A group with some records ticked shows a dash. The selection
  is the domain's `AnalyticsSelection` (ui-kit-logic `analytics/analytics-selection.ts`): picked records and groups,
  and the ones taken back out. Changing the filter, the search or the grouping clears it.
  - With `bulkActions()`, the bar acts on that selection. Picked records go by id. Groups go as one query: the filter,
    AND an OR of each picked group's conditions (less the groups taken out), OR the picked ids. Rows taken back out go
    as `excludedRowIds`. A person confirms the count first.
  - A tick whose query would pass the filter bounds (depth 4, 20 children, 100 conditions, 1,000 set values) is
    refused, and the live region says why.
- **On a server.** Pass `analyticsSource`, a `GridAnalyticsPort` (`createGridAnalyticsAdapter` in `@repo/query`). The
  server then filters, searches, sorts, groups, counts, aggregates and pages, and the view draws its answer. The port's
  cached answer is read during render (`peek`), so a server render carries the groups.
  - Each open group shows a first page of 50 children. "Show more" asks for 50 more, up to 500 (the contract's bound).
  - The API's executor is `apps/api/src/platform/grid/grid-groups.ts`. It is behind the catalogue's `groupable` and
    `measure` allow-list, and computes exact decimals through big.js.
- **One implementation of the grouping semantics for the grouped view: the server's.** It groups in
  `apps/api/src/platform/grid`. `groupRows` in ui-kit-logic is left only under the pivot's local model, which seven
  pivot tests still read (marked `TODO(#51 local pivot)`) until the server pivot carries value filters, their hidden
  count, the column limit's note and the domain's warnings; it goes with that model. Both follow
  the same contract (`@repo/contracts` `grid-analytics.ts`): key order, empty values in one `isEmpty` group, exact
  aggregates, half-even rounding by default. Their tests check the same hand-computed cases.
- **Treegrid.** A grouped table has `role="treegrid"`. Each row has `aria-level`, and a group row has `aria-expanded`.
  On a group's toggle, the right arrow opens a closed group and the left arrow closes an open one; they swap in
  right-to-left text. Changes are said through the grid's one live region. Rows glide and fade when groups sort, open
  and close, but only the rows in view move.

## How not to use it

- Do not group or total in the page and pass the result to the table. Pass the records and let the features group
  them, so totals, filters and saved views stay in step.
- Do not turn an aggregate into a float to format it. Hand the `AggregateValue` to the formatting module, and call
  `toApproximateNumber()` only to draw something, such as a bar's length.
- Do not pass money as a float of major units (`12.34`). Pass whole minor units (`1234`), or text and a bigint when
  the amount may pass `Number.MAX_SAFE_INTEGER`.
- Do not mix currencies in one money measure. Group by currency first.
- Do not treat `empty` as zero. An empty group has no sum. Show it as such (for example "—").
- Do not compute totals from the cells or child groups. Use `result.total` and each group's own aggregates.
- Do not rely on hidden groups to keep data private. `having` changes the view; the API is what decides who may see
  what (spec §10).

## Dependencies

- `big.js` 7 (MIT), used only inside `decimal/decimal.ts`.
- `zod`, for the request and wire schemas.
- `fast-check`, a dev dependency, for the property tests.

## Examples

| Input                                          | Aggregation                      | Result                                    |
| ---------------------------------------------- | -------------------------------- | ----------------------------------------- |
| `0.1`, `0.2`                                   | `sum`                            | `decimal 0.3`                             |
| `10.10`, `20.20`, blank, `0.1`, `0.2`, `"abc"` | `average`                        | `decimal 7.65`; nulls 1, invalid 1        |
| minor units `1`, `4` (MYR)                     | `average`                        | `money 0.02` (2.5 sen, half-even)         |
| minor units `1`, `4` (MYR)                     | `average`, `rounding: "half-up"` | `money 0.03`                              |
| value `5`, weight `0`                          | `weightedAverage`                | `division-by-zero`                        |
| no rows                                        | `sum` / `count`                  | `empty` / `count 0`                       |
| `Number.MAX_SAFE_INTEGER` × 2 + `10n ** 30n`   | `sum`                            | `decimal 1000000000000018014398509481982` |

## Testing requirements

- **Hand-computed reference datasets.** The tests are in `decimal/__tests__`, `money/__tests__`,
  `aggregation/__tests__` and `grouping/__tests__`. Each aggregator has its own case, and so do empty groups, nulls,
  invalid cells, large values, division by zero, scale and rounding.
- **Property tests (fast-check, spec §11.4):**
  - Every aggregate is the same whatever the input order.
  - The sums of two parts equal the sum of the whole.
  - Group sums at every level equal the grand total, and group counts add up to the row count.
  - The group tree does not depend on the input order.
  - Money allocation always adds up to the original amount.
  - Decimal and money text round-trips, and so does every wire value.
- **Coverage:** 100% on statements, branches, functions and lines for every file.

## Known limitations

- **Group by is a menu, not drag and drop.** Levels are added, moved and removed from the "Group by" menu.
- **The grouped view needs a server.** It groups nothing in the browser: without `analyticsSource` it lists the
  table's own rows as they came, ungrouped, and warns once of a grouping.
- **Group filters run on the server.** The "Group by" menu's filters travel as the request's `having` (money in major
  units, a percentage as a fraction); the server leaves the failing groups out and counts them, over the whole tree.
  A filter whose value is not a number, or whose aggregate the request lacks, is left out with a warning.
- **Aggregators on a server:** `sum`, `average`, `min`, `max`, `count`, `distinctCount` and `percentOfTotal` (of the
  grand total, or with `percentOf: "parent"` of the parent group). Any other is left out of the request, with a
  warning, and a level cannot be ordered by it.
- **Selecting groups** names each group by the conditions the server sends, and records by the server's `idField`.
- **Show more stops at 500** children per group, the contract's page bound. Past that, narrow the filter.
- **Measure kinds:** decimal, money and category only. Dates are grouped through a key function, such as
  `(row) => monthOf(row.at)`, not aggregated.
- **Distinct counts compare text.** A category's distinct count uses each value's text, so `true` and `"true"` count
  as one.
- **Speed.** On the development Mac, grouping 100,000 rows by two levels with sum, average and median takes about 0.4 s,
  measured once, during development. The figures for Phase 11 belong in `PERFORMANCE.md`.
- **`runningTotal` across siblings** uses the siblings' final order. Sorting a level by `runningTotal` sorts it by
  each group's own sum.

## Red Flags & Anti-Patterns

- `Number(…)` or `parseFloat` on an amount before aggregating it.
- `reduce((a, b) => a + b)` over money or decimals anywhere in the grid.
- `Math.min(...values)` or `Math.max(...values)` on a large group (a `RangeError`).
- A total shown as `0` for a group with no values.
- An invalid cell silently counted as zero.
- An aggregator keyed by a plain object built from saved input (a prototype-pollution risk). The registry uses a
  `Map`.
- Throwing for anything other than a duplicate id.
