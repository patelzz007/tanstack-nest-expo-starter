# Data grid formatting

## Purpose

One place that turns a cell's raw value into the text a person reads, and decides how it is styled. Every surface of
the data grid (cells, footers, KPI tiles, exports) asks the same functions, so `-1234.5` in MYR reads `(RM 1,234.50)`
in the table, the CSV and the PDF alike, and an instant reads the same wall-clock time in every place a viewer sees it.

## Scope

In `@repo/ui-kit-logic`, folder `src/data-grid/format/` (framework-free: no React, DOM or I/O):

| Area                   | Files                                                | What it does                                                                                       |
| ---------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Currencies             | `currency.ts`, `iso-4217-table.ts`, `minor-units.ts` | Every ISO 4217 code and its minor-unit exponent; exact minor units to a decimal string             |
| Results                | `format-result.ts`                                   | `FormatResult`: `formatted` (text, tone, negative), `empty` or `invalid` (with a reason)           |
| Numbers                | `number-format.ts`, `intl-cache.ts`                  | Number, currency and percentage formats with precision, separators and three negative styles       |
| Dates                  | `date-format.ts`, `time-zone.ts`                     | Instants in a zone, calendar dates that never shift, relative time; the viewer's zone as a value   |
| Custom formats         | `number-pattern.ts`, `date-pattern.ts`               | A small, parsed pattern language (`#,##0.00;(#,##0.00)`, `dd MMM yyyy`): never `eval`              |
| Column formats         | `column-format.ts`                                   | `ColumnFormatSchema`: one parsed value object per column; `formatCellValue` dispatches on it       |
| Conditional formatting | `conditional-rule.ts`, `conditional-format.ts`       | Rules (threshold, range, text, date range, percentage, formula, predicate) → semantic style tokens |
| KPIs                   | `kpi.ts`                                             | Display-side derivations: change, direction, sentiment, achievement, variance                      |

Out of scope: storing values, computing aggregates (the data source's), evaluating formulas (the formula track's
engine, reached through `FormulaConditionPort`) and decimal arithmetic (the decimal track; it needs only
`minorUnitExponentOf`).

## Architecture

The folder is the formatting **domain**: pure functions over Zod-parsed value objects. It uses two **ports**, and
the adapters live at the edges:

- Phase 1's `GridTimeZoneSource` (`{ current(): string; subscribe(listener) }`, `data-grid/ports/grid-ports.ts`):
  where the viewer is. The domain takes the zone as a value (`viewerTimeZone: string | null`), never the port. The
  runtime adapter, `createRuntimeGridTimeZoneSource()`, reads `Intl.DateTimeFormat().resolvedOptions().timeZone`; the
  web hook `useViewerDisplayRegion` (`components/data-table-cells/shared/cell-format-context.tsx`) reads it only after
  hydration, and passes `null` on the server and while hydrating. Tests use `createFixedGridTimeZoneSource(zone)` or
  pass the zone directly.
- `FormulaConditionPort` and `RowPredicate`: how a `formula` or `predicate` condition is evaluated. The domain never
  parses or runs a formula itself.

There is no command or query bus here: formatting is presentation, and CQRS would add nothing.

### Time zones and the server render (Phase 0 answer 2)

An instant is stored as epoch milliseconds and shown on **each viewer's own wall clock**: 1:00 am on 1 January 2027 in
Kuala Lumpur (`2026-12-31T17:00:00Z`) reads 12:00 pm on 31 December 2026 in New York. `resolveDisplayRegion` picks the
zone in this order:

1. the consumer's zone (`timeZone` on the provider, e.g. from a saved profile), when the runtime knows it;
2. the viewer's zone, read from the `GridTimeZoneSource` once the runtime can know it;
3. `PLATFORM_DISPLAY_REGION.timeZone` (`Asia/Kuala_Lumpur`).

The server cannot know the viewer's zone, so the server render and the hydrating client both use step 3 and write
identical text; after hydration the client re-renders in the viewer's zone. The web adapter does this with
`useSyncExternalStore` (server snapshot `null`), so React never reports a hydration mismatch. Relative times
("5 minutes ago") need a clock, so they render as the absolute time until the client has one
(`useCellClock`, refreshed every 30 s).

`PLATFORM_DISPLAY_REGION` is the same `DisplayRegion` the rest of the app uses (`src/time/display-region.ts`); a
`FormatContext` extends it with `nowMs`. The grid does not keep its own region type.

A **calendar date** (`LocalDate`, `YYYY-MM-DD`: a birthday, an invoice date) has no zone. It is written in UTC and never
moves to another day, wherever the viewer is.

## Responsibilities

- Parse every format once (Zod) and fail closed: a value that cannot be written is `invalid` with a reason, never a
  wrong number.
- Currency: accept any ISO 4217 code (Phase 0 answer 11). Amounts arrive as integer minor units (`number` or `bigint`)
  and become an exact decimal string before `Intl.NumberFormat` sees them, so large amounts keep every digit.
  `SaleCurrencySchema` in the app stays the app's own list.
- Negative styles: `minus` (`-1,234`), `parentheses` (`(1,234)`) and `tone` (minus sign plus the `danger` tone). The
  tone is a token, never a colour.
- Conditional formatting: compile rules once, warn (never throw) for invalid rules, unknown columns, unknown
  predicates and too many rules; **throw only for a duplicate rule id** (Phase 0 answer 7). Resolution is
  deterministic and independent of the order rules were written in: rules sort by `priority` (lower first), then
  cell before row scope, then id; each style facet (tone, surface, weight) takes the first matching rule that sets it;
  `stopIfTrue` ends the search. Records are never mutated.
- KPIs: derive display values from a `KpiValue` without dividing by zero or overflowing (`safePercentage` returns
  `no-base`, `zero-base` or `out-of-range`).

## How to use it

```ts
import {
  ColumnFormatSchema,
  compileConditionalRules,
  formatCellValue,
  resolveCellStyle,
  resolveDisplayRegion,
} from "@repo/ui-kit-logic";

const region = resolveDisplayRegion({ locale: "en-MY", viewerTimeZone: "America/New_York" });
const amount = ColumnFormatSchema.parse({ type: "currency", currency: "MYR", negative: "parentheses" });
formatCellValue(-123_450, amount, { ...region, nowMs: null }); // { kind: "formatted", text: "(RM 1,234.50)", … }

const { compiled, warnings } = compileConditionalRules(
  [{ id: "late", columnId: "daysLate", condition: { kind: "threshold", operator: "gt", value: 30 }, style: { tone: "danger" } }],
  { columnIds: new Set(["daysLate"]) },
);
resolveCellStyle(compiled, "daysLate", { row, rowId: row.id, getValue: (id) => row[id] });
```

In React, use the cell renderers (see [RENDERERS.md](RENDERERS.md)) under a `DataTableCellFormatProvider locale="en-MY"`:
they call these functions and apply the zone rule above.

## How not to use it

- Do not format money from a float (`12.34`): pass minor units (`1234`).
- Do not call `new Date(...).toLocaleString()` in a cell: it uses the runtime's zone and mismatches on hydration.
- Do not convert a calendar date to an instant to format it; use `localDate` / `formatLocalDateValue`.
- Do not return a colour from a rule; return a `CellStyleToken`.
- Do not build a custom pattern from user input with string concatenation and `eval`; parse it with
  `parseNumberPattern` / `parseDatePattern` and keep the `ok: false` error for the user.

## Dependencies

`zod`, `date-fns`, `@date-fns/tz` (all already in the lockfile) and the runtime's `Intl`. No React.

## Examples

| Value                        | Format                                         | en-MY, viewer in New York       |
| ---------------------------- | ---------------------------------------------- | ------------------------------- |
| `123450`                     | `currency`, `MYR`                              | `RM 1,234.50`                   |
| `1234`                       | `currency`, `KWD` (exponent 3)                 | `KWD 1.234`                     |
| `-42`                        | `number`, `negative: "parentheses"`            | `(42)`                          |
| `0.256`                      | `percentage`, `input: "ratio"`, 0 decimals     | `26%`                           |
| `Date.UTC(2026, 11, 31, 17)` | `dateTime`                                     | `31 Dec 2026, 12:00`            |
| `"2027-01-01"`               | `localDate`, `fullDate`                        | `Friday, 1 January 2027`        |
| `-1234.5`                    | `numberPattern`, `#,##0.00;[danger](#,##0.00)` | `(1,234.50)` in the danger tone |

## Testing requirements

`packages/ui-kit-logic/src/data-grid/format/__tests__/` covers every formatter at 100% statements, branches, functions
and lines: currencies with exponents 0, 2 and 3 and unknown codes, the three negative styles, KL against New York, DST
edges (New York's spring-forward and fall-back days), calendar dates that would shift in a naive conversion, pattern
limits, and fast-check properties that conditional resolution is order-independent and deterministic. The
hydration rule is tested in `@repo/ui` (`cell-format-context.test.tsx`, `date-cell.test.tsx`): server HTML is
hydrated with no recoverable error and no console error.

## Known limitations

- Locales for dates are a fixed map (`en`, `en-US`, `en-GB`, `en-MY`, `de`, `ms`, `zh`, `ta`, `ar`); other locales
  write dates in English month names with the locale's numbers.
- Relative time is rounded down (`formatDistanceStrict`) and refreshes every 30 s, not every second.
- Custom number patterns support `0 # , . %`, quoted text, escapes, up to three sections and a `[tone]` per section;
  no scientific notation, fractions or conditions in a pattern.
- The ISO 4217 table is a snapshot (List One, published 2026-09-17); a code added later reads as `unknown` until
  the table is regenerated.
- The web app's older helpers in `packages/ui/src/lib/format/` are not yet moved onto this domain.

## Red Flags & Anti-Patterns

- A date that differs between the server HTML and the first client render: the zone rule was bypassed.
- `toFixed`, `parseFloat` or `Number(…) / 100` on money.
- A `switch` on currency codes anywhere outside the table.
- A conditional rule that writes to the row, or whose result depends on the order rules were added.
- A rule style holding `#ff0000`, `red-500` or any other raw colour.
- A formula condition evaluated with `eval`, `Function` or a regular expression built from user text.
