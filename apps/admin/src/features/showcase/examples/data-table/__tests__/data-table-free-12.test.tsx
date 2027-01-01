// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree12Example } from "../data-table-free-12";
import { expectAccessible, openingQuery, renderServed, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Staff with movable columns";

/** The column headers' names, in display order. */
function headerNames(): string[] {
  return within(tableNamed(TABLE))
    .getAllByRole("columnheader")
    .map((cell): string => cell.getAttribute("data-column-id") ?? "");
}

describe("free example 12, move columns", () => {
  watchFreeExamples();

  it("moves a column right from its header menu", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree12Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([{ field: "name", direction: "desc", nulls: "last" }], 5));
    expect(headerNames()).toEqual(["name", "company", "role", "status"]);
    await expectAccessible();
    fireEvent.click(screen.getByRole("button", { name: "Options for Company" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Move right" }));
    expect(headerNames()).toEqual(["name", "role", "company", "status"]);
  });

  it("puts the order back from the Reorder panel", async (): Promise<void> => {
    await renderServed(DataTableFree12Example, TABLE);
    fireEvent.click(screen.getByRole("button", { name: "Options for Staff" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Move right" }));
    expect(headerNames()).toEqual(["company", "name", "role", "status"]);
    fireEvent.click(screen.getByRole("button", { name: /Reorder/u }));
    fireEvent.click(screen.getByRole("button", { name: "Reset order" }));
    expect(headerNames()).toEqual(["name", "company", "role", "status"]);
  });
});
