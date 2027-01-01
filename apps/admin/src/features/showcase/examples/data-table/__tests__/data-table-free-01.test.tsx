// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree01Example } from "../data-table-free-01";
import { FREE_MEMBERS } from "../data-table-free-members";
import { expectAccessible, header, renderFree, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members";

/** The member ids sorted by name, from Z to A, as the example opens. */
const BY_NAME_DESC = FREE_MEMBERS.toSorted((left, right): number => right.name.localeCompare(left.name, "en")).map(
  (member): string => member.id,
);

describe("free example 1, pagination", () => {
  watchFreeExamples();

  it("opens on the first five members, sorted by name from Z to A", async () => {
    renderFree(DataTableFree01Example);
    expect(rowIds(TABLE)).toEqual(BY_NAME_DESC.slice(0, 5));
    expect(header(TABLE, /Name/u).getAttribute("aria-sort")).toBe("descending");
    expect(screen.getByText("1–5 of 60")).toBeDefined();
    await expectAccessible();
  });

  it("moves to the next page with the pager", () => {
    renderFree(DataTableFree01Example);
    fireEvent.click(screen.getByRole("button", { name: /next page/iu }));
    expect(rowIds(TABLE)).toEqual(BY_NAME_DESC.slice(5, 10));
  });

  it("sorts by balance, largest first, when its header is pressed", () => {
    renderFree(DataTableFree01Example);
    fireEvent.click(within(header(TABLE, /Balance/u)).getByRole("button"));
    const byBalance = FREE_MEMBERS.toSorted((left, right): number => right.balance - left.balance).map(
      (member): string => member.id,
    );
    expect(rowIds(TABLE)).toEqual(byBalance.slice(0, 5));
  });
});
