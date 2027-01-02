# ADR-0050: The ReUI data-grid is no longer vendored or synced

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 13 (see "As built")
- **Decided by:** Owner (answer 17: stop syncing it and remove the copy; Phase 0 answer 5: remove only the data-grid
  files, their manifest entries and their examples, and keep the tool and the rest of the mirror; answer 21: no ReUI Pro
  source). Agent: doing it in Phase 13; the owner did not choose that separately.
- **Related:** [ADR-0031](ADR-0031-data-grid-components.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md) §2.6; `packages/ui/README.md`, "Adding and updating vendored
  code"

## Context

`packages/ui/upstream/components/data-grid/` holds the untouched ReUI registry copy (12 files).
`packages/ui/upstream/manifest.json` registers them (from `:142`) and the 34 `c-data-grid-*` upstream examples (from
`:2250`). `packages/upstream-sync` merges each manifest entry three ways when `pnpm upstream:update` runs; nothing in it
is specific to the data grid. The mirror and the tool also serve every other vendored ReUI and shadcn component.

The new engine replaces the ReUI data-grid ([ADR-0031](ADR-0031-data-grid-components.md)), so a merge against it would
only bring back code we have deleted.

## Options

| Option                                                    | For                                             | Against                                               |
| --------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------- |
| Keep syncing it                                           | ReUI's fixes arrive                             | Three-way merges against code we no longer have       |
| Remove the whole mirror and the tool                      | Less to keep                                    | Every other vendored component loses its updates      |
| **Remove only the data-grid files, entries and examples** | Ends the data-grid sync; the rest keeps working | ReUI's fixes to its free data-grid no longer reach us |

## Decision

In Phase 13, remove `packages/ui/upstream/components/data-grid/`, its entries in `packages/ui/upstream/manifest.json`,
and the 34 `c-data-grid-*` upstream examples with their entries. Keep `packages/upstream-sync` and the rest of the
mirror. `docs/initiatives/strict-and-covered/reports/upstream-review.md:51-55`, which describes the data-grid mirror,
is updated in the same commit.

The data grid is our code from then on, and `pnpm upstream:update` no longer touches it. ReUI's public docs stay a
reference for its feature surface; no Pro source is used.

## As built (integration, 2027-01-01)

- **The mirror:** `6d7b641e` removed `packages/ui/upstream/components/data-grid/`, its manifest entries and the 34
  `c-data-grid-*` examples. It also updated `upstream-review.md`. `packages/upstream-sync` and the rest of the mirror
  stay.
- **The rest of plan 13.6:** the same phase deleted our own copies of the old code, once no consumer imported them:
  - `6067a97e` removed `components/legacy/` (the ReUI grid, the old `DataTable` and `Spreadsheet`), the table engine,
    `lib/table/` and `ui-kit-logic`'s `table/` and `spreadsheet/`;
  - `50a5ea91` removed the label pack's `dataTable` and `tableEngine` families.
- **ADR-0031's "move to `components/legacy/`"** was the step in between. That folder no longer exists.

## Consequences

- **Good:** no merge against code we have replaced.
- **Good:** the other vendored components keep syncing.
- **Bad:** ReUI's fixes to its free data-grid no longer reach us; we read its public docs when useful.

## Look at this again when

- ReUI publishes a data-grid behaviour we want: rebuild it in the engine, not by syncing.
