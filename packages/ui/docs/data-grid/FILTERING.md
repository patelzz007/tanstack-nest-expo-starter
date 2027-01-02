# Filtering, searching and sorting a data grid

## Purpose

A grid's filter, search and sort order are one value, a `GridQuery` from `@repo/contracts`. This page says what each
part means, how the client evaluates it, and how it is read from and written to the outside: the address bar, saved
filters, quick filters and chips. A query means the same on the client and on a server, so a grid shows the same rows
whichever one answers it.

## Scope

The query domain in `@repo/ui-kit-logic` (`src/data-grid/filtering/` and `src/data-grid/query/`) and the contract
pieces it shares with the API (`grid.ts` and `grid-plan.ts` in `@repo/contracts`). Where rows come from, and the
adapters that fetch them, are in [DATA-SOURCES.md](DATA-SOURCES.md). The filter builder, chips bar and toolbar
components that show this domain are documented with them.

## Architecture

```text
URL / saved filter / preset / builder
        │  decodeGridQueryParams · createGridNamedFilter · applyGridFilterCommand
        ▼
normalizeGridQuery ── warnings (never throws)
        ▼
GridQuery ──► planGridQuery (@repo/contracts) ──► GridQueryPlan
                                                  ├─► server: translated to its own query builder, never SQL text
                                                  └─► the API: @repo/grid-engine (match, sort, page, facets)
```

- **The plan is the single definition.** `planGridQuery` checks a query against the fields an endpoint or grid allows
  (`GridFieldPolicies`) and returns a typed tree of predicates, or every issue with a path. The client evaluates that
  tree (`compileGridPredicate`); the API maps the same tree onto its query builder. Neither side ever builds SQL from
  text.
- **The catalogue** (`createGridFieldCatalog`) is the client's list of fields: an id, a kind, a label, how to read the
  cell from a row, options for an enum, and what the field allows. Its policies are the `GridFieldPolicies` the plan
  checks against. A duplicate id throws, because it would corrupt selection and editing; anything else that cannot be
  used is left out with a warning.
- **Everything is framework-free.** No React, DOM, router or HTTP: the domain takes data and returns data.

### What each operator means

| Kind      | Operators                                                                      | Operand                         |
| --------- | ------------------------------------------------------------------------------ | ------------------------------- |
| `text`    | `eq` `neq` `contains` `notContains` `startsWith` `endsWith` `in` `notIn` empty | text                            |
| `number`  | `eq` `neq` `lt` `lte` `gt` `gte` `between` `in` `notIn` empty                  | a finite number                 |
| `boolean` | `eq` `neq` empty                                                               | `true` or `false`               |
| `instant` | `eq` `neq` `lt` `lte` `gt` `gte` `between` empty                               | epoch milliseconds              |
| `date`    | `eq` `neq` `lt` `lte` `gt` `gte` `between` `in` `notIn` empty                  | a calendar day, `YYYY-MM-DD`    |
| `enum`    | `eq` `neq` `in` `notIn` empty                                                  | an option's value               |
| `multi`   | `in` `notIn` empty                                                             | option values; a cell is a list |

"empty" is `isEmpty` and `isNotEmpty`. These rules are the API's, so both sides agree:

- **Text.** `contains`, `startsWith`, `endsWith` and `notContains` ignore case (lower-cased without a locale) and keep
  accents: "MILK" finds "Milk", "emile" does not find "Émile". `eq`, `neq`, `in` and `notIn` compare exactly.
- **Empty cells.** A missing value, empty text or an empty list. Every operator is false on it except `isEmpty` and the
  negations: `neq`, `notContains` and `notIn` are the exact complements of `eq`, `contains` and `in`, so "status is not
  Paused" also shows rows with no status, as a person reading the grid expects.
- **Ranges.** `between` includes both ends.
- **Lists.** On a `multi` cell, `in` means it holds at least one of the values and `notIn` none of them.
- **Groups.** A group joins its children with `and` or `or` and nests up to `GRID_FILTER_MAX_DEPTH`. A group with no
  children constrains nothing.
- **Search.** The search's text, trimmed and without regard to case, must be contained in at least one searchable
  field. A blank search matches every row.

### Days of an instant column

An instant is a moment; which day it falls on depends on who looks (ADR-0038). "Created on 1 January" asked in Kuala
Lumpur is the instants from midnight on 1 January to midnight on 2 January there, which is 31 December in New York.
`gridInstantDayFilter`, `gridInstantDayRangeFilter` and `gridInstantLastDaysFilter` take the day and the viewer's time
zone (from a `GridTimeZoneSource`) and give plain `gte` and `lt` conditions on epoch milliseconds, so a server never
guesses a zone. A `date` column (`YYYY-MM-DD`) holds days already and needs none of this.

### Sorting

`sortGridRows` sorts by each `GridSort` in turn and is stable: rows that compare equal keep their order. Empty cells go
first or last as each sort says (`nulls`), whatever the direction. Text sorts as the API sorts it,
`Intl.Collator("en", { numeric: true, sensitivity: "base" })`, so case and accents count only to break ties and
"Todo 9" comes before "Todo 10". Numbers and instants sort numerically, `false` before `true`, days as days. A field may
name a comparator from a registry (`createGridComparatorRegistry`, `createGridLocaleTextComparator`); a server sorts
such a field the same way only if it implements the same order, so give such a field to a local grid only.

### Normalisation

A query from outside the code is read by `normalizeGridQuery`, part by part, and never throws. What cannot be used is
dropped with a warning and the rest is kept, so an old bookmark still opens with whatever of it still applies.

| What                                                                                             | Warning                                          |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| A part that cannot be read at all (takes the default)                                            | `query-invalid`                                  |
| A condition on a field the grid lacks or that does not filter                                    | `filter-without-column`                          |
| An operator the grid does not know                                                               | `filter-unknown-operator`                        |
| An operator or value the field's kind refuses                                                    | `filter-type-mismatch`                           |
| A node that is neither a condition nor a group                                                   | `filter-invalid`                                 |
| A sort or grouping on a column the grid lacks                                                    | `sort-without-column`, `grouping-without-column` |
| Anything past a bound (depth, children, conditions, set values, sorts, search length, page size) | `query-limit-exceeded`                           |

The result always parses with `GridQuerySchema` and always plans against the catalogue.

### Simplification and identity

`simplifyGridFilter` removes structure that means nothing: empty groups, groups of one, a group inside a group with
the same combinator, a repeated test (`a AND a`, or `in [2, 1]` after `in [1, 2]`). The simplified filter matches the
same rows as the original; a property test checks this against the evaluator for generated filters and rows.

`gridQueryKey(query)` is the query's identity: the rows it matches, from its filter (simplified and read canonically)
and its search. Two filters written differently that mean the same get the same key. Tie a selection to it with
`createSelectionScope(gridQueryKey(query))`; a selection whose key differs from the current query's no longer applies.
`gridViewKey(query)` adds the order, the grouping and the page.

### Facets

The API counts each field's values over the rows that match (`QUERY /…/facets`, read through a `GridFacetPort`),
counting each field without its own filter (`withoutOwnFilter` in `@repo/grid-engine`: the conditions joined by `and`
at the top that test that field alone) so that picking one option leaves the others countable. A list field counts the
rows that hold each value. The answer is
the API's `GridFacets`: each field's values with counts, most frequent first, an empty value last among equals, then
by the API's text order; at most `GRID_MAX_FACET_VALUES` (100), with the rest summed in `otherCount`.

### Chips, quick filters, presets and named filters

- **Chips** (`gridFilterChips`): one per condition, however deep, labelled by the column's label and the option's
  label, with the path `removeGridFilterAt` takes; the search gets one too. Numbers and instants come as values for the
  view to format in the viewer's locale and zone.
- **Quick filters** (`GridQuickFilter`): a named condition or group a toolbar toggles. On means it is one of the
  filter's top-level children.
- **Presets** (`GridFilterPreset`): a whole filter and search, applied at once.
- **Commands** (`applyGridFilterCommand`): `remove-filter`, `remove-search`, `clear-filters`, `set-search`,
  `set-filter`, `toggle-quick-filter` and `apply-preset`. A command goes back to the first page only when the rows that
  match change.
- **Named filters** (`nameGridFilter`, `createGridNamedFilter`): a filter and search with a name of up to 80
  characters, validated on the way in, comparable by meaning (`isSameGridNamedFilter`) and usable as a preset
  (`gridNamedFilterPreset`). Where they are stored is up to the app.

### In the address bar

`encodeGridQueryParams(query, defaults, prefix)` writes only what differs from the grid's defaults, so the plain page
keeps a plain address. `decodeGridQueryParams(params, catalog, defaults, warnings, prefix)` reads it back through
`normalizeGridQuery`.

| Parameter | Holds                                     | Example                             |
| --------- | ----------------------------------------- | ----------------------------------- |
| `v`       | The format's version, with any other part | `1`                                 |
| `sort`    | `field:direction:nulls`, comma-separated  | `revenue:desc:last,title:asc:first` |
| `q`       | The search                                | `milk`                              |
| `f`       | The filter as JSON tuples                 | `["&",["status","eq","ACTIVE"]]`    |
| `page`    | The page number, from 1                   | `3`                                 |
| `size`    | The page size                             | `50`                                |
| `cursor`  | The cursor of a grid that pages by cursor | `eyJpZCI6…`                         |
| `group`   | The grouping fields, comma-separated      | `status,region`                     |

A group is `["&", child, …]` or `["|", child, …]`; a condition is `[field, operator, operands…]`, such as
`["revenue","between",1,10]`. A prefix (`gridUrlParamNames("deals_")`) lets two grids share one address. Encoding then
decoding gives the same query back; a property test checks it for generated queries.

## Responsibilities

- `@repo/contracts`: the query's shape, its bounds and the plan (`planGridQuery`).
- `@repo/ui-kit-logic`: everything above, over rows it is given.
- `@repo/ui`: the components that let a person build and read a query. They call this domain and never re-implement an
  operator.
- The apps: the address bar (`useGridUrlState`) and where named filters are kept.

## How to use

```ts
const catalog = createGridFieldCatalog<Deal>(
  [
    { id: "title", kind: "text", label: "Title", read: (deal) => deal.title, searchable: true },
    { id: "status", kind: "enum", label: "Status", read: (deal) => deal.status, options: STATUS_OPTIONS },
    { id: "closedAt", kind: "instant", label: "Closed", read: (deal) => deal.closedAt },
  ],
  warnings,
);
const query = decodeGridQueryParams(url.read(), catalog, defaults, warnings, "deals_");
const page = await source.load(query, {}); // the API runs it

const thisMonth = gridInstantDayRangeFilter("closedAt", "2027-01-01", "2027-01-31", timeZone);
const next = applyGridFilterCommand(query, { kind: "toggle-quick-filter", quickFilter: open }, warnings);
url.write(encodeGridQueryParams(next, defaults, "deals_"), { replace: false });
```

## How not to use

- Do not filter or sort rows in a component with your own `includes` or `localeCompare`: the server will not agree.
- Do not turn a calendar day of an instant column into a range in UTC or in the server's zone. Use the day builders
  with the viewer's zone.
- Do not parse the address bar by hand or trust a query from it unnormalised.
- Do not give a server-backed grid a field with a registered comparator, or claim filtering for a source that does not
  filter.
- Do not compare queries with `JSON.stringify`: use `gridQueryKey` or `gridViewKey`.

## Dependencies

`@repo/contracts` (schemas, bounds, plan), `zod`, `fast-check` (tests only). No framework.

## Examples

`packages/ui-kit-logic/src/data-grid/filtering/__tests__/` and `query/__tests__/` hold an example of every rule above,
and `test/data-grid/grid-fixtures.ts` a small catalogue to start from.

## Testing requirements

- Every operator on every kind, including empty cells and negations.
- Property tests: simplification keeps meaning, is idempotent and stays schema-valid; the URL round-trips; sorting is
  stable and a permutation.
- Normalisation: each warning code, and that the result plans.
- 100% statements, branches, functions and lines of every file.

## Known limitations

- Case folding is `toLowerCase` without a locale, as the database's case-insensitive match is; a Turkish dotless "ı"
  folds as English does.
- A search is one piece of text: "milk bread" finds "milk bread", not "bread and milk".
- Grouping is done on the client; a server refuses a query that groups.
- Facets on the client count every row the grid holds; on a large source, ask the server (`GridFacetPort`).

## Red Flags & Anti-Patterns

- An operator implemented twice, once in a component and once here.
- A filter built as text (`"status = 'ACTIVE'"`) anywhere.
- A `catch` around query parsing that resets the whole query: normalise instead, and keep what still applies.
- A selection that survives a change of filter or search without checking `gridQueryKey`.
- A date filter on an instant column with no time zone.

## In the DataTable

The features below build on the table track's `filtering()` and `globalSearch()` and write their slices; none of
them filters rows its own way.

```tsx
import { gridUrlParamNames } from "@repo/ui-kit-logic";
import {
  DataTable,
  faceting,
  filterBuilder,
  filterChips,
  filtering,
  globalSearch,
  quickFilters,
  urlState,
} from "@repo/ui/components/data-table";

const address = useGridUrlState(gridUrlParamNames()); // the app's router adapter

<DataTable
  source={todoPort}
  columns={columns}
  getRowId={(todo) => todo.id}
  aria-label="Todos"
  features={[
    filtering({ columns: { status: { kind: "select", options: STATUS } } }),
    globalSearch(),
    filterBuilder({
      columns: {
        title: { kind: "text" },
        status: { kind: "enum", options: STATUS },
        createdAt: { kind: "instant", label: "Created" },
      },
    }),
    filterChips(),
    quickFilters({ quickFilters: [{ id: "open", label: "Open", node: OPEN }], presets: [MINE_THIS_WEEK] }),
    faceting({ port: todoFacets }),
    urlState({ state: address }),
  ]}
/>;
```

- **`filterBuilder({ columns })`** (FIL-012, FIL-013): a "Filter" button at the start of the toolbar opens a dialog of
  nested AND/OR groups. Each column offers only its kind's operators, an enum its options, and an instant column its
  days in the viewer's zone (`timeZone` overrides it). The contract's limits (depth, children, set values) are shown
  before they are reached. Applying writes one tree. Only columns the table has are offered, so a column
  `meta.access` hides is never a field; a configured column the table lacks is reported once.
- **Where the tree lives.** The tree is one entry of the filtering feature's `columnFilters` slice, under the reserved
  id `GRID_FILTER_TREE_ID` (`"__filter"`). Saved views, the address bar and controlled state carry it with the other
  filters, and clearing the filters clears it. `filterTreeOf(columnFilters)` and `withFilterTree(columnFilters, tree)`
  read and write it. A server table sends it joined with the column filters by AND (`gridFilterOf`); past the
  contract's bounds, the column filters go alone with an `invalid-option` warning. Nothing is filtered in the browser
  (#51, round 2): the server applies the tree and the column filters. Faceting counts through its `port`, among the
  rows the whole query matches (a column's own filter included); without a port there are no counts.
- **`filterChips()`** (FIL-015): between the toolbar and the table, one chip per column filter, per condition of the
  tree and for the search, each removable, and "Clear all".
- **`quickFilters({ quickFilters, presets })`** (FIL-014, FIL-020): toggles that add their condition to the tree's root
  AND and take it out again, and presets that replace the tree and the search (clicking the one shown clears them).
  They require `filterBuilder()`, whose columns the tree is tested with. The filter bar's column filters are left as
  they are.
- **`faceting({ columns?, port? })`** (FIL-010, FIL-011): counts beside the filter bar's select and multi-select options.
  Each column's counts leave out its own filter. Local rows are counted from TanStack's per-row filter results and the
  tree; a server table asks the port (`createGridFacetAdapter` in `@repo/query`), cancelling the request before on
  every change. A server table without a port shows no counts. `useGridFacetCounts(columnId)` gives them to any
  other control.
- **`urlState({ state, prefix? })`** (FIL-017): see "In the address bar" above. The app passes its router adapter, so
  `@repo/ui` never imports a router. Reading one filter back gives each filter bar control its value (text
  "contains", a select's "in", a boolean or number select's "eq", a date range's "gte" and "lt") and the rest to
  the builder's tree. The address is read on the first render (the feature's `initialStateOf`), so the server renders
  a linked grid and a server table's first load is the linked query; an app's route can prefetch that query (the web
  todos page decodes it with the same catalog). Back and Forward are followed after that.

Limitations of the UI: a condition the filter bar could show but the builder wrote may come back in the bar from an
address (the rows are the same); local facet counts are computed on every render, fine for
the rows a local grid holds.
