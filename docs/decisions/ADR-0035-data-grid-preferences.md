# ADR-0035: Versioned preferences and saved views behind an async store

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phases 2 and 3. The domain and the web adapters
  are built; see "As built"
- **Decided by:** Owner (answer 35: the port and the local adapters now, the remote adapter after #41; answer 36:
  personal saved views, built fully and tested now; Phase 0 answer 7: unknown saved columns warn; Phase 0 answer 10:
  rename `comfortable` to `default` and migrate saved preferences). Spec (§9 persistence and versioned preferences).
  Agent: the stored shape, applying after mount, and where the adapters live; the owner did not choose those
  separately.
- **Related:** [ADR-0033](ADR-0033-data-grid-state.md), [ADR-0034](ADR-0034-data-grid-ports.md),
  [ADR-0036](ADR-0036-data-grid-platforms.md), [ADR-0039](ADR-0039-data-grid-errors.md);
  [#41](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/41)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md), findings 10 and 13

## Context

`DataTable`'s saved preferences have no version field and no migration
(`packages/ui-kit-logic/src/table/prefs.ts:49-57`). The version is only in the storage key, `datatable:v2:`
(`packages/ui/src/lib/table/storage.ts:14`), so a new version throws every old value away. The storage port is
synchronous (`packages/ui-kit-logic/src/table/storage.ts:7-10`), which cannot serve React Native's AsyncStorage or a
remote store.

The first render reads `localStorage` inside a `useState` initializer
(`packages/ui/src/internal/data-table/use-table-state.tsx:352-354`). The server cannot read it, so the client's first
render can differ from the server's.

Saved values hold the density `comfortable` (`packages/ui-kit-logic/src/table/prefs.ts:38-43`), which answer 53 calls
`default`.

## Options

| Option                                                         | For                                               | Against                                                                    |
| -------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------- |
| Keep the synchronous port, with the version in the key         | No change                                         | No AsyncStorage or remote store; each new version loses every saved layout |
| **An async store, a version in the value, migrations on read** | Any store fits; old values are migrated, not lost | Preferences arrive after the first render                                  |
| Read preferences before the first render, on the server        | No flash of the default layout                    | The server would need the store; a local store is in the browser only      |

## Decision

**`GridPreferencesStore` is async**: `get`, `set` and `remove`. Phase 1 defines the interface
([ADR-0034](ADR-0034-data-grid-ports.md)).

**A stored value holds** its `version`, the `gridId`, an optional `viewId`, and the column order, widths, visibility
and pinning, the density, saved filters, grouping, sorting and the pivot configuration.

- **Migrations run on read**, one version at a time. The first one maps the density `comfortable` to `default`.
- **A value that cannot be migrated is discarded** with a warning.
- **A column that no longer exists is dropped** with a warning. A grid never crashes on an old saved column
  ([ADR-0039](ADR-0039-data-grid-errors.md)).
- **Preferences are applied after mount, in one update**, so the first client render matches the server's.

**Adapters:** memory (in `ui-kit-logic`), `localStorage` and `sessionStorage` (web adapters in `packages/ui`),
AsyncStorage on the phone (`apps/mobile/src/runtime`, Phase 12), and a remote store after #41. The preferences, their
migrations, saved views and every adapter but the phone's are built in
`packages/ui-kit-logic/src/data-grid/preferences/` and the web adapters.

**Saved views** (`savedViews()`, Phase 3) are personal, and are built and tested in full now. They connect to real
users when #41 lands.

## As built (preferences track, 2027-01-01)

The preferences work refined this record. Code: `packages/ui-kit-logic/src/data-grid/preferences/`, the memory adapter
in `…/data-grid/adapters/`, and the web adapters and hook in `packages/ui/src/internal/data-grid/`.

- **The store holds text.** Phase 1's `GridPreferencesStore` is an async key-value port of strings (`get`, `set`,
  `remove`), and stores parse nothing. The domain parses and bounds every read: 512 KiB, JSON depth 8, list caps.
- **`GridPreferences` v1 is a Zod value object.** Its invariants are checked at construction: unique ids in each list,
  one pinning side, bounded ids. A field with nothing saved is `null`, so the document round-trips exactly. Sorting
  reuses the contract's `GridSortDirectionSchema` and `GridNullOrderSchema`. The pivot configuration is an opaque
  `{ version, config }` that the pivot module owns.
- **Migrations are a chain of pure steps**, with a frozen schema for each version. v0, the legacy `DataTable` shape,
  becomes v1, and `comfortable` becomes `default`. A value that is unrecognised, from a newer version, invalid or for
  another grid gives a `preferences-discarded` warning, and the grid uses its defaults.
- **Reconciliation:**
  - unknown saved columns are dropped with `unknown-saved-column`;
  - orphan filters are dropped with `orphan-saved-filter`;
  - new columns take their defined place;
  - only duplicate current column ids throw, through Phase 1's `assertUniqueGridColumnIds`.
- **CQRS.** The queries never write: `loadGridPreferences`, and saved views' list, get and default. The commands are
  `save-grid-preferences`, `reset-grid-preferences` and the six saved-view commands; they return a result value, never
  the read model.
  - Saved views are an aggregate with a pure command handler.
  - The service runs one operation at a time, never overwrites a newer version's views, and never writes after a
    failed read. A store failure is `preferences-store-failed`.
- **Ports from Phase 1:** `GridWarnings`, `GridClock` and `GridIdGenerator` (added to `grid-ports.ts` for saved-view
  ids).
- **The adapters** are `createMemoryGridPreferencesStore`, `createLocalStorageGridPreferencesStore` and
  `createSessionStorageGridPreferencesStore`. The default prefix is today's `datatable:v2:default:`, so legacy entries
  migrate in place.
- **The hydration rule:**
  - The server and the first client render use the consumer's `initialPreferences` (from a cookie, say), or the
    defaults.
  - `useGridPreferences` reads the store after mount and applies it in one update.
  - A change made before the load resolves wins.

Not yet wired: `DataTable` still uses `lib/table/storage.ts` until `savedViews()` and the Phase 2 features use the
hook. Two tabs that edit views at once are last-write-wins until a remote store adds revisions (#41).

## As built (wiring track, 2027-01-01)

**The depth bound applies to each value, not to the whole document** (`1b7f2c97`).

The bug: the codec checked the whole stored document against the depth bound meant for one opaque value (8). So a
saved view holding a filter-builder tree was written, then discarded on reading, along with every other view.

How it works now:

1. A saved column-filter value may nest as deep as the contract's deepest tree: `2 × GRID_FILTER_MAX_DEPTH + 2`,
   which is 10.
2. A whole document is pre-checked against its own levels plus that bound.
3. Each part is then bounded by its own schema.

A test writes a deep tree and reads it back after a reload. Saved views keep the tree (`fc7a0f04`). A saved view
stores its grouping as none, and updates the runtime once per slice.

## Consequences

- **Good:** an old saved column or layout never breaks a grid.
- **Good:** the first render matches the server, which fixes the hydration risk of today.
- **Good:** the same port serves the browser, the phone and, later, the server.
- **Bad:** a short flash of the default layout before saved preferences apply; one update keeps it short.
- **Bad:** each change to the stored shape needs a migration and its test.

## Look at this again when

- #41 lands: add the remote adapter and decide how local and remote values merge.
- Saved views become shared between people: they need an owner, permissions and conflict rules.
