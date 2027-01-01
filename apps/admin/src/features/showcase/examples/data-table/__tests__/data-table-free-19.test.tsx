// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree19Example } from "../data-table-free-19";
import { DIRECTORY_MEMBERS_TO_ADD } from "../data-table-free-22";
import { FREE_MEMBERS } from "../data-table-free-members";
import { expectAccessible, renderFree, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Members";

describe("free example 19, a table in a card with a header action", () => {
  watchFreeExamples();

  it("shows the card's title and count above the table, newest members first, and its column controls", async () => {
    renderFree(DataTableFree19Example);
    expect(screen.getByText("Members")).toBeDefined();
    expect(screen.getByText("60 people in the directory")).toBeDefined();
    const newest = FREE_MEMBERS.toSorted((left, right): number => right.joinedAt - left.joinedAt).map(
      (member): string => member.id,
    );
    expect(rowIds(TABLE)).toEqual(newest.slice(0, 5));
    expect(screen.getByRole("button", { name: "Columns" })).toBeDefined();
    await expectAccessible();
  });

  it("adds a made-up member at the top, until every one is added", () => {
    expect(DIRECTORY_MEMBERS_TO_ADD).toHaveLength(10);
    expect(new Set([...FREE_MEMBERS, ...DIRECTORY_MEMBERS_TO_ADD].map((member): string => member.id)).size).toBe(70);
    renderFree(DataTableFree19Example);
    const add = screen.getByRole("button", { name: "Add member" });
    fireEvent.click(add);
    expect(rowIds(TABLE).at(0)).toBe(DIRECTORY_MEMBERS_TO_ADD.at(0)?.id);
    expect(screen.getByText("61 people in the directory")).toBeDefined();
    for (let press = 1; press < DIRECTORY_MEMBERS_TO_ADD.length; press += 1) fireEvent.click(add);
    expect(screen.getByText("70 people in the directory")).toBeDefined();
    expect(add.hasAttribute("disabled")).toBe(true);
  });
});
