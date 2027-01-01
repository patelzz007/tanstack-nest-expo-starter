# Testing the data grid

How the data grid's components (`DataTable`, `Spreadsheet` and their cell renderers) are tested. The unit, property and
component tests follow rule 11 and run in `pnpm test`. This guide covers the two suites that run in a real browser, and how the showcase's tables are tested now that every page they
show comes from the API (ADR-0054).

## Visual regression

Playwright takes screenshots of the reference screens of spec §11.7 in the built admin showcase, and compares each with
a baseline committed in the repository. A change that only "still renders" is not accepted: if a screen looks different,
either the change is a bug, or the baseline is updated on purpose and the reviewer sees the new image in the pull
request.

| What                   | Where                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| Configuration          | `apps/admin/playwright.config.ts`                                                          |
| The reference screens  | `apps/admin/test/visual/screens.ts` (one list, the only file to change to add a screen)    |
| Browser helpers        | `apps/admin/test/visual/harness.ts`                                                        |
| The suite              | `apps/admin/test/visual/reference-screens.visual.ts`                                       |
| Baselines              | `apps/admin/test/visual/__screenshots__/reference-screens.visual.ts/<shot>-<platform>.png` |
| Unit tests of the list | `apps/admin/test/__tests__/visual/screens.test.ts` (in `pnpm test`)                        |

The visual suites (`*.visual.ts`) live only in `apps/admin/test/visual/`. `pnpm architecture` refuses one anywhere
else, because Playwright would never collect it.

### What every screenshot holds fixed

- Chromium only, at a device scale factor of 1.
- The time zone `Asia/Kuala_Lumpur`, the locale `en-MY`, and the clock at 2026-01-15 10:00 in Kuala Lumpur
  (`FIXED_NOW` in `harness.ts`). Timers still run.
- Reduced motion, CSS animations and transitions turned off, and the text caret hidden.
- The theme, set as a reader's stored choice is (next-themes' `theme` key in `localStorage`), with the matching
  `prefers-color-scheme`. The suite waits until the theme's class is on `<html>`.
- The example drawn live in the browser, not the server's snapshot, with its fonts loaded, and nothing hovered or
  focused.
- One of three viewports: `desktop-wide` (1440 × 900), `desktop-narrow` (1024 × 768) and `mobile` (390 × 844, with touch).

### Run it

```sh
pnpm test:visual                         # from the root: builds the packages, then the suite
pnpm --filter admin test:visual          # the app only, once the packages are built
VISUAL_PORT=3520 pnpm test:visual        # another port for the preview server
```

Playwright starts two servers and stops both when it ends. First the API (`pnpm --filter @repo/api run build`, then
`start`) on port 3590, or on `VISUAL_API_PORT`, ready once `/health` answers: the showcase's tables read every page
from `/showcase-datasets/:id`, so the reference screens show the rows the API serves. Then it builds the admin app and
previews it on port 3510, or on `VISUAL_PORT`, with `API_URL` pointing at that API. It refuses the dev servers' ports
(3000–3003). The datasets are the same rows the admin used to generate, byte for byte, so the baselines did not change. The first time, install the browser:
`pnpm --filter admin exec playwright install chromium`.

The suite is not part of `pnpm check` or `pnpm ci:local`. In CI it runs in the **Visual** workflow
(`.github/workflows/visual.yml`), on Linux, on every pull request and push to `main`. That job is not required by
`verify`, so a visual failure does not block a merge on its own: read it before merging.

### Read a failure

A failed screen prints three paths: the baseline (`Expected`), the new screenshot (`Received`) and an image of the
pixels that differ (`Diff`), all under `apps/admin/test-results/visual/`. To see them side by side, with a trace of
the run:

```sh
pnpm --filter admin exec playwright show-report
```

In CI, download the `visual-report` artifact of the run and open `playwright-report/index.html`.

### Update the baselines

Only when the new look is intended:

```sh
pnpm test:visual:update                  # rewrites the baselines that differ, and writes missing ones
```

Commit the changed images with the change that caused them, and say why in the commit message.

### Baselines per platform

Fonts render differently on macOS and Linux, so each screenshot has one baseline per platform: `-darwin` for local runs
on a Mac, `-linux` for CI. Both are committed. A run compares only against its own platform's.

A Linux baseline can only be made on Linux. To make or update them:

1. Open the **Visual** workflow in GitHub Actions, choose **Run workflow** on your branch and tick `update_baselines`.
   (A failed run also uploads them: Playwright writes a missing baseline where it belongs.)
2. Download the run's `visual-baselines-linux` artifact.
3. Unzip it into `apps/admin/test/visual/__screenshots__/` and commit the `-linux.png` files.

**Bootstrap.** The first baselines were made on macOS only. The first run of the Visual workflow therefore fails with
"A snapshot doesn't exist … writing actual" for every screen. Take its `visual-baselines-linux` artifact (or run the
workflow with `update_baselines`), commit the `-linux.png` files as above, and later runs compare against them.

### Add a screen

1. Find the example in the showcase: its route is `/components/<family>/<part>#<anchor>`, where `<part>` is its group
   in `features.json` and `<anchor>` its label, both in kebab case. Add the example first if it does not exist.
2. Add an entry to `REFERENCE_SCREENS` in `apps/admin/test/visual/screens.ts`:

   ```ts
   {
     name: "data-table-pinned-columns",
     kinds: ["pinned-columns"],
     example: { family: "data-table", part: "columns-and-layout", anchor: "pinning" },
     themes: ["light", "dark"],
     viewports: ["desktop-narrow"],
     densities: ["compact"],          // optional: picked in the example's own density menu
     target: "page",                  // optional: the viewport rather than the example, for sticky or fixed parts
     masks: ['[data-slot="clock"]'],  // optional: regions that change between runs
   },
   ```

   Each theme, viewport and density makes one screenshot. Two shots of one name throw, since one would overwrite the
   other's baseline.

3. Run `pnpm test:visual`. Each new screen fails once with "writing actual", which writes its darwin baseline. Look at
   every new image before committing it.
4. Get its Linux baseline from CI, as above.

Prefer the example's preview to the whole viewport: it is smaller and does not change when the showcase's layout does.
Mask what moves on its own (a live counter, a random value); fix the data rather than mask it where you can.

### The reference screens of spec §11.7

`kinds` on each screen says which of these it stands for. Every kind has a screen but `editing`.

| Kind (`ReferenceKind`)  | Screens                                    | What it shows                                                  |
| ----------------------- | ------------------------------------------ | -------------------------------------------------------------- |
| `light-theme`           | `data-table-overview`                      |                                                                |
| `dark-theme`            | `data-table-overview`                      | Also taken dark: mobile cards, KPIs, the Spreadsheet           |
| `compact-density`       | `data-table-layout`                        |                                                                |
| `default-density`       | `data-table-overview`, `data-table-layout` |                                                                |
| `spacious-density`      | `data-table-layout`                        |                                                                |
| `sticky-header`         | `data-table-layout`                        |                                                                |
| `pinned-columns`        | `data-table-pinning`                       | A column pinned at each side, at the narrow desktop            |
| `mobile`                | `data-table-mobile-cards`                  | The cards at 390 px, light and dark                            |
| `empty-loading-error`   | `data-table-states`                        | The first load's skeleton; empty and error need a click        |
| `grouped`               | `data-table-grouping`                      | Grouped by type, with group and grand totals                   |
| `analytics`             | `data-table-kpis`                          | KPIs with sparklines, light and dark                           |
| `spreadsheet-selection` | `spreadsheet-overview`                     | The first cell selected as the sheet opens, light and dark     |
| `editing`               | not yet                                    | A cell in its editor needs a click the suite does not make yet |

The suite only opens an example and picks a density. A screen that needs another step (an editor, the empty and error
states) needs a step added to `harness.ts` first.

## Accessibility in the browser

The same suite runs axe-core over each reference screen, once per theme, at the screen's first viewport. In a real
browser axe measures what jsdom cannot, colour contrast above all, which differs between themes. It checks the WCAG
2.2 A and AA rules (answer 58) inside the example's preview, and fails on any problem axe rates serious or critical,
as the kit's jsdom check (`packages/ui/test/axe.ts`) does. A failure lists each rule, the help text, the selectors of
the elements at fault and their HTML.

axe is not a Playwright plugin here: `harness.ts` injects the `axe-core` that `@repo/ui` already depends on with
`page.addScriptTag`. `@axe-core/playwright` is not used, because its licence (MPL-2.0) is not approved.

Every screen added to `screens.ts` is scanned; there is nothing else to add. To scan a page outside the list, call
`accessibilityViolations(page, selector)` from `harness.ts` after `openExample`.

## The showcase's tables and the API

Every showcase table reads its rows from the API's `showcase-datasets` context, which sorts, filters, searches, pages,
counts, groups and changes them (ADR-0054). The suites are split along that line:

| What                                        | Where                                                    | Against                                                              |
| ------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------- |
| Sorting, filtering, search, facets, changes | `apps/api/src/contexts/showcase-datasets/**/*.spec.ts`   | the domain and the in-memory grid, with typed fakes of the ports     |
| The endpoints, one e2e per family           | `apps/api/test/showcase-datasets.e2e-spec.ts`            | the API started in the test, over the stored datasets                |
| The stored files                            | `infrastructure/dataset-files.spec.ts`                   | every `data/*.json`: it loads, parses with its contract, fingerprint |
| An example's queries and states             | `apps/admin/src/features/showcase/examples/**/__tests__` | `fakeShowcaseApi` (`apps/admin/test/showcase/fake-showcase-api.tsx`) |
| The first page in the server's HTML         | `apps/admin/test/ssr/routes.ssr.ts` (`pnpm test:ssr`)    | the SSR stub (`packages/query/test/stub-api.ts`, `showcasePages`)    |
| The reference screens                       | `apps/admin/test/visual` (`pnpm test:visual`)            | the real API, which Playwright starts                                |

An example's test renders it over `fakeShowcaseApi(answer, answers)`: a fake API behind `fetch`, so the table's real
adapter, cache and cancellation run. `answer` says what each page query returns, and the test checks the `GridQuery`
the table sent (`asked`) and what it shows, not that the fake sorted rightly: that is the API's test. `answers` adds
facets, descriptions (`meta`) and row changes. Without one, the examples render over `NO_ROWS` (the sweeps do).

In development, `pnpm --filter @repo/admin dev` starts the API with it (`turbo.json`, `with`), and the admin reads it
at `API_URL`, `http://localhost:4000` unless set.
