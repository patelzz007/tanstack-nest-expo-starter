// jest-expo for the React Native UI kit, the same runner and preset as apps/mobile: React Native's transforms and
// native-module mocks are built for Jest, not Vitest. `pnpm coverage` at the root runs this with `--coverage`, and
// packages/quality-gates holds the report to the same baseline as the Vitest one.

const { transformIgnorePatterns: EXPO_TRANSFORM_IGNORE_PATTERNS } = require("jest-expo/jest-preset");

/** Packages published as ES modules only. Metro bundles them as they are; Jest runs CommonJS, so Babel compiles them. */
const ES_MODULE_ONLY_PACKAGES = [
  "intl-messageformat",
  "@formatjs",
  "@tanstack/react-table",
  "@tanstack/table-core",
  "@tanstack/react-store",
  "@tanstack/store",
  "pele",
];

/** jest-expo's first pattern: skip node_modules except an allow-list, `(?!(a|b|…))`. */
const ALLOW_LIST_START = "/node_modules/(?!(";

function withEsModuleOnlyPackages(patterns) {
  const [allowList, ...rest] = patterns;
  if (allowList === undefined || !allowList.startsWith(ALLOW_LIST_START)) {
    throw new Error(`jest-expo's transformIgnorePatterns changed shape (${String(allowList)}): update jest.config.js`);
  }
  return [`${ALLOW_LIST_START}${ES_MODULE_ONLY_PACKAGES.join("|")}|${allowList.slice(ALLOW_LIST_START.length)}`, ...rest];
}

/** @type {import("jest").Config} */
module.exports = {
  preset: "jest-expo",
  resolver: "<rootDir>/jest.resolver.cjs",
  transformIgnorePatterns: withEsModuleOnlyPackages(EXPO_TRANSFORM_IGNORE_PATTERNS),
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  moduleNameMapper: {
    // Uniwind compiles CSS in Metro; tests render without styles.
    "\\.css$": "<rootDir>/test/style-mock.cjs",
  },
  testMatch: ["<rootDir>/src/**/__tests__/**/*.test.{ts,tsx}"],
  testTimeout: 20000,
  clearMocks: true,
  restoreMocks: true,
  // Every source file counts, loaded by a test or not.
  collectCoverageFrom: ["src/**/*.{ts,tsx}", "!src/**/__tests__/**", "!src/**/*.d.ts"],
  coverageReporters: ["text-summary", "json-summary"],
  coverageThreshold: { global: { lines: 100, statements: 100, functions: 100, branches: 100 } },
};
