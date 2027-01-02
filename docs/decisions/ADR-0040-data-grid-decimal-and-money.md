# ADR-0040: Decimal maths and money: big.js, integer minor units, ISO 4217 exponents

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phases 5 and 9
- **Decided by:** Owner (answer 42: big.js for aggregations and integer minor units for currency; answer 27: the
  locale and currency come from the consumer; Phase 0 answer 11: the grid's currency renderer takes any ISO 4217 code,
  with a minor-unit exponent table in `ui-kit-logic`, and `SaleCurrencySchema` stays the app's own list). Agent: the
  four wrapped functions, the rounding modes and the use of `bigint`; the owner did not choose those separately.
- **Related:** [ADR-0038](ADR-0038-data-grid-dates.md), [ADR-0047](ADR-0047-data-grid-formula-engine.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [dependency decisions](../initiatives/data-grid/DEPENDENCY-DECISIONS.md) §3; the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md), finding 7 and defects D10 and D16

## Context

Every aggregate today is a float `reduce`: pivot (`packages/ui-kit-logic/src/table/pivot.ts:48-54`), the formula
functions SUM and AVERAGE (`packages/ui-kit-logic/src/spreadsheet/formula-evaluator.ts:281-290`), and money, which
divides minor units by `10 ** exponent` (`packages/ui/src/lib/format/money.ts:69-71`). `Math.min(...values)`
(`packages/ui-kit-logic/src/table/pivot.ts:52-54`) throws `RangeError` on a very large group.

`SaleCurrencySchema` allows only MYR (`packages/ui-kit-logic/src/money/sale-currency.ts:4`), with its exponent in
`SALE_CURRENCY_MINOR_UNIT_EXPONENTS` (`:14`). The grid must show whatever currency the consumer has.

## Options

| Option                                                      | For                                              | Against                                                              |
| ----------------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------- |
| Floats, as today                                            | No dependency                                    | Wrong sums and averages; not acceptable for money                    |
| Integer minor units only                                    | Exact currency sums with no dependency           | No answer for averages, ratios, percentages or non-currency decimals |
| **big.js for decimal maths, integer minor units for money** | Exact where it matters; rounding stated per call | One small dependency                                                 |
| decimal.js or bignumber.js                                  | More functions                                   | Larger; the grid needs four operations                               |

## Decision

**`big.js` in `@repo/ui-kit-logic`** for sums, averages, weighted averages, percentages and running totals. It is used
only inside `packages/ui-kit-logic/src/data-grid/aggregation/`, behind four functions (`add`, `divide`, `multiply`,
`round`). Each call states its rounding mode: half-even for money, half-up for percentages shown to people, or what the
column says.

**Money is integer minor units**, a `bigint` when a total may pass `Number.MAX_SAFE_INTEGER`. Floats are never used for
money. Aggregation never spreads a large array into a call.

**The currency renderer takes any ISO 4217 code.** A minor-unit exponent table for every ISO 4217 currency lives in
`ui-kit-logic`, built with the formatting work. `SaleCurrencySchema` stays the app's own list of currencies it sells in.

**Already added:** `big.js` ^7.0.1 and `@types/big.js` ^7.0.0 (dev) are dependencies of `@repo/ui-kit-logic` on the
branch `task/data-grid-deps` (whose tip is commit `087a8dea`; this package is commit `019f11c5`).

### The spec's §7 criteria

| Criterion                  | Answer                                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Missing capability         | Exact decimal sums, averages, weighted averages, percentages of total and running totals                   |
| Existing dependencies      | None does it. Integer minor units fix currency sums, not averages, ratios or other decimals                |
| Maintenance                | Mature and small; 7.0.1 published 2025-04-21; its author also keeps decimal.js and bignumber.js            |
| React 19                   | Not relevant: no React dependency                                                                          |
| Node and runtimes          | Pure JavaScript, no platform API; `import` and `require` entries; runs on browser, Node and React Native   |
| Browser-only parts         | None                                                                                                       |
| TypeScript strictness      | `@types/big.js` is fully typed                                                                             |
| Bundle size                | About 6 KB minified, 3 KB gzip (estimate), in the main grid chunk                                          |
| Licence                    | MIT, no dependencies                                                                                       |
| If it becomes unmaintained | Four wrapped functions in one folder; replace them with decimal.js or a scaled-`bigint` routine of our own |

## As built (decimal and format tracks, 2027-01-01)

The decimal work changed where big.js sits. Instead of four functions in `aggregation/`, there is one value object.

- **`GridDecimal`** (`packages/ui-kit-logic/src/data-grid/decimal/`) is the package's single exact decimal type and
  its only big.js import. It uses a private constructor (`BigJs()`), so the global `Big` settings are never touched.
  No big.js type leaves the file. Aggregation, grouping, pivoting, money and the formula engine
  ([ADR-0047](ADR-0047-data-grid-formula-engine.md)) all use it.
- **Parsing is bounded:** 400 characters, exponents within ±1000, and a scale of at most 100.
- **Rounding is explicit:** `half-even` (the default), `half-up`, `toward-zero` or `away-from-zero`. Only an operation
  that can lose digits takes a scale and a mode.
- **Floats are read through their shortest round-trip text**, so `0.1` is 0.1. For money, an unsafe float integer is
  refused, not rounded.
- **`Money`** is a `bigint` of minor units plus a `CurrencyUnit { code, exponent }`.
  - The exponent comes through the `CurrencyMinorUnitLookup` port. Its adapter, `iso4217CurrencyMinorUnitLookup`,
    reads the format module's ISO 4217 table, which is the one table and the one `CurrencyCodeSchema`.
  - `allocate` uses the largest remainder, so the parts always add up.
  - Mixing currencies is an error value.
- **Results are values.** `AggregateValue` is decimal, money, count, empty, division-by-zero or error. Blank cells are
  counted and skipped. Invalid cells are counted with up to 10 samples, and are never read as 0.
- **The wire carries exact text.** Decimals are canonical strings and minor units are integer strings.

The server-aggregation schemas (`GridAggregateRequestSchema`, `GridAggregateResponseSchema` and their parts:
`CurrencyCodeSchema`, `GridRoundingModeSchema`, `GroupKeySchema`, `AggregationRequestSchema`) are in
`packages/contracts/src/grid.ts`, as Phase 0 answer 3 puts wire schemas. `ui-kit-logic/src/data-grid/aggregation/server.ts`
keeps the port and the anti-corruption reader, `readGridAggregateResponse`, which imports them. The grid's own modules
re-export the four shared parts, so there is one definition of each.

## As built (analytics track, 2027-01-01)

- **The server pivot is one aggregate request per pair of depths.** `planServerPivot` sends one
  `GridAggregateRequest` per (row depth, column depth), at most (R+1)×(C+1). Each groups by the row levels, then the
  column levels, without subtotals, so every cell is a server aggregate of its own records.
  - `serverPivotResult` assembles the same `PivotResult` the local pivot gives, so one component draws both. A test
    checks them cell by cell.
  - It warns for each part of a configuration it cannot send: record filters (which belong in the query), value
    filters, and a percentage of a row or column total.
  - It needs no new wire contract: the schemas are `@repo/contracts`'.
- Aggregates are written exactly (`formatDecimalStringValue`, `formatPercentageDecimalStringValue`). `Intl` reads the
  decimal text, so no float holds the value.

## Consequences

- **Good:** totals and averages are exact, with rounding written down.
- **Good:** any currency the consumer has can be shown.
- **Bad:** big.js values are slower than floats; aggregation is benchmarked in Phase 13.
- **Bad:** an exponent table of every ISO 4217 currency must be kept when the standard changes.

## Look at this again when

- The aggregation benchmarks are too slow at 100,000 rows.
- ISO 4217 adds or changes a currency's minor unit.
