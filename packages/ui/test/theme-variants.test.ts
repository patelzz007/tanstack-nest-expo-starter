// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { DARK_THEME_NAMES } from "@repo/tokens";

const readStyle = (file: string): string => readFileSync(join(import.meta.dirname, "..", "src", "styles", file), "utf8");
const THEME = readStyle("theme.css");
const BASE = readStyle("base.css");
const COMPONENTS = readStyle("components.css");

describe("theme variants", () => {
  it("applies every `dark:` utility under each dark theme class", () => {
    const selectors = DARK_THEME_NAMES.map((name) => `.${name} *`).join(", ");
    expect(THEME).toContain(`@custom-variant dark (&:is(${selectors}));`);
  });

  it("gives the browser's own surfaces a dark color-scheme under each dark theme, light otherwise", () => {
    expect(THEME).toMatch(/:root \{\s*color-scheme: light;\s*\}/u);
    expect(THEME).toContain(`${DARK_THEME_NAMES.map((name) => `.${name}`).join(",\n")} {\n  color-scheme: dark;\n}`);
  });

  it("keeps the scrollbar rules in the base layer, so `no-scrollbar` still wins", () => {
    expect(BASE).toMatch(/@layer base \{\s*:root \{\s*--scrollbar-size/u);
  });

  it("gives the primary button its coloured glow under Nord only", () => {
    expect(COMPONENTS).toMatch(/:root \{\s*--primary-glow-mix: 0%;\s*\}/u);
    expect(COMPONENTS).toMatch(/\.nord \{\s*--primary-glow-mix: 70%;\s*\}/u);
  });
});
