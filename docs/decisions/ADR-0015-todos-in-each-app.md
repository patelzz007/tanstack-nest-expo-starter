# ADR-0015: Each app has its own todos code

- **Status:** Accepted (accepted 2026-12-30). It replaced a shared package, `packages/demo-todos`, which was removed.
- **Decided by:** Owner: the demo should be standalone in each app
- **Related:** [ADR-0001](ADR-0001-own-wrapper-over-rest.md), [ADR-0011](ADR-0011-optimistic-updates.md)
- **Source:** "Changes after approval" in the [plan](../initiatives/tanstack-query/IMPLEMENTATION-PLAN.md)

## Context

The todos demo exists in web, admin and mobile. Its hooks and its rules for the cache were first shared in a package.

## Options

| Option                  | For                                                                     | Against                                                                                                             |
| ----------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Written in each app** | Each app can be read, changed or deleted alone; a clear example to copy | Web and admin have nearly the same model files, and a fix is made twice                                             |
| A shared package        | One place for a fix                                                     | The apps differ: numbered pages on web, a growing list on mobile, more in admin; every difference becomes an option |

## Decision

`apps/*/src/features/todos` holds everything about todos in that app. What stays shared is what every feature needs: the
contract and the wrapper.

## Consequences

- **Good:** mobile puts a new todo at the top, web puts it where the table sorts it, and neither knows about the other.
- **Bad:** about 320 lines of `application/` are the same in web and admin. A bug fixed in one must be looked for in the other.
- This is a choice for a demo that is meant to be copied. It is not a rule against sharing.

## Look at this again when

- A real feature needs the same rules in two apps, and a difference between them would be a mistake.
