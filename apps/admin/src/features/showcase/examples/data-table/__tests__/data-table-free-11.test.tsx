// @vitest-environment jsdom
import type { GridPage } from "@repo/contracts";
import type { TeamMemberRow } from "@repo/contracts/showcase";
import { gridOk, type GridLoadError, type GridQueryPort, type GridResult } from "@repo/ui-kit-logic";
import { DataTable, sorting } from "@repo/ui/components/data-table";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import type * as React from "react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree11Example, sortMenu } from "../data-table-free-11";
import { getMemberId, nameColumn, roleColumn } from "../data-table-free-members";
import { STORED_MEMBERS } from "./data-table-free-fixtures";
import {
  expectAccessible,
  header,
  renderFree,
  openingQuery,
  renderServed,
  rowIds,
  watchFreeExamples,
} from "./data-table-free-harness";

const TABLE = "Staff";

/** The stored members as one page the server sent. */
const MEMBERS_PAGE: GridPage<TeamMemberRow> = { rows: STORED_MEMBERS, total: STORED_MEMBERS.length, nextCursor: null };
/** A server that answers every query with that page, at once. */
const MEMBERS: GridQueryPort<TeamMemberRow> = {
  capabilities: { sorting: true, filtering: false, search: false, grouping: false, totals: false },
  load: (): Promise<GridResult<GridPage<TeamMemberRow>, GridLoadError>> => Promise.resolve(gridOk(MEMBERS_PAGE)),
  peek: (): GridPage<TeamMemberRow> => MEMBERS_PAGE,
};

/** Opens the header menu of `column`, once no other menu is open. */
async function openMenu(column: string): Promise<void> {
  await waitFor((): void => {
    expect(screen.queryByRole("menu")).toBeNull();
  });
  fireEvent.click(screen.getByRole("button", { name: `Options for ${column}` }));
}

describe("free example 11, header sort menu", () => {
  watchFreeExamples();

  it("sorts a column ascending from its header menu", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree11Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([{ field: "name", direction: "desc", nulls: "last" }], 5));
    await expectAccessible();
    await openMenu("Company");
    fireEvent.click(screen.getByRole("menuitem", { name: "Sort ascending" }));
    const expected = STORED_MEMBERS.toSorted((left, right): number => left.company.localeCompare(right.company, "en")).map(
      (member): string => member.id,
    );
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual(expected.slice(0, 5));
    });
    expect(header(TABLE, /Company/u).getAttribute("aria-sort")).toBe("ascending");
  });

  it("sorts descending, and clears the sort, from the same menu", async (): Promise<void> => {
    await renderServed(DataTableFree11Example, TABLE);
    await openMenu("Staff");
    expect(screen.getByRole("menuitem", { name: "Sort descending" }).getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("menuitem", { name: "Clear sort" }));
    expect(header(TABLE, /Staff/u).getAttribute("aria-sort")).not.toBe("descending");
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual(STORED_MEMBERS.slice(0, 5).map((member): string => member.id));
    });
    await openMenu("Balance");
    expect(screen.getByRole("menuitem", { name: "Clear sort" }).getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("menuitem", { name: "Sort descending" }));
    expect(header(TABLE, /Balance/u).getAttribute("aria-sort")).toBe("descending");
  });

  it("adds nothing to a column that does not sort", async (): Promise<void> => {
    renderFree((): React.JSX.Element => (
      <DataTable
        source={MEMBERS}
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
