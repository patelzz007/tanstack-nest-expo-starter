// The fake server lets a failure of the engine that is not a refusal of the request through, so a test fails on it.
import { type GridPage, GridQuerySchema } from "@repo/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { fakeGrid } from "../grid-fake";

vi.mock(import("@repo/grid-engine"), async (original) => ({
  ...(await original()),
  pageRows: <TRow>(): GridPage<TRow> => {
    throw new Error("The engine broke");
  },
}));

describe("fakeGrid when the engine breaks", () => {
  it("throws the engine's error instead of answering it as a refusal", () => {
    const query = GridQuerySchema.parse({
      sorting: [],
      filter: null,
      search: "",
      pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
      grouping: [],
    });
    expect(() => fakeGrid([{ id: "a" }]).source.peek?.(query)).toThrow("The engine broke");
  });
});
