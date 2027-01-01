// @vitest-environment jsdom
// The first example on the new DataTable, its frame and the sample's helpers: the table draws the sample, sorts from a
// header, pages five rows at a time, passes an axe scan and logs nothing.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { DataTable1Example } from "@/features/showcase/examples/data-table/data-table-1";
import { DataTableFrame } from "@/features/showcase/examples/data-table/data-table-frame";
import { parsePageCount } from "@/features/showcase/examples/data-table/data-table-sample";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderWithRows, STORED_SECTIONS } from "./data-table-examples-api";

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
  it("draws the first five sections under its heading", async () => {
    await renderWithRows(<DataTable1Example />);

    expect(screen.getByRole("region", { name: "Proposal sections" })).toBeTruthy();
    expect(firstCells()).toEqual(STORED_SECTIONS.slice(0, 5).map((section): string => section.header));
  });

  it("sorts by a header", async () => {
    await renderWithRows(<DataTable1Example />);

    fireEvent.click(screen.getByRole("button", { name: /^Section/u }));

    await waitFor(() => expect(firstCells().at(0)).toBe("Algorithms and machine learning"));
  });

  it("resizes a column from the keyboard on its header's edge", async () => {
    await renderWithRows(<DataTable1Example />);

    const handle = screen.getByRole("separator", { name: "Resize Section" });
    fireEvent.keyDown(handle, { key: "ArrowRight", shiftKey: true });

    expect(handle.getAttribute("aria-valuenow")).toBe("310");
  });

  it("pages to the next five", async () => {
    await renderWithRows(<DataTable1Example />);

    fireEvent.click(screen.getByRole("button", { name: /next/iu }));

    await waitFor(() => expect(firstCells().at(0)).toBe(STORED_SECTIONS.at(5)?.header));
  });

  it("has no serious accessibility problem", async () => {
    const { container } = await renderWithRows(<DataTable1Example />);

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
});
