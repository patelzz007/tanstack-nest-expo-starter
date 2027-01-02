import { describe, expect, it } from "vite-plus/test";

import { pickGridSlice, resolveGridState } from "../../index";

interface State {
  readonly page: number;
  readonly search: string;
}

const internal: State = { page: 0, search: "" };

describe("pickGridSlice", () => {
  it("prefers the slice prop, then the whole state, then the grid's own store", () => {
    expect(pickGridSlice(3, 2, 1)).toBe(3);
    expect(pickGridSlice(undefined, 2, 1)).toBe(2);
    expect(pickGridSlice(undefined, undefined, 1)).toBe(1);
  });

  it("treats null as a controlled value, not as absent", () => {
    expect(pickGridSlice<string | null>(null, "whole", "own")).toBeNull();
  });
});

describe("resolveGridState", () => {
  const keys: readonly (keyof State)[] = ["page", "search"];

  it("resolves every slice by the same precedence", () => {
    expect(resolveGridState(keys, internal, { page: 4, search: "milk" }, { search: "eggs" })).toEqual({
      page: 4,
      search: "eggs",
    });
  });

  it("is the grid's own store when nothing is controlled", () => {
    expect(resolveGridState(keys, internal, undefined, {})).toEqual(internal);
  });
});
