import { describe, expect, it } from "vite-plus/test";

import { checkTestPlacement } from "../test-placement.ts";
import { explain } from "../violation.ts";

/** Where the check says each file should go, or `null` when it is where it belongs. */
function placement(file: string): string | null {
  return checkTestPlacement(file).at(0)?.instead ?? null;
}

describe("checkTestPlacement", () => {
  it.each([
    "packages/ui/src/components/__tests__/button.test.tsx",
    "packages/quality-gates/src/__tests__/run.test.ts",
    "packages/ui-native/src/lib/__tests__/filters.test.ts",
    "apps/web/src/features/todos/application/__tests__/todo-keys.test.ts",
    "apps/web/src/__tests__/routes/index.test.tsx",
    "apps/admin/src/__tests__/routes/showcase/$slug.test.tsx",
    "apps/mobile/src/__tests__/app/(tabs)/index.test.tsx",
    "apps/docs/src/components/__tests__/nav.test.tsx",
    "apps/admin/__tests__/dev-server.test.ts",
    "packages/ui/test/__tests__/axe.test.tsx",
    "packages/ui/test/__tests__/resize-observer-stub.test.ts",
    "apps/mobile/test/__tests__/fakes/fake-phone.test.ts",
    "packages/ui-kit-logic/src/data-grid/query/__tests__/grid-query-run.bench.ts",
    "packages/ui/src/components/data-table/__tests__/data-table.bench.tsx",
  ])("passes %s, which is in a __tests__ folder beside its code", (file) => {
    expect(checkTestPlacement(file)).toEqual([]);
  });

  it.each([
    "apps/api/src/contexts/todos/domain/todo.spec.ts",
    "apps/api/test/todos.e2e-spec.ts",
    "apps/api/src/main.test.ts",
    "apps/web/test/ssr/routes.ssr.ts",
    "apps/web/test/ssr/hydration.ssr.test.tsx",
    "apps/admin/test/visual/data-table.visual.ts",
    "apps/admin/test/visual/data-grid/analytics.visual.ts",
    "apps/admin/test/visual/harness.ts",
    "apps/web/e2e/todos.test.ts",
    "packages/ui/node_modules/some-kit/index.test.ts",
    "packages/ui/dist/button.test.ts",
    "packages/ui/node_modules/some-kit/screen.visual.ts",
    "apps/admin/dist/screen.visual.ts",
    "packages/ui/test/setup.ts",
    "apps/mobile/test/fake-phone.ts",
    "packages/ui/src/components/button.tsx",
    "README.test.ts",
  ])("leaves %s alone: it is not a unit test of a front-end app or a package", (file) => {
    expect(checkTestPlacement(file)).toEqual([]);
  });

  it.each([
    [
      "packages/ui/test/button.test.tsx",
      "move it into the __tests__/ folder beside the code it tests: if it tests packages/ui/src/button.tsx, that is packages/ui/src/__tests__/button.test.tsx.",
    ],
    [
      "packages/ui-kit-logic/tests/qr/encode.test.ts",
      "move it into the __tests__/ folder beside the code it tests: if it tests packages/ui-kit-logic/src/qr/encode.ts, that is packages/ui-kit-logic/src/qr/__tests__/encode.test.ts.",
    ],
    [
      "packages/ui/test/helpers/__tests__/axe.test.tsx",
      "move it into the __tests__/ folder beside the code it tests: if it tests packages/ui/src/helpers/axe.tsx, that is packages/ui/src/helpers/__tests__/axe.test.tsx.",
    ],
    [
      "packages/ui/test/helpers/axe.test.tsx",
      "move it into the __tests__/ folder beside the code it tests: if it tests packages/ui/src/helpers/axe.tsx, that is packages/ui/src/helpers/__tests__/axe.test.tsx.",
    ],
    [
      "packages/ui/tests/__tests__/axe.test.tsx",
      "move it into the __tests__/ folder beside the code it tests: if it tests packages/ui/src/axe.tsx, that is packages/ui/src/__tests__/axe.test.tsx.",
    ],
    [
      "apps/admin/src/features/showcase/catalog.test.tsx",
      "move it into the __tests__/ folder beside the code it tests: if it tests apps/admin/src/features/showcase/catalog.tsx, that is apps/admin/src/features/showcase/__tests__/catalog.test.tsx.",
    ],
    [
      "apps/admin/dev-server.test.ts",
      "move it into the __tests__/ folder beside the code it tests: if it tests apps/admin/dev-server.ts, that is apps/admin/__tests__/dev-server.test.ts.",
    ],
  ])("refuses %s and says where it belongs", (file, instead) => {
    expect(placement(file)).toBe(instead);
  });

  it.each([
    [
      "packages/ui-kit-logic/src/data-grid/query/grid-query-run.bench.ts",
      "move it into the __tests__/ folder beside the code it measures: if it measures packages/ui-kit-logic/src/data-grid/query/grid-query-run.ts, that is packages/ui-kit-logic/src/data-grid/query/__tests__/grid-query-run.bench.ts.",
    ],
    [
      "packages/ui/test/data-table.bench.tsx",
      "move it into the __tests__/ folder beside the code it measures: if it measures packages/ui/src/data-table.tsx, that is packages/ui/src/__tests__/data-table.bench.tsx.",
    ],
    [
      "packages/ui-kit-logic/bench/csv-parser.bench.ts",
      "move it into the __tests__/ folder beside the code it measures: if it measures packages/ui-kit-logic/bench/csv-parser.ts, that is packages/ui-kit-logic/bench/__tests__/csv-parser.bench.ts.",
    ],
  ])("refuses the benchmark %s and says where it belongs", (file, instead) => {
    expect(placement(file)).toBe(instead);
  });

  it("explains a misplaced benchmark: the bench runner collects only __tests__ folders", () => {
    expect(checkTestPlacement("packages/ui-kit-logic/src/data-grid/csv/csv-parser.bench.ts").flatMap(explain)).toEqual([
      "✗ packages/ui-kit-logic/src/data-grid/csv/csv-parser.bench.ts: is a benchmark outside a __tests__/ folder.",
      '  Rule: rule 11, "Where tests live — a __tests__/ folder beside the code": a benchmark (`*.bench.ts(x)`) sits in a __tests__/ folder next to the code it measures, as a unit test does.',
      "  Why: `pnpm bench` collects only the __tests__/ folders, so a benchmark elsewhere never runs; and the coverage run leaves __tests__/ out, so a benchmark there never counts as uncovered code.",
      "  Instead: move it into the __tests__/ folder beside the code it measures: if it measures packages/ui-kit-logic/src/data-grid/csv/csv-parser.ts, that is packages/ui-kit-logic/src/data-grid/csv/__tests__/csv-parser.bench.ts.",
    ]);
    expect(checkTestPlacement("packages/ui/test/grid.bench.ts").at(0)?.problem).toBe(
      "is a benchmark in packages/ui/test/, which holds only the tests' support files.",
    );
  });

  it("refuses a benchmark inside a route tree, and points at the mirrored tree", () => {
    expect(placement("apps/admin/src/routes/showcase/__tests__/grid.bench.ts")).toBe(
      "move it to apps/admin/src/__tests__/routes/showcase/grid.bench.ts, and import the route from there.",
    );
  });

  it.each([
    [
      "apps/web/src/routes/todos.test.tsx",
      "move it to apps/web/src/__tests__/routes/todos.test.tsx, and import the route from there.",
    ],
    [
      "apps/admin/src/routes/showcase/__tests__/$slug.test.tsx",
      "move it to apps/admin/src/__tests__/routes/showcase/$slug.test.tsx, and import the route from there.",
    ],
    [
      "apps/mobile/src/app/(tabs)/__tests__/index.test.tsx",
      "move it to apps/mobile/src/__tests__/app/(tabs)/index.test.tsx, and import the route from there.",
    ],
  ])("refuses %s inside a route tree, even in a __tests__ folder, and points at the mirrored tree", (file, instead) => {
    expect(placement(file)).toBe(instead);
  });

  it.each([
    ["apps/admin/src/features/showcase/data-table.visual.ts", "apps/admin/test/visual/data-table.visual.ts"],
    ["apps/admin/test/data-table.visual.ts", "apps/admin/test/visual/data-table.visual.ts"],
    ["apps/admin/__tests__/data-table.visual.tsx", "apps/admin/test/visual/data-table.visual.ts"],
    ["apps/web/test/visual/todos.visual.ts", "apps/admin/test/visual/todos.visual.ts"],
    ["packages/ui/src/components/__tests__/button.visual.ts", "apps/admin/test/visual/button.visual.ts"],
    ["apps/admin/test/visual/data-table.visual.tsx", "apps/admin/test/visual/data-table.visual.ts"],
  ])("refuses the visual suite %s: Playwright collects only apps/admin/test/visual/**/*.visual.ts", (file, target) => {
    expect(placement(file)).toBe(
      `move it to ${target}, and open the screen through the built admin showcase (test/visual/harness.ts).`,
    );
  });

  it("explains a visual suite outside its folder: Playwright would never run it", () => {
    expect(checkTestPlacement("apps/admin/src/data-table.visual.ts").flatMap(explain)).toEqual([
      "✗ apps/admin/src/data-table.visual.ts: is a visual suite outside apps/admin/test/visual.",
      '  Rule: rule 11, "Where tests live — a __tests__/ folder beside the code": the browser suites keep their own folders, and the visual ones are in apps/admin/test/visual.',
      "  Why: Playwright collects only apps/admin/test/visual/**/*.visual.ts, so a visual suite elsewhere never runs, and its screen is never compared.",
      "  Instead: move it to apps/admin/test/visual/data-table.visual.ts, and open the screen through the built admin showcase (test/visual/harness.ts).",
    ]);
  });

  it("explains a misplaced test: which file, which rule, why and where it should go", () => {
    expect(checkTestPlacement("packages/tokens/test/copies.test.ts").flatMap(explain)).toEqual([
      "✗ packages/tokens/test/copies.test.ts: is a test in packages/tokens/test/, which holds only the tests' support files.",
      '  Rule: rule 11, "Where tests live — a __tests__/ folder beside the code": a unit test sits in a __tests__/ folder next to the code it tests.',
      "  Why: A test beside its code is found, moved and deleted with it, and the runners collect the __tests__/ folders, so a test elsewhere can silently stop running.",
      "  Instead: move it into the __tests__/ folder beside the code it tests: if it tests packages/tokens/src/copies.ts, that is packages/tokens/src/__tests__/copies.test.ts.",
    ]);
    expect(checkTestPlacement("packages/seo/src/head.test.ts").at(0)?.problem).toBe("is a test outside a __tests__/ folder.");
  });

  it("explains a test in a route tree: the router reads every file there", () => {
    expect(checkTestPlacement("apps/web/src/routes/index.test.tsx").flatMap(explain)).toEqual([
      "✗ apps/web/src/routes/index.test.tsx: is a test inside apps/web/src/routes, the route tree.",
      '  Rule: rule 11, "Where tests live — a __tests__/ folder beside the code": the route tests mirror the route tree in apps/web/src/__tests__/routes.',
      "  Why: TanStack Router's generator reads every file under src/routes, and would take a __tests__ folder there for a pathless route.",
      "  Instead: move it to apps/web/src/__tests__/routes/index.test.tsx, and import the route from there.",
    ]);
    expect(checkTestPlacement("apps/mobile/src/app/index.test.tsx").at(0)?.why).toBe(
      "Expo Router bundles every file under src/app into the app, so a test there would ship to the phone.",
    );
  });
});
