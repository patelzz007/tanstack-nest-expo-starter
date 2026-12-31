// jest-expo for the app, set up as packages/ui-native is: React Native's sources cannot run under the repository's
// Vitest. `pnpm coverage` at the root runs this with `--coverage`, and packages/quality-gates holds the report to the
// same baseline as the Vitest one.

const kit = require("../../packages/ui-native/jest.config.js");

/** The kit's patterns, plus the ES-module-only packages only the app uses. */
const [allowList, ...otherPatterns] = kit.transformIgnorePatterns;

/** @type {import("jest").Config} */
module.exports = {
  preset: "jest-expo",
  // Reanimated and Worklets run their JavaScript builds, and Lucide its CommonJS one.
  resolver: "<rootDir>/../../packages/ui-native/jest.resolver.js",
  transformIgnorePatterns: [allowList.replace("(?!(", "(?!(marked|eventsource-parser|"), ...otherPatterns],
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  moduleNameMapper: {
    // Uniwind compiles CSS in Metro; tests render without styles.
    "\\.css$": "<rootDir>/test/style-mock.js",
    // One copy of each, as metro.config.js and Expo arrange it: the shared packages have the web's copies beside them.
    "^react$": "<rootDir>/node_modules/react",
    "^react/(.*)$": "<rootDir>/node_modules/react/$1",
    "^@tanstack/react-query$": "<rootDir>/node_modules/@tanstack/react-query",
  },
  testMatch: ["<rootDir>/src/**/__tests__/**/*.test.{ts,tsx}"],
  testTimeout: 120000,
  // jest-expo runs one worker when Turborepo starts it, which leaves this large suite in one process for many minutes.
  maxWorkers: "50%",
  clearMocks: true,
  restoreMocks: true,
  // Every source file counts, loaded by a test or not.
  collectCoverageFrom: ["src/**/*.{ts,tsx}", "!src/**/__tests__/**", "!src/**/*.d.ts"],
  coverageReporters: ["text-summary", "json-summary"],
};
