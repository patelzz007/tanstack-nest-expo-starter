# ADR-0039: Errors: throw only for duplicate ids, warn for everything else

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 1
- **Decided by:** Owner (Phase 0 answer 7: keep throwing for duplicate ids, which would corrupt selection and editing;
  warn for everything else, including orphan filters and unknown saved columns; answer 30: a missing feature
  dependency warns in every environment). Agent: the list of warnings, their codes and what the grid does after each;
  the owner did not choose those separately.
- **Related:** [ADR-0032](ADR-0032-data-grid-feature-registration.md), [ADR-0034](ADR-0034-data-grid-ports.md),
  [ADR-0035](ADR-0035-data-grid-preferences.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md), defect D13

## Context

Today a duplicate column id throws (`packages/ui-kit-logic/src/table/column-ids.ts:91`), and so does a filter without a
matching column (`:115`). Answer 30 already makes a missing feature dependency a warning. The other configuration
mistakes had no rule.

A duplicate row or column id is different from the rest: selection, focus, editing and history all find a cell by its
row and column id, so two cells with one id would silently act on the wrong one.

## Options

| Option                                                            | For                                                      | Against                                                            |
| ----------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------ |
| Throw for every configuration mistake                             | Loud; nothing half-works                                 | One old saved column breaks a page in production                   |
| Warn for everything, duplicate ids included                       | A grid always renders                                    | Duplicate ids corrupt selection and edits without anyone seeing it |
| **Throw only for duplicate row or column ids; warn for the rest** | Stops only what corrupts data; the rest degrades visibly | Two kinds of failure to learn                                      |
| Warn in development only                                          | A quiet production console                               | Against answer 30; mistakes in production are never seen           |

## Decision

**Two mistakes throw**: duplicate row ids and duplicate column ids. The error names the ids.

**Everything else warns**, in development, test and production, through the `GridWarnings` port
([ADR-0034](ADR-0034-data-grid-ports.md)). A warning is a typed value with a `code`, sent once per grid for the same
code and subject. The grid then goes on with less:

| Mistake                       | What the grid does                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| A missing feature dependency  | Turns the dependent feature off, and those that need it                               |
| A feature listed twice        | Keeps the first                                                                       |
| Invalid feature options       | Does not register the feature                                                         |
| An orphan filter (no column)  | Drops the filter                                                                      |
| An unknown saved column       | Drops the column from the preferences ([ADR-0035](ADR-0035-data-grid-preferences.md)) |
| Preferences it cannot migrate | Discards them and starts from the defaults                                            |

**Domain errors are values**, not exceptions: a domain operation answers with a `GridResult`, and a command with
`applied`, `rejected` or `conflict` ([ADR-0034](ADR-0034-data-grid-ports.md)).

## Consequences

- **Good:** an old saved layout or a filter for a removed column never takes a page down.
- **Good:** tests assert each warning through a memory adapter, by its code.
- **Bad:** a grid with a mistake renders with less than intended; someone must read the warning.
- **Bad:** today's throw for an orphan filter becomes a warning, so a test that expected the throw changes.

## Look at this again when

- A warning is ignored in production often enough to cause harm: report it to monitoring as well as the console.
- Another mistake turns out to corrupt data: it joins the duplicate ids.
