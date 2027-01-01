// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree13Example } from "../data-table-free-13";
import { expectAccessible, renderFree, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members with draggable columns";

/** The column ids of the headers, in display order. */
function headerIds(): string[] {
  return within(tableNamed(TABLE))
    .getAllByRole("columnheader")
    .map((cell): string => cell.getAttribute("data-column-id") ?? "");
}

describe("free example 13, drag columns", () => {
  watchFreeExamples();

  it("lists each column with a drag handle in the Reorder panel", async () => {
    renderFree(DataTableFree13Example);
    await expectAccessible();
    fireEvent.click(screen.getByRole("button", { name: /Reorder/u }));
    expect(screen.getByRole("button", { name: "Drag Member" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Drag Balance" })).toBeDefined();
  });

  it("moves a column with its arrow in the panel, and has no move items in the header menus", () => {
    renderFree(DataTableFree13Example);
    expect(screen.queryByRole("button", { name: "Options for Role" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Reorder/u }));
    fireEvent.click(screen.getByRole("button", { name: "Move Role down" }));
    expect(headerIds()).toEqual(["name", "country", "role", "status", "balance"]);
  });
});
