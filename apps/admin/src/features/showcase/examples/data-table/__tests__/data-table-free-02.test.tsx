// @vitest-environment jsdom
import { fireEvent, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { CELL_BORDER_CLASS, DataTableFree02Example } from "../data-table-free-02";
import { FREE_MEMBERS } from "../data-table-free-members";
import { expectAccessible, header, renderFree, rowIds, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members with cell borders";

describe("free example 2, cell borders", () => {
  watchFreeExamples();

  it("draws a line between the columns, five members a page sorted by name from Z to A", async () => {
    renderFree(DataTableFree02Example);
    expect(tableNamed(TABLE).className).toContain(CELL_BORDER_CLASS);
    const byName = FREE_MEMBERS.toSorted((left, right): number => right.name.localeCompare(left.name, "en"));
    expect(rowIds(TABLE)).toEqual(byName.slice(0, 5).map((member): string => member.id));
    await expectAccessible();
  });

  it("sorts by company when its header is pressed", () => {
    renderFree(DataTableFree02Example);
    fireEvent.click(within(header(TABLE, /Company/u)).getByRole("button"));
    expect(header(TABLE, /Company/u).getAttribute("aria-sort")).toBe("ascending");
  });
});
