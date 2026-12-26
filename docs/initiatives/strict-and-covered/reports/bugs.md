# Group bugs: the known bugs the other groups left

Every fix has a test that failed before it, except where a row says otherwise.

## Fixed

| Where                                       | Bug                                                                             | Fix                                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `c-combobox-23`, `-24`, `-26`, `-27`, `-28` | Search never narrowed the list                                                  | Lists are rendered from filtered groups; `searchText` is searched where the data has it |
| `c-select-21`, `-22`                        | The clear control was a `div` inside the trigger, out of reach of the keyboard  | A `button` beside the trigger; focus returns to the select after clearing               |
| `c-filters-10`                              | A rule with nothing to test counted as a match, so under `or` every deal passed | Such rules, and groups made only of them, are left out                                  |
| `c-hover-card-7`                            | Local time under a "UTC" label                                                  | Formatted through `TZDate(…, "UTC")`                                                    |
| `useFileUpload`, single mode                | A rejected file dropped the current one                                         | The old preview is released only when a file is accepted                                |
| `formatBytes`                               | `512Bytes`; no unit from 1024^9                                                 | A space before every unit; the largest unit is kept                                     |
| `c-filters-1`, `-4` tests                   | "not wrapped in act(...)" warnings                                              | The sleeps run inside `act`; the file now fails on any `console.error`                  |
| Gantt and event calendar recurrence         | `UNTIL=20260230` became 2 March; `T240000` became the next day                  | Both throw the recurrence error                                                         |
| Code block                                  | A failed highlighter load stayed cached until reload                            | The rejected promise is dropped                                                         |
| `DateSelector`                              | `baseYear` and `yearRange` did nothing                                          | They set the window when neither `minYear` nor `maxYear` is given                       |
| `DateSelector`                              | A half-typed year (`01/15/202`) was reported as a date                          | Typed dates must fall in 1900 to 2100, like typed years                                 |
| `DateSelector`                              | Typing a date did not move the calendar                                         | It shows the typed month                                                                |

Behaviour that changes with these: sizes read `5 MB` instead of `5MB`, including in upload errors; `useFileUpload` no longer
reports an empty list just before a replacement; an unfinished rule in `c-filters-10` now narrows an `or` group to its other
rules (two expected counts in the old tests changed with it).

## Lint

The changed component sources are clean with `packages/ui/src/components/**` removed from `ignorePatterns` in a temporary
config. That meant also fixing older findings in them: module-level helpers and table columns, `toSorted`, shadowed names, a
loop condition, and two impure calls during render.

## Not fixed: not a bug, or not reproduced

- **`Timeline` `onValueChange` never fires.** Nothing in a Timeline is interactive, and its doc comment says so. A trigger
  would be a new feature; removing the prop changes the public type. Needs a decision.
- **`Sortable` reports `over: null` when dropped in place.** Not reproduced: keyboard and mouse drops in place both report
  the item. The proposed cause does not hold, because `DragOverlay` puts its children in a no-op drag context.
- **Arrow keys on a filter row's menu button** open the menu. That is the ARIA menu button pattern.
- **`DateSelector` calls `onChange` on mount.** A consumer may rely on it to learn the default period and operator.
- **Code block line cache** evicts by insertion order. A cache policy, not a wrong result.
- **Cascader** async abort and typed providers, and **data grid** column meta: outside this group.

## Seen, left for a human

- `c-hover-card-7`: the second row shows the current time, not the deploy time, under "Last deployed". It may be meant as
  "now"; the label does not say.
- `DateSelector` without a `value` prop discards typed text on blur and never selects it, though `onChange` reports it.
  Read from the code, not tested.

## Checks

`pnpm coverage` (100% of statements, branches, functions and lines; 5789 tests), `pnpm test`, `pnpm lint`,
`pnpm format:check`, `pnpm typecheck`, `pnpm strict` (no change from the baseline) and `pnpm build` pass.

One earlier run of the paged directory search in the `c-filters-4` test failed on a 1 s wait. The waits in the two paged
search tests are now 10 s; they then passed three times under CPU load and in the full runs.

In headless Chrome, on the admin examples pages: `c-select-21` and `-22` clear with Enter and with Space, the list stays
closed and focus returns to the select; `c-combobox-28` filters and keeps its group label.

## Not verified

The other four combobox examples and the other fixes were not tried in a browser. No screen reader was used.
