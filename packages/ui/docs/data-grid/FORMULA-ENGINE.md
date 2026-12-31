# Formula engine

## Purpose

The spreadsheet's formulas: reading `=SUM(A1:A3)*Rate`, working it out, and keeping every formula right while people
edit, sort, insert and delete. It replaces `packages/ui-kit-logic/src/spreadsheet/formula-*`, whose references followed
screen position (a sort re-bound every formula) and which had no bounds (audit D8, D9).

## Scope

In scope:

- the formula grammar, with sheet-qualified references and named ranges;
- the evaluator, and a registry of fourteen functions;
- error values;
- the cell model, keyed by row and column ids;
- the dependency graph, with incremental recalculation and cycle detection;
- copy and fill;
- the bounds;
- the decimal number model.

Out of scope here:

- the formula bar, the cell editor and the `formulas()` feature, which live in `packages/ui` (Phases 6 and 7);
- display formats such as currency and dates (Phase 9);
- undo history, which wraps this engine's commands (Phase 7).

## Architecture

The engine is a framework-free domain module in `packages/ui-kit-logic/src/data-grid/formulas/`. It needs no ports: it does
no I/O, and the caller hands it everything.

| File           | What it holds                                                                                         |
| -------------- | ----------------------------------------------------------------------------------------------------- |
| `errors.ts`    | The error codes and their reasons                                                                     |
| `values.ts`    | `FormulaValue` (number, text, boolean, error, empty), coercion, display                               |
| `decimal.ts`   | The number model's exact arithmetic, over `GridDecimal` (internal)                                    |
| `limits.ts`    | `FormulaLimits` and their defaults                                                                    |
| `a1.ts`        | Column letters, A1 positions, sheet-name quoting and validity                                         |
| `syntax.ts`    | The syntax tree, generic over what a reference is; `mapFormulaReferences`, `collectFormulaReferences` |
| `tokenizer.ts` | The tokens (internal)                                                                                 |
| `parser.ts`    | `parseFormula`: text to a tree, or a failure reason                                                   |
| `printer.ts`   | `printA1Formula`, `printFormulaExpression`: a tree back to text                                       |
| `fill.ts`      | `offsetFormulaText`, `offsetFormulaExpression`: copy and fill semantics                               |
| `functions.ts` | `FormulaFunction`, the registry, the fourteen functions                                               |
| `evaluator.ts` | `evaluateFormula`, against a context that reads references, ranges and names                          |
| `graph.ts`     | `orderFormulaEvaluation`: the evaluation order and its cycles (Tarjan, iterative)                     |
| `input.ts`     | `FormulaCellInput`, `readFormulaCellInput`: literal versus formula                                    |
| `commands.ts`  | The commands, their results and rejections                                                            |
| `engine.ts`    | `FormulaEngine`, the aggregate root                                                                   |
| `records.ts`   | `formulaSheetFromRecords`: typed records as a sheet and its cell inputs                               |

```text
text ──parseFormula──▶ tree of A1Reference ──bind (engine)──▶ tree of BoundCellReference (sheet, row and column ids)
                                                                   │                  │
                                    evaluateFormula ◀── context ───┘                  └── print with the current order ──▶ "=A2*10"
```

The engine follows CQRS:

- **Commands** are typed objects handled by `engine.execute(command)`:
  - `set-cell-inputs` (made with `setFormulaCellInput` or `setFormulaCellInputs`);
  - `set-row-order` and `set-column-order`;
  - `add-sheet`, `rename-sheet` and `remove-sheet`;
  - `define-name` and `remove-name`.

  Each applies atomically and returns `{ ok: true, changedCells, undo }` or `{ ok: false, rejection }`. `undo` holds the
  commands that reverse it, so history and transactions can wrap the engine. A command never returns values.

- **Queries** read the state:
  - `valueOf`, `displayTextOf`, `inputOf` and `editTextOf`;
  - `addressOf` and `cellAt`;
  - `copiedInput`;
  - `sheetList` and `nameList`;
  - `version`.

## Responsibilities

- **Stable identity (answer 31).**
  - A cell is `{ sheetId, rowId, columnId }`.
  - When a formula is entered, each A1 reference is bound to the row and column ids now at that position.
  - The editor's text is written from the current order, so after a sort `=A1*10` may read `=A5*10`: it still means the
    same cell.
  - A sort, a move or an insert is `set-row-order` with the new order, and never re-binds a formula.
- **Ranges** cover the cells between their two corner rows and columns in the current order. A row moved between the
  corners joins the range, as in Excel.
- **Deletion.**
  - A deleted row, column or sheet makes its references `#REF!`, and the editor shows `#REF!`.
  - The command's `undo` restores the order and the deleted cells, and the references work again.
- **Several sheets (answer 32).**
  - References may be written `Sheet2!A1` or `'My Sheet'!A1:B2`, and sheet names match in any case.
  - A reference is bound to the sheet's id, so a rename keeps every formula working, and the editor shows the new name.
- **Named ranges.**
  - `define-name` takes a name and an A1 reference read on a sheet, such as `$B$2:$B$9` or `Rates!A1`.
  - A name's target is bound by id like any reference. It is workbook-scoped and matches in any case.
  - Redefining or removing a name recalculates its users, and an undefined name gives `#NAME?`.
- **Recalculation.**
  - An edit recalculates only the formulas that read the edited cells, directly or through a range, and then their
    dependents, in dependency order.
  - A layout change (row, column or sheet order) recalculates every formula.
  - Parsed texts are cached (`parseCacheSize`, 2,048 by default), and values are cached per cell.
- **Cycles.**
  - Cells that depend on each other, or a cell that reads itself, give `#CYCLE!`, and so does every cell that reads them.
  - The dependency is static: `=IF(FALSE, A1, 1)` in A1 is a cycle.
- **Literal versus formula.**
  - Only an input marked `{ kind: "formula" }` is evaluated. Text from an import or a record stays text even when it
    starts with `=`.
  - In the editor, a leading `'` forces text (`readFormulaCellInput`).
- **Typed records (answer 31).**
  - `formulaSheetFromRecords` lays records out as a sheet: one row per record, keyed by its id, and one column per
    field reader.
  - A field's text becomes a formula only in a column marked `formulas: true`.
- **Errors are values.**
  - Nothing throws on what a person typed: every failure is an error value, and errors propagate (the left operand's
    first).
  - Construction throws `FormulaEngineConfigurationError` only for duplicate sheet, row or column ids. Everything else
    it skips is listed in `engine.warnings`.

### Error values

| Code      | When                                                                                                              |
| --------- | ----------------------------------------------------------------------------------------------------------------- |
| `#DIV/0!` | Division by zero, `0^-1`, or the average of nothing                                                               |
| `#REF!`   | A reference to a row, column or sheet that does not exist, or one shifted off the grid by a fill                  |
| `#NAME?`  | An unknown function or named range                                                                                |
| `#VALUE!` | The wrong kind of value (text in arithmetic), a range where one value is needed, or the wrong number of arguments |
| `#NUM!`   | A number that does not fit a double, `0^0`, a range past `maxRangeCells`, or a formula past `maxEvaluationSteps`  |
| `#CYCLE!` | A circular reference. This is not an Excel code: Excel warns and shows 0, which hides the mistake                 |
| `#ERROR!` | Text the grammar does not accept, or a formula longer or deeper than the limits allow                             |

Every error value also has a `reason`, such as `"step-limit"` or `"unknown-sheet"`, for a tooltip.

### The grammar

From the loosest binding to the tightest, as in Excel:

1. comparisons: `= <> < <= > >=`;
2. `&`, which joins text;
3. `+ -`;
4. `* /`;
5. `^`, which groups to the right;
6. a sign, which binds tighter than `^`, so `-2^2` is 4;
7. `%`, so `50%` is 0.5.

The operands are numbers, `"text"` (with `""` for a quote), `TRUE` and `FALSE`, error literals, references (`B2`, `$B$2`,
`B$2`, `$B2`), ranges, sheet-qualified references, names, brackets and calls. A reference past the grid, such as `XFE1`,
is read as a name, as Excel reads it.

### The number model

Values are IEEE doubles, as in every spreadsheet. `+ - * /`, `%`, SUM, AVERAGE and ROUND convert each operand to
an exact `GridDecimal` through its shortest decimal text and work in exact decimal, so `0.1+0.2` is 0.3,
`=SUM(0.1,0.2)=0.3` is TRUE, and `ROUND(1.005,2)` is 1.01. A result that does not fit a double is `#NUM!`. `^`, MIN, MAX and ABS work on doubles.
Numbers display to 15 significant digits, as Excel's General format does. Locale formatting belongs to the renderers.

## Supported functions

| Function  | Arguments                   | Gives                                                                                                              |
| --------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `SUM`     | 1 or more numbers or ranges | The exact decimal sum. A range's text, logicals and empty cells are skipped; a direct argument is read as a number |
| `AVERAGE` | 1 or more                   | The exact decimal mean of the same numbers SUM reads; `#DIV/0!` when there are none                                |
| `MIN`     | 1 or more                   | The smallest number, or 0 when there are none                                                                      |
| `MAX`     | 1 or more                   | The largest number, or 0 when there are none                                                                       |
| `COUNT`   | 1 or more                   | How many numbers: in a range only numbers count; a direct argument counts if it reads as a number                  |
| `COUNTA`  | 1 or more                   | How many values are not empty, errors included                                                                     |
| `IF`      | condition, then, else?      | `then` or `else`; FALSE when `else` is left out and the condition is false                                         |
| `IFERROR` | value, fallback             | `fallback` when `value` is an error, else `value`                                                                  |
| `AND`     | 1 or more                   | TRUE when every logical is true. A range's text and empty cells are skipped; no logical at all gives `#VALUE!`     |
| `OR`      | 1 or more                   | TRUE when any logical is true; otherwise like AND                                                                  |
| `NOT`     | 1                           | The opposite logical                                                                                               |
| `ROUND`   | number, places?             | Rounded half away from zero; places default to 0, and negative places round to tens and hundreds                   |
| `ABS`     | 1                           | The magnitude                                                                                                      |
| `CONCAT`  | 1 or more values or ranges  | Every value as text, joined                                                                                        |

An unknown function gives `#NAME?`, and the wrong number of arguments gives `#VALUE!`. Every function passes on the first
error among its arguments, except IFERROR, which replaces it; IF, which passes on only its condition's error and the
chosen branch's; and COUNT and COUNTA, which count values.

## The limits

`FormulaLimits` are passed as `limits` to `createFormulaEngine`, or to `parseFormula` and `offsetFormulaText`. A value
that is not a positive whole number falls back to its default, so no setting can switch a bound off.

| Limit                | Default   | Past it                                                                        |
| -------------------- | --------- | ------------------------------------------------------------------------------ |
| `maxFormulaLength`   | 8,192     | `#ERROR!` (`too-long`), before anything is tokenised                           |
| `maxParseDepth`      | 64        | `#ERROR!` (`too-deep`): brackets, calls, signs and `^` chains all count        |
| `maxRangeCells`      | 100,000   | `#NUM!` (`range-too-large`), before any cell is read                           |
| `maxEvaluationSteps` | 1,000,000 | `#NUM!` (`step-limit`). Each node is a step, and so is each cell a range reads |
| `maxRows`            | 1,048,576 | A reference past it reads as a name; a fill past it gives `#REF!`              |
| `maxColumns`         | 16,384    | The same, for columns (`XFD`)                                                  |

No path uses `eval` or `Function`. The parser, the evaluation order and the dependency walk are bounded or iterative, so
neither deep nesting nor a long chain of references can exhaust the stack. Keyed data from input lives in `Map`s, so
there is no prototype pollution.

## How to use it

```ts
import { createFormulaEngine, readFormulaCellInput, setFormulaCellInput } from "@repo/ui-kit-logic";

const engine = createFormulaEngine({
  sheets: [{ id: "orders", name: "Orders", rowIds: ["o-1", "o-2", "o-3"], columnIds: ["qty", "price", "total"] }],
  names: [{ name: "Tax", sheetId: "orders", reference: "$B$3" }],
});

const total = { sheetId: "orders", rowId: "o-1", columnId: "total" };
const result = engine.execute(setFormulaCellInput(total, readFormulaCellInput("=A1*B1*(1+Tax)")));
if (result.ok) {
  history.push(result.undo); // the commands that reverse the edit
  refresh(result.changedCells); // then read the values with queries
}
engine.displayTextOf(total); // "0" until A1 and B1 hold numbers

// A sort is the new row order; formulas keep their meaning.
engine.execute({ kind: "set-row-order", sheetId: "orders", rowIds: ["o-3", "o-1", "o-2"] });
engine.editTextOf(total); // "=A2*B2*(1+Tax)": the same cells, at their new positions

// Fill down: the formula moved by the distance between the cells.
engine.copiedInput(total, { sheetId: "orders", rowId: "o-2", columnId: "total" }); // { kind: "formula", text: "=A3*B3*(1+Tax)" }
```

To add a function, build a registry with it. The parser, the evaluator and the spreadsheet component do not change:

```ts
import {
  createFormulaEngine,
  createFormulaFunctionRegistry,
  formulaNumberValue,
  STANDARD_FORMULA_FUNCTIONS,
} from "@repo/ui-kit-logic";

const functions = createFormulaFunctionRegistry([
  ...STANDARD_FORMULA_FUNCTIONS,
  { name: "PI", minArgs: 0, maxArgs: 0, call: () => formulaNumberValue(Math.PI) },
]);
const engine = createFormulaEngine({ sheets, functions });
```

## How not to use it

- Do not address cells by screen index. Pass row and column ids. To find the cell at an address, use `cellAt`.
- Do not set a formula by writing `{ kind: "text", value: "=…" }`, and do not turn imported text into a formula. Only
  mark text as a formula when the person typed it or the column says so.
- Do not keep the engine's values in React state. Read them with queries after a command, using `changedCells` or
  `version` to know what to re-read.
- Do not save `inputOf` text from one layout and set it after rows have moved. Save the layout with the inputs, as undo
  does.
- Do not evaluate formulas with `eval`, `Function` or another engine (answer 43: no HyperFormula).

## Dependencies

- `zod`, for the schemas.
- `big.js`, only through `GridDecimal` (`data-grid/decimal/`), the package's one big.js wrapper. The engine never sees
  its types.
- `../../list/map-value`.

There are no React, DOM or browser globals, so the engine runs on the web, on native and in Node.

## Examples

The tests are the examples: `packages/ui-kit-logic/src/data-grid/formulas/__tests__/`.

- `engine.test.ts`: editing, undo, sorting, inserting, deleting, sheets, names, cycles, fill and bounds, written as a
  person would use A1.
- `functions.test.ts`: every function.

## Testing requirements

Every file is at 100% on all four measures. Write the failing test first. The fast-check properties must keep passing:

- printing any tree and parsing it back gives the same tree (`parser.test.ts`);
- a fill and its inverse restore a formula when nothing went off the grid (`fill.test.ts`);
- recalculating after random edits over two sheets gives the same values as working the workbook out from scratch
  (`engine.property.test.ts`);
- any literal round-trips through the editor (`input.test.ts`);
- decimal addition stays within two ulps of float addition (`decimal.test.ts`).

A new function needs a test of its values, its errors and its handling of ranges.

## Known limitations

- A reference to a row, column or sheet that does not exist when the formula is entered (`=A100` on a 10-row sheet)
  gives `#REF!`. It is not bound later when that row appears. The editor keeps the text as typed, so it can be entered
  again.
- Deleting a row that is a range's corner makes the range `#REF!`. Excel shrinks the range instead.
- A layout change recalculates every formula, not only those whose ranges moved.
- Finding the formulas that read a cell through a range scans the range formulas on that sheet, so thousands of running
  totals such as `=SUM($A$1:A5000)` make an edit slower.
- There is no implicit intersection: a range where one value is needed gives `#VALUE!`.
- A formula that reads an empty cell (`=A1`) shows empty, as Google Sheets does, not 0 as Excel does.
- Names are workbook-scoped. There are no sheet-scoped names, whole-column references (`A:A`), 3D references
  (`Sheet1:Sheet3!A1`), arrays or R1C1.
- IF and IFERROR evaluate both branches: there are no side effects, so only the cost differs.

## Red Flags & Anti-Patterns

- **A formula stored as A1 text and re-parsed against the current order.** Each sort silently re-binds it (audit D8).
  Store the bound tree, or the engine's input together with its layout.
- **A new function added to the parser or the component.** That couples the grammar to the catalogue. Add a
  `FormulaFunction` to a registry.
- **A cell value as a plain JavaScript number, string or boolean.** Errors become exceptions or `NaN`. Use
  `FormulaValue`.
- **Float arithmetic in a new aggregate.** It brings back the 0.1 + 0.2 drift. Use the decimal wrapper.
- **A limit raised to `Infinity`, or a recursive walk added.** It lets one formula hang or crash the tab. Keep the bounds
  and iterate.
- **Imported text evaluated because it starts with `=`.** That is formula injection. Mark only what the person typed.
