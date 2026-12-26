# g2-rest: time-picker, svgs, file-type, sidebar, command, drawer, slider, icon-stack, alert-dialog, input-otp

## Numbers

Strict violations in the group (from `quality/strict-baseline.json`, then `pnpm strict`):

| Kind          | Source before | Tests before | After |
| ------------- | ------------- | ------------ | ----- |
| return-type   | 44            | 0            | 0     |
| non-null      | 21            | 0            | 0     |
| numeric-index | 18            | 3            | 0     |
| typeof        | 13            | 0            | 0     |
| cast          | 11            | 1            | 0     |
| as-const      | 6             | 1            | 0     |
| is-array      | 2             | 0            | 0     |
| **Total**     | **115**       | **5**        | **0** |

Coverage of the group's source files, running only the group's tests:

| Metric     | Before           | After          |
| ---------- | ---------------- | -------------- |
| Statements | 77.01% (697/905) | 100% (921/921) |
| Branches   | 63.35% (548/865) | 100% (866/866) |
| Functions  | 76.56% (183/239) | 100% (242/242) |
| Lines      | 80.2% (640/798)  | 100% (820/820) |

## Recurring problems

### 1. `!` and `[0]` on indexes that are in range by construction (time-picker)

Root cause: the time grid was three plain arrays, so every read by position was `T | undefined`. Every axis is evenly spaced from 0, so the value is arithmetic on the position.

```ts
// before
hour: grid.hours[Math.floor(index / (minutes * seconds))]!,
// after  (TimeAxis = { values, step })
hour: Math.floor(index / perHour) * hours.step,
```

A `?? 0` fallback would have added branches that no test can reach. The same change turned the linear `lastAtOrBelow` search into one division.

### 2. Casts that restored a type lost earlier

Root cause: a value was widened, then asserted back. The fix keeps the type where it is known. Picker options now carry their own `filter` and `order`, built where the unit is known.

```ts
// before
type === 'period'
  ? { period: option.value as TimePickerPeriod }
  : { [type]: option.value as number };
// after
nearestEnabled(grid, target, option.filter);
```

`nearestEnabled` was restructured the same way: choose `takeAhead`, then narrow with `time &&`, with no `as TimePickerTime`.

### 3. `as React.CSSProperties` for custom properties (sidebar, icon-stack, file-type)

```ts
interface SidebarStyle extends React.CSSProperties {
  '--sidebar-width'?: string;
}
const wrapperStyle: SidebarStyle = { '--sidebar-width': SIDEBAR_WIDTH, ...style };
```

A declared interface still type-checks the known properties.

### 4. Runtime `typeof` and `Array.isArray`

`instanceof Function` for refs and state updaters, `instanceof Object` for the sidebar tooltip, `z.string().safeParse` for file-type's `ReactNode` label, `[current].flat().length` for the slider thumb count, and a small `instanceof Array` guard in command.

### 5. `record[key]!` after an own-property check (file-type)

One `lookup(record, key): T | undefined` helper replaces each `has(...)` plus `!` pair. Splits that needed `[0]!` became `replace(/[?#].*$/s, "")`. The extension-name list is filtered through a type predicate instead of `Object.keys(...) as`.

## Dead code removed

- `input-otp`: `inputOTPContext?.slots` became `inputOTPContext.slots`. The library creates the context with `{}`, so it is never nullish.
- `time-picker`: the initial no-op in `useRef(() => {})` was always replaced before use. The ref now starts as `null`.

## Behaviour notes

- A `bigint` child of a `CommandItem` is now part of its search text. React already renders it, but the old `typeof` check dropped it.
- `FILE_TYPE_CATEGORIES` is now an explicitly typed tuple with the same members and order. The names are written twice (type and value), which is the cost of dropping `as const` and keeping the exact type.

No other bugs found.

## Not finished, or for a human

- `pnpm strict` exits 1 with "the baseline is stale" because counts went down. `quality/*.json` belongs to the integrator: run `pnpm strict:update` (and `pnpm coverage:update`) after merging the groups. `pnpm check` cannot pass until then. `pnpm coverage` was not run.
- Return types: the checker only counts declarations with an `export` modifier. Explicit return types were also added to the functions exported through `export { ... }` lists in sidebar, command, drawer, slider, icon-stack, alert-dialog and input-otp. Internal helper functions and inline callbacks still rely on inference.
- The command test for "keeps the search text" composes Base UI's `Portal`, `Positioner` and `Popup` inside `Command`. That is the only way Base UI sends the `item-press` reason the guard handles; `Command`'s own exports never render a popup.
