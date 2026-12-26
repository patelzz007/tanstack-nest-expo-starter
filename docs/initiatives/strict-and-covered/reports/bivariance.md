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

## Lint: 81 findings, 33 left

Each left finding would need a contorted rewrite or a behaviour change. The integrator has to decide
how these pass once the ignore entry is removed.

| Where                                                        | Rule                                                          | Why it stays                                                                                                                                                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data-grid.tsx`, `DataGridProvider` (23)                     | `react(refs)`                                                 | Latest-value refs written and read during render, so parts rendered in the same pass see current props. Writing them in an effect would show stale props. The file opts out of React Compiler. |
| `cascader.tsx:1103`                                          | `react(set-state-in-effect)`                                  | Intentional: one committed empty frame makes Base UI reset its highlight.                                                                                                                      |
| `cascader.tsx:1158`, `:2069` (x2)                            | `set-state-in-effect`, `memo-dependencies`, `exhaustive-deps` | Intentional: a new `items` identity one commit after windowing turns on makes Base UI resize its list.                                                                                         |
| `cascader.tsx:1643`                                          | `react(set-state-in-effect)`                                  | Carries out a navigation when its fetch settles. It calls state setters and consumer callbacks, so it cannot run during render.                                                                |
| `cascader-async.tsx:780`, `:821`                             | `react(exhaustive-effect-dependencies)`                       | `store`, `loadKey` and `enabled` are re-run triggers.                                                                                                                                          |
| `data-grid-cell-selection.tsx:1963`                          | `react(exhaustive-effect-dependencies)`                       | `table.store` re-wires the listeners when the table is replaced.                                                                                                                               |
| `cascader-virtual.tsx:75`, `data-grid-table-virtual.tsx:674` | `react(incompatible-library)`                                 | `useVirtualizer` itself. Both already opt out with `"use no memo"`.                                                                                                                            |

`instanceof Function` and `instanceof Array` findings became type guards built on
`z.instanceof`, the idiom the brief names. This has the same cross-realm limit as before.
`createElement` is used in one place because the linter does not see a context captured by a JSX
member name.

## Async abort on unmount: not a bug

`test/cascader-shared.test.tsx` mounts a `Cascader` with a level load, a search and a resolve in
flight and unmounts it: all three signals abort. The `c-cascader-15` test that raised this never
unmounted.

Two things outside this group, not changed: that example's `wait()` helper does not check
`signal.aborted` before adding its listener, so a loader called with an already aborted signal
(possible under StrictMode) keeps its timer; and its test can now use `unmount()`.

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
- `pnpm coverage`: 230 files, 5741 tests pass, 100% statements, branches, functions and lines.
- The first coverage run had one failure, `c-filters-4` "searches the directory page by page" (filters
  use the cascader). It passed alone and in the second full run; the machine's load average was about 139. Treat it as a timing-sensitive test that has not been fixed.
- Not checked in a real browser: the virtualized cascader and the data grid editor.
