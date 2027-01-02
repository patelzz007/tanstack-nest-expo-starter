# ADR-0047: The formula engine is ours, extended

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 8
- **Decided by:** Owner (answer 43: extend our own parser and evaluator; no HyperFormula, which is GPL v3 without a
  commercial licence). Spec (§5.7 formula engine, §10 bounds). Agent: the dependency graph, the bounds and the function
  registry; the owner did not choose those separately.
- **Related:** [ADR-0040](ADR-0040-data-grid-decimal-and-money.md), [ADR-0041](ADR-0041-data-grid-exceljs.md),
  [ADR-0046](ADR-0046-data-grid-spreadsheet-model.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md), finding 11 and defects D8, D9 and D10

## Context

`packages/ui-kit-logic/src/spreadsheet/formula-parser.ts` and `formula-evaluator.ts` parse and evaluate arithmetic,
references, ranges and 12 functions, with `$` references, fill shifting
(`packages/ui-kit-logic/src/spreadsheet/formula-parser.ts:345-391`) and cycle detection
(`packages/ui-kit-logic/src/spreadsheet/formula-evaluator.ts:399-409`). They are strict-typed and tested.

They have no dependency graph, no named ranges and no bounds. Parse depth, reference-chain depth and range size are
unlimited (`formula-parser.ts:172-180,254-261`, `formula-evaluator.ts:401-421`,
`packages/ui-kit-logic/src/spreadsheet/address.ts:86-94`), so `=SUM(A1:ZZZ1000000)` would allocate every cell. SUM and
AVERAGE are float sums (`formula-evaluator.ts:281-290`).

## Options

| Option          | For                                        | Against                                    |
| --------------- | ------------------------------------------ | ------------------------------------------ |
| HyperFormula    | Hundreds of functions                      | GPL v3 without a commercial licence; large |
| **Extend ours** | We own it; already strict-typed and tested | The function list grows by hand            |

## Decision

**The parser and evaluator move to `packages/ui-kit-logic/src/data-grid/formulas/` and grow:**

- references bound to row and column ids ([ADR-0046](ADR-0046-data-grid-spreadsheet-model.md));
- a dependency graph with incremental recalculation and caching; cycle detection and error values are kept;
- named ranges and sheet references;
- big.js in the numeric aggregates ([ADR-0040](ADR-0040-data-grid-decimal-and-money.md));
- bounds on parse depth, reference depth, range size and evaluation steps, checked before the work is done.

Functions stay in a registry record, so a function is added without touching the component. There is no `eval` and no
`Function`. An imported formula stays text until the formula feature evaluates it with this engine
([ADR-0041](ADR-0041-data-grid-exceljs.md)).

## As built (formulas track, 2027-01-01)

- **References are bound to identities.** When a formula is entered, each A1 reference is bound to
  `{ sheetId, rowId, columnId }`, its `$` pins, and whether it named its sheet.
  - The editor's text is printed from the current order.
  - Sorting, moving and inserting are `set-row-order` and `set-column-order` commands, which never re-bind a reference.
  - A range covers the rows and columns between its two corner ids in the current order.
  - A deleted row, column or sheet gives `#REF!`, and undo restores it.
- **CQRS inside the aggregate.** `FormulaEngine.execute(command)` handles typed commands:
  - `set-cell-inputs`, and the row and column orders;
  - adding, renaming and removing a sheet;
  - defining and removing a name.

  Each command applies atomically. It returns the changed cells and the inverse commands, or a rejection, and never
  the values. Values are read through queries.

- **Recalculation:**
  - An edit recalculates its dependents, found through a reference index and a range index for each sheet.
  - The order comes from an iterative Tarjan SCC.
  - A cycle, or a cell that refers to itself, gives `#CYCLE!`, a code of ours that propagates to its dependents.
  - A layout change recalculates every formula.
- **Numbers are doubles.** `+ - * /`, `%`, SUM, AVERAGE and ROUND are exact in decimal. They work through
  `GridDecimal`, the package's one big.js wrapper ([ADR-0040](ADR-0040-data-grid-decimal-and-money.md)), on each
  operand's shortest decimal text. An overflow is `#NUM!`, and the display shows 15 significant digits.
- **Bounds:** formulas of up to 8,192 characters, parse depth 64, 100,000 cells in a range, 1,000,000 evaluation steps,
  and a grid of 1,048,576 × 16,384. Errors are values.
- **Configuration errors:** only duplicate ids throw (Phase 0 answer 7). Everything else is in `engine.warnings`,
  which a caller passes on to its `GridWarnings` port.
- **Literal versus formula:** only `{ kind: "formula" }` inputs are evaluated. Record and import text stays text unless
  its column is marked `formulas: true`.

Known differences from Excel:

- A formula naming a row that does not exist yet stays `#REF!` until it is entered again.
- Deleting a range's corner row makes the range `#REF!`, where Excel shrinks the range.

## Consequences

- **Good:** a hostile or careless formula is refused before it costs anything.
- **Good:** an edit recalculates only what depends on it.
- **Bad:** far fewer functions than Excel; each one is added with its tests.

## Look at this again when

- A preset needs a family of functions we do not have, such as dates or lookups: add them one by one.
- Recalculation at the benchmark sizes is too slow.
