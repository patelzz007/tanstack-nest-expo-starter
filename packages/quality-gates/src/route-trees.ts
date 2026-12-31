import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Violation } from "./violation.ts";

const ROUTE_TREE = "src/routeTree.gen.ts";

/** The first of the candidates that exists in an app's src/, if any. */
function firstIn(app: string, candidates: string[]): string | undefined {
  return candidates.find((candidate) => existsSync(join(app, "src", candidate)));
}

/**
 * The block TanStack Start adds below the route tree, which registers the router and the start instance with Start's
 * types. `tsr generate` alone does not write it, so this repeats what `buildRouteTreeFileFooter` of
 * @tanstack/start-plugin-core writes. Should an upgrade change it, this check fails on every app at once: compare with
 * the file the build writes, then follow it here.
 */
export function startFooter(app: string): string {
  const router = firstIn(app, ["router.tsx", "router.ts"]) ?? "router.tsx";
  const start = firstIn(app, ["start.ts", "start.tsx"]);
  const lines = [
    `import type { getRouter } from './${router}'`,
    start === undefined
      ? "import type { createStart } from '@tanstack/react-start'"
      : `import type { startInstance } from './${start}'`,
    "declare module '@tanstack/react-start' {",
    "  interface Register {",
    "    ssr: true",
    "    router: Awaited<ReturnType<typeof getRouter>>",
    ...(start === undefined ? [] : ["    config: Awaited<ReturnType<typeof startInstance.getOptions>>"]),
    "  }",
    "}",
  ];
  return lines.join("\n");
}

/** What TanStack Router's generator writes for one app's routes, made in a copy so that nothing in the app changes. */
function regenerate(root: string, app: string): string {
  const copy = mkdtempSync(join(tmpdir(), "route-tree-"));
  try {
    cpSync(join(root, app, "src/routes"), join(copy, "src/routes"), { recursive: true });
    const config = JSON.parse(readFileSync(join(root, app, "tsr.config.json"), "utf8"));
    writeFileSync(
      join(copy, "tsr.config.json"),
      JSON.stringify({ ...config, routeTreeFileFooter: [startFooter(join(root, app))] }),
    );
    execFileSync(join(root, app, "node_modules/.bin/tsr"), ["generate"], { cwd: copy, stdio: "pipe" });
    return readFileSync(join(copy, ROUTE_TREE), "utf8");
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

/** The number of the first line on which two texts differ, counted from 1. */
function firstDifference(left: string, right: string): number {
  const ours = left.split("\n");
  const theirs = right.split("\n");
  return ours.findIndex((line, index) => line !== theirs.at(index)) + 1 || ours.length + 1;
}

/**
 * Check 9 of rule 60: each TanStack Start app's routeTree.gen.ts is exactly what the generator writes for its routes, so
 * it was not edited by hand and does not lag behind a route that was added, moved or removed.
 */
export function checkRouteTrees(root: string, apps: string[]): Violation[] {
  return apps.flatMap((app): Violation[] => {
    const file = `${app}/${ROUTE_TREE}`;
    const committed = existsSync(join(root, file)) ? readFileSync(join(root, file), "utf8") : "";
    const generated = regenerate(root, app);
    if (committed === generated) return [];

    return [
      {
        file,
        problem: `differs from what TanStack Router's generator writes for ${app}/src/routes, from line ${firstDifference(committed, generated)}.`,
        rule: "rule 60 §5.1 and §20.1, check 9 (generated route files are not hand-modified).",
        why: "the generator owns this file and rewrites it on the next build or dev server, so a hand edit is lost, and a stale tree routes to pages that moved.",
        instead: `change the route files in ${app}/src/routes, then regenerate the tree with \`pnpm --filter @repo/${app.slice("apps/".length)} build\` (or its dev server) and commit it.`,
      },
    ];
  });
}
