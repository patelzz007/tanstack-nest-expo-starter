# Strict and covered: summary

## What was wrong

| Problem                                                     | Root cause                                                                                              | Fix                                                                                                                                                              |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| About 3,300 strict violations                               | Vendored ReUI/shadcn code relied on casts, `!`, `typeof` and inferred return types                      | Types corrected at their source; values narrowed with Zod and `instanceof`; explicit return types                                                                |
| Casts around React context                                  | One context cannot carry each caller's data type                                                        | `createEventCalendar`, `createGantt` and `createCascader` factories; data grid passes its typed context through `render()`; filters hooks return the widest type |
| About two thirds of statements and half of branches covered | Most component behaviour and examples were only rendered, never used                                    | Behaviour tests; unreachable code deleted                                                                                                                        |
| Updating vendored code would overwrite edits                | No record of the untouched upstream files                                                               | `packages/ui/upstream/` plus a three-way merge (`pnpm upstream:update`)                                                                                          |
| Coverage changed with the calendar date                     | Tests used today's date                                                                                 | Tests set the date                                                                                                                                               |
| A cascader test failed when run alone or with its file      | It pressed Escape before the flyout had taken focus                                                     | It waits for focus                                                                                                                                               |
| A region editor branch was covered only sometimes           | No test reliably opened the editor with no value                                                        | A test that waits for the editor                                                                                                                                 |
| `c-cascader-8` failed on GitHub's runner                    | The test reopened the popup before it had closed, then asserted without waiting                         | It waits for each step; reproduced under load first                                                                                                              |
| Tests timed out under load, breaking the next test too      | Vitest's 5s default is short for whole popup flows                                                      | 20s timeout for the UI suite                                                                                                                                     |
| Lint skipped component sources (669 findings)               | Components declared inside other components, refs and clocks read during render, state set from effects | Code restructured; lint now covers `packages/ui/src`                                                                                                             |
| Format skipped UI sources; style was single quotes          | Formatter ignore list and settings                                                                      | Double quotes, 130 columns, everywhere                                                                                                                           |
| Hydration warning on `<body>`                               | A browser extension adds attributes before React loads                                                  | `suppressHydrationWarning` on `<body>` only                                                                                                                      |
| `/components` showed JSON when opened directly in dev       | Vite resolved the URL to `components.json`                                                              | `.json` removed from the resolve extensions                                                                                                                      |
| Column and cascader callbacks were not variance-checked     | Method signatures allow bivariance                                                                      | Function-typed properties; values resolved against their typed owner                                                                                             |

## Breaking API changes

- `EventCalendar` and its hooks are typed for plain data by default; typed data uses `createEventCalendar<T>()`.
- Typed Gantt and cascader hooks come from `createGantt<T>()` and `createCascader<T>()`.
- `useDataGrid()` takes no type argument and returns a scope with `render()`; only the `dataGridFeatures` bundle is accepted.
- Filters context hooks take no type arguments.

Components from two calendars must not be mixed; TypeScript does not catch it and it throws at run time.

- Column meta is typed by merging into TanStack's `ColumnMeta`; `dataGridFeatures` has no `columnMeta`. Importing the grid adds its optional `meta` keys to every TanStack table without its own `columnMeta`.
- Cascader node methods take `CascaderNode<object>`; the cascader uses its own `data` for a value, not the caller's.
- Sizes read `5 MB`, not `5MB`.

## Left as they are

These need a design decision, or are not defects.

- `Timeline` accepts `onValueChange`, but nothing inside it can change the step.
- Arrow keys on a filter row's menu button open the menu (the standard menu-button pattern).
- `DateSelector` calls `onChange` on mount; callers may rely on it.
- `c-hover-card-7` shows the current time under "Last deployed".
- A `DateSelector` with no `value` prop may drop typed text on blur (read from the code, not tested).
- `react/incompatible-library` is off for the two files that call `useVirtualizer`: the rule flags the library call itself.
- `CascaderIndex<T>` still widens to `<object>`, as TypeScript treats arrays and maps as covariant.
- 8 vendored files differ from upstream in ways the evidence cannot attribute ([review](upstream-review.md)).

## Limits of the numbers

- 100% coverage means each line and branch ran, not that every behaviour is asserted.
- The `&&` form has no false-branch counter.
- Some tests replace a component or stub element sizes, because jsdom has no layout.

Per-area detail, with before and after code: the other files in this folder.

- Every page of admin, web and docs was loaded in headless Chrome with no console errors; the pages were not clicked through there.
- Mobile is tested by Jest rendering only, not on a device or simulator.
