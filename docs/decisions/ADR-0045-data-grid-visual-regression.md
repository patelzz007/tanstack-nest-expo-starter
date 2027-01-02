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

## As built (visual track, 2027-01-01)

- `@playwright/test` ^1.66.1 is a dev dependency of `@repo/admin` only. The suites run in Chromium only.
- One manifest, `apps/admin/test/visual/screens.ts`, lists the reference screens. Each entry gives the example route,
  the §11.7 kinds, themes, viewports, densities, target and masks, and unit tests guard it.
- The runs are fixed so the screenshots repeat:
  - region: `Asia/Kuala_Lumpur` and `en-MY`;
  - clock: 2026-01-15T02:00Z;
  - motion: reduced, with animations off and the caret hidden;
  - DPR 1, at 1440×900, 1024×768 and 390×844 (touch);
  - theme: set through next-themes' stored `theme` key.
- **Port:** `VISUAL_PORT`, 3510 by default; ports 3000 to 3003 are refused. The web server always builds fresh.
- **axe:** the kit's `axe-core` is injected with `page.addScriptTag` and checks WCAG 2.2 A and AA. A serious or
  critical result fails. `@axe-core/playwright` is not used (MPL-2.0).
- **CI:** `.github/workflows/visual.yml`, which `verify` does not require.
  - The `update_baselines` dispatch writes the Linux baselines and uploads them.
  - A failed run uploads them too.
- `pnpm test:visual` and `pnpm test:visual:update` run through turbo. The test-placement check (rule 11) accepts
  `apps/admin/test/visual/**/*.visual.ts` and refuses a visual suite anywhere else.

Open: the Linux baselines are bootstrapped from the first CI run. The baseline names still say `comfortable`; they are
renamed `default` when `density()` lands (Phase 2.1). The data-table screen shows a blank band under the sticky header,
to be fixed with the Phase 2 renderer.

## Consequences

- **Good:** visual changes are seen, not assumed.
- **Good:** each preset gets its axe scan in a real browser.
- **Bad:** fonts render differently on macOS and Linux, so there are two sets of baselines to update deliberately.
- **Bad:** the CI job is not required, so a visual change can merge if nobody looks at it.

## Look at this again when

- Docker arrives (deferred in the project profile): baselines could be made in one container for every platform.
- The visual job proves stable enough to be required.
