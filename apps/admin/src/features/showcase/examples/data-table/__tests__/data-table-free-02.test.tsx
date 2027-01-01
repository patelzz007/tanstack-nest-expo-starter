// @vitest-environment jsdom
import { fireEvent, within, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { CELL_BORDER_CLASS, DataTableFree02Example } from "../data-table-free-02";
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

const TABLE = "Team members with cell borders";

describe("free example 2, cell borders", () => {
  watchFreeExamples();

  it("draws a line between the columns, five members a page sorted by name from Z to A", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree02Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([{ field: "name", direction: "desc", nulls: "last" }], 5));
    expect(tableNamed(TABLE).className).toContain(CELL_BORDER_CLASS);
    const byName = STORED_MEMBERS.toSorted((left, right): number => right.name.localeCompare(left.name, "en"));
    await waitFor((): void => {
      expect(rowIds(TABLE)).toEqual(byName.slice(0, 5).map((member): string => member.id));
    });
    await expectAccessible();
  });

  it("sorts by company when its header is pressed", async (): Promise<void> => {
    await renderServed(DataTableFree02Example, TABLE);
    fireEvent.click(within(header(TABLE, /Company/u)).getByRole("button"));
    expect(header(TABLE, /Company/u).getAttribute("aria-sort")).toBe("ascending");
  });
});
