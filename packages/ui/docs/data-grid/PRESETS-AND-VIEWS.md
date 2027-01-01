# Data grid saved views

This guide covers saved views: named snapshots of a grid's query, column layout and grouping that one person keeps and
switches between (answer 36). Feature presets, the lists of features a grid registers, are described in
[PRESETS.md](PRESETS.md) (a draft until Phase 11). The preferences these views are built on are in
[STATE-MANAGEMENT.md](STATE-MANAGEMENT.md).

## Purpose

A person who keeps coming back to the same grid often wants more than one arrangement of it. "My open orders",
"Overdue, by region" and "Everything, compact" are each a sort, some filters, a column layout and a grouping. A saved
view lets them name an arrangement and return to it in one step, instead of rebuilding it each time.

## Scope

In scope, and built:

- **The aggregate:** one person's views on one grid.
- **Its commands:** create, rename, update, duplicate, delete and set the default.
- **Its queries:** list, get, and get the default.
- **A service** that keeps the views in a `GridPreferencesStore`.
- **The DataTable's picker and saved filters**: `savedViews()` and `savedFilters()` (see [In the DataTable](#in-the-datatable)).

Views are personal only. They connect to real users after #41: the scope's `userId` is part of the key.

Not built yet:

- **Shared or team views.** Answer 36 keeps views personal for now.
- **Remote storage.** It comes after #41.

## Architecture

```text
@repo/ui-kit-logic/src/data-grid/preferences/
├── saved-views.ts            the aggregate: SavedViewCollectionSchema, applySavedViewCommand (pure),
│                             listSavedViews · findSavedView · findDefaultSavedView (pure queries),
│                             snapshotFromPreferences · applySavedView
└── saved-views-use-cases.ts  createSavedViewsService(dependencies, scope): list · get · getDefault · execute
```

- **The aggregate** is `SavedViewCollection`: `{ version, gridId, userId, defaultViewId, views }`. Its schema holds
  three invariants:
  - Each view id is unique.
  - Each name is unique, compared trimmed and case-folded, so "Mine" and " mine " are the same name.
  - The default view exists.
- **Commands** are typed objects. `applySavedViewCommand(collection, command, { now, newViewId })` is pure. It returns
  either `{ ok: true, collection, viewId }` or `{ ok: false, error }`. The time and the new id come in through the
  context, so the function stays deterministic.
- **The service** is the application layer. For each command it:
  1. loads the collection through the store;
  2. applies the command;
  3. saves the result.

  It returns only `{ ok: true, viewId }` or an error, never the read model. It runs operations one after another, so
  two quick commands never lose an update.

- **The ports** it depends on are `GridPreferencesStore`, `GridWarnings`, `GridClock` (`now()`) and `GridIdGenerator`
  (`next()`). The app supplies the id generator because React Native has no `crypto.randomUUID`.

| Command                  | Fields               | Errors                                                                                                 |
| ------------------------ | -------------------- | ------------------------------------------------------------------------------------------------------ |
| `create-saved-view`      | `name`, `snapshot`   | `name-empty`, `name-too-long` (over 80), `name-taken`, `limit-reached` (100 views), `invalid-snapshot` |
| `rename-saved-view`      | `viewId`, `name`     | `not-found`, `name-empty`, `name-too-long`, `name-taken`                                               |
| `update-saved-view`      | `viewId`, `snapshot` | `not-found`, `invalid-snapshot`                                                                        |
| `duplicate-saved-view`   | `viewId`, `name`     | `not-found`, the name errors, `limit-reached`                                                          |
| `delete-saved-view`      | `viewId`             | `not-found`. Deleting the default view clears the default                                              |
| `set-default-saved-view` | `viewId` or `null`   | `not-found`                                                                                            |

The service can also return these errors:

- `store-failed`: the store could not be read or written.
- `unsupported-version`: a newer grid wrote the stored views. The service never overwrites them.

A view's snapshot holds three parts:

- `query`: `sorting`, `filters` and `globalSearch`.
- `layout`: `columns` and `density`.
- `grouping`.

`applySavedView(preferences, view)` replaces those parts of the current preferences and sets `viewId`. The page size
and the pivot stay as they were. Reconcile the result with `reconcileGridPreferences`: a view can name a column that
has since been removed, and reconciliation drops it with a warning instead of crashing.

## Responsibilities

| Piece                     | Owns                                                                   | Does not own              |
| ------------------------- | ---------------------------------------------------------------------- | ------------------------- |
| `saved-views.ts`          | The invariants, the transitions and the read model                     | Storage, time and ids     |
| `createSavedViewsService` | Loading, ordering and saving, and turning store failures into warnings | The rules of the commands |
| The caller (UI)           | The names, in the reader's language, including the name of a duplicate | Validation                |

## How to use it

```ts
import {
  consoleGridWarnings,
  createSavedViewsService,
  reconcileGridPreferences,
  applySavedView,
  snapshotFromPreferences,
} from "@repo/ui-kit-logic";

const views = createSavedViewsService(
  {
    store,
    warnings: consoleGridWarnings,
    clock: { now: () => Date.now() },
    ids: { next: () => crypto.randomUUID() },
  },
  { gridId: "orders" },
);

const created = await views.execute({
  type: "create-saved-view",
  name: "Overdue",
  snapshot: snapshotFromPreferences(preferences),
});
if (!created.ok && created.error === "name-taken") {
  // Ask for another name.
}

await views.execute({ type: "set-default-saved-view", viewId: "…" });

const picker = await views.list(); // [{ id, name, isDefault, createdAt, updatedAt }]

const first = picker.at(0);
const view = first === undefined ? null : await views.get(first.id);
if (view !== null) {
  const { preferences: next, warnings } = reconcileGridPreferences(applySavedView(preferences, view), columnIds);
}
```

## How not to use it

- **Don't build the duplicate's name inside the domain** ("(copy)"). The caller passes it in the reader's language.
- **Don't mutate a `SavedViewCollection`.** Every change goes through `applySavedViewCommand` or the service.
- **Don't apply a view without reconciling it.** Its columns may no longer exist.
- **Don't write to the views' key yourself.** Use `savedViewsKey(scope)` only through the service.

## Dependencies

- `zod`.
- The preferences document's schemas (`SavedSortingSchema`, `SavedFiltersSchema`, `GridColumnLayoutSchema`), so a
  view and the preferences can never disagree on shape.
- No new packages.

## Examples

The stored collection, under `<prefix>orders#saved-views`:

```json
{
  "version": 1,
  "gridId": "orders",
  "userId": null,
  "defaultViewId": "v2",
  "views": [
    {
      "id": "v2",
      "name": "Overdue",
      "createdAt": 1798761600000,
      "updatedAt": 1798761600000,
      "snapshot": {
        "query": {
          "sorting": [{ "columnId": "due", "direction": "asc", "nulls": "last" }],
          "filters": [{ "columnId": "status", "value": ["overdue"] }],
          "globalSearch": ""
        },
        "layout": {
          "columns": { "order": [], "widths": {}, "visibility": {}, "pinning": { "start": [], "end": [] } },
          "density": "compact"
        },
        "grouping": ["region"]
      }
    }
  ]
}
```

## Testing requirements

All four coverage measures are at 100%. The tests cover:

- **Every command:** its success path and each of its errors, including the limit of 100 views and name clashes
  that differ only in case or spaces.
- **The schema's invariants.**
- **The queries.**
- **Applying a view:** including a view that names a removed column, which warns instead of crashing.
- **A property test:** applying the snapshot of any preferences gives the same preferences back.
- **The service:**
  - A round trip through a store, including a second service over the same store, as after a reload.
  - Concurrent commands.
  - Domain refusals.
  - Corrupted, unrecognised, invalid and other-grid stored views, each discarded with a warning.
  - Views a newer grid wrote, which are never overwritten.
  - Read and write failures of the store.

## Known limitations

- **Personal only.** There are no shared views and no permissions (answer 36). `userId` stays `null` until #41.
- **No live updates between tabs.** Two tabs that edit views at once each keep their own order of commands, and the
  last write wins in storage. A remote store with revisions can add conflict detection after #41.
- **No migrations yet.** The views document is at version 1 with no steps. When it changes, it gets a chain like the
  preferences' chain.
- **Listed oldest first.** The picker sorts the list for display.

## Red flags and anti-patterns

- A component that holds its own copy of the views and writes it to storage.
- A command that returns the collection to the UI.
- A view name compared with `===` instead of through the aggregate's rule.
- `Date.now()` or `crypto.randomUUID()` called inside `saved-views.ts`.

## In the DataTable

```tsx
import { DataTable, filterBuilder, filtering, savedFilters, savedViews } from "@repo/ui/components/data-table";

features={[
  filtering(),
  filterBuilder({ columns }),
  savedViews({ gridId: "todos" }),
  savedFilters({ gridId: "todos" }),
]}
```

- **`savedViews({ gridId, userId?, store?, service?, applyDefault?, labels? })`**: a "View" picker at the start of the
  toolbar: save the grid as a new view, update, rename, duplicate, delete, and pick the one the table opens with. A
  view keeps sorting, column filters (the filter builder's tree among them), search, column order, widths,
  visibility, pinning and density, read from the state slices and written back with `runtime.update`, so it works
  whichever feature owns a slice. The default view is applied when the grid opens unless `applyDefault` is `false`.
- **`savedFilters({ gridId, userId?, store?, service?, labels? })`** (FIL-016): a menu of named filters, each the filter
  builder's tree and the search, applied in one step.
- Both keep their documents in `localStorage` per grid and person (`useSavedViewsService`, `useSavedFiltersService`)
  unless given a `store` (a `GridPreferencesStore`) or a `service`. They load after hydration, so the server and the
  first client render agree.
- With `urlState()`, an applied view is written to the address like any other change, and Back steps away from it.

Limitations of the UI: grouping is saved as none and not restored (the table has no grouping slice yet); applying a
view writes each slice in turn, so a consumer controlling the whole state hears one change per slice.
