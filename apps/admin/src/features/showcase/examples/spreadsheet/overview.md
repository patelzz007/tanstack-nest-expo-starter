## When to use

- A grid of cells people fill in directly: a budget, a price list, a schedule, a bulk import they check before saving
- Data people move to and from Excel or Google Sheets with copy and paste
- Sheets that calculate as people type, with formulas and A1 addresses
- Many small edits in one sitting, saved as they land or together

## When not to use

- A list of records with a toolbar, filters, a pager and actions: use [Data Table](/components/data-table)
- A short static list: use [Table](/components/table)
- One or two editable fields: use a form

## Notes

- Every spreadsheet needs a `source` (its rows come from the server), `columns` and `getRowId`. A column is editable unless it is `readOnly`
- The sheet keeps its own document and applies every change itself; `onTransaction` tells the page what changed, with the sheet's document after it
- Give the sheet a `commandPort` to save: each change is marked "Saving" until the server answers, and a refusal is rolled back with Try again
- `columns`, `features` and `sheets` are read once, when the sheet mounts: keep them as module constants

## Spreadsheet: a grid of cells

`Spreadsheet` is the kit's component for cell work. It shares its engine with [Data Table](/components/data-table), and adds ranges, the clipboard, a fill handle, an in-place editor, undo and redo, formulas and sheets.

### What is Spreadsheet?

A grid where the unit is the cell, not the row. Readers move with the arrow keys, select blocks by dragging or with Shift, and edit by typing. The rules of every change live in a framework-free workbook, so a change is one transaction, undone in one step.

### Why use Spreadsheet?

People already know how a spreadsheet works. Giving them the same keys and the same clipboard makes bulk entry fast, and the transactions keep the page in charge of saving.

### Spreadsheet features

- **Selection.** `rangeSelection()`: one cell, a block, several blocks, whole rows and columns.
- **Clipboard.** `clipboard()`: copy, cut and paste as tab-separated text, to and from other spreadsheets, with a preview of pastes that fail or are large.
- **Editing.** `editing()`: type, Enter, F2 or double-click; Enter commits and moves down.
- **Undo.** `history()`: undo and redo per sheet, 100 steps by default.
- **Fill handle.** `fillHandle()`: repeat cells or continue a series down or across.
- **Formulas.** `formulas()`: cells that start with `=` in a `formulas` column, with the formula bar.
- **Formats.** A column's `format`, and `formatting()` for the format menu and conditional rules.
- **Validation.** `validation({ validator })`: your rules, with the refusal shown in the editor.
- **Sheets.** `sheets()`: add, rename and remove sheets; formulas read across them.

## Integrating with other components

Put a Save [Button](/components/button) beside a sheet whose `commandPort` waits for it. Report a failed save with a [Toast](/components/toast). For a list people filter and page, with a few cells edited in place, use [Data Table](/components/data-table) instead.

## Frequently asked questions

### Spreadsheet or Data Table?

`Spreadsheet` when people work on cells: select blocks, paste, fill, calculate. [Data Table](/components/data-table) when people work on records: search, filter, page, run actions.

### How do I validate a cell?

A column's `type` refuses what it cannot hold ("Quantity needs a number."). For your own rules, add `validation({ validator })` and answer `{ ok: false, message }`: the editor stays open and says why.

### Can a column be read-only?

Yes: `readOnly: true`. It still copies, and an edit or a paste over it is refused.

### Is it accessible?

It is an ARIA grid with one tab stop: the active cell is named with `aria-activedescendant`, selected cells are marked selected, and every result and refusal is announced in the status bar.
