// @vitest-environment jsdom
// The analytics examples on the new DataTable: footer totals, a pivot and grouping. Each draws its figures from the
// rows the API sends (on the analytics shim until the analytics track wires them), switches what it shows from its heading, passes an axe scan and logs nothing.
import { RegionalSaleRowSchema } from "@repo/contracts/showcase";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { DataTable25Example } from "@/features/showcase/examples/data-table/data-table-25";
import { DataTable31Example, getSaleId, pivotFor } from "@/features/showcase/examples/data-table/data-table-31";
import { DataTable32Example, groupingFor } from "@/features/showcase/examples/data-table/data-table-32";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { storedRows } from "../../../../../../test/showcase/stored-showcase-data";
import { renderSuspended } from "./data-table-examples-api";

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

/** The text of the row whose header cell starts with `header` (a sortable header adds its button's words), cells joined by " | ". */
function rowText(name: string, header: string): string {
  const row = within(screen.getByRole("table", { name }))
    .getAllByRole("row")
    .find((candidate): boolean => within(candidate).queryAllByRole("rowheader").at(0)?.textContent?.startsWith(header) === true);
  return row === undefined
    ? ""
    : within(row)
        .getAllByRole("cell")
        .map((cell): string => cell.textContent ?? "")
        .join(" | ");
}

describe("DataTable25Example: footer totals", () => {
  it("sums and averages the page budget under the rows", async () => {
    await renderSuspended(<DataTable25Example />, "Page budget");

    const footer = screen.getByRole("table", { name: "Page budget" }).querySelector("tfoot");
    expect(footer?.textContent).toContain("All sections");
    expect(footer?.textContent).toContain("Sum150");
    expect(footer?.textContent).toContain("Average18.75");
  });

  it("has no serious accessibility problem", async () => {
    const { container } = await renderSuspended(<DataTable25Example />, "Page budget");

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable31Example: a pivot", () => {
  const name = "Pivot of Region by Quarter";

  it("pivots the order lines into regions by quarters, in ringgit, with every total", async () => {
    await renderSuspended(<DataTable31Example />, "Pivot of Region by Quarter");

    expect(screen.getByText("48 order lines, pivoted")).toBeTruthy();
    expect(rowText(name, "East")).toBe("RM 1,665.00 | RM 1,800.00 | RM 1,935.00 | RM 2,070.00 | RM 7,470.00");
    expect(rowText(name, "Total")).toContain("RM 28,200.00");
  });

  it("recomputes every cell for another figure, and keeps the figure when its button is pressed again", async () => {
    await renderSuspended(<DataTable31Example />, "Pivot of Region by Quarter");

    fireEvent.click(screen.getByRole("button", { name: "Orders" }));
    // The API pivots again for the new figure.
    await waitFor(() => expect(rowText(name, "East")).toBe("3 | 3 | 3 | 3 | 12"));

    fireEvent.click(screen.getByRole("button", { name: "Orders" }));
    expect(screen.getByRole("button", { name: "Orders" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("orders the regions by their total from its header, and by name again for a figure that sort did not name", async () => {
    await renderSuspended(<DataTable31Example />, name);
    const regions = (): string[] =>
      within(screen.getByRole("table", { name }))
        .getAllByRole("rowheader")
        .map((cell): string => cell.textContent ?? "")
        .filter((text: string): boolean => ["East", "North", "South", "West"].includes(text));

    fireEvent.click(within(screen.getByRole("table", { name })).getByRole("button", { name: /^Sales/u }));
    await waitFor(() => expect(regions()).toEqual(["West", "East", "South", "North"]));
    fireEvent.click(screen.getByRole("button", { name: "Largest" }));
    await waitFor(() => expect(regions()).toEqual(["East", "North", "South", "West"]));
  });

  it("names each sale by its id", () => {
    const sale = storedRows("regional-sales", RegionalSaleRowSchema).at(0);

    expect(sale === undefined ? null : getSaleId(sale)).toBe(sale?.id);
  });

  it("writes the configuration of each figure with its own value name", () => {
    expect(pivotFor("max").values.at(0)).toMatchObject({ aggregations: ["max"], label: "Largest sale" });
  });

  it("has no serious accessibility problem", async () => {
    const { container } = await renderSuspended(<DataTable31Example />, "Pivot of Region by Quarter");

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable32Example: grouping", () => {
  it("groups by type, then by reviewer, then not at all", async () => {
    await renderSuspended(<DataTable32Example />, "Proposal sections");
    const table = (): HTMLElement =>
      screen.queryByRole("treegrid", { name: "Proposal sections" }) ?? screen.getByRole("table", { name: "Proposal sections" });

    expect(table().textContent).toContain("Type: Narrative");
    expect(table().textContent).toContain("Sum of Target: 185");

    fireEvent.click(screen.getByRole("button", { name: "Reviewer" }));
    // The API groups again for each choice.
    await waitFor(() => expect(table().textContent).toContain("Reviewer: Raj Patel"));

    fireEvent.click(screen.getByRole("button", { name: "No grouping" }));
    await waitFor(() => expect(table().textContent).not.toContain("Reviewer: Raj Patel"));

    fireEvent.click(screen.getByRole("button", { name: "No grouping" }));
    expect(screen.getByRole("button", { name: "No grouping" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("turns a choice into grouping levels", () => {
    expect(groupingFor("none")).toEqual([]);
    expect(groupingFor("type")).toEqual([{ column: "type" }]);
  });

  it("has no serious accessibility problem", async () => {
    const { container } = await renderSuspended(<DataTable32Example />, "Proposal sections");

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
