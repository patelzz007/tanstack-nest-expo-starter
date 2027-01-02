# Data grid cell renderers

## Purpose

Twenty read-only cell renderers that any table in the kit (`DataTable`, `Spreadsheet`) can put in a column, and a
typed registry so a column names one by key. They turn one cell's value into accessible, density-aware, right-to-left
safe output, using the formatting domain in `@repo/ui-kit-logic` (see [FORMATTING.md](FORMATTING.md)).

## Scope

`packages/ui/src/components/data-table-cells/`, one folder per renderer, each with its tests in `__tests__/`:

| Key          | Component        | Shows                                                                       | Value                                           |
| ------------ | ---------------- | --------------------------------------------------------------------------- | ----------------------------------------------- |
| `text`       | `TextCell`       | Text, truncated with a title, a highlighted term, an optional copy button   | `string`                                        |
| `number`     | `NumberCell`     | A number with the column's precision, separators and negative style         | `number`, `bigint`                              |
| `currency`   | `CurrencyCell`   | Money in any ISO 4217 currency, fixed per column or per row                 | integer minor units                             |
| `percentage` | `PercentageCell` | A percentage, from percent units or a ratio                                 | `number`                                        |
| `progress`   | `ProgressCell`   | A bar, ring or gauge between `min` and `max`, with an optional target tick  | `number`                                        |
| `sparkline`  | `SparklineCell`  | The row's series as a line, area, bars, dots, range band or dot matrix      | ignored; `points(row)`                          |
| `bar`        | `BarCell`        | An in-cell bar: value, diverging, bullet over bands, split lanes or a stack | `number`; ignored for `stacked`                 |
| `heatmap`    | `HeatmapCell`    | The value on one of five tints of a tone                                    | `number`                                        |
| `trend`      | `TrendCell`      | A signed change with an arrow, coloured by whether it is good news          | `number` (the change)                           |
| `status`     | `StatusCell`     | A status pill from a typed list of statuses and tones                       | `string`, `number`, `boolean`                   |
| `badge`      | `BadgeCell`      | A label in a badge, one variant per column or per row                       | `string`, `number`, `boolean`                   |
| `rating`     | `RatingCell`     | Read-only stars, or "4.5 / 5"                                               | `number`                                        |
| `date`       | `DateCell`       | An instant in the viewer's zone, absolute or relative; or a calendar date   | epoch ms, or `YYYY-MM-DD` with `dateOnly: true` |
| `avatar`     | `AvatarCell`     | An image with an initials fallback, the name and an optional second line    | `string` (the name)                             |
| `link`       | `LinkCell`       | A link to http, https, mailto or a same-site path; plain text otherwise     | `string` (the words)                            |
| `action`     | `ActionCell`     | Inline action buttons and a "More actions" menu                             | ignored                                         |
| `check`      | `CheckCell`      | Yes, No or N/A as an icon and a word, toned by which answer is good         | `boolean`, `"yes"`, `"no"`, `"na"`              |
| `rank`       | `RankCell`       | A position, a medal for the top three and the movement since last time      | integer ≥ 1                                     |
| `chips`      | `ChipsCell`      | A row's labels as badges, the rest behind "+N" with a tooltip listing them  | ignored; `chips(row)` (≤ 100)                   |
| `strip`      | `StripCell`      | Marks across a period: tiles, an image strip, a swarm on an axis, or a span | ignored; from the row (≤ 120 marks)             |

### Variants

A **key** is a new kind of value or a new reading; a **variant** draws the same reading another way, so a column can
switch between variants without changing its data. Each variant with options of its own has its own config type, and
the key's config is a union discriminated by `variant`, so an option of one variant is a compile error on another.

| Key         | Variants                                                             | Config types                                                                                   |
| ----------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `progress`  | `bar` (default), `ring`, `gauge` (a half ring)                       | `ProgressCellConfig`                                                                           |
| `sparkline` | `line` (default), `area`, `bars`, `dots`, `range-band`, `dot-matrix` | `SparklineSeriesCellConfig`, `SparklineRangeBandCellConfig`, `SparklineDotMatrixCellConfig`    |
| `bar`       | `value` (default), `diverging`, `bullet`, `split`, `stacked`         | `BarValueCellConfig`, `BarBulletCellConfig`, `BarSplitCellConfig`, `BarStackedCellConfig`      |
| `strip`     | `tiles` (default), `images`, `swarm`, `span`                         | `StripTilesCellConfig`, `StripImagesCellConfig`, `StripSwarmCellConfig`, `StripSpanCellConfig` |

Why each one is where it is:

- **`gauge`** is a progress variant: the same value between `min` and `max`, with the same target, drawn as a half
  ring. Its name is the progress name ("72 of 100, target 80").
- **`bullet`, `split` and `stacked`** are bar variants, as PRESETS.md names them. A bullet is a value bar over up to
  five named bands (`MAX_BULLET_BANDS`) with a target ("72 of target 80, Fair"); split draws the cell's value and
  `second(row)` in two lanes on one scale ("Headhaul 120, Backhaul 80"); stacked draws `segments(row)` end to end, each
  in a chart slot's colour and fill pattern (`lib/charts/chart-encodings.ts`), with the legend in the name ("Total 100:
  Email 40, Chat 35, Phone 25"), at most `MAX_BAR_SEGMENTS` (12).
- **`dots`, `range-band` and `dot-matrix`** are sparkline variants, because each draws the row's series. Dots keep the
  sparkline's name; a range band is the series' lowest to highest value on an axis the column can share, with the
  latest marked ("Range 42 to 61, latest 48"); a dot matrix grades each point into the heatmap's five levels, shown
  by tint and size, in one to four rows (`MAX_DOT_MATRIX_ROWS`) ("5 values from 0 to 100, latest 100").
- **`check`, `rank`, `chips` and `strip`** are keys: each reads a different kind of value (an answer, a position, a
  list, marks over a period) that no existing renderer reads.
- **`strip`'s four variants** cover PRESETS.md's "marks on a shared axis across a period" (a timeline of tiles, a
  promotion band, a lot-score swarm, a schedule span) and an image or avatar strip with an initials fallback and
  "+N" overflow (`maxVisible`, default 4).

Shared parts (`shared/`): `DataTableCellProps`, densities, the format provider, the cell clock, the labels, the
placeholder, the "+N" overflow with its tooltip (`cell-overflow.tsx`), token classes, `cell-number` (reading numbers
and per-row options) and `safe-url`. `registry/cell-registry.tsx` holds `cellRenderer`, `DataTableCell` and
`DATA_TABLE_CELL_RENDERER_KEYS` (twenty keys). `data-table-cells.tsx` is the public entry.

Not built here: editors (the spreadsheet's) and showcase examples.

## Architecture

The renderers are **presentation adapters**: they take a row and a value, call the framework-free formatting domain,
and render with design-system parts (`Badge`, `StatusBadge`, `Rating`, `Avatar`, `Button`, `DropdownMenu`, `Tooltip`,
all on Base UI). There is no state beyond a copy confirmation and the clock, no fetching and no business rules: a status's
meaning, an action's effect and a link's address all come from the column's config.

Every renderer has the same props:

```ts
interface DataTableCellProps<TRow, TConfig> {
  readonly row: TRow;
  readonly value: CellScalar; // string | number | bigint | boolean | null | undefined
  readonly config: TConfig;
  readonly density?: "compact" | "default" | "spacious";
  readonly className?: string;
}
```

`DataTableCellFormatProvider` (`locale`, optional `timeZone`, optional `density`) gives every cell below it its region
and density; without a provider a cell uses `en-MY`, the viewer's zone after hydration and the `default` density.
Copy comes from `useUiKitLabels("dataTableCells", …)`, so a `UiKitLabelsProvider` translates every cell (English,
Malay, Simplified Chinese and Tamil catalogues ship).

The registry is a map from key to config type, `DataTableCellRendererConfigs<TRow>`. `CellRendererSpec<TRow>` is
the union of `{ renderer: key, config }` for every key; `DataTableCell` switches on `renderer`, so a new renderer
that is not handled fails to compile.

## Responsibilities

- **Fail visibly, never wrongly.** `null`/`undefined` renders a dash with "No value" for screen readers; a value the
  renderer cannot read (text in a number column, an unknown currency, a fractional minor unit, an impossible date)
  renders a dash with "Invalid value".
- **Accessible names.** Charts are one image or progress bar with a name: "75 of 100, target 90",
  "Trend: rising, from 12 to 18", "82%, very high", "72 of target 80, Fair". A trend says "Rising, +12.5%"; a rank
  "Rank 1, gold medal, up 2 places"; a chips overflow "2 more: Urgent, VIP". Icons are `aria-hidden`; an icon
  button is named by its action's label. Colour is never the only signal: there is always a word, a sign or a shape.
- **Densities.** `compact`, `default`, `spacious` set text size, icon size and chart size
  (`CELL_CHART_HEIGHT_PX` 14/18/24, `CELL_CHART_WIDTH_PX` 64/80/96).
- **Right to left.** Bars, bands, spans and ticks use logical insets (`insetInlineStart`); arrows, sparklines, rings,
  gauges and swarms mirror with `rtl:-scale-x-100`; tiles, image strips, chips and the dot matrix flow with the
  reading direction.
- **Motion.** No cell animates. The only motion is the overflow tooltip's, which `motion-reduce:animate-none` switches
  off.
- **Tokens only.** Tones are semantic (`success`, `warning`, `danger`, `info`, `neutral`, `muted`), mapped to token
  classes in `cell-style.ts`; no raw colours.
- **Safety.** Links and images pass `safe-url`, which parses with `URL` and refuses `javascript:`, `data:`,
  `vbscript:` and protocol-relative addresses; external links get `rel="noopener noreferrer"`. Status options are a
  `Map`, so `__proto__` reads nothing. Highlight terms are bounded (200 characters), sparklines to 200 points, chips to 100, strips to 120
  marks, stacks to 12 parts and bullets to 5 bands; anything past a bound shows the invalid placeholder or only the
  latest points.
- **Server rendering.** Dates follow the rule in [FORMATTING.md](FORMATTING.md#time-zones-and-the-server-render-phase-0-answer-2):
  the platform zone on the server and at hydration, then the viewer's zone; relative times appear once the client
  has a clock.

## How to use it

```tsx
import {
  cellRenderer,
  DataTableCell,
  DataTableCellFormatProvider,
  type CellRendererSpec,
} from "@repo/ui/components/data-table-cells/data-table-cells";

interface Invoice {
  readonly id: string;
  readonly customer: string;
  readonly amountSen: number;
  readonly currency: string;
  readonly status: "paid" | "overdue";
  readonly dueOn: string; // YYYY-MM-DD
}

const amount: CellRendererSpec<Invoice> = cellRenderer("currency", {
  currency: "MYR",
  currencyFor: (row: Invoice) => row.currency,
  format: { negative: "parentheses" },
});
const status: CellRendererSpec<Invoice> = cellRenderer("status", {
  options: [
    { value: "paid", label: "Paid", tone: "success" },
    { value: "overdue", label: "Overdue", tone: "danger" },
  ],
});

<DataTableCellFormatProvider locale="en-MY" density="compact">
  <DataTableCell spec={amount} row={invoice} value={invoice.amountSen} />
</DataTableCellFormatProvider>;
```

Type the spec (`CellRendererSpec<Invoice>`) or the accessor's parameter so TypeScript knows the row type; then a
wrong key or option is a compile error. Every renderer can also be used directly (`<CurrencyCell … />`).

## In DataTable: the analytics panels

A column draws a registry renderer with `analyticsCell(spec)`, so its config is typed by the renderer key:

```tsx
import { analytics, analyticsCell, DataTable } from "@repo/ui/components/data-table";

const columns: readonly DataTableColumnDef<Invoice>[] = [
  {
    accessorKey: "amountSen",
    header: "Amount",
    cell: analyticsCell(cellRenderer<Invoice, "currency">("currency", { currency: "MYR" })),
  },
  { accessorKey: "weekly", header: "Last 7 days", cell: analyticsCell(cellRenderer<Invoice, "sparkline">("sparkline", {})) },
];
```

The `analytics(options?)` feature adds two panels:

- **Key figures.** `kpis` on the `DataTable` is a list of `{ id, label, value, format?, icon? }`. The consumer
  computes every value (current, and optionally previous, target, history and polarity); the strip only writes them.
  The value goes through the formatting domain in the viewer's locale (a currency in minor units), the change is
  the domain's `deriveKpiDisplay`, and each card states the direction in words and an icon. A figure or format that
  is not valid reads "Not available". The strip is a labelled region of a list, above the table or the pivot.
- **Chart.** `analytics({ chart: true })`, or `{ column, aggregator, initiallyOpen }`, adds a "Show chart" toggle and
  a bar chart of the top-level groups' totals of one measure. Recharts is imported only by the chart's module,
  which is a `React.lazy` chunk fetched on the client when the panel first opens; the server draws a bone of the
  chart's size. Bar heights are plotted numbers, but the exact written totals are in the tooltip and in a list
  beside the chart, so the figures do not depend on seeing it. With no grouping, or no measure, the panel says so.

## How not to use it

- Do not compute a key figure in the strip, or pass it as a formatted string; pass the number and its format.
- Do not import Recharts outside the chart panel's chunk.
- Do not fetch, compute totals or decide business state in a renderer; pass the result in the config or the value.
- Do not pass money as a float or a date as a formatted string; pass minor units and epoch ms (or `YYYY-MM-DD`).
- Do not build links from data without `hrefFor`: the link renderer is the guard, and a raw `<a href={value}>` is not.
- Do not put a raw colour in a renderer or its config; use a tone.
- Do not use the sparkline or bar renderer as a chart for reading exact values; the number belongs in its own column.

## Dependencies

`@repo/ui-kit-logic` (formatting domain), `zod`, `lucide-react`, the kit's `Badge`, `StatusBadge`, `Rating`, `Avatar`,
`Button`, `DropdownMenu`, `Tooltip`, `useCopyToClipboard` and the chart slots and fill patterns in `lib/charts/`. No
chart library (answer 55: no Recharts in cells): the in-cell charts are plain SVG and HTML.

## Examples

| Spec                                                                      | Value           | Renders                                                  |
| ------------------------------------------------------------------------- | --------------- | -------------------------------------------------------- |
| `cellRenderer("currency", { currency: "KWD" })`                           | `1234`          | `KWD 1.234`                                              |
| `cellRenderer("number", { format: { negative: "parentheses" } })`         | `-42`           | `(42)`                                                   |
| `cellRenderer("trend", { unit: "percent" })`                              | `12.5`          | ↗ `+12.5%`, read "Rising, +12.5%"                        |
| `cellRenderer("trend", { polarity: "lower" })`                            | `4`             | ↗ `+4` in the danger tone                                |
| `cellRenderer("date", { style: "dateTime" })`, viewer in New York         | `1798736400000` | `31 Dec 2026, 12:00` (Kuala Lumpur: `1 Jan 2027, 01:00`) |
| `cellRenderer("date", { dateOnly: true, style: "fullDate" })`             | `"2027-01-01"`  | `Friday, 1 January 2027`, in every zone                  |
| `cellRenderer("progress", { target: 90 })`                                | `75`            | a bar, named "75 of 100, target 90"                      |
| `cellRenderer("bar", { variant: "bullet", max: 100, target: 80, bands })` | `72`            | a bullet, named "72 of target 80, Fair"                  |
| `cellRenderer("check", { goodAnswer: "no" })`                             | `"na"`          | a dash and "Not applicable"                              |
| `cellRenderer("chips", { chips, maxVisible: 3 })`, five chips             | ignored         | three badges and "+2", named "2 more: D, E"              |
| `cellRenderer("link", { hrefFor: () => "javascript:alert(1)" })`          | `"Click me"`    | plain text, no link                                      |

## Testing requirements

Each renderer's and each variant's `__tests__/` covers rendering, accessible names, the three densities, a
right-to-left wrapper, a language pack and an axe check (`test/axe.ts`). Every renderer and variant added for the
showcase also renders on the server and hydrates through `test/server-render.tsx` (`renderOnServerThenHydrate`), which
asserts no recoverable error and no console error; `date-cell.test.tsx` does the same with the viewer in New York. The
layout maths (`bar-geometry`, `progress-geometry`, `sparkline-dot-matrix-geometry`, `strip-geometry`) has its own pure
tests, with fast-check where a layout must always fit its box. The registry test renders all twenty keys and checks
each renderer's `data-slot` (`cell-<key>`, `cell-actions` for actions), and that `DATA_TABLE_CELL_RENDERER_KEYS`
has all twenty. Coverage of the folder is 100% for statements, branches, functions and lines.

## Known limitations

- jsdom cannot measure contrast: the heatmap's two strongest tints (with background-coloured text) need a check in a
  real browser, light and dark.
- `cellRenderer("key", config)` does not infer the row type from an accessor on its own; type the spec or the accessor.
- The rating renderer is read-only; editing a rating is the spreadsheet's job.
- Relative dates refresh every 30 seconds.
- No showcase examples yet.
- The chart panel draws bars of the top-level groups only, for one measure.
- The overflow list is in a tooltip, so it opens on hover and focus; on touch, the "+N" button's name carries the
  list for screen readers, but sighted touch users see only the count.
- A dot matrix and a swarm with many points get small (a 3-pixel dot at the least); past what fits, the oldest points
  are left out, and the name counts only what is drawn.
- The stacked bar's fill patterns and the bullet's band shades need a contrast check in a real browser, light and dark.

## Red Flags & Anti-Patterns

- A renderer that imports a query hook, a store or an API client.
- `dangerouslySetInnerHTML`, or a link whose `href` did not pass `safeLinkHref`.
- A cell whose meaning is carried only by colour (a red number with no sign, a dot with no label).
- `new Date(value).toLocaleString()` in a renderer: it ignores the provider's zone and mismatches on hydration.
- A new renderer added to a folder but not to `DataTableCellRendererConfigs`, the switch and the entry.
