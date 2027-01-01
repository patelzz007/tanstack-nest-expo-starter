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
    regex: "^@repo/(seo/compression|quality-gates|showcase-generator|upstream-sync|grid-engine)(/|$)",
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

/**
 * @repo/auth/testing is the tests' fake of the API's auth endpoints (ADR-0026). No app or package ships it: every
 * composition root wires the unconnected gateway until #41. Every set below that holds for shipped code includes it.
 */
const TEST_ONLY_AUTH: ImportPattern[] = [
  {
    regex: "^@repo/auth/testing(/|$)",
    message:
      "@repo/auth/testing is the tests' fake gateway. Shipped code gets the gateway its composition root wires: the unconnected one until #41.",
  },
];

/**
 * @repo/auth's React context hands out the gateway itself, so only the auth feature's application/ and infrastructure/
 * and the composition root (the router and the root route, or the phone's root layout) use it: a screen or a route
 * calls a command or a query instead (rule 54). Every other block of an app's code includes this set.
 */
const AUTH_GATEWAY_VIA_THE_APPLICATION: ImportPattern[] = [
  {
    regex: "^@repo/auth/react(/|$)",
    message:
      "Screens and routes reach the gateway through features/auth/application: its commands and queries. Only that layer, features/auth/infrastructure and the router that composes them use @repo/auth/react.",
  },
];

/** @repo/auth's web form kit renders HTML, which a phone cannot. */
const NO_AUTH_WEB: ImportPattern[] = [
  {
    regex: "^@repo/auth/web(/|$)",
    message: "@repo/auth/web renders HTML for web and admin. The phone builds its forms from @repo/ui-native.",
  },
];

/** What every TanStack Start app's code and the docs site refuse. */
const WEB_APP = [...ONLY_REPO_QUERY, ...NO_PRISMA, ...NO_BACKEND, ...NO_NATIVE, ...TEST_ONLY_AUTH];
/** What the phone app's code refuses. */
const MOBILE_APP = [
  ...ONLY_REPO_QUERY,
  ...NO_PRISMA,
  ...NO_BACKEND,
  ...NO_SERVER_ONLY,
  ...NO_DOM,
  ...TEST_ONLY_AUTH,
  ...NO_AUTH_WEB,
];
/** What the API's code refuses. */
const API_APP = [...ONLY_REPO_QUERY, ...TEST_ONLY_AUTH, ...AUTH_GATEWAY_VIA_THE_APPLICATION];
/** What every package's shipped code refuses. */
const PACKAGE = [...NO_APPS, ...TEST_ONLY_AUTH];
/** What a package that runs in a browser or on a phone refuses. */
const NEUTRAL_PACKAGE = [...PACKAGE, ...NO_PRISMA, ...NO_BACKEND, ...NO_SERVER_ONLY];

/**
 * The UI kit renders; it never fetches or routes (#51, ADR-0034). A component takes data and callbacks, or a port such
 * as `GridQueryPort`, and the app wires @repo/query and its router into it at the composition root.
 */
const UI_HAS_NO_DATA_ACCESS: ImportPattern[] = [
  {
    regex:
      "^(@repo/query|@tanstack/(query-[^/]+|react-query[^/]*|react-router[^/]*|router-[^/]+|react-start[^/]*|start-[^/]+))(/|$)",
    message:
      "ADR-0034: @repo/ui renders and never fetches or routes. Take data and callbacks, or a port such as GridQueryPort, as props; the app wires @repo/query and its router into the component where it composes the screen.",
  },
];

/**
 * The data grid's domain is plain TypeScript (#51, ADR-0034): no React, no React Native, no TanStack adapter, no kit
 * and no data layer, so the web kit, the native kit and the server can all use it.
 */
const DOMAIN_IS_FRAMEWORK_FREE: ImportPattern[] = [
  {
    regex: `^(react|react-dom|@tanstack/react-[^/]+|@repo/(ui|ui-native|query))(/|$)|${REACT_NATIVE}`,
    message:
      "ADR-0034: the data grid's domain is framework-free. Keep React and TanStack's adapters in packages/ui/src/internal/data-grid, and reach the outside world through a port in src/data-grid/ports.",
  },
];

/** Inside @repo/auth, a relative path to src/testing is refused too; the testing entry itself uses its own files. */
const AUTH_SHIPS_NO_FAKE: ImportPattern[] = [
  {
    regex: "^\\.\\.?/(.+/)?testing(/|$)",
    message: "src/testing is the tests' fake. Nothing that @repo/auth ships may import it.",
  },
];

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

/**
 * The application layer of the auth feature (#26), in each app: the commands and queries its routes and screens call.
 * It imports its own files, @repo/auth (the shared commands, queries and outcomes, and the gateway's React context),
 * @repo/contracts and React, and nothing else: not the tests' fake, and not a router, a UI kit, a toast or an Expo
 * module. Where to go next and what to tell the person come in through ports that the routes and screens fill. It is an
 * allowlist, as the todos' is.
 */
const AUTH_APPLICATION_ALLOWLIST: ImportPattern[] = [
  {
    group: ["*", "!./*", "!@repo/auth", "!@repo/auth/react", "!@repo/contracts", "!react"],
    message:
      "The auth application layer imports only its own files (./), @repo/auth, @repo/auth/react, @repo/contracts and React. Navigation and messages come in through ports the routes and screens fill: no router, UI kit, toast, Expo module or test fake here.",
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

/** The globals only a browser has (the DOM, its storage, its scheduling and its file objects), refused in shared code. */
const BROWSER_ONLY_GLOBALS = [
  "window",
  "document",
  "navigator",
  "location",
  "localStorage",
  "sessionStorage",
  "HTMLElement",
  "Element",
  "Node",
  "Image",
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "requestIdleCallback",
  "matchMedia",
  "getComputedStyle",
  "ResizeObserver",
  "IntersectionObserver",
  "MutationObserver",
  "Blob",
  "File",
  "FileReader",
  "Worker",
  "DOMParser",
  "XMLSerializer",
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
      // Written by the showcase datasets' generator, one row per line (apps/api/src/contexts/showcase-datasets/data/README.md).
      "apps/api/src/contexts/showcase-datasets/data/*.json",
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
          "packages/{auth,contracts,database,quality-gates,query,seo,tokens,ui-kit-logic,ui-native,upstream-sync}/**",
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
      // `@repo/query` is the only code that knows TanStack Query. Its devtools may stay in an app. No shipped code
      // imports @repo/auth's tests' fake (TEST_ONLY_AUTH), and only the auth feature's layers and the composition root
      // use its React context (AUTH_GATEWAY_VIA_THE_APPLICATION).
      { files: ["apps/api/src/**"], rules: { "no-restricted-imports": restrictImports(API_APP) } },
      {
        files: ["apps/{web,admin,docs}/src/**"],
        rules: { "no-restricted-imports": restrictImports(WEB_APP, NO_SERVER_ONLY, AUTH_GATEWAY_VIA_THE_APPLICATION) },
      },
      // A TanStack Start app's server entry, and any `*.server.ts` module, run only on the server: Node is allowed.
      {
        files: ["apps/{web,admin,docs}/src/server.ts", "apps/{web,admin,docs}/src/**/*.server.{ts,tsx}"],
        rules: { "no-restricted-imports": restrictImports(WEB_APP, AUTH_GATEWAY_VIA_THE_APPLICATION) },
      },
      {
        files: ["apps/mobile/src/**"],
        rules: { "no-restricted-imports": restrictImports(MOBILE_APP, AUTH_GATEWAY_VIA_THE_APPLICATION) },
      },
      // The auth feature's infrastructure/ builds the gateway, and the router and root route (web, admin) or the root
      // layout (mobile) compose it, so they may use @repo/auth/react to provide it. The phone's runtime/ wires the
      // feature's infrastructure. They still refuse the tests' fake. The application layer is an allowlist, below.
      {
        files: ["apps/{web,admin}/src/features/auth/infrastructure/**", "apps/{web,admin}/src/{router.tsx,routes/__root.tsx}"],
        rules: { "no-restricted-imports": restrictImports(WEB_APP, NO_SERVER_ONLY) },
      },
      {
        files: [
          "apps/mobile/src/features/auth/infrastructure/**",
          "apps/mobile/src/runtime/**",
          "apps/mobile/src/app/_layout.tsx",
        ],
        rules: { "no-restricted-imports": restrictImports(MOBILE_APP) },
      },
      // The packages. A package never imports an app, nor ships @repo/auth's tests' fake; one that runs in a browser or
      // on a phone imports nothing that only Node runs, and the kits keep to their platform. Tests and scripts may use
      // the fake.
      {
        files: ["packages/*/test/**", "packages/*/scripts/**"],
        rules: { "no-restricted-imports": restrictImports(NO_APPS) },
      },
      { files: ["packages/*/src/**"], rules: { "no-restricted-imports": restrictImports(PACKAGE) } },
      {
        files: ["packages/{contracts,tokens,ui-kit-logic,seo}/src/**"],
        rules: { "no-restricted-imports": restrictImports(NEUTRAL_PACKAGE) },
      },
      {
        files: ["packages/ui-kit-logic/src/data-grid/**"],
        rules: { "no-restricted-imports": restrictImports(NEUTRAL_PACKAGE, DOMAIN_IS_FRAMEWORK_FREE) },
      },
      // @repo/seo's compression and testing entries are for a server and for tests, which run in Node.
      {
        files: ["packages/seo/src/{compression,testing}.ts"],
        rules: { "no-restricted-imports": restrictImports(PACKAGE, NO_PRISMA, NO_BACKEND) },
      },
      {
        files: ["packages/ui/src/**"],
        rules: { "no-restricted-imports": restrictImports(NEUTRAL_PACKAGE, NO_NATIVE, UI_HAS_NO_DATA_ACCESS) },
      },
      { files: ["packages/ui-native/src/**"], rules: { "no-restricted-imports": restrictImports(NEUTRAL_PACKAGE, NO_DOM) } },
      // @repo/auth (#27) runs in the browsers and on the phone, except its web forms (src/web), which only web and admin
      // import: its package.json says so in "repo.entries", and these blocks hold the rest of the package to it. The
      // core and the React context load no DOM; the forms load no React Native. What it ships never imports src/testing,
      // the tests' fake; the testing entry itself uses its own files, and runs in the apps' tests on either platform.
      {
        files: ["packages/auth/src/**"],
        rules: { "no-restricted-imports": restrictImports(NEUTRAL_PACKAGE, NO_DOM, AUTH_SHIPS_NO_FAKE) },
      },
      {
        files: ["packages/auth/src/web/**"],
        rules: { "no-restricted-imports": restrictImports(NEUTRAL_PACKAGE, NO_NATIVE, AUTH_SHIPS_NO_FAKE) },
      },
      {
        files: ["packages/auth/src/testing/**"],
        rules: { "no-restricted-imports": restrictImports(NO_APPS, NO_PRISMA, NO_BACKEND, NO_DOM) },
      },
      // The clients' hexagon. The core of @repo/query depends only on its ports (src/ports.ts); the adapters are chosen
      // where a client is made.
      {
        files: ["packages/query/src/**"],
        rules: {
          "no-restricted-imports": restrictImports(PACKAGE, NO_PRISMA, NO_BACKEND, QUERY_ON_EVERY_PLATFORM, [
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
        rules: { "no-restricted-imports": restrictImports(PACKAGE, NO_PRISMA, NO_BACKEND, QUERY_ON_EVERY_PLATFORM) },
      },
      // In the apps, the screens of the todos call their feature's application layer, which alone knows @repo/query.
      {
        files: ["apps/{web,admin}/src/features/todos/**"],
        rules: {
          "no-restricted-imports": restrictImports(
            WEB_APP,
            NO_SERVER_ONLY,
            AUTH_GATEWAY_VIA_THE_APPLICATION,
            SCREENS_USE_THE_APPLICATION,
          ),
        },
      },
      {
        files: ["apps/mobile/src/features/todos/**"],
        rules: {
          "no-restricted-imports": restrictImports(MOBILE_APP, AUTH_GATEWAY_VIA_THE_APPLICATION, SCREENS_USE_THE_APPLICATION),
        },
      },
      // The showcase's examples read the API through the showcase's application layer, which alone knows @repo/query (#51).
      {
        files: ["apps/admin/src/features/showcase/**"],
        rules: { "no-restricted-imports": restrictImports(WEB_APP, NO_SERVER_ONLY, SCREENS_USE_THE_APPLICATION) },
      },
      {
        files: ["apps/admin/src/features/showcase/application/*.ts"],
        rules: { "no-restricted-imports": restrictImports(WEB_APP, NO_SERVER_ONLY, TODOS_APPLICATION_ALLOWLIST) },
      },
      {
        files: ["apps/{web,admin}/src/features/todos/application/**"],
        rules: { "no-restricted-imports": restrictImports(WEB_APP, NO_SERVER_ONLY, TODOS_APPLICATION_ALLOWLIST) },
      },
      {
        files: ["apps/mobile/src/features/todos/application/**"],
        rules: { "no-restricted-imports": restrictImports(MOBILE_APP, TODOS_APPLICATION_ALLOWLIST) },
      },
      // The phone's showcase reads the API through its own application layer, which alone knows @repo/query (#51).
      {
        files: ["apps/mobile/src/features/showcase/**"],
        rules: {
          "no-restricted-imports": restrictImports(MOBILE_APP, AUTH_GATEWAY_VIA_THE_APPLICATION, SCREENS_USE_THE_APPLICATION),
        },
      },
      {
        files: ["apps/mobile/src/features/showcase/application/*.ts"],
        rules: { "no-restricted-imports": restrictImports(MOBILE_APP, TODOS_APPLICATION_ALLOWLIST) },
      },
      {
        files: ["apps/{web,admin}/src/features/auth/application/**"],
        rules: { "no-restricted-imports": restrictImports(WEB_APP, NO_SERVER_ONLY, AUTH_APPLICATION_ALLOWLIST) },
      },
      {
        files: ["apps/mobile/src/features/auth/application/**"],
        rules: { "no-restricted-imports": restrictImports(MOBILE_APP, AUTH_APPLICATION_ALLOWLIST) },
      },
      // The router's context carries the gateway, so a route could call it directly. A web or admin route hands its
      // loader to an application query instead; only that layer, infrastructure/ and the composition root read
      // `context.auth`. Lint sees `context.auth` and `const { auth } = context`, not a parameter destructured as
      // `({ context: { auth } })`.
      {
        files: ["apps/{web,admin}/src/**"],
        rules: {
          "no-restricted-properties": [
            "error",
            {
              object: "context",
              property: "auth",
              message:
                "Hand `context` to a query in features/auth/application, such as a loader that reads the passkeys; a route does not reach the gateway itself.",
            },
          ],
        },
      },
      {
        files: [
          "apps/{web,admin}/src/features/auth/{application,infrastructure}/**",
          "apps/{web,admin}/src/{router.tsx,routes/__root.tsx}",
        ],
        rules: { "no-restricted-properties": "off" },
      },
      // Code the phone runs. Hermes, the engine of Expo Go and the phone app, lacks the methods that change an array by
      // copy, and Jest runs on Node, which has them, so only a phone would see the crash. `with` is left out: other
      // APIs have a `with` method too, so a ban on the name would hit them. `findLast` and `findLastIndex` are fine.
      // @repo/ui-kit-logic is here too: its package.json lists react-native among its runtimes, and the native kit runs
      // its data grid domain (packages/ui/docs/data-grid/NATIVE-COMPATIBILITY.md). Only the tests' block below sets
      // `no-restricted-properties` again for these files; any other would replace this.
      {
        files: [
          "apps/mobile/src/**",
          "packages/auth/src/**",
          "packages/contracts/src/**",
          "packages/query/src/**",
          "packages/ui-kit-logic/src/**",
          "packages/ui-native/src/**",
        ],
        rules: {
          "no-restricted-properties": [
            "error",
            {
              property: "toSorted",
              message: "Hermes lacks `toSorted`. Copy the array, then sort the copy as a statement: `copy.sort(...)`.",
            },
            {
              property: "toReversed",
              message: "Hermes lacks `toReversed`. Copy the array, then reverse the copy as a statement: `copy.reverse()`.",
            },
            {
              property: "toSpliced",
              message: "Hermes lacks `toSpliced`. Copy the array, then splice the copy as a statement: `copy.splice(...)`.",
            },
            {
              object: "Intl",
              property: "RelativeTimeFormat",
              message:
                "Hermes lacks `Intl.RelativeTimeFormat`. Write the words from the i18n pack, as the native RelativeTime does, or use date-fns's formatDistance.",
            },
            {
              object: "Intl",
              property: "PluralRules",
              message:
                "Hermes lacks `Intl.PluralRules`. Choose the plural in the message pack, or pass the count to formatMessage.",
            },
            {
              object: "Intl",
              property: "ListFormat",
              message: "Hermes lacks `Intl.ListFormat`. Join the items with the i18n pack's separators.",
            },
            {
              object: "Intl",
              property: "DisplayNames",
              message: "Hermes lacks `Intl.DisplayNames`. Keep the names as data, as phone-countries does.",
            },
            {
              object: "Intl",
              property: "Segmenter",
              message: "Hermes lacks `Intl.Segmenter`. Split on code points (`Array.from(text)`).",
            },
            {
              object: "Intl",
              property: "Locale",
              message: "Hermes lacks `Intl.Locale`. Pass the BCP 47 tag as text.",
            },
          ],
        },
      },
      // Shared code also runs on a phone and on a server, where there is no DOM: no browser global in @repo/contracts or
      // @repo/ui-kit-logic. A browser adapter lives in @repo/ui and reaches the shared code through a port (ADR-0034).
      {
        files: ["packages/contracts/src/**", "packages/ui-kit-logic/src/**"],
        rules: {
          "no-restricted-globals": [
            "error",
            ...BROWSER_ONLY_GLOBALS.map((name) => ({
              name,
              message: `\`${name}\` exists only in a browser. Shared code runs on a phone and a server too: take what it needs through a port in src/data-grid/ports, and let @repo/ui adapt the browser.`,
            })),
          ],
        },
      },
      // A test runs on Node under Jest or Vitest, never on a phone, and is not a route or a screen (rule 11 puts it beside
      // the code it tests, so the two blocks above match it).
      { files: ["**/__tests__/**"], rules: { "no-restricted-properties": "off", "no-restricted-globals": "off" } },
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
          "no-restricted-imports": restrictImports(API_APP, [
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
          "no-restricted-imports": restrictImports(API_APP, [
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
          "no-restricted-imports": restrictImports(API_APP, [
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
      {
        files: ["packages/ui/src/**/__tests__/**"],
        rules: { "no-restricted-imports": restrictImports(NO_APPS, NO_NATIVE, UI_HAS_NO_DATA_ACCESS) },
      },
      { files: ["packages/ui-native/src/**/__tests__/**"], rules: { "no-restricted-imports": restrictImports(NO_APPS, NO_DOM) } },
      {
        // WEB_APP without TEST_ONLY_AUTH: a test may use @repo/auth/testing, the fake gateway.
        files: ["apps/{web,admin,docs}/src/**/__tests__/**"],
        rules: { "no-restricted-imports": restrictImports(ONLY_REPO_QUERY, NO_PRISMA, NO_BACKEND, NO_NATIVE) },
      },
      {
        files: ["apps/mobile/src/**/__tests__/**"],
        rules: { "no-restricted-imports": restrictImports(ONLY_REPO_QUERY, NO_PRISMA, NO_BACKEND, NO_DOM, NO_AUTH_WEB) },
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
        files: ["packages/ui/src/components/cascader/cascader-virtual.tsx"],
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
