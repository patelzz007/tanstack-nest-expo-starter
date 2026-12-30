import { AuthProviderSchema } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { AUTH_PROVIDERS, CURRENT_COLOR } from "../src/index";

const HEX_COLOUR = /^#[0-9A-F]{6}$/u;
const VIEW_BOX = /^0 0 \d+ \d+$/u;

describe("AUTH_PROVIDERS", () => {
  it("lists every provider once, in the order of the contract, each with its name", () => {
    expect(AUTH_PROVIDERS.map(({ id, label }) => [id, label])).toEqual([
      ["google", "Google"],
      ["apple", "Apple"],
      ["microsoft", "Microsoft"],
      ["github", "GitHub"],
      ["facebook", "Facebook"],
      ["x", "X"],
    ]);
    expect(AUTH_PROVIDERS.map(({ id }) => id)).toEqual(AuthProviderSchema.options);
  });

  it("keeps the brand colours of Google, Microsoft and Facebook", () => {
    const fills = new Map(AUTH_PROVIDERS.map(({ id, glyph }) => [id, glyph.paths.map(({ fill }) => fill)]));

    expect(fills.get("google")).toEqual(["#EA4335", "#4285F4", "#FBBC05", "#34A853"]);
    expect(fills.get("microsoft")).toEqual(["#F25022", "#7FBA00", "#00A4EF", "#FFB900"]);
    expect(fills.get("facebook")).toEqual(["#1877F2"]);
  });

  it("draws Apple, GitHub and X in the text colour, so they turn white in dark themes", () => {
    for (const { id, glyph } of AUTH_PROVIDERS.filter((provider) => ["apple", "github", "x"].includes(provider.id))) {
      expect(
        glyph.paths.map(({ fill }) => fill),
        id,
      ).toEqual([CURRENT_COLOR]);
    }
  });

  it("gives every glyph a view box and path data, and every fill a colour", () => {
    for (const { glyph } of AUTH_PROVIDERS) {
      expect(glyph.viewBox).toMatch(VIEW_BOX);
      expect(new Set(glyph.paths.map(({ d }) => d)).size).toBe(glyph.paths.length);
      for (const { d, fill } of glyph.paths) {
        expect(d).toMatch(/^M[\d.\s,\-A-Za-z]+$/u);
        expect(fill === CURRENT_COLOR || HEX_COLOUR.test(fill)).toBe(true);
      }
    }
  });
});
