import { existsSync, readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vite-plus/test";

import { GENERATE_COMMAND } from "../src/generator/common.ts";
import { generateTokenStylesheets } from "../src/generator/generate.ts";
import { findStaleStylesheets, findUnexpectedGeneratedFiles } from "../src/generator/staleness.ts";
import { DARK_THEME, THEMES } from "../src/semantic.ts";
import { TOKEN_SOURCE } from "../src/source.ts";
import { paletteColor } from "../src/value.ts";

const GENERATED_DIRECTORY = new URL("../generated/", import.meta.url);

/** What the token source generates now, rendered once for the file (it draws the 1024 px launch icons). */
const GENERATED = generateTokenStylesheets(TOKEN_SOURCE);

function readCommitted(fileName: string): Uint8Array | undefined {
  const file = new URL(fileName, GENERATED_DIRECTORY);
  return existsSync(file) ? readFileSync(file) : undefined;
}

describe("the committed generated files", () => {
  it(`matches what the token source generates now (if this fails, run \`${GENERATE_COMMAND}\` and commit the result)`, () => {
    expect(findStaleStylesheets(GENERATED, readCommitted)).toStrictEqual([]);
  });

  it("holds no file the generator does not produce", () => {
    expect(findUnexpectedGeneratedFiles(GENERATED, readdirSync(GENERATED_DIRECTORY))).toStrictEqual([]);
  });
});

describe("findStaleStylesheets", () => {
  it("reports nothing when every committed file matches", () => {
    expect(findStaleStylesheets(GENERATED, readCommitted)).toStrictEqual([]);
  });

  it("reports a hand edit of a generated file, naming the command to fix it", () => {
    const handEdited = (fileName: string): Uint8Array | undefined => {
      const committed = readCommitted(fileName);
      return fileName === "web.css" && committed !== undefined
        ? new TextEncoder().encode(new TextDecoder().decode(committed).replace(/--card: [^;]+;/u, "--card: white;"))
        : committed;
    };

    // The edit must actually land, or this would pass for the wrong reason.
    expect(new TextDecoder().decode(handEdited("web.css"))).toContain("--card: white;");
    expect(findStaleStylesheets(GENERATED, handEdited)).toStrictEqual([
      `generated/web.css is out of date with packages/tokens/src (or was edited by hand). Run \`${GENERATE_COMMAND}\` and commit the result.`,
    ]);
  });

  it("reports every output a token change affects until it is regenerated", () => {
    const changed = generateTokenStylesheets({
      ...TOKEN_SOURCE,
      themes: { ...THEMES, dark: { ...DARK_THEME, "tone-green": paletteColor("ink", "800") } },
    });

    expect(findStaleStylesheets(changed, readCommitted).map((problem) => problem.split(" ").at(0))).toStrictEqual([
      "generated/web.css",
      "generated/mobile.css",
    ]);
  });

  it("reports a committed file that is missing", () => {
    expect(findStaleStylesheets(GENERATED, () => undefined)).toHaveLength(GENERATED.length);
  });
});

describe("findUnexpectedGeneratedFiles", () => {
  it("names a leftover file in generated/", () => {
    expect(findUnexpectedGeneratedFiles(GENERATED, ["web.css", "tokens-old.css"])).toStrictEqual([
      `generated/tokens-old.css is not produced by the generator. Delete it, or add it to the generator, then run \`${GENERATE_COMMAND}\`.`,
    ]);
  });
});
