# Data grid sample data

The seeded, generated data of the data grid showcase (issue #51, Phase 11): one dataset for each of the 30 ReUI
Advanced scenarios and the 12 extra ones (spec §8 and §8.2), and two that the 34 free examples share (owner answer
4). The demos build their examples from these; nothing here renders. Which features, renderers and columns each
scenario uses is in [`PRESETS.md`](../../../../../../../packages/ui/docs/data-grid/PRESETS.md).

## The rules it keeps

- **Showcase only (answer 25).** Nothing outside `features/showcase/` imports this folder, and the feature's
  `index.ts` does not export it. An app page never shows sample data.
- **Generated, never real people (answer 25).** Names are invented syllable words (`toolkit/sample-names.ts`); a test
  checks every combination against a list of common real names, and every dataset's rows for any of those names.
  E-mail addresses use `example.com` and IP addresses the documentation ranges (RFC 2606, RFC 5737).
- **`en-MY` and MYR (answer 27).** Money is whole minor units (sen) and adds up exactly; the invoice scenario carries
  other ISO 4217 codes beside an MYR balance, as the currency renderer allows (owner answer 11).
- **Stable.** Same seed, same data. Each dataset's seed is `seedOf(scenario id)`, instants are epoch milliseconds in a
  fixed window (2026, Kuala Lumpur), and the demos' "now" is `SAMPLE_AS_OF_MS`, so a screenshot never changes with the
  day it is taken. Each dataset's test pins a fingerprint of its first rows.
- **Bounded.** Every dataset has a largest size; a size beyond it is clamped. The large ones (inventory, audit log,
  prospect database) are lazy: a row is made from its own seed when it is read.

## Why here and not in `examples/`

The showcase generator reads every folder in `examples/` as a component family, which needs a `features.json`. A folder
of data there would break `pnpm --filter @repo/admin showcase`, and the data serves more than one family (the
scenarios and the rebuilt free examples).

## Layout

| Path                         | What it holds                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| `toolkit/sample-random.ts`   | mulberry32, `seedOf` (FNV-1a), `mixSeed` (per-row seeds), draws: integers, picks, weights       |
| `toolkit/sample-names.ts`    | People, companies, brands, example.com e-mails, teams                                           |
| `toolkit/sample-places.ts`   | Malaysia's states and regions, APAC markets with ISO 4217 codes                                 |
| `toolkit/sample-time.ts`     | The fixed window, months, instants, Malaysian local dates, workdays                             |
| `toolkit/sample-values.ts`   | Money in sen, exact sums, percentages, series for sparklines, ids, SKUs                         |
| `toolkit/sample-rows.ts`     | Eager and lazy row sets                                                                         |
| `toolkit/sample-dataset.ts`  | The dataset definition: scenario, row schema, sizes, column hints, KPI tiles, workbook          |
| `toolkit/sample-workbook.ts` | `SampleSheet`: sheets, A1 addresses from ids, cell inputs and checks for the formula engine     |
| `scenarios/<id>.ts`          | One scenario's row schema (Zod), generator, column hints, KPIs and, for a spreadsheet, workbook |
| `free/<id>.ts`               | The data the 34 free examples share (`F1` team members, `F2` the performance matrix)            |
| `index.ts`                   | Every dataset, and `SAMPLE_SCENARIOS` in catalogue order                                        |
| `__tests__/`                 | The checks every dataset passes (`dataset-checks.ts`) and one test per scenario                 |

## Using a dataset

```ts
import { adCampaignPerformanceDataset } from "@/features/showcase/sample-data/data-grid";

const rows = adCampaignPerformanceDataset.rows().toArray(); // 48 campaigns, the same every time
const kpis = adCampaignPerformanceDataset.kpis(rows); // the KPI band of the rows shown
const hints = adCampaignPerformanceDataset.columns; // renderer, format and aggregation per column
```

A lazy dataset is read by window: `auditLogDataset.rows().slice(start, end)`. A spreadsheet scenario's
`workbook()` is what `createFormulaEngine` takes; its `checks` state values the engine must work out.

A column hint names only renderer, variant, format and aggregator keys that exist. Every renderer and variant
`PRESETS.md` planned (`check`, `rank`, `chips`, `strip`, gauge, bullet, split, stacked, dot-matrix, range-band, dots)
exists since the cells2 track, so each hint names the one its demo draws. A row's values are not yet reshaped for
the renderers that replaced a stand-in: the demos check each column's value against its renderer's config.
