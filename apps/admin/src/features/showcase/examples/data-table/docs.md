## Installation

`DataTable` ships with the kit in `packages/ui/src/components/data-table`, built on TanStack Table v9; there is nothing to install. Each job it can do is a feature you register in `features`, and its English copy comes from each feature's `DEFAULT_<FEATURE>_LABELS`. The guide to the whole API is `packages/ui/docs/data-grid/DATA-TABLE.md`; a page moving off the old table reads `MIGRATION.md` beside it.

```showcase-example
c-data-table-1
```

## Usage

```tsx
import type { GridQueryPort } from "@repo/ui-kit-logic";
import {
  DataTable,
  filtering,
  globalSearch,
  pagination,
  rowActions,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
} from "@repo/ui/components/data-table";
import type * as React from "react";

interface Invoice {
  readonly id: string;
  readonly number: string;
  readonly merchant: string;
  readonly status: "Paid" | "Due";
  readonly amount: number;
}

// Module constants: the engine rebuilds its columns when this array changes, and reads the features once.
const COLUMNS: readonly DataTableColumnDef<Invoice>[] = [
  { accessorKey: "number", header: "Invoice" },
  { accessorKey: "merchant", header: "Merchant" },
  { accessorKey: "status", header: "Status" },
  { accessorKey: "amount", header: "Amount", meta: { align: "end" } },
];

const FEATURES: readonly DataTableFeature[] = [
  globalSearch(),
  filtering({
    columns: {
      status: {
        kind: "select",
        label: "Status",
        options: [
          { value: "Paid", label: "Paid" },
          { value: "Due", label: "Due" },
        ],
      },
    },
  }),
  sorting(),
  pagination({ pageSizes: [10, 25, 50] }),
  rowActions({ actions: [{ id: "open", label: "Open", onSelect: (row) => console.info(row.id) }] }),
];

function getInvoiceId(invoice: Invoice): string {
  return invoice.id;
}

// The app builds the source in its application layer, over its API (createGridQueryAdapter in @repo/query).
export function Invoices({ invoices }: { readonly invoices: GridQueryPort<Invoice> }): React.JSX.Element {
  return <DataTable source={invoices} columns={COLUMNS} getRowId={getInvoiceId} features={FEATURES} aria-label="Invoices" />;
}
```

`source`, `columns` and `getRowId` are required (there is no `data` prop: the API sorts, filters, searches and pages the rows), and `aria-label` or `caption` names the table. Everything else is a feature in `features`: with none, the table is a plain, accessible `<table>`. The list is read once, so keep it (and the columns) at module scope. A string `header` is the column's title; `sorting()` makes it a sort button. Presets bundle the usual lists: `recordsPreset()` for a list of records, `minimalPreset()`, `analyticsPreset()` and `pivotPreset()`.

## Finding rows

### Search and filters

```showcase-example
c-data-table-2
```

### Date-range filter

```showcase-example
c-data-table-30
```

### Pagination and sorting

```showcase-example
c-data-table-12
```

## Acting on rows

### Row actions

```showcase-example
c-data-table-3
```

Each action in the row menu has an `id`, a `label` and an optional `icon`; `destructive: true` marks one that removes something. An action with `onSelect(row)` runs there; one without it is sent to the feature's `port` as a command, and the menu shows it busy, then the refusal's reason with Try again if the port refuses. The same menu opens on a right-click or Shift+F10.

An action can be offered on some rows only: `visible: (row) => boolean` leaves it out where it returns `false`, and `disabled` shows it greyed. For example, `visible: (row) => jobOf(row).state === "failed"` offers Retry on failed jobs only.

### Bulk selection

```showcase-example
c-data-table-4
```

### Export

```showcase-example
c-data-table-5
```

The rows an export covers follow the table: the ticked rows, or every row the search and filters keep. The export dialog itself arrives with the `exporting()` feature.

### Inline editing

`DataTable` edits no cells. This example edits in place on `Spreadsheet` (`editing()`, `validation()`, `history()`); in a table of records, edit a row in a `sideSheet()` or a `draftRows()` editor instead.

```showcase-example
c-data-table-6
```

### Drag to reorder

```showcase-example
c-data-table-7
```

### CRUD with row status

```showcase-example
c-data-table-26
```

## Columns

### Visibility and pinning

```showcase-example
c-data-table-8
```

### Resizing

```showcase-example
c-data-table-9
```

`columnSizing()` gives each header a resize handle. Point at the header row and every resizable edge shows a line; drag one and a guide and the width follow. Focus it and use the arrow keys (Shift for a larger step), Home and End, or Enter to fit the content. The column menu shows the width and adds Fit to content, Set width… (an exact width, previewed as you type), Reset width, Fit all columns and Reset all widths; with `columnLayout()` the Layout menu has the last two as well. Widths are part of the table's state (`columnSizing`), and the grid preferences keep them (`columns.widths`), as this example does.

### Reordering

```showcase-example
c-data-table-10
```

### Header controls

```showcase-example
c-data-table-11
```

## Row structure

### Tree rows

```showcase-example
c-data-table-21
```

### Detail row

```showcase-example
c-data-table-22
```

### Detail panel

`sideSheet({ render, title })` adds a button at the end of each row that opens the row's details in a side sheet. Escape closes it and focus returns to the row's button. Under the `sm` breakpoint the sheet covers the screen.

```showcase-example
c-data-table-33
```

### Sub-table

```showcase-example
c-data-table-23
```

### Row pinning

```showcase-example
c-data-table-24
```

### Footer totals

```showcase-example
c-data-table-25
```

### Grouping

`grouping()` groups the rows by the columns in `analyticsState.grouping`. With `aggregation()`, a column's figure (sum, count, average, min, max) is worked out for each group, and `totals({ subtotals })` draws it on the group's row and under the table.

```showcase-example
c-data-table-32
```

### Pivot

`pivotPreset()` turns the rows into a pivot: the row and column fields and the figure are set through `analyticsState.pivot`, and the pivot settings let the reader change them. Totals are worked out from the source rows, so an average total is a true average, not an average of averages.

```showcase-example
c-data-table-31
```

## Where the rows come from

### Server source

```showcase-example
c-data-table-18
```

### Infinite source, local

```showcase-example
c-data-table-19
```

### Infinite source, remote

```showcase-example
c-data-table-20
```

## Look and scale

### Layout

```showcase-example
c-data-table-13
```

### Mobile cards

```showcase-example
c-data-table-14
```

### Loading, empty and error

```showcase-example
c-data-table-15
```

### Virtualised rows

```showcase-example
c-data-table-16
```

### Virtualised columns

```showcase-example
c-data-table-17
```

## Printing

There is no print view yet: a printed page shows the rows on screen, without the pager. To take every row away, use the export the `exporting()` feature will add.

## Wording and memory

### Localised labels

```showcase-example
c-data-table-27
```

### Saved preferences

```showcase-example
c-data-table-28
```

## Everything together

```showcase-example
c-data-table-29
```

## Recipes

Recipes are whole screens built only from the public features: the table draws the cells, with the kit's cell renderers where they fit, and every rule (colours, validation, timers, parsing) lives in the recipe. Each is one file in this folder (`data-table-recipe-*.tsx`), with its pure helpers exported and tested. The component page splits its examples into groups, one route each, so a page never runs every live table at once; the recipes are two of them.

| Group     | Recipes                                                                                                                                                                                              |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Analytics | Heatmap, Cohort Retention, Conditional Formatting, Production Dashboard, KPIs With Sparklines, Anomaly Investigation, Comparison, Live Status, Deployments, Log Viewer                               |
| Workflows | People Directory, Job Queue, Tree Variants, File Browser, Inventory Allocation (on `Spreadsheet`), Permissions Matrix, Change Review, CSV Import, Schedule Matrix (on `Spreadsheet`), Animated Icons |

The job queue shows `RowAction.visible`: Retry is offered on failed jobs only, and each job opens in a side sheet that stays open while the queue ticks. The queue is the API's: each second the table asks it for a tick (`POST /showcase-datasets/background-jobs/jobs/advance`), which moves running jobs on and starts the next queued one, and Retry asks it to queue a failed job again. The table stops asking once the API says nothing is left to run.

```showcase-example
c-data-table-recipe-job-queue
```

## Free examples

The 34 free ReUI-style data-grid examples, rebuilt one for one on the new `DataTable` from `@repo/ui/components/data-table` (issue #51, owner answer 4), in a group of their own. Example 31, a product sheet edited cell by cell, is built on `Spreadsheet`, which owns ranges, the clipboard and in-cell editing. Each keeps what its original lets a reader do (a layout, a column or row feature, a footer, a server source) and turns it on with registration functions in `features` rather than props. They list seeded, made-up people, orders and products from the showcase's sample data, in `en-MY` and MYR. Each is one file, `data-table-free-01.tsx` to `data-table-free-34.tsx`; `packages/ui/docs/data-grid/PRESETS.md` lists the original each one replaces.

```showcase-example
c-data-table-free-01
```

## Advanced scenarios 1 to 15

The ReUI Advanced scenarios 1 to 15 are rebuilt (`packages/ui/docs/data-grid/PRESETS.md`, each with a "Built as" line) on the new `DataTable`, one file each (`data-table-scenario-NN.tsx`), from the seeded datasets. Each picks one path: the plain table, for pages, pinning, row menus, sheets and trees; or the analytics view, for group rows, subtotals, a grand total and tints. Scenarios 6, 7 and 15 are workbooks and live on the Spreadsheet page.

| Path      | Scenarios                                                                                                                                                                                                               |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plain     | Ad Campaign Performance, Regional Store P&L, SLO Reliability Index, Wholesale Onboarding, Product KPI Grid, Service Visit Planner, Technician Capacity, Factory Scorecard, Freight & Cargo Services, Strategy Scorecard |
| Analytics | Campaign Target Review, HR Scorecard                                                                                                                                                                                    |

## Advanced scenarios 16 to 30

The ReUI Advanced scenarios 16 to 30 (`packages/ui/docs/data-grid/PRESETS.md`), each one file (`data-table-scenario-*.tsx`) over its seeded dataset, in `en-MY` and MYR. The ones that read as sections with subtotals use the analytics view (a scenario preset with grouping); the ones that need sorting buttons, pinning, windowed rows or panels use the plain view, with their key figures in a band above the table. The three workbook scenarios (19, 26, 28) are on the Spreadsheet page.

| View      | Scenarios                                                                                                                                                                                          |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Analytics | Store KPI Board (`scorecardPreset`), Sales to Target (`financialPreset`), Invoice Manager, Vendor SLA Scorecard (`scorecardPreset`)                                                                |
| Plain     | Support Scorecard, Supplier Quality Board, Scale-up Index, Job Schedule (`matrixPreset`), Prospect Database (`crmPreset`), Category Margin, Brand Scorecard, Inventory Manager (`inventoryPreset`) |

Invoice Manager keeps each invoice in its own currency and totals in MYR; a row's actions are action cells, because the analytics view has no row-actions slot yet.

```showcase-example
c-data-table-scenario-27
```

## API Reference

```showcase-api

```

## Props at a glance

| Prop                            | Type                                   | What it does                                                                                      |
| ------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `source`                        | `GridQueryPort<Row>`                   | The read port the grid sends each query to; the server answers each page.                         |
| `columns`                       | `readonly DataTableColumnDef<Row>[]`   | TanStack v9 column definitions, with `meta` (`label`, `align`, `nulls`, `access`, `description`). |
| `getRowId`                      | `(row) => string`                      | A row's stable id.                                                                                |
| `features`                      | `readonly DataTableFeature[]`          | The jobs the table does, in order. Read once.                                                     |
| `initialState`                  | `Partial<GridState>`                   | Where an uncontrolled table starts (sort, page, density, …).                                      |
| `sorting`, `onSortingChange`, … | each slice and its handler             | Controls one slice of the state; the handler gets the next value and what changed.                |
| `state`, `onStateChange`        | `GridState`                            | Controls the whole state at once.                                                                 |
| `getSubRows`                    | `(row) => readonly Row[] \| undefined` | A row's children, for `expanding()`.                                                              |
| `caption`, `aria-label`         | `ReactNode`, `string`                  | Names the table; give one.                                                                        |
| `emptyMessage`                  | `ReactNode`                            | What the body says with no rows.                                                                  |
| `maxHeight`                     | `number`                               | Bounds the scroll box; the header sticks and the box is a tab stop.                               |
| `labels`                        | `Partial<GridLabels>`                  | The core copy (empty, loading, error, …); each feature takes its own `labels`.                    |
| `className`                     | `string`                               | Classes on the `<table>`.                                                                         |

## Features at a glance

| Job            | Feature                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Find rows      | `globalSearch()`, `filtering({ columns })`, `sorting()`, `pagination({ pageSizes })`, `infiniteScroll()`                                                     |
| Act on rows    | `rowActions({ actions, port })`, `rowSelection()`, `bulkActions({ port, actions })`, `rowReorder({ onMove })`, `draftRows()`, `rowCommands()`, `rowStatus()` |
| Columns        | `columnVisibility()`, `columnPinning()`, `columnSizing()`, `columnOrdering()`, `columnGroups()`, `columnLayout()`                                            |
| Row structure  | `expanding()`, `detailPanel({ render })`, `sideSheet({ render })`, `rowPinning()`                                                                            |
| Analytics      | `aggregation()`, `totals()`, `grouping()`, `conditionalFormatting({ rules })`, `pivotPreset()`                                                               |
| Look and scale | `density()`, `mobileCards({ breakpoint })`, `virtualization()`, `keyboardNavigation()`                                                                       |

## Keyboard

| Key                                             | Action                                                                  |
| :---------------------------------------------- | :---------------------------------------------------------------------- |
| `Enter` `Space` on a sort button                | Changes the column's sort; with `Shift`, adds the column to the sort.   |
| `Space` on a row checkbox                       | Ticks the row.                                                          |
| `Shift+F10` or the `ContextMenu` key on a row   | Opens the row's menu (`rowActions()`).                                  |
| `Space`, then the arrow keys, on a row's grip   | Picks the row up and moves it. `Space` drops it, `Escape` puts it back. |
| Arrow keys on a header's resize handle          | Resizes the column (`Shift` for a larger step); `Enter` fits it.        |
| `ArrowRight` `ArrowLeft` on a tree row          | Opens and closes it (`expanding()`).                                    |
| `Escape`                                        | Clears the search, closes a detail panel or side sheet.                 |
| Arrow keys, `Home`, `End`, `PageUp`, `PageDown` | With `keyboardNavigation()`: move between cells, as in a spreadsheet.   |

## Accessibility

- A real `<table>`, or with `keyboardNavigation()` a `grid` (a `treegrid` with `expanding()`) with one tab stop. Sort buttons expose `aria-sort`, and checkboxes, menus and handles are named from each feature's labels and the row's label.
- Selection, page changes, row moves and command results are announced through a live region.
- A bounded table's scroll box is a tab stop, so it scrolls by keyboard when it holds no control.
- Rows are addressed by id, so selection and focus follow a row after a sort or a new page.
