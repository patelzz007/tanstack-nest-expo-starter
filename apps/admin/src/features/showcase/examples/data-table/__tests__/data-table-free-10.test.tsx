// @vitest-environment jsdom
import { fireEvent, screen, within, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree10Example } from "../data-table-free-10";
import { STORED_MEMBERS } from "./data-table-free-fixtures";
import { expectAccessible, header, openingQuery, renderServed, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members with header icons";

describe("free example 10, header icons", () => {
  watchFreeExamples();

  it("draws an icon before each title, hidden from assistive technology", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree10Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([{ field: "name", direction: "desc", nulls: "last" }], 5));
    const name = header(TABLE, /Name/u);
    expect(name.querySelector('[aria-hidden="true"] svg')).not.toBeNull();
    expect(within(header(TABLE, /E-mail/u)).queryByRole("button")).toBeNull();
    await expectAccessible();
  });

  it("adds a second column to the sort with Shift", async (): Promise<void> => {
    await renderServed(DataTableFree10Example, TABLE);
    fireEvent.click(within(header(TABLE, /Country/u)).getByRole("button"));
    fireEvent.click(within(header(TABLE, /Balance/u)).getByRole("button"), { shiftKey: true });
    const expected = STORED_MEMBERS.toSorted(
      (left, right): number => left.country.localeCompare(right.country, "en") || right.balance - left.balance,
    ).map((member): string => member.id);
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual(expected.slice(0, 5));
    });
    expect(
      screen
        .getAllByRole("columnheader")
        .filter((cell): boolean => cell.getAttribute("aria-sort") !== null && cell.getAttribute("aria-sort") !== "none"),
    ).toHaveLength(2);
  });
});
