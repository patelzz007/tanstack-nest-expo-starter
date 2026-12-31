import { describe, expect, it } from "vite-plus/test";

import { assertUniqueGridColumnIds, assertUniqueGridRowIds, findDuplicateGridIds } from "../../index";

describe("findDuplicateGridIds", () => {
  it("lists each id that occurs more than once, once, in the order it repeats", () => {
    expect(findDuplicateGridIds(["a", "b", "a", "c", "b", "a"])).toEqual(["a", "b"]);
    expect(findDuplicateGridIds(["a", "b"])).toEqual([]);
  });
});

describe("assertUniqueGridRowIds", () => {
  it("passes distinct ids", () => {
    expect(() => assertUniqueGridRowIds(["1", "2"])).not.toThrow();
  });

  it("throws on a duplicate, because selection and editing are keyed by id", () => {
    expect(() => assertUniqueGridRowIds(["1", "2", "1"])).toThrow(
      'Two rows have the id "1". getRowId must give every row its own id, or selection and edits reach the wrong row.',
    );
  });
});

describe("assertUniqueGridColumnIds", () => {
  it("passes distinct ids and throws on a duplicate", () => {
    expect(() => assertUniqueGridColumnIds(["title", "done"])).not.toThrow();
    expect(() => assertUniqueGridColumnIds(["title", "title", "done", "done"])).toThrow(
      'Two columns have the id "title", "done". Give each column its own id (or accessorKey).',
    );
  });
});
