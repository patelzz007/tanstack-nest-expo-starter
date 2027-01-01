import type { GridFilterGroup } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { withoutGridField } from "../../index";

const active: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [
    { kind: "condition", field: "status", operator: "eq", value: "ACTIVE" },
    { kind: "group", combinator: "or", children: [{ kind: "condition", field: "status", operator: "isNotEmpty" }] },
  ],
};

describe("withoutGridField", () => {
  it("removes every condition on the field and the groups it leaves empty", () => {
    const mixed: GridFilterGroup = {
      ...active,
      children: [...active.children, { kind: "condition", field: "done", operator: "eq", value: true }],
    };
    expect(withoutGridField(mixed, "status")).toEqual({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "done", operator: "eq", value: true }],
    });
    expect(withoutGridField(active, "status")).toBeNull();
    expect(withoutGridField(active, "done")).toEqual(active);
    expect(withoutGridField(null, "status")).toBeNull();
  });
});
