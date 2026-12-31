# @repo/api

The REST API: NestJS, on port 4000. Every endpoint is described once in `@repo/contracts`; the handlers here take the
contract's input and return its output. The todos are kept in memory until #35
([ADR-0016](../../docs/decisions/ADR-0016-in-memory-storage.md)).

```sh
pnpm turbo run dev --filter=@repo/api
pnpm --filter @repo/api test        # unit tests, then the HTTP tests in test/
```

The OpenAPI description is at `/docs-json`, and Swagger UI at `/docs`.

| Variable                | Purpose                                                                                          | Required           |
| ----------------------- | ------------------------------------------------------------------------------------------------ | ------------------ |
| `NODE_ENV`              | `development`, `test` or `production`, the default                                               | No                 |
| `PORT`                  | Where it listens                                                                                 | No (4000)          |
| `CORS_ORIGINS`          | The origins browsers may call it from, separated by commas                                       | No (local default) |
| `ADMIN_API_KEY`         | Opens the admin endpoints ([ADR-0017](../../docs/decisions/ADR-0017-admin-key-until-sign-in.md)) | In production      |
| `GRID_FIXTURES_ENABLED` | Serves the data grid's million generated records. Refused in production                          | No (off)           |

`.env.example` explains each one.

## Where things are

| Where                         | What                                                                                                                                                                    |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/contexts/todos/`         | The todos: domain, application (commands, queries, ports), infrastructure, presentation ([ADR-0019](../../docs/decisions/ADR-0019-todos-context-ddd-hexagonal-cqrs.md)) |
| `src/contexts/grid-fixtures/` | The data grid's generated records, registered only when `GRID_FIXTURES_ENABLED` is on                                                                                   |
| `src/platform/`               | What every context shares: the contract handlers, errors, idempotency, batching, configuration                                                                          |
| `src/platform/grid/`          | The translation of a data grid's query, from an allow-list of fields                                                                                                    |
| `src/platform/export/`        | The CSV writer and instants in a time zone                                                                                                                              |
| `test/`                       | HTTP tests of the whole application, on a free port                                                                                                                     |

## Data grid endpoints

A data grid with a server source (#51) sends a `GridQuery` and reads a `GridPage`. The todos' grid endpoints, under
`/todos/grid`, are the reference: pages with server sorting, nested filters and search, counted values of columns,
a CSV export of every match, and bulk completion and removal by selection scope with a count conflict. What a grid may
send and what each answer means: [Where a data grid's rows come from](../../packages/ui/docs/data-grid/DATA-SOURCES.md).

How a query becomes a page, for a new resource:

1. **A catalog** (`defineGridCatalog` in `platform/grid/grid-catalog.ts`) lists the fields a grid may use: each one's
   kind (text, number, instant or boolean), whether it can be empty, whether it can be sorted and how it is read from a
   row, the fields the search looks in, and the ID. A field that is not listed cannot be sorted, filtered, searched,
   counted or exported. The catalog belongs to the context's infrastructure.
2. **The translation** (`translateMatch`, `translateSorting`) checks the query against the catalog and gives a typed
   predicate and order, or every problem with its path. Nothing in them is text from the request.
3. **Storage** runs them. `toPrismaWhere` and `toPrismaOrderBy` give Prisma's `where` and `orderBy`, for when the todos
   move to Postgres (#35); until then `pageRows`, `facetRows` and `exportTable` run them over the rows in memory.
4. **The context** puts them behind a reader port (`TodoGridReader`), which its query handlers call. Bulk commands find
   their rows through a selector port (`TodoSelector`) and change the aggregates, so the rules of the domain still hold.

A download endpoint (`defineDownload` in the contract, `DownloadHandler` and `fileOf` here) streams a file, such as the
CSV export, with the same input checks and OpenAPI description as the other endpoints.
