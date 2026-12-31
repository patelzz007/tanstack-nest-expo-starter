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
  testOnlyAuth: "@repo/auth/testing is the tests' fake gateway",
  authReact: "Screens and routes reach the gateway through features/auth/application",
  authWeb: "@repo/auth/web renders HTML for web and admin",
  authAllowlist: "The auth application layer imports only its own files",
  authFake: "src/testing is the tests' fake",
  uiData: "@repo/ui renders and never fetches or routes",
  domain: "the data grid's domain is framework-free",
} satisfies Record<string, string>;

type Refusal = keyof typeof MESSAGES;

/** One file in one override block, one import in it, and the message that refuses it, or `null` when it is allowed. */
type Row = [file: string, specifier: string, refusal: Refusal | null];

/**
 * What a web app's code (and the docs site's) refuses, and the imports it may use. Only the auth feature's layers and the
 * composition root may use @repo/auth/react: pass `null` as `authReact` for them.
 */
function webAppRows(file: string, authReact: "authReact" | null = "authReact"): Row[] {
  return [
    [file, "@repo/auth/testing", "testOnlyAuth"],
    [file, "@repo/auth/react", authReact],
    [file, "@repo/auth", null],
    [file, "@repo/auth/web/sign-in-form", null],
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

/**
 * What the phone app's code refuses, and the imports it may use. Only the auth feature's layers, the runtime and the root
 * layout may use @repo/auth/react: pass `null` as `authReact` for them.
 */
function mobileAppRows(file: string, authReact: "authReact" | null = "authReact"): Row[] {
  return [
    [file, "@repo/auth/testing", "testOnlyAuth"],
    [file, "@repo/auth/web/sign-in-form", "authWeb"],
    [file, "@repo/auth/react", authReact],
    [file, "@repo/auth", null],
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
    [file, "@repo/auth/testing", "testOnlyAuth"],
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
  ["apps/admin/src/features/todos/application/sample.ts", "@repo/auth/testing", "testOnlyAuth"],
  ...webAppRows("apps/web/src/features/auth/components/sample.tsx"),
  ...webAppRows("apps/web/src/features/auth/infrastructure/sample.ts", null),
  ...serverRows("apps/web/src/features/auth/infrastructure/sample.ts", "node"),
  ...webAppRows("apps/admin/src/features/auth/infrastructure/sample.ts", null),
  ...webAppRows("apps/web/src/routes/__root.tsx", null),
  ...serverRows("apps/web/src/routes/__root.tsx", "node"),
  ...webAppRows("apps/admin/src/router.tsx", null),
  ["apps/web/src/features/auth/application/sample.ts", "@prisma/client", "prisma"],
  ["apps/web/src/features/auth/application/sample.ts", "node:fs", "node"],
  ["apps/web/src/features/auth/application/sample.ts", "react-native", "native"],
  ["apps/web/src/features/auth/application/sample.ts", "@repo/auth/testing", "testOnlyAuth"],
  ["apps/web/src/features/auth/application/sample.ts", "@repo/ui/components/button", "authAllowlist"],
  ["apps/web/src/features/auth/application/sample.ts", "@tanstack/react-router", "authAllowlist"],
  ["apps/web/src/features/auth/application/sample.ts", "@repo/query", "authAllowlist"],
  ["apps/web/src/features/auth/application/sample.ts", "@repo/auth/web/sign-in-form", "authAllowlist"],
  ["apps/web/src/features/auth/application/sample.ts", "@repo/auth", null],
  ["apps/web/src/features/auth/application/sample.ts", "@repo/auth/react", null],
  ["apps/web/src/features/auth/application/sample.ts", "@repo/contracts", null],
  ["apps/web/src/features/auth/application/sample.ts", "react", null],
  ["apps/web/src/features/auth/application/sample.ts", "./auth-steps", null],
  ["apps/admin/src/features/auth/application/sample.ts", "@repo/database", "prisma"],
  ["apps/admin/src/features/auth/application/sample.ts", "@repo/auth/testing", "testOnlyAuth"],
  ["apps/admin/src/features/auth/application/sample.ts", "lucide-react", "authAllowlist"],
  ["apps/admin/src/features/auth/application/sample.ts", "@repo/auth/react", null],
  ...mobileAppRows("apps/mobile/src/app/sample.tsx"),
  ...mobileAppRows("apps/mobile/src/features/home/sample.tsx"),
  ...mobileAppRows("apps/mobile/src/features/todos/sample.tsx"),
  ["apps/mobile/src/features/todos/sample.tsx", "@repo/query", "screens"],
  ["apps/mobile/src/features/todos/application/sample.ts", "@prisma/client", "prisma"],
  ["apps/mobile/src/features/todos/application/sample.ts", "node:fs", "node"],
  ["apps/mobile/src/features/todos/application/sample.ts", "@repo/ui/components/button", "dom"],
  ["apps/mobile/src/features/todos/application/sample.ts", "react-native", "allowlist"],
  ["apps/mobile/src/features/todos/application/sample.ts", "@repo/contracts", null],
  ["apps/mobile/src/features/todos/application/sample.ts", "@repo/auth/testing", "testOnlyAuth"],
  ...mobileAppRows("apps/mobile/src/features/auth/sample.tsx"),
  ...mobileAppRows("apps/mobile/src/features/auth/infrastructure/sample.ts", null),
  ...mobileAppRows("apps/mobile/src/runtime/sample.ts", null),
  ...mobileAppRows("apps/mobile/src/app/_layout.tsx", null),
  ["apps/mobile/src/features/auth/application/sample.ts", "@prisma/client", "prisma"],
  ["apps/mobile/src/features/auth/application/sample.ts", "node:fs", "node"],
  ["apps/mobile/src/features/auth/application/sample.ts", "@repo/ui/components/button", "dom"],
  ["apps/mobile/src/features/auth/application/sample.ts", "@repo/auth/testing", "testOnlyAuth"],
  ["apps/mobile/src/features/auth/application/sample.ts", "@repo/auth/web/sign-in-form", "authWeb"],
  ["apps/mobile/src/features/auth/application/sample.ts", "expo-router", "authAllowlist"],
  ["apps/mobile/src/features/auth/application/sample.ts", "expo-secure-store", "authAllowlist"],
  ["apps/mobile/src/features/auth/application/sample.ts", "@repo/auth", null],
  ["apps/mobile/src/features/auth/application/sample.ts", "@repo/auth/react", null],
  ["apps/mobile/src/features/auth/application/sample.ts", "./access", null],
  ["apps/api/src/main.ts", "@tanstack/react-query", "query"],
  ["apps/api/src/main.ts", "@nestjs/common", null],
  ["apps/api/src/main.ts", "node:fs", null],
  ["apps/api/src/main.ts", "@repo/auth/testing", "testOnlyAuth"],
  ["apps/api/src/contexts/todos/application/sample.ts", "@repo/auth/testing", "testOnlyAuth"],
  ["apps/api/src/contexts/todos/presentation/sample.ts", "@repo/auth/testing", "testOnlyAuth"],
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
  ["packages/seo/src/testing.ts", "@repo/auth/testing", "testOnlyAuth"],
  ["packages/seo/src/compression.ts", "@repo/auth/testing", "testOnlyAuth"],
  ...neutralPackageRows("packages/ui/src/components/sample.tsx"),
  ["packages/ui/src/components/sample.tsx", "react-native", "native"],
  ["packages/ui/src/components/sample.tsx", "@repo/ui-native/components/button", "native"],
  ["packages/ui/src/components/sample.tsx", "react-dom", null],
  ["packages/ui/src/components/sample.tsx", "@repo/query", "uiData"],
  ["packages/ui/src/components/sample.tsx", "@repo/query/admin", "uiData"],
  ["packages/ui/src/components/sample.tsx", "@tanstack/react-query", "uiData"],
  ["packages/ui/src/components/sample.tsx", "@tanstack/query-core", "uiData"],
  ["packages/ui/src/components/sample.tsx", "@tanstack/react-router", "uiData"],
  ["packages/ui/src/components/sample.tsx", "@tanstack/router-core", "uiData"],
  ["packages/ui/src/components/sample.tsx", "@tanstack/react-start", "uiData"],
  ["packages/ui/src/components/sample.tsx", "@tanstack/react-table", null],
  ["packages/ui/src/internal/data-grid/sample.ts", "@repo/query", "uiData"],
  ["packages/ui/src/internal/data-grid/sample.ts", "@tanstack/react-table", null],
  ["packages/ui/src/internal/data-grid/sample.ts", "@repo/ui-kit-logic", null],
  ...neutralPackageRows("packages/ui-kit-logic/src/data-grid/sample.ts"),
  ["packages/ui-kit-logic/src/data-grid/sample.ts", "react", "domain"],
  ["packages/ui-kit-logic/src/data-grid/sample.ts", "react-dom/server", "domain"],
  ["packages/ui-kit-logic/src/data-grid/sample.ts", "react-native", "domain"],
  ["packages/ui-kit-logic/src/data-grid/sample.ts", "@tanstack/react-table", "domain"],
  ["packages/ui-kit-logic/src/data-grid/sample.ts", "@repo/ui/components/table", "domain"],
  ["packages/ui-kit-logic/src/data-grid/sample.ts", "@repo/query", "domain"],
  ["packages/ui-kit-logic/src/data-grid/sample.ts", "@repo/contracts", null],
  ["packages/ui-kit-logic/src/data-grid/sample.ts", "../types/grid-result", null],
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
  ["packages/query/src/sample.ts", "@repo/auth/testing", "testOnlyAuth"],
  ["packages/query/src/adapters/sample.ts", "@repo/auth/testing", "testOnlyAuth"],
  ...neutralPackageRows("packages/auth/src/application/sample.ts"),
  ["packages/auth/src/application/sample.ts", "../testing", "authFake"],
  ["packages/auth/src/application/sample.ts", "../testing/fake-gateway", "authFake"],
  ["packages/auth/src/application/sample.ts", "../ports/auth-gateway", null],
  ["packages/auth/src/application/sample.ts", "@repo/ui/components/button", "dom"],
  ["packages/auth/src/application/sample.ts", "react-dom", "dom"],
  ["packages/auth/src/application/sample.ts", "react", null],
  ["packages/auth/src/react/sample.tsx", "lucide-react", "dom"],
  ["packages/auth/src/react/sample.tsx", "react", null],
  ["packages/auth/src/web/sample.tsx", "../testing/index", "authFake"],
  ["packages/auth/src/web/sample.tsx", "@repo/auth/testing", "testOnlyAuth"],
  ["packages/auth/src/web/sample.tsx", "@repo/ui/components/button", null],
  ["packages/auth/src/web/sample.tsx", "lucide-react", null],
  ["packages/auth/src/web/sample.tsx", "react-native", "native"],
  ["packages/auth/src/web/sample.tsx", "node:fs", "node"],
  ["packages/auth/src/testing/sample.ts", "./fake-gateway", null],
  ["packages/auth/src/testing/sample.ts", "../application/sign-in", null],
  ["packages/auth/src/testing/sample.ts", "@repo/web", "apps"],
  ["packages/auth/src/testing/sample.ts", "@prisma/client", "prisma"],
  ["packages/auth/src/testing/sample.ts", "@repo/api", "backend"],
  ["packages/auth/src/testing/sample.ts", "@repo/ui/components/button", "dom"],
  ["packages/quality-gates/src/sample.ts", "@repo/web", "apps"],
  ["packages/quality-gates/src/sample.ts", "node:fs", null],
  ["packages/quality-gates/test/sample-fake.ts", "../../../apps/web/src/router", "apps"],
  ["packages/quality-gates/src/__tests__/sample.test.ts", "@repo/auth/testing", null],
  ["packages/quality-gates/test/sample-fake.ts", "@repo/auth/testing", null],
  ["packages/quality-gates/src/sample.ts", "@repo/auth/testing", "testOnlyAuth"],
  ["packages/database/src/sample.ts", "@repo/auth/testing", "testOnlyAuth"],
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
  ["apps/web/src/features/auth/__tests__/sample.test.tsx", "@repo/auth/testing", null],
  ["apps/admin/src/__tests__/routes/sample.test.tsx", "@repo/auth/testing", null],
  ["apps/mobile/src/features/auth/__tests__/sample.test.tsx", "@repo/auth/testing", null],
  ["apps/mobile/src/features/auth/__tests__/sample.test.tsx", "@repo/auth/web/sign-in-form", "authWeb"],
  ["packages/tokens/src/__tests__/sample.test.ts", "node:fs", null],
  ["packages/tokens/src/__tests__/sample.test.ts", "@repo/web", "apps"],
  ["packages/query/src/__tests__/sample.test.ts", "node:fs", null],
  ["packages/query/src/__tests__/sample.test.ts", "../adapters/fetch", null],
  ["packages/query/src/__tests__/sample.test.ts", "@tanstack/react-query", null],
  ["packages/query/src/__tests__/sample.test.ts", "@repo/mobile", "apps"],
  ["packages/ui/src/components/__tests__/sample.test.tsx", "node:fs", null],
  ["packages/ui/src/components/__tests__/sample.test.tsx", "react-native", "native"],
  ["packages/ui/src/components/__tests__/sample.test.tsx", "@tanstack/react-query", "uiData"],
  ["packages/ui-kit-logic/src/data-grid/__tests__/sample.test.ts", "react", null],
  ["packages/ui-native/src/components/__tests__/sample.test.tsx", "node:path", null],
  ["packages/ui-native/src/components/__tests__/sample.test.tsx", "react-dom", "dom"],
  ["packages/seo/__tests__/sample.test.ts", "@repo/web", "apps"],
];

const PROPERTY_MESSAGES = {
  hermes: "Hermes lacks",
  contextAuth: "Hand `context` to a query in features/auth/application",
} satisfies Record<string, string>;

/** The message of `no-restricted-properties` that refuses a property sample, or `null` when it is allowed. */
type PropertyRefusal = keyof typeof PROPERTY_MESSAGES | null;

/** One file, one expression in it, and what refuses it. */
type PropertyRow = [file: string, expression: string, refusal: PropertyRefusal];

/** What code the phone runs may not call, and a method or an `Intl` service of the same family that Hermes has. */
function hermesRows(file: string): PropertyRow[] {
  return [
    [file, "[2, 1].toSorted()", "hermes"],
    [file, "[2, 1].toReversed()", "hermes"],
    [file, "[2, 1].toSpliced(0, 1)", "hermes"],
    [file, "[2, 1].findLast(Boolean)", null],
    [file, "Intl.RelativeTimeFormat", "hermes"],
    [file, "Intl.PluralRules", "hermes"],
    [file, "Intl.ListFormat", "hermes"],
    [file, "Intl.DisplayNames", "hermes"],
    [file, "Intl.Segmenter", "hermes"],
    [file, "Intl.Locale", "hermes"],
    [file, "Intl.NumberFormat", null],
    [file, "Intl.DateTimeFormat", null],
  ];
}

// The property samples sit in files of their own, apart from the import samples above.
const PROPERTY_ROWS: PropertyRow[] = [
  ...hermesRows("apps/mobile/src/features/auth/application/sample-properties.ts"),
  ...hermesRows("apps/mobile/src/app/sample-properties.tsx"),
  ...hermesRows("packages/auth/src/sample-properties.ts"),
  ...hermesRows("packages/contracts/src/sample-properties.ts"),
  ...hermesRows("packages/query/src/sample-properties.ts"),
  ...hermesRows("packages/ui-native/src/sample-properties.ts"),
  ...hermesRows("packages/ui-kit-logic/src/sample-properties.ts"),
  ...hermesRows("packages/ui-kit-logic/src/data-grid/sample-properties.ts"),
  ["packages/ui/src/sample-properties.ts", "[2, 1].toSorted()", null],
  ["packages/ui/src/sample-properties.ts", "Intl.PluralRules", null],
  ["apps/web/src/routes/sample-properties.tsx", "context.auth", "contextAuth"],
  ["apps/web/src/routes/sample-properties.tsx", "context.client", null],
  ["apps/web/src/routes/sample-properties.tsx", "[2, 1].toSorted()", null],
  ["packages/contracts/src/__tests__/sample-properties.test.ts", "[2, 1].toSorted()", null],
  ["apps/mobile/src/features/auth/__tests__/sample-properties.test.tsx", "[2, 1].toReversed()", null],
  ["apps/web/src/__tests__/routes/sample-properties.test.tsx", "context.auth", null],
  ["apps/admin/src/features/auth/sample-properties.tsx", "context.auth", "contextAuth"],
  ["apps/web/src/features/auth/application/sample-properties.ts", "context.auth", null],
  ["apps/admin/src/features/auth/infrastructure/sample-properties.ts", "context.auth", null],
  ["apps/admin/src/routes/__root.tsx", "context.auth", null],
  ["apps/web/src/router.tsx", "context.auth", null],
];

/** One file, one expression in it, and whether `no-restricted-globals` refuses it as browser-only. */
type GlobalRow = [file: string, expression: string, refused: boolean];

/** Shared code (contracts and ui-kit-logic) runs on a phone and a server too: no browser global, in any folder of it. */
function sharedGlobalRows(file: string): GlobalRow[] {
  return [
    [file, "window.innerWidth", true],
    [file, "document.title", true],
    [file, "navigator.language", true],
    [file, "localStorage.length", true],
    [file, "requestAnimationFrame", true],
    [file, "new Blob([])", true],
    [file, "globalThis.window", false],
    [file, "new Intl.NumberFormat()", false],
    [file, "new AbortController()", false],
  ];
}

// The global samples sit in files of their own too. A browser adapter in @repo/ui, and a test, may use them.
const GLOBAL_ROWS: GlobalRow[] = [
  ...sharedGlobalRows("packages/ui-kit-logic/src/sample-globals.ts"),
  ...sharedGlobalRows("packages/ui-kit-logic/src/data-grid/format/sample-globals.ts"),
  ...sharedGlobalRows("packages/contracts/src/sample-globals.ts"),
  ["packages/ui/src/sample-globals.ts", "window.innerWidth", false],
  ["packages/ui/src/sample-globals.ts", "localStorage.length", false],
  ["packages/ui-kit-logic/src/data-grid/__tests__/sample-globals.test.ts", "document.title", false],
];

const DiagnosticsSchema = z.object({
  diagnostics: z.array(
    z.object({
      code: z.string(),
      filename: z.string(),
      message: z.string().default(""),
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
  for (const path of new Set(PROPERTY_ROWS.map(([sample]) => sample))) {
    const lines = PROPERTY_ROWS.filter(([sample]) => sample === path).map(
      ([, expression], line) => `export const sample${line} = ${expression};`,
    );
    write(path, `declare const context: { auth: number; client: number };\n${lines.join("\n")}\n`);
  }
  for (const path of new Set(GLOBAL_ROWS.map(([sample]) => sample))) {
    const lines = GLOBAL_ROWS.filter(([sample]) => sample === path).map(
      ([, expression], line) => `export const sample${line} = ${expression};`,
    );
    write(path, `${lines.join("\n")}\n`);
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

/** The help texts of one rule (`no-restricted-imports` unless named) on one line of one file. */
function refusalsOf(file: string, line: number, rule = "no-restricted-imports"): string[] {
  return diagnostics
    .filter(({ code, filename }) => filename === file && code === `eslint(${rule})`)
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

  it.each(
    PROPERTY_ROWS.map(([file, expression, refusal]): [string, string, PropertyRefusal, number] => [
      file,
      expression,
      refusal,
      PROPERTY_ROWS.filter(([sample]) => sample === file).findIndex(([, other]) => other === expression) + 2,
    ]),
  )("in %s, %s is refused by: %s", (file, _expression, refusal, line) => {
    const refusals = refusalsOf(file, line, "no-restricted-properties");

    if (refusal === null) expect(refusals).toEqual([]);
    else expect(refusals.some((help) => help.includes(PROPERTY_MESSAGES[refusal]))).toBe(true);
  });

  it.each(
    GLOBAL_ROWS.map(([file, expression, refused]): [string, string, boolean, number] => [
      file,
      expression,
      refused,
      GLOBAL_ROWS.filter(([sample]) => sample === file).findIndex(([, other]) => other === expression) + 1,
    ]),
  )("in %s, the global in %s is refused as browser-only: %s", (file, _expression, refused, line) => {
    // `no-restricted-globals` puts the configured text in the message; the help is the rule's own.
    const refusals = diagnostics
      .filter(({ code, filename }) => filename === file && code === "eslint(no-restricted-globals)")
      .filter(({ labels }) => labels.some(({ span }) => span.line === line))
      .map(({ message }) => message);

    if (refused) expect(refusals.some((message) => message.includes("exists only in a browser"))).toBe(true);
    else expect(refusals).toEqual([]);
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
