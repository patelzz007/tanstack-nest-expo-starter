# ADR-0044: fast-check for property-based tests

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 1 onwards
- **Decided by:** Owner (answer 44: `fast-check`, as a dev dependency; answer 9: coverage stays at 100%). Agent: the
  fixed seeds and the list of properties; the owner did not choose those separately.
- **Related:** [ADR-0040](ADR-0040-data-grid-decimal-and-money.md), [ADR-0043](ADR-0043-data-grid-csv.md),
  [ADR-0046](ADR-0046-data-grid-spreadsheet-model.md), [ADR-0047](ADR-0047-data-grid-formula-engine.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [dependency decisions](../initiatives/data-grid/DEPENDENCY-DECISIONS.md) §4; spec §11.4

## Context

The spec's §11.4 asks for property tests: deterministic sorting, a range that keeps its anchor and focus, undo then
redo, query round trips, aggregation that does not depend on order, a pivot that keeps every record, and filter
simplification. The repository has no property-based tests (the
[audit](../initiatives/data-grid/DATA-GRID-AUDIT.md) §7), and Vitest has no property testing of its own.

## Options

| Option                   | For                                                | Against                                         |
| ------------------------ | -------------------------------------------------- | ----------------------------------------------- |
| Example tests only       | No dependency                                      | Edge cases nobody thought of stay untested      |
| **fast-check, dev only** | Generated inputs and shrinking; typed; never ships | One more dev dependency; a slower suite         |
| A home-made generator    | No dependency                                      | No shrinking; we would rebuild fast-check badly |

## Decision

**`fast-check` ^5.0.1 is a dev dependency of `@repo/ui-kit-logic`, `@repo/ui` and `@repo/admin`.** Admin uses it for the
showcase's seeded sample data, whose determinism tests are properties (demodata track). Each property suite fixes its seed
in CI (`fc.configureGlobal({ seed })`), so a run can be repeated and a failure reproduced. Property tests count towards
the 100% coverage like any test, and they do not replace example tests of the edge cases.

**Already added:** on the branch `task/data-grid-deps` (whose tip is commit `087a8dea`; this package is commit
`61612d7e`).

### The spec's §7 criteria

| Criterion                  | Answer                                                                 |
| -------------------------- | ---------------------------------------------------------------------- |
| Missing capability         | Generated-input tests for the spec's §11.4 properties                  |
| Existing dependencies      | Vitest has no property testing                                         |
| Maintenance                | Very active; 5.0.1 published 2026-12-17                                |
| React 19                   | Not relevant: test-only                                                |
| Node and runtimes          | Run by Vitest in Node; `engines.node` >=22.12.0, which Node 26 meets   |
| Browser-only parts         | None                                                                   |
| TypeScript strictness      | Written in TypeScript; generic arbitraries need no casts               |
| Bundle size                | None: it never ships                                                   |
| Licence                    | MIT; one dependency, `pure-rand`                                       |
| If it becomes unmaintained | Only tests depend on it; the seeds keep the existing runs reproducible |

## Consequences

- **Good:** the rules that matter most (sorting, history, aggregation, CSV round trips) are tested on inputs nobody
  wrote by hand.
- **Bad:** the suite runs longer; the run count per property is kept small in CI.

## Look at this again when

- A property suite makes CI noticeably slower: lower its run count, or move it to a nightly run.
