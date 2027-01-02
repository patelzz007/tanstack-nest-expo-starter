# Editing cells in a DataTable

## Purpose

`editing()` lets a person change a cell where it is, without a form. The column names its editor. The feature checks
what was typed, shows the new value at once and sends it as a `cell.edit` command. If the server refuses the change
it is undone, and Undo and Redo step through the changes. This guide covers the domain, the editors, the keys, how it
looks, and what a consumer wires up.

The Spreadsheet has its own editing, over text with formulas ([SPREADSHEET.md](SPREADSHEET.md)). That is a different
model: `editing()` edits typed values, one cell at a time, through a command port.

## Scope

- **Covers:**
  - the edit lifecycle: open, draft, check, commit, cancel;
  - which cells edit (`meta.editable`) and the rules that check them (`meta.validate`, `meta.validateFor`);
  - one editor per kind of value, all from the kit;
  - optimistic writes with rollback; the 100-step history;
  - the keyboard and the pointer; mobile cards.
- **Does not cover:**
  - editing in the analytics view (grouping, totals and pivot draw their own body), which is not supported;
  - editing several cells at once (fill, paste), which is the Spreadsheet's;
  - one history shared by edits and other commands (row menus, bulk actions).

## Architecture

- **Domain, framework-free, in `@repo/ui-kit-logic` (`data-grid/editing/`):**
  - `cell-edit.ts`: the session (idle, editing, invalid) and its steps:
    - `startGridCellEdit`, `draftGridCellEdit`, `commitGridCellEdit`, `cancelGridCellEdit`;
    - a commit says what to do next: nothing, unchanged, or write.
  - `edit-input.ts`: reading what was typed in the viewer's number marks.
    - Numbers and percentages are exact decimals.
    - Money is in minor units, using the ISO 4217 exponent of each currency (big.js; no floating-point rounding).
    - A picked day is read in the viewer's time zone. An instant keeps its previous time of day.
  - `edit-problem.ts`: why a value is refused, as codes with the numbers they need. A zod schema's issues map onto the
    codes, so the packs can word them. A check the schema gave its own words (`.min(1, { error: "Enter a title" })`)
    says them instead, as a refinement does; an emptied cell is also read as empty text for them.
  - `cell-writes.ts`: the optimistic layer.
    - A write shows at once and stays pending until its answer comes.
    - An applied write stays shown until the rows catch up.
    - A rejection, a conflict (showing the server's value) or an unavailable server rolls the write back and keeps
      the reason on the cell.
  - `edit-history.ts`: undo and redo over applied edits, 100 steps by default.
    - An undo or redo is a new command.
    - If one is refused, the history goes back to where it was.
  - `edit-command.ts`: the `cell.edit` command (`rowId`, `columnId`, `value`, `previous`, `origin`).
  - `edit-keys.ts`: which key does what.
    - On a cell: Enter, F2 or a typed character opens the editor; Cmd+Z or Ctrl+Z undoes; Cmd+Shift+Z or Ctrl+Y
      redoes.
    - In an editor: Enter commits and moves down, Tab moves right, Escape cancels.
    - Keys are resolved with `resolveGridKey` and the platform port (Cmd on Apple platforms, Ctrl elsewhere).
- **Editors in `packages/ui` (`components/data-table-cells/editors/`).** `cellEditor(key, config)` names an editor the
  way `cellRenderer` names a renderer:

  | Key           | Control                                    | Value                                                 |
  | ------------- | ------------------------------------------ | ----------------------------------------------------- |
  | `text`        | `Input`                                    | a string (`maxLength`, `emptyAs`)                     |
  | `number`      | `Input`, decimal keyboard                  | a number (`integer`)                                  |
  | `money`       | `Input`                                    | minor units (`currency`, or `currencyFor(row)`)       |
  | `percent`     | `Input` with a "%" suffix                  | percent or ratio units (`input`)                      |
  | `date`        | `DatePicker`                               | a day (`dateOnly`) or an instant; `fromDate`/`toDate` |
  | `select`      | `DataTableChoice`                          | one option's value (`options`, `clearable`)           |
  | `multiSelect` | `Combobox` with chips                      | a list of values (`options`)                          |
  | `boolean`     | `Switch` or `Checkbox`, always in the cell | `true` or `false` (`control`)                         |
  | `custom`      | the column's own `render`                  | whatever its `draftOf` and `read` say                 |

  No editor is a browser-native control: there is no `<select>` and no native date input.

- **The feature in `packages/ui`:**
  - `internal/data-grid/features/editing/editing.tsx` wraps each column that has an editor and is not `readOnly`,
    including columns inside groups.
  - `components/data-table/editing/` holds the cell, the keys and clicks on the table, the controller that sends
    commands, the row's status, and the toolbar's Undo and Redo.
- **Adapters in `@repo/query`.** `createGridCommandAdapter` carries a `cell.edit` to the API (for example
  `gridChange(api.todos.update, …)`). An HTTP 409 is a conflict, and a refused field comes back as an issue on its
  column.

## How to use it

```tsx
import { DataTable, editing, keyboardNavigation, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { cellEditor } from "@repo/ui/components/data-table-cells/data-table-cells";
import { z } from "zod";

const columns: readonly DataTableColumnDef<Line>[] = [
  { accessorKey: "item", header: "Item", meta: { editor: cellEditor("text", { maxLength: 80 }) } },
  {
    accessorKey: "quantity",
    header: "Qty",
    meta: {
      align: "end",
      editor: cellEditor("number", { integer: true }),
      validate: { schema: z.number().int().min(1) },
      editable: (row) => row.original.status !== "shipped",
    },
  },
  {
    accessorKey: "limit",
    header: "Credit limit",
    meta: {
      editor: cellEditor("money", { currency: "MYR" }),
      // A rule that reads the rest of the row replaces `validate` for that row.
      validateFor: (row) => ({ schema: z.number().max(Number(row.value("requested"))) }),
    },
  },
];

// Through the server: every commit is a cell.edit command on the port.
<DataTable source={source} columns={columns} features={[keyboardNavigation(), editing({ port: lineEdits })]} />;

// Without a port: the consumer is told of each edit and saves it its own way.
<DataTable source={source} columns={columns} features={[keyboardNavigation(), editing({ onCellEdit: (edit) => save(edit) })]} />;
```

`editing(options)` takes:

- `port`: where the commands go. Without one, edits go to `onCellEdit` and count as applied unless it throws.
- `onCellEdit`: also told of each edit a port applied, so a consumer that mirrors rows can follow.
- `history`: `{ limit }`, or `false` for no Undo or Redo.
- `newCommandId`, `rowLabel`, and `labels`, which are put over the `dataGrid.editing` pack.

It needs `keyboardNavigation()`.

### Keys and pointer

- **Opening an editor:**
  - With the keyboard: Enter, F2, or typing a character on a focused cell. A picker does not open on a typed
    character.
  - With the pointer: a double-click, or one click on a cell that already had focus.
- **In the editor:**
  - Enter commits and moves down; Shift+Enter commits and moves up.
  - Tab commits and moves right (left in a right-to-left table); Shift+Tab moves the other way.
  - Escape cancels. Focus goes back to the cell, inside the grid's roving focus.
  - A text box also commits when focus leaves it for somewhere else on the page.
  - A picker (date, select) commits when something is picked, and cancels when it closes with no pick.
- **Switches:** a switch or checkbox writes as soon as it changes.
- **History:** Undo is Cmd+Z or Ctrl+Z. Redo is Cmd+Shift+Z, Ctrl+Y or Ctrl+Shift+Z. The Undo and Redo buttons in the
  toolbar name the step they will take.

### How it looks

- **The open editor** sits over the cell, inset, with the focus ring from the tokens. The row does not change size.
- **A refused draft** has the destructive ring and `aria-invalid`. Its reason is in a tooltip under the cell, and it
  is tied to the editor by `aria-describedby`.
- **While a save is on its way**, the value is muted, a dot pulses (it stays still under reduced motion), and the row
  is `aria-busy`.
- **When the answer comes**, the row flashes once, saved or refused, using the row motion's timing, and carries
  `data-edit-status`. A cell whose save did not stick keeps an icon, and its tooltip says why.
- **In mobile cards** each editable field has a visible "Edit …" button. The editor opens in the card's flow, with
  the reason below it and Save and Cancel buttons. This is the inline choice from rule 51: the person keeps the card's
  context, the touch targets are visible, and touch has no Escape. A side sheet would hide the card that is being
  changed.
- **Forced colours** keep an outline where the ring's shadow is dropped.

Every step is announced once in the grid's single live region, in the four `dataGrid` packs (en, ms, zh-Hans, ta).

### With other features

Editing works with sorting, filtering, pagination, virtualization, pinned columns and mobile cards:

- An edited cell keeps its place until the rows come back from the source.
- A pinned cell keeps its sticky position while its editor is open.

## How not to use it

- Do not mark a column editable when its value is worked out from others (a total, a status). Edit what it comes from.
- Do not check a value only on the server when a zod schema can refuse it in the cell.
- Do not use `editing()` for bulk changes. Use `bulkActions()`, which sends one command for the whole selection.
- Do not expect the analytics view to edit. Its body is not the plain table's.

## Examples

- `apps/admin/src/features/showcase/examples/data-table/data-table-34.tsx`: purchase order lines with one editor of
  each kind. The pretend server refuses a quantity, meets a conflict on one price, and the example shows Undo.
- Scenario 4 edits each SLO's own objective and window.
- Scenario 5 edits an application's decision, terms and credit limit, with a row-dependent rule.
- Scenario 8 picks a product's decision in its cell.

## Testing requirements

Tests live beside the code:

- `ui-kit-logic/src/data-grid/editing/__tests__/` covers the domain, with fast-check properties.
- `data-table-cells/editors/__tests__/` covers each editor.
- `data-table/editing/__tests__/` covers the keys, clicks, the port's outcomes, undo, cards, packs and server
  rendering.

The showcase tests drive the examples. Every touched file is covered 100 %.

## Known limitations

- Rescheduling a visit between two day cells (scenario 9) is a move, not an edit of one cell. It waits for the cell
  selection popover.
- The weights under one parent in scenario 14 only add up when several change together. It waits for a command that
  changes several cells at once.
- Edits and row-menu decisions keep separate Undos in scenarios 4, 5 and 8. Their toolbar buttons say "Undo edit" so
  that the two Undos are told apart.
