# ADR-0049: Nested folders for low-level components in `@repo/ui`

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 1
- **Decided by:** Owner (answer 11: "nested, and nested folders are now allowed for low-level components" in general).
  Agent: the export rule and the profile entry; the owner did not choose those separately.
- **Related:** [ADR-0031](ADR-0031-data-grid-components.md); rule
  [60](../../rules/02-platforms-and-technical-stack/60-frontend-architecture-and-folder-structure.md) §15; rule
  [11](../../rules/04-quality-testing-and-verification/11-testing-vitest.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51)

## Context

The kit's components were kept flat, one file each, with a few folders (`packages/ui/src/components/cascader/`,
`code-block/`, `event-calendar/`, `filters/`, `gantt/`). `@repo/ui` exports `./components/*` as
`./src/components/*.tsx` (`packages/ui/package.json:10`), so a folder has no entry of its own. The spec's structure is
nested, and the grid is too large for one file per component.

## Options

| Option                                                                      | For                                             | Against                                              |
| --------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------- |
| Keep components flat, with long file names                                  | One shape                                       | The grid would be dozens of long names in one folder |
| **A component may be a folder with an `index.ts` and its own export entry** | Split by concern; one public path per component | Two shapes of component in the kit                   |

## Decision

A component of `@repo/ui` may be a folder with an `index.ts`, sub-folders, and a `__tests__/` beside each. Its public
path is an explicit entry in `packages/ui/package.json` `exports`, which takes precedence over the `./components/*`
pattern. `internal/` stays unexported. The project profile records the rule.

## Consequences

- **Good:** large components are split by concern without long file names.
- **Bad:** two shapes of component in the kit.
- **Bad:** each folder needs its own export entry, or it cannot be imported.

## Look at this again when

- Most components are folders: make the folder the default and the pattern match it.
