// @vitest-environment jsdom
import { fireEvent, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree06Example } from "../data-table-free-06";
import { FREE_MEMBERS } from "../data-table-free-members";
import { expectAccessible, header, renderFree, rowIds, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members, auto width";

describe("free example 6, auto width", () => {
  watchFreeExamples();

  it("sizes the table to its content rather than its container", async () => {
    renderFree(DataTableFree06Example);
    expect(tableNamed(TABLE).className).toContain("w-auto");
    expect(tableNamed(TABLE).className).not.toContain("w-full");
    await expectAccessible();
  });

  it("sorts by the day each member joined, latest first", () => {
    renderFree(DataTableFree06Example);
    fireEvent.click(within(header(TABLE, /Joined/u)).getByRole("button"));
    const latest = FREE_MEMBERS.toSorted((left, right): number => right.joinedAt - left.joinedAt);
    expect(rowIds(TABLE)).toEqual(latest.slice(0, 5).map((member): string => member.id));
  });
});
