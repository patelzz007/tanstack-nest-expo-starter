import { describe, expect, it } from "vite-plus/test";

import { createGridIntrospection, type GridFeatureDescriptor, resolveGridFeatures } from "../../index";

const sorting: GridFeatureDescriptor = { id: "sorting", requires: [] };
const multiSort: GridFeatureDescriptor = { id: "multiSort", requires: ["sorting"] };
const sortMenu: GridFeatureDescriptor = { id: "sortMenu", requires: ["multiSort"] };
const paging: GridFeatureDescriptor = { id: "pagination", requires: [] };

describe("resolveGridFeatures", () => {
  it("keeps every feature whose dependencies are listed, in the order given", () => {
    expect(resolveGridFeatures([paging, sorting, multiSort])).toEqual({
      active: [paging, sorting, multiSort],
      disabled: [],
      warnings: [],
    });
  });

  it("registers nothing for an empty list", () => {
    expect(resolveGridFeatures([])).toEqual({ active: [], disabled: [], warnings: [] });
  });

  it("does not care where a dependency is listed", () => {
    expect(resolveGridFeatures([multiSort, sorting]).active).toEqual([multiSort, sorting]);
  });

  it("turns off a feature whose dependency is missing, warns, and turns off what needed it", () => {
    const resolved = resolveGridFeatures([paging, multiSort, sortMenu]);
    expect(resolved.active).toEqual([paging]);
    expect(resolved.disabled).toEqual([
      { id: "multiSort", reason: "missing-dependency", missing: ["sorting"] },
      { id: "sortMenu", reason: "missing-dependency", missing: ["multiSort"] },
    ]);
    expect(resolved.warnings).toEqual([
      {
        code: "feature-missing-dependency",
        subject: "multiSort",
        message: 'The "multiSort" feature needs "sorting", which is not in the list, so "multiSort" is off.',
      },
      {
        code: "feature-missing-dependency",
        subject: "sortMenu",
        message: 'The "sortMenu" feature needs "multiSort", which is not in the list, so "sortMenu" is off.',
      },
    ]);
  });

  it("keeps the first of a repeated feature and warns about the rest", () => {
    const resolved = resolveGridFeatures([sorting, paging, sorting]);
    expect(resolved.active).toEqual([sorting, paging]);
    expect(resolved.disabled).toEqual([{ id: "sorting", reason: "repeated", missing: [] }]);
    expect(resolved.warnings.map((warning) => warning.code)).toEqual(["feature-repeated"]);
    expect(resolved.warnings.at(0)?.message).toBe('The "sorting" feature is listed more than once; the first is used.');
  });

  it("turns off a feature that needs itself, as a missing dependency cycle would", () => {
    const loop: GridFeatureDescriptor = { id: "a", requires: ["b"] };
    const back: GridFeatureDescriptor = { id: "b", requires: ["c"] };
    expect(resolveGridFeatures([loop, back]).active).toEqual([]);
  });
});

describe("createGridIntrospection", () => {
  it("answers which features are on, in order, and which were turned off", () => {
    const introspection = createGridIntrospection(resolveGridFeatures([paging, multiSort]));
    expect(introspection.has("pagination")).toBe(true);
    expect(introspection.has("multiSort")).toBe(false);
    expect(introspection.list()).toEqual(["pagination"]);
    expect(introspection.disabled()).toEqual([{ id: "multiSort", reason: "missing-dependency", missing: ["sorting"] }]);
  });
});
