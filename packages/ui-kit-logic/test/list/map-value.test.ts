import { describe, expect, it } from "vite-plus/test";

import { mapValue, requireMapValue } from "../../src/list/map-value";

const AGES: ReadonlyMap<string, number> = new Map([["ada", 36]]);

describe("mapValue", () => {
  it("reads the stored value, and stands the fallback in for a missing key", () => {
    expect(mapValue(AGES, "ada", 0)).toBe(36);
    expect(mapValue(AGES, "grace", 0)).toBe(0);
    expect(mapValue(AGES, "grace", null)).toBeNull();
  });
});

describe("requireMapValue", () => {
  it("reads the stored value, and throws for a key the map does not hold", () => {
    expect(requireMapValue(AGES, "ada", "Person")).toBe(36);
    expect(() => requireMapValue(AGES, "grace", "Person")).toThrow('Person "grace" is not known');
  });
});
