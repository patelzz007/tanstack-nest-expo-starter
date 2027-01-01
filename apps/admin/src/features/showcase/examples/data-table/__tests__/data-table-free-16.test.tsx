// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree16Example } from "../data-table-free-16";
import { expectAccessible, renderFree, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members with pinned columns";

/** The column ids of the headers, in display order. */
function headerIds(): string[] {
  return within(tableNamed(TABLE))
    .getAllByRole("columnheader")
    .map((cell): string => cell.getAttribute("data-column-id") ?? "");
}

describe("free example 16, pinned columns", () => {
  watchFreeExamples();

  it("starts with the member pinned to the start and the balance to the end", async () => {
    renderFree(DataTableFree16Example);
    const ids = headerIds();
    expect(ids.at(0)).toBe("name");
    expect(ids.at(-1)).toBe("balance");
    await expectAccessible();
  });

  it("pins another column to the start from its header menu, and unpins it", () => {
    renderFree(DataTableFree16Example);
    fireEvent.click(screen.getByRole("button", { name: "Options for Status" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Pin to start" }));
    expect(headerIds().slice(0, 2)).toEqual(["name", "status"]);
    fireEvent.click(screen.getByRole("button", { name: "Options for Status" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Unpin" }));
    expect(headerIds().slice(0, 2)).toEqual(["name", "email"]);
  });
});
