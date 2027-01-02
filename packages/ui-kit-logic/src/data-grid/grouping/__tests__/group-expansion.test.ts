// Which groups are open: every group by default, or none, with the groups a reader turned the other way.
import { describe, expect, it } from "vite-plus/test";

import {
  ALL_GROUPS_COLLAPSED,
  ALL_GROUPS_EXPANDED,
  GROUP_EXPANSION_LIMITS,
  groupExpansionPredicate,
  isGroupExpanded,
  toggleGroupExpansion,
} from "../group-expansion";

describe("group expansion", () => {
  it("opens every group by default, or none, except the ones turned the other way", () => {
    const opened = toggleGroupExpansion(ALL_GROUPS_COLLAPSED, "north");
    const closed = toggleGroupExpansion(ALL_GROUPS_EXPANDED, "north");

    expect([isGroupExpanded(opened, "north"), isGroupExpanded(opened, "south")]).toEqual([true, false]);
    expect([isGroupExpanded(closed, "north"), isGroupExpanded(closed, "south")]).toEqual([false, true]);
    expect(toggleGroupExpansion(opened, "north")).toEqual(ALL_GROUPS_COLLAPSED);
  });

  it("answers as isGroupExpanded does, reading the exceptions once", () => {
    const expansion = toggleGroupExpansion(toggleGroupExpansion(ALL_GROUPS_EXPANDED, "a"), "b");
    const open = groupExpansionPredicate(expansion);

    expect(["a", "b", "c"].map((id: string): boolean => open(id))).toEqual(
      ["a", "b", "c"].map((id: string): boolean => isGroupExpanded(expansion, id)),
    );
  });

  it("keeps the latest exceptions within the limit", () => {
    let expansion = ALL_GROUPS_COLLAPSED;
    for (let index = 0; index <= GROUP_EXPANSION_LIMITS.maxExceptions; index += 1) {
      expansion = toggleGroupExpansion(expansion, `g${String(index)}`);
    }

    expect(expansion.except).toHaveLength(GROUP_EXPANSION_LIMITS.maxExceptions);
    expect(isGroupExpanded(expansion, "g0")).toBe(false);
    expect(isGroupExpanded(expansion, `g${String(GROUP_EXPANSION_LIMITS.maxExceptions)}`)).toBe(true);
  });
});
