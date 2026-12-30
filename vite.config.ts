import { defineConfig } from "vite-plus";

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
          "packages/{auth,contracts,database,quality-gates,query,seo,tokens,ui-kit-logic,ui-native,upstream-sync}/**",
          "packages/ui/src/**",
          "packages/ui/test/**",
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
      {
        // `@repo/query` is the only code that knows TanStack Query. Its devtools may stay in an app.
        files: ["apps/*/src/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "^@tanstack/(query-.+|react-query|react-query-persist-client|react-router-ssr-query)(/|$)",
                  message:
                    "Only @repo/query may use TanStack Query. Call `api.<resource>.<action>.useQuery()` or one of its helpers.",
                },
              ],
            },
          ],
        },
      },
      // @repo/auth (#27). Its mock stands in for the API until #41, so only a composition root may choose it: an app's
      // features/auth/infrastructure, and the phone's runtime. Its web form kit renders HTML, which a phone cannot. Its
      // React context hands out the gateway itself, so only the feature's application/ and infrastructure/ and the
      // composition root use it: a screen or route calls a command or query instead (rule 54).
      // Each block repeats the TanStack Query rule above, which it replaces for its files. The todos' blocks further
      // down replace these in turn; their screens never need the mock, and their application layer is an allowlist.
      {
        files: ["apps/*/src/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "^@tanstack/(query-.+|react-query|react-query-persist-client|react-router-ssr-query)(/|$)",
                  message:
                    "Only @repo/query may use TanStack Query. Call `api.<resource>.<action>.useQuery()` or one of its helpers.",
                },
                {
                  regex: "^@repo/auth/mock(/|$)",
                  message:
                    "Only features/auth/infrastructure (and the phone's runtime) chooses the mock gateway. Everything else gets the gateway it built.",
                },
                {
                  regex: "^@repo/auth/react(/|$)",
                  message:
                    "Screens and routes reach the gateway through features/auth/application: its commands and queries. Only that layer, features/auth/infrastructure and the router that composes them use @repo/auth/react.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["apps/mobile/src/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "^@tanstack/(query-.+|react-query|react-query-persist-client|react-router-ssr-query)(/|$)",
                  message:
                    "Only @repo/query may use TanStack Query. Call `api.<resource>.<action>.useQuery()` or one of its helpers.",
                },
                {
                  regex: "^@repo/auth/mock(/|$)",
                  message:
                    "Only features/auth/infrastructure and src/runtime choose the mock gateway. Everything else gets the gateway they built.",
                },
                {
                  regex: "^@repo/auth/web(/|$)",
                  message: "@repo/auth/web renders HTML for web and admin. The phone builds its forms from @repo/ui-native.",
                },
                {
                  regex: "^@repo/auth/react(/|$)",
                  message:
                    "Screens and routes reach the gateway through features/auth/application: its commands and queries. Only that layer, features/auth/infrastructure and the router that composes them use @repo/auth/react.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["apps/{web,admin}/src/features/auth/infrastructure/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "^@tanstack/(query-.+|react-query|react-query-persist-client|react-router-ssr-query)(/|$)",
                  message:
                    "Only @repo/query may use TanStack Query. Call `api.<resource>.<action>.useQuery()` or one of its helpers.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["apps/mobile/src/features/auth/infrastructure/**", "apps/mobile/src/runtime/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "^@tanstack/(query-.+|react-query|react-query-persist-client|react-router-ssr-query)(/|$)",
                  message:
                    "Only @repo/query may use TanStack Query. Call `api.<resource>.<action>.useQuery()` or one of its helpers.",
                },
                {
                  regex: "^@repo/auth/web(/|$)",
                  message: "@repo/auth/web renders HTML for web and admin. The phone builds its forms from @repo/ui-native.",
                },
              ],
            },
          ],
        },
      },
      // The router (web, admin) or root layout (mobile) composes the gateway infrastructure/ built into the app, so it
      // may use @repo/auth/react to provide it. It still does not choose the mock.
      {
        files: ["apps/{web,admin}/src/{router.tsx,routes/__root.tsx}"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "^@tanstack/(query-.+|react-query|react-query-persist-client|react-router-ssr-query)(/|$)",
                  message:
                    "Only @repo/query may use TanStack Query. Call `api.<resource>.<action>.useQuery()` or one of its helpers.",
                },
                {
                  regex: "^@repo/auth/mock(/|$)",
                  message:
                    "Only features/auth/infrastructure (and the phone's runtime) chooses the mock gateway. Everything else gets the gateway it built.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["apps/mobile/src/app/_layout.tsx"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "^@tanstack/(query-.+|react-query|react-query-persist-client|react-router-ssr-query)(/|$)",
                  message:
                    "Only @repo/query may use TanStack Query. Call `api.<resource>.<action>.useQuery()` or one of its helpers.",
                },
                {
                  regex: "^@repo/auth/mock(/|$)",
                  message:
                    "Only features/auth/infrastructure and src/runtime choose the mock gateway. Everything else gets the gateway they built.",
                },
                {
                  regex: "^@repo/auth/web(/|$)",
                  message: "@repo/auth/web renders HTML for web and admin. The phone builds its forms from @repo/ui-native.",
                },
              ],
            },
          ],
        },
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
      // No earlier block sets `no-restricted-properties` for these files; a later one would replace this.
      {
        files: [
          "apps/mobile/src/**",
          "packages/auth/src/**",
          "packages/contracts/src/**",
          "packages/query/src/**",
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
          ],
        },
      },
      // The clients' hexagon. The core of @repo/query depends only on its ports (src/ports.ts); the adapters are chosen
      // where a client is made. In the apps, the screens of the todos call their feature's application layer, which
      // alone knows @repo/query. A later block replaces `no-restricted-imports` of an earlier one, so each repeats
      // what still holds.
      {
        files: ["packages/query/src/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "^(react-native|expo)([-/]|$)|^@(react-native|expo)(-[^/]+)?/",
                  message:
                    "@repo/query runs on every platform. A phone's adapters live in apps/mobile/src/runtime and are passed in.",
                },
                { regex: "^node:", message: "@repo/query runs in a browser and on a phone too: no Node-only module." },
                {
                  regex: "^@tanstack/react-router",
                  message: "Only router/ knows the router. The core never calls it, so it needs no port for it.",
                },
                {
                  regex: "(^|/)(adapters|router|proxy)/",
                  message:
                    "The core depends on src/ports.ts, not on an adapter. Adapters are chosen where a client is made: api-client.ts, admin/admin-client.ts and offline/offline-client.ts.",
                },
              ],
            },
          ],
        },
      },
      {
        files: [
          "packages/query/src/{adapters,router,proxy}/**",
          "packages/query/src/{api-client.ts,admin/admin-client.ts,offline/offline-client.ts}",
        ],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "^(react-native|expo)([-/]|$)|^@(react-native|expo)(-[^/]+)?/",
                  message:
                    "@repo/query runs on every platform. A phone's adapters live in apps/mobile/src/runtime and are passed in.",
                },
                { regex: "^node:", message: "@repo/query runs in a browser and on a phone too: no Node-only module." },
              ],
            },
          ],
        },
      },
      {
        files: ["apps/{web,admin,mobile}/src/features/todos/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "^@tanstack/(query-.+|react-query|react-query-persist-client|react-router-ssr-query)(/|$)",
                  message: "Only @repo/query may use TanStack Query.",
                },
                {
                  regex: "^@repo/query(/|$)",
                  message: "Screens call the feature's application layer: a query or a command in its application/ folder.",
                },
              ],
            },
          ],
        },
      },
      // The application layer of the todos imports its own files, @repo/query, @repo/contracts and React's hooks, and
      // nothing else: not the feature's screens, the routes or the runtime, which call it, and not a UI kit, a toast,
      // React Native, Expo, a router or TanStack Query. What it has to tell the person goes to a port the screen passes
      // in. It is an allowlist, so that an alias path or a kit added later is refused too.
      {
        files: ["apps/{web,admin,mobile}/src/features/todos/application/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["*", "!./*", "!@repo/query", "!@repo/query/*", "!@repo/contracts", "!@repo/contracts/*", "!react"],
                  message:
                    "The application layer imports only its own files (./), @repo/query, @repo/contracts and React. The screens call it and pass in how to tell the person: no screen, route, UI kit, toast, React Native, Expo or TanStack Query here.",
                },
              ],
            },
          ],
        },
      },
      // The application layer of the auth feature (#26), in each app: the commands and queries its routes and screens
      // call. It imports its own files, @repo/auth (the shared commands, queries and outcomes, and the gateway's React
      // context), @repo/contracts and React, and nothing else: not the mock, which only infrastructure/ chooses, and not
      // a router, a UI kit, a toast or an Expo module. Where to go next and what to tell the person come in through
      // ports that the routes and screens fill. It is an allowlist, as the todos' is.
      {
        files: ["apps/{web,admin,mobile}/src/features/auth/application/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["*", "!./*", "!@repo/auth", "!@repo/auth/react", "!@repo/contracts", "!react"],
                  message:
                    "The auth application layer imports only its own files (./), @repo/auth, @repo/auth/react, @repo/contracts and React. Navigation and messages come in through ports the routes and screens fill: no router, UI kit, toast, Expo module or mock here.",
                },
              ],
            },
          ],
        },
      },
      // The layers of a bounded context of the API depend inward only: presentation and infrastructure on the
      // application, the application on the domain, and the domain on nothing.
      {
        files: ["apps/api/src/contexts/*/domain/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "^[^.]",
                  message:
                    "The domain is plain TypeScript: no framework, RxJS, Zod, contracts or Node. Pass in what it needs, such as the time.",
                },
                {
                  regex: "^\\.\\./",
                  message: "The domain imports only its own files, never the application, adapters, controllers or platform.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["apps/api/src/contexts/*/application/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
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
              ],
            },
          ],
        },
      },
      {
        files: ["apps/api/src/contexts/*/infrastructure/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "(^|/)presentation(/|$)",
                  message: "An adapter implements a port of the application. It does not know the controllers.",
                },
              ],
            },
          ],
        },
      },
      // The controllers reach storage, the log and the stream only through the application. The module beside
      // presentation/ is the composition root, so it alone binds adapters and stays outside this block.
      {
        files: ["apps/api/src/contexts/*/presentation/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "(^|/)infrastructure(/|$)",
                  message:
                    "A controller sends a command or a query, and injects a port of the application for anything else. Only the module binds an adapter.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["**/test/**", "**/*.test.ts", "**/*.test.tsx"],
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
