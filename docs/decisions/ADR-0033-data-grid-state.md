# ADR-0033: State: a controlled pair per slice, a whole-state pair, one store

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 1
- **Decided by:** Owner (answer 29: a pair per slice, as TanStack does, plus an optional whole-state pair; answer 56:
  the "select all matching" model). Spec (§9 state categories and ownership). Agent: the precedence rule, the one store
  per grid and the typed change event; the owner did not choose those separately.
- **Related:** [ADR-0030](ADR-0030-data-grid-engine.md), [ADR-0032](ADR-0032-data-grid-feature-registration.md),
  [ADR-0034](ADR-0034-data-grid-ports.md), [ADR-0035](ADR-0035-data-grid-preferences.md),
  [ADR-0014](ADR-0014-url-state-with-the-router.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [architecture](../initiatives/data-grid/DATA-GRID-ARCHITECTURE.md) §5

## Context

Only the server query and the selection scope of `DataTable` can be controlled today. The rest is kept twice: in the
component's own `useState` (`packages/ui/src/internal/data-table/use-table-state.tsx:476-505`) and in TanStack's state,
which it is handed to. `Spreadsheet` keeps its own sorting and sizing (`packages/ui/src/components/spreadsheet.tsx:113-114`).
Module-level maps hold auto-size state and focus intents that every grid on a page shares
(`packages/ui/src/internal/table-engine/table-engine.tsx:744,919`, `packages/ui/src/components/data-grid/data-grid.tsx:548`).

URL state ([ADR-0014](ADR-0014-url-state-with-the-router.md)), saved preferences
([ADR-0035](ADR-0035-data-grid-preferences.md)) and tests all need to drive the same slices.

## Options

| Option                                                            | For                                                 | Against                                                                                     |
| ----------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| One `state` object only                                           | One prop                                            | A consumer who wants one slice must hold them all                                           |
| **A pair per slice, plus `state` and `onStateChange`, one store** | Familiar to TanStack users; precise; no second copy | More props in the type; the precedence rule must be documented and tested                   |
| Uncontrolled slices kept in TanStack's own state                  | Less code of ours                                   | Preferences and the URL must read back from TanStack; a slice changes owner when controlled |

## Decision

**Each slice has `x`, `onXChange` and `initialState.x`**: sorting, columnFilters, globalFilter, pagination,
rowSelection, columnVisibility, columnOrder, columnSizing, columnPinning, rowPinning, expanded and grouping, and later
density, cellSelection, pivot and sheets. `state` and `onStateChange` carry all of them.

- **Precedence:** a slice prop wins over `state`, which wins over the grid's own store.
- **One store per grid** holds the slices nobody controls. The engine always passes TanStack the resolved values, so
  TanStack never holds a second copy. Module-level state becomes per-grid state.
- **Callbacks receive the next value**, not TanStack's updater, and a typed change event `{ slice, source }`, where the
  source says what changed it (for example the header, the keyboard, the URL, preferences or the API).
- **The reducers are pure**, in `packages/ui-kit-logic/src/data-grid/state/`, so the native kit can use them too.
- **Row selection** is a `GridRowSelection` value: explicit ids, or all matching a query with excluded ids, tied to the
  query's identity and reset when the filters change (answer 56). Phase 1 defines the type; the spreadsheet track
  builds the selection model on it ([ADR-0046](ADR-0046-data-grid-spreadsheet-model.md)).

## As built (wiring track, 2027-01-01)

**The filter builder's tree is stored in `columnFilters`.**

Why: a column filter means "this column is that". A tree of AND/OR groups across columns has no place in TanStack's
state. A second filter slice would have to be carried by every consumer of the state: saved views, the address, and
controlled state.

What was built:

- The tree is one entry, `{ id: "__filter", value: GridFilterGroup }` (`GRID_FILTER_TREE_ID`).
- Helpers: `filterTreeOf` reads it and `withFilterTree` writes it (`4708966f`).
- On the server, `gridFilterOf` joins the tree with AND. Past the bounds, it sends the column filters alone and warns
  `invalid-option`.
- Local rows go through TanStack's filtered row model, then through the tree. The tree is tested by
  `filterFns.gridFilterTree`, which `filterBuilder()` registers (`b2aaf43e`).
- TanStack skips the entry, since no column has that id.

Consequences:

- Every consumer of the slice carries the tree with no extra work.
- Without `filterBuilder()`, a tree is not applied to local rows.
- The id `__filter` is reserved.

Related changes:

- `globalSearch()` and the filtering feature both register `createGridFilteredRowModel()`, so the tree applies
  whichever order they are listed in.
- `urlState()` decodes the address into the first state through `GridFeature.initialStateOf` (ADR-0032), so a page
  opened from a link renders the linked state on the server.

## Consequences

- **Good:** URL state, preferences and tests drive the same slices through the same props.
- **Good:** one source of truth per slice, so the double state of today goes.
- **Bad:** many props in the component's type, most unused on any one screen.
- **Bad:** the precedence rule is one more thing to learn; it is tested slice by slice.

## Look at this again when

- A slice needs to change in two places in one event, and the per-slice callbacks report it as two changes.
- TanStack changes how its state is owned or updated.
