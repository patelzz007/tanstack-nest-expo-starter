const { getDefaultConfig } = require("expo/metro-config");
const { withUniwindConfig } = require("uniwind/metro");

const config = getDefaultConfig(__dirname);

// Must stay the outermost wrapper.
module.exports = withUniwindConfig(config, {
  cssEntryFile: "./src/global.css",
  dtsFile: "./src/uniwind-types.d.ts",
  // The themes beyond light and dark: @repo/tokens/mobile.css declares an `@variant` for each.
  extraThemes: ["nord", "current-dark", "harbour", "mocha"],
});
