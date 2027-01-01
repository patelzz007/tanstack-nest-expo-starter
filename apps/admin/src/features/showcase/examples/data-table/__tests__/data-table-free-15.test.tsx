// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree15Example } from "../data-table-free-15";
import { expectAccessible, openingQuery, renderServed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Team members with resizable columns";

describe("free example 15, resizable columns", () => {
  watchFreeExamples();

  it("gives every column a resize handle that widens it with the arrow keys", async (): Promise<void> => {
    const { asked } = await renderServed(DataTableFree15Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([], 5));
    const handle = screen.getByRole("separator", { name: "Resize Company" });
    const before = Number(handle.getAttribute("aria-valuenow"));
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(Number(screen.getByRole("separator", { name: "Resize Company" }).getAttribute("aria-valuenow"))).toBe(before + 10);
    await expectAccessible();
  });

  it("narrows and resets a column from its header menu", async (): Promise<void> => {
    await renderServed(DataTableFree15Example, TABLE);
    const width = (): number => Number(screen.getByRole("separator", { name: "Resize Role" }).getAttribute("aria-valuenow"));
    const before = width();
    fireEvent.click(screen.getByRole("button", { name: "Options for Role" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Narrow column" }));
    expect(width()).toBeLessThan(before);
    fireEvent.click(screen.getByRole("button", { name: "Options for Role" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Reset width" }));
    expect(width()).toBe(before);
  });
});
