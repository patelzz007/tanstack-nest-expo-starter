# ADR-0032: Features are registration functions bundled by presets; a missing dependency warns

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 1
- **Decided by:** Owner (answer 28: registration functions, with presets that bundle them; answer 30: a missing
  feature dependency warns in every environment and never throws; Phase 0 answer 7: everything but duplicate ids
  warns). Spec (§4 refinement, §6 configuration rules). Agent: the descriptor's fields, the cascade, the lifecycle, the
  event bus and the introspection calls; the owner did not choose those separately.
- **Related:** [ADR-0030](ADR-0030-data-grid-engine.md), [ADR-0031](ADR-0031-data-grid-components.md),
  [ADR-0033](ADR-0033-data-grid-state.md), [ADR-0034](ADR-0034-data-grid-ports.md),
  [ADR-0039](ADR-0039-data-grid-errors.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [architecture](../initiatives/data-grid/DATA-GRID-ARCHITECTURE.md) §4

## Context

Today a job of `DataTable` is on when its prop is present ("A job is off while its prop is absent",
`packages/ui/src/internal/data-table/props.ts:491`), and every TanStack feature is registered anyway
(`packages/ui/src/internal/table-engine/table-engine.tsx:201-250`). There are no registration functions, no dependency
checks and no way to ask a grid what it supports (the [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md), finding 4:
CORE-004, CORE-005 and CORE-014 are missing).

## Options

| Option                                                    | For                                                                        | Against                                                                                 |
| --------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| An object of flags, `features={{ sorting: true }}`        | Short                                                                      | An untyped bag that grows (spec §6 rule 10); each feature's options need a second place |
| **Functions, `features={[sorting(), filtering({ … })]}`** | Typed options per feature; order and dependencies explicit; tree-shakeable | Slightly longer to write                                                                |
| Boolean props, as today                                   | Familiar                                                                   | Spec §6: "avoid boolean-prop explosion"                                                 |
| A missing dependency throws                               | Loud                                                                       | Against answer 30: a misconfigured grid would break a page in production                |

## Decision

**Each feature is a function that returns a typed descriptor.** The descriptor has:

- an `id` and the ids it `requires`;
- the TanStack features it registers, or none ([ADR-0030](ADR-0030-data-grid-engine.md));
- its options, checked with Zod when the feature is registered;
- its slots (toolbar items, header-menu items, cell decorators, footer) and its keys (only this feature's);
- an optional `setup(handle)` that returns its cleanup.

**Presets return lists**, which the caller can extend: `features={[...recordsPreset(), exporting({ formats: ["csv"]
})]}`. The generic presets are listed in `packages/ui/docs/data-grid/PRESETS.md`. The registration functions and
presets are exported from the component entries ([ADR-0031](ADR-0031-data-grid-components.md)).

**A missing dependency warns.** The grid sends one warning per grid through the `GridWarnings` port (by default the
console) in development, test and production, and turns the dependent feature off. The cascade goes on: a feature that
needs the one turned off is turned off too. The warning says what to add:

```text
[data-grid] bulkActions needs rowSelection. Add rowSelection() to features, or use recordsPreset(). bulkActions is off.
```

A feature listed twice warns, and the first one is kept. Nothing here throws
([ADR-0039](ADR-0039-data-grid-errors.md)).

**Introspection:** `grid.features.has(id)`, `grid.features.list()` and `grid.features.disabled()`, which gives each
turned-off feature with its reason.

**Lifecycle:** each `setup` runs after mount and its cleanup runs on unmount or when the feature list changes. A typed
event bus carries `stateChange`, `featureDisabled`, `mount` and `unmount` (CORE-012). The bus counts its listeners, so
a test proves that mounting and unmounting leaves none behind.

## As built (analytics track, 2027-01-01)

- A feature carries typed configuration: `GridFeature.config`, typed by declaration merging into `GridFeatureConfig`.
  The engine merges every feature's configuration with `composeGridFeatureConfig`, and a feature reads the result
  through `GridHandle.config`.

## As built (wiring track, 2027-01-01)

**A feature may read outside state into the first state.**

Why: `urlState()` read the address in an effect. So the server rendered the plain grid, and a server table loaded
twice for a link.

What was built: `GridFeature.initialStateOf(context)` (`d6065c25`).

- Its context holds:
  - `base`;
  - `columns`: each leaf's id, label, sortable flag and nulls placement;
  - `config`;
  - `warnings`.
- `useGrid` calls it once, in its initial state.
- The slices it returns apply over every `initialState`.
- `urlState()` decodes `state.read()` there. Its defaults are the query of `base`.

Consequences:

- The server renders a linked state.
- A route can prefetch the same query. In apps/web, `todoGridQueryOf` decodes with the table's fields.

**New slot.** `swapTable` shows the table, or something in its place. It is applied inside every `wrapTable`, so the
contexts that rows read also reach what a swap shows, whatever order the features are listed in (`d6af7940`).
`mobileCards()` uses it. A test renders `rowSelection()`, `rowActions()`, `rowReorder()` and `mobileCards()` in all 24
orders.

**Feature requirements.**

- `quickFilters()` requires `filterBuilder()`, because its columns test the tree on local rows. Presets replace the
  tree and the search, and leave the filter bar's column filters as they are.
- `faceting()` requires nothing. Local counts are computed on every render.

## Consequences

- **Good:** a grid says what it supports in one line, and a turned-off feature registers no handler, listener or key.
- **Good:** tests read the warnings through a memory `GridWarnings` adapter, so the suite stays quiet.
- **Bad:** a misconfigured grid still renders, with less than intended. The warning must be clear enough to fix it from.
- **Bad:** a list is longer to write than a flag; presets keep most screens to one call.

## Look at this again when

- A feature needs another feature's private state: they are probably one feature.
- Presets start taking options that switch features on and off: that is the flag bag again.
