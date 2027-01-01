// @vitest-environment jsdom
import type { GridSort } from "@repo/contracts";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree01Example } from "../data-table-free-01";
import { idsInOrder, STORED_MEMBERS } from "./data-table-free-fixtures";
import { expectAccessible, header, lastQuery, renderServed, rowIds, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members";

/** The member ids sorted by name, from Z to A, as the example opens. */
const BY_NAME_DESC = idsInOrder(STORED_MEMBERS, { sorting: [{ field: "name", direction: "desc", nulls: "last" }] });

describe("free example 1, pagination", () => {
  watchFreeExamples();

  it("asks the API for the first five members, sorted by name from Z to A, and shows them", async () => {
    const { asked } = await renderServed(DataTableFree01Example, TABLE);
    expect(asked.at(0)).toEqual({
      datasetId: "team-members",
      query: {
        sorting: [{ field: "name", direction: "desc", nulls: "last" }],
        filter: null,
        search: "",
        pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
        grouping: [],
      },
    });
    expect(rowIds(TABLE)).toEqual(BY_NAME_DESC.slice(0, 5));
    expect(header(TABLE, /Name/u).getAttribute("aria-sort")).toBe("descending");
    expect(screen.getByText("1–5 of 60")).toBeDefined();
    await expectAccessible();
  });

  it("moves to the next page with the pager", async () => {
    const { asked } = await renderServed(DataTableFree01Example, TABLE);
    fireEvent.click(screen.getByRole("button", { name: /next page/iu }));
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual(BY_NAME_DESC.slice(5, 10));
    });
    expect(asked.map(({ query }) => query.pagination)).toContainEqual({ kind: "offset", pageIndex: 1, pageSize: 5 });
  });

  it("asks for the members by balance, largest first, when its header is pressed", async () => {
    const { asked } = await renderServed(DataTableFree01Example, TABLE);
    fireEvent.click(within(header(TABLE, /Balance/u)).getByRole("button"));
    const sorting: GridSort[] = [{ field: "balance", direction: "desc", nulls: "last" }];
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual(idsInOrder(STORED_MEMBERS, { sorting }).slice(0, 5));
    });
    expect(lastQuery(asked)?.sorting).toEqual(sorting);
  });
});
