import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { checkRouteTrees, startFooter } from "../src/route-trees.ts";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const TREE = "apps/web/src/routeTree.gen.ts";

let root: string;

/** The route tree of the copy, as it is now. */
const tree = (): string => readFileSync(join(root, TREE), "utf8");

// A copy of the web app's routes, its generator's settings and its committed tree, with the app's own installed tools.
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "route-trees-"));
  mkdirSync(join(root, "apps/web/src"), { recursive: true });
  cpSync(join(ROOT, "apps/web/src/routes"), join(root, "apps/web/src/routes"), { recursive: true });
  for (const file of ["tsr.config.json", "src/router.tsx", "src/start.ts", "src/routeTree.gen.ts"]) {
    cpSync(join(ROOT, "apps/web", file), join(root, "apps/web", file));
  }
  symlinkSync(join(ROOT, "apps/web/node_modules"), join(root, "apps/web/node_modules"));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("checkRouteTrees", () => {
  it("accepts the tree the generator writes, without changing the app", () => {
    const before = tree();

    expect(checkRouteTrees(root, ["apps/web"])).toEqual([]);
    expect(tree()).toBe(before);
  });

  it("refuses a hand edit, and says from which line", () => {
    const lines = tree().split("\n");
    writeFileSync(join(root, TREE), [...lines.slice(0, 3), "// edited", ...lines.slice(3)].join("\n"));

    const [violation] = checkRouteTrees(root, ["apps/web"]);

    expect(violation?.problem).toBe("differs from what TanStack Router's generator writes for apps/web/src/routes, from line 4.");
    expect(violation?.instead).toContain("`pnpm --filter @repo/web build`");
  });

  it("refuses a tree that lags behind a new route", () => {
    writeFileSync(join(root, "apps/web/src/routes/about.tsx"), 'export const Route = createFileRoute("/about")({});\n');

    expect(checkRouteTrees(root, ["apps/web"])).toHaveLength(1);
  });

  it("refuses a missing or a cut-off tree", () => {
    writeFileSync(join(root, TREE), tree().split("\n").slice(0, 5).join("\n"));
    expect(checkRouteTrees(root, ["apps/web"]).at(0)?.problem).toContain("from line 6.");

    rmSync(join(root, TREE));
    expect(checkRouteTrees(root, ["apps/web"]).at(0)?.problem).toContain("from line 1.");
  });
});

describe("startFooter", () => {
  it("registers the router and the start instance, as TanStack Start does", () => {
    expect(startFooter(join(root, "apps/web"))).toBe(tree().trimEnd().split("\n").slice(-9).join("\n"));
  });

  it("registers only the router of an app without a start file", () => {
    rmSync(join(root, "apps/web/src/start.ts"));
    rmSync(join(root, "apps/web/src/router.tsx"));

    expect(startFooter(join(root, "apps/web"))).toBe(
      [
        "import type { getRouter } from './router.tsx'",
        "import type { createStart } from '@tanstack/react-start'",
        "declare module '@tanstack/react-start' {",
        "  interface Register {",
        "    ssr: true",
        "    router: Awaited<ReturnType<typeof getRouter>>",
        "  }",
        "}",
      ].join("\n"),
    );
  });
});
