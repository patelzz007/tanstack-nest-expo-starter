import { defineConfig } from "vite-plus";

/** One import that `no-restricted-imports` refuses, and the message that says why and what to do instead. */
interface ImportPattern {
  readonly regex?: string;
  readonly group?: string[];
  readonly allowTypeImports?: boolean;
  readonly message: string;
}

// The import boundaries of rule 60 (rules/02-platforms-and-technical-stack/60-frontend-architecture-and-folder-structure.md,
// §20.1). Each set is a list of patterns, and each override below lists every set that holds for its files: a later
// block replaces `no-restricted-imports` of an earlier one, so a block that left a set out would switch it off for its
// files. packages/quality-gates/src/__tests__/lint-boundaries.test.ts lints a sample of each set in each block to prove it.

/** TanStack Query is an implementation detail of @repo/query. */
const ONLY_REPO_QUERY: ImportPattern[] = [
  {
    regex: "^@tanstack/(query-.+|react-query|react-query-persist-client|react-router-ssr-query)(/|$)",
    message: "Only @repo/query may use TanStack Query. Call `api.<resource>.<action>.useQuery()` or one of its helpers.",
  },
];

/** Check 1: packages are shared by the apps, so they never depend on one. */
const NO_APPS: ImportPattern[] = [
  {
    regex: "^@repo/(web|admin|mobile|api|docs)(/|$)|(^|/)apps/",
    message:
      "Rule 60 §3.1: a package must not import an app. Apps depend on packages, never the reverse. Move what both need into this package, or pass it in from the app.",
  },
];

/** Check 2: Prisma is the API's persistence. */
const NO_PRISMA: ImportPattern[] = [
  {
    regex: "^(@prisma/|prisma(/|$)|@repo/database(/|$))",
    message:
      "Rule 60 §7.4: Prisma and @repo/database are the API's persistence, never a frontend's contract. Use the types of @repo/contracts and read data through @repo/query.",
  },
];

/** Check 3: a frontend talks to the API over HTTP, not by importing it. */
const NO_BACKEND: ImportPattern[] = [
  {
    regex: "^(@repo/api(/|$)|@nestjs/|(\\.\\./)+api/src/)|(^|/)apps/api/",
    message:
      "Rule 60 §13.1: a frontend must not import the API's code or NestJS. Share the shape through @repo/contracts and call the API through @repo/query.",
  },
];

const NODE_BUILTIN =
  "^(node:|(assert|async_hooks|child_process|cluster|crypto|dgram|dns|fs|http|http2|https|inspector|module|net|os|path|perf_hooks|readline|repl|stream|tls|tty|v8|vm|worker_threads|zlib)(/|$))";

/** Check 6: what only a server can run stays out of the browser's and the phone's bundles. */
const NO_SERVER_ONLY: ImportPattern[] = [
  {
    regex: NODE_BUILTIN,
    message:
      "Rule 60 §10.1: Node's modules do not run in a browser or on a phone. In a TanStack Start app, put server code in src/server.ts or a `*.server.ts` file; in a shared package, keep it in a Node-only entry.",
  },
  {
    regex: "^@repo/(seo/compression|quality-gates|showcase-generator|upstream-sync)(/|$)",
    message:
      "Rule 60 §18: this module runs only in Node (a server or the build). Import it from src/server.ts or a `*.server.ts` file, or from a build script.",
  },
];

const REACT_NATIVE = "^(react-native|expo)([-/]|$)|^@(react-native|expo)(-[^/]+)?/";

/** Check 8, web side: web code never loads React Native. */
const NO_NATIVE: ImportPattern[] = [
  {
    regex: `^@repo/ui-native(/|$)|${REACT_NATIVE}`,
    message:
      "Rule 60 §6.3: web code must not import React Native, Expo or @repo/ui-native. Use @repo/ui on the web; share only tokens (@repo/tokens) and platform-neutral logic (@repo/ui-kit-logic).",
  },
];

/** Check 8, native side: native code never loads the DOM. */
const NO_DOM: ImportPattern[] = [
  {
    regex:
      "^(@repo/ui|react-dom|lucide-react|@tanstack/react-(router|start))(/|$)|^@tanstack/react-router-|^@(base-ui|radix-ui)/",
    message:
      "Rule 60 §5.2: native code must not import the web kit, the DOM or the web's router. Use @repo/ui-native and Expo Router; share only tokens (@repo/tokens) and platform-neutral logic (@repo/ui-kit-logic).",
  },
];

/** What every TanStack Start app's code and the docs site refuse. */
const WEB_APP = [...ONLY_REPO_QUERY, ...NO_PRISMA, ...NO_BACKEND, ...NO_NATIVE];
/** What the phone app's code refuses. */
const MOBILE_APP = [...ONLY_REPO_QUERY, ...NO_PRISMA, ...NO_BACKEND, ...NO_SERVER_ONLY, ...NO_DOM];
/** What a package that runs in a browser or on a phone refuses. */
const NEUTRAL_PACKAGE = [...NO_APPS, ...NO_PRISMA, ...NO_BACKEND, ...NO_SERVER_ONLY];

/** The screens of the todos call their feature's application layer, which alone knows @repo/query. */
const SCREENS_USE_THE_APPLICATION: ImportPattern[] = [
  {
    regex: "^@repo/query(/|$)",
    message: "Screens call the feature's application layer: a query or a command in its application/ folder.",
  },
];

/**
 * The application layer of the todos imports its own files, @repo/query, @repo/contracts and React's hooks, and
 * nothing else: not the feature's screens, the routes or the runtime, which call it, and not a UI kit, a toast, React
 * Native, Expo, a router or TanStack Query. It is an allowlist, so that an alias path or a kit added later is refused
 * too; the sets before it only give the more precise message.
 */
const TODOS_APPLICATION_ALLOWLIST: ImportPattern[] = [
  {
    group: ["*", "!./*", "!@repo/query", "!@repo/query/*", "!@repo/contracts", "!@repo/contracts/*", "!react"],
    message:
      "The application layer imports only its own files (./), @repo/query, @repo/contracts and React. The screens call it and pass in how to tell the person: no screen, route, UI kit, toast, React Native, Expo or TanStack Query here.",
  },
];

/** The core of @repo/query depends only on its ports, and runs on every platform. */
const QUERY_ON_EVERY_PLATFORM: ImportPattern[] = [
  {
    regex: REACT_NATIVE,
    message: "@repo/query runs on every platform. A phone's adapters live in apps/mobile/src/runtime and are passed in.",
  },
  { regex: "^node:", message: "@repo/query runs in a browser and on a phone too: no Node-only module." },
];

/** Turns pattern sets into the setting of `no-restricted-imports`. */
function restrictImports(...sets: ImportPattern[][]): ["error", { patterns: ImportPattern[] }] {
  return ["error", { patterns: sets.flat() }];
}

export default defineConfig({
  fmt: {
    singleQuote: false,
    sortImports: {},
    sortTailwindcss: {
      stylesheet: "./packages/ui/src/styles/globals.css",
      functions: ["cn", "cva"],
    },
    ignorePatterns: [
      "**/dist/**",
      "**/routeTree.gen.ts",
      "pnpm-lock.yaml",
      "packages/database/src/prisma/contract.*",
      "packages/tokens/generated/**",
      "apps/mobile/assets/launch-colors.json",
      "**/uniwind-types.d.ts",
      "packages/ui/upstream/**",
      "rules/**",
      "skill-design-specifications/**",
      ".claude/**",
      "CLAUDE.md",
      "SKILL-*.md",
    ],
    jsxSingleQuote: false,
    printWidth: 130,
  },
  lint: {
    plugins: ["typescript", "unicorn", "oxc", "react", "import"],
    categories: {
      correctness: "error",
      suspicious: "warn",
    },
    rules: {
      "react/react-in-jsx-scope": "off",
      "import/no-unassigned-import": "off",
      "typescript/no-extraneous-class": [
        "warn",
        {
          allowWithDecorator: true,
        },
      ],
      "vite-plus/prefer-vite-plus-imports": "error",
      "vite-plus/vitest-matcher-types": "error",
    },
    ignorePatterns: [
      "**/dist/**",
      "**/routeTree.gen.ts",
      "packages/database/src/prisma/contract.*",
      "**/uniwind-types.d.ts",
      "packages/ui/upstream/**",
    ],
    overrides: [
      {
        files: [
          "apps/*/**",
          "packages/{contracts,database,quality-gates,query,seo,tokens,ui-kit-logic,ui-native,upstream-sync}/**",
          "packages/ui/src/**",
          "packages/ui/test/**",
          "**/__tests__/**",
          "vitest.config.ts",
        ],
        rules: {
          "typescript/no-explicit-any": "error",
          "typescript/no-non-null-assertion": "error",
          "typescript/consistent-type-assertions": [
            "error",
            {
              assertionStyle: "never",
            },
          ],
        },
      },
      // Check 5 of rule 60: no import cycle in the code that ships. Tests and scripts are left out, which keeps the
      // module graph, and so `pnpm lint`, small.
      {
        files: ["apps/*/src/**", "packages/*/src/**"],
        rules: {
          "import/no-cycle": "error",
        },
      },
      // `@repo/query` is the only code that knows TanStack Query. Its devtools may stay in an app.
      { files: ["apps/api/src/**"], rules: { "no-restricted-imports": restrictImports(ONLY_REPO_QUERY) } },
      { files: ["apps/{web,admin,docs}/src/**"], rules: { "no-restricted-imports": restrictImports(WEB_APP, NO_SERVER_ONLY) } },
      // A TanStack Start app's server entry, and any `*.server.ts` module, run only on the server: Node is allowed.
      {
        files: ["apps/{web,admin,docs}/src/server.ts", "apps/{web,admin,docs}/src/**/*.server.{ts,tsx}"],
        rules: { "no-restricted-imports": restrictImports(WEB_APP) },
      },
      { files: ["apps/mobile/src/**"], rules: { "no-restricted-imports": restrictImports(MOBILE_APP) } },
      // The packages. A package never imports an app; one that runs in a browser or on a phone imports nothing that
      // only Node runs, and the kits keep to their platform.
      {
        files: ["packages/*/src/**", "packages/*/test/**", "packages/*/scripts/**"],
        rules: { "no-restricted-imports": restrictImports(NO_APPS) },
      },
      {
        files: ["packages/{contracts,tokens,ui-kit-logic,seo}/src/**"],
        rules: { "no-restricted-imports": restrictImports(NEUTRAL_PACKAGE) },
      },
      // @repo/seo's compression and testing entries are for a server and for tests, which run in Node.
      {
        files: ["packages/seo/src/{compression,testing}.ts"],
        rules: { "no-restricted-imports": restrictImports(NO_APPS, NO_PRISMA, NO_BACKEND) },
      },
      { files: ["packages/ui/src/**"], rules: { "no-restricted-imports": restrictImports(NEUTRAL_PACKAGE, NO_NATIVE) } },
      { files: ["packages/ui-native/src/**"], rules: { "no-restricted-imports": restrictImports(NEUTRAL_PACKAGE, NO_DOM) } },
      // The clients' hexagon. The core of @repo/query depends only on its ports (src/ports.ts); the adapters are chosen
      // where a client is made.
      {
        files: ["packages/query/src/**"],
        rules: {
          "no-restricted-imports": restrictImports(NO_APPS, NO_PRISMA, NO_BACKEND, QUERY_ON_EVERY_PLATFORM, [
            {
              regex: "^@tanstack/react-router",
              message: "Only router/ knows the router. The core never calls it, so it needs no port for it.",
            },
            {
              regex: "(^|/)(adapters|router|proxy)/",
              message:
                "The core depends on src/ports.ts, not on an adapter. Adapters are chosen where a client is made: api-client.ts, admin/admin-client.ts and offline/offline-client.ts.",
            },
          ]),
        },
      },
      {
        files: [
          "packages/query/src/{adapters,router,proxy}/**",
          "packages/query/src/{api-client.ts,admin/admin-client.ts,offline/offline-client.ts}",
        ],
        rules: { "no-restricted-imports": restrictImports(NO_APPS, NO_PRISMA, NO_BACKEND, QUERY_ON_EVERY_PLATFORM) },
      },
      // In the apps, the screens of the todos call their feature's application layer, which alone knows @repo/query.
      {
        files: ["apps/{web,admin}/src/features/todos/**"],
        rules: { "no-restricted-imports": restrictImports(WEB_APP, NO_SERVER_ONLY, SCREENS_USE_THE_APPLICATION) },
      },
      {
        files: ["apps/mobile/src/features/todos/**"],
        rules: { "no-restricted-imports": restrictImports(MOBILE_APP, SCREENS_USE_THE_APPLICATION) },
      },
      {
        files: ["apps/{web,admin}/src/features/todos/application/**"],
        rules: { "no-restricted-imports": restrictImports(WEB_APP, NO_SERVER_ONLY, TODOS_APPLICATION_ALLOWLIST) },
      },
      {
        files: ["apps/mobile/src/features/todos/application/**"],
        rules: { "no-restricted-imports": restrictImports(MOBILE_APP, TODOS_APPLICATION_ALLOWLIST) },
      },
      // The layers of a bounded context of the API depend inward only: presentation and infrastructure on the
      // application, the application on the domain, and the domain on nothing.
      {
        files: ["apps/api/src/contexts/*/domain/**"],
        rules: {
          "no-restricted-imports": restrictImports([
            {
              regex: "^[^.]",
              message:
                "The domain is plain TypeScript: no framework, RxJS, Zod, contracts or Node. Pass in what it needs, such as the time.",
            },
            {
              regex: "^\\.\\./",
              message: "The domain imports only its own files, never the application, adapters, controllers or platform.",
            },
          ]),
        },
      },
      {
        files: ["apps/api/src/contexts/*/application/**"],
        rules: {
          "no-restricted-imports": restrictImports(ONLY_REPO_QUERY, [
            {
              regex: "(^|/)(infrastructure|presentation|platform)(/|$)",
              message:
                "The application owns its ports and knows no HTTP. Bind an adapter in the module, and throw a TodoUseCaseError rather than an ApiException.",
            },
            {
              regex: "^(node:|zod(/|$))",
              message: "A use case does no I/O and no parsing. Put the work behind a port.",
            },
            {
              regex: "^@repo/contracts(/|$)",
              allowTypeImports: true,
              message: "The application may name the contract's types, but validating and encoding stay at the edge.",
            },
          ]),
        },
      },
      {
        files: ["apps/api/src/contexts/*/infrastructure/**"],
        rules: {
          "no-restricted-imports": restrictImports(ONLY_REPO_QUERY, [
            {
              regex: "(^|/)presentation(/|$)",
              message: "An adapter implements a port of the application. It does not know the controllers.",
            },
          ]),
        },
      },
      // The controllers reach storage, the log and the stream only through the application. The module beside
      // presentation/ is the composition root, so it alone binds adapters and stays outside this block.
      {
        files: ["apps/api/src/contexts/*/presentation/**"],
        rules: {
          "no-restricted-imports": restrictImports(ONLY_REPO_QUERY, [
            {
              regex: "(^|/)infrastructure(/|$)",
              message:
                "A controller sends a command or a query, and injects a port of the application for anything else. Only the module binds an adapter.",
            },
          ]),
        },
      },
      // Tests sit in a `__tests__/` folder beside the code (rule 11), so the blocks above cover them too; these replace
      // `no-restricted-imports` for them. A test runs in Node and may read files, and the todos' tests reach the
      // application layer and @repo/query, but each keeps its app's or its kit's platform: an app's test still uses
      // @repo/query rather than TanStack Query, and imports neither Prisma nor the API.
      {
        files: ["packages/*/src/**/__tests__/**", "packages/*/__tests__/**"],
        rules: { "no-restricted-imports": restrictImports(NO_APPS) },
      },
      { files: ["packages/ui/src/**/__tests__/**"], rules: { "no-restricted-imports": restrictImports(NO_APPS, NO_NATIVE) } },
      { files: ["packages/ui-native/src/**/__tests__/**"], rules: { "no-restricted-imports": restrictImports(NO_APPS, NO_DOM) } },
      { files: ["apps/{web,admin,docs}/src/**/__tests__/**"], rules: { "no-restricted-imports": restrictImports(WEB_APP) } },
      {
        files: ["apps/mobile/src/**/__tests__/**"],
        rules: { "no-restricted-imports": restrictImports(ONLY_REPO_QUERY, NO_PRISMA, NO_BACKEND, NO_DOM) },
      },
      // Check 5 covers the code that ships, not its tests.
      { files: ["**/__tests__/**"], rules: { "import/no-cycle": "off" } },
      {
        files: ["**/test/**", "**/__tests__/**", "**/*.test.ts", "**/*.test.tsx"],
        rules: {
          "unicorn/consistent-function-scoping": "off",
        },
      },
      {
        files: [
          "packages/ui/src/components/cascader/cascader-virtual.tsx",
          "packages/ui/src/components/data-grid/data-grid-table-virtual.tsx",
        ],
        rules: {
          "react/incompatible-library": "off",
        },
      },
      {
        files: ["packages/ui/src/components/pdf-viewer.tsx"],
        rules: {
          "react/iframe-missing-sandbox": "off",
        },
      },
    ],
    jsPlugins: [
      {
        name: "vite-plus",
        specifier: "vite-plus/oxlint-plugin",
      },
    ],
  },
});
