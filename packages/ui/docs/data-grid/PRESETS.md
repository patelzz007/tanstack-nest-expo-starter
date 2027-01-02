# Presets: the 30 ReUI Advanced scenarios and 12 more

> **Scenario specifications final (Phase 11 preparation); the presets and demos are built in Phase 11.** Issue #51.
> Every scenario below has its dataset, with tests, in the API
> (`apps/api/src/contexts/showcase-datasets/data/`), which the admin showcase reads. The generic presets of `packages/ui` and the showcase
> examples that use them come next; when a preset exists, its row here says what the code does.

The public components are **`DataTable`** and **`Spreadsheet`**. There is no public `DataGrid`: the analytics scenarios
are `DataTable` with analytics features, such as `features={[...analyticsPreset(), pivoting()]}` (owner answer 1 in
[OWNER-ANSWERS-PHASE0.md](../../../../docs/initiatives/data-grid/OWNER-ANSWERS-PHASE0.md),
[ADR-0031](../../../../docs/decisions/ADR-0031-data-grid-components.md)). Features are registration functions
([ADR-0032](../../../../docs/decisions/ADR-0032-data-grid-feature-registration.md)). The architecture is in
[DATA-GRID-ARCHITECTURE.md](../../../../docs/initiatives/data-grid/DATA-GRID-ARCHITECTURE.md).

## Sources and rules

- **Read:** only the public catalogue page <https://reui.io/blocks/data-grid/advanced> and the public docs page
  <https://reui.io/docs/components/base/data-grid>, fetched on 2027-01-01. Both answered HTTP 200. No block detail page,
  no source code, no Pro asset and no ReUI MCP connector was used (answer 21).
- **All 30 names match** the spec's list in §8, in the same order. The catalogue's URL numbers skip 26 (slugs 1–25 and
  27–31), but no block is missing.
- **What is public** is a one-line description and a short list of visible features for each block. That text is
  paraphrased in the "Public" column. **Everything in the other columns is ours** (answer 23): which features,
  renderers and columns we use to reach functional parity, in our own design (answer 22).
- **Parity is functional.** Our blocks do what the public description says. Layout, colour and visual detail are ours,
  in `@repo/ui`'s design system.
- **Where they live (answer 24):** the generic presets and renderers are in `packages/ui`. The 30 scenarios, the 12
  extra ones and the 34 rebuilt free examples (owner answer 4) are **admin showcase examples** with seeded, generated sample data, never real people, and never in an app
  page (answer 25). Locale `en-MY`, currency MYR (answer 27). The currency renderer takes any ISO 4217 code (owner answer 11). Mobile shows what the native kit can (answer 26; see the
  last section).
- **Accessibility:** every preset gets an axe scan (answer 58).

## The vocabulary

### Features (registration functions, answer 28)

Each is a function such as `sorting()` or `filtering({ … })`, passed as `features={[…]}`. A feature that needs another
one names it, and a missing dependency **warns**, never throws (answer 30). "Native" means a thin wrapper over a TanStack
Table v9 feature; "custom" means our own module.

| Group             | Feature                                                                                                                                                                        | Kind               | Needs                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ | -------------------------- |
| Query             | `sorting()` (single, multi, cycle, null order, priority badges)                                                                                                                | Native             | —                          |
|                   | `filtering()` (column filters, global search)                                                                                                                                  | Native             | —                          |
|                   | `filterBuilder()` (nested AND/OR groups, bounded depth)                                                                                                                        | Custom             | `filtering`                |
|                   | `quickFilters()` (tabs, tiles or segments that set a filter)                                                                                                                   | Custom             | `filtering`                |
|                   | `faceting()` (counts per value, client or server)                                                                                                                              | Native             | `filtering`                |
|                   | `pagination({ mode: "offset" \| "cursor" })`                                                                                                                                   | Native             | —                          |
|                   | `infiniteScroll()`                                                                                                                                                             | Custom             | `virtualization`           |
|                   | `urlState({ router })` (router port, filled by the app)                                                                                                                        | Custom             | one query feature          |
|                   | `savedViews({ store })` (personal only for now, answer 36)                                                                                                                     | Custom             | `preferences`              |
| Columns           | `columnVisibility()`, `columnOrdering()` (drag and keyboard), `columnSizing()` (resize and auto-size), `columnPinning()`                                                       | Native (+ our DnD) | —                          |
|                   | `columnGroups()` (nested headers, collapsible groups)                                                                                                                          | Native + custom    | —                          |
| Rows              | `rowSelection({ allMatching })` (explicit ids, excluded ids, query identity, count confirmation, answer 56)                                                                    | Native + custom    | —                          |
|                   | `rowPinning()`, `expanding()` (tree and sub-rows)                                                                                                                              | Native             | —                          |
|                   | `rowReorder()`                                                                                                                                                                 | Custom (dnd-kit)   | —                          |
|                   | `detailPanel({ variant: "row" \| "sheet", tabs })`                                                                                                                             | Custom             | —                          |
|                   | `rowActions()`                                                                                                                                                                 | Custom             | —                          |
|                   | `bulkActions()`                                                                                                                                                                | Custom             | `rowSelection`             |
| Analysis          | `grouping()`                                                                                                                                                                   | Native             | —                          |
|                   | `aggregation()` (big.js aggregators, answer 42)                                                                                                                                | Native + custom    | —                          |
|                   | `totals()` (subtotal and grand-total rows, pinned footer)                                                                                                                      | Custom             | `aggregation`              |
|                   | `pivoting()`                                                                                                                                                                   | Custom             | `aggregation`              |
|                   | `conditionalFormatting({ rules })`                                                                                                                                             | Custom             | —                          |
|                   | `summaryBand()` (KPI tiles that roll up the visible rows) _(ours)_                                                                                                             | Custom             | `aggregation`              |
| Editing           | `editing({ mode: "cell" \| "row" })`                                                                                                                                           | Custom             | —                          |
|                   | `validation()` (sync and async)                                                                                                                                                | Custom             | `editing`                  |
|                   | `history({ limit: 100 })` (transactions, undo and redo, answer 48)                                                                                                             | Custom             | `editing`                  |
|                   | `draftRows()`                                                                                                                                                                  | Custom             | `editing`                  |
| Spreadsheet       | `cellSelection({ mode: "single" \| "range" \| "multi-range" })`                                                                                                                | Custom             | —                          |
|                   | `clipboard()` (TSV and plain text only, answer 50)                                                                                                                             | Custom             | `cellSelection`            |
|                   | `fillHandle()`                                                                                                                                                                 | Custom             | `cellSelection`, `editing` |
|                   | `formulas()`                                                                                                                                                                   | Custom             | `editing`                  |
|                   | `formatting()` (number, currency, percentage, date formats)                                                                                                                    | Custom             | —                          |
|                   | `sheets()` (several sheets, answer 32; Spreadsheet only)                                                                                                                       | Custom             | —                          |
| Import and export | `exporting({ formats })` (CSV, XLSX, JSON, PDF; server export callback, answer 38)                                                                                             | Custom             | —                          |
|                   | `importing({ formats, limits })` (Web Worker, 100 MB and 500,000 rows, answer 49)                                                                                              | Custom             | —                          |
| Platform          | `virtualization({ rows, columns })`, `density()` (compact, default, spacious, answer 53; saved `comfortable` migrates to `default`, owner answer 10), `preferences({ store })` | Native + custom    | —                          |

Keyboard, focus and ARIA are in the core, not features. Each feature adds only its own keys (answer 51).

### Renderers

From spec §5.9, plus variants and four renderers of our own. In-cell charts are lightweight SVG built on
`chart-marks.tsx`; Recharts is used only in panels (answer 55).

| Renderer                                                                                                                                                                       | Variants                                                                                                      | Marked ours            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `text`, `number`, `currency` (integer minor units, any ISO 4217 code), `percentage`, `date` (epoch ms, shown in the viewer's zone, owner answer 2), `link`, `avatar`, `action` | —                                                                                                             | —                      |
| `badge`, `status`                                                                                                                                                              | `status` with configurable tones                                                                              | —                      |
| `rating`                                                                                                                                                                       | `stars`, `numeric`                                                                                            | —                      |
| `progress`                                                                                                                                                                     | `bar`, `ring`, `gauge`                                                                                        | `ring`, `gauge`        |
| `sparkline`                                                                                                                                                                    | `line`, `area`, `bars`, `dots`, `range-band`, `dot-matrix`                                                    | all but `line`, `area` |
| `bar`                                                                                                                                                                          | `value`, `diverging` (split around zero), `bullet` (target tick), `split` (two values in one cell), `stacked` | all but `value`        |
| `heatmap`                                                                                                                                                                      | cell tint by threshold or intensity                                                                           | —                      |
| `trend`                                                                                                                                                                        | up, down, neutral, with absolute or % change                                                                  | —                      |
| `check`                                                                                                                                                                        | Yes / No / N/A                                                                                                | ours                   |
| `rank`                                                                                                                                                                         | position, movement, medal for the top three                                                                   | ours                   |
| `chips`                                                                                                                                                                        | several small badges in one cell, such as hour chips or tags                                                  | ours                   |
| `strip`                                                                                                                                                                        | marks on a shared axis across a period: a timeline, a promotion band, a lot-score swarm                       | ours                   |

### Presets (bundles of features, in `packages/ui`)

A preset is a function that returns a list of features, with options: `analyticsPreset({ … })`. A consumer can add to
it or take something out. Presets name no business (spec §2).

| Preset              | For                                                         | Features                                                                                                                          |
| ------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `recordsPreset`     | `DataTable` records: CRUD and admin lists                   | sorting, filtering, pagination, rowSelection, rowActions, bulkActions, columnVisibility, density, preferences, exporting          |
| `analyticsPreset`   | `DataTable` analytics: dense exploration                    | sorting, filtering, faceting, columnSizing, columnPinning, virtualization, conditionalFormatting, exporting                       |
| `financialPreset`   | Budgets, P&L, forecasts                                     | analytics + grouping, aggregation, totals, columnGroups, expanding, formatting                                                    |
| `scorecardPreset`   | KPI and SLA scorecards                                      | analytics + grouping, expanding, aggregation (weighted), conditionalFormatting, summaryBand                                       |
| `matrixPreset`      | Day, lane or category matrices (schedules, capacity, lanes) | columnPinning, virtualization (columns), cellSelection (single), conditionalFormatting, detailPanel                               |
| `reviewQueuePreset` | Approvals and onboarding                                    | recordsPreset + expanding, quickFilters, editing (cell, quick-update), history                                                    |
| `planningPreset`    | `Spreadsheet`'s default                                     | cellSelection (range), clipboard, fillHandle, editing, validation, history, formatting, formulas, totals, sheets                  |
| `inventoryPreset`   | Stock and catalogue tables                                  | records + virtualization; importing (CSV, XLSX) when given. Planned: editing, validation, grouping, totals, conditionalFormatting |
| `crmPreset`         | Large record lists                                          | records + virtualization; filterBuilder, savedViews and sideSheet when given. Planned: infiniteScroll                             |

In-cell renderers that exist today (`DATA_TABLE_CELL_RENDERER_KEYS` in
`packages/ui/src/components/data-table-cells/registry/cell-registry.tsx`): `text`, `number`, `currency`,
`percentage`, `progress` (`bar`, `ring`, `gauge`), `sparkline` (`line`, `area`, `bars`, `dots`, `range-band`,
`dot-matrix`), `bar` (`value`, `diverging`, `bullet`, `split`, `stacked`), `heatmap`, `trend`, `status`, `badge`,
`rating` (`stars`, `numeric`), `date`, `avatar`, `link`, `action`, `check`, `rank`, `chips` and `strip` (`tiles`,
`images`, `swarm`, `span`): twenty, since the cells2 track. A sample dataset's column hint names the renderer and
variant its demo draws. In the scenarios below, "planned:" marks the renderer a column moved to when cells2 landed.

---

## The sample data (answers 24, 25 and 27)

- **Where:** `apps/api/src/contexts/showcase-datasets/data/`, one JSON file a dataset, served by the showcase datasets
  API; the admin's seeded generators that first wrote them are gone. See its
  [README](../../../../apps/api/src/contexts/showcase-datasets/data/README.md).
- **Seeded and generated, never real people:** mulberry32 seeded with `seedOf(scenario id)`; invented syllable names
  (every combination is checked against a list of common real names, and so is every dataset's text); e-mail on
  `example.com`, IP addresses from RFC 5737's documentation ranges.
- **`en-MY` and MYR:** money is whole minor units (sen) and sums exactly; KPI tiles that roll up a money column are
  checked against a `bigint` sum. Invoice Manager also carries SGD, USD, JPY and BHD balances in their own minor
  units, beside an MYR balance (owner answer 11).
- **Stable:** instants are epoch ms in a fixed window (2026 in Kuala Lumpur; "now" is `SAMPLE_AS_OF_MS`,
  2027-01-01 00:00 MYT); calendar days are local dates. Each dataset's test pins a fingerprint of its first rows.
- **Shape of a dataset:** a Zod row schema, a generator with a default and a largest size (lazy, made row by row, for
  the 10,000 to 100,000-row scenarios), column hints (renderer, variant, planned renderer, `ColumnFormat`, aggregator,
  pin, editable, repeated columns), KPI tiles (`KpiValue`, and the column and aggregation they roll up), and for the
  formula scenarios a workbook of `FormulaCellInput` cells with stated checks the formula engine must reach.

**Legend:** "Defined by us" and _(ours)_ mark every detail the public ReUI page does not give (answer 23). A
renderer written `x (planned y)` uses the existing `x` until `y` exists.

## The 30 ReUI Advanced scenarios

Each block starts with what the public catalogue page says (paraphrased, from that page only); everything after it is
ours. Entry: **DT** `DataTable`, **SS** `Spreadsheet`. Dataset
files are under `scenarios/`.

| #   | Block                    | Entry · preset           | Dataset                                                       | Rows                       | Workbook sheets                                                            |
| --- | ------------------------ | ------------------------ | ------------------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------- |
| 1   | Ad Campaign Performance  | DT · `analyticsPreset`   | `ad-campaign-performance.ts` (`adCampaignPerformanceDataset`) | 48 (max 200)               | —                                                                          |
| 2   | Regional Store P&L       | DT · `financialPreset`   | `regional-store-pnl.ts` (`regionalStorePnlDataset`)           | 70                         | —                                                                          |
| 3   | Campaign Target Review   | DT · `analyticsPreset`   | `campaign-target-review.ts` (`campaignTargetReviewDataset`)   | 40 (max 200)               | —                                                                          |
| 4   | SLO Reliability Index    | DT · `scorecardPreset`   | `slo-reliability-index.ts` (`sloReliabilityIndexDataset`)     | 18                         | —                                                                          |
| 5   | Wholesale Onboarding     | DT · `reviewQueuePreset` | `wholesale-onboarding.ts` (`wholesaleOnboardingDataset`)      | 24 (max 200)               | —                                                                          |
| 6   | Stock Mix                | SS · `planningPreset`    | `stock-mix.ts` (`stockMixDataset`)                            | 16                         | CNY, Raya, MidYear, YearEnd                                                |
| 7   | Fourplex Pro Forma       | SS · `planningPreset`    | `fourplex-pro-forma.ts` (`fourplexProFormaDataset`)           | 18                         | Assumptions, Pro Forma                                                     |
| 8   | Product KPI Grid         | DT · `scorecardPreset`   | `product-kpi-grid.ts` (`productKpiGridDataset`)               | 29 (max 200)               | —                                                                          |
| 9   | Service Visit Planner    | DT · `matrixPreset`      | `service-visit-planner.ts` (`serviceVisitPlannerDataset`)     | 18 (max 200)               | —                                                                          |
| 10  | Technician Capacity      | DT · `matrixPreset`      | `technician-capacity.ts` (`technicianCapacityDataset`)        | 20 (max 200)               | —                                                                          |
| 11  | Factory Scorecard        | DT · `scorecardPreset`   | `factory-scorecard.ts` (`factoryScorecardDataset`)            | 26 (max 200)               | —                                                                          |
| 12  | Freight & Cargo Services | DT · `matrixPreset`      | `freight-cargo-services.ts` (`freightCargoServicesDataset`)   | 10                         | —                                                                          |
| 13  | HR Scorecard             | DT · `scorecardPreset`   | `hr-scorecard.ts` (`hrScorecardDataset`)                      | 24                         | —                                                                          |
| 14  | Strategy Scorecard       | DT · `scorecardPreset`   | `strategy-scorecard.ts` (`strategyScorecardDataset`)          | 43                         | —                                                                          |
| 15  | Retail P&L Outlook       | SS · `planningPreset`    | `retail-pnl-outlook.ts` (`retailPnlOutlookDataset`)           | 18                         | Outlook                                                                    |
| 16  | Store KPI Board          | DT · `scorecardPreset`   | `store-kpi-board.ts` (`storeKpiBoardDataset`)                 | 94                         | —                                                                          |
| 17  | Support Scorecard        | DT · `scorecardPreset`   | `support-scorecard.ts` (`supportScorecardDataset`)            | 32 (max 200)               | —                                                                          |
| 18  | Supplier Quality Board   | DT · `analyticsPreset`   | `supplier-quality-board.ts` (`supplierQualityBoardDataset`)   | 28 (max 200)               | —                                                                          |
| 19  | Category Forecast        | DT · `financialPreset`   | `category-forecast.ts` (`categoryForecastDataset`)            | 18                         | LastYear, Forecast                                                         |
| 20  | Scale-up Index           | DT · `scorecardPreset`   | `scale-up-index.ts` (`scaleUpIndexDataset`)                   | 12                         | —                                                                          |
| 21  | Sales to Target          | DT · `financialPreset`   | `sales-to-target.ts` (`salesToTargetDataset`)                 | 16                         | —                                                                          |
| 22  | Job Schedule             | DT · `matrixPreset`      | `job-schedule.ts` (`jobScheduleDataset`)                      | 8                          | —                                                                          |
| 23  | Prospect Database        | DT · `crmPreset`         | `prospect-database.ts` (`prospectDatabaseDataset`)            | 50,000 (max 100,000), lazy | —                                                                          |
| 24  | Category Margin          | DT · `financialPreset`   | `category-margin.ts` (`categoryMarginDataset`)                | 52                         | —                                                                          |
| 25  | Brand Scorecard          | DT · `scorecardPreset`   | `brand-scorecard.ts` (`brandScorecardDataset`)                | 10                         | —                                                                          |
| 26  | Project Budget           | DT · `reviewQueuePreset` | `project-budget.ts` (`projectBudgetDataset`)                  | 32                         | Budget                                                                     |
| 27  | Invoice Manager          | DT · `recordsPreset`     | `invoice-manager.ts` (`invoiceManagerDataset`)                | 120 (max 500)              | —                                                                          |
| 28  | Family Budget            | SS · `planningPreset`    | `family-budget.ts` (`familyBudgetDataset`)                    | 26                         | Jan, Feb, Mar, Apr, May, Jun, Jul, Aug, Sep, Oct, Nov, Dec, Year, NetWorth |
| 29  | Inventory Manager        | DT · `inventoryPreset`   | `inventory-manager.ts` (`inventoryManagerDataset`)            | 10,000 (max 100,000), lazy | —                                                                          |
| 30  | Vendor SLA Scorecard     | DT · `scorecardPreset`   | `vendor-sla-scorecard.ts` (`vendorSlaScorecardDataset`)       | 30                         | —                                                                          |

Catalogue-wide facts (public): TanStack Table v9 in all 30 blocks, Sonner in all 30, Recharts in 9, Base UI in 9, React
DayPicker in 7. We already depend on all of these; `@repo/ui` has `react-day-picker` ^10 (`packages/ui/package.json`),
so nothing new is needed.

### 1. Ad Campaign Performance

- **Public (paraphrased):** Campaign grid: 30-day conversion sparklines, ROAS bullets with a target tick, new-buyer share bars, sortable chart columns, a KPI band of visible rows, a filter builder, create/edit/pause/duplicate/delete with undo, a sheet with 3 tabs.
- **Dataset:** `scenarios/ad-campaign-performance.ts` (`adCampaignPerformanceDataset`), eager, 48 rows by default, at most 200.
- **Entry · preset:** `DataTable` · `analyticsPreset()`.
- **Features:** `sorting()` (chart columns sort by their numeric value), `filtering()`, `filterBuilder()`, `summaryBand()`,
  `rowActions()` (create, edit, pause, duplicate, delete), `history()` (undo), `detailPanel({ variant: "sheet", tabs })`
  with three tabs, `columnPinning()`, `exporting()`.
- **Renderers:** text, badge, status, avatar, currency, sparkline (line), number, bar (value; planned bar (bullet) with
  the ROAS target tick), percentage, date.
- **Columns:** `name` text, pinned left · `channel` badge · `status` status · `owner` avatar · `spend`, `revenue`
  currency MYR, sum · `dailyConversions` sparkline (line) · `conversions` number, sum · `roas` bar → bar (bullet) against
  `roasTarget`, number with 2 decimals, average · `newBuyerShare` bar (value), percentage, average · `ctr` percentage,
  average · `costPerAcquisition` currency, average · `startDate` date (local date).
- **KPIs (the band of visible rows):** Spend (sum of `spend`), Revenue (sum of `revenue`), Conversions (sum of
  `conversions`), Blended ROAS (revenue ÷ spend, target 3).
- **Defined by us:** the channels, statuses, the four audiences of the third tab (`audiences`, shares adding up to
  100 %), the `dailySpend` series of the second tab, CTR and CPA columns, the ROAS targets (2, 2.5, 3, 4).
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-01.tsx`, `DataTable` on the plain path: the example's own KPI band feature (`scenarioKpiBand`, over every row the search and the filter leave), `globalSearch()`, `filtering()` with `filterBuilder()` (nested AND/OR conditions on channel, status, ROAS, CTR and new-buyer share) and `filterChips()`, `sorting()` (chart columns by their numbers), `columnVisibility()`, `columnPinning()`, `keyboardNavigation()`, `pagination()`, `rowActions()` (pause or resume, duplicate as draft, delete with an Undo notice), `sideSheet()` with three tabs and `exporting({ formats: ["csv", "xlsx"] })` of the campaigns shown. Renderers: text, badge, status, avatar, currency, sparkline (line; area and bars in the sheet), bar (bullet against `roasTarget` with bands; value), percentage, date. Not yet: spend and revenue in the builder, which has no money kind for sen (TODO(#51 follow-up)); create, edit and `history()`.

### 2. Regional Store P&L

- **Public (paraphrased):** Store P&L: geography tree with depth control, plan-attainment bars, profit vs last year, region cards that filter, loss/gain bars, a sheet with 3 tabs.
- **Dataset:** `scenarios/regional-store-pnl.ts` (`regionalStorePnlDataset`).
- **Entry · preset:** `DataTable` · `financialPreset`.
- **Features:** `expanding()` (tree Malaysia → region → state → store, `parentId` and `depth`, "expand to depth"), `quickFilters()` (region cards), `totals()` (roll-ups per level), `aggregation()` (`sum`), `columnPinning()`, `detailPanel({ variant: "sheet" })` with 3 tabs, `sorting()`.
- **Renderers:** text, currency, progress (bar), trend, bar (diverging), percentage.
- **Columns:** name → text (pinned left); revenue, plan, profit → currency (sum); attainment → progress bar (percentage); profitChangePercent → trend (percentage); profitChange → bar diverging (currency, sum); margin → percentage.
- **KPIs:** one card per region (Central, Northern, Southern, East Coast, East Malaysia), its profit. No source: they read the region rows, and a column sum over a tree would count each store at every level.
- **Size:** 70 rows (fixed tree), max 70.
- **Defined by us:** the tree's levels and the Malaysian geography; every parent's values are exact sums of its children; margin and the vs-last-year change; which tabs the sheet has.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-02.tsx`, `DataTable` on the plain path (only the plain table draws tree rows, and each parent already holds its children's exact sums, so no `aggregation()` or `totals()`): `expanding()` over the Malaysia → region → state → store tree, with a "Show down to" control over the controlled `expanded` state, `sorting()` among siblings, `columnVisibility()`, `columnPinning()`, `keyboardNavigation()` (treegrid) and `sideSheet()` with Plan, Profit and Breakdown tabs; region cards above with `ScenarioKpiBand`. Renderers: text, currency, progress (bar against the plan tick, toned), trend, bar (diverging gain or loss, compact ringgit, scaled per level), percentage. The dataset's KPIs give each region's revenue against plan where this section says profit. Not yet: `quickFilters()` with `filterBuilder()` for the regions, as the builder's tree is tested on top-level rows only and this tree's one top-level row is the country (TODO(#51 follow-up)).

### 3. Campaign Target Review

- **Public (paraphrased):** Actual vs target, vs-target bars split around zero, channel bands, a filter row (text, select, range slider), a sheet with 5 tabs stepped with J/K.
- **Dataset:** `scenarios/campaign-target-review.ts` (`campaignTargetReviewDataset`).
- **Entry · preset:** `DataTable` · `analyticsPreset`.
- **Features:** `grouping()` (channel bands), `filtering({ filterRow: true })` with a text filter on the campaign, a select on the market and a range on the attainment _(ours: the `filterRow` option)_, `detailPanel({ variant: "sheet" })` with 5 tabs stepped with J/K, `sorting()`, `aggregation()`.
- **Renderers:** text, badge, avatar, currency, bar (diverging), percentage.
- **Columns:** campaign → text (pinned left); channel → badge; market → text; owner → avatar; actual, target, variance → currency (sum); variancePercent → bar diverging (percentage); attainment → percentage (average).
- **KPIs:** Actual (sum of `actual`), Target (sum of `target`), Variance (sum of `variance`), Attainment (actual ÷ target).
- **Size:** 40 rows, max 200.
- **Defined by us:** the five tabs' data (`weeklyActuals`, `weeklyTargets`, `creatives`, `markets`, `notes`), the channels and markets, the filter row's three filters.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-03.tsx`, `DataTable` on the analytics path: `scorecardPreset()` (`grouping()` by channel, or market or owner; `aggregation()` summing actual, target and variance in MYR, with `weightedAverage` over target for the vs-target percent and attainment; `totals()` with header subtotals and a grand total; `conditionalFormatting()` on attainment; `analytics()` with the key-figure strip through `kpis` and the variance chart) and `sorting()` (best variance first in each band, from the initial state). Renderers: text, badge, avatar, currency, bar (diverging), percentage. Not yet: `filtering({ filterRow })`, and a detail sheet on the analytics view with the five tabs stepped by J and K (TODO(#51 engine)).

### 4. SLO Reliability Index

- **Public (paraphrased):** 18 SLOs, 90-day trend cells, a budget-left lollipop chart, a shared objective/window override, Exhausted/At Risk/Healthy tabs, a sheet, undo on edits, mutes and deletes.
- **Dataset:** `scenarios/slo-reliability-index.ts` (`sloReliabilityIndexDataset`).
- **Entry · preset:** `DataTable` · `scorecardPreset`.
- **Features:** `quickFilters()` (Exhausted, At Risk, Healthy tabs), `editing()` (objective and window), `history()` (undo on edits, mutes and deletes), `rowActions()` (mute, delete), `detailPanel()`; a toolbar control that overrides the objective and window for every row and recomputes the budget in the consumer _(ours)_; the budget-left lollipop chart is a Recharts panel linked to the hovered row (answer 55).
- **Renderers:** text, badge, avatar, percentage, sparkline (line), progress (ring; planned `progress:gauge`), status.
- **Columns:** name → text (pinned left); service → badge; owner → avatar; objective → percentage (editable); window → badge (editable); level → percentage; dailyLevels → sparkline line (90 days); budgetLeft → progress ring (planned gauge), percentage; state → status.
- **KPIs:** SLOs (count of `objective`), Exhausted, At risk, Healthy.
- **Size:** 18 SLOs (fixed, the public count), max 18.
- **Defined by us:** the services and SLO names; each SLO's state is drawn first and its measurements are made to fit, so every tab has rows and the budget always agrees with the state.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-04.tsx`, `DataTable` on the plain path: the example's KPI band (`scenarioKpiBand`, counts by state over every row the search and the state leave), `filtering()` with `filterBuilder()` (state, service, window) and `quickFilters()` presets Exhausted, At risk and Healthy, `globalSearch()`, `sorting()` (least budget first; the trend sorts by the level it measures), `columnVisibility()`, `columnPinning()`, `keyboardNavigation()`, `rowActions()` (mute or unmute, delete, with a one-step Undo) and `detailPanel()` (the 90-day trend as an area sparkline, the budget as a ring); above the table, an objective and window override that the API applies as a what-if when it measures each row (`?objective=&window=`, #51 D4), so the page, the sorting and the state counts all follow it, and an edited objective or window is measured again by the API. Renderers: text, badge, avatar, percentage, sparkline (line, toned by state), progress (gauge), status, check. `editing()` of each SLO's own objective (90 to under 100 %) and window, with Undo edit and Redo edit. Not yet: one `history()` over edits, mutes and deletes (TODO(#51 engine)); the budget-left lollipop panel.

### 5. Wholesale Onboarding

- **Public (paraphrased):** 24 applications, expandable multi-door rows, menu-driven decision/terms/check cells, typed credit limits, queue tiles, bulk approve/hold, CSV export, a sheet with 4 tabs.
- **Dataset:** `scenarios/wholesale-onboarding.ts` (`wholesaleOnboardingDataset`).
- **Entry · preset:** `DataTable` · `reviewQueuePreset`.
- **Features:** `expanding()` (the doors an applicant would supply, as sub-rows), `editing()` (decision and terms menus, the typed credit limit), `validation()`, `bulkActions()` (approve, hold), `quickFilters()` (queue tiles), `exporting({ formats: ["csv"] })`, `detailPanel({ variant: "sheet" })` with 4 tabs, `rowSelection()`.
- **Renderers:** text, avatar, badge, status, currency, progress (bar), date; planned `check`.
- **Columns:** company → text (pinned left); contact → avatar; channel, queue → badge; decision → status (editable); terms → badge (editable); checks → badge (planned `check`: Yes, No, N/A); requestedCredit → currency (sum); creditLimit → currency (sum, editable); riskScore → progress bar; submittedAt → date (dateTime).
- **KPIs:** the queue tiles (New, Credit check, Awaiting documents, Ready) and Credit requested (sum of `requestedCredit`).
- **Size:** 24 applications (the public count), max 200.
- **Defined by us:** the queues, the channels, the four checks (registration, bank reference, trade reference, halal certificate), the terms (COD, Net 14, Net 30, Net 60), the risk score, the four tabs' data (`doors`, `checks`, `history`).
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-05.tsx`, `DataTable` on the plain path through `reviewQueuePreset()`: `mobileCards()`, `globalSearch()`, `filtering()`, `sorting()` (newest first), `columnVisibility()`, `columnOrdering()`, `columnSizing()`, `rowSelection()` (applications only), `bulkActions()` (approve, hold), `rowActions()` (approve, hold, decline; applications only), `density()`, `keyboardNavigation()`, `expanding()` (the doors as sub-rows) and `sideSheet()` with four tabs (Application, Doors, Checks, History); then `filterBuilder()` (queue, decision, channel) with `quickFilters()` presets, one per queue, and `exporting({ formats: ["csv"] })` of the queue shown, an open application's doors under it; the queue tiles and credit requested with the example's KPI band (`scenarioKpiBand`); a one-step Undo of the last decision. Every application fits one page, so no `pagination()`. Renderers: text, avatar, badge, status, check (four columns under a Checks group), currency, progress (toned by risk), date. `editing()` of an application's decision and terms (choices) and credit limit (money, refused below zero or above the request through `validateFor`), on application lines only.

### 6. Stock Mix

- **Public (paraphrased):** Category columns between pinned parameter and total columns, target vs actual share, a seasonal plan, copy/paste/fill on ranges, stage and submit orders, a sheet, undo.
- **Dataset:** `scenarios/stock-mix.ts` (`stockMixDataset`), with a workbook.
- **Entry · preset:** `Spreadsheet` · `planningPreset`.
- **Features:** `columnPinning()` (store and capacity left, Total right), `cellSelection({ mode: "range" })`, `clipboard()`, `fillHandle()`, `editing()` on the shares, `validation()` (a store's shares add up to 100), `history()`, `sheets()` (one per season, _ours_), `formulas()`, `bulkActions()` (stage and submit orders).
- **Renderers:** text, badge, number, percentage (planned `bar:bullet` against the target share), status.
- **Columns:** store → text (pinned left); region, format → badge; capacity → number (sum, pinned left); shares → percentage, editable, repeated over `STOCK_MIX_CATEGORIES` (planned bullet against `targetShares`); total → percentage (pinned right); orderStatus → status.
- **Workbook:** four sheets, `CNY`, `Raya`, `MidYear`, `YearEnd` (19 rows × 9 columns each): a target row, a row per store with the category shares as inputs, a Total column, the average mix and its gap to target as formulas. **Checks** per sheet: the target total, the first and last store's totals, the capacity, the average apparel share and its gap.
- **Size:** 16 stores (fixed: one per state or territory), max 16.
- **Defined by us:** the six categories, the seasons as Malaysian retail calendars, the order units (capacity × share), the store formats.
- **Built as:** `apps/admin/src/features/showcase/examples/spreadsheet/spreadsheet-scenario-06.tsx`, `Spreadsheet` with `spreadsheetPreset()` plus `formatting({ rules })` (a Total off 100 % in red, the target row bold, the average and gap rows tinted) and `validation()` (whole shares from 0 to 100, on the target and store rows only). CNY is the records' sheet, with store and capacity pinned at the start and Total at the end; Raya, MidYear and YearEnd follow as sheets. Clipboard, fill down and undo come with the preset. A line under the sheet names every store off 100 % in any season. Not yet: pins and conditional formatting on the other seasons' sheets, and a row rule refusing shares that do not add up to 100 (TODO(#51 engine)); `bulkActions()` (stage and submit orders) has no Spreadsheet counterpart. `planningPreset` is not built; `spreadsheetPreset()` stands in.

### 7. Fourplex Pro Forma

- **Public (paraphrased):** Rent, vacancy, income and expense lines, subtotal rows, folding sections, a pinned total-ROI footer, a 5/10/15/20-year horizon, blue editable inputs, a row menu, a sheet.
- **Dataset:** `scenarios/fourplex-pro-forma.ts` (`fourplexProFormaDataset`), eager, 18 lines (fixed), with a workbook.
- **Entry · preset:** `Spreadsheet` · `planningPreset()`.
- **Features:** `grouping()` (folding sections Income, Expenses, Returns), `totals()` (subtotal rows), `formulas()`,
  `editing()` on input cells only, `validation()`, `history()`, `rowActions()` (the row menu), `detailPanel()`,
  `columnPinning()` (the line column left, the ROI row as a pinned footer), `sheets()`.
- **Renderers:** text, currency (the lines in sen), percentage (the ROI row).
- **Columns:** `label` text, pinned left · `years` currency MYR, editable, repeated over `FOURPLEX_YEARS` (`y1`…`y20`);
  the horizon picker (`FOURPLEX_HORIZONS`: 5, 10, 15, 20) shows the first 5, 10, 15 or 20.
- **Workbook:** sheet **Assumptions** (units, monthly rent per unit, rent growth, vacancy, expense growth, equity, loan
  repayments; each a named range: `Units`, `Rent`, `RentGrowth`, `Vacancy`, `ExpenseGrowth`, `Equity`,
  `DebtService`) and sheet **Pro Forma** (18 lines × 20 years): gross rent `=Units*Rent*12` then grown by
  `RentGrowth`, vacancy loss, effective gross income and total expenses as `SUM`s, NOI, loan repayments, cash flow,
  cumulative cash flow and total ROI `=ROUND(cumulative/Equity*100,2)`. Growth formulas round to whole sen (two decimals of a ringgit).
  **Checks:** year 1 gross rent, effective gross income, total expenses, cash flow and ROI.
- **Defined by us:** the line items and their order, the Malaysian expense names (assessment and quit rent), the
  rates (rent growth 2–3.5 %, vacancy 4–8 %, expense growth 2–4 %), money in ringgit inside the workbook (a spreadsheet holds major units) and in sen on the lines.
- **Built as:** `apps/admin/src/features/showcase/examples/spreadsheet/spreadsheet-scenario-07.tsx`, `Spreadsheet` with `spreadsheetPreset()` plus `formulas({ names })` (the Assumptions sheet's named ranges, read across sheets), `formatting({ rules })` (section and subtotal rows bold, input labels blue, ROI tinted) and `validation()` (only the assumptions and year 1 of the input lines; ratios from 0 to 1, whole units). Pro Forma is the records' sheet with Line pinned; Assumptions follows with a "Measured in" column. A 5/10/15/20-year horizon picker remounts the sheet (`key`) and keeps what was typed. Amounts are plain numbers in RM and ROI in per cent, as a column has one format. Not yet: folding sections, a pinned ROI footer, per-cell formats and styles, columns that change without a remount (TODO(#51 engine)); no row menu or detail panel.

### 8. Product KPI Grid

- **Public (paraphrased):** 29 products, photo tiles, revenue/margin/discount vs three guardrail sliders, revenue trend with change, a 26-week promo calendar, status segments, a 10-market dot map, a decision menu, 10/25/50 pages, a sheet, undo.
- **Dataset:** `scenarios/product-kpi-grid.ts` (`productKpiGridDataset`); the guardrail defaults are exported for the sliders.
- **Entry · preset:** `DataTable` · `scorecardPreset`.
- **Features:** `conditionalFormatting({ rules })` with thresholds from three guardrail sliders in a popover (consumer state), `pagination()` with 10, 25 and 50 rows a page, `quickFilters()` (status segments), `rowActions()` (decision menu), `editing()` (decision), `history()`, `detailPanel()`.
- **Renderers:** avatar (picture tile), text, badge, currency, sparkline (line), trend, percentage, sparkline (bars; planned `strip` for the 26-week promotion calendar and `sparkline:dot-matrix` for the ten markets), status.
- **Columns:** image → avatar; name → text (pinned left); category → badge; revenue → currency (sum); weeklyRevenue → sparkline line (12 weeks); revenueChange → trend (percentage); margin, discount → percentage (average); promoWeeks → sparkline bars (planned strip); marketPresence → sparkline bars (planned dot-matrix); status → status; decision → badge (editable).
- **KPIs:** Revenue, 12 weeks (sum of `revenue`), Average margin (average of `margin`), Outside guardrails (with the default guardrails).
- **Size:** 29 products (the public count), max 200.
- **Defined by us:** the guardrail defaults, the categories, the ten markets (APAC), no external picture (the tile shows initials, so a demo never fetches).
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-08.tsx`, `DataTable` on the plain path (pages, pinning, a row menu and a sheet rule out the analytics view): three guardrail sliders (the kit's `Slider` in a `Popover`, consumer state) drive the renderers' `toneFor` and the example's KPI band; `filtering()` with `filterBuilder()` (status, category) and `quickFilters()` presets for the Scale, Maintain, Fix and Exit segments, `sorting()`, `columnVisibility()`, `columnPinning()`, `keyboardNavigation()`, `pagination()` (10/25/50), `rowActions()` (keep, promote, reprice, delist, with Undo) and `sideSheet()`. Renderers: avatar, text, badge, status, currency, sparkline (line; area in the sheet; dot matrix for the ten markets), trend, bar (bullets against the margin and discount guardrails), chips (the breaches), strip (26 promotion weeks). `editing()` of the decision in its cell, a decision like the menu's. Not yet: one `history()` over the menu's and the cell's decisions (TODO(#51 engine)).

### 9. Service Visit Planner

- **Public (paraphrased):** 18 sites, a 21-day matrix with visit states and unbooked markers, a coverage column sorted riskiest first, a day popover with actions, reschedule on a calendar, Book All, a sheet with plan and history, CSV, undo.
- **Dataset:** `scenarios/service-visit-planner.ts` (`serviceVisitPlannerDataset`).
- **Entry · preset:** `DataTable` · `matrixPreset`.
- **Features:** `sorting()` with a custom comparator (coverage, riskiest first), `cellSelection({ mode: "single" })` with a day popover and its actions, `editing()` (reschedule on a calendar), `bulkActions()` ("Book all"), `exporting({ formats: ["csv"] })`, `history()`, `detailPanel({ variant: "sheet" })` (plan and history tabs), `virtualization({ columns: true })`, `columnPinning()`.
- **Renderers:** text, avatar, percentage, status (day cells), date.
- **Columns:** site → text (pinned left); town → text; technician → avatar; coverage → percentage (average, pinned left); visits → status, editable, repeated over `SERVICE_VISIT_DAYS` (21 local dates).
- **KPIs:** To book, Missed, Average coverage (average of `coverage`).
- **Size:** 18 sites × 21 days (the public counts), max 200.
- **Defined by us:** the visit states (completed, missed, booked, unbooked, none), the planner's "today" inside the window, coverage as done-or-booked ÷ due.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-09.tsx`, `DataTable` on the plain path: `sorting()` with a custom comparator on coverage (riskiest first), then `matrixPreset()`'s `columnPinning()` (site and coverage at the start, the sheet at the end), `virtualization()` of rows and columns in a bounded height, `keyboardNavigation()`, `sideSheet()` with plan and history tabs; also `columnVisibility()`, `rowSelection()`, `bulkActions()` (Book all, with Undo), `exporting({ formats: ["csv"] })` of the plan shown and the example's KPI band (`scenarioKpiBand`). Renderers: text, avatar, percentage, status (21 day columns), date. Not yet: `cellSelection()`, `editing()` and `history()` (TODO(#51 engine)); the export goes one line per site with a column per day, as one line per site and day needs a row mapping `exporting()` does not take (TODO(#51 follow-up)).

### 10. Technician Capacity

- **Public (paraphrased):** Day cells tinted booked, available, overtime, off or holiday.
- **Dataset:** `scenarios/technician-capacity.ts` (`technicianCapacityDataset`).
- **Entry · preset:** `DataTable` · `matrixPreset`.
- **Features:** `conditionalFormatting()` (day state tints), `totals()` (the daily load row) _(ours)_, `columnPinning()`, `virtualization({ columns: true })`.
- **Renderers:** text, badge (planned `chips` for the day state), heatmap (hours), number, progress (bar).
- **Columns:** name → text (pinned left); skill → badge; base → text; hours → heatmap (sum), repeated over `TECHNICIAN_CAPACITY_DAYS` (December 2026); dayStates → badge (planned chips), repeated; bookedHours, capacityHours → number (sum); utilisation → progress bar (percentage).
- **KPIs:** Booked hours (sum of `bookedHours`), Capacity hours (sum of `capacityHours`), Utilisation.
- **Size:** 20 technicians, max 200.
- **Defined by us:** the month, weekends off, Christmas Day as a Malaysian public holiday, the skills and bases.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-10.tsx`, `DataTable` on the plain path: `sorting()` (each day by its hours; utilisation first), then `matrixPreset()`'s `columnPinning()` (name and utilisation), `virtualization()` of rows and columns in a bounded height, `keyboardNavigation()`; also `columnVisibility()` and the example's KPI band (`scenarioKpiBand`). Day-state tints are renderer tones, and each day's load sits in its header, as `conditionalFormatting()` and `totals()` draw only in the analytics view. Renderers: text, badge, heatmap (hours, toned by state) or chips (Off, Holiday) per day, number, progress (goal 85 %). Not yet: `totals()` on the plain path (TODO(#51 engine)).

### 11. Factory Scorecard

- **Public (paraphrased):** 26 factories ranked by spend with rank movement, OTIF on a shared lane with a goal, an explained next-buy call.
- **Dataset:** `scenarios/factory-scorecard.ts` (`factoryScorecardDataset`).
- **Entry · preset:** `DataTable` · `scorecardPreset`.
- **Features:** `sorting()` (by spend), `conditionalFormatting()` (OTIF against the goal), `columnPinning()`.
- **Renderers:** number (planned `rank` with movement), trend, text, badge, currency, bar (value; planned `bar:bullet` on one shared scale with the goal tick).
- **Columns:** rank → number (planned rank, pinned left); rankChange → trend (number); factory → text (pinned left); country → text; category → badge; spend → currency (sum); otif → bar value (planned bullet), percentage, average; call → badge; callReason → text.
- **KPIs:** Spend (sum of `spend`), Average OTIF (average of `otif`), Below goal.
- **Size:** 26 factories (the public count), max 200.
- **Defined by us:** the OTIF goal and bands, the next-buy calls and their reasons, dealt in turn so every call appears; the countries.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-11.tsx`, `DataTable` on the plain path (sort buttons and pinning rule out the analytics view): the example's KPI band (`scenarioKpiBand`, over every factory the search and the call leave), `globalSearch()`, `filtering()` with `filterBuilder()` (call, country, category, OTIF) and `quickFilters()` presets, one per next-buy call, `sorting()` (spend first), `columnVisibility()`, `columnPinning()` (rank and factory), `keyboardNavigation()` and `exporting({ formats: ["csv", "xlsx"] })` of the scorecard shown; OTIF against the goal is the bullet's `toneFor`. Renderers: rank (medals, movement), trend, text, badge, currency, bar (bullet on one shared 70–100 lane with the goal tick and four bands).

### 12. Freight & Cargo Services

- **Public (paraphrased):** Origin × destination matrix, cells split into headhaul and backhaul, a focus path to the row and column labels, a lane modal.
- **Dataset:** `scenarios/freight-cargo-services.ts` (`freightCargoServicesDataset`).
- **Entry · preset:** `DataTable` · `matrixPreset`.
- **Features:** `cellSelection({ mode: "single" })` that highlights the cell's row and column headers (the focus path), `detailPanel({ variant: "dialog" })` for the lane _(ours: the dialog variant)_, `columnPinning()`.
- **Renderers:** text, bar (value; planned `bar:split` for headhaul and backhaul in one cell), heatmap, percentage.
- **Columns:** origin → text (pinned left); lanes → bar value (planned split), repeated over `FREIGHT_DESTINATIONS`, each lane's headhaul, backhaul, rate and transit time; totalHeadhaul, totalBackhaul → heatmap (sum); imbalance → percentage.
- **KPIs:** Headhaul TEU (sum of `totalHeadhaul`), Backhaul TEU (sum of `totalBackhaul`), Imbalance.
- **Size:** 10 origin ports × 10 destinations (fixed), max 10.
- **Defined by us:** the ten APAC ports, TEU volumes, rates and transit times; no lane from a port to itself.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-12.tsx`, `DataTable` on the plain path: `sorting()`, `matrixPreset()` (`columnPinning()` with the origin at the start and the imbalance and the side sheet's open buttons at the end, `virtualization()` of rows and columns, `keyboardNavigation()`), `sideSheet()` with a port's lanes, rates and transit, and the example's KPI band feature (`scenarioKpiBand`). Renderers: bar (`split`, headhaul over backhaul on one shared TEU scale) per destination, heatmap (row totals), percentage (imbalance). Not yet: `cellSelection()` and `detailPanel({ variant: "dialog" })` (TODO(#51 engine)); the side sheet stands in for the lane dialog.

### 13. HR Scorecard

- **Public (paraphrased):** 24 KPIs in collapsible groups, tinted index cells, 12-month trend, editable targets.
- **Dataset:** `scenarios/hr-scorecard.ts` (`hrScorecardDataset`), test `__tests__/hr-scorecard.test.ts`.
- **Entry · preset:** `DataTable` · `scorecardPreset`.
- **Features:** `grouping()` (by `group`), `expanding()`, `editing({ mode: "cell" })` on `target`, `validation()`, `history()`, `conditionalFormatting()` (index tint), `sorting()`.
- **Renderers:** text, badge, avatar, number, heatmap, status, sparkline (line).
- **Columns:** kpi → text (pinned left); group → badge; owner → avatar; actual → number (1 dp); target → number (1 dp, editable); index → heatmap (number 1 dp, average); status → status; trend → sparkline line (12 points).
- **KPIs:** KPIs (count of `index`), Average index (average of `index`, target 100), On track (no source).
- **Size:** 24 (fixed: 6 groups × 4 KPIs), max 24.
- **Defined by us:** the 6 group names and 24 KPI names, units and polarities; the index (100 = on target, inverted for lower-is-better KPIs); status thresholds (≥100 on track, ≥90 at risk); owners.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-13.tsx`, `DataTable` on the analytics path: `scorecardPreset()` (`grouping()` by KPI group, with owner and status also offered; `aggregation()` of the index, average and lowest; `totals()` on each group row, no grand total; `conditionalFormatting()` with a row rule that sets an index under 90 in bold; `analytics()` with the chart off), `sorting()` so each group opens on its weakest index, and the `kpis` strip from the dataset. Renderers: badge ("Measured as", for the mixed units), heatmap (index, toned by status), status, sparkline (12-month trend). Not yet: `editing()` with `validation()` and `history()` for the target (TODO(#51 engine)).

### 14. Strategy Scorecard

- **Public (paraphrased):** 30 KPIs under 9 objectives and 4 perspectives, weighted roll-up, a perspective rail with progress and off-track count, status cells, monthly change bars, a weight-total flag, a scoring menu, a sheet, Ctrl+Z.
- **Dataset:** `scenarios/strategy-scorecard.ts` (`strategyScorecardDataset`).
- **Entry · preset:** `DataTable` · `scorecardPreset`.
- **Features:** `expanding()` (3-level tree: `parentId`, `depth`), `aggregation()` (`weightedAverage` of `score` by `weight`), `validation()` (weights under a parent total 100 %), `editing()` (weight, scoring menu), `history({ limit: 100 })` with Cmd/Ctrl+Z, `detailPanel({ variant: "sheet" })`, `conditionalFormatting()`.
- **Renderers:** text, avatar, percentage, progress (bar), status, bar (diverging), sparkline (bars, planned: `sparkline:dot-matrix`), badge, number.
- **Columns:** name → text (pinned left); owner → avatar; weight → percentage (0 dp, editable); score → progress bar (weightedAverage); status → status; monthlyChange → bar diverging; history → sparkline bars (planned dot-matrix); scoring → badge (editable, KPIs only, null on parents); offTrackKpis → number (sum).
- **KPIs:** Overall score (weighted roll-up of the perspectives, target 75), KPIs off track (lower is better), KPIs (count). No source: they read only parent rows.
- **Size:** 43 rows (4 perspectives, 9 objectives split 3/2/2/2, 30 KPIs split 4/3/3/4/3/3/4/3/3), max 43.
- **Defined by us:** perspective, objective and KPI names; the splits; weights drawn as whole percents adding to 100 under each parent and across perspectives; score thresholds (≥75 on track, ≥55 at risk); scoring methods Linear/Threshold/Binary; the perspective rail is the depth-0 rows with `offTrackKpis`.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-14.tsx`, `DataTable` on the plain path: `expanding()` over the perspective → objective → KPI tree (a treegrid with `keyboardNavigation()`), `columnPinning()`, `columnVisibility()`, `rowActions()` that rescore a KPI on the API with Undo, `sideSheet()` listing a node's children (read from the API) and checking their weights total 100 %, `editing()` of a KPI's score (0 to 100, KPIs only), and a KPI band from the API's figures, the overall score among them as the API's `weightedAverage` of the perspectives' scores by weight. The tree comes from the API one level at a time (#51 D3); the weighted roll-up is the API's domain rule on write: a KPI's new score gives it its status and off-track count, and every node above it is scored again from its children (a parent's own score is refused). Renderers: percentage (weight), progress (score against 75), status, bar (diverging monthly change), dot matrix (history). Not yet: `editing()` with `validation()` and `history()` for the weights, `conditionalFormatting()` on the plain path (TODO(#51 engine)); `exporting({ formats: ["xlsx"] })` of the open rows, each objective and KPI an outline level under its parent.

### 15. Retail P&L Outlook

- **Public (paraphrased):** 18 lines in 5 sections, margin and profit rows, 12 month columns, a chart band in the header, actuals Jan–Sep and typed/pasted forecast Oct–Dec, variance vs budget or prior year, flags past a tolerance, confidence per line, a sheet.
- **Dataset:** `scenarios/retail-pnl-outlook.ts` (`retailPnlOutlookDataset`); rows are the lines, the values live in the workbook.
- **Entry · preset:** `Spreadsheet` · `planningPreset`.
- **Features:** `grouping()` (5 sections), `totals()` (formula rows), `formulas()`, `editing()` only on forecast months of input lines, `clipboard()` (paste a forecast), `conditionalFormatting()` (variance past `RETAIL_PNL_TOLERANCE_PERCENT` = 5 %), `detailPanel()`, `cellSelection({ mode: "range" })`.
- **Renderers:** text, currency (months, budget), badge (confidence); percentage for the rate lines (format per line).
- **Columns:** label → text (pinned left); months → currency, repeated over `RETAIL_PNL_MONTHS` (editable on forecast months); budget → currency; confidence → badge (editable). Workbook-only columns: fullYear, variance.
- **Workbook:** sheet `outlook` "Outlook": 18 rows × label, 12 months (`2026-01`…), fullYear, budget, variance. Inputs: 10 input lines × 12 months, budgets (none for prior-year profit). Formulas: netRevenue, costOfSales, opex as SUM; grossMargin, operatingProfit as differences; grossMarginRate and operatingMargin as `ROUND(x/netRevenue*100,1)`; fullYear as SUM of months; budget column of computed lines by the same formulas; variance = fullYear − budget (ROUND(…,1) for rates). Checks: FY net revenue, FY gross margin, FY operating profit, net revenue vs budget, FY gross margin rate.
- **Size:** 18 lines (Revenue 4, Cost of sales 4, Gross margin 2, Operating expenses 5, Profit 3), max 18.
- **Defined by us:** the line names and section split; amounts; budgets within ±6 % of the year; confidence High/Medium/Low per input line; the 5 % tolerance; the prior-year comparison as its own input line (the public "vs prior year" toggle); the header chart band is to read the netRevenue month cells.
- **Built as:** `apps/admin/src/features/showcase/examples/spreadsheet/spreadsheet-scenario-15.tsx`, `Spreadsheet` with `spreadsheetPreset()` plus `formatting({ rules })` (the forecast months tinted, a variance past ±5 % of budget in amber, subtotals bold, rates muted) and `validation()` (only October to December of the input lines, amounts of 0 or more, and their confidence as High, Medium or Low). Outlook is the records' sheet, with Line pinned and Confidence after the workbook's columns. Amounts are plain numbers in RM and rates in per cent, as a column has one format. Not yet: section headings and folding, per-line cell formats, per-cell read-only (TODO(#51 engine)); no header chart band or detail panel.

### 16. Store KPI Board

- **Public (paraphrased):** 94 stores in 10 countries, a country rail, store formats, up to 7 KPIs per month vs prior year, a 12-month dot matrix, value and change bars, a goal-pace gauge, a sheet, undo.
- **Dataset:** `scenarios/store-kpi-board.ts` (`storeKpiBoardDataset`).
- **Entry · preset:** `DataTable` · `scorecardPreset`.
- **Features:** `grouping()` (country rail), `quickFilters()` (format), `virtualization()`, `columnGroups()` (KPIs this month), `history()`, `sorting()`.
- **Renderers:** text, avatar (country with `flag`), badge, bar (value), bar (diverging), number, currency, percentage, heatmap (planned: `sparkline:dot-matrix`), progress (ring, planned: `progress:gauge`).
- **Columns:** store → text (pinned left); country → avatar; format → badge; sales → bar value (currency MYR, sum); salesChange → bar diverging (percentage); transactions → number (sum); basket → currency (average); conversion, margin → percentage (average); monthlySalesChange → heatmap repeated over `STORE_KPI_MONTHS` (planned dot-matrix in the header); goalPace → progress ring (planned gauge).
- **KPIs:** Sales (sum of `sales`, previous = prior year), Goal pace (average of `goalPace`, target 100), Stores (count of `sales`).
- **Size:** 94 (fixed), max 94; stores per market 20/12/11/10/9/8/8/6/6/4 over the first ten `APAC_MARKETS`.
- **Defined by us:** the per-country split; formats Flagship/Mall/Street/Outlet/Express; store names (city + format + serial); every amount in MYR (answer 27); which 5 KPIs (sales, transactions, basket, conversion, margin) stand for "up to 7".
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-16.tsx`: `scorecardPreset` (grouping with a group-by control, aggregation, totals, analytics key figures) + `sorting()` + `filtering()` with `filterBuilder()` (format, market) and `quickFilters()` presets, one per store format.

### 17. Support Scorecard

- **Public (paraphrased):** Per-agent QA ring, CSAT bar, reopen rate with volume, first reply and resolution vs targets, SLA flags, coaching suggestions, QA by channel.
- **Dataset:** `scenarios/support-scorecard.ts` (`supportScorecardDataset`).
- **Entry · preset:** `DataTable` · `scorecardPreset`.
- **Features:** `conditionalFormatting()` (SLA flags), `detailPanel()` (QA by channel from `qaByChannel`), `sorting()`, `grouping()` by team (optional).
- **Renderers:** avatar, badge, progress (ring), bar (value), percentage, number, text.
- **Columns:** agent → avatar (pinned left); team → badge; qaScore → progress ring (average); csat → bar value (percentage, average); reopenRate → percentage (average); tickets → number (sum); firstReplyMinutes, resolutionHours → number (median); sla → badge; slaBreaches → number (sum); coaching → text.
- **KPIs:** Tickets (sum of `tickets`), CSAT (average of `csat`, target 90), QA score (average of `qaScore`, target 85), SLA breaches (sum of `slaBreaches`, lower is better).
- **Size:** 32 agents, max 200 (scalable).
- **Defined by us:** agent count; teams; channel list Email/Chat/Phone/Social; targets 30 min first reply and 24 h resolution (`SUPPORT_*_TARGET_*`); the breach rule (either time over target); coaching suggestions.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-17.tsx`: `sorting()`, `detailPanel()` (QA by channel), `columnPinning()`, `keyboardNavigation()`, key-figure band. SLA flags through badge and bar tones, not `conditionalFormatting()` (it draws the analytics view, which has no detail panel).

### 18. Supplier Quality Board

- **Public (paraphrased):** Inspected lots plotted on a shared score axis per row, accept-rate and spend sparklines.
- **Dataset:** `scenarios/supplier-quality-board.ts` (`supplierQualityBoardDataset`).
- **Entry · preset:** `DataTable` · `analyticsPreset`.
- **Features:** `sorting()`, `conditionalFormatting()`, `filtering()`, `columnSizing()`.
- **Renderers:** text, badge, sparkline (bars, planned: `strip` swarm on the shared axis `SUPPLIER_SCORE_AXIS` 0–100), number, percentage, sparkline (line), currency, sparkline (area).
- **Columns:** supplier → text (pinned left); category → badge; country → text; lotScores → sparkline bars (planned strip); lotsInspected → number (sum); acceptRate → percentage (average); acceptRateTrend → sparkline line; defectPpm → number (median); spend → currency (sum); spendTrend → sparkline area (12 months in sen).
- **KPIs:** Spend (sum of `spend`), Lots inspected (sum of `lotsInspected`), Accepted (share of all lots ≥ 70, no source).
- **Size:** 28 suppliers, max 200.
- **Defined by us:** supplier count; categories; the accept score 70 (`SUPPLIER_ACCEPT_SCORE`); 6–30 lots per supplier; defect ppm.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-18.tsx`: `sorting()`, `filtering()` (category) with `faceting()` (each category's supplier count beside its choice), `columnSizing()`, `columnPinning()`, `keyboardNavigation()`, key-figure band; renderer tones, not `conditionalFormatting()`.

### 19. Category Forecast

- **Public (paraphrased):** A month heatmap, a growth-vs-last-year slider per department, an outlook-vs-plan bullet per line.
- **Dataset:** `scenarios/category-forecast.ts` (`categoryForecastDataset`), rows and workbook drawn from the same stream.
- **Entry · preset:** `DataTable` · `financialPreset`.
- **Features:** `editing()` with a slider editor on `growth` _(ours)_, `grouping()` (department), `totals()`, `conditionalFormatting()` (month heatmap), `formulas()` via the workbook.
- **Renderers:** text, badge, trend (growth), heatmap (forecast months, currency), currency, bar (value, planned: `bar:bullet`).
- **Columns:** category → text (pinned left); department → badge; growth → trend (whole %, editable, `CATEGORY_GROWTH_RANGE` −10…15); forecast → heatmap repeated over `CATEGORY_FORECAST_MONTHS` (currency, sum); outlook → currency (sum); plan → currency (sum); outlookVsPlan → bar value (planned bullet, percentage). `lastYear` is on the row, without a column.
- **Workbook:** sheet `last-year` "LastYear" (18 lines × label and 12 months; money in ringgit, as the Spreadsheet reads it); sheet `forecast` "Forecast" (18 lines + total × label, growth, 12 months, outlook, plan, vsPlan). Month formula `=ROUND(LastYear!B2*(1+$B2/100),2)`; outlook SUM; total row SUMs; vsPlan `ROUND(outlook/plan*100,1)`. Checks: first line's outlook and December forecast, total outlook, total plan.
- **KPIs:** Outlook (sum of `outlook`, target = plan), Plan (sum of `plan`), Outlook vs plan (no source).
- **Size:** 18 lines (6 departments × 3 categories), max 18.
- **Defined by us:** department and category names; whole-percent growth and whole-ringgit history (so every forecast is exact); plan within ±10 % of outlook.
- **Built as:** `apps/admin/src/features/showcase/examples/spreadsheet/spreadsheet-scenario-19.tsx`, on the **Spreadsheet** (the workbook scenarios are Spreadsheet examples): `spreadsheetPreset()` + `formatting({ rules })` (outlook vs plan) + `validation()` (growth a whole −10…15 %, no negative amount), key-figure band.

### 20. Scale-up Index

- **Public (paraphrased):** 12 provinces ranked with medals, a flag and map rail, Yes/No/N/A check cells.
- **Dataset:** `scenarios/scale-up-index.ts` (`scaleUpIndexDataset`).
- **Entry · preset:** `DataTable` · `scorecardPreset`.
- **Features:** `sorting()` (by rank).
- **Renderers:** number (planned: `rank`), badge (planned: `rank` medal), avatar, badge, trend, progress (bar), number, currency (compact), badge (planned: `check`).
- **Columns:** rank → number (planned rank, pinned left); medal → badge (planned rank medal); state → avatar; region → badge (the map rail); rankChange → trend; score → progress bar; scaleUps → number (sum); fundingRaised → currency compact (sum); checks → badge repeated over `SCALE_UP_CHECKS` (planned check: yes/no/na).
- **KPIs:** Scale-ups (sum), Funding raised (sum).
- **Size:** 12 states (sampled from the 16), max 12.
- **Defined by us:** "provinces" are Malaysian states and territories; the score; the four check questions (accelerator, state venture fund, talent pass, innovation zone); the map rail as code + region (no map asset; no flag per state).
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-20.tsx`: `sorting()`, `columnPinning()` (rank, state), `keyboardNavigation()`, the offers as `check` columns under one header group, key-figure band.

### 21. Sales to Target

- **Public (paraphrased):** Actual, target, variance and a heat-filled % for month, last 3 months and YTD, region rails and totals, a pinned grand total, month strips.
- **Dataset:** `scenarios/sales-to-target.ts` (`salesToTargetDataset`).
- **Entry · preset:** `DataTable` · `financialPreset`.
- **Features:** `columnGroups()` (December / Oct–Dec / year to date), `grouping()` (region rails), `totals()` (pinned grand total row), `conditionalFormatting()` (heat-filled %).
- **Renderers:** text, badge, avatar, currency, currency (signed variance), heatmap (percentage), heatmap (planned: `strip`, month strips).
- **Columns:** territory → text (pinned left); region → badge; rep → avatar; for each of month/quarter/ytd: `<span>Actual`, `<span>Target` → currency (sum), `<span>Variance` → currency with sign (sum), `<span>Attainment` → heatmap (percentage); monthlyAttainment → heatmap repeated over `SALES_TO_TARGET_MONTHS` (planned strip).
- **KPIs (the grand total):** Actual YTD (sum of `ytdActual`), Target YTD (sum of `ytdTarget`), Variance (sum of `ytdVariance`), Attainment (no source).
- **Size:** 16 territories (one per state), max 16.
- **Defined by us:** territories = states under the five `MALAYSIAN_REGIONS`; reps; "month" is December 2026; variance shown as a signed currency rather than a trend.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-21.tsx`: `financialPreset` (grouping, aggregation with target-weighted attainment, totals with subtotal rows and a sticky grand total, `conditionalFormatting()`, analytics key figures), nested header groups.

### 22. Job Schedule

- **Public (paraphrased):** 4 weeks of workdays vs crews, hour chips, delivery and inspection marks, a daily load row, double bookings flagged, a slide to make up lost days.
- **Dataset:** `scenarios/job-schedule.ts` (`jobScheduleDataset`); `dailyLoadOf(rows)` gives the daily load row.
- **Entry · preset:** `DataTable` · `matrixPreset`.
- **Features:** `totals()` (daily load), `conditionalFormatting()` (double booking), `editing()` (move a job) _(ours)_, `history()`, `columnPinning()`, `virtualization({ columns: true })`.
- **Renderers:** text, avatar, badge, badge (planned: `chips`, hour chips with delivery/inspection marks), number.
- **Columns:** crew → text (pinned left); lead → avatar; trade → badge; days → badge repeated over `JOB_SCHEDULE_DAYS` (planned chips, editable; each cell holds jobs, hours, delivery, inspection, doubleBooked); totalHours → number (sum, pinned right); doubleBookings → number (sum); lostDays → number (sum, what the "make up lost days" slide shifts).
- **KPIs:** Booked hours (sum of `totalHours`), Double bookings (sum of `doubleBookings`, lower is better), Busiest day (max of the daily load, no source).
- **Size:** 8 crews, max 8; 20 workdays from Monday 2026-11-30.
- **Defined by us:** crew count, trades and sites; the 8-hour day (`JOB_DAY_HOURS`) and the double-booking rule (two jobs over 8 hours); delivery/inspection frequencies; the slide is a toolbar action over `lostDays`.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-22.tsx`: `matrixPreset()` (`columnPinning()`, `virtualization({ columns: true })`, `keyboardNavigation()`), chips day cells, each day's load in its header (summed by the API from the flat `hours-<day>` fields, #51 D1), every crew's lost days in the Lost days header (the API's sum of `lostDays`), key-figure band from the API's figures. Not built: moving jobs and lost days (`editing()` and `history()` do not exist on DataTable).

### 23. Prospect Database

- **Public (paraphrased):** A filter builder, intent cards, rep owners, hand-over, lists.
- **Dataset:** `scenarios/prospect-database.ts` → `prospectDatabaseDataset` (row `ProspectRowSchema`). **Lazy**, default
  50,000 rows, max 100,000; each row from its own stream; ids `PRS-000001…` from the index. Reps: `PROSPECT_REPS`, a
  fixed team of 12 made from a fixed seed _(ours)_. Lists: `PROSPECT_LISTS` (5) _(ours)_.
- **Entry · preset:** DT · `crmPreset`.
- **Features:** `filterBuilder()`, `savedViews()` (lists), `bulkActions()` (hand-over), `detailPanel()`,
  `virtualization()`, `infiniteScroll()`, `summaryBand()` (intent cards _(ours)_), `rowSelection()`, `editing()`
  (owner, for hand-over _(ours)_).
- **Renderers:** text, avatar, link, badge, number, progress (bar), status, date (relativeTime), currency. Planned:
  `chips` (lists).
- **Columns:** company → text (pinned left); contact → avatar; email → link (example.com only); title → text; industry
  → badge; state → text; employees → number, median; intentScore → progress (bar), average; intentTopic → badge;
  stage → status; owner → avatar, editable; lists → badge (planned chips); lastActivityAt → date (relativeTime, epoch
  ms); estimatedValue → currency MYR, sum.
- **KPIs (intent cards, over the rows given):** prospects (source: count of intentScore); high intent (score ≥ 70),
  warm (40–69), cold (< 40) _(ours: thresholds)_; pipeline value (source: sum of estimatedValue, MYR).
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-23.tsx`: `crmPreset` (globalSearch, sorting, rowSelection, `bulkActions()` hand-over through a command port, `sideSheet()`, `virtualization()`) + `columnPinning()` + `filtering()` with `filterBuilder()` (intent, state, industry, stage, employees, owner, lists, company) and `filterChips()`, the five `PROSPECT_LISTS` as `quickFilters()` presets, and `savedViews()` in `localStorage`; intent cards as a key-figure band; opens on 10,000 rows with the full 50,000 a pick away, each made on first use. Not yet: the saved lists as seeded saved views, as `savedViews()` takes none (TODO(#51 follow-up)).

### 24. Category Margin

- **Public (paraphrased):** Department and line margin rates by month, month and year moves in basis points, a promotion dot band, a drill path.
- **Dataset:** `scenarios/category-margin.ts` → `categoryMarginDataset`; 52 rows fixed (4 departments → 12 categories
  → 36 lines) _(ours: the tree)_; rows carry `parentId`, `depth`, `path` (breadcrumb drill path).
- **Entry · preset:** DT · `financialPreset`.
- **Features:** `expanding()` (tree, breadcrumb drill path _(ours)_), `aggregation()` (sum; weighted margin),
  `totals()`, `columnPinning()`, `columnGroups()` (months) _(ours)_.
- **Renderers:** text, percentage, trend (basis points), sparkline (bars), currency. Planned: `strip` (promotion band).
- **Columns:** name → text (pinned); margin → percentage, repeat `CATEGORY_MARGIN_MONTHS` (12 months); marginRate →
  percentage, weightedAverage; momBps → trend (number, bps); yoyBps → trend; promoWeeks → sparkline (bars) planned
  strip (52 weeks, 0/1) _(ours: weekly)_; revenue → currency MYR, sum, repeat months; yearRevenue, yearProfit →
  currency, sum. Parents hold the sums of their children; a parent's rate is its own profit over revenue.
- **KPIs:** revenue, gross profit (vs prior year), margin — from the roots so no level counts twice (no `source`).
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-24.tsx`: `expanding()` (tree from `parentId`, one level a page from the API, #51 D3), `columnGroups()` (collapsible months), `columnPinning()`, `sorting()` of each level on the API, the month columns too (each month is a stored field of its own, `margin-2026-01`, D1), key figures from the roots. The plain view, not `financialPreset`: the rows are a tree whose parents carry their own figures.

### 25. Brand Scorecard

- **Public (paraphrased):** Brands as columns under their marks, a monthly range band per brand, cells heat-coloured against the portfolio.
- **Dataset:** `scenarios/brand-scorecard.ts` → `brandScorecardDataset`; 10 metric rows fixed _(ours: the metrics)_;
  transposed: brands are columns `BRAND_SCORECARD_BRANDS` (8 invented brands with two-letter marks, fixed whatever the
  seed).
- **Entry · preset:** DT · `scorecardPreset`.
- **Features:** `conditionalFormatting()` (heat relative to the row's portfolio average or the whole grid),
  `columnPinning()`, `sorting()`.
- **Renderers:** text, heatmap, sparkline (area), number, badge. Planned: `sparkline:range-band` (monthly range band
  in each brand's header).
- **Columns:** metric → text (pinned); values → heatmap, repeat brands (per-row `format`: percentage, number or
  currency — revenue in whole sen; `polarity` higher/lower); monthly → sparkline (area) planned range-band, repeat
  brands (12 values); portfolioAverage → number; leader → badge.
- **KPIs:** metrics (source: count of portfolioAverage); most metrics led by one brand _(ours)_.
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-25.tsx`: `sorting()`, `columnPinning()`, `keyboardNavigation()`; a per-row heatmap and a `sparkline:range-band` in each brand cell, key-figure band.

### 26. Project Budget

- **Public (paraphrased):** At-risk, contingency and burn tiles, a schedule column, expandable rows with spend and burn, a cover/adjust/hold decision.
- **Dataset:** `scenarios/project-budget.ts` → `projectBudgetDataset`; 32 rows fixed (8 projects × 3 workstreams as
  detail rows) _(ours: the workstreams)_; contingency is held on the project only _(ours)_.
- **Entry · preset:** DT · `reviewQueuePreset`.
- **Features:** `summaryBand()` (at-risk, contingency, burn, variance tiles), `expanding()` (detail rows),
  `editing()` (decision menu), `aggregation()`, `totals()`.
- **Renderers:** text, avatar, date (localDate), progress (bar), currency, status, badge. Planned: `strip` (schedule
  timeline from startDate to endDate).
- **Columns:** name → text (pinned); owner → avatar; startDate → date planned strip; endDate → date; progress →
  progress (bar); budget, committed, actual, forecast, variance, contingency → currency MYR, sum; burnRate → progress
  (bar), percentage; status → status (on track / watch / at risk _(ours: rule)_); decision → badge, editable
  (cover / adjust / hold, only on projects at risk).
- **KPIs:** at risk (count of projects); contingency (source: sum of contingency, MYR — exact across both levels);
  burn (actual / budget of the projects); forecast variance.
- **Workbook:** sheet "Budget" — one row per project and a total row; inputs budget, committed, actual,
  estimateToComplete, contingency; formulas forecast `=actual+ETC`, remaining, burn `=ROUND(actual/budget*100,1)`,
  atRisk `=IF(forecast>budget+contingency,1,0)`, totals by SUM. Checks: total budget, total actual, total forecast,
  total contingency, projects at risk. _(ours: the whole workbook)_
- **Built as:** `apps/admin/src/features/showcase/examples/spreadsheet/spreadsheet-scenario-26.tsx`, on the **Spreadsheet**: `spreadsheetPreset()` + `formatting({ rules })` (at-risk row) + `validation()` (decision cover/adjust/hold, no negative amount), the decision as a last column, key-figure band.

### 27. Invoice Manager

- **Public (paraphrased):** Receivables grouped by next step, a monthly timeline per invoice, expected pay days with risk, multi-currency balances.
- **Dataset:** `scenarios/invoice-manager.ts` → `invoiceManagerDataset`; default 120, max 500.
- **Entry · preset:** DT · `recordsPreset`.
- **Features:** `grouping()` (next step), `rowActions()`, `bulkActions()`, `exporting({ formats: ["pdf", "xlsx"] })`,
  `sorting()`, `filtering()`.
- **Renderers:** text, badge, currency (per-row code through `currencyFor`), date, number, status, sparkline (bars).
  Planned: `strip` (monthly timeline).
- **Multi-currency:** `currency` ∈ MYR, SGD, USD, JPY (exponent 0), BHD (exponent 3); `amount` and `balance` are minor
  units of that currency (exponent from `minorUnitExponentOf`); `balanceMyr` is sen at fixed demo rates
  `INVOICE_RATES` _(ours; not market rates)_. Totals and KPIs are in MYR. The `amount`/`balance` hints carry an MYR
  format only as the column default: the demo passes `currencyFor: (row) => row.currency`.
- **Columns:** id → text (pinned); customer → text; nextStep → badge (grouping) _(ours: the five steps, from days
  late)_; currency → badge; amount, balance → currency (per row); balanceMyr → currency MYR, sum; issuedAt, dueAt,
  expectedPayAt → date (epoch ms); expectedDaysLate → number (sign); risk → status _(ours: > 45 days high, > 10
  medium)_; timeline → sparkline (bars) planned strip (12 months: 0 none, 1 open, 2 due, 3 expected) _(ours)_.
- **KPIs:** outstanding (source: sum of balanceMyr); overdue (due before the as-of moment); high risk; invoices
  (source: count of expectedDaysLate).
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-27.tsx`: `grouping()`, `aggregation()`, `totals()`, `analytics()` key figures (MYR), `sorting()`; 60 of the seeded invoices; per-row `currencyFor`; the API groups, sorts and totals the invoices (`analyticsSource`); row actions as `action` cells, a payment recorded as a row change on the API; key figures from the API's sums (overdue and high risk over their own filters); `exporting({ formats: ["pdf", "xlsx"] })` of the view as shown, the next-step rows included.

### 28. Family Budget

- **Public (paraphrased):** Income, bills, expenses, savings and debt rails, typed plan and actual cells, a forecast, cash-flow trends, a net-worth calculator.
- **Dataset:** `scenarios/family-budget.ts` → `familyBudgetDataset`; 26 line rows fixed (5 rail headings, 15 input
  lines, 5 subtotals, cash flow) _(ours: the lines)_; `plan` and `actual` are repeat maps over `FAMILY_BUDGET_MONTHS`
  with typed inputs in sen (null where the cell is a formula); actuals typed Jan–Sep (`FAMILY_BUDGET_ACTUAL_MONTHS`),
  Oct–Dec forecast _(ours)_; `trend` is each line's 12-month cash flow.
- **Entry · preset:** SS · `planningPreset`.
- **Features:** `grouping()` (rails), `totals()`, `formulas()`, `sheets()` (one per month + Year + NetWorth _(ours)_),
  `history()`, `editing()`, `clipboard()`, `fillHandle()`.
- **Renderers:** text, currency, sparkline (line).
- **Columns:** label → text (pinned); plan, actual → currency MYR, sum, editable, repeat months; trend → sparkline
  (line).
- **KPIs:** income this year; cash flow this year; savings rate (target 15 %) _(ours)_.
- **Workbook:** 14 sheets. "Jan"…"Dec": label, plan, actual, variance per line; rail subtotals `=SUM(…)`; cash flow
  income − bills − expenses − savings − debt; Oct–Dec actual `=plan` (the forecast). "Year": every line summed across
  the months with sheet-qualified references (`=Jan!B3+Feb!B3+…`). "NetWorth" (the calculator, a computed panel
  _(ours)_): openings moved by the year's cash flow, savings and repayments (home loan by 40 % of the instalments
  _(ours)_), total assets, total liabilities, net worth. Checks: planned income for the year, cash flow for the year,
  assets and net worth at the year end.
- **Built as:** `apps/admin/src/features/showcase/examples/spreadsheet/spreadsheet-scenario-28.tsx`, on the **Spreadsheet**: `spreadsheetPreset()` (14 sheets) + `formatting({ rules })` (negative cash flow) + `validation()` (no negative amount), key-figure band.

### 29. Inventory Manager

- **Public (paraphrased):** Department rails, typed receipts, sales and costs, a month-end count, stock-flow trends, a reorder view drafting POs against a budget.
- **Dataset:** `scenarios/inventory-manager.ts` → `inventoryManagerDataset`. **Lazy**, default 10,000, max 100,000;
  ids `ITM-000001…`; SKUs by department code.
- **Entry · preset:** DT · `inventoryPreset`.
- **Features:** `grouping()` (department rails), `editing()` (receipts, sales, adjustments, count, unit cost),
  `validation()`, `totals()`, `importing({ formats: ["csv", "xlsx"] })` (counts), `quickFilters()` (reorder view),
  `savedViews()` (reorder view is a saved view _(ours)_), `virtualization()`.
- **Renderers:** text, badge, number, trend, currency, sparkline (bars), status. Planned: `check` (reorder flag).
- **Columns:** sku → text (pinned); name → text; department → badge; supplier → text; opening, receipts, sales,
  adjustments, closing, monthEndCount → number, sum (receipts, sales, adjustments, count editable); countVariance →
  trend, sum; unitCost → currency, average, editable; stockValue → currency, sum; stockFlow → sparkline (bars, 12
  months); status → status (in stock / low / out of stock); needsReorder → badge planned check; poValue → currency,
  sum.
- **KPIs (over the rows given):** stock value (source: sum of stockValue); lines to reorder; PO draft (source: sum of
  poValue) against `INVENTORY_PO_BUDGET` RM 250,000 as target _(ours)_; count variance (source: sum).
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-29.tsx`: `inventoryPreset` (globalSearch, `filtering()` department and status, sorting, rowSelection, `virtualization()`) + `columnPinning()` + `filterBuilder()` (needs reorder, department, status, count, variance, supplier) with "Needs reorder" as a `quickFilters()` quick filter, `savedViews()` in `localStorage`, and `importing({ formats: ["text", "xlsx"], mode: "partial" })` of the month-end count sheet (SKU and count; each line named is sent its count, and the API works its variance, value, reorder flag, PO and status out from it, none of which can be written by hand; an unknown SKU is listed), key-figure band; 10,000 rows made on first render. Not yet: the reorder view as a seeded saved view, as `savedViews()` takes none (TODO(#51 follow-up)).

### 30. Vendor SLA Scorecard

- **Public (paraphrased):** 3PL sites' SLAs by area, 12-month gap-to-target bars, trend lines, credits capped pro rata, claims and cure notices.
- **Dataset:** `scenarios/vendor-sla-scorecard.ts` → `vendorSlaScorecardDataset`; 30 rows fixed (6 sites × 5 SLA
  areas) _(ours: the areas and SLAs)_.
- **Entry · preset:** DT · `scorecardPreset`.
- **Features:** `grouping()` (area sections), `conditionalFormatting()` (status, gaps), `rowActions()` (claims, cure
  notices), `sorting()`, `aggregation()`.
- **Renderers:** text, badge, percentage, sparkline (line, bars), bar (diverging), number, currency, status.
- **Columns:** site → text (pinned); vendor → text; area → badge; sla → text; target → percentage; attainment →
  sparkline (line, 12 months); gaps → sparkline (bars, 12-month gap to target); latest → percentage, average;
  gapToTarget → bar (diverging); monthsMissed → number, sum; credit, creditCap → currency MYR, sum; claimsOpen →
  number, sum; status → status (compliant / watch from 2 missed months / cure notice from 4 _(ours)_).
- **Credits:** the consumer's rule, in the data (spec §5.9): 2 % of the monthly fee per point of shortfall in each
  missed month, capped at 10 % of the year's fees (`VENDOR_CREDIT_PER_POINT`, `VENDOR_CREDIT_CAP`) _(ours)_.
- **KPIs:** service credits (source: sum of credit); cure notices; open claims (source: sum of claimsOpen); average
  attainment (source: average of latest).
- **Built as:** `apps/admin/src/features/showcase/examples/data-table/data-table-scenario-30.tsx`: `scorecardPreset` (grouping, aggregation, totals, `conditionalFormatting()` row and cell rules, analytics key figures) + `sorting()` over the API (`analyticsSource`); claims (a row change on the API) and cure notices as `action` cells; key figures from the API's sums, the cure notices counted by standing.

## The 12 extra scenarios (spec §8.2, all ours)

Everything beyond spec §8.2's one-line capability is defined by us.

| #   | Scenario                | Entry · preset           | Dataset                                                        | Rows            |
| --- | ----------------------- | ------------------------ | -------------------------------------------------------------- | --------------- |
| E1  | Customer management     | DT · `crmPreset`         | `customer-management.ts` (`customerManagementDataset`)         | 120 (max 2,000) |
| E2  | Order management        | DT · `recordsPreset`     | `order-management.ts` (`orderManagementDataset`)               | 80 (max 1,000)  |
| E3  | Product catalogue       | DT · `inventoryPreset`   | `product-catalogue.ts` (`productCatalogueDataset`)             | 90 (max 1,500)  |
| E4  | Revenue analytics       | DT · `financialPreset`   | `revenue-analytics.ts` (`revenueAnalyticsDataset`)             | 360             |
| E5  | Project management      | DT · `reviewQueuePreset` | `project-management.ts` (`projectManagementDataset`)           | 72 (max 500)    |
| E6  | Resource planning       | DT · `matrixPreset`      | `resource-planning.ts` (`resourcePlanningDataset`)             | 40 (max 300)    |
| E7  | Audit log               | DT · `recordsPreset`     | `audit-log.ts` (`auditLogDataset`)                             | 100,000 (lazy)  |
| E8  | Approval queue          | DT · `reviewQueuePreset` | `approval-queue.ts` (`approvalQueueDataset`)                   | 150 (max 5,000) |
| E9  | Risk register           | DT · `scorecardPreset`   | `risk-register.ts` (`riskRegisterDataset`)                     | 60 (max 500)    |
| E10 | Compliance tracker      | DT · `recordsPreset`     | `compliance-tracker.ts` (`complianceTrackerDataset`)           | 80 (max 800)    |
| E11 | Agent monitoring        | DT · `analyticsPreset`   | `agent-monitoring.ts` (`agentMonitoringDataset`)               | 200 (max 5,000) |
| E12 | Subscription management | DT · `crmPreset`         | `subscription-management.ts` (`subscriptionManagementDataset`) | 150 (max 3,000) |

### E1. Customer management

- **Dataset:** `scenarios/customer-management.ts` → `customerManagementDataset` (test `__tests__/customer-management.test.ts`)
- **Entry · preset:** DT · crm
- **Features:** `filterBuilder()`, `savedViews()`, `bulkActions()`, `detailPanel()`, `exporting()`, `quickFilters()` (segment)
- **Renderers:** avatar, text, badge, status, number, currency, date
- **Columns:** name → avatar (pinned left); company → text; email → text; segment → badge; tier → badge; status → status; state → text; accountManager → avatar; orders → number, number, sum; lifetimeValue → currency MYR, sum; lastOrderAt → date, relativeTime; signedUpOn → date, localDate
- **KPIs:** Customers (count of `orders`); Orders (sum of `orders`); Lifetime value (sum of `lifetimeValue`, exact)
- **Size:** default 120, max 2,000
- **Defined by us:** all of it (segments Enterprise/SME/Consumer/Partner, tiers, at-risk status, e-mails on example.com)
- **Built as:** `data-table-extra-e01.tsx` in the admin showcase's Business scenarios: `recordsPreset()` with segment, tier and status selects, `bulkActions()` (tier up or down, assign a manager; all matching after the count check) and `detailPanel()` (profile); the manager picker sits beside the table. No `crmPreset` exists, so it is composed. Then `filterBuilder()` (segment, tier, status, orders, last order, manager) with `quickFilters()` segment presets, each named with its count; `savedViews()` in `localStorage`; and `exporting({ formats: ["csv"], serverExport })`, where the pretend server (`localServerExport`) finds every matching customer again and writes each name with its e-mail address for a mail-out. Not yet: lifetime value in the builder, as it has no money kind over sen (`TODO(#51 follow-up)`)

### E2. Order management

- **Dataset:** `scenarios/order-management.ts` → `orderManagementDataset`; exports `ORDER_FULFILMENT_STEPS`
- **Entry · preset:** DT · records
- **Features:** `quickFilters()` (status tabs), `expanding()` (the nested `lineItems` as sub-rows), `rowActions()`, `bulkActions()`, `exporting({ formats: ["pdf"] })`
- **Renderers:** text, status, badge, date, number, currency, progress (bar); planned **strip** (fulfilment steps)
- **Columns:** id → text (pinned); customer → text; status → status; channel → badge; placedAt → date, dateTime; itemCount → number, sum; subtotal, shipping, total → currency MYR, sum; stepsDone → progress bar, planned strip (reads `fulfilment`: 5 steps, each `{ step, at }`, an instant once done); destination → text
- **KPIs:** Orders (count of `total`); Order value (sum of `total`, exact); Average order (average of `total`)
- **Size:** default 80, max 1,000
- **Defined by us:** all of it; `lineTotal = quantity × unitPrice`, `total = subtotal + shipping`
- **Built as:** `data-table-extra-e02.tsx` in the admin showcase's Business scenarios: `mobileCards()` first, then `recordsPreset()` with a status select, `rowSelection()` on orders only, `bulkActions()` (mark packed, shipped) and `rowActions()` (next step, cancel), plus `expanding()` over an order and line-item union (`getSubRows`); fulfilment as strip tiles; `filterBuilder()` (status, customer) with `quickFilters()` status presets (All, To pack, To ship, Delivered, Cancelled); `exporting({ formats: ["pdf"] })` of the orders shown as a packing list, an open order's lines indented under it

### E3. Product catalogue

- **Dataset:** `scenarios/product-catalogue.ts` → `productCatalogueDataset`
- **Entry · preset:** DT · inventory
- **Features:** `expanding()` (variants: `parentId`, `depth`), `editing()` (price, stock), `validation()`, `importing({ formats: ["csv", "xlsx"] })`, `columnPinning()`
- **Renderers:** avatar (no image: the sample sets none, so no network), text, badge, currency, number, status, date
- **Columns:** name → avatar (pinned); sku → text (pinned); category → badge; colour, size → text (null on a product); price → currency MYR, editable; stock → number, sum, editable; status → status; updatedAt → date, relativeTime
- **KPIs:** none
- **Size:** default 90, max 1,500 (exactly `size` rows: the last product's variants are cut short if needed)
- **Defined by us:** all of it; a product's stock is the sum of its variants'; a variant's price is at least its product's
- **Built as:** `data-table-extra-e03.tsx` in the admin showcase's Business scenarios: local rows with `getSubRows` (a tree built from `parentId`), `expanding()`, `columnPinning()` (name, SKU), `sorting()` and `sideSheet()` holding checked price and stock fields, applied by a pure edit handler that sums each product's stock again. DataTable has no `editing()` or `validation()` feature, so the sheet's form does both. `importing({ formats: ["text", "xlsx"], mode: "partial" })` brings in a supplier's sheet (SKU, price in ringgit, stock); a local committer checks each line in order with the form's own rules (`catalogueEditsOf`), applies the sound ones and lists the others with their reasons

### E4. Revenue analytics

- **Dataset:** `scenarios/revenue-analytics.ts` → `revenueAnalyticsDataset`; exports `REVENUE_SEGMENTS`, `REVENUE_CHANNELS`
- **Entry · preset:** DT · financial
- **Features:** `pivoting()` (period × segment; region and channel as further axes), `columnGroups()`, `totals()`, `exporting()` (pivot export)
- **Renderers:** text, badge, currency, trend
- **Columns:** period, quarter → text; segment, channel → badge; region → text; revenue, priorYearRevenue, forecast → currency MYR, sum; growth → trend, percentage (exceptZero sign)
- **KPIs:** Revenue (sum of `revenue`, with `previous` = last year); Last year (sum of `priorYearRevenue`); Forecast (sum of `forecast`); Growth on last year (derived, no source)
- **Size:** 360 facts (12 months × 3 segments × 5 regions × 2 channels), default = max = 360
- **Defined by us:** all of it. PRESETS.md's draft listed sparkline and heatmap; a fact table has no per-row series, so the sparkline belongs to the pivot's output, and growth uses trend (a heatmap over the pivot's cells is a demo choice)
- **Built as:** `data-table-extra-e04.tsx` in the admin showcase's Business scenarios: `pivotPreset()` with money measures (revenue, last year, forecast), segments and regions down, quarters across (channel and month in the settings); the facts' own table shows growth as a trend; the key figures compare with last year. No `financialPreset` exists. `exporting()` of the pivot as shown waits on the feature reading the pivot on screen into the export plan's matrix; today it would export the facts beneath it (`TODO(#51 follow-up)`)

### E5. Project management

- **Dataset:** `scenarios/project-management.ts` → `projectManagementDataset`; exports `PROJECT_NAMES`
- **Entry · preset:** DT · reviewQueue
- **Features:** `grouping()` (project), `expanding()` (the groups), `editing()` (status, owner), `totals()` (budget)
- **Renderers:** text, avatar, status, badge, progress (bar), currency, number, date
- **Columns:** project → text; title → text (pinned); owner → avatar, editable; status → status, editable; priority → badge; progress → progress bar, average; budget, spent → currency MYR, sum; estimateHours, loggedHours → number, sum; dueDate → date, localDate
- **KPIs:** Budget (sum of `budget`); Spent (sum of `spent`, target = budget, polarity lower); Hours logged (sum of `loggedHours`)
- **Size:** default 72, max 500
- **Defined by us:** all of it; progress follows the status (todo 0, done 100)
- **Built as:** `data-table-extra-e05.tsx` in the admin showcase's Business scenarios: `grouping()` (project, the first one open, in a 560 px viewport) + `aggregation()` (money and hour sums, average progress) + `totals()`; status and owner edited in place through selects and a pure edit handler (DataTable has no `editing()`). No `reviewQueuePreset` exists

### E6. Resource planning

- **Dataset:** `scenarios/resource-planning.ts` → `resourcePlanningDataset`; exports `RESOURCE_PLANNING_WEEKS` (12 Mondays from 2026-10-05)
- **Entry · preset:** DT · matrix
- **Features:** `cellSelection()`, `editing()` (allocation), `totals()` (capacity), `conditionalFormatting()` (a week above `capacityHours`), `virtualization({ columns: true })`
- **Renderers:** avatar, text, badge, number, heatmap, percentage; planned **chips** (projects)
- **Columns:** name → avatar (pinned); role → text; team → badge; projects → badge, planned chips; capacityHours → number; allocation → heatmap, number, editable, repeat `RESOURCE_PLANNING_WEEKS`; allocatedHours, totalCapacityHours → number, sum (pinned right); utilisation → percentage, average (pinned right)
- **KPIs:** Capacity (sum of `totalCapacityHours`); Allocated (sum of `allocatedHours`); Over-allocated people (derived)
- **Size:** default 40, max 300
- **Defined by us:** all of it
- **Built as:** `data-table-extra-e06.tsx` in the admin showcase's Business scenarios: `columnPinning()` (the person at the start, the totals at the end) + `virtualization({ columns: true })` + `keyboardNavigation()` (cell focus, in place of `cellSelection()`) + `detailPanel()` holding a whole-hour field per week, applied by a pure handler that recomputes the totals; a week above capacity is a danger-toned heatmap cell (conditional formatting needs the analytics view). No `matrixPreset` exists

### E7. Audit log

- **Dataset:** `scenarios/audit-log.ts` → `auditLogDataset` (**lazy**); exports `AUDIT_LOG_SIZE`, `AUDIT_LOG_SLOT_MS`, `AUDIT_LOG_TEAM`
- **Entry · preset:** DT · records
- **Features:** `infiniteScroll()` with `pagination({ mode: "cursor" })`, `filtering()` (date range, actor), `virtualization()`, `exporting()` (all matching, through the server callback)
- **Renderers:** date, avatar, badge, text, status
- **Columns:** at → date, dateTime (pinned; the value is to the millisecond); actor → avatar; actorKind, action → badge; entityType, entityId → text; result → status; ipAddress → text
- **KPIs:** Events (count of `at`, over the rows passed in); Failed or denied (derived)
- **Size:** default = max = 100,000, made on demand; row `i` lies in its own slot counted back from the as-of moment, so the log is strictly newest first
- **Defined by us:** all of it; actors are a fixed team of 24 from their own seed, or services; IPs only from RFC 5737's documentation ranges
- **Built as:** `data-table-extra-e07.tsx` in the admin showcase's Business scenarios: a `source` port over the 100,000 events (matched once per query, cursor pages of 100) with `infiniteScroll()`, `virtualization()`, `filtering()` (day range, actor, result), `sorting()` and `columnPinning()`; the time cell writes milliseconds (no date pattern field has them); `exporting({ formats: ["csv", "json"], serverExport })`, where the pretend server (`localServerExport`) finds every matching event again with the grid's filter and sort and writes the file, so the export is not limited to the pages loaded

### E8. Approval queue

- **Dataset:** `scenarios/approval-queue.ts` → `approvalQueueDataset`
- **Entry · preset:** DT · reviewQueue
- **Features:** `rowSelection({ allMatching: true })` (with answer 56's count confirmation), `bulkActions()` (approve, reject), `detailPanel()`, `history()`
- **Renderers:** text, badge, avatar, status, currency, date, number
- **Columns:** id → text (pinned); title → text; type → badge; requester, approver → avatar; status → status; priority → badge; amount → currency MYR, sum (null for leave and access); submittedAt → date, relativeTime; ageDays → number; dueOn → date, localDate
- **KPIs:** Awaiting a decision (derived); Money requests (count of `amount`); Amount requested (sum of `amount`, exact)
- **Size:** default 150, max 5,000 (for select-all-matching)
- **Defined by us:** all of it
- **Built as:** `data-table-extra-e08.tsx` in the admin showcase's Business scenarios: `recordsPreset()` with status, type and priority selects, `rowSelection()` + `bulkActions()` (approve, reject; all matching found again from the target's filter, after the count check) and `detailPanel()`; an app-level Undo of the last decision (DataTable has no `history()`). No `reviewQueuePreset` exists

### E9. Risk register

- **Dataset:** `scenarios/risk-register.ts` → `riskRegisterDataset`; exports `RISK_CATEGORIES`, `riskBandOf`
- **Entry · preset:** DT · scorecard
- **Features:** `conditionalFormatting()` (likelihood × impact bands: ≥ 15 high, ≥ 8 medium), `grouping()` (category), `editing()` (likelihood, impact, status), `validation()` (ratings 1…5)
- **Renderers:** text, badge, avatar, rating (numeric), heatmap, status, date
- **Columns:** id → text (pinned); title → text; category → badge; owner → avatar; likelihood, impact → rating numeric, editable; score, residualScore → heatmap, number, average; band → status; status → status, editable; reviewDue → date, localDate
- **KPIs:** High risks (derived); Average score (average of `score`); Average residual score (average of `residualScore`)
- **Size:** default 60, max 500
- **Defined by us:** all of it (the band thresholds included)
- **Built as:** `data-table-extra-e09.tsx` in the admin showcase's Business scenarios: `grouping()` (category) + `aggregation()` (average score and residual) + `totals()` + `conditionalFormatting()` (15 and up danger, 8 and up warning) over heatmap cells; likelihood, impact and status edited in place, rescored by a pure handler with `riskBandOf`. No `scorecardPreset` exists

### E10. Compliance tracker

- **Dataset:** `scenarios/compliance-tracker.ts` → `complianceTrackerDataset`; exports `COMPLIANCE_AS_OF_DATE`
- **Entry · preset:** DT · records
- **Features:** `quickFilters()` (overdue), `sorting()` (deadline), `detailPanel()` (evidence), `rowActions()`
- **Renderers:** text, badge, avatar, status, date, progress (bar), link; planned **check** (overdue)
- **Columns:** id → text (pinned); control → text; framework → badge; owner → avatar; status → status; deadline → date, localDate; overdue → badge, planned check; evidenceProgress → progress bar, average; evidenceUrl → link (example.com); lastReviewedAt → date, relativeTime
- **KPIs:** Overdue (derived); Evidence collected (average of `evidenceProgress`, target 100)
- **Size:** default 80, max 800
- **Defined by us:** all of it; overdue = deadline before the as-of day and evidence incomplete
- **Built as:** `data-table-extra-e10.tsx` in the admin showcase's Business scenarios: `mobileCards()` first, then `recordsPreset()` sorted by deadline, with framework and status selects, `rowActions()` (request evidence, mark reviewed) and `detailPanel()` (evidence); check, link and progress cells; `filterBuilder()` (overdue, framework, status, owner) and `quickFilters()` with an "Overdue (n)" quick filter, its count fixed as deadlines do not move here

### E11. Agent monitoring

- **Dataset:** `scenarios/agent-monitoring.ts` → `agentMonitoringDataset`; exports `AGENT_STALE_AFTER_MS`, `AGENT_ACTIVITY_POINTS`
- **Entry · preset:** DT · analytics
- **Features:** `virtualization()`, `sorting()`, `filtering()`, refresh from the data source with a stale indicator
- **Renderers:** text, status, number (duration), sparkline (bars), date; planned **check** (stale)
- **Columns:** agent (pinned), task → text; state → status; durationMs → number, average; activity → sparkline bars (24 points); steps → number, sum; startedAt → date, dateTime; lastHeartbeatAt → date, relativeTime; stale → badge, planned check
- **KPIs:** Running, Stale, Failed (derived); Mean duration (the average of `durationMs`, in minutes to a tenth)
- **Size:** default 200, max 5,000
- **Defined by us:** all of it; stale = running with no heartbeat for 5 minutes
- **Built as:** `data-table-extra-e11.tsx` in the admin showcase's Business scenarios: a `source` port (a pretend server, answers after 400 ms) replaced on Refresh, so the table's loading, refreshing and stale states show, with `filtering()` (state), server `sorting()`, `columnPinning()` and `virtualization()`. It is a records table, not `analyticsPreset`, because a source and the analytics view do not combine

### E12. Subscription management

- **Dataset:** `scenarios/subscription-management.ts` → `subscriptionManagementDataset`; exports `SUBSCRIPTION_SEAT_PRICES`
- **Entry · preset:** DT · crm
- **Features:** `filterBuilder()`, `grouping()` (plan), `totals()` (MRR), `exporting()`
- **Renderers:** text, badge, status, number, currency, trend, avatar, date
- **Columns:** customer → text (pinned); plan, billing → badge; status → status; seats → number, sum; mrr → currency MYR, sum; mrrChange → trend, percentage; owner → avatar; startedOn, renewsOn → date, localDate
- **KPIs:** MRR (sum of `mrr`, exact); Annual run rate (MRR × 12, derived); Active (derived); Seats (sum of `seats`)
- **Size:** default 150, max 3,000
- **Defined by us:** all of it (plan prices RM 29/59/99/149 a seat; a cancelled subscription has MRR 0)
- **Built as:** `data-table-extra-e12.tsx` in the admin showcase's Business scenarios: `grouping()` (plan) + `aggregation()` (MRR and seat sums) + `totals()` and the key figures above, + `filtering()` with `filterBuilder()` (plan, status, billing, seats, owner) and `exporting({ formats: ["csv", "xlsx"], serverExport })` (CSV of every matching subscription from the API, Excel of the view as shown). No `crmPreset` exists. Not yet: MRR in the builder, as it has no money kind over sen (`TODO(#51 follow-up)`)

## The 34 free examples (owner answer 4)

The 34 ReUI free data-grid examples (`c-data-grid-1…34.tsx`) are rebuilt on the new `DataTable`, each with the same
function, and shown in the admin showcase's "Free examples" group (`/components/data-table/free-examples`). The
originals, their tests and the upstream mirror's copy of the ReUI grid are deleted
([ADR-0050](../../../../docs/decisions/ADR-0050-reui-data-grid-not-vendored.md)); only the function of each carried
over. The rows are made up: most examples list **F1, Team members**
(`free/team-members.ts` → `teamMembersDataset`, 60 rows by default), example 32 reads **F2, Performance matrix**
(`free/performance-matrix.ts` → `performanceMatrixDataset`, 1,000 people by 36 weeks), and 09, 31 and 33 reuse the
scenario datasets. Money is MYR and the locale en-MY. The files are in
`apps/admin/src/features/showcase/examples/data-table/`; shared columns are in `data-table-free-members.tsx`.

| #   | What it does                                                                                                                    | File                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| 1   | Members five a page, sorted by name from Z to A, with a pager                                                                   | `data-table-free-01.tsx` |
| 2   | A line between every column as well as every row (`className`)                                                                  | `data-table-free-02.tsx` |
| 3   | Opens in the compact density; the Density menu switches it back                                                                 | `data-table-free-03.tsx` |
| 4   | Rows with no dividers, rounded on hover, and a presence dot on each avatar that is read as a word                               | `data-table-free-04.tsx` |
| 5   | Striped rows, by place on screen, so the stripes stay even after a sort or a page                                               | `data-table-free-05.tsx` |
| 6   | A table as wide as its content, the frame following                                                                             | `data-table-free-06.tsx` |
| 7   | Row ticks, a page tick, Shift-click ranges and a count of the members picked                                                    | `data-table-free-07.tsx` |
| 8   | A toggle per row opening a detail panel (role, team, bio) under it                                                              | `data-table-free-08.tsx` |
| 9   | Orders opening onto a sortable sub-table of their lines; columns hide, move and pin; the order is pinned                        | `data-table-free-09.tsx` |
| 10  | An icon before each header; every column but the e-mail sorts, Shift adds a second sort                                         | `data-table-free-10.tsx` |
| 11  | A header menu to sort ascending, descending or clear, from an app-side feature (`headerMenuItems` slot)                         | `data-table-free-11.tsx` |
| 12  | Move left and Move right in the header menus, and the Reorder panel with a reset                                                | `data-table-free-12.tsx` |
| 13  | Columns dragged into order in the Reorder panel, by pointer, touch or keyboard                                                  | `data-table-free-13.tsx` |
| 14  | A rota whose rows are dragged by a handle or moved up and down, each move a command the page applies                            | `data-table-free-14.tsx` |
| 15  | Columns resized from the header edge, its arrow keys or the header menu, which also fits them to content                        | `data-table-free-15.tsx` |
| 16  | The member pinned to the start and the balance to the end, the rest scrolling between; any column pins                          | `data-table-free-16.tsx` |
| 17  | Ten members a page in a 24rem scroll box, the header sticking to its top (`maxHeight`)                                          | `data-table-free-17.tsx` |
| 18  | Every column control: header menus to sort, hide, pin, move and auto-size, resize handles, Columns and Reorder                  | `data-table-free-18.tsx` |
| 19  | The table in a card with a title, a member count and Add member; newest first; the column controls                              | `data-table-free-19.tsx` |
| 20  | A Columns menu to show and hide columns, with Show all; Company and Joined start hidden                                         | `data-table-free-20.tsx` |
| 21  | The loading state (a spinner, "Loading rows", the table busy), with a switch to the loaded rows                                 | `data-table-free-21.tsx` |
| 22  | Search (names and e-mail), a Status filter with counts, ticks, a row menu (Copy ID, Remove member), Add member, column controls | `data-table-free-22.tsx` |
| 23  | Example 22 in compact rows inside a Frame, without resizing                                                                     | `data-table-free-23.tsx` |
| 24  | Balances with a total of every member and of the ticked rows under the table; a row menu; column controls                       | `data-table-free-24.tsx` |
| 25  | A sticky grand-total row: the member count and the average, lowest and highest balance, exact in sen                            | `data-table-free-25.tsx` |
| 26  | A card whose footer gives each numeric column's average and range; largest balance first                                        | `data-table-free-26.tsx` |
| 27  | 2,000 members virtualised in a scroll box, with sorting and resizable columns                                                   | `data-table-free-27.tsx` |
| 28  | An infinite feed over a cursor read port: 20 a page, Load more, a new sort starting again from page one                         | `data-table-free-28.tsx` |
| 29  | A pin menu per row (top, bottom, unpin) that holds across sorting and paging                                                    | `data-table-free-29.tsx` |
| 30  | Departments, teams and members as a tree (`expanding()`), with Expand all and the arrow keys                                    | `data-table-free-30.tsx` |
| 31  | A product sheet on `Spreadsheet`: ranges, edits checked as typed, clipboard, fill, undo; Add and Delete product                 | `data-table-free-31.tsx` |
| 32  | 1,000 people by 36 weekly heatmap scores, rows and columns virtualised, name and total pinned                                   | `data-table-free-32.tsx` |
| 33  | Orders in English, Malay or Simplified Chinese: every built-in word, the headers, the statuses and the cell locale              | `data-table-free-33.tsx` |
| 34  | 487 members behind a read port 600 ms away: search, a status filter, sorting and pages worked out by the server                 | `data-table-free-34.tsx` |

Example 31 is the one not on `DataTable`: cell ranges, the clipboard and in-cell editing are the Spreadsheet's job
([ADR-0031](../../../../docs/decisions/ADR-0031-data-grid-components.md)). Each example uses the wiring features where the original had the control: `faceting()` counts the statuses in
22, `exporting()` gives 24 and 26 their Export menu, and 28 and 34 pass a read port as `source`, the showcase's
read port over the API (see [DATA-SOURCES.md](DATA-SOURCES.md)).

## Mobile showcase (answer 26)

The native kit keeps its own components (`packages/ui-native/src/components/data-grid.tsx`, `data-table.tsx`) and gains
only shared logic (answer 19). Every records-shaped preset (records, review queue, inventory, CRM) can show on mobile as cards with the same columns,
filters, sorting, export text and renderer formatting (number, currency, percentage, date, status, badge, check, rank).
In-cell SVG charts are drawn natively only where `react-native-svg` (already a peer of `@repo/ui-native`) makes it
simple: sparkline (line) and progress (bar). Matrix, pivot and Spreadsheet presets do not appear on mobile. Each one says
so in its showcase entry.

- **Built as:** E1 customer management, E8 approval queue and E10 compliance tracker as native `DataTable` cards
  (`apps/mobile/.../data-table/data-table-extra-e01.tsx`, `-e08`, `-e10`), over a small seeded generator in the app
  with the admin datasets' shapes (`data-table-extra-sample.ts`; an app never imports another)

## How a preset is verified

- The scenario renders from its seeded data in the admin showcase, without changing the engine (spec Phase 11 exit
  criterion).
- A component test covers each extra feature the scenario turns on.
- An axe scan (answer 58).
- A Playwright screenshot for the reference screens (spec §11.7).
