// Every generated module, rendered in one pass and formatted the way the repository formats committed files, so that a
// check can say whether the committed files are current.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

import { extractComponentApis } from "./api.ts";
import { loadHighlighter, readSnippets } from "./code.ts";
import { componentSlugs, readComponent, type ComponentFeatures } from "./features.ts";
import type { ShowcaseCatalogComponent, ShowcaseLayout } from "./layout.ts";
import { parseDocs, parseOverview } from "./markdown.ts";
import * as modules from "./modules.ts";

/** Generated files by their path inside the generated folder (`components/button.tsx`). */
export type GeneratedFiles = ReadonlyMap<string, string>;

/** A component's overview and docs, or `null` while it has neither file. */
export function readContent(layout: ShowcaseLayout, component: ComponentFeatures): object | null {
  const folder = path.join(layout.appRoot, layout.examplesDir, component.slug);
  const overviewFile = path.join(folder, "overview.md");
  const docsFile = path.join(folder, "docs.md");
  if (!existsSync(overviewFile) && !existsSync(docsFile)) return null;
  return {
    overview: parseOverview(readFileSync(overviewFile, "utf8"), overviewFile),
    docs: parseDocs(readFileSync(docsFile, "utf8"), docsFile, component.features, layout.fences, (feature) => ({
      id: feature.id,
      label: feature.label,
      anchor: feature.anchor,
      file: feature.file,
      source: feature.source,
    })),
  };
}

/** Every generated module of the showcase, unformatted. */
export async function renderShowcaseFiles(
  layout: ShowcaseLayout,
  catalog: readonly ShowcaseCatalogComponent[],
): Promise<GeneratedFiles> {
  const components = componentSlugs(layout).map((slug): ComponentFeatures => readComponent(layout, slug));
  const slugs = components.map(({ slug }): string => slug);
  const files = new Map<string, string>([
    ["feature-index.ts", modules.featureIndexModule(components)],
    ["feature-sets.ts", modules.featureSetsModule(slugs)],
  ]);
  if (layout.highlight) files.set("code/index.ts", modules.codeIndexModule(slugs));
  const highlighter = layout.highlight ? await loadHighlighter() : null;
  const written: string[] = [];
  try {
    for (const component of components) {
      const { slug } = component;
      files.set(`components/${slug}.tsx`, modules.componentModule(component));
      if (highlighter !== null) {
        files.set(`code/${slug}.ts`, modules.codeModule(highlighter, component));
        const snippets = readSnippets(path.join(layout.appRoot, layout.examplesDir, slug));
        if (snippets.length > 0) files.set(`snippets/${slug}.ts`, modules.snippetModule(highlighter, slug, snippets));
      }
      const content = readContent(layout, component);
      if (content !== null) {
        files.set(`content/${slug}.ts`, modules.contentModule(content));
        written.push(slug);
      }
    }
  } finally {
    highlighter?.dispose();
  }
  files.set("content/index.ts", modules.contentIndexModule(written));
  const shown = new Set(slugs);
  const apis = extractComponentApis(
    layout,
    catalog.filter((component): boolean => shown.has(component.slug)),
  );
  for (const api of apis) files.set(`api/${api.slug}.ts`, modules.apiModule(api));
  files.set("api/index.ts", modules.apiIndexModule(apis.map(({ slug }): string => slug)));
  return files;
}

/** `files` as `vp fmt` formats them, in one run in a scratch folder. */
export function formatFiles(layout: ShowcaseLayout, files: GeneratedFiles): GeneratedFiles {
  const vp = path.join(path.dirname(createRequire(layout.formatterConfig).resolve("vite-plus/package.json")), "bin", "vp");
  const scratch = mkdtempSync(path.join(tmpdir(), "showcase-"));
  try {
    // `vp` runs only inside a package, and a folder with a manifest is one.
    writeFileSync(path.join(scratch, "package.json"), '{ "name": "scratch", "private": true }');
    for (const [file, source] of files) {
      mkdirSync(path.dirname(path.join(scratch, file)), { recursive: true });
      writeFileSync(path.join(scratch, file), source);
    }
    execFileSync(process.execPath, [vp, "fmt", "-c", layout.formatterConfig, "."], { cwd: scratch, encoding: "utf8" });
    return new Map([...files.keys()].map((file): [string, string] => [file, readFileSync(path.join(scratch, file), "utf8")]));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** Every file under `dir`, by its path inside it. */
function filesUnder(dir: string, prefix = ""): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry): string[] =>
    entry.isDirectory() ? filesUnder(path.join(dir, entry.name), `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`],
  );
}

/** Which committed files differ from `expected`: changed, missing or left over. */
export function staleFiles(layout: ShowcaseLayout, expected: GeneratedFiles): string[] {
  const dir = path.join(layout.appRoot, layout.generatedDir);
  const changed = [...expected].filter(
    ([file, source]): boolean => !existsSync(path.join(dir, file)) || readFileSync(path.join(dir, file), "utf8") !== source,
  );
  const leftOver = filesUnder(dir).filter((file): boolean => !expected.has(file));
  return [...changed.map(([file]): string => file), ...leftOver].toSorted();
}

/** Replaces the generated folder with `files`. */
export function writeFiles(layout: ShowcaseLayout, files: GeneratedFiles): void {
  const dir = path.join(layout.appRoot, layout.generatedDir);
  rmSync(dir, { recursive: true, force: true });
  for (const [file, source] of files) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), source);
  }
}

/** Writes (or, with `check`, compares) the generated modules; the lines to print and the exit code. */
export async function runShowcaseGenerator(
  layout: ShowcaseLayout,
  catalog: readonly ShowcaseCatalogComponent[],
  check: boolean,
): Promise<{ readonly code: number; readonly message: string }> {
  const files = formatFiles(layout, await renderShowcaseFiles(layout, catalog));
  if (!check) {
    writeFiles(layout, files);
    return { code: 0, message: `${layout.name}: ${String(files.size)} generated modules` };
  }
  const stale = staleFiles(layout, files);
  return stale.length === 0
    ? { code: 0, message: `${layout.name}: generated modules are current` }
    : { code: 1, message: `The showcase's generated modules are out of date: ${stale.join(", ")}` };
}
