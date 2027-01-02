# ADR-0053: How the data grid's performance is measured

- **Status:** Accepted (2027-01-01, at integration); built with the bench track
- **Decided by:** Owner (answer 46: Vitest bench, run locally, results in a document, no CI gate; answer 47: lazy
  chunks, a budget per component, a warning rather than a failure). Agent: where benchmarks live, the million-record
  script and the bundle probe below.
- **Related:** [ADR-0045](ADR-0045-data-grid-visual-regression.md), [ADR-0048](ADR-0048-data-grid-virtualisation.md),
  [ADR-0052](ADR-0052-data-grid-server-translation.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the bench track's draft

## Context

Spec §5.11 sets performance targets for the grid: the first render, a state update, scrolling, a million remote
records, and memory. §13.5 adds bundle size. The owner chose local measurement over a CI gate (answer 46), and
warnings over failures for bundle budgets (answer 47). Three questions follow:

- where the benchmarks live;
- how the million-record scenario runs without leaving a server behind;
- what a budget is measured on before an app renders the grid.

## Options

| Option                                                    | For                                 | Against                                         |
| --------------------------------------------------------- | ----------------------------------- | ----------------------------------------------- |
| A separate benchmarks package                             | Isolated                            | Far from the code; imports through entries only |
| **`*.bench.ts(x)` in `__tests__/` beside the code**       | Same rule as tests; private imports | Needs the placement check to know the suffix    |
| A CI job with thresholds                                  | Catches regressions                 | Answer 46 declined it; shared runners are noisy |
| Budgets measured on the apps' bundles only                | The real cost                       | No app renders the grid yet                     |
| **Budgets on a bundle probe in `packages/ui` until then** | Measurable now, one chunk per entry | A proxy for an app's chunk                      |

## Decision

1. **Benchmarks sit beside the code they measure.** They are `*.bench.ts(x)` files in `__tests__/`, and rule 11's
   placement check (`pnpm architecture`) refuses them anywhere else.
   - `pnpm bench` runs them through turbo, one package and one file at a time.
   - `pnpm test`, the coverage run and `pnpm ci:local` never collect them: Vitest's `benchmark.include` picks them up,
     and `test.include` does not.
2. **The million-record scenario is `pnpm bench:million`.** It is a tested quality-gates script that:
   - builds the API and starts it with the fixtures enabled;
   - pages through the real HTTP endpoint;
   - stops the API by its pid.
3. **Bundle budgets are gzip budgets per component** (`packages/quality-gates/src/bundle-budgets.ts`).
   - They are measured on a bundle probe (`packages/ui/bundle-probe.config.ts`) until an app renders the grid.
   - `pnpm budgets` prints the sizes and warns, and always exits 0. It also checks that ExcelJS, jsPDF and the import
     worker never reach an app's main bundle.
4. **Results are recorded in `packages/ui/docs/data-grid/PERFORMANCE.md`**, with the machine and how far to trust them.

## Consequences

- The numbers are specific to one machine. They are upper bounds, because Vite's module runner adds a getter to every
  cross-module call.
- Nothing fails CI when the grid gets slower. A regression shows only when someone runs `pnpm bench` and compares
  against PERFORMANCE.md.
- jsdom has no layout and does not scroll, so frame rates are measured in a browser, separately.
- When an app adopts the grid, its chunk gets a budget target in place of the probe's.

## Look at this again when

- An app renders the grid: move the budgets to its chunks.
- A stable CI runner exists: reconsider a regression gate, with the owner.
