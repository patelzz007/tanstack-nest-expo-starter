# Strict and covered: summary

## What was wrong

| Problem                                                     | Root cause                                                                         | Fix                                                                                                                                                              |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| About 3,300 strict violations                               | Vendored ReUI/shadcn code relied on casts, `!`, `typeof` and inferred return types | Types corrected at their source; values narrowed with Zod and `instanceof`; explicit return types                                                                |
| Casts around React context                                  | One context cannot carry each caller's data type                                   | `createEventCalendar`, `createGantt` and `createCascader` factories; data grid passes its typed context through `render()`; filters hooks return the widest type |
| About two thirds of statements and half of branches covered | Most component behaviour and examples were only rendered, never used               | Behaviour tests; unreachable code deleted                                                                                                                        |
| Updating vendored code would overwrite edits                | No record of the untouched upstream files                                          | `packages/ui/upstream/` plus a three-way merge (`pnpm upstream:update`)                                                                                          |
| Coverage changed with the calendar date                     | Tests used today's date                                                            | Tests set the date                                                                                                                                               |
| A cascader test failed when run alone or with its file      | It pressed Escape before the flyout had taken focus                                | It waits for focus                                                                                                                                               |
| A region editor branch was covered only sometimes           | No test reliably opened the editor with no value                                   | A test that waits for the editor                                                                                                                                 |
| `c-cascader-8` failed on GitHub's runner                    | The test reopened the popup before it had closed, then asserted without waiting    | It waits for each step; reproduced under load first                                                                                                              |
| Tests timed out under load, breaking the next test too      | Vitest's 5s default is short for whole popup flows                                 | 20s timeout for the UI suite                                                                                                                                     |

## Breaking API changes

- `EventCalendar` and its hooks are typed for plain data by default; typed data uses `createEventCalendar<T>()`.
- Typed Gantt and cascader hooks come from `createGantt<T>()` and `createCascader<T>()`.
- `useDataGrid()` takes no type argument and returns a scope with `render()`; only the `dataGridFeatures` bundle is accepted.
- Filters context hooks take no type arguments.

Components from two calendars must not be mixed; TypeScript does not catch it and it throws at run time.

## Known bugs, not fixed

- Search does not filter in combobox examples 23, 24, 26, 27 and 28.
- The clear control in select examples 21 and 22 cannot be reached by keyboard.
- Filters example 10: a row with no condition in an `or` group matches everything.
- Hover card example 7 labels local time as UTC.
- A rejected file still replaces the current one in `useFileUpload` single-file mode.
- Async cascader requests may not be aborted on unmount (reported, not confirmed).

## Limits of the numbers

- 100% coverage means each line and branch ran, not that every behaviour is asserted.
- The `&&` form has no false-branch counter.
- Some tests replace a component or stub element sizes, because jsdom has no layout.

Per-area detail, with before and after code: the other files in this folder.
