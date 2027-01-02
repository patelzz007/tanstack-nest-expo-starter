// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree19Example } from "../data-table-free-19";
import { DIRECTORY_IDS_TO_ADD, DIRECTORY_MEMBERS } from "../data-table-free-22";
import { idsInOrder, STORED_MEMBERS, storedMembers } from "./data-table-free-fixtures";
import { expectAccessible, lastQuery, renderServed, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Members";

describe("free example 19, a table in a card with a header action", () => {
  watchFreeExamples();

  it("shows the card's title and count above the table, newest members first, and its column controls", async () => {
    const { asked } = await renderServed(DataTableFree19Example, TABLE);
    expect(asked.at(0)?.datasetId).toBe(DIRECTORY_MEMBERS);
    expect(asked.at(0)?.query.sorting).toEqual([{ field: "joinedAt", direction: "desc", nulls: "last" }]);
    expect(screen.getByText("Members")).toBeDefined();
    expect(screen.getByText("60 people in the directory")).toBeDefined();
    const newest = idsInOrder(STORED_MEMBERS, { sorting: [{ field: "joinedAt", direction: "desc", nulls: "last" }] });
    expect(rowIds(TABLE)).toEqual(newest.slice(0, 5));
    expect(screen.getByRole("button", { name: "Columns" })).toBeDefined();
    await expectAccessible();
  });

  it("brings in one more member a press, until every one is added", async () => {
    expect(DIRECTORY_IDS_TO_ADD).toHaveLength(10);
    const ids = new Set(storedMembers(70).map((member): string => member.id));
    expect(DIRECTORY_IDS_TO_ADD.every((id): boolean => ids.has(id))).toBe(true);
    const { asked } = await renderServed(DataTableFree19Example, TABLE);
    expect(JSON.stringify(lastQuery(asked)?.filter)).toContain(DIRECTORY_IDS_TO_ADD.at(0));
    const add = screen.getByRole("button", { name: "Add member" });
    fireEvent.click(add);
    expect(screen.getByText("61 people in the directory")).toBeDefined();
    await waitFor((): void => {
      expect(JSON.stringify(lastQuery(asked)?.filter)).not.toContain(DIRECTORY_IDS_TO_ADD.at(0));
    });
    for (let press = 1; press < DIRECTORY_IDS_TO_ADD.length; press += 1) fireEvent.click(add);
    expect(screen.getByText("70 people in the directory")).toBeDefined();
    expect(add.hasAttribute("disabled")).toBe(true);
  });
});
