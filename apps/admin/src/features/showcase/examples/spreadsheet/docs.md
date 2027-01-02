## Installation

`Spreadsheet` ships with the kit in `packages/ui/src/components/spreadsheet/`, on the data grid engine it shares with [Data Table](/components/data-table) and the framework-free workbook in `@repo/ui-kit-logic`; there is nothing to install. Its words come from the `labels` prop, with English defaults (`DEFAULT_SPREADSHEET_LABELS`).

```showcase-example
c-spreadsheet-1
```

## Usage

```tsx
import { Spreadsheet, spreadsheetPreset, validation, type SpreadsheetColumn } from "@repo/ui/components/spreadsheet";
```

```tsx
export const BUDGET_COLUMNS: readonly SpreadsheetColumn<BudgetLine>[] = [
  { id: "item", header: "Item", accessor: (line) => line.item, type: "text", width: 200 },
  { id: "category", header: "Category", accessor: (line) => line.category, type: "text", width: 140 },
  { id: "quantity", header: "Quantity", accessor: (line) => line.quantity, type: "number", width: 100 },
  { id: "unitPrice", header: "Unit price", accessor: (line) => line.unitPrice, type: "number", format: RINGGIT, width: 130 },
  {
    id: "total",
    header: "Total",
    accessor: (_line, { rowNumber }) => `=C${String(rowNumber)}*D${String(rowNumber)}`,
    type: "number",
    formulas: true,
    readOnly: true,
    format: RINGGIT,
    width: 140,
  },
];

<Spreadsheet
  source={useBudgetLines()}
  columns={BUDGET_COLUMNS}
  getRowId={getBudgetLineId}
  locale={SHEET_LOCALE}
  height={320}
  aria-label="Budget"
/>;
```

A column names its cell value with `accessor`, its kind with `type` (`general`, `text`, `number`, `boolean` or `date`), and how its value is written with `format` (`{ type: "currency", currency: "MYR" }`). A `readOnly` column refuses edits and pastes; a `formulas` column works out every value that starts with `=`.

The lines come from the API through `source` (`useBudgetLines()` reads the `budget-lines` dataset): the sheet sorts, filters and searches nothing itself. The bar above it sends the chosen sort, filter and search to the server, and the sheet shows the rows the server answers, in its order. The accessor gets the row a line sits on now (`rowNumber`), so each Total multiplies its own row after any sort. A formula column has no server field, so it is not offered in Sort by or Filter by. A sheet whose formulas name other rows by position, such as a quote's subtotal, reads a source that offers no sort or filter, so the server's order always holds.

The sheet keeps its own document: a local sheet needs no handler. Every change it applies calls `onTransaction({ sheetId, kind, transaction, document })`, where `kind` is `change`, `undo`, `redo` or `retry` and `document.model` holds the sheet's cells after it. A sheet given a `commandPort` saves each transaction through it, marks its cells "Saving" until the answer, and rolls a refusal back with Try again.

## Features, one at a time

With no `features` the sheet has `spreadsheetPreset()`: `rangeSelection()`, `clipboard()`, `editing()`, `history()`, `fillHandle()`, `formatting()`, `formulas()` and `sheets()`. Pass a list to choose; the list is read once, and a feature missing the one it needs is turned off with a warning.

### Clipboard and fill

```tsx
/** Ranges, the clipboard, typing, undo and the fill handle; formulas for the Total column. Read once, at mount. */
const FEATURES = [rangeSelection(), clipboard(), editing(), history(), fillHandle(), formulas()];
```

```showcase-example
c-spreadsheet-2
```

### Validation and save marks

`validation({ validator })` adds the rules a column's type cannot know. The validator answers `{ ok: true }` or `{ ok: false, message }`; a refused edit keeps its editor open and says why.

```tsx
export const BUDGET_VALIDATOR: SpreadsheetCellValidator = {
  validate: (input: SpreadsheetValidationInput): SpreadsheetValidationResult => {
    const refusal = input.text.trim() === "" ? null : budgetRefusal(input);
    return refusal === null ? { ok: true } : { ok: false, message: refusal };
  },
};

/** The whole preset, and the budget's own rules: whole quantities, prices that are not negative. */
const FEATURES = [...spreadsheetPreset(), validation({ validator: BUDGET_VALIDATOR })];
```

```showcase-example
c-spreadsheet-3
```

### Adding lines

This sheet edits a draft of the budget on the API (`budget-lines-draft`), in the API's order, with no sort or filter: every edit is saved through its `commandPort`. A sheet never adds a row itself; the button asks the API for an empty line, and the sheet reads it back, last. A conditional rule in `formatting({ rules })` tints the new line until its item is typed.

```tsx
const source = useShowcaseDatasetSource("budget-lines-draft", BudgetLineRowSchema, { fixedOrder: true });
const saves = useShowcaseSheetCommands("budget-lines-draft");
const lines = useShowcaseRowCommands(addLineWrite); // { kind: "add", values: { quantity: 0, unitPrice: 0 } }
```

```showcase-example
c-spreadsheet-4
```

### Formulas and A1 addresses

Columns are lettered and rows numbered, and the formula bar shows the active cell's address and formula. `formulas()` works out every value that starts with `=` in a `formulas: true` column: A1 references (`B2`; `$B$2` stays put when filled), ranges (`A1:C4`), arithmetic, comparisons and functions such as `SUM`, `AVERAGE`, `ROUND` and `IF` (the full list is in `packages/ui/docs/data-grid/FORMULA-ENGINE.md`). A fill or a paste moves a formula's references. A record keeps the formula text, and a saved cell sends it to the API as typed.

```showcase-example
c-spreadsheet-5
```

## Workbook scenarios

The ReUI Advanced scenarios that are workbooks (6 Stock Mix, 7 Fourplex Pro Forma, 15 Retail P&L Outlook, 19 Category Forecast, 26 Project Budget, 28 Family Budget; `packages/ui/docs/data-grid/PRESETS.md`) run on the Spreadsheet with `spreadsheetPreset()`, formatting rules and validation. Each turns its seeded workbook into the records' sheet and its other sheets in the workbook's own row and column order, so every A1 reference a formula holds names the cell it was written for. Money is in ringgit, as the Spreadsheet's currency format reads it.

Stock Mix has four season sheets with shares validated from 0 to 100; Fourplex Pro Forma works a pro forma out from an Assumptions sheet through named ranges, with a horizon picker; Retail P&L Outlook takes a forecast typed or pasted into October to December. A short line above each of these three says what to try and which cells take a value.

```showcase-example
c-spreadsheet-scenario-28
```

## API Reference

```showcase-api

```

## Props at a glance

| Prop            | Type                                       | What it does                                                                |
| --------------- | ------------------------------------------ | --------------------------------------------------------------------------- |
| `source`        | `GridQueryPort<Row>`                       | Reads the records from the API; a new page that differs restarts the sheet. |
| `columns`       | `readonly SpreadsheetColumn<Row>[]`        | The columns, read once.                                                     |
| `getRowId`      | `(row, index) => string`                   | A record's stable id.                                                       |
| `features`      | `readonly SpreadsheetFeature[]`            | The features, read once; `spreadsheetPreset()` by default.                  |
| `onTransaction` | `(event) => void`                          | Every change applied, with the sheet's document after it.                   |
| `commandPort`   | `GridCommandPort<GridTransactionCommand>`  | Saves each change; without it the sheet is local.                           |
| `sheetName`     | `string`                                   | The records' sheet's tab name; `Sheet1` by default.                         |
| `sheets`        | `readonly SpreadsheetSheetInput[]`         | More sheets after the records' sheet, read once.                            |
| `selection`     | `GridCellSelection \| null`                | The selection on the active sheet, with `onSelectionChange`.                |
| `activeSheet`   | `string`                                   | The sheet shown, with `onActiveSheetChange`.                                |
| `locale`        | `string`                                   | The locale numbers and dates are written in; `en-US` by default.            |
| `height`        | `number`                                   | The grid's height in pixels; 420 by default.                                |
| `density`       | `"compact"` \| `"default"` \| `"spacious"` | The rows' height.                                                           |
| `labels`        | `Partial<SpreadsheetLabels>`               | The sheet's words, for another language.                                    |

## Keyboard

Cmd is the shortcut modifier on macOS, Ctrl elsewhere.

| Key                     | Action                                                   |
| :---------------------- | :------------------------------------------------------- |
| Arrow keys              | Move the active cell. With `Shift`, grow the selection.  |
| `Tab` `Shift+Tab`       | Move to the next or the previous cell.                   |
| `Enter` `F2`, or typing | Opens the editor. Typing replaces the cell's value.      |
| `Enter` while editing   | Saves and moves down (`Shift+Enter` up). `Esc` cancels.  |
| `Ctrl/Cmd+C` `X` `V`    | Copy, cut and paste the selection as tab-separated text. |
| `Ctrl/Cmd+D` `R`        | Fill down or right.                                      |
| `Ctrl/Cmd+Z` `Y`        | Undo and redo.                                           |
| `Delete` `Backspace`    | Clears the selected cells.                               |
| `Ctrl/Cmd+A`            | Selects every cell.                                      |

## Accessibility

- An ARIA grid with one tab stop; `aria-activedescendant` names the active cell, and selected cells carry `aria-selected`.
- The editor is labelled with the cell's address; a refusal is its accessible description and is announced in the status bar.
- Save marks carry visually hidden words ("Saving", "Not saved"), so the mark is never colour alone.
