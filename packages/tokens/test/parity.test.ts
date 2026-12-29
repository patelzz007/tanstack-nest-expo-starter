import { describe, expect, it } from "vite-plus/test";

import { assertThemeParity, compareCodeUnits, findMissingThemeVariables, ThemeParityError } from "../src/generator/parity.ts";

describe("findMissingThemeVariables", () => {
  it("reports nothing when every theme defines the same variables", () => {
    expect(
      findMissingThemeVariables(
        new Map([
          ["light", ["card", "border"]],
          ["dark", ["border", "card"]],
        ]),
      ),
    ).toStrictEqual([]);
  });

  it("names every variable each theme is missing, sorted", () => {
    const themes = new Map([
      ["light", ["card", "ring", "border"]],
      ["dark", ["card", "scrim"]],
    ]);

    expect(findMissingThemeVariables(themes)).toStrictEqual([
      "dark is missing --border",
      "dark is missing --ring",
      "light is missing --scrim",
    ]);
  });
});

describe("compareCodeUnits", () => {
  it("orders by UTF-16 code units, the same on every machine and locale", () => {
    expect(compareCodeUnits("Zebra", "apple")).toBe(-1);
    expect(compareCodeUnits("apple", "Zebra")).toBe(1);
    expect(compareCodeUnits("card", "card")).toBe(0);
  });
});

describe("assertThemeParity", () => {
  it("throws a ThemeParityError naming the output and the missing variables", () => {
    const themes = new Map([
      ["light", ["card", "ring"]],
      ["dark", ["card"]],
    ]);

    expect(() => {
      assertThemeParity("mobile.css", themes);
    }).toThrow(ThemeParityError);
    expect(() => {
      assertThemeParity("mobile.css", themes);
    }).toThrow("mobile.css: every theme must define the same variables.\ndark is missing --ring");
  });

  it("passes when the themes match", () => {
    expect(() => {
      assertThemeParity("web.css", new Map([["light", ["card"]]]));
    }).not.toThrow();
  });
});
