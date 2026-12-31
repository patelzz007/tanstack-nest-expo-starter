import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { checkArchitecture } from "../architecture.ts";
import { run } from "../run.ts";

const ROOT = fileURLToPath(new URL("../../../..", import.meta.url));

let root: string;

/** Writes one file of the sample repository, making its folders. */
function write(file: string, text: string): void {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
}

/** A workspace's package.json. */
function manifest(name: string, runtimes: string[], dependencies: Record<string, string> = {}): string {
  return JSON.stringify({ name, dependencies, repo: { runtimes } });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "architecture-"));
  execFileSync("git", ["init", "-q"], { cwd: root });
  write("packages/contracts/package.json", manifest("@repo/contracts", ["browser", "node", "react-native"]));
  write("packages/contracts/src/todos.ts", 'import { z } from "zod";\nexport const TodoSchema = z.object({});\n');
  write("apps/web/package.json", manifest("@repo/web", ["browser", "node"], { "@repo/contracts": "workspace:*" }));
  write("apps/web/src/features/todos/index.ts", 'export { TodosScreen } from "./todos-screen";\n');
  write("apps/web/src/routes/todos.tsx", 'import { TodosScreen } from "@/features/todos";\n');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("checkArchitecture", () => {
  it("passes a repository that keeps to the boundaries", () => {
    expect(checkArchitecture(root)).toEqual([]);
  });

  it("finds a deep import, a copied contract schema, a package on the wrong platform and a stale route tree", () => {
    write("apps/web/tsr.config.json", JSON.stringify({ target: "react" }));
    write("apps/web/src/routes/__root.tsx", "export const Route = createRootRoute({});\n");
    write("apps/web/src/routeTree.gen.ts", "// edited by hand\n");
    symlinkSync(join(ROOT, "apps/web/node_modules"), join(root, "apps/web/node_modules"));
    write("apps/web/src/routes/todos.tsx", 'import { TodosScreen } from "@/features/todos/todos-screen";\n');
    write("apps/web/src/features/todos/todo-row.tsx", "const TodoSchema = z.object({ id: z.string() });\n");
    write("apps/mobile/package.json", manifest("@repo/mobile", ["react-native"], { "@repo/web": "workspace:*" }));

    expect(checkArchitecture(root).map(({ file }) => file)).toEqual([
      "apps/web/src/routes/todos.tsx",
      "apps/web/src/features/todos/todo-row.tsx",
      "apps/web/src/routeTree.gen.ts",
      "apps/mobile/package.json",
    ]);
  });

  it("lets a test in a __tests__ folder reach inside a feature and name a contract's schema", () => {
    write(
      "apps/web/src/__tests__/routes/todos.test.tsx",
      'import { TodoRow } from "@/features/todos/todo-row";\nconst TodoSchema = z.object({});\n',
    );

    expect(checkArchitecture(root)).toEqual([]);
  });

  it("finds a test outside a __tests__ folder", () => {
    write("apps/web/test/todos/todo-row.test.tsx", "\n");
    write("packages/contracts/src/__tests__/todos.test.ts", "\n");

    expect(checkArchitecture(root).map(({ file }) => file)).toEqual(["apps/web/test/todos/todo-row.test.tsx"]);
  });
});

describe("run architecture", () => {
  it("passes, and fails with an explanation of each violation", () => {
    const output: string[] = [];
    const gate = (): number => run(["architecture"], root, (line) => output.push(line));

    expect(gate()).toBe(0);
    expect(output).toEqual([
      "architecture: feature entries, contract schemas, route trees and package runtimes keep to rule 60, and every test sits in a __tests__ folder (rule 11).",
    ]);

    write("apps/web/src/routes/todos.tsx", 'import { TodosScreen } from "../features/todos/todos-screen";\n');
    expect(gate()).toBe(1);
    expect(output.at(1)).toBe(
      '✗ apps/web/src/routes/todos.tsx: imports "../features/todos/todos-screen", a file inside the todos feature.',
    );
    expect(output.at(-1)).toBe(
      "architecture: 1 violation(s) of rules 60 and 11. Each says why the rule exists and what to do instead.",
    );
  });
});
