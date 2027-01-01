import { DataTable, sorting } from "@repo/ui/components/data-table";
// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import type * as React from "react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree11Example, sortMenu } from "../data-table-free-11";
import { FREE_MEMBERS, getMemberId, nameColumn, roleColumn } from "../data-table-free-members";
import { expectAccessible, header, renderFree, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Staff";

/** Opens the header menu of `column`, once no other menu is open. */
async function openMenu(column: string): Promise<void> {
  await waitFor((): void => {
    expect(screen.queryByRole("menu")).toBeNull();
  });
  fireEvent.click(screen.getByRole("button", { name: `Options for ${column}` }));
}

describe("free example 11, header sort menu", () => {
  watchFreeExamples();

  it("sorts a column ascending from its header menu", async () => {
    renderFree(DataTableFree11Example);
    await expectAccessible();
    await openMenu("Company");
    fireEvent.click(screen.getByRole("menuitem", { name: "Sort ascending" }));
    const expected = FREE_MEMBERS.toSorted((left, right): number => left.company.localeCompare(right.company, "en")).map(
      (member): string => member.id,
    );
    expect(rowIds(TABLE)).toEqual(expected.slice(0, 5));
    expect(header(TABLE, /Company/u).getAttribute("aria-sort")).toBe("ascending");
  });

  it("sorts descending, and clears the sort, from the same menu", async () => {
    renderFree(DataTableFree11Example);
    await openMenu("Staff");
    expect(screen.getByRole("menuitem", { name: "Sort descending" }).getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("menuitem", { name: "Clear sort" }));
    expect(header(TABLE, /Staff/u).getAttribute("aria-sort")).not.toBe("descending");
    expect(rowIds(TABLE)).toEqual(FREE_MEMBERS.slice(0, 5).map((member): string => member.id));
    await openMenu("Balance");
    expect(screen.getByRole("menuitem", { name: "Clear sort" }).getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("menuitem", { name: "Sort descending" }));
    expect(header(TABLE, /Balance/u).getAttribute("aria-sort")).toBe("descending");
  });

  it("adds nothing to a column that does not sort", () => {
    renderFree((): React.JSX.Element => (
      <DataTable
        data={FREE_MEMBERS}
        columns={[nameColumn, { ...roleColumn, enableSorting: false }]}
        getRowId={getMemberId}
        aria-label="Plain"
        features={[sorting(), sortMenu()]}
      />
    ));
    expect(screen.getByRole("button", { name: "Options for Name" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Options for Role" })).toBeNull();
  });
});
