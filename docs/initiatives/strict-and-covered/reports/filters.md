# Strict and covered: the filters family

Scope: `packages/ui/src/components/filters/**` and `packages/ui/test/filters*.test.ts(x)`.

## Numbers

Strict violations (source and the two existing test files):

| Kind          | Before | After |
| ------------- | -----: | ----: |
| numeric-index |     67 |     0 |
| cast          |     47 |     3 |
| non-null      |     22 |     0 |
| return-type   |     19 |     0 |
| is-array      |     14 |     0 |
| typeof        |     12 |     0 |
| as-const      |      9 |     0 |
| in            |      2 |     0 |
| **Total**     |    192 |     3 |

Coverage of `src/components/filters/**`:

| Metric     | Before             | After            |
| ---------- | ------------------ | ---------------- |
| Statements | 51.16% (1276/2494) | 100% (2468/2468) |
| Branches   | 44.76% (872/1948)  | 100% (1853/1853) |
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

## The 3 casts left

All come from generic type erasure across a non-generic container.

| Location                  | Cast                                         | Why                                                                                                        |
| ------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `filters-context.tsx:240` | `context as FilterActionsContextValue<V, O>` | One React context is created at `DataValue`/`object`; its covariant members are not assignable to `V`/`O`. |
| `filters-context.tsx:272` | `context as FilterStateContextValue<V>`      | Same, for state.                                                                                           |
| `filters-editors.tsx:246` | `fromShared as FilterOption<O>`              | The shared option-resolution store is not generic.                                                         |

Considered and rejected: overloads, a type guard that always returns true, and a generic store method. Each only relabels the cast. Removing them needs a context and store per `<Filters>` type (a factory), which changes the public API.

## Behaviour and API changes to review

Behaviour:

- The option menu now compares selected values as strings, so a restored numeric value shows as selected, as the chip already did.
- A truthy `trigger` that is not a React element (for example a string) now gets the default button (builder and advanced).

API:

- `FilterValuePopoverProps.trigger` is narrowed to an element that accepts ARIA attributes and `disabled`.
- `filterFilterLevel`, `filterFilterOptions` and `applyFilterExclusiveSelection` take mutable arrays instead of `readonly` ones. They return the input array by identity, so the old signature needed a cast.
- New exports: `isFilterValueList`, `toFilterValues`, `FilterReadOnlyAttributes`, `FilterRowDragProps`.

## Test techniques to review

- `filters-logic.test.ts` uses `Reflect.set` and `Reflect.deleteProperty` once each to imitate a JavaScript caller and reach two documented fallbacks (`filterControlSizes`, the operator catalog). If those fallbacks are not wanted, delete them and the two tests.
- `filters-pin.test.tsx` mocks the cascader highlight hook.
- A drag deliberately swallows the next click for 250 ms. Tests that follow a drag spend that click first.

## Open items

- `quality/strict-baseline.json` is shared, so it was not edited. `pnpm strict` fails with "the baseline is stale" until someone runs `pnpm strict:update`.
- Nothing was checked in a real browser. jsdom has no layout, so drag geometry and auto-scroll are tested against stubbed rectangles.
- Observed in jsdom, not changed: ArrowUp and ArrowDown pressed on a row's menu button never reach the panel's key handler (Base UI takes them), so vertical keyboard movement does not work from that column.
- `src/components/examples/c-filters-*.tsx` still have violations; they were treated as outside this group.
