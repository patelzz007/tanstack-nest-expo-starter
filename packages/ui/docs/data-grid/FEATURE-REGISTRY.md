# Data grid: the feature registry

Status: Phase 1. The features themselves arrive from Phase 2.

## Purpose

A grid does only what it is given. Each capability (sorting, paging, filters, selection) is a feature the consumer
lists, and only listed features are registered with TanStack Table. A table with no feature is a plain table.

## A feature

A feature is a `GridFeature` (`packages/ui/src/internal/data-grid/grid-feature.ts`):

| Field           | What it is                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------- |
| `id`            | A unique name, such as `"sorting"`                                                              |
| `requires`      | The ids of the features it needs                                                                |
| `tableFeatures` | The TanStack features it registers, such as `{ rowSortingFeature }`; `{}` when it needs none    |
| `setup`         | Optional. Runs after mount with the grid's events and warnings; returns its cleanup, or nothing |

```tsx
import { DataTable, type DataTableFeature } from "@repo/ui/components/data-table";
import { rowSortingFeature } from "@tanstack/react-table";

const sorting: DataTableFeature = { id: "sorting", requires: [], tableFeatures: { rowSortingFeature } };

<DataTable data={todos} columns={columns} getRowId={(todo) => todo.id} features={[sorting]} aria-label="Todos" />;
```

From Phase 2 the kit exports each feature as a function from the component's entry (`sorting()`, `pagination()`),
so a consumer does not build these objects by hand.

## How a list is resolved

`resolveGridFeatures` (`packages/ui-kit-logic/src/data-grid/features/grid-features.ts`) runs once per table:

- A feature listed twice keeps its first entry. The others are turned off with a `feature-repeated` warning.
- A feature whose dependency is not in the list is turned off with a `feature-missing-dependency` warning. A feature
  that needed it is then turned off too, and so on, until nothing else changes.
- The order of the list does not matter for dependencies.
- It never throws (answer 30). A wrong list renders a smaller table, and the warning says what was dropped.

## Asking a grid about its features

`useGrid` returns `features`, a `GridIntrospection`: `has(id)`, `list()` (the active ids, in order) and `disabled()`
(each turned-off feature with its reason and its missing dependencies).

## How not to use it

- Do not build a new feature list on every render in a way that changes its ids: a new list of ids remounts the table
  and its state. The same ids in a new array are fine.
- Do not throw from `setup`. If it does, the grid warns with `feature-setup-failed` and goes on.

## Decisions

[ADR-0032](../../../../docs/decisions/ADR-0032-data-grid-feature-registration.md),
[ADR-0039](../../../../docs/decisions/ADR-0039-data-grid-errors.md).
