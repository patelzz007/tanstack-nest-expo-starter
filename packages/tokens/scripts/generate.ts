// Writes every generated file into packages/tokens/generated/, then copies the icons and launch assets to the apps
// that serve them. The output is deterministic, so running it twice changes nothing; commit what it writes. Exits
// non-zero (the generator throws) on any invalid token.

import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { GENERATED_COPIES } from "../src/generator/copies.ts";
import { generateTokenStylesheets } from "../src/generator/generate.ts";
import { TOKEN_SOURCE } from "../src/source.ts";

const GENERATED_DIRECTORY = new URL("../generated/", import.meta.url);
const REPOSITORY_ROOT = new URL("../../../", import.meta.url);

mkdirSync(GENERATED_DIRECTORY, { recursive: true });
for (const { fileName, contents } of generateTokenStylesheets(TOKEN_SOURCE)) {
  const target = new URL(fileName, GENERATED_DIRECTORY);
  writeFileSync(target, contents, "utf8");
  process.stdout.write(`wrote ${fileURLToPath(target)}\n`);
}
for (const { fileName, copy } of GENERATED_COPIES) {
  const target = new URL(copy, REPOSITORY_ROOT);
  copyFileSync(new URL(fileName, GENERATED_DIRECTORY), target);
  process.stdout.write(`copied ${fileName} to ${fileURLToPath(target)}\n`);
}
