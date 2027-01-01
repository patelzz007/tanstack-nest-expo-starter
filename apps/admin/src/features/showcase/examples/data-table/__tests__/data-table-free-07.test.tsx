import type { GridRowSelection } from "@repo/ui/components/data-table";
// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree07Example, memberLabel, selectedCount } from "../data-table-free-07";
import { FREE_MEMBERS } from "../data-table-free-members";
import { expectAccessible, renderFree, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members to select";

describe("free example 7, row selection", () => {
  watchFreeExamples();

  it("ticks one member by their name, and counts them under the table", async () => {
    renderFree(DataTableFree07Example);
    expect(screen.getByText("No members selected")).toBeDefined();
    const firstId = rowIds(TABLE).at(0) ?? "";
    fireEvent.click(screen.getByRole("checkbox", { name: `Select row ${memberLabel(firstId)}` }));
    expect(screen.getByText("1 of 60 members selected")).toBeDefined();
    await expectAccessible();
  });

  it("ticks the whole page from the header", () => {
    renderFree(DataTableFree07Example);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    expect(screen.getByText("5 of 60 members selected")).toBeDefined();
  });

  it("counts every member but the unticked ones, and names a row that is not a member by its id", () => {
    const all: GridRowSelection = { kind: "all-matching", queryKey: "", excluded: new Set(["MEM-0001"]), total: null };
    expect(selectedCount(null)).toBe(0);
    expect(selectedCount(all)).toBe(FREE_MEMBERS.length - 1);
    expect(selectedCount({ kind: "all-matching", queryKey: "", excluded: new Set(["MEM-0001"]), total: 10 })).toBe(9);
    expect(selectedCount({ kind: "explicit", queryKey: "", ids: new Set(["a", "b"]) })).toBe(2);
    expect(memberLabel("nobody")).toBe("nobody");
  });
});
