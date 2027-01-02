import type { GridFilterCondition, GridFilterGroup } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { toApiFilter } from "../export-filter";

/** A flat group of the column filters, as the grid sends them. */
function group(...children: GridFilterGroup["children"]): GridFilterGroup {
  return { kind: "group", combinator: "and", children };
}

describe("the todos' filter in the API's terms", () => {
  it("says the status filter's choice as the boolean done, and leaves the rest as it is", () => {
    const title: GridFilterCondition = { kind: "condition", field: "title", operator: "contains", value: "milk" };
    const nested = group(title);
    const alreadyBoolean: GridFilterCondition = { kind: "condition", field: "done", operator: "eq", value: true };

    expect(toApiFilter(null)).toBeNull();
    expect(toApiFilter(group({ kind: "condition", field: "done", operator: "in", values: ["to-do"] }))).toEqual(
      group({ kind: "condition", field: "done", operator: "eq", value: false }),
    );
    expect(toApiFilter(group({ kind: "condition", field: "done", operator: "in", values: ["done"] }))).toEqual(
      group(alreadyBoolean),
    );
    expect(toApiFilter(group(title, nested))).toEqual(group(title, nested));
    expect(toApiFilter(group(alreadyBoolean))).toEqual(group(alreadyBoolean));
    // Both choices are no filter at all.
    expect(toApiFilter(group({ kind: "condition", field: "done", operator: "in", values: ["done", "to-do"] }))).toBeNull();
  });
});
