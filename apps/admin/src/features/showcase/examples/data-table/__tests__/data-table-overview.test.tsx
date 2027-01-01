// @vitest-environment jsdom
// The first example on the new DataTable, its frame and the sample's helpers: the table draws the sample, sorts from a
// header, pages five rows at a time, passes an axe scan and logs nothing.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { DataTable1Example } from "@/features/showcase/examples/data-table/data-table-1";
import { DataTableFrame } from "@/features/showcase/examples/data-table/data-table-frame";
import { DOCUMENT_SECTIONS, parsePageCount, withSectionValue } from "@/features/showcase/examples/data-table/data-table-sample";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

installJsdomUiShims();

let consoleError: MockInstance<typeof console.error>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

/** The text of each body row's first cell, in the order shown. */
function firstCells(): readonly string[] {
  const table = screen.getByRole("table", { name: "Proposal sections" });
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row): string => within(row).getAllByRole("cell").at(0)?.textContent ?? "");
}

describe("DataTable1Example", () => {
  it("draws the first five sections under its heading", () => {
    render(<DataTable1Example />, { wrapper: UiKitTestProviders });

    expect(screen.getByRole("region", { name: "Proposal sections" })).toBeTruthy();
    expect(firstCells()).toEqual(DOCUMENT_SECTIONS.slice(0, 5).map((section): string => section.header));
  });

  it("sorts by a header", () => {
    render(<DataTable1Example />, { wrapper: UiKitTestProviders });

    fireEvent.click(screen.getByRole("button", { name: /Section/u }));

    expect(firstCells().at(0)).toBe("Algorithms and machine learning");
  });

  it("pages to the next five", () => {
    render(<DataTable1Example />, { wrapper: UiKitTestProviders });

    fireEvent.click(screen.getByRole("button", { name: /next/iu }));

    expect(firstCells().at(0)).toBe(DOCUMENT_SECTIONS.at(5)?.header);
  });

  it("has no serious accessibility problem", async () => {
    const { container } = render(<DataTable1Example />, { wrapper: UiKitTestProviders });

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTableFrame", () => {
  it("draws the description and the actions when given", () => {
    render(
      <DataTableFrame title="Orders" description="This week" actions={<button type="button">Refresh</button>}>
        <p>Rows</p>
      </DataTableFrame>,
    );

    expect(screen.getByRole("region", { name: "Orders" })).toBeTruthy();
    expect(screen.getByText("This week")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeTruthy();
  });

  it("draws only the title when nothing else is given", () => {
    render(
      <DataTableFrame title="Orders">
        <p>Rows</p>
      </DataTableFrame>,
    );

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("heading", { name: "Orders" })).toBeTruthy();
  });
});

describe("the sample's readers", () => {
  it("reads a whole, non-negative page count and refuses the rest", () => {
    expect(parsePageCount("12")).toBe(12);
    expect(parsePageCount(" ")).toBeUndefined();
    expect(parsePageCount("1.5")).toBeUndefined();
    expect(parsePageCount("-1")).toBeUndefined();
  });

  it("writes a value the section can hold and keeps the section otherwise", () => {
    const section = DOCUMENT_SECTIONS.at(0);
    if (section === undefined) throw new Error("the sample has sections");

    expect(withSectionValue(section, "target", 4).target).toBe(4);
    expect(withSectionValue(section, "target", 1.5)).toBe(section);
  });
});
