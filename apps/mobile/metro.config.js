const { join } = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const { withUniwindConfig } = require("uniwind/metro");

const config = getDefaultConfig(__dirname);

/**
 * Packages that keep a React context, so two copies of one cannot see each other. The shared packages have their own
 * copy for the web's React version. Expo does the same for `react` and the native modules, but not for these.
 */
const SINGLE_COPY_PACKAGES = ["@tanstack/react-query"];
/** Resolving as if this file asked finds the app's own copy. */
const APP_ORIGIN = join(__dirname, "package.json");

/** Whether a request is for one of the packages, or for a file in it. */
function isSingleCopy(moduleName) {
  return SINGLE_COPY_PACKAGES.some((name) => moduleName === name || moduleName.startsWith(`${name}/`));
}

config.resolver.resolveRequest = (context, moduleName, platform) =>
  context.resolveRequest(isSingleCopy(moduleName) ? { ...context, originModulePath: APP_ORIGIN } : context, moduleName, platform);

// Must stay the outermost wrapper.
module.exports = withUniwindConfig(config, {
  cssEntryFile: "./src/global.css",
  dtsFile: "./src/uniwind-types.d.ts",
  // The themes beyond light and dark: @repo/tokens/mobile.css declares an `@variant` for each.
  extraThemes: ["nord", "current-dark", "harbour", "mocha"],
});
