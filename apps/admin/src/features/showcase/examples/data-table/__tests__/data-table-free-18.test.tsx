// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree18Example } from "../data-table-free-18";
import { expectAccessible, openingQuery, renderServed, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members";

/** The ids of the table's columns, in the order the header shows them. */
function columnIds(): string[] {
  return Array.from(tableNamed(TABLE).querySelectorAll<HTMLElement>("thead th[data-column-id]")).map(
    (cell): string => cell.dataset["columnId"] ?? "",
  );
}

/** Opens the header menu of the column labelled `label`. */
function openHeaderMenu(label: string): void {
  fireEvent.click(screen.getByRole("button", { name: `Options for ${label}` }));
}

describe("free example 18, every column control", () => {
  watchFreeExamples();

  it("renders the six columns with a resize handle each, and a Columns and a Reorder control", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree18Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([{ field: "name", direction: "desc", nulls: "last" }], 5));
    expect(columnIds()).toEqual(["name", "email", "role", "country", "status", "balance"]);
    expect(screen.getAllByRole("separator", { name: /^Resize /u }).length).toBeGreaterThanOrEqual(6);
    expect(screen.getByRole("button", { name: "Columns" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Reorder" })).toBeDefined();
    await expectAccessible();
  });

  it("hides a column from its header menu", async (): Promise<void> => {
    await renderServed(DataTableFree18Example, TABLE);
    openHeaderMenu("Role");
    fireEvent.click(await screen.findByRole("menuitem", { name: "Hide column" }));
    expect(columnIds()).not.toContain("role");
  });

  it("pins a column to the start from its header menu", async (): Promise<void> => {
    await renderServed(DataTableFree18Example, TABLE);
    openHeaderMenu("Balance");
    fireEvent.click(await screen.findByRole("menuitem", { name: "Pin to start" }));
    expect(columnIds().at(0)).toBe("balance");
  });

  it("moves a column right from its header menu", async (): Promise<void> => {
    await renderServed(DataTableFree18Example, TABLE);
    openHeaderMenu("E-mail");
    fireEvent.click(await screen.findByRole("menuitem", { name: "Move right" }));
    expect(columnIds().slice(0, 3)).toEqual(["name", "role", "email"]);
  });

  it("widens a column with the keyboard on its resize handle", async (): Promise<void> => {
    await renderServed(DataTableFree18Example, TABLE);
    const handle = within(tableNamed(TABLE)).getByRole("separator", { name: "Resize Role" });
    const before = Number(handle.getAttribute("aria-valuenow"));
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(Number(handle.getAttribute("aria-valuenow"))).toBeGreaterThan(before);
  });
});
