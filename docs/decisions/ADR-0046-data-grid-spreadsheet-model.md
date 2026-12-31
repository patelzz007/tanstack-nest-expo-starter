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

## Consequences

- **Good:** sorting never re-binds a formula.
- **Good:** undo is honest about what the server did.
- **Good:** `Spreadsheet` no longer reaches into `DataTable`'s internals.
- **Bad:** compensation needs the consumer's command port; a grid without one can only undo locally.
- **Bad:** each A1 address is derived from the current order, which costs a lookup per reference.

## Look at this again when

- A preset needs free cells that belong to no record: add the matrix mode.
- History needs to survive a reload: serialise it through the preferences store.
