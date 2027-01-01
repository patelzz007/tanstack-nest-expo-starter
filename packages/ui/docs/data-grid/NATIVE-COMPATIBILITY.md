# Data grid native compatibility

## Purpose

The data grid's rules are written once and run on every platform: the web, the server render and the phone. This guide
says which parts the phone (Expo, React Native, the Hermes engine) shares, which stay on the web, how the boundary is
enforced, and what the phone does not do. It covers Phase 12's cross-platform part (spec §7 "Expo and React Native
boundary"; answer 19 "shared logic only"; answer 26 "show whatever the native side can show").

## Scope

| Part                                                                                   | Browser | Server render | Phone   |
| -------------------------------------------------------------------------------------- | ------- | ------------- | ------- |
| `@repo/contracts` grid schemas (`GridQuerySchema`, `GridPageSchema`, the filter tree)  | Yes     | Yes           | **Yes** |
| `@repo/ui-kit-logic` `src/data-grid/**`: the query, selection scopes, keyboard map,    | Yes     | Yes           | **Yes** |
| transactions and history, formulas, CSV and TSV, formatting, money, decimals,          |         |               |         |
| aggregation, grouping, pivot, preferences, the ports and the platform-free adapters    |         |               |         |
| `@repo/ui` `DataTable`, its cells and DOM virtualisation, the spreadsheet (Phases 6–7) | Yes     | Renders       | **No**  |
| and the browser adapters (`localStorage`, `navigator.clipboard`, downloads, XLSX, PDF) |         |               |         |
| `@repo/ui-native` `DataTable`, `DataGrid`, `DataTableCard`                             | No      | No            | Yes     |
| `apps/mobile/src/runtime/grid-preferences-store.ts` (AsyncStorage)                     | No      | No            | Yes     |

The native components keep their own look and controls (answer 19). Since #51 round 2 they read their rows from the
server as the web grid does (ADR-00XX, placeholder number): the native `DataTable` takes a `source: GridQueryPort`,
and a low-level `DataGrid` gets its page from `useDataGridSource`. What changed inside them is listed under
Responsibilities.

## Architecture

```text
            @repo/contracts (grid wire schemas)
                     ▲
   @repo/ui-kit-logic src/data-grid  (domain + ports + platform-free adapters; no React, DOM or I/O)
        ▲                        ▲                                   ▲
 @repo/ui (web)          @repo/ui-native (phone)              apps/mobile/src/runtime
 browser adapters        DataTable · DataGrid · DataTableCard  AsyncStorage PreferencesStore
                         lib/grid-time-zone.ts (AppState adapter for GridTimeZoneSource)
```

Dependencies point inward (hexagonal, ADR-0034). The phone reaches the outside world through the same ports as the web:
`GridPreferencesStore` (AsyncStorage on the phone), `GridTimeZoneSource` (the phone's zone, re-read when the app comes
back to the foreground), `GridClock`, `GridIdGenerator` (React Native has no `crypto.randomUUID`, so the caller supplies
ids) and `GridWarnings`.

## Responsibilities

**The shared domain** owns every rule that must read the same on both platforms: money from integer minor units in any
ISO 4217 currency, numbers and percentages, instants on the viewer's wall clock, the null order of a sort, which rows a
selection holds, and the preferences document with its migrations.

**The native kit** (`@repo/ui-native`) now uses it where it did the same work by hand:

| Native behaviour                                  | Shared rule it uses                                                                       |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Whether a row is selected, and how many are       | `SelectionScope`, `isRowInSelectionScope`, `selectionScopeCount`, `planBulkAction`        |
| Which page, sort, filter and search to ask for    | `GridQuery` (`dataTableQueryOf`), read through `GridQueryPort` (`useGridSource`)          |
| A cell edit, a bulk change                        | `GridCommandPort` with a `gridTransactionCommand` (`set-cells`)                           |
| Where empty values sort                           | The contract's stated null order: last, in either direction (`GridSort.nulls`)            |
| The viewer's zone for dates                       | `GridTimeZoneSource`, with `createNativeGridTimeZoneSource` and `useGridTimeZone`         |
| Money, numbers, percentages and dates in examples | `formatCurrencyValue`, `formatNumberValue`, `formatPercentageValue`, `formatInstantValue` |

The native `DataTable` sorts, filters, searches and pages nothing itself: each is a `GridQuery` to its `source`, whose
page it shows (numbered pages, or `paging="infinite"` over cursors). Its selection is the shared `SelectionScope`
(`selection`/`onSelectionChange`; the `selectAllPages` boolean is gone): "every matching row" is the query with its
exclusions, reset when the filters or the search change, and a bulk action on more than the page asks for the count
first. Facet counts come from an optional `facets` port, edits go to an optional `commands` port, and an export of
every matching row goes through `serverExport` (the consumer's API; the showcase's writes CSV on the server). Its
`storage` prop is still the synchronous `DataTableStorageAdapter`; the async `GridPreferencesStore` is for the shared
preferences use cases.

**The app** (`apps/mobile`) owns its showcase's application layer (`features/showcase/application/`, the only
showcase code that knows `@repo/query`: the read, facet, command and export calls of the `/showcase-datasets` API, whose
`mobile-*` datasets hold the rows the phone once kept inline) and the phone's adapters: `phoneGridPreferencesStore` keeps each grid's preferences in
AsyncStorage (already a dependency: `phone-adapters.ts` keeps the query cache in it) under the `repo.data-grid.preferences:` prefix. SecureStore is
not used: preferences are not secret, and the keychain caps a value near 2 KB on some phones.

## How to use it

```tsx
import {
  CurrencyFormatSpecSchema,
  formatCurrencyValue,
  formatInstantValue,
  formatResultText,
  resolveDisplayRegion,
} from "@repo/ui-kit-logic";
import { useGridTimeZone } from "@repo/ui-native/lib/grid-time-zone";

const MONEY = CurrencyFormatSpecSchema.parse({ negative: "tone" });

function OrderCells({ totalSen, placedAt }: { readonly totalSen: number; readonly placedAt: number }) {
  const region = resolveDisplayRegion({ locale: "en-MY", viewerTimeZone: useGridTimeZone() });
  return (
    <>
      <Text>{formatResultText(formatCurrencyValue(totalSen, "MYR", MONEY, "en-MY"), "—")}</Text>
      <Text>{formatResultText(formatInstantValue(placedAt, "dateTime", region), "—")}</Text>
    </>
  );
}
```

Preferences on the phone:

```ts
import { handleGridPreferencesCommand, loadGridPreferences, consoleGridWarnings } from "@repo/ui-kit-logic";

import { phoneGridPreferencesStore } from "../runtime/grid-preferences-store";

const ports = { store: phoneGridPreferencesStore, warnings: consoleGridWarnings };
const saved = await loadGridPreferences(ports, { gridId: "orders" }, ["customer", "total"]);
```

## How not to use it

- Do not import `@repo/ui` (or `react-dom`, Base UI, the web router) from native code: lint refuses it (`NO_DOM`).
- Do not format money with `toFixed`, `Number(x) / 100` or a hand-built `Intl.NumberFormat`: pass minor units to
  `formatCurrencyValue`.
- Do not read `Intl.DateTimeFormat().resolvedOptions().timeZone` in a component: take the zone from a
  `GridTimeZoneSource`, so a moved phone and a test both work.
- Do not call `toSorted`, `toReversed` or `toSpliced`, or `Intl.PluralRules`, `RelativeTimeFormat`, `ListFormat`,
  `DisplayNames`, `Segmenter` or `Locale`, in code the phone runs.

## How the boundary is enforced

| Rule                                                                                                | Where                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui-kit-logic/src/data-grid` imports no React, React Native, TanStack adapter, kit or `@repo/query` | `vite.config.ts`, the data grid domain block (ADR-0034)                                                                                                                             |
| No browser global (`window`, `document`, `navigator`, web storage, animation frames,                | `vite.config.ts` `BROWSER_ONLY_GLOBALS`, for `packages/{contracts,ui-kit-logic}/src`                                                                                                |
| observers, `Blob`, `File`, `FileReader`, `Worker`, …) in the shared packages                        |                                                                                                                                                                                     |
| No `toSorted`, `toReversed`, `toSpliced`, and no Intl service Hermes lacks, in phone code           | `vite.config.ts`, the Hermes block; it now covers `packages/ui-kit-logic/src` too                                                                                                   |
| Native code imports no web kit or DOM; web code imports no React Native                             | `NO_DOM`, `NO_NATIVE`                                                                                                                                                               |
| Every rule above refuses and allows what it should, file by file                                    | `packages/quality-gates/src/__tests__/lint-boundaries.test.ts`                                                                                                                      |
| The domain barrel and the grid contract load and run with no DOM, in a Hermes-like runtime          | `packages/ui-native/src/lib/__tests__/shared-grid-domain.test.ts`, `apps/mobile/src/runtime/__tests__/shared-grid-domain.test.ts`, with `packages/ui-native/test/hermes-runtime.ts` |
| The number formatters on Hermes's `Intl`                                                            | `packages/ui-kit-logic/src/data-grid/format/__tests__/hermes-number-format.test.ts`                                                                                                 |

The Hermes-like runtime takes Node's `toSorted`, `toReversed` and `toSpliced` away and cuts `Intl` down to `Collator`,
`DateTimeFormat`, `getCanonicalLocales` and a `NumberFormat` that refuses `signDisplay: "negative"` and has no
`formatToParts`. Jest runs on Node, which has all of these, so without it only a phone would see the crash.

## Hermes notes

From Hermes's own sources (`lib/Platform/Intl/PlatformIntlApple.mm`, `java/com/facebook/hermes/intl/DateTimeFormat.java`):

- **`Intl.NumberFormat.formatToParts` is not implemented on iOS.** The shared formatters call `format()` only: a
  negative's text without its minus is the magnitude written with the `auto` sign display.
- **`signDisplay` accepts only ES2020's values** (`auto`, `never`, `always`, `exceptZero`). The formatters ask for
  ES2023's `negative` (never "-0"); where the engine refuses it, the cache builds the formatter again with `auto`, and a
  value that rounds to the zero text is written as zero, so no "-0" appears either way.
- **On iOS, `notation: "compact"` and `signDisplay: "exceptZero"` are accepted but not applied** (NSNumberFormatter
  has neither), and `narrowSymbol` is written as `symbol`. A compact cell reads in full; a change reads without its "+".
- **A bigint is passed to `Intl` as its exact decimal string.** Node formats it exactly; Hermes reads it as a number.
- **`Intl.DateTimeFormat` takes `timeZone` and `timeZoneName: "longOffset"`** on both platforms, which is what
  `@date-fns/tz` uses to place an instant on a zone's wall clock, so dates need no fallback. `resolvedOptions().timeZone`
  is the phone's zone. The zone list is the platform's own, so a very new zone name may be missing on an old phone.
- **Not implemented: `Intl.PluralRules`, `RelativeTimeFormat`, `ListFormat`, `DisplayNames`, `Segmenter`, `Locale`.**
  Lint refuses them in phone code. `intl-messageformat` (the i18n packs) needs `PluralRules` only for a plural message.

## What the phone does not support

- **The spreadsheet** (Phases 6–7: cell editing, fill, the formula bar): no native spreadsheet (answer 19). The formula
  engine, the keyboard map and the transactions are shared and run on the phone, but no native view drives them.
- **XLSX and PDF export.** ExcelJS and jsPDF (answer 6, loaded with `import()` only when a file is made) are the web's
  (Phase 10). The native `DataTable` keeps its own exports: CSV, JSON, Excel-compatible `.xls` and, for "PDF", a
  print-ready HTML document, until someone asks for a native PDF (answers 6 and 19).
- **The web `DataTable`'s views and renderers**: the native grid keeps its own TanStack feature bundle
  (`dataGridFeatures`) and its own cells. No native view lays out grouping, aggregation or pivot results; one that does
  reads them from the server's analytics endpoint, as the web does.
- **Local sorting, filtering and search.** No native table sorts, filters or searches rows on the phone (ADR-00XX).

## What the native table needs to read the API

The owner decided that sorting, filtering and search always run on the server, whatever the row count (ADR-0054). The
web `DataTable` does it through a `source`, a `GridQueryPort`. The phone's `DataTable` has no such path yet: its server
mode (`pagination: { mode: "server", ... }`) hands each sort, page and search to the parent through callbacks, and its
client mode still sorts and filters in JavaScript. It is not migrated (accepted for #51). To give it a source path:

1. **A `source` prop of type `GridQueryPort<TRow>`** (`@repo/ui-kit-logic`), as the web table has, exclusive with
   `data`. The native table keeps its own TanStack feature bundle; with a source it runs it in manual mode
   (`manualSorting`, `manualFiltering`, `manualPagination`) with `rowCount` from the page's `total`.
2. **One grid query from its state.** The web table's `gridQueryOf` (`packages/ui/src/internal/data-grid/source/`)
   turns sorting, the filter tree, the search and the page into a `GridQuery`; it is React-free, so it moves to
   `@repo/ui-kit-logic` and both tables use it. The native select filters map to `in` conditions.
3. **The read side**, as `useGridSource` does on the web: latest query wins, the one before is cancelled, `peek` shows
   what the cache holds at once, and `watch` follows a port that can. It moves to `@repo/ui-kit-logic` too, or the
   native package gets its own copy of the hook over the same port. There is no server render on the phone, so
   `preload` is never read there.
4. **An adapter in the app**: `apps/mobile` builds the port with `@repo/query`'s `createGridQueryAdapter` and
   `showcaseDatasetSource` (or `gridEndpointSource` for its own endpoints), as the admin does; the native package never
   imports `@repo/query`.
5. **Then remove client mode**, as the web table did, and the phone has one query semantics: the API's.

## Dependencies

No new dependency. The phone uses `@repo/ui-kit-logic` (with `zod`, `date-fns`, `@date-fns/tz`, `big.js`), `react-native`'s
`AppState`, and the app's existing `@react-native-async-storage/async-storage`.

## Examples

The mobile showcase (`apps/mobile/src/features/showcase/examples/`):

- `data-table/data-table-15.tsx`, "Shared Formatting": a native `DataTable` of orders in MYR from sen, discounts, order
  times on the phone's clock, and an unpriced order the server sorts last in either direction.
- `data-table/data-table-2.tsx` (search and facet-counted filters), `-4` (every matching row, confirmed), `-6` (edits
  through the command port), `-11` (loading, empty and error from the source) and `-13` (a list that grows by cursor):
  the native `DataTable` over the `mobile-*` showcase datasets.
- `data-grid/data-grid-35.tsx`, "Shared Formatting": a native `DataGrid` of product lines with revenue, margin, update
  times and a footer total.
- The data grid examples' sample people and records write their dollar amounts with `formatCurrencyValue`.

## Testing requirements

- A shared module that the phone runs passes the Hermes-like runtime (`withHermesRuntime`) in a native Jest test when it
  uses arrays' copy methods, `Intl` or a global.
- A new lint rule for phone code has refusal and allowance rows in `lint-boundaries.test.ts`.
- Native and app coverage stay at 100% (`pnpm --filter @repo/ui-native coverage`, `pnpm --filter @repo/mobile coverage`).

## Known limitations

- Not verified on a device by this phase: the Hermes notes come from Hermes's sources and a simulated runtime under
  Jest. A device check of a currency cell, a negative in parentheses and a date in two zones is still worth doing.
- A native bulk action on "every matching row" receives only the rows on screen; a caller that acts on all of them
  takes the query from `onQueryChange` and the exclusions from `onSelectionChange` (the showcase's
  `useShowcaseBulkTarget` reads the rows back from the API).
- A row reorder on the native `DataTable` is reported, not kept: the order is the server's, so an app sends the move
  (a position field the server sorts by).
- The native `DataTable`'s `storage` prop stays synchronous; the AsyncStorage store serves the shared preferences use
  cases, not that prop.

## Red Flags & Anti-Patterns

- A `.web.tsx`/`.native.tsx` pair that duplicates a rule the domain already has.
- A shared module that reads `window`, `document` or `navigator` "only when it exists": take a port instead.
- A native component that builds `new Intl.NumberFormat(...)` for a money cell.
- A test of shared code that passes on Node only because Node has what Hermes lacks.
- Preferences in SecureStore, or a grid's keys in AsyncStorage without the grid prefix.
