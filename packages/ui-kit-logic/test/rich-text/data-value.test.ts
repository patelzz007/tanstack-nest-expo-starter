import { describe, expect, it } from "vite-plus/test";

import { DataValueSchema } from "../../src/rich-text/data-value";

describe("DataValueSchema", () => {
  it("accepts nested JSON values, with absent properties", () => {
    const value = { list: [1, "two", true, null], nested: { missing: undefined } };
    expect(DataValueSchema.parse(value)).toEqual(value);
  });

  it("refuses what JSON cannot carry", () => {
    expect(DataValueSchema.safeParse({ when: new Date() }).success).toBe(false);
    expect(DataValueSchema.safeParse([(): string => "no"]).success).toBe(false);
  });
});
