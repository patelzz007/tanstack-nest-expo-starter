import { describe, expect, it } from "vite-plus/test";

import { uncovered } from "../src/coverage.ts";

const full = { total: 4, covered: 4 };
const partial = { total: 4, covered: 1 };

describe("uncovered", () => {
  it("keeps only uncovered metrics, keyed by repository-relative path", () => {
    const summary = {
      total: { lines: partial, statements: partial, functions: partial, branches: partial },
      "/repo/a.ts": { lines: partial, statements: full, functions: full, branches: full },
      "/repo/b.ts": { lines: full, statements: full, functions: full, branches: full },
    };

    expect(uncovered(summary, "/repo")).toEqual({ "a.ts": { lines: 3 } });
  });

  it("rejects a malformed report", () => {
    expect(() => uncovered({ "/repo/a.ts": {} }, "/repo")).toThrow();
  });
});
