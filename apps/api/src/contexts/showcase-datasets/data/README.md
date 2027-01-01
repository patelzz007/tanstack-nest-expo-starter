# Showcase datasets

The seeded, invented data of the admin showcase's data tables and spreadsheets (#51): one file per dataset, served by
`ShowcaseDatasetsModule` through the grid protocol, so that every sort, filter, search and count runs in the API and
never in the browser (the owner's decision; ADR-0054).

These files are the source of the data. They were written once from the admin's former seeded generators
(since deleted, once every example read the API), and each keeps that generator's fingerprint,
so the showcase's screenshots did not change. Edit a file by hand only with its fingerprint (the tests say which
one no longer matches).

## A file

| Key           | What it holds                                                                                                          |
| ------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `id`          | The dataset's id, also the file's name                                                                                 |
| `scenario`    | The showcase scenario it serves: its catalogue number, title, public component and preset                              |
| `rowId`       | The field no two rows share                                                                                            |
| `parentField` | Of tree rows only: the text field that holds a row's parent id; a page then holds one level (the top, or `parentId`'s) |
| `orderField`  | Of rows in a manual order only: the number field that holds each row's place, 1 first, which only a move changes       |
| `fingerprint` | A hash of the first 100 rows and the workbook (`dataset-files.spec.ts` checks it and pins every one)                   |
| `generated`   | `true` when a seeded generator makes the rows (`infrastructure/generated/`), which the file then leaves out            |
| `fields`      | The allow-list: each field's kind, whether it may be empty, sorted, searched, counted and changed, and its choices     |
| `columns`     | The column hints of the demos (renderer, format, aggregation), which the API stores and never reads                    |
| `workbook`    | A spreadsheet scenario's formulas, as the kit's formula engine takes them, or `null`                                   |
| `variants`    | The sizes it is served at, each under its own id (`team-members-200`) with its own key figures                         |
| `rows`        | The rows, one per line, so that a change of a row is a change of one line                                              |

A field that is not listed cannot be sorted, filtered, searched, counted, exported or changed: a query that names it is
refused with `VALIDATION_FAILED` and the path of the part that named it.

## Maps stored as fields

A generator's per-row map that a grid must sort or sum by key is stored as one field per key, `<map>-<key>`, each in
the allow-list, so the API sorts and aggregates it like any other field (the owner's rule that everything runs on the
server). These files therefore differ from their generator's rows there, and their fingerprints were taken again; the
row schemas of `@repo/contracts/showcase` read the fields back into the map the tables draw.

| File                     | The generator's map                   | Its fields                                                                                                                                                 |
| ------------------------ | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `technician-capacity`    | `hours`, a day's booked hours, by day | `hours-2026-12-01` to `hours-2026-12-31`, numbers                                                                                                          |
| `freight-cargo-services` | `lanes`, a lane by destination        | `headhaul-`, `backhaul-`, `rate-` and `transitDays-` of each port (`headhaul-MYPEN`), empty for the port itself                                            |
| `service-visit-planner`  | `visits`, a day's visit, by day       | `visit-2026-12-11` to `visit-2026-12-31`, choices; with `unbooked` and `missed`, the counts of those days, which a booking works out again with `coverage` |
| `job-schedule`           | `days`, a crew's day, by day          | `hours-2026-11-30` to `hours-2026-12-25`, each day's hours (the `days` map stays, for the jobs of the day)                                                 |

## The mobile showcase's

The `mobile-*` files are the samples the phone's showcase (`apps/mobile/src/features/showcase/examples/`) once held
inline: document sections (and 2,000 numbered ones), people, employees (served at 48 and at 12), log rows (200 and
60), orders, a product sheet, a 1,000 × 36 metric matrix, an organisation tree as rows with a `parentId`, priced
orders, product lines, invoices, staff, files and folders, and the phone's customers, approvals and controls (its
own 24, 18 and 16, whose tier, decision and review time the phone changes). They are scenario `example`, numbered
`M1` to `M17`.
The phone reads them through `@repo/query` as every other table does, so a phone never sorts, filters or searches a
row either.

## The generated ones

`inventory-manager`, `prospect-database` and `audit-log` hold 10,000 to 100,000 rows, about 4 to 24 MB each as JSON.
Their files hold only the description; the rows are made from their seeds by the generator adapter behind the same
repository port, identical to what the admin generated.

## Changes

The writes change the rows in the API's memory only, and never these files. A restart brings the files back, and
every visitor of one running API sees the others' writes.

| Endpoint                                          | What it does                                                                                                                                                                                                                   |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PATCH /showcase-datasets/:id/rows/:rowId`        | Sets editable fields of one row, at the version the editor saw (a stale version is a 409)                                                                                                                                      |
| `POST /showcase-datasets/:id/rows`                | Adds a row at the end. The API makes its id, the number after the stored ids' (`RSK-061` after `RSK-060`)                                                                                                                      |
| `DELETE /showcase-datasets/:id/rows/:rowId`       | Removes a row, at `?version=` when given. Its id is never given to another row                                                                                                                                                 |
| `POST /showcase-datasets/:id/rows/:rowId/copy`    | Adds a copy of a row, every stored field copied (those the allow-list leaves out too, which an added row cannot carry), with listed fields set on the copy, under a new id                                                     |
| `POST /showcase-datasets/:id/rows/:rowId/restore` | Puts a removed row back where it stood, every field as it was, at its next version: a removal's Undo                                                                                                                           |
| `PATCH /showcase-datasets/:id/rows`               | Sets editable fields on every row a filter and search match ("all matching"), and answers how many it changed                                                                                                                  |
| `POST /showcase-datasets/:id/visits/book`         | A visit plan only: books every visit still to book on picked sites, or on every matching site at the count confirmed (else a 409), works their `coverage`, `unbooked` and `missed` out again, and answers the visits it booked |
| `POST /showcase-datasets/:id/visits/release`      | Puts named visits that are still booked back to book (a booking's Undo), and works the figures out again                                                                                                                       |

An added row may give any listed field but the id; a field left out is empty (a list field an empty list), so a field
that cannot be empty must be given. A change, one row or many, may only set fields marked `editable`.
