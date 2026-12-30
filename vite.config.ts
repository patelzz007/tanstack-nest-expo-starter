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
          "packages/{contracts,database,quality-gates,query,seo,tokens,ui-kit-logic,ui-native,upstream-sync}/**",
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
      {
        files: ["apps/{web,admin,mobile}/src/features/todos/application/**"],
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
                  regex: "^\\.\\./[^.]",
                  message: "The application layer does not import the feature's screens or its address: they call it.",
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
