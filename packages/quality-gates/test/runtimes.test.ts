import { describe, expect, it } from "vite-plus/test";

import { checkRuntimes, type Workspace } from "../src/runtimes.ts";

/** A workspace whose package.json says only its name, dependencies and runtimes. */
function workspace(name: string, runtimes: string[] | undefined, dependencies: Record<string, string> = {}): Workspace {
  const repo = runtimes === undefined ? {} : { repo: { runtimes } };
  return { file: `${name.replace("@repo/", "packages/")}/package.json`, manifest: { name, dependencies, ...repo } };
}

describe("checkRuntimes", () => {
  it("accepts dependencies that run wherever their dependant runs, and ignores packages outside the workspace", () => {
    const workspaces = [
      workspace("@repo/contracts", ["browser", "node", "react-native"], { zod: "^4" }),
      workspace("@repo/ui", ["browser", "node"], { "@repo/contracts": "workspace:*", react: "^19" }),
      workspace("@repo/typescript-config", []),
      {
        file: "apps/web/package.json",
        manifest: { name: "@repo/web", peerDependencies: { "@repo/ui": "workspace:*" }, repo: { runtimes: ["browser"] } },
      },
    ];

    expect(checkRuntimes(workspaces)).toEqual([]);
  });

  it("refuses a dependency that does not run on one of the dependant's runtimes", () => {
    const workspaces = [
      workspace("@repo/ui", ["browser", "node"]),
      workspace("@repo/mobile", ["react-native"], { "@repo/ui": "workspace:*" }),
    ];

    expect(checkRuntimes(workspaces)).toEqual([
      {
        file: "packages/mobile/package.json",
        problem: "@repo/mobile runs on react-native, but its dependency @repo/ui does not support react-native.",
        rule: "rule 60 §3.1 and §6.2, check 10 (shared package runtime boundaries): every workspace declares where it runs, and depends only on packages that run there too.",
        why: "@repo/mobile's code would load @repo/ui where it cannot run, which fails only when that platform's bundle is built or opened.",
        instead:
          "depend on a package that supports react-native, move the platform's code into its own package, or, if @repo/ui does support it, add it to that package's \"repo.runtimes\".",
      },
    ]);
  });

  it("counts a dependency that one entry alone imports against that entry's runtimes", () => {
    const auth = {
      file: "packages/auth/package.json",
      manifest: {
        name: "@repo/auth",
        dependencies: { "@repo/contracts": "workspace:*", "@repo/ui": "workspace:*", "@repo/ui-native": "workspace:*" },
        repo: {
          runtimes: ["browser", "node", "react-native"],
          entries: { "./web/*": { runtimes: ["browser", "node"], dependencies: ["@repo/ui"] } },
        },
      },
    };
    const workspaces = [
      workspace("@repo/contracts", ["browser", "node", "react-native"]),
      workspace("@repo/ui", ["browser", "node"]),
      workspace("@repo/ui-native", ["react-native"]),
      workspace("@repo/mobile", ["react-native"], { "@repo/auth": "workspace:*" }),
      auth,
    ];

    expect(checkRuntimes(workspaces).map(({ problem }) => problem)).toEqual([
      "@repo/auth runs on browser, node, react-native, but its dependency @repo/ui-native does not support browser, node.",
    ]);
  });

  it("requires every workspace to declare its runtimes, and only known ones", () => {
    const problems = checkRuntimes([
      workspace("@repo/seo", undefined, { "@repo/contracts": "workspace:*" }),
      workspace("@repo/contracts", ["browser", "deno"]),
    ]).map(({ problem }) => problem);

    expect(problems).toEqual([
      "@repo/seo does not say where its code runs.",
      expect.stringContaining('"repo.runtimes" is not a list of browser, node, react-native:'),
    ]);
  });
});
