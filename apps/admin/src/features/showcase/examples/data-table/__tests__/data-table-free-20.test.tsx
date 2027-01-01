// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree20Example } from "../data-table-free-20";
import { expectAccessible, openingQuery, renderServed, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Members";

/** The ids of the table's columns, in the order the header shows them. */
function columnIds(): string[] {
  return Array.from(tableNamed(TABLE).querySelectorAll<HTMLElement>("thead th[data-column-id]")).map(
    (cell): string => cell.dataset["columnId"] ?? "",
  );
}

describe("free example 20, a column visibility menu", () => {
  watchFreeExamples();

  it("opens with Company and Joined hidden, and no header menus", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree20Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([{ field: "name", direction: "desc", nulls: "last" }], 5));
    expect(columnIds()).toEqual(["name", "email", "role", "country", "status", "balance"]);
    expect(screen.queryByRole("button", { name: /^Options for /u })).toBeNull();
    await expectAccessible();
  });

  it("shows a hidden column and hides a shown one from the Columns menu, then shows them all", async (): Promise<void> => {
    await renderServed(DataTableFree20Example, TABLE);
    fireEvent.click(screen.getByRole("button", { name: "Columns" }));
    fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Company" }));
    expect(columnIds()).toContain("company");
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "E-mail" }));
    expect(columnIds()).not.toContain("email");
    fireEvent.click(screen.getByRole("menuitem", { name: "Show all" }));
    expect(columnIds()).toHaveLength(8);
  });
});
