# Accessibility and localisation

## Purpose

This guide covers how the `DataTable`, the `Spreadsheet` and their features meet WCAG 2.2 AA, and how their words
follow the language on screen (#51, plan 12.3 and 12.4; spec §5.12 and §11). It says what each part does, what a
feature author must do to keep it that way, and which tests prove it.

## Scope

- In scope:
  - the DataTable and every feature under `components/data-table` and `internal/data-grid/features`;
  - the Spreadsheet (`components/spreadsheet`);
  - the cell renderers (`components/data-table-cells`).
- Out of scope:
  - the kit's primitives (Button, DropdownMenu, Dialog, Popover), which bring their own behaviour from Base UI;
  - the phone, which is covered in [NATIVE-COMPATIBILITY.md](NATIVE-COMPATIBILITY.md).
- There is no manual screen-reader pass (Phase 0 answer 57). The proof is automated: axe in jsdom, announcement tests
  and keyboard-only tests. The browser axe suite is described in [TESTING.md](TESTING.md).

## Architecture

### Words: the `dataGrid` label family

Every word the grids show or say lives in one place: the `dataGrid` family of `UiKitLabels`, in all four packs (en, ms,
zh-Hans, ta).

| Piece                                               | Where                                             | What it does                                                                                                                                  |
| --------------------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| ICU catalogues                                      | `src/lib/labels/messages/{en,ms,zh-Hans,ta}.json` | Each catalogue's `dataGrid` block holds the messages: plain strings, or ICU messages with plurals, numbers and `select`.                      |
| `bindDataGridLabels(m, t, listSeparator)`           | `src/lib/labels/data-grid-messages.ts`            | Binds one catalogue to `DataGridLabels`. Plain strings are kept as they are; a label that takes values becomes a function over its message.   |
| `DataGridLabels`                                    | `src/internal/data-grid/grid-labels.ts`           | The family's type: one member per feature (`sorting`, `rowSelection`, `mobileCards`, `spreadsheet` and the rest).                             |
| `useUiKitLabelFamily("dataGrid")`                   | `src/components/ui-kit-labels-provider.tsx`       | Reads the pack under a `UiKitLabelsProvider`, or `null` without one. The DataTable and the Spreadsheet each read it once.                     |
| `localisedGridFeature(labelsOf, build)`             | `src/internal/data-grid/grid-feature.ts`          | Builds a feature from its labels, and carries a `localise(pack)` that builds it again with the pack's words.                                  |
| `useGrid({ labels: pack })`, `localiseGridFeatures` | `src/internal/data-grid/use-grid.ts`              | Rebuilds only the worded parts (configuration, slots, column transforms). The TanStack table, the setup and the starting state stay the same. |

The rules for words:

- The consumer's `labels` option always wins over the pack, word by word.
- Without a provider, a feature uses its `DEFAULT_*_LABELS`. These must equal the English pack (the parity tests).
- Counts go through ICU plurals, so each language counts by its own rules:
  - ms and zh-Hans have only `other`;
  - ta has `one` and `other`;
  - en has `one` and `other`.
- Numbers are grouped: `#` and `{n, number}` give "1,234".
  - A bare `{n}` is not grouped, so a count must never use one.
  - In English code, group counts with `formatRowCount`.
- Lists of names are joined with the language's `listSeparator`, with `thenSeparator` between grouping levels.
- The Spreadsheet's validation refusals (`refusal[code]`, with the column's label) and formula error reasons
  (`errorReasons[reason]`) are in the packs too.

### Announcements: one polite region per view, each message once

- **DataTable.** It has one `aria-live="polite"` region (`data-slot="data-table-announcer"`). Features speak through
  `runtime.announce(message)`.
  - Announcing clears the region first, so the same message said again is heard again.
  - The rows' state is said through the same region (`table/data-state-announcement.ts`): a first load, a failed load,
    and a load that found no rows, each once. The message is taken back once it no longer holds.
  - A refresh stays quiet. The table is `aria-busy` and the note shows, so a refresh never talks over a command's own
    result.
  - The visible loading, refreshing and error messages carry no live role of their own.
  - The grid's choices (the page size, the toolbar's select filter, the filter builder, grouping, pivot and import
    settings) are the kit's `Select` with `announce={false}`, so they add no region of their own. The picked label shows
    on the trigger, which is read as focus returns to it, and the grid says what the pick changed.
- **Search.** It says how many rows match when a search settles. It does not say the same count again when typing
  narrows nothing.
- **Analytics view.** It has its own polite region (`data-table-analytics-status`) for grouping changes.
- **Spreadsheet.** Its status bar is a polite `role="status"` that says every result and refusal. A refused value is
  also the editor's accessible description.
- **Failures.** A failure tied to a control (a row command, a bulk action, a paste) is a `role="alert"` beside that
  control, because a failed write has to interrupt.

### Keyboard and focus

- **Keys.** The keyboard models are in [DATA-TABLE.md](DATA-TABLE.md) (the grid pattern) and
  [SPREADSHEET.md](SPREADSHEET.md) (Excel's keys). In both, the grid is one Tab stop.
  - DataTable: the arrows move between cells; Enter or F2 goes into a cell with several controls; Tab moves between
    those controls; Escape comes back out.
  - DataTable with `editing()`: Enter, F2 or a typed character opens an editable cell's editor. In the editor, Enter
    commits and moves down, Tab commits and moves along the row, and Escape cancels; focus always comes back to the
    cell. Cmd+Z or Ctrl+Z undoes, and Cmd+Shift+Z or Ctrl+Y redoes ([EDITING.md](EDITING.md)).
- **Resizing without dragging** (WCAG 2.5.7). Every resize handle is a focusable `separator` whose value is the width,
  moved by the arrows, Home and End; the column menu's Set width… takes an exact width with a single pointer.
- **No keyboard traps outside modals.**
  - Tab from a DataTable cell leaves the grid.
  - In the Spreadsheet, Tab moves along the row. From the last cell Tab leaves the grid, and from the first Shift+Tab
    does (`tabbedPastEdge` in `use-spreadsheet-controller.ts`). Inside a range Tab cycles, as in Excel, and an arrow
    collapses the range.
  - The group-by popover closes when Tab moves past its last control (`keyboard-only-analytics.test.tsx`).
- **Focus return.** When a menu, popover, dialog or side sheet closes, focus goes back to the control that opened it.
  - A dialog with no trigger (the paste preview) gives focus back to the grid.
  - A confirmation opened from a menu item gives focus back to the menu's button.
  - The column width field ("Set width…", opened from the column menu) gives focus back to that menu's button.
  - When a view change remounts its own switch (table or pivot), the new switch takes focus (`focusOnMountRef`).
- **Cards.** Each "Show more" press moves focus to the first new card, and the count shown is said.

### Forced colours (Windows High Contrast)

Forced colours drop box shadows and backgrounds, and recolour the rest to system colours.

- **Focus.** Every focusable grid part uses `outline-none focus-visible:outline-hidden`.
  - Tailwind 4 compiles `outline-hidden` to a transparent 2 px outline under `forced-colors: active`, which the system
    then draws.
  - `outline-none` alone draws nothing there, so the focus ring would vanish.
- **Selected rows, cells and cards** get `forced-colors:bg-[Highlight] forced-colors:text-[HighlightText]`. Pinned
  cells in a selected row get the same, through `group-data-[state=selected]/row`.
- **Resize lines** are `forced-colors:bg-[CanvasText]`, and `Highlight` while dragged, as is the drag guide; the drag
  readout gets a `CanvasText` border.
- **Pinned edges** get `forced-colors:border-e` (or `border-s`) with `forced-colors:border-[CanvasText]`, because their
  shadow is gone.
- **Column dividers** (`hasBorder`) are shadows too. A cell that scrolls with the table gets a `CanvasText` border; a
  header, a pinned cell and a pinned edge, which stick, get a `CanvasText` line of their own (`forced-colors:before:`),
  which moves with them as a collapsed table's border would not.
- **Cell tones and chart marks** (`cell-style.ts`, the bar, bullet, progress, sparkline and heatmap renderers):
  - soft tones get a `CanvasText` outline;
  - solid tones and marks get `forced-colors:bg-[CanvasText]`;
  - the rails behind marks get a `GrayText` outline.

### Reduced motion

Every transition in a grid folder is behind `motion-safe:`: `motion-safe:transition-colors`, and
`motion-safe:transition-transform` for the group chevrons and the sort arrow. Smooth scrolling is used only without
reduced motion. The row motion (rows fading in and out, gliding after a sort, a status flash) uses the Web Animations
API, in `components/data-table/motion/use-row-motion.ts` only; it checks `prefers-reduced-motion` before every change
and starts nothing under it. The loading bones stop sweeping, and the refreshing line stands still. What the motion
shows is always said or shown another way too: the count of matching rows, the sort, the row status icon and its words.
See DATA-TABLE.md, "Visual design and motion".

### Right to left

- **Direction.** It is the page's, never a pack's. The grids read the nearest `dir`.
  - `useIsRtl(ref)` (`src/hooks/use-is-rtl.ts`) is an external store that is checked again once the element is mounted
    and whenever a `dir` changes.
  - It serves the DataTable's column window and the Spreadsheet when it has no `dir` prop. The Spreadsheet sets no
    `dir` of its own unless given one.
- **Layout** uses logical properties only:
  - `insetInlineStart` and `insetInlineEnd` for pinned cells;
  - `start-0` for the Spreadsheet's row numbers;
  - `border-s` and `border-e`;
  - `rtl:` mirrored shadows and chevrons.
- **Keys.** The arrows swap. A resize handle grows its column toward the column's inline end (`gridResizeSign`), so
  ArrowLeft widens a column in a right-to-left page.

### Rows under windowing

- Every rendered row carries its true `aria-rowindex`.
  - A detail panel's row counts as a row: it gets its own index, the rows after it shift (`belowRowsOf`,
    `shiftedRowIndex`), and `aria-rowcount` includes the panels shown.
- A feature keeps a row mounted outside the window through the `keepMounted` slot (`GridKeepMountedSlot`), so focus
  and a screen reader's place survive a scroll.
  - Example: `rowReorder` keeps the dragged row mounted.
- The phone's cards render in batches (`mobileCards({ batchSize })`, 50 by default), not every row at once.

## Responsibilities

| Who            | Must                                                                                                                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The consumer   | Name the grid (`aria-label` or `caption`); give `rowLabel` to features that name rows (selection, actions), so controls say "Select row Chen", not an id; put the app under `UiKitLabelsProvider` to get its language.   |
| A feature      | Keep its words in a `*Labels` type with English `DEFAULT_*_LABELS`, bound to the packs (below); say results through `runtime.announce`, once; return focus to what opened it; use logical properties and `motion-safe:`. |
| The grid shell | Own the polite region, the row and column indices, the keyboard model, the direction and the rebuild for a language.                                                                                                     |

## How to use it

Put the app under a provider with the language's pack. The grids and every feature then speak that language:

```tsx
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels";

<UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>
  <DataTable source={rows} columns={columns} getRowId={idOf} aria-label="Pelanggan" features={recordsPreset()} />
</UiKitLabelsProvider>;
```

Override a single word with the feature's `labels` option. It wins over the pack:

```tsx
sorting({ labels: { sortHint: "Urut" } });
```

### Binding a feature's words to the packs, step by step

Use these steps for a new feature whose words are still only in `DEFAULT_*_LABELS`. The wiring track's features were
bound this way at integration: `filterBuilder`, `filterChips`, `quickFilters`, `savedViews`, `savedFilters`, `exporting`
and `importing` (with `importReport`, the headings of its error report). `faceting` and `urlState` show no words of their
own, so they have no family.

**1. Give the feature its place in `DataGridLabels`** (`src/internal/data-grid/grid-labels.ts`):

```ts
readonly savedViews: SavedViewsLabels;
```

**2. Add its messages to all four catalogues** (`src/lib/labels/messages/*.json`, under `dataGrid`).

- Plain words are strings.
- Counts use plurals with `#`, never a bare `{count}`.
- Names and other values are ICU arguments.
- Give each language the plural categories it has.

```json
"savedViews": {
  "save": "Save view",
  "saved": "View {name} saved",
  "count": "{count, plural, one {# view} other {# views}}"
}
```

**3. Bind it in `bindDataGridLabels`** (`src/lib/labels/data-grid-messages.ts`). Keep the plain strings as they are,
and make a function of each label that takes values:

```ts
savedViews: {
  ...m.savedViews,
  saved: (name) => t(m.savedViews.saved, { name }),
  count: (count) => t(m.savedViews.count, { count }),
},
```

**4. Build the feature with `localisedGridFeature`.** Anything shared between builds (a store, a cache, an id) is made
outside `build`, because `build` runs again for each language:

```ts
export function savedViews(options: SavedViewsOptions = {}): GridFeature {
  const store = createViewStore(options); // once, shared by every build
  return localisedGridFeature(
    (pack): SavedViewsLabels => ({ ...(pack?.savedViews ?? DEFAULT_SAVED_VIEWS_LABELS), ...options.labels }),
    (labels: SavedViewsLabels): GridFeature => ({
      id: "savedViews",
      requires: [],
      tableFeatures: {},
      config: { savedViews: { labels, store } },
    }),
  );
}
```

A component that reads its words outside the feature (a toolbar part, an editor) reads the family with
`useUiKitLabelFamily("dataGrid")`, or takes the labels from the feature's configuration. It never imports English
directly.

**5. Make the English defaults equal the English pack.** Write counts with `formatRowCount` (grouped, as `#` is), and
use the same words and the same plural forms.

**6. Test it.**

- In `src/lib/labels/__tests__/data-grid-labels.test.ts`, check that `DEFAULT_*_LABELS` equal the English pack for
  every label and for counts 0, 1, 2 and 1,234.
- In `src/internal/data-grid/__tests__/grid-feature-languages.test.tsx`:
  - add the feature to `FEATURES`, so it is checked to build again under the same id;
  - add a line showing that its configuration carries the pack's words;
  - show that the consumer's `labels` still win.
- Add one rendered test in a non-English pack (see `data-table-language.test.tsx`).
- The sweep in `ui-kit-label-families.test.tsx` checks that the family is read.

## How not to use it

- Don't write words inside a component. Don't import English labels into a part that renders under a provider; that
  was the filter editors' bug, where a Malay table showed English filter words.
- Don't say a number with a bare `{count}`: "1234 rows" is ungrouped. Don't build plurals in code
  (`count === 1 ? "row" : "rows"`); ms, zh-Hans and ta count differently.
- Don't add a second `aria-live` region to the DataTable, and don't give a visible message its own `role="status"`
  when the grid already says it: it would be read twice.
- Don't say the same thing again on a change that changes nothing.
- Don't use `outline-none` alone on a focusable part, or a `box-shadow` ring as its only focus mark.
- Don't use `left`, `right`, `ml-*`, `pl-*` or `text-left` in a grid. Use the logical forms.
- Don't use a bare `transition-*` in a grid folder. The motion test finds it.
- Don't `preventDefault` a key the grid did nothing with; that is how the Spreadsheet trapped Tab.

## Dependencies

- `formatMessage` from `@repo/ui-kit-logic` (ICU), through `UiKitLabelsProvider`.
- Tailwind 4's `forced-colors:`, `motion-safe:` and `rtl:` variants.
- Base UI's focus management for menus, popovers and dialogs.
- In tests: `axe-core` (`test/axe.ts`) and Testing Library's `user-event`.

## Examples

| Task                                            | Test that shows it                                                           |
| ----------------------------------------------- | ---------------------------------------------------------------------------- |
| A records table in Tamil                        | `components/data-table/__tests__/data-table-language.test.tsx`               |
| The Spreadsheet's refusals and commits in Malay | `components/spreadsheet/__tests__/spreadsheet-language.test.tsx`             |
| A records task from the keyboard alone          | `components/data-table/__tests__/integration/keyboard-only-records.test.tsx` |
| The grids in a right-to-left page               | `components/data-table/__tests__/integration/right-to-left.test.tsx`         |

## Testing requirements

| Area                               | Tests                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keyboard-only: records             | `__tests__/integration/keyboard-only-records.test.tsx` (search, sort, resize, select, row actions, Tab out, density)                                                                                                                                                                                                                                                                          |
| Keyboard-only: tree                | `__tests__/integration/tree-selection-keyboard.test.tsx`                                                                                                                                                                                                                                                                                                                                      |
| Keyboard-only: grouped rows, pivot | `__tests__/integration/keyboard-only-analytics.test.tsx`                                                                                                                                                                                                                                                                                                                                      |
| Keyboard-only: Spreadsheet         | `spreadsheet/__tests__/spreadsheet-keyboard-flow.test.tsx` (edit, refuse, fill, undo, paste, Tab out); `spreadsheet-selection.test.tsx` (Tab at the edges)                                                                                                                                                                                                                                    |
| Focus return                       | `rows/side-sheet/__tests__/data-table-row-sheet.test.tsx`, `actions/__tests__/data-table-row-actions.test.tsx`, `actions/__tests__/data-table-bulk-bar.test.tsx`, `toolbar/__tests__/data-table-*-menu.test.tsx`, `rows/draft-rows/__tests__/data-table-row-commands.test.tsx`, `spreadsheet-keyboard-flow.test.tsx` (paste preview), `keyboard-only-analytics.test.tsx` (panel, view switch) |
| Announcements said once            | `__tests__/data-table-shell.test.tsx` (the rows' state), `table/__tests__/data-state-announcement.test.tsx`, `toolbar/__tests__/data-table-search.test.tsx` (same count), the keyboard-only tests (every change of the region recorded)                                                                                                                                                       |
| Forced colours                     | `__tests__/data-table-forced-colors.test.tsx`, `spreadsheet/__tests__/spreadsheet-forced-colors.test.tsx` (class presence)                                                                                                                                                                                                                                                                    |
| Reduced motion                     | `__tests__/data-table-motion.test.ts` (a source scan of the grid folders, the Web Animations and the CSS animations), `motion/__tests__/use-row-motion.test.tsx` (nothing starts under reduced motion), `motion/__tests__/use-entrance.test.tsx`                                                                                                                                              |
| Right to left                      | `__tests__/integration/right-to-left.test.tsx`, in the test-only locale `test/rtl-locale.tsx` (`dir="rtl"`, `lang="ar-x-test"`); `virtual/__tests__/data-table-virtualization.test.tsx` (the column window); `hooks/__tests__/use-is-rtl.test.tsx`                                                                                                                                            |
| Words                              | `lib/labels/__tests__/data-grid-labels.test.ts` (parity with English, every family), `internal/data-grid/__tests__/grid-feature-languages.test.tsx` (every feature rebuilds for a pack)                                                                                                                                                                                                       |
| axe                                | Each test above ends with `accessibilityViolations(container)`; every preset has a scan: `presets/__tests__/data-table-presets.test.tsx` (records, minimal), `analytics/__tests__/data-table-analytics-presets.test.tsx` (analytics, pivot), `spreadsheet/__tests__/spreadsheet-ssr-a11y.test.tsx` (the Spreadsheet)                                                                          |

A new feature with words, announcements or focus must add to the matching row before it merges.

## Known limitations

- **Grouped view and pivot.** These are plain tables. Their toggles are Tab stops that Enter and Space operate, but
  the grid's arrow keys (`keyboardNavigation`) do not move between their cells.
- **Forced colours.**
  - A heatmap keeps only its two strongest levels (inverted); lighter levels look alike.
  - A bullet chart's bands are lost.
- **Counts of 1,000 or more.** The English defaults now group them ("1,234 rows"), where they did not before.
- **Start and end.** zh-Hans says start and end as left and right (左, 右), as its readers expect.
- **Column helpers.** The yes/no words of `column-helpers` are still English.
- **The kit's own parts.** The dropdown menu's item transitions and the Skeleton's reveal animation belong to the kit
  primitives, outside the grids' motion rule.
- **Long drags.** During a long drag the kept-mounted run can grow to every row between the dragged row and the window.
- **`aria-rowcount`** counts the detail panels shown, not the panels open on other pages.
- **Analytics announcements.** The analytics view's region is a second polite region, used only for grouping changes.
- **Screen readers.** There is no manual screen-reader pass (answer 57).

## Red Flags & Anti-Patterns

- A visible state message with its own `role="status"` or `role="alert"` when the grid's region already says it.
- A test that finds a control with `focus()` instead of reaching it with Tab and the grid's keys.
- `expect(...).not.toHaveFocus()` after a view change with no check of where focus went.
- A label function that builds an English sentence from parts instead of one ICU message.
- `DEFAULT_*_LABELS` that differ from the English pack.
- A feature store made inside `build`: a language change then starts a new store and loses its state.
- A `useLayoutEffect` that sets state to read the page direction. Read it with `useIsRtl`, an external store.
