# ADR-0056: `@repo/grid-engine` is the one executor of grid queries, and it runs only on the server

- **Status:** Accepted (2027-01-02, #51 round 2)
- **Decided by:** Owner: "sorting, filtering & searching should be done on the server regardless of how many rows are
  there"; "Everything, Spreadsheet too" (ADR-0054). Agent: a package of its own for the executor, its name, that the
  frontends' tests answer their fake APIs with it, and the lint rule that keeps it out of app code.
- **Supersedes:** the part of [ADR-0034](ADR-0034-data-grid-ports.md) that put a client evaluator, `sortGridRows` and
  the local array ports (`createArrayGridQueryPort`, `createArrayGridFacetPort`) in `@repo/ui-kit-logic`, and the
  client half of Phase 3's exit criterion ("the same results on the client and the server").
- **Related:** [ADR-0052](ADR-0052-data-grid-server-translation.md), [ADR-0054](ADR-0054-data-grid-queries-on-the-server.md),
  [ADR-0055](ADR-0055-native-grid-server-source.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51), round 2

## Context

Round 1 had two executors of the grid protocol: the API's in-memory grid and analytics, and a client engine in
`@repo/ui-kit-logic` that sorted, filtered, searched, paged, counted, grouped and pivoted rows in the browser beside
TanStack's row models. ADR-0054 moved every query to the server. What was left was where the one executor lives: the
admin's tests needed the API's exact answers (analytics above all) without importing the API's code, and the web and
phone apps' fakes needed the same.

## Options

| Option                                                           | For                                                               | Against                                                        |
| ---------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------- |
| **A package, `@repo/grid-engine`, run by the API and the fakes** | One implementation; a test's fake answers what the API would send | One more package; it must never reach a browser bundle         |
| Keep the executor inside the API                                 | No new package                                                    | Each frontend's tests write their own approximation of the API |
| Keep a client engine for tests and small tables                  | Tables from local rows keep working                               | Two meanings of a filter again, which ADR-0054 ruled out       |

## Decision

- **`@repo/grid-engine`** holds the grid protocol's one implementation over rows in memory: the catalog (the
  allow-list), the predicate, pages and cursors, facets, the grouped view with its aggregates, the pivot, the export's
  table, the translation for Prisma, and `GridRefusal`. It depends on `@repo/contracts` only.
- **The API runs it** behind every grid endpoint (todos and the showcase datasets). Domain rules (a recount, a roll-up,
  an SLO's measure, a guard) stay in the API's domain and write the rows the engine reads.
- **No client runs it.** `pnpm lint` refuses an import of `@repo/grid-engine` in an app's code outside its tests.
  `@repo/ui-kit-logic` keeps the grid's domain (query model, state, commands, import and export documents) and no
  executor: no client row models, comparators, filter functions, local facets or local pivot.
- **The frontends' fakes answer with it.** The admin's, the web's, the phone's and `@repo/ui`'s test APIs run the
  engine over their fixtures, so a test sees what the API would answer.

## Consequences

- **Good:** one meaning of every query, tested once in the engine and end to end through the API; the fakes cannot
  drift from the API.
- **Bad:** a table cannot be shown from a local array without a port; a test that wants one builds a fake over the
  engine.
- **Watch:** the engine is Node-only in practice. A bundle that pulls it in is a bug the lint rule should have caught.

## Look at this again when

- a second backend (a database) answers the grid, so the engine's in-memory half and its Prisma translation split;
- a consumer needs an offline table, which would need an executor in the browser again.
