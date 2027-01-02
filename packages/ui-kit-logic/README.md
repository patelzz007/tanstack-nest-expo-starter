# @repo/ui-kit-logic

What the web kit (`@repo/ui`) and the native kit (`@repo/ui-native`) share, so both lay out, validate and serialise the same way.
Plain TypeScript: no React, no React Native. It depends on `date-fns`, `zod`, `intl-messageformat` and `@repo/contracts`.

| Folder                    | What it holds                                                                                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gantt/`                  | Ranges, the time axis, rows and lanes, bars, baselines, dependencies, recurrence, the Gantt's copy                                                               |
| `event-calendar/`         | View ranges, occurrences and recurrence, packing overlapping events, the calendar's copy                                                                         |
| `filters/`                | The query model (rules, groups, operators by value type), drafts, dates, serialisation, copy                                                                     |
| `table/`                  | The old web DataTable's rules only the old code uses (edit history, day filters, pivot, query, row moves); deleted in plan 13.6                                  |
| `data-grid/`              | The data grid's domain (#51): the query value object, ports and adapters, feature registry, ids, events, lifecycle, state precedence                             |
| `data-grid/preferences/`  | Versioned grid preferences, their migrations and reconciliation, and personal saved views (commands and queries)                                                 |
| `data-grid/csv/`          | CSV and TSV for the data grid: a streaming parser, dialect detection, a guarded writer, clipboard                                                                |
| `data-grid/security/`     | The grid's one formula-injection guard, for every file it writes (CSV, TSV, XLSX)                                                                                |
| `data-grid/formulas/`     | The formula engine: A1 grammar, id-bound references, evaluation, dependency order and `#CYCLE!`, fill                                                            |
| `data-grid/decimal/`      | `GridDecimal`, exact decimals over big.js, and the rounding modes                                                                                                |
| `data-grid/money/`        | `Money` in integer minor units, currency units and the minor-unit lookup port                                                                                    |
| `data-grid/format/`       | Cell formatting: numbers, any ISO 4217 currency, percentages, dates in the viewer's zone, patterns, conditional rules, KPIs                                      |
| `data-grid/aggregation/`  | Measures, aggregators and their registry, aggregate values, the server aggregation contract                                                                      |
| `data-grid/grouping/`     | Group keys, multi-level grouping with subtotals and totals, expand and collapse, the in-memory aggregation source                                                |
| `data-grid/pivot/`        | The versioned pivot configuration and the pivot engine                                                                                                           |
| `data-grid/selection/`    | The data grid's cell selection (ranges, navigation, pinned regions) and row selection scope (picked or all matching)                                             |
| `data-grid/keyboard/`     | The spreadsheet key map as data, Cmd on macOS and Ctrl elsewhere, the resolver and the generated key table                                                       |
| `data-grid/transactions/` | Spreadsheet commands, atomic transactions with inverses, undo history, server sync, fill, paste and edit sessions                                                |
| `data-grid/export/`       | The table document, the export command and handler, and the JSON, XLSX, PDF and CSV writers                                                                      |
| `data-grid/import/`       | Import limits, content sniffing, the JSON, XLSX and text parsers, mapping, inference, validation and the error report                                            |
| `data-grid/native-table/` | The list-table rules the native DataTable shares: column ids, selection, pagination, saved preferences, export text, copy, clipboard text                        |
| `spreadsheet/`            | The old Spreadsheet's cell addresses and formulas, superseded by `data-grid/formulas/`; deleted in plan 13.6                                                     |
| `kanban/`                 | Moving cards and columns                                                                                                                                         |
| `file-type/`              | The file-type table and how a name or MIME type resolves to one                                                                                                  |
| `emoji-search/`           | Emoji search                                                                                                                                                     |
| `time/`                   | Units of time, UTC instants, wall clocks in a zone, calendar dates (`LocalDate`), `DisplayRegion`                                                                |
| `rich-text/`              | The rich-text document (ProseMirror/Tiptap JSON) and its schema, `DataValue`                                                                                     |
| `image-resize/`           | Drag-to-resize geometry                                                                                                                                          |
| `media/`                  | Picking one rendition of an image                                                                                                                                |
| `pdf/`                    | PDF file checks, names and failure reasons, and a text-only PDF writer for demos and tests. The jsPDF table renderer is the entry `@repo/ui-kit-logic/table-pdf` |
| `qr/`                     | QR encoder and SVG path                                                                                                                                          |
| `i18n/`                   | Formatting one ICU message, and checking a translated catalogue against English                                                                                  |
| `money/`                  | Currency codes and their minor-unit exponents                                                                                                                    |
| `entity-avatar/`          | The tint of a name's monogram                                                                                                                                    |
| `list/`                   | `itemAt`, `mapValue`, `requireMapValue`, `applyStateUpdate`, `LIST_SLOT_INDEX`                                                                                   |
| `browser/`                | `isBrowserRuntime`                                                                                                                                               |

Import everything from the one entry point:

```ts
import { createFilterQuery, itemAt, type GanttEvent } from "@repo/ui-kit-logic";
```

## Porting from the starter kit

Replace `@workspace/ui-kit-logic` and `@workspace/shared` imports with `@repo/ui-kit-logic`. The starter kit's runtime
type-check helpers are not here. Use these instead:

| Removed                | Use                                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `isStringPrimitive`    | `z.string().safeParse(value)`, then `.data`                                                               |
| `isNumberPrimitive`    | `z.number().safeParse(value)`. It rejects `NaN` and infinity; add `z.nan()` in a union if those must pass |
| `isBooleanPrimitive`   | `value === true \|\| value === false`                                                                     |
| `isBigIntPrimitive`    | `z.bigint().safeParse(value)`                                                                             |
| `isArrayValue`         | `z.instanceof(Array).safeParse(value)`                                                                    |
| `isFunctionValue`      | `z.instanceof(Function).safeParse(value)`                                                                 |
| `toValueList`          | The same `z.instanceof(Array)` check, in a guard typed for the union at hand                              |
| `isJsonPrimitive`      | A zod schema of the primitives the union holds                                                            |
| `hasGlobalValue`       | `globalThis.name !== undefined`                                                                           |
| `hasGlobalConstructor` | `globalThis.Name !== undefined`                                                                           |
| `RuntimeValue`         | The union or generic the code really takes (`object` for a consumer's payload)                            |
| `DAY_MS`               | `MS_PER_DAY`                                                                                              |

When the other side of a branch must narrow too, wrap the schema in a guard typed for that union:

```ts
function isRawRecurrence(recurrence: GanttRecurrenceRule | string): recurrence is string {
  return z.string().safeParse(recurrence).success;
}
```

These stay, because they follow the rules: `itemAt`, `mapValue`, `requireMapValue`, `applyStateUpdate`, `LIST_SLOT_INDEX`,
`isBrowserRuntime`.

Not ported, because only app-shell pieces use them: network quality, the navigation menu and breadcrumb trail
(`resolveMenuTrail`, `segmentsOfPath`), analytics week buckets and `IanaTimeZoneSchema`.

## Checks

`pnpm --filter @repo/ui-kit-logic test` runs the unit tests; `pnpm coverage` at the root holds them to 100%.
