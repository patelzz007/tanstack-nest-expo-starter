import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { run } from "../run.ts";

let root: string;
let output: string[];

const write = (file: string, text: string): void => writeFileSync(join(root, file), text);
const gate = (...args: string[]): number => run(args, root, (line) => output.push(line));
const baseline = (name: string): string => readFileSync(join(root, "quality", name), "utf8");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "gates-"));
  output = [];
  execFileSync("git", ["init", "-q"], { cwd: root });
  mkdirSync(join(root, "coverage"));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("run strict", () => {
  it("records a first baseline, then passes while nothing changes", () => {
    write("a.ts", "const value = input as string;");
    write("types.d.ts", "declare const skipped: any;");
    write("routeTree.gen.ts", "const skipped = input as any;");
    write("notes.md", "as any");

    expect(gate("strict", "--update")).toBe(0);
    expect(JSON.parse(baseline("strict-baseline.json"))).toEqual({ "a.ts": { cast: 1 } });
    expect(gate("strict")).toBe(0);
  });

  it("skips the untouched registry copies kept for upstream updates", () => {
    mkdirSync(join(root, "packages/ui/upstream"), { recursive: true });
    write("packages/ui/upstream/button.tsx", "const value = input as any;");

    expect(gate("strict", "--update")).toBe(0);
    expect(JSON.parse(baseline("strict-baseline.json"))).toEqual({});
  });

  it("writes the baseline in file order, so that diffs stay small", () => {
    write("b.ts", "const value = input!;");
    write("a.ts", "const value = input!;");
    gate("strict", "--update");

    expect(Object.keys(JSON.parse(baseline("strict-baseline.json")))).toEqual(["a.ts", "b.ts"]);
  });

  it("fails on a new violation and refuses to record it", () => {
    write("a.ts", "const value = 1;");
    gate("strict", "--update");
    write("a.ts", "const value = input!;");

    expect(gate("strict")).toBe(1);
    expect(gate("strict", "--update")).toBe(1);
    expect(baseline("strict-baseline.json")).toBe("{}\n");
    expect(output).toContain("a.ts non-null: 0 -> 1");
  });

  it("asks for a tighter baseline after a fix, and records it on update", () => {
    write("a.ts", "const value = input!;");
    gate("strict", "--update");
    write("a.ts", "const value = 1;");

    expect(gate("strict")).toBe(1);
    expect(gate("strict", "--update")).toBe(0);
    expect(gate("strict")).toBe(0);
  });

  it("ignores a tracked file that was deleted", () => {
    write("a.ts", "const value = 1;");
    execFileSync("git", ["add", "a.ts"], { cwd: root });
    rmSync(join(root, "a.ts"));

    expect(gate("strict", "--update")).toBe(0);
  });
});

describe("run coverage", () => {
  const jestReport = "packages/ui-native/coverage/coverage-summary.json";
  const appReport = "apps/mobile/coverage/coverage-summary.json";
  const report = (file: string, covered: number): string => {
    const metric = { total: 2, covered };
    return JSON.stringify({ [join(root, file)]: { lines: metric, statements: metric, functions: metric, branches: metric } });
  };

  beforeEach(() => {
    mkdirSync(join(root, "packages/ui-native/coverage"), { recursive: true });
    write(jestReport, "{}");
    mkdirSync(join(root, "apps/mobile/coverage"), { recursive: true });
    write(appReport, "{}");
  });

  it("holds the Jest report to the same baseline as the Vitest one", () => {
    write("coverage/coverage-summary.json", report("a.ts", 2));
    gate("coverage", "--update");
    write(jestReport, report("packages/ui-native/src/b.ts", 1));

    expect(gate("coverage")).toBe(1);
    expect(output).toContain("packages/ui-native/src/b.ts lines: 0 -> 1");
  });

  it("fails when a report is missing, so that no code goes unmeasured", () => {
    write("coverage/coverage-summary.json", report("a.ts", 2));
    rmSync(join(root, jestReport));

    expect(() => gate("coverage")).toThrow("ENOENT");
  });

  it("compares the coverage summary with its own baseline", () => {
    const metric = { total: 2, covered: 1 };
    const file = { lines: metric, statements: metric, functions: metric, branches: metric };
    write("coverage/coverage-summary.json", JSON.stringify({ [join(root, "a.ts")]: file }));

    expect(gate("coverage", "--update")).toBe(0);
    expect(gate("coverage")).toBe(0);
  });

  it("reports less uncovered code without failing, because coverage can vary with timing", () => {
    const summary = (covered: number): string => {
      const metric = { total: 2, covered };
      const file = { lines: metric, statements: metric, functions: metric, branches: metric };
      return JSON.stringify({ [join(root, "a.ts")]: file });
    };
    write("coverage/coverage-summary.json", summary(0));
    gate("coverage", "--update");
    write("coverage/coverage-summary.json", summary(1));

    expect(gate("coverage")).toBe(0);
    expect(output).toContain("a.ts lines: 2 -> 1");

    write("coverage/coverage-summary.json", summary(0));
    gate("coverage", "--update");
    write("coverage/coverage-summary.json", summary(1));
    gate("coverage", "--update");
    write("coverage/coverage-summary.json", summary(0));

    expect(gate("coverage")).toBe(1);
  });
});

describe("run", () => {
  it("rejects an unknown command", () => {
    expect(() => gate("other")).toThrow();
  });

  it("runs the bundle budgets, which warn and exit 0 even when nothing is built", () => {
    expect(gate("budgets")).toBe(0);
    expect(output.at(-1)).toBe("budgets: 3 warning(s). Budgets warn and never fail the build (#51, answer 47).");
  });
});

describe("bin", () => {
  it("passes the process arguments to run and sets the exit code", async () => {
    const spy = vi.fn(() => 3);
    vi.doMock("../run.ts", () => ({ run: spy }));
    await import("../bin.ts");

    expect(spy).toHaveBeenCalledWith(process.argv.slice(2), process.cwd(), console.log);
    expect(process.exitCode).toBe(3);
    process.exitCode = 0;
    vi.doUnmock("../run.ts");
  });
});
