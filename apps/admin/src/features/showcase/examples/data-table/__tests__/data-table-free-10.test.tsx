// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree10Example } from "../data-table-free-10";
import { FREE_MEMBERS } from "../data-table-free-members";
import { expectAccessible, header, renderFree, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members with header icons";

describe("free example 10, header icons", () => {
  watchFreeExamples();

  it("draws an icon before each title, hidden from assistive technology", async () => {
    renderFree(DataTableFree10Example);
    const name = header(TABLE, /Name/u);
    expect(name.querySelector('[aria-hidden="true"] svg')).not.toBeNull();
    expect(within(header(TABLE, /E-mail/u)).queryByRole("button")).toBeNull();
    await expectAccessible();
  });

  it("adds a second column to the sort with Shift", () => {
    renderFree(DataTableFree10Example);
    fireEvent.click(within(header(TABLE, /Country/u)).getByRole("button"));
    fireEvent.click(within(header(TABLE, /Balance/u)).getByRole("button"), { shiftKey: true });
    const expected = FREE_MEMBERS.toSorted(
      (left, right): number => left.country.localeCompare(right.country, "en") || right.balance - left.balance,
    ).map((member): string => member.id);
    expect(rowIds(TABLE)).toEqual(expected.slice(0, 5));
    expect(
      screen
        .getAllByRole("columnheader")
        .filter((cell): boolean => cell.getAttribute("aria-sort") !== null && cell.getAttribute("aria-sort") !== "none"),
    ).toHaveLength(2);
  });
});
