# Transactions: commands, undo and server sync

## Purpose

Every change a person makes in a spreadsheet (an edit, a paste, a fill, a deleted row, a bulk action) must apply
completely or not at all, must be undoable when it can be, and must reach the server without losing what was typed
when the server says no. This guide covers the write side of the data grid (the C of CQRS) that does this, in
`packages/ui-kit-logic/src/data-grid/transactions/`.

## Scope

It covers (spec §5.7 "Transactions" and "Editing", owner answers 37 and 48):

- the **commands**: `SetCells`, `ClearCells`, `PasteCells`, `FillRange`, `InsertRows`, `DeleteRows`, `UpdateRows` and
  `ApplyBulkAction`, as data with Zod schemas and size limits;
- **atomic transactions** of commands, each handler producing the changes and the inverse;
- the **history**: undo and redo, a limit of 100 steps by default (configurable), and serialisation;
- the **document**: local or server sync, optimistic changes, pending, confirmed and rejected transactions, rollback
  that keeps the person's input, conflicts, retry, and the save marks of cells and rows;
- **fill** semantics: copy, numbers, dates and text patterns, with a formula port;
- the **edit session** of one cell: draft, commit, cancel, sync and async validation, save and failed save.

The clipboard, paste previews and copy are in [CLIPBOARD.md](CLIPBOARD.md); selection and keys in
[SPREADSHEET.md](SPREADSHEET.md). Formula evaluation is the formula engine's.

## Architecture

| File                  | What it holds                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------- |
| `record-model.ts`     | `GridRecordModel` (column ids, row ids in order, cell values) and its lazy-copy `GridModelDraft`         |
| `commands.ts`         | The `GridCommand` union, `GridTransaction`, their schemas and limits                                     |
| `command-handlers.ts` | `handleGridCommand`: one command against a draft → changes and inverse, or an error value                |
| `transaction.ts`      | `applyGridTransaction`: all the commands, or none                                                        |
| `history.ts`          | `GridHistory`: past and future steps, the limit, `serializeGridHistory` and `parseGridHistory`           |
| `grid-document.ts`    | `GridDocument`, `executeGridTransaction`, undo, redo, settle, retry, conflicts, `GridTransactionCommand` |
| `fill-series.ts`      | `fillGridLine`: what a fill writes along one row or column                                               |
| `edit-session.ts`     | `GridEditSession`: one cell's editor as a state machine                                                  |

The layering is hexagonal. The domain (model, commands, handlers, history, document) is pure and synchronous. The
server is Phase 1's write port, `GridCommandPort` (`ports/grid-ports.ts`), which the consumer implements. A
transaction travels as one command, and the answer is Phase 1's `GridCommandResult` (`types/grid-command.ts`):

```ts
interface GridTransactionCommand extends GridCommandBase<"grid-transaction"> {
  transaction: GridTransaction; // commandId is the transaction's id
}
// GridCommandPort<GridTransactionCommand>:
//   execute(command, { signal }): Promise<GridCommandResult>
type GridCommandResult =
  | { kind: "applied"; commandId: string }
  | { kind: "rejected"; commandId: string; reason: string; issues: GridCommandIssue[] }
  | { kind: "conflict"; commandId: string; conflicts: GridCommandIssue[]; cells: GridCommandConflictCell[] };
```

A conflict's `cells` carry the server's values; the document puts the person's value beside each one
(`GridConflict { rowId, columnId, local, server }`).

A command never returns the read model: it returns changes and an inverse, or an error value
(`unknown-row`, `unknown-column`, `duplicate-row`, `invalid-index`, `unconfirmed-bulk-action`, `invalid-fill`,
`too-large`). Nothing throws on bad input except duplicate ids when a model is built (owner answer 7).

### Transactions and inverses

`applyGridTransaction(model, transaction, context)` runs the commands in order on one draft. Each handler checks its
whole command before it writes, so a refused command leaves nothing half-done; a refused transaction returns the
original model. The inverse is a transaction of the handlers' inverses in reverse order: the cells' first-seen
values (unchanged cells left out), an `InsertRows` with the original indices for a delete, an `UpdateRows` for an
update. A transaction marked `irreversible` has no usable inverse, nor does a bulk action that reaches rows that are not
loaded (everything matching, for one).

### The history

`createGridHistory(limit)` keeps at most `limit` steps (100 by default, at most 10,000); the oldest go first. Undo
moves a step to the future, redo moves it back, and a new step clears the future. `serializeGridHistory` writes
version-1 JSON, and `parseGridHistory` validates it with the schemas and returns `null` for anything else, so a stored
history can never inject a command the schemas do not accept.

### The document and the server lifecycle

```
              execute               commit → applied              (folded into base)
 person ──▶ [ pending ] ────────▶ server ─────────────────▶ [ confirmed ]
                                        └─ rejected/conflict ─▶ rolled back; issue kept with the person's values
```

- A `local` document applies a transaction at once: `base` and `model` are the same.
- A `server` document shows `model` = `base` plus the pending transactions replayed in order, and returns the
  transaction to send as `commit`. `settleGridTransaction` records the answer: an applied prefix is folded into
  `base`; a rejected or conflicting transaction is removed, the rest replays over `base`, and the transaction, its
  changes and the server's reason stay in `issues`. A later transaction that no longer applies becomes a rejected issue too, with the reason
  `depends-on-refused`.
- **Rollback keeps the input.** The issue holds the transaction and its changes, so the view can show the typed
  values beside the error, and `retryGridIssue` sends them again (marking the new transaction `supersedes`).
  `acceptGridServerValues` keeps the server's values after a conflict; `dismissGridIssue` lets it go.
- **Undo of a confirmed change is a new transaction.** On a server document, undo sends the inverse as a new
  transaction with origin `undo` and `compensates` naming the original; redo sends the original again. Nothing is
  undone locally without the server. Undo and redo are refused while anything is pending (`reason: "pending"`), and an
  irreversible step refuses undo (`reason: "irreversible"`).
- `commitGridTransaction(port, transaction, { signal })` sends `gridTransactionCommand(transaction)` and turns a
  thrown or rejected promise into `gridRejected(transaction.id, "unreachable")`, so a network error is an issue like any other.
- `createGridSaveIndex(document)` gives each cell and row its mark: `saving`, `failed` or `conflict`.

### Fill

`fillGridLine(source, count, options)` gives the values a fill writes past the source, along one row or column:

| Source                         | Series mode                                                                        | Copy mode |
| ------------------------------ | ---------------------------------------------------------------------------------- | --------- |
| One number                     | Copied (Excel; Ctrl-drag counts)                                                   | Copied    |
| Numbers with a constant step   | The step continues, at the source's decimals                                       | Repeated  |
| Dates (epoch ms, `kind: date`) | Same day of month, constant months → months; else constant days; one date → ±1 day | Repeated  |
| Text ending in a number        | `Item 1`, `Item 2` → `Item 3`, keeping zero padding                                | Repeated  |
| A formula                      | Shifted by the consumer's `GridFormulaFiller`, copied without one                  | Repeated  |
| Anything else                  | Repeated                                                                           | Repeated  |

Filling up or left steps backwards. A fill needs the source and target to share their columns (down, up) or rows
(left, right).

### The edit session

`beginGridEdit` → `updateGridEditDraft` → `commitGridEdit(session, check, transactionId)`:

| Check says      | Session becomes             | Effect                                                |
| --------------- | --------------------------- | ----------------------------------------------------- |
| Draft unchanged | `idle`                      | `unchanged` (nothing to save)                         |
| `invalid`       | `invalid`, with the message | none; typing clears it                                |
| `async`         | `validating`                | `validate`: ask the server; stale answers are ignored |
| `valid`         | `saving`                    | `save`: run a `SetCells` transaction                  |

`settleGridEdit` closes a saved edit and keeps a failed one open as `failed`, draft and all. `cancelGridEdit` is the
only way a draft is discarded, and it reports what it discarded.

## How to use it

```ts
import {
  createGridDocument,
  createGridRecordModel,
  executeGridTransaction,
  settleGridTransaction,
  commitGridTransaction,
} from "@repo/ui-kit-logic";

let document = createGridDocument(createGridRecordModel(columnIds, rows), { mode: "server", historyLimit: 100 });

const result = executeGridTransaction(
  document,
  { id: crypto.randomUUID(), origin: "edit", commands: [{ type: "set-cells", cells: [{ rowId, columnId: "qty", value: 4 }] }] },
  {},
);
if (result.ok) {
  document = result.document; // the view shows document.model at once
  if (result.commit !== null) {
    const answer = await commitGridTransaction(port, result.commit, { signal });
    document = settleGridTransaction(document, result.commit.id, answer, {});
  }
} else {
  // result.reason: "refused" (with error and commandIndex), "pending", "irreversible", "nothing-to-undo"…
}
```

The consumer's adapter implements `GridCommandPort<GridTransactionCommand>` over its API (for example a `@repo/query`
mutation) and maps the server's validation errors to `gridRejected` with `issues`, and its version checks to
`gridConflict` with the server's `cells`.

## How not to use it

- Do not mutate a `GridRecordModel`; build a transaction.
- Do not undo a confirmed server change by restoring the old values locally: call `undoGridDocument`, which sends a
  compensation, or mark the step `irreversible`.
- Do not drop an issue on rejection: the person's values live there until they retry, keep theirs or dismiss it.
- Do not run an `ApplyBulkAction` on everything matching without the confirmation from `planBulkAction`.
- Do not store a history and read it back without `parseGridHistory`.

## Dependencies

`zod` for the command, transaction and history schemas; `selection/selection-scope.ts` for the bulk target and its
confirmation; `list/` helpers. No React, DOM, network or clock: ids and the server come from the caller.

## Examples

- `transactions/__tests__/grid-document.test.ts`: optimistic edits, rejection with the input kept, conflict and
  "keep theirs", retry, compensating undo and redo, the save index.
- `__tests__/spreadsheet-interactions.test.ts`: edits committed to a server, undone and redone with each platform's
  keys, and a rejection retried.

## Testing requirements

- Unit tests per handler, including each refusal and the inverse of each command; 100% on all four coverage measures.
- fast-check properties (`history.property.test.ts`): the model equals a replay of the history's transactions; undo
  then redo restores the state; the history never exceeds its limit.
- A transaction that fails part-way leaves the model unchanged.

## Known limitations

- Cell values are `string | number | boolean | null` (dates as epoch ms numbers); rich values are not modelled yet.
- Undo and redo wait for every pending transaction; there is no per-cell rebasing of concurrent undo.
- A bulk action on everything matching changes only the loaded rows locally; the server applies it to the rest.
- The history keeps whole transactions, not diffs of very large pastes; a command is bounded at 250,000 cells, and a
  transaction at 1,000 commands.

## Red flags and anti-patterns

- `model.records.set(…)` outside a draft.
- A port adapter that throws to report validation errors instead of returning `rejected`.
- An undo button enabled while `document.pending` is not empty.
- A command that carries the rows to show after it, instead of changes.
