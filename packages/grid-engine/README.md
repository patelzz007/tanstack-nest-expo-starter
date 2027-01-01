# @repo/grid-engine

The one implementation of the grid protocol of `@repo/contracts` (#51): it filters, searches, sorts, pages, counts,
groups, aggregates, pivots and exports rows held in memory, and translates a query for Prisma. The API runs it behind
its grid endpoints. The frontends' tests answer their fake API with it, so a test sees exactly what the API would send.

It runs only in Node. No client imports it: every grid's answer is computed on the server (`pnpm lint` refuses it in
an app's code outside its tests).

| File                | Look here for                                                           |
| ------------------- | ----------------------------------------------------------------------- |
| `grid-catalog.ts`   | The allow-list: the fields a grid may filter, sort, group and aggregate |
| `record-catalog.ts` | A catalog built from a list of field descriptions, and `analyseRows`    |
| `in-memory-grid.ts` | Pages, facets and the matching rows                                     |
| `grid-groups.ts`    | The grouped view with its aggregates                                    |
| `grid-pivot.ts`     | The pivot                                                               |
| `grid-export.ts`    | The CSV export's table                                                  |
| `prisma-where.ts`   | The translation of a query for Prisma                                   |
| `grid-refusal.ts`   | `GridRefusal`, the invalid request the API answers as VALIDATION_FAILED |
