# ADR-0045: Visual regression with Playwright

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 2
- **Decided by:** Owner (answer 45: left to the implementer; answer 58: an axe scan for each preset). Agent: the choice
  of Playwright, where the tests live, the baselines and the CI job; the owner approved it with the Phase 0 gate, without
  choosing it separately.
- **Related:** [ADR-0031](ADR-0031-data-grid-components.md), rule
  [11](../../rules/04-quality-testing-and-verification/11-testing-vitest.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [dependency decisions](../initiatives/data-grid/DEPENDENCY-DECISIONS.md) §5; spec §11.7

## Context

UI behaviour is checked in jsdom only, and pages are only load-checked in a browser (`rules/project-profile.md`). The
spec's §11.7 asks for screenshots of the grid's reference screens: light and dark, three densities, grouped,
analytics, spreadsheet selection, editing, empty, loading, error, mobile width, pinned columns and the sticky header.

## Options

| Option                                      | For                                                                       | Against                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------- |
| **`@playwright/test`**                      | `toHaveScreenshot()` with thresholds, masks and no animations; Apache-2.0 | About 150 MB of Chromium in CI                            |
| Vitest browser mode with screenshot asserts | The same runner as the unit tests                                         | A younger API; it needs Playwright as its provider anyway |
| Storybook test runner and Chromatic         | Hosted review of changes                                                  | New tooling and a hosted service                          |
| `@axe-core/playwright` for the axe scans    | Ready-made                                                                | MPL-2.0, not approved                                     |

## Decision

**`@playwright/test` (1.66.1 when chosen) is a dev dependency**, added in Phase 2 by the visual-regression work, which
builds the harness. It is not on the branch `task/data-grid-deps`.

- Screenshots of the spec's §11.7 screens against the built admin showcase, in `apps/admin/test/visual/*.visual.ts`,
  with baselines committed in `apps/admin/test/visual/__screenshots__/`.
- Baselines are per platform (`-darwin`, `-linux`). CI compares against the Linux ones; the owner's Mac keeps the
  darwin ones for local runs.
- `pnpm test:visual` runs them locally and in a separate CI job that `verify` does not require.
- axe runs in the same pages by injecting the `axe-core` the kit already depends on, so no new package is needed.
- The test-placement check (`packages/quality-gates/src/test-placement.ts`) accepts `test/visual/`, as it accepts
  `test/ssr/`.

### The spec's §7 criteria

| Criterion                  | Answer                                                                           |
| -------------------------- | -------------------------------------------------------------------------------- |
| Missing capability         | Screenshots in a real browser, compared with committed baselines                 |
| Existing dependencies      | None; Vitest's browser mode would need Playwright anyway                         |
| Maintenance                | Very active (Microsoft); 1.66.1 published 2026-12-17                             |
| React 19                   | Not relevant: it drives built pages                                              |
| Node and runtimes          | `engines.node` >=20; dev only                                                    |
| Browser-only parts         | Browser binaries (Chromium only for baselines), cached in CI                     |
| TypeScript strictness      | Written in TypeScript, fully typed                                               |
| Bundle size                | None: it never ships                                                             |
| Licence                    | Apache-2.0                                                                       |
| If it becomes unmaintained | The screens and states are listed in one manifest that another runner could read |

## Consequences

- **Good:** visual changes are seen, not assumed.
- **Good:** each preset gets its axe scan in a real browser.
- **Bad:** fonts render differently on macOS and Linux, so there are two sets of baselines to update deliberately.
- **Bad:** the CI job is not required, so a visual change can merge if nobody looks at it.

## Look at this again when

- Docker arrives (deferred in the project profile): baselines could be made in one container for every platform.
- The visual job proves stable enough to be required.
