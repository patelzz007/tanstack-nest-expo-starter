import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { checkFeatureImports } from "../features.ts";
import { featureFiles, generateFeature } from "../generate-feature.ts";
import { run } from "../run.ts";
import { countViolations } from "../strict.ts";

const ROOT = fileURLToPath(new URL("../../../..", import.meta.url));
const VP = join(ROOT, "node_modules/.bin/vp");

/** What `vp lint -f json` reports, as far as these tests read it: each problem's rule and message. */
const LintReportSchema = z.object({
  diagnostics: z.array(z.object({ code: z.string(), message: z.string(), filename: z.string() })),
});

let root: string;
let output: string[];

/** Runs the generator in the sample repository and returns its exit code. */
const generate = (...args: string[]): number => generateFeature(args, root, (line) => output.push(line));

/** Every file under the sample repository's apps/, relative to the root. */
function written(): string[] {
  return existsSync(join(root, "apps"))
    ? readdirSync(join(root, "apps"), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name).slice(root.length + 1))
        .toSorted()
    : [];
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "generate-feature-"));
  output = [];
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("generateFeature", () => {
  it("writes a web feature's screen, public entry and test, and no empty folder", () => {
    expect(generate("help-center", "--app", "web")).toBe(0);

    expect(written()).toEqual([
      "apps/web/src/features/help-center/__tests__/help-center-screen.test.tsx",
      "apps/web/src/features/help-center/help-center-screen.tsx",
      "apps/web/src/features/help-center/index.ts",
    ]);
    expect(readFileSync(join(root, "apps/web/src/features/help-center/index.ts"), "utf8")).toContain(
      'export { HelpCenterScreen } from "./help-center-screen";',
    );
    expect(readFileSync(join(root, "apps/web/src/features/help-center/help-center-screen.tsx"), "utf8")).toContain(
      '<h1 className="text-2xl font-semibold">Help center</h1>',
    );
    expect(output.at(-1)).toBe(
      'Next: add a route in apps/web/src/routes that renders <HelpCenterScreen /> from "@/features/help-center", then review the generated code.',
    );
  });

  it("writes the phone app's feature with its own kit and a Jest test", () => {
    expect(generate("users", "--app", "mobile")).toBe(0);

    expect(readFileSync(join(root, "apps/mobile/src/features/users/users-screen.tsx"), "utf8")).toContain(
      "<Heading>Users</Heading>",
    );
    // The screen frame it imports is the app's own, where rule 60 puts it.
    expect(readFileSync(join(root, "apps/mobile/src/features/users/users-screen.tsx"), "utf8")).toContain(
      'from "../../components/layouts/screen"',
    );
    expect(existsSync(join(ROOT, "apps/mobile/src/components/layouts/screen.tsx"))).toBe(true);
    expect(readFileSync(join(root, "apps/mobile/src/features/users/__tests__/users-screen.test.tsx"), "utf8")).toContain(
      "toBeOnTheScreen()",
    );
    expect(output.at(-1)).toContain("add a route in apps/mobile/src/app");
  });

  it("prints the files on a dry run and writes nothing", () => {
    expect(generate("--dry-run", "reports", "--app", "admin")).toBe(0);

    expect(written()).toEqual([]);
    expect(output.at(0)).toBe("Would create apps/admin/src/features/reports/reports-screen.tsx:");
    expect(output.at(-1)).toMatch(/^Nothing was written\. Next: add a route in apps\/admin\/src\/routes/);
  });

  it("never overwrites: if one of the files exists it writes none", () => {
    mkdirSync(join(root, "apps/web/src/features/users"), { recursive: true });
    writeFileSync(join(root, "apps/web/src/features/users/index.ts"), "export {};\n");

    expect(generate("users", "--app", "web")).toBe(1);
    expect(generate("users", "--app", "web", "--dry-run")).toBe(1);

    expect(written()).toEqual(["apps/web/src/features/users/index.ts"]);
    expect(readFileSync(join(root, "apps/web/src/features/users/index.ts"), "utf8")).toBe("export {};\n");
    expect(output.slice(0, 2)).toEqual([
      "apps/web/src/features/users/index.ts already exists.",
      "generate:feature never overwrites a file, so it wrote nothing. Choose another name, or move the files away first.",
    ]);
  });

  it.each([
    [["Users", "--app", "web"], "name: the name is the feature's folder: kebab-case, such as help-center"],
    [["users"], 'app: Invalid option: expected one of "web"|"admin"|"mobile"'],
    [["users", "--app", "api"], 'app: Invalid option: expected one of "web"|"admin"|"mobile"'],
    [["users", "--app"], 'app: Invalid option: expected one of "web"|"admin"|"mobile"'],
    [["users", "extra", "--app", "web"], "extra: unexpected arguments"],
    [["users", "--force", "--app", "web"], "extra: unexpected arguments"],
  ])("refuses %j and shows how to call it", (args, problem) => {
    expect(generate(...args)).toBe(1);

    expect(output).toEqual([problem, "Usage: pnpm generate:feature <name> --app web|admin|mobile [--dry-run]"]);
    expect(written()).toEqual([]);
  });

  it("is the generate:feature command of the gates", () => {
    expect(run(["generate:feature", "users", "--app", "web", "--dry-run"], root, (line) => output.push(line))).toBe(0);
    expect(output.at(0)).toBe("Would create apps/web/src/features/users/users-screen.tsx:");
  });
});

describe("the generated code", () => {
  const files = [
    ...featureFiles({ name: "help-center", app: "web", dryRun: false }),
    ...featureFiles({ name: "help-center", app: "mobile", dryRun: false }),
  ];

  it("keeps to the strict rules and to the feature boundary", () => {
    for (const { path, text } of files) {
      expect(countViolations(path, text)).toEqual({});
      expect(checkFeatureImports(path, text)).toEqual([]);
    }
  });

  it("is formatted and passes the repository's lint", () => {
    files.forEach(({ path, text }) => {
      mkdirSync(join(root, path, ".."), { recursive: true });
      writeFileSync(join(root, path), text);
    });
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "generated", private: true, type: "module" }));
    writeFileSync(join(root, "vite.config.ts"), `export { default } from ${JSON.stringify(join(ROOT, "vite.config.ts"))};\n`);

    const format = spawnSync(VP, ["fmt", "--check", "apps"], { cwd: root, encoding: "utf8" });
    // The JSON report, not the text: the text ends with a summary line that some environments print and others do not.
    const lint = spawnSync(VP, ["lint", "--deny-warnings", "-f", "json", "apps"], { cwd: root, encoding: "utf8" });

    expect(`${format.stdout}${format.stderr}`).not.toContain("Format issues");
    expect(format.status).toBe(0);
    expect(LintReportSchema.parse(JSON.parse(lint.stdout)).diagnostics).toEqual([]);
    expect(lint.status).toBe(0);
  }, 60_000);
});
