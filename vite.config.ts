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
