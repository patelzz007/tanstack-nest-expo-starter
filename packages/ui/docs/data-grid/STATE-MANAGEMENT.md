# Data grid: state

Status: Phase 1 builds the mechanism. `DataTable` gains its state props with its first stateful feature, sorting, in
Phase 2. The persistence below (versioned preferences, their store and the hydration-safe hook) is built and tested,
and is wired into `DataTable` in Phase 2.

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

Row selection is a slice of its own type, `GridRowSelection`, which is the row `SelectionScope`
(`packages/ui-kit-logic/src/data-grid/selection/selection-scope.ts`). It is either explicit ids, or every row a
server query matches minus some excluded ids, and both kinds carry the `queryKey` they were made for, so a new query
resets them. A bulk action on the second kind receives the query, never a list of rows (`planBulkAction`), and needs
its count confirmed. See [SPREADSHEET.md](SPREADSHEET.md) for the transitions.

## Persistence and preferences

This section covers the parts of spec §9 that keep a grid's state between visits: the versioned preferences document,
its migrations, reconciliation against the current columns, the `GridPreferencesStore` port and its adapters, and the
rule that keeps server rendering and hydration in step. Saved views are in [PRESETS-AND-VIEWS.md](PRESETS-AND-VIEWS.md).

### Purpose

A person arranges a grid: they reorder, resize, hide and pin columns, pick a density, sort, filter and group. The grid
should come back the same way next time. It should also never crash, and never show a different first render on the
server and the client, because of something it saved earlier.

### Scope

In scope, and built:

- The **versioned preferences document** (`GridPreferences`, version 1).
- **Migrations**, from today's unversioned DataTable entry (version 0) onwards.
- **Reconciliation** with the current columns.
- The asynchronous **`GridPreferencesStore` port**, with four kinds of adapter: memory, `localStorage`, `sessionStorage`,
  and one the application provides.
- The **load, save and reset use cases**.
- Warnings through the grid's **`GridWarnings` port** (Phase 1), as `GridWarning` values with a code and a subject.
- **`useGridPreferences`**, the React hook that applies the hydration-safe loading rule.

Not built yet:

- **The remote store.** It comes after #41, which adds real users (answer 35). Only the port exists, so a remote
  adapter fits it without changes.
- **Wiring into `DataTable`.** The engine phase connects these pieces. Until then, today's DataTable keeps its old
  synchronous storage (`lib/table/storage.ts`), which Phase 13 deletes.
- **The `AsyncStorage` adapter for the phone.** It belongs in `apps/mobile/src/runtime` (Phase 12).

### Architecture

```text
@repo/ui-kit-logic/src/data-grid/          framework-free: no React, DOM or browser globals
├── ports/          GridPreferencesStore (async get/set/remove of text) · GridWarnings · GridClock · GridIdGenerator
├── adapters/       createMemoryGridPreferencesStore · consoleGridWarnings · createMemoryGridWarnings
└── preferences/
    ├── preferences-document.ts    the value object: GridPreferencesSchema (version 1)
    ├── preferences-json.ts        bounded JSON for the opaque parts (filter values, the pivot blob)
    ├── preferences-migrations.ts  the chain of pure steps; version 0 → 1
    ├── preferences-codec.ts       stored text ⇄ document; refuses bad text and returns a warning value
    ├── preferences-reconcile.ts   the document fitted to the current columns
    ├── preferences-warnings.ts    the warning codes and messages
    └── preferences-use-cases.ts   loadGridPreferences (query) · handleGridPreferencesCommand (save, reset)

@repo/ui/src/internal/data-grid/           web only
├── adapters/persistence/  createLocalStorageGridPreferencesStore · createSessionStorageGridPreferencesStore
└── features/preferences/  useGridPreferences
```

Dependencies point inward:

- The hook depends on the use cases.
- The use cases depend on the domain and the ports.
- The domain depends on nothing but Zod and the wire schemas of `@repo/contracts`.
- The adapters implement the ports.

The engine never names `localStorage`. It is always handed a store.

#### The document

| Field                        | What it holds                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `version`                    | `1`.                                                                                                         |
| `gridId`, `userId`, `viewId` | Which grid, whose (`null` for the one local person until #41), and the saved view it started from.           |
| `columns.order`              | The column order. Empty means the defined order.                                                             |
| `columns.widths`             | Widths in pixels, by column.                                                                                 |
| `columns.visibility`         | Whether each column is shown, by column.                                                                     |
| `columns.pinning`            | `{ start, end }`.                                                                                            |
| `density`                    | `compact`, `default` or `spacious`, or `null` for the grid's own. `default` used to be called `comfortable`. |
| `pageSize`                   | The page size, or `null`.                                                                                    |
| `sorting`                    | A list of `{ columnId, direction: "asc" \| "desc", nulls: "first" \| "last" \| null }`.                      |
| `filters`                    | A list of `{ columnId, value }`. The value is bounded JSON, because each filter kind owns its own shape.     |
| `globalSearch`               | The search text; `""` for none.                                                                              |
| `grouping`                   | The grouped columns, outermost first.                                                                        |
| `pivot`                      | `{ version, config }`, owned and migrated by the pivot module, or `null`.                                    |

The schema enforces the invariants:

- No column appears twice in a list.
- A column is pinned to one side at most.
- Ids are 1–200 characters.
- Lists are capped (500 columns, 50 sorts, 200 filters).
- Bounded JSON nests at most 8 levels and holds at most 1,000 entries per list or object. A saved column filter's
  value may nest as deep as the contract's deepest filter tree (`PREFERENCES_FILTER_VALUE_MAX_DEPTH`, 10), since the
  filter builder keeps its tree as one column filter; a whole stored document is checked against its own levels plus
  that (`PREFERENCES_DOCUMENT_MAX_DEPTH`) before its schema reads each part.

Every field is JSON, with `null` for "nothing saved", so the stored text reads back as exactly the same document.

#### Migrations

`migrateGridPreferences(value, { gridId, userId })` first reads the version: a missing `version` is version 0, the
legacy DataTable entry. It then walks `GRID_PREFERENCES_MIGRATIONS` step by step. Each step validates its input
against a frozen schema of its own version.

The 0 → 1 step does the following:

- It moves the legacy fields into `columns`.
- It renames density `comfortable` to `default`.
- It turns `{ id, desc }` sorts into `{ columnId, direction, nulls: null }`.
- It keeps each column once, and keeps a column pinned to both sides at the start.

A migration fails with a value, never an exception. The failures are:

- `unrecognised`: not an object.
- `newer-version`: a newer version of the grid wrote it.
- `invalid`: not valid for its version.
- `other-grid`: it belongs to another grid.

The codec turns each failure into a `preferences-discarded` warning, and the grid uses its defaults. A current
document comes back unchanged, so migrating twice gives the same result as migrating once.

#### Reconciliation

`reconcileGridPreferences(preferences, columnIds)` fits the document to the grid's current column ids:

- **A saved column that is gone** is dropped from the order, widths, visibility, pinning, sort and grouping. It
  raises one `unknown-saved-column` warning.
- **A filter on a gone column** is dropped with a `orphan-saved-filter` warning.
- **A column that is new since the save** goes after the column defined just before it, or first when no column
  before it is placed.
- **Duplicate current column ids throw**, through Phase 1's `assertUniqueGridColumnIds` (Phase 0 answer 7). They would corrupt
  selection and editing, so they are a programming error, not stored data to recover from.

#### The store and its adapters

```ts
interface GridPreferencesStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}
```

The store keeps text. It is a dumb key-value adapter, so nothing it returns is trusted: the grid parses, bounds,
migrates and validates every read. The port is asynchronous so that AsyncStorage and a remote store fit it.

| Adapter                                                 | Where                 | Notes                                                                  |
| ------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------- |
| `createMemoryGridPreferencesStore(entries?)`            | `@repo/ui-kit-logic`  | A `Map`, for tests, native screens without persistence, and the server |
| `createLocalStorageGridPreferencesStore({ prefix? })`   | `@repo/ui` (internal) | Survives between visits                                                |
| `createSessionStorageGridPreferencesStore({ prefix? })` | `@repo/ui` (internal) | Lasts for one tab                                                      |
| Application-provided                                    | The app               | Any object that implements `GridPreferencesStore`                      |

The browser adapters have these properties:

- Their default prefix is today's DataTable prefix, `datatable:v2:default:`.
- The preferences key for the one local person is the grid id (`gridPreferencesKey`). An entry the old table saved
  under a key is therefore read and migrated by a grid with the same id.
- A full quota, or storage the browser blocks, rejects. The use cases catch the rejection, warn with
  `preferences-store-failed`, and carry on.
- On the server, reads find nothing and writes do nothing.

#### The hydration-safe loading rule

> The server render and the first client render use the consumer's `initialPreferences` or the grid's defaults. The
> store is read only after mount, and what it holds is applied in one update.

`useGridPreferences` implements the rule:

- Its first state comes from `initialPreferences` or `createDefaultGridPreferences`, never from the store.
- It reads the store in an effect, which never runs on the server.
- `status` is `initial` until the read resolves, then `loaded`.
- A change the person makes before a slow load resolves wins.
- To render saved preferences on the server, the consumer reads them itself, from a cookie for example, with
  `parseStoredGridPreferences`. It then passes the result as `initialPreferences` on the server and on the client.

### Responsibilities

| Piece          | Owns                                                   | Does not own                                    |
| -------------- | ------------------------------------------------------ | ----------------------------------------------- |
| Document       | The shape and its invariants                           | Where it is kept                                |
| Migrations     | Bringing any older version to the current one          | Writing it back                                 |
| Reconciliation | Fitting it to the current columns                      | Knowing the column definitions beyond their ids |
| Use cases      | Ordering the store, codec, reconciliation and warnings | The storage medium                              |
| Adapters       | Moving text in and out of one medium                   | Parsing, validating or retrying                 |
| Hook           | When the store is read, and keeping React's state      | The format of the document                      |

### How to use it

```ts
import { consoleGridWarnings, handleGridPreferencesCommand, loadGridPreferences, type GridPreferences } from "@repo/ui-kit-logic";

// createLocalStorageGridPreferencesStore comes from @repo/ui's internal/data-grid/adapters/persistence until the engine exports it.
const dependencies = { store: createLocalStorageGridPreferencesStore(), warnings: consoleGridWarnings };

// Query: migrated, reconciled with the current columns, or null.
const saved = await loadGridPreferences(dependencies, { gridId: "users" }, ["name", "email", "role"]);

// Command: returns { ok: true } or { ok: false, error: "invalid" | "store-failed" }, never the preferences.
await handleGridPreferencesCommand(dependencies, { type: "save-grid-preferences", preferences: next });
await handleGridPreferencesCommand(dependencies, { type: "reset-grid-preferences", scope: { gridId: "users" } });
```

In React (inside `@repo/ui`, until the engine exposes it):

```tsx
const { preferences, status, update, reset } = useGridPreferences({
  scope: { gridId: "users" },
  columnIds,
  store, // created once, e.g. in a module or a useMemo
  initialPreferences, // optional: what the server rendered with
});

update((current) => ({ ...current, density: "compact" }));
```

### How not to use it

- **Don't read `localStorage` during render, or in a `useState` initialiser.** The server has no storage, so its HTML
  differs from the first client render.
- **Don't trust a store.** Never `JSON.parse` stored text and use it directly. Go through
  `parseStoredGridPreferences` or `loadGridPreferences`.
- **Don't change `GridPreferencesSchema` without bumping `GRID_PREFERENCES_VERSION` and adding a migration step.**
  Never edit a step's frozen schema.
- **Don't throw on stored data.** Only duplicate current column ids throw. Everything else is a warning.
- **Don't create a new store object on every render** and expect a reload. The hook reads the store again only when
  the grid or the user changes.

### Dependencies

- `zod`, for the schemas.
- React 19, for the hook.
- No new packages.
- `fast-check`, for the property tests only.

### Examples

Today's DataTable entry, as it is stored under `datatable:v2:default:users`:

```json
{ "density": "comfortable", "pageSize": 50, "sorting": [{ "id": "name", "desc": true }], "columnSizing": { "name": 240 } }
```

The same entry after loading, with columns `name` and `email`:

```json
{
  "version": 1,
  "gridId": "users",
  "userId": null,
  "viewId": null,
  "columns": { "order": ["name", "email"], "widths": { "name": 240 }, "visibility": {}, "pinning": { "start": [], "end": [] } },
  "density": "default",
  "pageSize": 50,
  "sorting": [{ "columnId": "name", "direction": "desc", "nulls": null }],
  "filters": [],
  "globalSearch": "",
  "grouping": [],
  "pivot": null
}
```

### Testing requirements

All four coverage measures are at 100% for every file. The tests sit in `__tests__/` beside the code. They cover:

- **Migrations:** real samples of today's stored shape, every density, partial entries, duplicates, entries the
  migrations must refuse, newer versions, other grids, and a version with no step from it.
- **Codec:** text that is too large, corrupted JSON, JSON nested past the bound, and values that are not ours.
- **Reconciliation:** gone columns, orphan filters, new columns, `__proto__` and `constructor` as column ids, and
  duplicate ids.
- **Use cases:** a store that rejects every call.
- **Web adapters:** run in jsdom. They cover the prefix, a quota-exceeded error, blocked storage (a `SecurityError`
  on access), corrupted JSON, today's DataTable entry, and the server (Node).
- **Hook:** server rendering in Node; `renderToString` followed by `hydrateRoot` with no recoverable error and no
  console error; a late load; save; reset; unmount; changed columns; and duplicate ids.
- **Property tests (fast-check):**
  - Serialise followed by parse gives back any valid document.
  - Migrating twice gives the same result as migrating once.
  - Every legacy entry migrates to a valid document.
  - Reconciliation never produces a duplicate or unknown column id.
  - Reconciliation orders every current column once.
  - Reconciling a second time changes nothing.

### Known limitations

- **An empty saved order becomes a full one.** Reconciliation always lists every current column, so the first save
  after a load writes the whole order. A column added later still goes to its default place, after the column
  defined just before it.
- **No write-back after migration.** A migrated version-0 entry is rewritten as version 1 only on the next save,
  because a query never writes.
- **Local only.** There is no remote store, and `userId` stays `null` until #41.
- **Saved filters are column filters.** Each is a `{ columnId, value }` pair. The filter-tree track decides whether
  `GridQuery`'s `FilterGroup` replaces them. If it does, that change needs a version-2 migration.
- **The saved sort keeps column ids.** `SavedSort` takes its direction and null order from `@repo/contracts`
  (`GridSortSchema`), but names a column by `columnId`, and `nulls: null` means the grid's default; the query sort
  names a wire `field` and always states `nulls`.

### Red flags and anti-patterns

- A `try { JSON.parse(localStorage.getItem(...)) }` anywhere in a component.
- A `version` read and compared by hand outside `preferences-migrations.ts`.
- Writing to the store from a query, or returning the preferences from a command.
- A test that silences `console.warn` instead of passing `createMemoryGridWarnings()`.
- A preferences key built by string concatenation outside `gridPreferencesKey` and `savedViewsKey`.

## In the DataTable

Every feature reads and writes the grid's state slices through `runtime.update(slice, value, "user")`, so the wiring
features compose with the table's features and with a consumer's controlled state:

| Feature           | Reads                                     | Writes                                               |
| ----------------- | ----------------------------------------- | ---------------------------------------------------- |
| `filterBuilder()` | the tree entry of `columnFilters`         | the tree entry (`withFilterTree`)                    |
| `filterChips()`   | `columnFilters`, `globalFilter`           | one entry or condition less; everything on Clear all |
| `quickFilters()`  | the tree entry, `globalFilter`            | the tree entry, `globalFilter`                       |
| `faceting()`      | `columnFilters`, `globalFilter`, query    | nothing (counts go through a context)                |
| `urlState()`      | sorting, filters, search, pagination      | the same, from the address                           |
| `savedViews()`    | sorting, filters, search, layout, density | the same, from a view                                |
| `savedFilters()`  | the tree entry, `globalFilter`            | the tree entry, `globalFilter`                       |

- **The filter builder's tree** is one entry of `columnFilters` under `GRID_FILTER_TREE_ID` (`"__filter"`), so it is
  saved, restored, put in the address and cleared with the other filters, and a consumer controlling `columnFilters`
  controls it too.
- **Preferences in a DataTable**: `useDataTablePreferences(options)` is `useGridPreferences` with `localStorage` as the
  default store, read after mount so the server and the first client render agree.
- **The address** (`urlState()`) is read on the first render, through `GridFeature.initialStateOf`, which gives the
  grid's first state over every `initialState`: the server renders the linked state, and a part is written only when
  it differs from the grid's own first state.

## Decisions

[ADR-0033](../../../../docs/decisions/ADR-0033-data-grid-state.md) (state precedence) and
[ADR-0035](../../../../docs/decisions/ADR-0035-data-grid-preferences.md) (versioned preferences and saved views).
