# ADR-00XX: The native grid reads from a server source

- **Status:** Proposed (#51 round 2; the number is a placeholder for the coordinator to assign)
- **Decided by:** Owner ("sorting, filtering & searching should be done on the server regardless of how many rows are
  there"; "Everything, Spreadsheet too"; for the phone: "Add that rebuild to this PR"). Agent: the native props, the
  read hook, the query-based selection and where the showcase's adapters live; the owner did not choose those
  separately.
- **Supersedes:** the part of [ADR-0036](ADR-0036-data-grid-platforms.md) that lets the native components keep their
  own props and their own local engine ("shared logic only; the native components keep their props"). The rest of
  ADR-0036 (the runtimes table, the lint sets, the HTML export, no native spreadsheet) stands.
- **Related:** [ADR-0034](ADR-0034-data-grid-ports.md), [ADR-0052](ADR-0052-data-grid-server-translation.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51);
  [NATIVE-COMPATIBILITY.md](../../packages/ui/docs/data-grid/NATIVE-COMPATIBILITY.md);
  [MIGRATION.md](../../packages/ui/docs/data-grid/MIGRATION.md#the-native-datatable-repoui-native)

## Context

The native `DataTable` (`@repo/ui-native`) took `data` and sorted, filtered, searched and paged it on the phone with
TanStack's row models; a "server mode" only handed the parent the state to fetch with. Its selection was a
`selectAllPages` boolean. The owner decided that every table, on every platform and at any size, sorts, filters and
searches on the server, and that the phone's table is rebuilt for it in this PR. The web grid already reads through
`GridQueryPort` (ADR-0034), and the API serves every showcase sample as a dataset.

## Options

| Option                                                              | For                                                             | Against                                                        |
| ------------------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------- |
| **`source: GridQueryPort` on the native table; no local engine**    | The web's port and query; one server per table on all platforms | A breaking change to every native table; each needs an API     |
| Keep `data`, add a server mode beside the local one                 | No breaking change                                              | Two paths, and the local one is what the owner ruled out       |
| Keep the native table local, fetch everything and sort on the phone | Least work                                                      | Against the owner's rule; slow and wrong past one page of data |

## Decision

- The native `DataTable` takes `source: GridQueryPort<TData>` and a required `getRowId`. Its sort, choice filters,
  caller `filter`, debounced search and page (numbered, or cursor pages with `paging="infinite"`) are one `GridQuery`;
  it shows the page the port answers, latest query wins. It keeps no local engine: TanStack runs with `manualSorting`
  and no row models.
- Optional ports: `facets` (`GridFacetPort`) counts filter options; `commands` (`GridCommandPort`) takes a `set-cells`
  transaction per edit, and the page is read again; `serverExport` writes every matching row (the consumer's API).
- Selection is the shared `SelectionScope` (`selection`/`onSelectionChange`): ids, or every matching row with its
  exclusions, reset when the match changes. A bulk action on more than the page asks for the count first.
  `onQueryChange` tells a caller the query, to reach every matching row.
- Loading, refreshing, empty and error come from the source; each is drawn natively and announced.
- The low-level native `DataGrid` keeps its caller-owned TanStack table; `useDataGridSource` gives it the page for a
  query made from its state.
- An app's adapters live in its application layer over `@repo/query` (in the mobile showcase,
  `features/showcase/application/`); an app never imports TanStack Query.

## Consequences

- Every native table needs a server. The mobile showcase's samples moved into the API as the `mobile-*` datasets.
- A row reorder on a server table is reported, not kept, until the server has a position to sort by.
- A bulk action on every matching row gets the rows on screen; reaching the rest is the caller's read by the query.
- The phone needs the API's address in development: `10.0.2.2` on the Android emulator, `localhost` on the iOS
  simulator, or `EXPO_PUBLIC_API_URL` (`apps/mobile/README.md`).

## Verification

- `packages/ui-native`: the DataTable's and the grid source's tests over fake ports (100% coverage).
- `apps/mobile`: the showcase's examples render over a fake of the API behind `fetch` (the real adapters run), and the
  application layer's tests.
- A device run against the API, with screenshots of a sorted, filtered and searched table.
