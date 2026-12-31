// The public entry of the showcase: the screens its routes render, what their loaders read, and what the app's page list
// (lib/pages.ts) names. Examples, generated modules and components stay inside the feature.
export { SHOWCASE_FEATURE_INDEX, SHOWCASE_FEATURE_PARTS } from "./generated/feature-index";
export { familyNames, getExamples } from "./plain-examples";
export type { ApiEntry } from "./showcase-api";
export { SHOWCASE_CATALOG_ORDER, showcaseItemBySlug, showcaseTitleOf, type ShowcaseCatalogItem } from "./showcase-catalog";
export { ShowcaseComponentScreen, showcasePartOf } from "./showcase-component-screen";
export type { ShowcaseDocs, ShowcaseOverview } from "./showcase-content";
export { loadShowcaseApi, loadShowcaseContent } from "./showcase-docs-data";
export { ShowcaseDocsScreen } from "./showcase-docs-screen";
export { ShowcaseFamilyScreen } from "./showcase-family-screen";
export type { ShowcaseFeatureSummary, ShowcasePart } from "./showcase-feature";
export { ShowcaseIndexScreen } from "./showcase-index-screen";
