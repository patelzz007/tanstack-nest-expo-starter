# @repo/ui-native

The React Native UI kit: low-level, stateless, token-styled components (Uniwind classes on `@repo/tokens`). The web kit is
`@repo/ui`; the rules both share live in `@repo/ui-kit-logic`.

```ts
import { Button } from "@repo/ui-native/components/button";
import { cn } from "@repo/ui-native/lib/cn";
```

| Folder            | What it holds                                                                           |
| ----------------- | --------------------------------------------------------------------------------------- |
| `src/components/` | One component family per file, tests in `__tests__/`. Flat: no subfolders               |
| `src/internal/`   | The parts of the chart, data grid and data table, behind their components. Not exported |
| `src/lib/`        | Hooks and pure rules the components use                                                 |
| `test/`           | Stand-ins for native boundaries (Uniwind, expo-camera, stylesheets)                     |
| `jest/`           | The resolver that runs Reanimated and Worklets on their JavaScript builds               |

Every component of the starter kit's native kit is ported: accordion, alert, alert-dialog, aspect-ratio, attachment,
autocomplete, avatar, avatar-group, badge, bottom-sheet, breadcrumb, bubble, button, button-group, calendar,
calendar-field, calendar-month-grid, calendar-navigator, card, carousel, cascader, chart, checkbox, code-block,
collapsible, color-picker, combobox, command-palette, context-menu, count-badge, cover-image, data-grid,
data-grid-parts, data-table, data-table-card, date-field, date-range-picker, date-selector, detail-list, diagram,
dialog, dropdown-menu, emoji-picker, empty, event-calendar, field, file-type, filter-chip, filters, floating-label,
frame, gantt, hover-card, icon, icon-button, icon-stack, icon-tile, image-carousel, image-resizer, input, input-group,
input-otp, item, kanban, kbd, keyboard-avoiding-view, kpi-stat-card, list-group, list-row, marker, menubar, message,
message-scroller, multi-date-field, native-select, navigation-menu, notification-row, number-field, pagination,
password-input, password-strength-meter, pdf-viewer, phone-input, popover, progress, pulse-dot, qr-code, qr-scanner,
questionnaire, radio-group, range-slider, rating, relative-time, resizable, rich-text-editor, rich-text-view,
scroll-area, scrollspy, segmented-control, select-field, separator, sheet, sidebar, signature-pad, skeleton, slider,
sortable, spinner, stat-tiles, status-badge, stepper, switch, table, tabs, text (`Label` and the other text roles),
text-field, text-link, textarea, time-picker, timeline, timeline-rail, toast, toggle, toggle-group, toggle-mark,
tooltip, trace, tree, tree-branch.

Code blocks draw One Dark Pro on its own dark surface in every theme, light included, in the code face (`font-code`,
JetBrains Mono in the mobile app).

## Tables read from a server

The `DataTable` and the low-level `DataGrid` never sort, filter, search or page rows on the phone (#51, ADR-0055
placeholder): the server does, and the table shows the page it answers.

```tsx
// In the app's application layer, over @repo/query (an app never imports TanStack Query):
const source = useShowcaseDatasetSource("mobile-sections", SECTION_ROWS); // GridQueryPort<DocumentSection>

<DataTable source={source} getRowId={sectionId} columns={SECTION_COLUMNS} searchable pageSize={5} />;
```

- `source` is a `GridQueryPort`; `facets`, `commands` and `serverExport` are optional ports for filter counts, cell
  edits and every-matching-row exports. `filter` adds the caller's own filter; `onQueryChange` tells it the query.
- Loading, refreshing, empty and error are the table's states, announced to screen readers; a failed edit or export is
  announced and offers a retry.
- For the `DataGrid`, `useDataGridSource(source, { sorting, pagination, globalFilter, filter, cursor })` gives the rows
  and the total; pass them to `useTable` with `manualSorting`, `manualFiltering` and `manualPagination` on.
- What changed from the old props: [MIGRATION.md](../ui/docs/data-grid/MIGRATION.md#the-native-datatable-repoui-native).

## Sign-in pieces

Written here for the mobile sign-in screens rather than ported. Like the rest of the kit they hold no auth logic and no
copy: the screens pass every string and the data in.

- `brand-mark`: the product's cube from `@repo/tokens`, as the dark header's app tile (`tile`, with the decorative
  `live` dot) or bare in the theme's text colour (`glyph`). Decorative unless it gets a `label`.
- `auth-sheet`: the frame of a sign-in screen. A dark brand header (mark, product name, one line about the screen) over a
  rounded sheet that holds the screen. Header and sheet scroll together in keyboard-controller's
  `KeyboardAwareScrollView`, which scrolls a focused field and its error line above the keyboard; it pads for the safe
  areas, and asks for light status bar icons while the header sits under the status bar. Needs the app's `KeyboardProvider` and `SafeAreaProvider`.
- `provider-logo`: a sign-in provider's logo from plain glyph data (`SvgGlyph`: a view box and paths, each filled with a
  hex colour or `currentColor`). Brand colours stay as they are; `currentColor` takes the theme's text colour. The kit
  owns only the shape; the providers and their marks live in `@repo/auth`.
- `provider-buttons`: the "Or continue with" block. A labelled divider, then one outline button per provider with its
  logo and written name, two to a row (a lone last one takes the row). `pendingId` puts a spinner on the provider under
  way and makes the others wait; `disabled` turns them all off.

The header's soft circles and outlined square are an owner-approved exception to the design rules, for this header
only (see "Explicit exceptions" in the [project profile](../../rules/project-profile.md#explicit-exceptions)). The
mobile showcase leaves them out (`NOT_SHOWN_MODULES`); the sign-in screens show them.

## Using it in an app

- Depend on `@repo/ui-native` and on the peer dependencies the imported files need: native modules must be the app's one copy.
  The Expo pickers, camera, constants, image and haptics are optional peers until an app imports code that uses them.
- Add `@source "../../../packages/ui-native/src";` to the app's Uniwind stylesheet, or Tailwind never sees the kit's classes.
- A screen that renders `keyboard-avoiding-view`, `sheet`, `bottom-sheet`, `auth-sheet` or anything built on them needs
  `react-native-keyboard-controller`'s `KeyboardProvider`, and `sheet` and `auth-sheet` need
  `react-native-safe-area-context`'s `SafeAreaProvider`, each mounted once in the root layout.
- Set `allowImportingTsExtensions` in the app's `tsconfig.json`: `@repo/tokens` imports its own files with `.ts`.

## Adding a component group

1. Copy each component and its test from the starter kit's `packages/ui-native/src/components` into the same place here.
2. Rename `@workspace/tokens` to `@repo/tokens`, and both `@workspace/ui-kit-logic` and `@workspace/shared` to
   `@repo/ui-kit-logic`. Its README lists the replacements for the starter kit's runtime type checks (use Zod).
3. Remove ADR, rule-number and owner-date references from comments, then `pnpm exec vp fmt packages/ui-native`.
4. Add only the dependencies the new files import: a library in `dependencies`; a native module in `peerDependencies`,
   `devDependencies` and the app that renders it (same version as the app's other Expo SDK packages). An ES-module-only
   package also goes in `ES_MODULE_ONLY_PACKAGES` (jest.config.js).
5. Add a boundary mock to `jest.setup.ts` only when a native module has no JavaScript build under Jest (the starter kit's
   `jest.setup.ts` mocks `react-native-keyboard-controller` this way; add it with the first component that needs it).
6. Run `pnpm --filter @repo/ui-native coverage` and reach 100%. The starter kit covers some branches from other components'
   suites (`*-edges`, `reduced-motion`, `uniwind-resolution`): bring the cases for your components into the files of the same
   name here, and test your own component for anything still missed.
7. Add the component to the list above, and run the root checks.

Lint rules that the starter kit's code can trip:

- No `useMemo` that the React Compiler cannot preserve; drop the memo and let the compiler do it.
- No `[...x].sort()` / `.reverse()` expressions, and no `toSorted` / `toReversed` (Hermes may lack them): copy, then sort as
  its own statement.
- `pnpm strict` bans `never`, `unknown`, `typeof`, casts and the rest. End an exhaustive `switch` without a `default`, so the
  return type makes the compiler check it.

## Checks

- `pnpm --filter @repo/ui-native test`: jest-expo (Vitest cannot load React Native's sources).
- `pnpm coverage` at the root also writes this package's Jest report, and `@repo/quality-gates` holds it to the same
  baseline as the Vitest report. The package is excluded from the Vitest report only.

Hermes lacks several `Intl` objects (`RelativeTimeFormat`, `ListFormat`, `PluralRules`, `DisplayNames`, `Segmenter`). Jest
runs on Node, which has them, so a passing unit test does not show that a device supports the code.
