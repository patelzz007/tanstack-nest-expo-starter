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

## Consequences

- **Good:** a hostile or careless formula is refused before it costs anything.
- **Good:** an edit recalculates only what depends on it.
- **Bad:** far fewer functions than Excel; each one is added with its tests.

## Look at this again when

- A preset needs a family of functions we do not have, such as dates or lookups: add them one by one.
- Recalculation at the benchmark sizes is too slow.
