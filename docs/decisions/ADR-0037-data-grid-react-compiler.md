# ADR-0037: The grid's React Compiler opt-out stays

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 2
- **Decided by:** Owner (answer 20: keep it, and record it in an ADR). Agent: which modules carry it and the test that
  guards it; the owner did not choose those separately.
- **Related:** [ADR-0030](ADR-0030-data-grid-engine.md), [ADR-0048](ADR-0048-data-grid-virtualisation.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md) §8

## Context

Eleven of the twelve files of `packages/ui/src/components/data-grid/` start with `"use no memo"`, for example
`packages/ui/src/components/data-grid/data-grid.tsx:8`. The reason is written above it (`:3-7`): the grid reads state
through builder calls on rows, columns and headers that keep their identity across renders (`row.getIsExpanded()`,
`column.getIsResizing()`). Compiled, those reads are cached against the unchanged object and never run again.

`packages/ui/src/internal/table-engine/`, `internal/spreadsheet/` and `internal/data-table/` have no directive. The
compiler runs only in `apps/docs` (`apps/docs/waku.config.ts:8`) and `apps/mobile` (`apps/mobile/app.json:41`). Web and
admin, which render the grid, do not compile it, so the directive is defensive today.

## Options

| Option                                             | For                                                                 | Against                                             |
| -------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------- |
| **Keep the opt-out on the modules that render**    | Correct whatever an app compiles; the grid already memoises by hand | Those modules do not gain from the compiler         |
| Remove it and rely on TanStack's subscription APIs | Compiled everywhere                                                 | A silent stale render if any builder read is missed |
| Put the opt-out on every grid module               | Nothing to decide per file                                          | The pure modules lose the compiler for no reason    |

## Decision

The new engine's rendering modules, and any component that calls TanStack's builder methods during render, start with
`"use no memo"` and a one-line pointer to this record. The pure modules (`ui-kit-logic`, the reducers, the features'
logic) have no directive.

A test renders with state changes that keep row and column identity, so a stale read fails it.

## Consequences

- **Good:** the grid renders correctly if web or admin turn the compiler on.
- **Bad:** the rendering modules keep their hand-written memoisation.
- **Bad:** a new rendering file can forget the directive; the identity test catches the common cases.

## Look at this again when

- Web or admin turn the compiler on.
- TanStack Table offers compiler-safe reads for every builder method.
