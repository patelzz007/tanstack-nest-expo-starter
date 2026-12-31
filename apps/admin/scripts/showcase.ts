// `node scripts/showcase.ts [--check]`: writes the showcase's generated modules (src/features/showcase/generated), or
// fails when the committed ones are out of date. The app owns its layout and catalog and hands them to the generator.

import { fileURLToPath } from "node:url";

import { catalogGaps, runShowcaseGenerator, webInheritedFrom, type ShowcaseLayout } from "@repo/showcase-generator";

import { NOT_SHOWN_MODULES, SHOWCASE_CATALOG_ORDER } from "../src/features/showcase/showcase-catalog.ts";
import { anchorOf } from "../src/features/showcase/utils/showcase-anchor.ts";
import { API_FENCE, EXAMPLE_FENCE } from "../src/features/showcase/utils/showcase-fences.ts";

const LAYOUT: ShowcaseLayout = {
  name: "admin showcase",
  // The browser highlights: the code block ships with its own highlighter.
  highlight: false,
  inheritedFrom: webInheritedFrom,
  appRoot: fileURLToPath(new URL("..", import.meta.url)),
  examplesDir: "src/features/showcase/examples",
  generatedDir: "src/features/showcase/generated",
  kitDir: "../../packages/ui/src",
  kitAlias: "@repo/ui/",
  tsconfig: "../../packages/ui/tsconfig.json",
  anchorOf,
  fences: { api: API_FENCE, example: EXAMPLE_FENCE },
  formatterConfig: fileURLToPath(new URL("../../../vite.config.ts", import.meta.url)),
};

const catalog = SHOWCASE_CATALOG_ORDER.map(({ entry }) => entry);
const gaps = catalogGaps(
  LAYOUT,
  catalog,
  NOT_SHOWN_MODULES.map(({ module }): string => module),
);
const result =
  gaps.length > 0
    ? { code: 1, message: `The showcase catalog is incomplete:\n${gaps.join("\n")}` }
    : await runShowcaseGenerator(LAYOUT, catalog, process.argv.includes("--check"));
process.stdout.write(`${result.message}\n`);
process.exitCode = result.code;
