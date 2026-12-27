// Jest's resolver for this package: Reanimated and Worklets run their JavaScript builds (jest/native-runtime-resolver.cjs),
// and Lucide's ES-module React Native build is swapped for the same release's CommonJS build.

const { createNativeRuntimeOptions } = require("./jest/native-runtime-resolver.cjs");

const nativeRuntimeOptions = createNativeRuntimeOptions(__dirname);

/** Packages whose React Native build is ES modules only; tests load their CommonJS build. */
const COMMONJS_UNDER_TEST_PACKAGES = ["lucide-react-native"];

/** The export conditions that select an ES module build. */
const ES_MODULE_CONDITIONS = new Set(["react-native", "import", "browser"]);

function isCommonJsUnderTest(request) {
  return COMMONJS_UNDER_TEST_PACKAGES.some((name) => request === name || request.startsWith(`${name}/`));
}

module.exports = (request, jestOptions) => {
  const options = nativeRuntimeOptions(request, jestOptions);
  if (!isCommonJsUnderTest(request)) return options.defaultResolver(request, options);

  const conditions = (options.conditions ?? []).filter((condition) => !ES_MODULE_CONDITIONS.has(condition));
  return options.defaultResolver(request, { ...options, conditions: ["require", ...conditions] });
};
