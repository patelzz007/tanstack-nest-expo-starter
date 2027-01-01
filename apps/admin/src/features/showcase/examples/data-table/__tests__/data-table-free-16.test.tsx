// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree16Example } from "../data-table-free-16";
import { expectAccessible, openingQuery, renderServed, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members with pinned columns";

/** The column ids of the headers, in display order. */
function headerIds(): string[] {
  return within(tableNamed(TABLE))
    .getAllByRole("columnheader")
    .map((cell): string => cell.getAttribute("data-column-id") ?? "");
}

describe("free example 16, pinned columns", () => {
  watchFreeExamples();

  it("starts with the member pinned to the start and the balance to the end", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree16Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([], 5));
    const ids = headerIds();
    expect(ids.at(0)).toBe("name");
    expect(ids.at(-1)).toBe("balance");
    await expectAccessible();
  });

  it("pins another column to the start from its header menu, and unpins it", async (): Promise<void> => {
    await renderServed(DataTableFree16Example, TABLE);
    fireEvent.click(screen.getByRole("button", { name: "Options for Status" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Pin to start" }));
    expect(headerIds().slice(0, 2)).toEqual(["name", "status"]);
    fireEvent.click(screen.getByRole("button", { name: "Options for Status" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Unpin" }));
    expect(headerIds().slice(0, 2)).toEqual(["name", "email"]);
  });
});
