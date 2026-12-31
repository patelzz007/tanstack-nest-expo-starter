import { posix } from "node:path";

import type { Violation } from "./violation.ts";

/**
 * A unit test or a benchmark of a front-end app or of a package: the workspace, and the path inside it. The API's tests
 * are specs.
 */
const UNIT_TEST = /^(?<workspace>apps\/(?:web|admin|docs|mobile)|packages\/[^/]+)\/(?<inside>.+\.(?:test|bench)\.tsx?)$/;
/** A benchmark (`*.bench.ts(x)`, Vitest bench): it lives where a unit test does, and `pnpm bench` collects it there. */
const BENCHMARK = /\.bench\.tsx?$/;
/** Folders that hold no test of the repository's own: installed and built code, and the browser suites. */
const EXEMPT_FOLDERS = new Set(["node_modules", "dist", "e2e"]);
/** The suites that request the built server's pages. They keep their place in the package's test/ folder. */
const SERVER_SUITE = /\.ssr\./;
/** The browser suites that compare the built admin showcase's screens with their baselines (Playwright, ADR-0041). */
const VISUAL_SUITE = /\.visual\.tsx?$/;
/** The one place Playwright collects them from (apps/admin/playwright.config.ts): `*.visual.ts`, nested or not. */
const VISUAL_FOLDER = "apps/admin/test/visual/";
const COLLECTED_VISUAL_SUITE = /^apps\/admin\/test\/visual\/(?:.+\/)?[^/]+\.visual\.ts$/;
/** The folder at a workspace's root that holds only the tests' support files: setup, fakes, mocks and harnesses. */
const SUPPORT_FOLDER = /^(?<folder>tests?)\//;
/** The tests of those support files, beside them in `test/__tests__/`: the one test folder that test/ may hold. */
const SUPPORT_TESTS = /^test\/__tests__\//;
const TESTS_FOLDER = "__tests__";
const RULE = 'rule 11, "Where tests live — a __tests__/ folder beside the code"';

/** A folder whose every file a router reads, so that its tests mirror it in a `__tests__/` folder outside it. */
interface RouteTree {
  readonly folder: string;
  readonly tests: string;
  readonly why: string;
}

const TANSTACK_ROUTES =
  "TanStack Router's generator reads every file under src/routes, and would take a __tests__ folder there for a pathless route.";

const ROUTE_TREES: RouteTree[] = [
  { folder: "apps/web/src/routes/", tests: "apps/web/src/__tests__/routes/", why: TANSTACK_ROUTES },
  { folder: "apps/admin/src/routes/", tests: "apps/admin/src/__tests__/routes/", why: TANSTACK_ROUTES },
  {
    folder: "apps/mobile/src/app/",
    tests: "apps/mobile/src/__tests__/app/",
    why: "Expo Router bundles every file under src/app into the app, so a test there would ship to the phone.",
  },
];

/** The path without its `__tests__` folders: where a test of a route sits in the mirrored tree. */
function withoutTestsFolders(path: string): string {
  return path
    .split("/")
    .filter((part) => part !== TESTS_FOLDER)
    .join("/");
}

/** `folder/name.test.ts` as `folder/__tests__/name.test.ts`. A folder of "." is the workspace's root. */
function besideCode(folder: string, name: string): string {
  return posix.join(folder, TESTS_FOLDER, name);
}

/** A test inside a route tree, and the place in the mirrored tree where it belongs. */
function routeTestViolation(file: string, tree: RouteTree): Violation {
  const target = `${tree.tests}${withoutTestsFolders(file.slice(tree.folder.length))}`;

  return {
    file,
    problem: `is a test inside ${tree.folder.slice(0, -1)}, the route tree.`,
    rule: `${RULE}: the route tests mirror the route tree in ${tree.tests.slice(0, -1)}.`,
    why: tree.why,
    instead: `move it to ${target}, and import the route from there.`,
  };
}

/** A visual suite that Playwright would never collect: outside its folder, or written as `.tsx`. */
function visualSuiteViolation(file: string): Violation {
  const name = posix.basename(file).replace(VISUAL_SUITE, ".visual.ts");
  const inFolder = file.startsWith(VISUAL_FOLDER);

  return {
    file,
    problem: inFolder
      ? "is a visual suite written as .tsx, which Playwright does not collect."
      : `is a visual suite outside ${VISUAL_FOLDER.slice(0, -1)}.`,
    rule: `${RULE}: the browser suites keep their own folders, and the visual ones are in ${VISUAL_FOLDER.slice(0, -1)}.`,
    why: `Playwright collects only ${VISUAL_FOLDER}**/*.visual.ts, so a visual suite elsewhere never runs, and its screen is never compared.`,
    instead: `move it to ${inFolder ? posix.join(posix.dirname(file), name) : posix.join(VISUAL_FOLDER, name)}, and open the screen through the built admin showcase (test/visual/harness.ts).`,
  };
}

/** A test or a benchmark outside a `__tests__/` folder, or in the workspace's support folder, and where it belongs. */
function misplacedTestViolation(file: string, workspace: string, inside: string): Violation {
  const name = posix.basename(inside);
  const code = name.replace(/\.(?:test|bench)(\.tsx?)$/, "$1");
  const bench = BENCHMARK.test(name);
  const kind = bench ? "benchmark" : "test";
  const verb = bench ? "measures" : "tests";
  const support = SUPPORT_FOLDER.exec(inside)?.groups?.["folder"];
  // A test in the support folder most likely tests the code at the same path under src/.
  const folder = posix.dirname(
    withoutTestsFolders(support === undefined ? inside : posix.join("src", inside.slice(support.length + 1))),
  );
  const target = posix.join(workspace, besideCode(folder, name));

  return {
    file,
    problem:
      support === undefined
        ? `is a ${kind} outside a __tests__/ folder.`
        : `is a ${kind} in ${workspace}/${support}/, which holds only the tests' support files.`,
    rule: bench
      ? `${RULE}: a benchmark (\`*.bench.ts(x)\`) sits in a __tests__/ folder next to the code it measures, as a unit test does.`
      : `${RULE}: a unit test sits in a __tests__/ folder next to the code it tests.`,
    why: bench
      ? "`pnpm bench` collects only the __tests__/ folders, so a benchmark elsewhere never runs; and the coverage run leaves __tests__/ out, so a benchmark there never counts as uncovered code."
      : "A test beside its code is found, moved and deleted with it, and the runners collect the __tests__/ folders, so a test elsewhere can silently stop running.",
    instead: `move it into the __tests__/ folder beside the code it ${verb}: if it ${verb} ${posix.join(workspace, folder, code)}, that is ${target}.`,
  };
}

/**
 * Rule 11's check: every unit test (`*.test.ts(x)`) and benchmark (`*.bench.ts(x)`) of a front-end app or of a package
 * sits in a `__tests__/` folder
 * beside the code it tests, and none sits in a route tree, whose tests mirror it in `src/__tests__/`. The tests of the
 * support files in a workspace's `test/` sit beside them, in `test/__tests__/`, and nowhere else in it. The API's specs,
 * the built-server suites (`*.ssr.ts(x)`), the browser suites (`e2e/`) and installed or built code keep their places.
 * The visual suites (`*.visual.ts`) sit in `apps/admin/test/visual/`, the only folder Playwright collects them from.
 */
export function checkTestPlacement(file: string): Violation[] {
  const folders = posix.dirname(file).split("/");
  if (folders.some((folder) => EXEMPT_FOLDERS.has(folder))) return [];
  if (VISUAL_SUITE.test(file)) return COLLECTED_VISUAL_SUITE.test(file) ? [] : [visualSuiteViolation(file)];
  const groups = UNIT_TEST.exec(file)?.groups;
  const workspace = groups?.["workspace"];
  const inside = groups?.["inside"];
  if (workspace === undefined || inside === undefined || SERVER_SUITE.test(file)) return [];

  const tree = ROUTE_TREES.find(({ folder }) => file.startsWith(folder));
  if (tree) return [routeTestViolation(file, tree)];
  if (SUPPORT_TESTS.test(inside)) return [];
  if (folders.includes(TESTS_FOLDER) && !SUPPORT_FOLDER.test(inside)) return [];
  return [misplacedTestViolation(file, workspace, inside)];
}
