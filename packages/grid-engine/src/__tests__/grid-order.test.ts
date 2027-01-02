import type { GridSort } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { ROWS } from "../../test/grid-rows.js";
import { translateSorting } from "../grid-order.js";

describe("translateSorting", () => {
  it("keeps the order asked for and ends it with the unique field", () => {
    expect(translateSorting([{ field: "score", direction: "desc", nulls: "first" }], ROWS, "body.sorting")).toEqual({
      ok: true,
      value: [
        { field: "score", direction: "desc", nulls: "first" },
        { field: "id", direction: "asc", nulls: "last" },
      ],
    });
  });

  it("does not add the unique field when the order already has it", () => {
    expect(translateSorting([{ field: "id", direction: "desc", nulls: "last" }], ROWS, "body.sorting")).toEqual({
      ok: true,
      value: [{ field: "id", direction: "desc", nulls: "last" }],
    });
  });

  it("refuses a field outside the allow-list, and one that may not be sorted, by its place in the request", () => {
    const sorting: GridSort[] = [
      { field: "secret", direction: "asc", nulls: "last" },
      { field: "flag", direction: "asc", nulls: "last" },
    ];

    expect(translateSorting(sorting, ROWS, "body.sorting")).toEqual({
      ok: false,
      errors: {
        "body.sorting.0.field": ["No column secret can be sorted"],
        "body.sorting.1.field": ["No column flag can be sorted"],
      },
    });
  });
});
