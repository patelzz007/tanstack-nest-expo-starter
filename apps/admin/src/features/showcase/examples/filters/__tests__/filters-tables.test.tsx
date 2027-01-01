// @vitest-environment jsdom
// The two filters examples that put a filter bar over a DataTable: the table shows the rows the query keeps, every
// column sorts from its header, the pipeline counts and totals what is kept, and both pass an axe scan.
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { Filters7Example } from "@/features/showcase/examples/filters/filters-7";
import { Filters10Example } from "@/features/showcase/examples/filters/filters-10";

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

/** The table's body rows. */
function bodyRows(): readonly HTMLElement[] {
  return within(screen.getByRole("table")).getAllByRole("row").slice(1);
}

/** Sorts by the column whose header reads `name`, and says which way it sorted. */
async function sortBy(user: UserEvent, name: string): Promise<string | null> {
  const header = screen.getByRole("columnheader", { name: new RegExp(`^${name}`, "u") });
  await user.click(within(header).getByRole("button"));
  return header.getAttribute("aria-sort");
}

interface TableExample {
  readonly name: string;
  readonly component: () => React.JSX.Element;
  readonly columns: readonly string[];
}

const EXAMPLES: readonly TableExample[] = [
  {
    name: "Filters7Example",
    component: Filters7Example,
    columns: ["Staff", "Occupation", "Priority", "Status", "Availability", "Location"],
  },
  { name: "Filters10Example", component: Filters10Example, columns: ["Account", "Stage", "Owner", "Seats", "Amount"] },
];

describe.each(EXAMPLES)("$name", ({ component: Example, columns }) => {
  it("shows five rows a page with no serious accessibility problem", async () => {
    render(<Example />, { wrapper: UiKitTestProviders });

    expect(bodyRows().length).toBeLessThanOrEqual(5);
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("sorts by every column from its header", async () => {
    const user = userEvent.setup();
    render(<Example />, { wrapper: UiKitTestProviders });

    for (const column of columns) {
      expect(await sortBy(user, column)).not.toBe("none");
    }
  });
});

describe("Filters7Example", () => {
  it("keeps only the statuses the seeded chip names", () => {
    render(<Filters7Example />, { wrapper: UiKitTestProviders });

    const statuses = bodyRows().map((row: HTMLElement): string => within(row).getAllByRole("cell").at(3)?.textContent ?? "");
    expect(statuses.every((status: string): boolean => status === "Active" || status === "Invited")).toBe(true);
  });
});

describe("Filters10Example", () => {
  it("counts and totals the deals the seeded query keeps", () => {
    render(<Filters10Example />, { wrapper: UiKitTestProviders });

    expect(screen.getByRole("region", { name: "Pipeline" }).textContent).toMatch(/\d+ of 14 deals/u);
    expect(screen.getByText("Filtered total").parentElement?.textContent).toMatch(/seats\$/u);
  });
});
