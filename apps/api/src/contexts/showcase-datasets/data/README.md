# Showcase datasets

The seeded, invented data of the admin showcase's data tables and spreadsheets (#51): one file per dataset, served by
`ShowcaseDatasetsModule` through the grid protocol, so that every sort, filter, search and count runs in the API and
never in the browser (the owner's decision; ADR-0054).

These files are the source of the data. They were written once from the admin's former seeded generators
(`apps/admin/src/features/showcase/sample-data/data-grid/`, which go once every example reads the API), and each keeps that generator's fingerprint,
so the showcase's screenshots did not change. Edit a file by hand only with its fingerprint (the tests say which
one no longer matches).

## A file

| Key           | What it holds                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------ |
| `id`          | The dataset's id, also the file's name                                                                             |
| `scenario`    | The showcase scenario it serves: its catalogue number, title, public component and preset                          |
| `rowId`       | The field no two rows share                                                                                        |
| `fingerprint` | A hash of the first 100 rows and the workbook (`dataset-files.spec.ts` checks it and pins every one)               |
| `generated`   | `true` when a seeded generator makes the rows (`infrastructure/generated/`), which the file then leaves out        |
| `fields`      | The allow-list: each field's kind, whether it may be empty, sorted, searched, counted and changed, and its choices |
| `columns`     | The column hints of the demos (renderer, format, aggregation), which the API stores and never reads                |
| `workbook`    | A spreadsheet scenario's formulas, as the kit's formula engine takes them, or `null`                               |
| `variants`    | The sizes it is served at, each under its own id (`team-members-200`) with its own key figures                     |
| `rows`        | The rows, one per line, so that a change of a row is a change of one line                                          |

A field that is not listed cannot be sorted, filtered, searched, counted, exported or changed: a query that names it is
refused with `VALIDATION_FAILED` and the path of the part that named it.

## The generated ones

`inventory-manager`, `prospect-database` and `audit-log` hold 10,000 to 100,000 rows, about 4 to 24 MB each as JSON.
Their files hold only the description; the rows are made from their seeds by the generator adapter behind the same
repository port, identical to what the admin generated.

## Changes

`PATCH /showcase-datasets/:id/rows/:rowId` changes a row in the API's memory only. A restart brings these files back.
