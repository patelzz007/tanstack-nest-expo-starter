import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { z } from "zod";

// Lints sample files with the repository's own lint configuration, laid out as the repository is, to prove that each
// import boundary of rule 60 holds in every override block that covers it. A later block replaces
// `no-restricted-imports` of an earlier one, so a block that forgot a set would switch that set off for its files:
// each row below is one such file and one import, and says which message must refuse it, or that it must pass.

const ROOT = fileURLToPath(new URL("../../../..", import.meta.url));
const VP = join(ROOT, "node_modules/.bin/vp");

const MESSAGES = {
  query: "Only @repo/query may use TanStack Query",
  apps: "Rule 60 §3.1",
  prisma: "Rule 60 §7.4",
  backend: "Rule 60 §13.1",
  node: "Rule 60 §10.1",
  serverOnly: "Rule 60 §18",
  native: "Rule 60 §6.3",
  dom: "Rule 60 §5.2",
  screens: "Screens call the feature's application layer",
  allowlist: "The application layer imports only its own files",
  queryCore: "The core depends on src/ports.ts",
  queryNode: "@repo/query runs in a browser and on a phone too",
  queryNative: "@repo/query runs on every platform",
} satisfies Record<string, string>;

type Refusal = keyof typeof MESSAGES;

/** One file in one override block, one import in it, and the message that refuses it, or `null` when it is allowed. */
type Row = [file: string, specifier: string, refusal: Refusal | null];

/** What a web app's code (and the docs site's) refuses, and two imports it may use. */
function webAppRows(file: string): Row[] {
  return [
    [file, "@tanstack/react-query", "query"],
    [file, "@prisma/client", "prisma"],
    [file, "@repo/database", "prisma"],
    [file, "@repo/api/src/main", "backend"],
    [file, "@nestjs/common", "backend"],
    [file, "../../../api/src/contexts/todos/domain/todo", "backend"],
    [file, "react-native", "native"],
    [file, "@repo/ui-native/components/button", "native"],
    [file, "expo-router", "native"],
    [file, "@repo/ui/components/button", null],
    [file, "@tanstack/react-router", null],
  ];
}

/** What only a server may import. */
function serverRows(file: string, refusal: "node" | null): Row[] {
  return [
    [file, "node:fs", refusal],
    [file, "zlib", refusal],
    [file, "@repo/seo/compression", refusal === "node" ? "serverOnly" : null],
  ];
}

/** What the phone app's code refuses, and two imports it may use. */
function mobileAppRows(file: string): Row[] {
  return [
    [file, "@tanstack/react-query", "query"],
    [file, "@prisma/client", "prisma"],
    [file, "@repo/api", "backend"],
    [file, "node:fs", "node"],
    [file, "@repo/upstream-sync", "serverOnly"],
    [file, "@repo/ui/components/button", "dom"],
    [file, "react-dom", "dom"],
    [file, "@tanstack/react-router", "dom"],
    [file, "@base-ui/react/button", "dom"],
    [file, "lucide-react", "dom"],
    [file, "lucide-react-native/icons/check", null],
    [file, "react-native", null],
    [file, "@repo/ui-native/components/button", null],
  ];
}

/** What a package that runs in a browser or on a phone refuses. */
function neutralPackageRows(file: string): Row[] {
  return [
    [file, "@repo/web/src/router", "apps"],
    [file, "../../../apps/admin/src/router", "apps"],
    [file, "@prisma/client", "prisma"],
    [file, "@repo/api", "backend"],
    [file, "node:path", "node"],
    [file, "@repo/quality-gates", "serverOnly"],
    [file, "zod", null],
  ];
}

const ROWS: Row[] = [
  ...webAppRows("apps/web/src/routes/sample.tsx"),
  ...serverRows("apps/web/src/routes/sample.tsx", "node"),
  ...webAppRows("apps/admin/src/components/sample.tsx"),
  ...serverRows("apps/admin/src/components/sample.tsx", "node"),
  ...webAppRows("apps/docs/src/pages/sample.tsx"),
  ...serverRows("apps/docs/src/pages/sample.tsx", "node"),
  ...webAppRows("apps/web/src/server.ts"),
  ...serverRows("apps/web/src/server.ts", null),
  ...webAppRows("apps/admin/src/lib/session.server.ts"),
  ...serverRows("apps/admin/src/lib/session.server.ts", null),
  ...webAppRows("apps/web/src/features/todos/components/sample.tsx"),
  ...serverRows("apps/web/src/features/todos/components/sample.tsx", "node"),
  ["apps/web/src/features/todos/components/sample.tsx", "@repo/query", "screens"],
  ["apps/admin/src/features/todos/sample.tsx", "@repo/query/admin", "screens"],
  ["apps/admin/src/features/todos/sample.tsx", "node:fs", "node"],
  ["apps/admin/src/features/todos/sample.tsx", "react-native", "native"],
  ["apps/web/src/features/todos/application/sample.ts", "@prisma/client", "prisma"],
  ["apps/web/src/features/todos/application/sample.ts", "node:fs", "node"],
  ["apps/web/src/features/todos/application/sample.ts", "@repo/ui-native/components/button", "native"],
  ["apps/web/src/features/todos/application/sample.ts", "@repo/ui/components/button", "allowlist"],
  ["apps/web/src/features/todos/application/sample.ts", "@tanstack/react-router", "allowlist"],
  ["apps/web/src/features/todos/application/sample.ts", "@repo/query", null],
  ["apps/web/src/features/todos/application/sample.ts", "./todo-keys", null],
  ["apps/admin/src/features/todos/application/sample.ts", "@repo/database", "prisma"],
  ...mobileAppRows("apps/mobile/src/app/sample.tsx"),
  ...mobileAppRows("apps/mobile/src/features/home/sample.tsx"),
  ...mobileAppRows("apps/mobile/src/features/todos/sample.tsx"),
  ["apps/mobile/src/features/todos/sample.tsx", "@repo/query", "screens"],
  ["apps/mobile/src/features/todos/application/sample.ts", "@prisma/client", "prisma"],
  ["apps/mobile/src/features/todos/application/sample.ts", "node:fs", "node"],
  ["apps/mobile/src/features/todos/application/sample.ts", "@repo/ui/components/button", "dom"],
  ["apps/mobile/src/features/todos/application/sample.ts", "react-native", "allowlist"],
  ["apps/mobile/src/features/todos/application/sample.ts", "@repo/contracts", null],
  ["apps/api/src/main.ts", "@tanstack/react-query", "query"],
  ["apps/api/src/main.ts", "@nestjs/common", null],
  ["apps/api/src/main.ts", "node:fs", null],
  ["apps/api/src/contexts/todos/application/sample.ts", "@tanstack/react-query", "query"],
  ["apps/api/src/contexts/todos/infrastructure/sample.ts", "@tanstack/react-query", "query"],
  ["apps/api/src/contexts/todos/presentation/sample.ts", "@tanstack/react-query", "query"],
  ...neutralPackageRows("packages/contracts/src/sample.ts"),
  ...neutralPackageRows("packages/tokens/src/sample.ts"),
  ...neutralPackageRows("packages/ui-kit-logic/src/sample.ts"),
  ...neutralPackageRows("packages/seo/src/head.ts"),
  ["packages/seo/src/compression.ts", "node:zlib", null],
  ["packages/seo/src/compression.ts", "@repo/web", "apps"],
  ["packages/seo/src/testing.ts", "@prisma/client", "prisma"],
  ...neutralPackageRows("packages/ui/src/components/sample.tsx"),
  ["packages/ui/src/components/sample.tsx", "react-native", "native"],
  ["packages/ui/src/components/sample.tsx", "@repo/ui-native/components/button", "native"],
  ["packages/ui/src/components/sample.tsx", "react-dom", null],
  ...neutralPackageRows("packages/ui-native/src/components/sample.tsx"),
  ["packages/ui-native/src/components/sample.tsx", "@repo/ui/components/button", "dom"],
  ["packages/ui-native/src/components/sample.tsx", "react-dom", "dom"],
  ["packages/ui-native/src/components/sample.tsx", "react-native", null],
  ["packages/query/src/sample.ts", "@repo/mobile/src/runtime/env", "apps"],
  ["packages/query/src/sample.ts", "@prisma/client", "prisma"],
  ["packages/query/src/sample.ts", "@repo/api", "backend"],
  ["packages/query/src/sample.ts", "node:fs", "queryNode"],
  ["packages/query/src/sample.ts", "expo-constants", "queryNative"],
  ["packages/query/src/sample.ts", "./adapters/fetch", "queryCore"],
  ["packages/query/src/adapters/sample.ts", "@repo/admin", "apps"],
  ["packages/query/src/adapters/sample.ts", "@prisma/client", "prisma"],
  ["packages/query/src/adapters/sample.ts", "node:fs", "queryNode"],
  ["packages/query/src/adapters/sample.ts", "../ports", null],
  ["packages/quality-gates/src/sample.ts", "@repo/web", "apps"],
  ["packages/quality-gates/src/sample.ts", "node:fs", null],
  ["packages/quality-gates/test/sample.test.ts", "../../../apps/web/src/router", "apps"],
  ["packages/database/src/sample.ts", "@repo/api", "apps"],
  ["packages/database/src/sample.ts", "@prisma/client", null],
  // Tests, in a `__tests__/` folder beside the code (rule 11): Node and the todos' application layer are free, and each
  // keeps its platform.
  ["apps/web/src/features/todos/__tests__/sample.test.tsx", "@repo/query", null],
  ["apps/web/src/features/todos/__tests__/sample.test.tsx", "node:fs", null],
  ["apps/web/src/features/todos/__tests__/sample.test.tsx", "@tanstack/react-query", "query"],
  ["apps/web/src/features/todos/__tests__/sample.test.tsx", "@prisma/client", "prisma"],
  ["apps/web/src/features/todos/__tests__/sample.test.tsx", "react-native", "native"],
  ["apps/admin/src/features/todos/application/__tests__/sample.test.ts", "vite-plus/test", null],
  ["apps/admin/src/features/todos/application/__tests__/sample.test.ts", "@repo/query/admin", null],
  ["apps/admin/src/features/todos/application/__tests__/sample.test.ts", "node:util", null],
  ["apps/admin/src/features/todos/application/__tests__/sample.test.ts", "@repo/database", "prisma"],
  ["apps/admin/src/__tests__/routes/sample.test.tsx", "node:zlib", null],
  ["apps/admin/src/__tests__/routes/sample.test.tsx", "@repo/seo/compression", null],
  ["apps/admin/src/__tests__/routes/sample.test.tsx", "@nestjs/common", "backend"],
  ["apps/mobile/src/__tests__/app/sample.test.tsx", "node:fs", null],
  ["apps/mobile/src/__tests__/app/sample.test.tsx", "@repo/query", null],
  ["apps/mobile/src/__tests__/app/sample.test.tsx", "react-dom", "dom"],
  ["apps/mobile/src/__tests__/app/sample.test.tsx", "@tanstack/react-query", "query"],
  ["apps/mobile/src/features/todos/application/__tests__/sample.test.ts", "react-native", null],
  ["apps/mobile/src/features/todos/application/__tests__/sample.test.ts", "@repo/ui/components/button", "dom"],
  ["packages/tokens/src/__tests__/sample.test.ts", "node:fs", null],
  ["packages/tokens/src/__tests__/sample.test.ts", "@repo/web", "apps"],
  ["packages/query/src/__tests__/sample.test.ts", "node:fs", null],
  ["packages/query/src/__tests__/sample.test.ts", "../adapters/fetch", null],
  ["packages/query/src/__tests__/sample.test.ts", "@tanstack/react-query", null],
  ["packages/query/src/__tests__/sample.test.ts", "@repo/mobile", "apps"],
  ["packages/ui/src/components/__tests__/sample.test.tsx", "node:fs", null],
  ["packages/ui/src/components/__tests__/sample.test.tsx", "react-native", "native"],
  ["packages/ui-native/src/components/__tests__/sample.test.tsx", "node:path", null],
  ["packages/ui-native/src/components/__tests__/sample.test.tsx", "react-dom", "dom"],
  ["packages/seo/__tests__/sample.test.ts", "@repo/web", "apps"],
];

const DiagnosticsSchema = z.object({
  diagnostics: z.array(
    z.object({
      code: z.string(),
      filename: z.string(),
      help: z.string().default(""),
      labels: z.array(z.object({ span: z.object({ line: z.number() }) })),
    }),
  ),
});

type Diagnostic = z.infer<typeof DiagnosticsSchema>["diagnostics"][number];

let workspace: string;
let diagnostics: Diagnostic[];

/** Writes one file under the sample workspace, making its folders. */
function write(file: string, text: string): void {
  mkdirSync(dirname(join(workspace, file)), { recursive: true });
  writeFileSync(join(workspace, file), text);
}

/** The rows of one file, in the order of its lines: the import of row `n` is on line `n + 1`. */
function rowsOf(file: string): Row[] {
  return ROWS.filter(([path]) => path === file);
}

beforeAll(() => {
  workspace = mkdtempSync(join(tmpdir(), "lint-boundaries-"));
  write("package.json", JSON.stringify({ name: "lint-boundaries", private: true, type: "module" }));
  write("vite.config.ts", `export { default } from ${JSON.stringify(join(ROOT, "vite.config.ts"))};\n`);
  for (const file of new Set(ROWS.map(([path]) => path))) {
    const rows = rowsOf(file);
    const imports = rows.map(([, specifier], line) => `import { sample${line} } from ${JSON.stringify(specifier)};`);
    write(file, `${imports.join("\n")}\n\nexport { ${rows.map((_row, line) => `sample${line}`).join(", ")} };\n`);
  }
  // Two modules that import each other, once in shipped code and once in tests.
  for (const folder of ["apps/web/src/lib", "apps/web/test", "apps/web/src/lib/__tests__"]) {
    write(`${folder}/cycle-a.ts`, 'import { b } from "./cycle-b";\n\nexport const a = (): number => b() + 1;\n');
    write(`${folder}/cycle-b.ts`, 'import { a } from "./cycle-a";\n\nexport const b = (): number => a() - 1;\n');
  }

  const lint = spawnSync(VP, ["lint", "-f", "json"], { cwd: workspace, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  diagnostics = DiagnosticsSchema.parse(JSON.parse(lint.stdout)).diagnostics;
}, 120_000);

afterAll(() => rmSync(workspace, { recursive: true, force: true }));

/** The help texts of `no-restricted-imports` on one line of one file. */
function refusalsOf(file: string, line: number): string[] {
  return diagnostics
    .filter(({ code, filename }) => filename === file && code === "eslint(no-restricted-imports)")
    .filter(({ labels }) => labels.some(({ span }) => span.line === line))
    .map(({ help }) => help);
}

describe("the import boundaries of rule 60", () => {
  it.each(
    ROWS.map(([file, specifier, refusal]): [string, string, Refusal | null, number] => [
      file,
      specifier,
      refusal,
      rowsOf(file).findIndex(([, other]) => other === specifier) + 1,
    ]),
  )("in %s, %s is refused by: %s", (file, _specifier, refusal, line) => {
    const refusals = refusalsOf(file, line);

    if (refusal === null) expect(refusals).toEqual([]);
    else expect(refusals.some((help) => help.includes(MESSAGES[refusal]))).toBe(true);
  });

  it("refuses an import cycle in shipped code, and leaves tests alone", () => {
    const cycles = diagnostics.filter(({ code }) => code === "import(no-cycle)").map(({ filename }) => filename);

    expect(cycles.toSorted()).toEqual(["apps/web/src/lib/cycle-a.ts", "apps/web/src/lib/cycle-b.ts"]);
  });

  it("says where to go instead, in every message", () => {
    for (const message of Object.values(MESSAGES).filter((text) => text.startsWith("Rule 60"))) {
      const help = diagnostics.find((found) => found.help.includes(message))?.help ?? "";

      expect(help.length).toBeGreaterThan(message.length + 40);
    }
  });
});
