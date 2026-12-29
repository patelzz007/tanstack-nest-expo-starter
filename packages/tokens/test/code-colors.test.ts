import { describe, expect, it } from "vite-plus/test";

import { MOBILE_COMPONENT_COLORS } from "../src/mobile-theme.ts";
import { MobileThemeNameSchema } from "../src/schema.ts";

describe("mobile code block colours", () => {
  it("are the light theme's in every theme: a code block is One Dark Pro in light mode too", () => {
    const codeOf = (theme: keyof typeof MOBILE_COMPONENT_COLORS): [string, string][] =>
      Object.entries(MOBILE_COMPONENT_COLORS[theme])
        .filter(([name]) => name.startsWith("code-"))
        .map(([name, value]) => [name, JSON.stringify(value)]);

    for (const theme of MobileThemeNameSchema.options) {
      expect(codeOf(theme)).toStrictEqual(codeOf("light"));
    }
    expect(codeOf("light")).toHaveLength(12);
  });
});
