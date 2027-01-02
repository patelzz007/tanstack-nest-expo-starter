# ADR-0046: The spreadsheet model and its transactions

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phases 6 and 7
- **Decided by:** Owner (answer 31: typed records with A1 addressing, a matrix mode only if a preset needs one; answer
  32: several sheets in the first release; answer 48: a history of 100 transactions, configurable; answer 50: TSV and
  plain text paste only; answer 51: Excel-style keys, Cmd on macOS and Ctrl elsewhere; answer 37: conflicts are
  reported). Spec (§5.7 history and its critical rule). Agent: references bound to ids, transactions as commands, and
  the compensation rule's shape; the owner did not choose those separately.
- **Related:** [ADR-0033](ADR-0033-data-grid-state.md), [ADR-0034](ADR-0034-data-grid-ports.md),
  [ADR-0043](ADR-0043-data-grid-csv.md), [ADR-0047](ADR-0047-data-grid-formula-engine.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [architecture](../initiatives/data-grid/DATA-GRID-ARCHITECTURE.md) §7; the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md), findings 11 and 12 and defects D8, D12 and D15

## Context

Formula references follow the place on screen (`packages/ui/src/internal/spreadsheet/props.ts:126`,
`packages/ui/src/internal/spreadsheet/formulas.tsx:47-49`), so sorting re-binds every formula. `Spreadsheet` has no
undo, and it reaches into `DataTable`'s internals (`packages/ui/src/components/spreadsheet.tsx:20` imports
`prepareColumn`). `DataTable`'s history holds single-cell steps, 100 of them
(`packages/ui-kit-logic/src/table/edit-history.ts:20`).

The ReUI copy accepts Cmd and Ctrl on every platform
(`packages/ui/src/components/data-grid/data-grid-cell-selection.tsx:1447`). Paste reads plain text only
(`packages/ui/src/internal/spreadsheet/cell-selection-clipboard-events.ts:51`), as answer 50 asks, but its size has no
bound (`packages/ui-kit-logic/src/spreadsheet/table-engine-clipboard.ts:26`).

The spec's critical rule: undoing a local change must not pretend that a change on the server was reversed.

## Options

| Option                                                                       | For                                            | Against                                                           |
| ---------------------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------- |
| A free cell matrix                                                           | What spreadsheets do                           | Loses the records' types and validation                           |
| **Typed records with A1 addressing; references bound to row and column ids** | Sorting is safe; the records keep their schema | The A1 text must be derived from the current order                |
| Undo by reverting local state                                                | Simple                                         | Lies about the server, against the spec's rule                    |
| **Undo by command: a compensating change for what the server accepted**      | Honest about the server                        | Needs the consumer's command port; without it, undo is local only |

## Decision

**Cells are typed record fields, addressed in A1 for people.** Inside, a reference binds to a row id and a column id,
and the A1 text is derived from the current order. A matrix mode is added only if a preset needs one. `sheets()` holds
several sheets, and a reference may name a sheet.

**Every edit, paste, fill and import is one transaction** of cell changes, applied atomically. A transaction is a
`GridCommand` ([ADR-0034](ADR-0034-data-grid-ports.md)), sent through the `GridCommandPort`; its result is `applied`,
`rejected` or `conflict`.

- **History keeps 100 transactions** by default, configurable.
- **Undoing a change the server accepted sends a compensating command**, and the grid labels it as one. Without a
  command port, undo is local only, and the UI says so.
- **A server rejection never silently discards the person's change.** The grid keeps it, marks it, and lets them fix or
  drop it. A conflict is reported, and the consumer chooses.

**Selection and keys:** cell and range selection, row and column selection from headers, and the all-matching row
scope work by id, across virtual rows. One platform check picks Cmd on macOS and Ctrl elsewhere. The key map is
documented in a table.

**Paste** reads TSV and plain text only, never HTML, through the shared scanner
([ADR-0043](ADR-0043-data-grid-csv.md)), with a size bound.

The spreadsheet work builds selection, the keyboard map, and the transactions and history in
`packages/ui-kit-logic/src/data-grid/{selection,keyboard,transactions}/`. Phase 1 defines only the types it plugs into:
`GridRowSelection`, `GridCommand` and `GridCommandResult`.

## As built (sheet track, 2027-01-01)

**The write side.**

- Every change is a typed command, inside a `GridTransaction { id, origin, commands, irreversible?, compensates?,
  supersedes? }`. The commands are set, clear, paste, fill, insert, delete, update and apply-bulk-action. Zod schemas
  with size bounds validate them.
- Handlers check the whole command before writing to a lazy copy. They return the changes and an inverse, or an error
  value. `applyGridTransaction` applies all of it or none.
- **History** keeps 100 transactions by default, configurable up to 10,000. It is serialised as versioned JSON and
  checked again when parsed.
- **A `GridDocument`** is the settled `base`, plus the `pending` transactions replayed in order, which give the model
  that is shown.
  - A transaction is sent as a `GridTransactionCommand` through Phase 1's `GridCommandPort`, by
    `commitGridTransaction(port, transaction, { signal })`.
  - The port answers with Phase 1's `GridCommandResult`: `gridApplied`, `gridRejected`, or `gridConflict` with the
    server's values (`cells`).
  - A throw becomes `rejected: "unreachable"`.
  - An applied prefix folds into `base`. A refused transaction is removed and the rest replayed around it. It becomes
    an issue that keeps the person's values, which they can retry with `supersedes`, keep or dismiss.
- **Undo on a server document** of a confirmed change is a new compensating transaction (`origin: "undo"`). An
  irreversible step cannot be undone, and undo and redo wait while anything is pending.

**Selection and keys.**

- **A `GridSelectionLayout`** holds every row and column id in display order, and the pinned counts.
  - A cell is `{ rowId, columnId, rowIndex, columnIndex }`.
  - A range is `cells`, `rows`, `columns` or `all`, with an anchor and a focus.
  - A selection is a non-empty tuple of at most 64 ranges, plus the active cell.
  - `reconcileGridSelection` follows ids after a layout change.
  - Duplicate ids throw through Phase 1's checks.
- **Row selection** is the `SelectionScope`. Phase 1's `GridRowSelection` is the same type.
  - It is either `explicit { queryKey, ids }` or `all-matching { queryKey, excluded, total }`, and a new `queryKey`
    resets it.
  - `planBulkAction` returns a target with a `{ queryKey, count }` confirmation, which `apply-bulk-action` requires.
- **Keys are data** (`GRID_KEY_BINDINGS`), read through a platform port: Cmd on macOS and Ctrl elsewhere, and Alt is
  never a shortcut. The table in the docs is generated from it, and a test catches drift.

**Open:**

- `queryKey` is a string until the query track's `gridQueryKey` lands.
- A server-paged grid that lacks the full id list can select only within the rows it knows.

## As built (spreadsheet track, 2027-01-01)

- **The workbook is the aggregate.** `SpreadsheetWorkbook` (`ui-kit-logic/src/data-grid/workbook/workbook.ts`) owns
  the sheet documents and the formula engine, and keeps them in step: one consistency boundary for several sheets,
  formulas across them, undo per sheet and server sync.
  - Commands and queries are separate. The commands are execute, undo, redo, settle, retry, keep theirs, dismiss, the
    sheet and name commands, and formats.
  - A version number feeds React's `useSyncExternalStore`, so the view never changes a document itself.
  - Tests run without a browser.
  - Its sheet types are `SpreadsheetSheet` and `SpreadsheetSheetInput`.
- **The controller is the application layer.** `useSpreadsheetController` (`packages/ui`) turns view intents into
  workbook commands, and talks to the ports: the clipboard, the id generator, `GridCommandPort`, the validator and the
  platform. The keyboard and pointer adapters only translate DOM events, so the grid component is a renderer and
  ui-kit-logic stays free of the DOM. The browser adapters are `GridPlatformPort`, `GridClipboard` (plain text only)
  and `GridIdGenerator` (`crypto.randomUUID`).
- **A server's failures are document issues.** A rejected or conflicting transaction rolls back and is listed with
  its recovery actions (retry, keep theirs, dismiss), instead of leaving an editor open. Undo waits for pending saves,
  and refuses a change the server cannot reverse.
- Columns, features and sheets are read once, at mount; remounting with `key` changes them. Rows keep the records'
  order: the spreadsheet does not sort, insert or delete rows.

## Consequences

- **Good:** sorting never re-binds a formula.
- **Good:** undo is honest about what the server did.
- **Good:** `Spreadsheet` no longer reaches into `DataTable`'s internals.
- **Bad:** compensation needs the consumer's command port; a grid without one can only undo locally.
- **Bad:** each A1 address is derived from the current order, which costs a lookup per reference.

## Look at this again when

- A preset needs free cells that belong to no record: add the matrix mode.
- History needs to survive a reload: serialise it through the preferences store.
