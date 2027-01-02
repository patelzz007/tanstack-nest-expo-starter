# Clipboard: copy, cut and paste previews

## Purpose

People move data between the grid, Excel and Google Sheets with copy and paste. A paste can write thousands of cells,
some of which a column will refuse, so the grid must say what a paste will do before it does it, and must never drop a
refused cell silently. This guide covers that domain, in `packages/ui-kit-logic/src/data-grid/transactions/clipboard.ts`.

## Scope

It covers (spec §5.7 "Clipboard", owner answer 50):

- **copy**: the active range's cells as a text grid, one string per cell;
- **cut**: copy, then a `ClearCells` command;
- **paste**: a parsed text grid into a target range, with tiling, clipping and per-cell validation through a consumer
  validator port, as a **preview** of what will change and which cells fail;
- the `PasteCells` command a preview makes, with a policy for failures.

It does not cover:

- reading or writing the system clipboard: the web's adapter in `packages/ui` does that with the Clipboard API and the
  `copy`/`paste` events;
- turning clipboard text into rows of fields and back: `parseTsvClipboard` and `writeTsvClipboard` in
  `data-grid/csv/` do that (see [CSV.md](CSV.md));
- clipboard HTML: a paste reads TSV and plain text only (answer 50).

## Architecture

```
system clipboard ──(adapter: Clipboard API)──▶ text ──(parseTsvClipboard)──▶ string[][]
   string[][] + target + validator ──(previewGridPaste)──▶ preview ──(gridPasteCommand)──▶ PasteCells
   PasteCells ──(executeGridTransaction, origin "paste")──▶ document
```

| Function                    | Gives                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| `copyGridSelection`         | `{ ok: true, grid, block }`, or `{ ok: false, reason: "multiple-ranges" }`                 |
| `gridClearCommand(block)`   | The `ClearCells` command of a block (Delete, Backspace, and the second half of a cut)      |
| `gridPasteTarget`           | The bounds of the active range: where a paste goes                                         |
| `previewGridPaste(input)`   | A `GridPastePreview`: changes, failures, unchanged count, bounds, clipped rows and columns |
| `gridPasteCommand(preview)` | The `PasteCells` command, or `null` when nothing would be written                          |

The validator is a port the consumer implements per column; without one, text is pasted as text and empty text
clears the cell:

```ts
interface GridCellValidator {
  parse(input: {
    rowId: string;
    columnId: string;
    text: string;
  }): { ok: true; value: GridCellValue } | { ok: false; reason: "readonly" | "invalid"; message: string };
}
```

### Paste rules

- **Into one cell**: the whole block is written from that cell down and right.
- **Into a larger range**: the block is repeated over the range (a 1×2 block over a 2×3 range gives `x y x` on each
  row). A block larger than the range keeps its own size.
- **Ragged rows** are padded with empty fields to the widest row.
- **Past the edge**: rows and columns that would fall outside the grid are clipped, and `clipped` counts them so the
  view can say "3 rows didn't fit".
- **Validation**: every covered cell goes through the validator. A refusal becomes a failure with its row, column,
  text, reason and message; a cell that already holds the value is counted in `unchanged`, not listed as a change.
- **Limits**: an empty clipboard is `{ ok: false, reason: "empty" }`; a block, or the covered region, over
  `GRID_MAX_PASTE_CELLS` (100,000) cells is `{ ok: false, reason: "too-large" }` before any cell is validated.

`gridPasteCommand(preview, "valid-cells")` (the default) writes the valid changes and leaves the failures for the view
to show; `"all-or-nothing"` writes nothing when any cell failed.

### Copy rules

Copy reads the one selected range in display order, through a `text(rowId, columnId)` function the view gives (the
column's formatted text, or its raw value for a round trip). Several ranges are refused, as Excel refuses them.

## How to use it

```ts
import {
  copyGridSelection,
  gridPasteCommand,
  gridPasteTarget,
  parseTsvClipboard,
  previewGridPaste,
  writeTsvClipboard,
} from "@repo/ui-kit-logic";

// Copy
const copied = copyGridSelection(selection, layout, (rowId, columnId) => columns.text(rowId, columnId));
if (copied.ok) await clipboard.writeText(writeTsvClipboard(copied.grid));

// Paste
const { cells: grid } = parseTsvClipboard(await clipboard.readText()); // padded to a rectangle, bounded
const preview = previewGridPaste({ grid, layout, target: gridPasteTarget(selection, layout), value: model.value, validator });
if (preview.ok && preview.failures.length > 0) showPasteReport(preview); // which cells failed and why
const command = gridPasteCommand(preview);
if (command !== null) executeGridTransaction(document, { id, origin: "paste", commands: [command] }, context);
```

`parseTsvClipboard` and `writeTsvClipboard` belong to the CSV engine; their options (limits, the formula guard) are in
[CSV.md](CSV.md).

## How not to use it

- Do not write pasted text straight into cells: always go through a preview and the column's validator.
- Do not skip failed cells silently; show `preview.failures`.
- Do not read `text/html` from the clipboard.
- Do not paste one cell at a time as separate transactions: a paste is one transaction, undone in one step.

## Dependencies

`spreadsheet/table-engine-clipboard.ts` for tiling; `selection/` for the target and the copied block; the commands of
`transactions/`. No DOM or Clipboard API.

## Examples

- `transactions/__tests__/clipboard.test.ts`: tiling, clipping, ragged rows, read-only and invalid cells, the limits.
- `__tests__/spreadsheet-interactions.test.ts`: copy and paste with each platform's keys, and a paste of invalid data.

## Testing requirements

- Unit tests for every paste rule and both policies; 100% on all four coverage measures.
- The interaction scenario for invalid paste data (spec §11.3, item 14).

## Known limitations

- Pasting into several ranges at once is not supported; the active range is the target.
- A paste never inserts rows: what falls past the last row is clipped.
- Copied values are whatever `text` returns; there is no rich (HTML) copy for other apps.

## Red flags and anti-patterns

- A paste handler that calls `setCells` in a loop.
- A failure list that is computed and never shown.
- A paste of an unbounded clipboard straight into the validator.
