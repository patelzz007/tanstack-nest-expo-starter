# Strict and covered: the filters family

Scope: `packages/ui/src/components/filters/**` and `packages/ui/test/filters*.test.ts(x)`.

## Numbers

Strict violations (source and the two existing test files):

| Kind          | Before | After |
| ------------- | -----: | ----: |
| numeric-index |     67 |     0 |
| cast          |     47 |     0 |
| non-null      |     22 |     0 |
| return-type   |     19 |     0 |
| is-array      |     14 |     0 |
| typeof        |     12 |     0 |
| as-const      |      9 |     0 |
| in            |      2 |     0 |
| **Total**     |    192 |     0 |

Coverage of `src/components/filters/**`:

| Metric     | Before             | After            |
| ---------- | ------------------ | ---------------- |
| Statements | 51.16% (1276/2494) | 100% (2467/2467) |
| Branches   | 44.76% (872/1948)  | 100% (1843/1843) |
| Functions  | 64.07% (330/515)   | 100% (530/530)   |
| Lines      | 55.52% (1150/2071) | 100% (2056/2056) |

Tests in the family went from 34 to 324. No `v8 ignore`, exclusions or threshold changes.

## Recurring problems

### Numeric indexing and `!`

Root cause: index access is typed as if it always succeeds.

```ts
const only = rules.length === 1 ? rules[0]! : null; // before
const only = rules.length === 1 ? rules.at(0) : undefined; // after
```

`.at()` returns `T | undefined`, so the compiler makes the caller handle absence. Range bounds are destructured (`const [from, to] = values`).

### `Array.isArray` and runtime `typeof`

Root cause: `DataValue` and editor results were narrowed ad hoc at each call site.

```ts
const list = Array.isArray(value) ? value : [value]; // before
const list = toFilterValues(value); // after: one `instanceof Array` helper
```

`typeof` on external shapes became Zod schemas (`boundNumberSchema`, `relativeUnitSchema`, `abortErrorSchema`); functions use `instanceof Function`.

### Casts that hid an imprecise type

Root cause: a wider type was declared and then cast back where used.

```ts
return created as FilterQuery<V>; // before: FilterQuery is FilterGroupNode already
return created; // after
```

```ts
const element = source.cloneNode(true) as HTMLElement; // before
const element = document.importNode(source, true); // after: keeps the node's type
```

Where a component only needed `DataValue`, it now calls `useFilterActions<DataValue, O>()` instead of casting the value to `V`. `trigger as React.ReactElement` became `React.isValidElement(trigger)`.

### Unreachable code

Deleted rather than tested around:

- `filters-draft`: `default` in an exhaustive switch.
- `filters-operators`: the final `return value` in `coerceFilterValue`.
- `filters-editors`: the empty-pick branch of the boolean editor (a single-select cascader never emits it) and a length check in the pinned-order comparison.
- `filters-chip`: a second editor lookup that its host had already made.
- `filters-dnd`: `typeof window` in browser-only code, a repeated-activation guard, a repeated-cleanup guard and two null checks on the carry element.
- `filters-advanced`: the invalid styling and `aria-invalid` on groups. A group's only issue is `empty-group`, and the panel draws custom issues only, so it never rendered. The `column: "group"` issue is still collected.

## The React context casts

Root cause: one context and one label store serve every `<Filters>` root, but the hooks claimed to return a particular root's `V` and `O`.

```ts
export function useFilterActions<V, O>(): FilterActionsContextValue<V, O>; // before, cast inside
export function useFilterActions(): FilterActionsContextValue; // after
```

The hooks now return the widest types, which is what the provider actually guarantees. A per-type context factory was not used: `<Filters>` could not choose a context by type, so consumers would have had to create and pass one.

## Behaviour and API changes to review

Behaviour:

- The option menu now compares selected values as strings, so a restored numeric value shows as selected, as the chip already did.
- A truthy `trigger` that is not a React element (for example a string) now gets the default button (builder and advanced).

- `applyFilterExclusiveSelection`, `filterFilterLevel` and `filterFilterOptions` return a copy where they used to return the input array. This is the price of `readonly` parameters with mutable results and no cast. The option editor now detects an intervention by length, not identity.
- `filterControlSizes` and `resolveFilterOperators` no longer fall back for values their types refuse. A JavaScript caller passing `size="lg"` or a partial operator catalog now gets `undefined`.

API (signature changes):

- `useFilterActions`, `useFilterState` and `useFilterRender` take no type arguments.
- `FilterOptionsState<O>.resolve` returns `FilterOption` (so `data` is `object | undefined`).
- `FilterValueDisplayContext<V, O>.options` is `FilterOption[]`. Custom `renderValue` and `valueText` must narrow `data`.
- `FilterFieldPicker`, `FiltersBuilder`, `FiltersAdvanced`, `FiltersAdvancedPanel`, `FilterAdvancedRow` and `FilterChip` are no longer generic.
- `FilterValuePopoverProps.trigger` is narrowed to an element that accepts ARIA attributes and `disabled`.
- New exports: `isFilterValueList`, `toFilterValues`, `FilterReadOnlyAttributes`, `FilterRowDragProps`.

No consumer call site needed editing, examples included. `c-filters-4.tsx` still casts `option.data`, as it did before.

## Test techniques to review

- `filters-pin.test.tsx` mocks the cascader highlight hook.
- A drag deliberately swallows the next click for 250 ms. Tests that follow a drag spend that click first.

## Open items

- `quality/strict-baseline.json` is shared, so it was not edited. `pnpm strict` fails with "the baseline is stale" until someone runs `pnpm strict:update`.
- Nothing was checked in a real browser. jsdom has no layout, so drag geometry and auto-scroll are tested against stubbed rectangles.
- ArrowUp and ArrowDown on a row's menu button open the menu (the ARIA menu-button pattern) instead of moving between rows. The original source behaves identically, so it was left alone.
- `src/components/examples/c-filters-*.tsx` still have violations; they were treated as outside this group.
