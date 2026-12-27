# Group bivariance: `data-grid` and `cascader`

## Method bivariance: removed

All method signatures in both folders are now function-typed properties, so `tsc` checks their
parameters. This closes the two open items in `g1.md` (column meta) and `g5.md` (shared cascader
providers). No cast, `any`, `unknown`, unchecked generic or per-grid factory was needed, and no
example or app needed an edit.

### Column meta

`columnMeta` on a feature bundle is one type for every table, so it can never name a row. TanStack's
global `ColumnMeta<TFeatures, TData, TValue>` can, so the grid now merges into it.

```ts
// before
columnMeta: metaHelper<DataGridColumnMeta<object>>(), // callbacks as methods
// after
declare module "@tanstack/react-table" {
  interface ColumnMeta<...> extends DataGridColumnMeta<TData> {}
}
```

A callback annotated with another row type is now a compile error, and an unannotated `row` is
inferred. A temporary probe file confirmed both.

The stricter types found one real mix-up: the expanded row read `expandedContent` from the context's
table and passed it a row of an unrelated type parameter. It now reads `row.table`.

### Shared cascader providers

- Methods that take a node (`commit`, `navigate`, `navigateAt`, `isBranch`, `isSelectable`,
  `isDisabled`, `isSelected`, `isIndeterminate`, `selectedDescendantCount`) are declared and
  implemented on `CascaderNode<object>`. Most read only `value` and flags.
- Where the node reaches a consumer callback (`selectable`, `onValueChange`, `renderItem`,
  `renderLabel`), the root resolves it against what it holds. A node it holds is passed on
  unchanged; any other is copied, with `data` taken from the held node of the same value.
- `createCascader<T>()` publishes the raw `T`-typed render props; the shared context gets wrapped ones.

One difference in behaviour, by necessity: `data` on a node built outside the cascader and handed to
the shared hooks is no longer forwarded to those callbacks.

### What TypeScript still allows

`CascaderIndex<T>` widens to `CascaderIndex<object>` through the standard library's `Map` and array
types, which TypeScript treats as covariant. Nothing in these folders writes to a widened index.

## Lint: 81 findings, 2 left

Both are `react(incompatible-library)` on `useVirtualizer` (`cascader-virtual.tsx:75`,
`data-grid-table-virtual.tsx:675`). The rule flags the call itself, so it cannot be written another
way without replacing the library. Both already opt out with `"use no memo"`.

How the other design findings were removed:

- `DataGridProvider` no longer touches refs during render. The latest props, table and i18n live in a
  small store: written in an insertion effect, published in a layout effect, read through
  `useSyncExternalStore`.
- The cascader's level swap and its windowing follow-up read committed values from small stores; a
  settled navigation is carried out by a subscriber.
- Effect dependencies that were only triggers are now read by their effects.
- The "frozen while resizing" flags subscribe to the column resizing atom.

One trade-off: a part that renders in the same pass as the provider reads the previous commit, so a
change the parts render (props, i18n labels, plain table options) now costs a second render pass
before paint. Event callbacks alone do not, unless table options are memoized, as before.
`test/data-grid-latest.test.tsx` fails if the parts are not told to render again.

`instanceof Function` and `instanceof Array` findings became type guards built on
`z.instanceof`, the idiom the brief names. This has the same cross-realm limit as before.
`createElement` is used in one place because the linter does not see a context captured by a JSX
member name.

## Async abort on unmount: not a bug

`test/cascader-shared.test.tsx` mounts a `Cascader` with a level load, a search and a resolve in
flight and unmounts it: all three signals abort. The `c-cascader-15` test that raised this never
unmounted.

`c-cascader-15`'s `wait()` now rejects an already aborted signal without starting a timer, with a
test. Its older abort test could use `unmount()`; left as it is.

## Public API changes

- `dataGridFeatures` and `DataGridFeatures` no longer have `columnMeta`.
- Importing the data grid merges `DataGridColumnMeta<TData>` into TanStack's `ColumnMeta`, so these
  optional keys appear on every table's `meta`, unless its features declare their own `columnMeta`.
- `DataGridColumnCellEdit` (`editable`, `parse`, `format`) and `DataGridColumnMeta.expandedContent`
  are function properties, checked against the table's row type.
- `CascaderActionsContextValue` (so also `useCascader`, `CascaderContextValue`): the node methods are
  properties taking `CascaderNode<object>` instead of `CascaderNode<T>`.
- `CascaderRenderContextValue.renderItem` / `renderLabel` are function properties, so a `<T>` value
  no longer widens to `<object>`. The shared `useCascaderRender()` returns wrappers, not the
  functions passed as props.

## Verification

- `pnpm format:check`, `pnpm lint`, `pnpm strict` (no change from the baseline), `pnpm typecheck`: pass.
- `pnpm coverage`: 231 files, 5748 tests pass, 100% statements, branches, functions and lines, no
  change from the baseline.
- `c-filters-4` "searches the directory page by page" failed once under a load average of about 139.
  A debounce and a fake request take over half of `findByRole`'s default second, so that wait is now
  10 seconds. It was not re-run under comparable load.
- Not checked in a real browser: the cascader (virtualized or not) and the data grid. The render
  timing changes above are covered in jsdom only.
