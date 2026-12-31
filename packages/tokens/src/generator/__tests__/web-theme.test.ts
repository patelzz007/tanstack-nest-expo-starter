// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { DARK_THEME_NAMES } from "../../theme-names.ts";

const STYLES = join(import.meta.dirname, "../../../../ui/src/styles");
const THEME = readFileSync(join(STYLES, "theme.css"), "utf8");
const FONTS = readFileSync(join(STYLES, "fonts.css"), "utf8");
const TOKENS = readFileSync(join(import.meta.dirname, "../../../generated/web.css"), "utf8");

describe("the web theme", () => {
  it("applies every `dark:` utility under each dark theme class", () => {
    const selectors = DARK_THEME_NAMES.map((name): string => `.${name} *`).join(", ");

    expect(THEME).toContain(`@custom-variant dark (&:is(${selectors}));`);
  });

  it("gives the browser's own surfaces a dark color-scheme under each dark theme, light otherwise", () => {
    const selectors = DARK_THEME_NAMES.map((name): string => `.${name}`).join(",\n");

    expect(THEME).toMatch(/:root \{\s*color-scheme: light;\s*\}/u);
    expect(THEME).toContain(`${selectors} {\n  color-scheme: dark;\n}`);
  });

  it("bundles a typeface for every font variable the tokens and components read", () => {
    const named = Array.from(
      TOKENS.matchAll(/var\(--(?<name>font-(?:sans|heading))\)/gu),
      (match): string => match.groups?.name ?? "",
    );

    for (const name of new Set([...named, "font-mono", "font-code"])) {
      const family = new RegExp(`--${name}: "(?<family>[^"]+) Variable"`, "u").exec(FONTS)?.groups?.family ?? "";

      expect(FONTS, name).toContain(`@fontsource-variable/${family.toLowerCase().replaceAll(" ", "-")}/wght.css`);
    }
  });
});
