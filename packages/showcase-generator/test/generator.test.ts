import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import {
  catalogGaps,
  clipType,
  defaultFitsType,
  nativeInheritedFrom,
  orderEntries,
  textDefaultsOf,
  webInheritedFrom,
  type ApiEntry,
} from "../src/api.ts";
import { highlightSource, loadHighlighter, rolePositionOf } from "../src/code.ts";
import { readComponent } from "../src/features.ts";
import { runShowcaseGenerator, type ShowcaseCatalogComponent, type ShowcaseLayout } from "../src/index.ts";
import { faqOf, parseDocs, parseOverview, sectionsOf } from "../src/markdown.ts";
import { uniqueAnchors } from "../src/naming.ts";

const OVERVIEW = `## When to use

- To act
  at once
## When not to use

- To navigate
## Notes

- One note
## Anatomy

A button.
## Frequently asked questions

### Why?

Because.
`;

const DOCS = `## Usage

\`\`\`showcase-example
c-button-1
\`\`\`

## API

\`\`\`showcase-api
\`\`\`
`;

const BUTTON = `import * as React from "react";
import { cva } from "class-variance-authority";
import type { Other } from "other";
import type { HTMLish } from "react";
import type { ViewProps } from "react-native";

export const buttonVariants = cva("x", { variants: {}, defaultVariants: { size: "md" } });

export interface ButtonProps {
  /** The name. */
  readonly label: string;
  readonly size?: "sm" | "md";
  readonly loud?: boolean;
  readonly delay?: number;
}

/** A button. */
export function Button({ label, loud = false, ...props }: ButtonProps): string {
  return label + String(loud) + String(props.delay ?? 30) + String(props.size);
}

export function useButton(): number {
  return 1;
}

export function buttonLabel(name: string): string {
  return name;
}

export const LIMIT = 3;
export const MAX_SIZE = 3;
export type alias = string;
export { helper } from "../lib/helper";
export const styles = cva("y");
export function Panel(props: ViewProps & HTMLish & Other): string {
  return String(props.testID);
}
export function Empty(): null {
  return null;
}
`;

let root = "";

function write(file: string, content: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

const side = (name: string): { readonly text: string; readonly file: string; readonly export: string } => ({
  text: "Do it.",
  file: "button-1",
  export: name,
});

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "generator-test-"));
  write("kit/components/button.tsx", BUTTON);
  write("kit/lib/helper.ts", "export function helper(): number {\n  return 1;\n}\n");
  write("node_modules/react-native/index.d.ts", "export interface ViewProps {\n  testID?: string;\n}\n");
  write("node_modules/@types/react/index.d.ts", "export interface HTMLish {\n  title?: string;\n}\n");
  write("node_modules/other/index.d.ts", "export interface Other {\n  hidden?: string;\n}\n");
  write("kit/tsconfig.json", JSON.stringify({ compilerOptions: { jsx: "react-jsx", strict: true }, include: ["components"] }));
  write("examples/button/button-1.tsx", 'export function Button1Example(): string {\n  return "a";\n}\n');
  write(
    "examples/button/features.json",
    JSON.stringify([
      { id: "c-button-1", label: "Default", description: "The default.", file: "button-1", export: "Button1Example" },
    ]),
  );
  write(
    "examples/button/guidelines.json",
    JSON.stringify(["One", "Two"].map((title) => ({ title, do: side("Button1Example"), dont: side("Button1Example") }))),
  );
  write("examples/button/snippets.json", JSON.stringify([{ id: "q", language: "sql", code: "select 1;" }]));
  write("examples/button/overview.md", OVERVIEW);
  write("examples/button/docs.md", DOCS);
  write("examples/bare/bare-1.tsx", "export const a = 1;\n");
  write(
    "examples/bare/features.json",
    JSON.stringify([{ id: "c-bare-1", label: "Default", description: "Bare.", file: "bare-1", export: "Bare1Example" }]),
  );
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function layout(): ShowcaseLayout {
  return {
    appRoot: root,
    examplesDir: "examples",
    generatedDir: "generated",
    kitDir: "kit",
    kitAlias: "@kit/",
    tsconfig: "kit/tsconfig.json",
    name: "test showcase",
    highlight: true,
    inheritedFrom: nativeInheritedFrom,
    anchorOf: (label) => label.toLowerCase(),
    fences: { api: "showcase-api", example: "showcase-example" },
    formatterConfig: fileURLToPath(new URL("../../../vite.config.ts", import.meta.url)),
  };
}

const CATALOG: readonly ShowcaseCatalogComponent[] = [{ slug: "button", name: "Button", modules: ["button"] }];

describe("the showcase generator", () => {
  it("writes every module, then finds them current, stale or left over", async () => {
    expect((await runShowcaseGenerator(layout(), CATALOG, true)).code).toBe(1);
    const written = await runShowcaseGenerator(layout(), CATALOG, false);
    expect(written.code).toBe(0);
    const api = readFileSync(path.join(root, "generated/api/button.ts"), "utf8");
    expect(api).toContain('"A button."');
    expect(api).toContain('"React Native props"');
    expect(api).toContain('"React props"');
    expect(api).toContain("defaultValue: '\"md\"'");
    expect(api).toContain('defaultValue: "false"');
    expect(api).toContain('defaultValue: "30"');
    expect(readFileSync(path.join(root, "generated/content/button.ts"), "utf8")).toContain("Because.");
    expect(readFileSync(path.join(root, "generated/snippets/button.ts"), "utf8")).toContain("select 1;");

    expect((await runShowcaseGenerator(layout(), CATALOG, true)).code).toBe(0);

    write("generated/extra.ts", "");
    write("generated/feature-index.ts", "");
    const stale = await runShowcaseGenerator(layout(), CATALOG, true);
    expect(stale.code).toBe(1);
    expect(stale.message).toContain("extra.ts, feature-index.ts");
  });

  it("writes no coloured code for an app that highlights at run time", async () => {
    const written = await runShowcaseGenerator({ ...layout(), highlight: false }, CATALOG, false);

    expect(written.message).toContain("test showcase");
    expect(existsSync(path.join(root, "generated/components/button.tsx"))).toBe(true);
    expect(existsSync(path.join(root, "generated/code"))).toBe(false);
    expect(existsSync(path.join(root, "generated/snippets"))).toBe(false);
  });

  it("names where a web prop is inherited from", () => {
    expect(webInheritedFrom("/x/node_modules/@base-ui/react/esm/button/Button.d.ts")).toBe("Base UI button props");
    expect(webInheritedFrom("/x/node_modules/@base-ui/react/internals/types.d.ts")).toBe("HTML attributes");
    expect(webInheritedFrom("/x/node_modules/@types/react/index.d.ts")).toBe("HTML attributes");
    expect(webInheritedFrom("/x/node_modules/other/index.d.ts")).toBeNull();
  });

  it("fails on a catalog module that has no file", async () => {
    await expect(runShowcaseGenerator(layout(), [{ slug: "button", name: "Button", modules: ["nope"] }], false)).rejects.toThrow(
      "nope",
    );
  });

  it("names the kit components the catalog misses and the modules with no file", () => {
    write("kit/components/other.tsx", "export const x = 1;\n");

    expect(catalogGaps(layout(), [{ slug: "a", name: "A", modules: ["lib/gone"] }], ["button"])).toEqual([
      'catalog module "lib/gone" has no kit file',
      'kit component "other" is in no catalog entry',
    ]);
  });

  it("refuses a manifest that is malformed or names a missing example", () => {
    write("examples/bare/features.json", "[]");
    expect(() => readComponent(layout(), "bare")).toThrow("features.json");
    write(
      "examples/bare/features.json",
      JSON.stringify([{ id: "c-bare-1", label: "Default", description: "Bare.", file: "gone", export: "Gone" }]),
    );
    expect(() => readComponent(layout(), "bare")).toThrow("gone.tsx");
  });
});

describe("split pages", () => {
  const feature = (id: string, group?: string): Readonly<Record<string, string | undefined>> => ({
    id,
    label: id,
    description: "A feature.",
    file: "button-1",
    export: "Button1Example",
    group,
  });

  it("gives each group a part, once, and writes the parts into the index and the page's module", async () => {
    write(
      "examples/button/features.json",
      JSON.stringify([feature("c-button-1", "Basics"), feature("c-button-2", "Basics"), feature("c-button-3", "More")]),
    );
    write("examples/button/docs.md", DOCS);

    const component = readComponent(layout(), "button");
    expect(component.parts).toEqual([
      { id: "basics", label: "Basics" },
      { id: "more", label: "More" },
    ]);
    expect(component.features.map(({ part }) => part)).toEqual(["basics", "basics", "more"]);

    await runShowcaseGenerator(layout(), CATALOG, false);
    const index = readFileSync(path.join(root, "generated/feature-index.ts"), "utf8");
    expect(index).toContain("SHOWCASE_FEATURE_PARTS");
    expect(index).toContain('part: "more"');
    expect(readFileSync(path.join(root, "generated/components/button.tsx"), "utf8")).toContain('part: "basics"');
  });

  it("writes no parts for pages that are not split", async () => {
    await runShowcaseGenerator(layout(), CATALOG, false);

    expect(readFileSync(path.join(root, "generated/feature-index.ts"), "utf8")).not.toContain("part");
  });

  it("refuses a page where only some features name a group, and a group that would take the docs route", () => {
    write("examples/button/features.json", JSON.stringify([feature("c-button-1", "Basics"), feature("c-button-2")]));
    expect(() => readComponent(layout(), "button")).toThrow("either every feature names its group or none does");

    write("examples/button/features.json", JSON.stringify([feature("c-button-1", "Docs")]));
    expect(() => readComponent(layout(), "button")).toThrow("docs page's route");
  });
});

describe("the reference's rules", () => {
  it("reads defaults and drops one the type cannot hold", () => {
    expect(textDefaultsOf('props.open ?? false; defaultVariants: { size: "md" }').get("size")).toBe('"md"');
    expect(textDefaultsOf("x").size).toBe(0);
    expect(defaultFitsType("string", "false")).toBe(false);
    expect(defaultFitsType("boolean", "true")).toBe(true);
    expect(defaultFitsType("string | null", "null")).toBe(true);
    expect(defaultFitsType('"sm" | "md"', '"md"')).toBe(true);
    expect(defaultFitsType("number", "30")).toBe(true);
    expect(defaultFitsType("string", "30")).toBe(false);
    expect(defaultFitsType("string", "LIMIT")).toBe(true);
    expect(defaultFitsType("Size", "1")).toBe(true);
  });

  it("cuts a long type and orders entries, each name once", () => {
    expect(clipType("a".repeat(300))).toHaveLength(240);
    const entry = (name: string, kind: ApiEntry["kind"]): ApiEntry => ({
      name,
      kind,
      module: "m",
      description: "",
      props: [],
      inherits: [],
      signature: null,
    });
    const ordered = orderEntries("B", [
      entry("f", "function"),
      entry("A", "component"),
      entry("B", "component"),
      entry("f", "function"),
    ]);
    expect(ordered.map(({ name }) => name)).toEqual(["B", "A", "f"]);
  });
});

describe("colouring", () => {
  it("merges neighbours of one role and refuses what it cannot name", async () => {
    const highlighter = await loadHighlighter();

    expect(highlightSource(highlighter, "const a = 1;\n", "f")).toContain("1const");
    // `=` and `=>` have colours of their own, both read as keywords, so neighbours merge.
    expect(highlightSource(highlighter, "x=new Set();", "f")).toContain("1=new");
    expect(() => highlightSource(highlighter, "\u001f", "f")).toThrow("U+001F");
    expect(() => rolePositionOf("#000000", "f")).toThrow("no code role");
    expect(() => rolePositionOf(undefined, "f")).toThrow("no code role");
    highlighter.dispose();
  });
});

describe("the written content", () => {
  it("parses an overview, joining a continued item", () => {
    const overview = parseOverview(OVERVIEW, "o.md");

    expect(overview.whenToUse).toEqual(["To act at once"]);
    expect(overview.faq).toEqual([{ question: "Why?", answer: "Because." }]);
    expect(parseOverview(OVERVIEW.replace("## Notes\n\n- One note\n", ""), "o.md").notes).toEqual([]);
  });

  it.each([
    ["text before the first heading", "\nintro\n## When to use"],
    ["a missing section", "## When to use\n\n- a"],
    ["prose in a list", OVERVIEW.replace("- To navigate", "To navigate")],
    ["an empty list", OVERVIEW.replace("- To navigate", "")],
    ["a FAQ that does not start with a question", OVERVIEW.replace("### Why?", "Why?")],
    ["a question with no answer", OVERVIEW.replace("Because.", "")],
    ["an empty FAQ", OVERVIEW.replace("### Why?\n\nBecause.", "")],
    ["no overview section", OVERVIEW.replace("## Anatomy\n\nA button.\n", "")],
  ])("refuses %s", (_name, markdown) => {
    expect(() => parseOverview(markdown, "o.md")).toThrow("o.md");
  });

  it("keeps a heading inside a fence as code, and checks a docs page's blocks", () => {
    expect(sectionsOf("## A\n\n````md\n```\n## B\n````\n", "f")).toHaveLength(1);
    expect(() => faqOf({ title: "t", lines: [] }, "f")).toThrow("answer");
    expect(() => parseDocs("## A\n", "d.md", [], layout().fences, () => 1)).toThrow("exactly one");
    expect(() => parseDocs(DOCS, "d.md", [], layout().fences, () => 1)).toThrow("c-button-1");
  });

  it("numbers repeated anchors", () => {
    expect(uniqueAnchors(["a", "a"], (label) => label)).toEqual(["a", "a-2"]);
  });
});
