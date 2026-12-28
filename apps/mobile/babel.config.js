// Expo's preset, as Metro compiles the app. Jest runs CommonJS without VM modules, so under test `import()` becomes
// `require`; Metro keeps it and splits the lazy modules itself.

/** @type {import("@babel/core").ConfigFunction} */
module.exports = function babelConfig(api) {
  const isTest = api.env("test");
  return { presets: ["babel-preset-expo"], plugins: isTest ? ["@babel/plugin-transform-dynamic-import"] : [] };
};
