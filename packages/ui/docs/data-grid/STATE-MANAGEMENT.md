# Data grid: state

Status: Phase 1 builds the mechanism. `DataTable` gains its state props with its first stateful feature, sorting, in
Phase 2.

## Purpose

Each grid has one store. A consumer can leave it alone, control one slice, or control the whole state.

## Precedence

For each slice, the first of these that is not `undefined` wins (`pickGridSlice`,
`packages/ui-kit-logic/src/data-grid/state/grid-state.ts`):

1. the slice's own prop, such as `sorting`;
2. the slice inside the whole-state prop `state`;
3. the grid's own store.

`undefined` means "not controlled". `null` is a value, so a slice can be controlled as empty.

TanStack Table always receives the resolved value, never a partial one.

## Changes

`useGridState` (`packages/ui/src/internal/data-grid/use-grid-state.ts`) returns the resolved state and one function,
`update(slice, valueOrUpdater, source)`. A change:

- is written to the store as well, so a grid that stops controlling a slice keeps its last value;
- calls the slice's own callback, such as `onSortingChange`, with the next value and `{ slice, source }`;
- calls `onStateChange` with the whole next state and the same `{ slice, source }`.

`source` says who made the change: `"user"`, `"api"` (the consumer, through the grid's handle) or `"reset"`.

## The selection slice

Row selection is a slice of its own type, `GridRowSelection`
(`packages/ui-kit-logic/src/data-grid/types/grid-row-selection.ts`). It is either explicit ids, or every row a server
query matches minus some excluded ids. A bulk action on the second kind receives the query, never a list of rows. The
sheet track builds its transitions.

## Decisions

[ADR-0033](../../../../docs/decisions/ADR-0033-data-grid-state.md).
