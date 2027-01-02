// @vitest-environment jsdom
import { fireEvent, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree06Example } from "../data-table-free-06";
import { STORED_MEMBERS } from "./data-table-free-fixtures";
import {
  expectAccessible,
  header,
  openingQuery,
  renderServed,
  rowIds,
  tableNamed,
  watchFreeExamples,
} from "./data-table-free-harness";

const TABLE = "Team members, auto width";

describe("free example 6, auto width", () => {
  watchFreeExamples();

  it("sizes the table to its content rather than its container", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree06Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([{ field: "name", direction: "desc", nulls: "last" }], 5));
    expect(tableNamed(TABLE).className).toContain("w-auto");
    expect(tableNamed(TABLE).className).not.toContain("w-full");
    await expectAccessible();
  });

  it("sorts by the day each member joined, latest first", async (): Promise<void> => {
    await renderServed(DataTableFree06Example, TABLE);
    fireEvent.click(within(header(TABLE, /Joined/u)).getByRole("button"));
    const latest = STORED_MEMBERS.toSorted((left, right): number => right.joinedAt - left.joinedAt);
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual(latest.slice(0, 5).map((member): string => member.id));
    });
  });
});
