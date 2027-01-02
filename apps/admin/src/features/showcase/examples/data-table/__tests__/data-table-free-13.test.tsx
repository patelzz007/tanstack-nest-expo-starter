// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree13Example } from "../data-table-free-13";
import { expectAccessible, openingQuery, renderServed, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members with draggable columns";

/** The column ids of the headers, in display order. */
function headerIds(): string[] {
  return within(tableNamed(TABLE))
    .getAllByRole("columnheader")
    .map((cell): string => cell.getAttribute("data-column-id") ?? "");
}

describe("free example 13, drag columns", () => {
  watchFreeExamples();

  it("lists each column with a drag handle in the Reorder panel", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree13Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([], 5));
    await expectAccessible();
    fireEvent.click(screen.getByRole("button", { name: /Reorder/u }));
    expect(screen.getByRole("button", { name: "Drag Member" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Drag Balance" })).toBeDefined();
  });

  it("moves a column with its arrow in the panel, and has no move items in the header menus", async (): Promise<void> => {
    await renderServed(DataTableFree13Example, TABLE);
    expect(screen.queryByRole("button", { name: "Options for Role" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Reorder/u }));
    fireEvent.click(screen.getByRole("button", { name: "Move Role down" }));
    expect(headerIds()).toEqual(["name", "country", "role", "status", "balance"]);
  });
});
