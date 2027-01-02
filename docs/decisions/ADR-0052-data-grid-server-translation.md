# ADR-0052: The API translates grid queries from an allow-list into a typed predicate

- **Status:** Accepted (2027-01-01, at integration); built in Phase 3
- **Decided by:** Owner (answer 33: the todos are the reference endpoint; answer 34: generated records for tests only;
  answer 38: "export all" through the server; answer 56: selection scopes with a count confirmation). Agent: the
  catalogue, the predicate, the null rules, the cursors and the bulk semantics below; the owner did not choose those
  separately.
- **Related:** [ADR-0009](ADR-0009-idempotency-keys.md), [ADR-0011](ADR-0011-optimistic-updates.md),
  [ADR-0016](ADR-0016-in-memory-storage.md), [ADR-0034](ADR-0034-data-grid-ports.md),
  [ADR-0046](ADR-0046-data-grid-spreadsheet-model.md), [ADR-0051](ADR-0051-data-grid-import-export.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the api track's draft

## Context

A server grid sends a `GridQuery`: its sort, a nested AND/OR filter, a search and a page. The API must answer it:

- without letting a request name arbitrary fields;
- without raw SQL or string interpolation;
- in a way that survives the move from in-memory storage to Postgres with Prisma 8 (#35).

## Options

| Option                                                           | For                             | Against                                       |
| ---------------------------------------------------------------- | ------------------------------- | --------------------------------------------- |
| Pass the client's filter tree to Prisma                          | Little code                     | Field injection; no checks per kind           |
| A raw SQL builder                                                | Full control                    | Interpolation risk; ties the API to SQL early |
| An OData or GraphQL query language                               | Known grammars                  | A second grammar beside the contract          |
| **An allow-list catalogue, then a typed predicate, per storage** | Safe; one error shape; testable | One catalogue per resource                    |

## Decision

1. **A catalogue per resource.** Each resource declares an allow-list in its infrastructure: every field's kind (text,
   number, instant or boolean), whether it is nullable or sortable, how it is read, the search fields and the id
   field. Reserved names (`AND`, `OR`, `NOT`, `__proto__`, `constructor`, `prototype`) cannot be declared, and the
   fields are held in a `Map`.
2. **The platform translates.** It turns the query into a typed predicate tree (`all`, `and`, `or`, `not`, `compare`,
   `in`, `text` or `null`) and an order. Otherwise it returns every problem with its request path, as
   `VALIDATION_FAILED`. Operators and values are checked per kind. The contract bounds depth, size, sorts, search and
   page size.
3. **Nulls follow SQL**, so both back ends agree. The exception is the negations (`neq`, `notContains`, `notIn`) on a
   nullable field, which add `OR field IS NULL`, as a person reading a grid expects.
4. **Storage runs the predicate.** `toPrismaWhere` and `toPrismaOrderBy` project it into Prisma, with text operators
   in `mode: "insensitive"`. Until #35, an in-memory evaluator compiles it to closures. A property test proves that no
   key outside the allow-list and `AND`, `OR` and `NOT` is ever produced.
5. **Order ends with the id field**, compared by code unit. Cursor pages are keyset: the last row's sort values (or
   its id when they do not fit), plus a fingerprint of the order, filter and search. A cursor from another query is
   refused.
6. **Bulk commands take a selection scope**, and the server reads it again when the command runs:
   - a different count, or missing ids, is a `conflict` that changes nothing;
   - a domain rule failure is `rejected`;
   - otherwise every row changes (last write wins, ADR-0011), idempotent through `Idempotency-Key` (ADR-0009).
7. **Exports stream.** Every match is streamed as CSV through the `download` endpoint kind, after the query is
   validated. Cells pass the formula guard, and instants are written in the requested IANA zone. The guard is the
   grid's rule ([ADR-0051](ADR-0051-data-grid-import-export.md)), but the writer is the API's own, because the API
   compiles with `nodenext` and cannot load `@repo/ui-kit-logic`'s extensionless source.
8. **The million-row fixture** exists only with `GRID_FIXTURES_ENABLED=true` in development or test. It is refused in
   production.

## As built (table track, 2027-01-01)

- **Sorting compares text with `Intl.Collator` in a fixed locale.** `sorting({ locale })` defaults to `en`, with
  numeric collation and base sensitivity. It replaces TanStack's alphanumeric comparison, so the order is natural,
  ignores case, and is the same in the browser and on the server.
- TanStack still does the sorting, the sort cycle and the stable tie-break.
- Nulls have an explicit place (`nulls: "first" | "last"`, per column through `meta.nulls`), whatever the direction.
  The query carries that place to the server.

## Consequences

- **Good:** every grid resource shares one translation and one error shape. A new resource needs a catalogue and a
  reader adapter.
- **Bad:** the in-memory evaluator must stay consistent with the Prisma projection. In memory, text sorts with
  `Intl.Collator` at base sensitivity, numeric. Postgres will need a matching collation or ICU, which #35 decides.
- **Bad:** sorting on computed or joined fields is out of scope until a catalogue can describe them.
- **Bad:** the platform has no rate limiter yet, only the `RATE_LIMITED` code. The contract's bounds are the size
  limits.

## Look at this again when

- #35 brings Postgres: choose the collation and run the e2e cases against it.
- `@repo/ui-kit-logic` ships something Node can load: switch the API to the shared CSV writer.
- A second resource needs joined or computed fields.
