// @vitest-environment jsdom
// The change review recipe used: a change opens in a side sheet with its before and after, and Approve or Reject in
// its row menu decide it, until nothing waits.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { CHANGES, DataTableRecipeChangeReview } from "@/features/showcase/examples/data-table/data-table-recipe-change-review";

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

/** Opens a row's actions menu and picks one of its items. */
async function pickRowAction(key: string, item: string): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: `Actions for ${key}` }));
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
}

describe("DataTableRecipeChangeReview", (): void => {
  it("shows an added key's missing before in its sheet, then closes it", async () => {
    render(<DataTableRecipeChangeReview />, { wrapper: UiKitTestProviders });

    fireEvent.click(screen.getByRole("button", { name: "Open plans.business.sso" }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText("(not set)")).toBeTruthy();
    expect(within(sheet).getByText("Proposed by Ben Ortega.")).toBeTruthy();

    fireEvent.click(within(sheet).getByRole("button", { name: "Close" }));
    await waitFor((): void => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("shows a removed key's missing after in its sheet", async () => {
    render(<DataTableRecipeChangeReview />, { wrapper: UiKitTestProviders });

    fireEvent.click(screen.getByRole("button", { name: "Open plans.starter.trialDays" }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText("30")).toBeTruthy();
    expect(within(sheet).getByText("(not set)")).toBeTruthy();
  });

  it("marks each row by its kind of change", () => {
    render(<DataTableRecipeChangeReview />, { wrapper: UiKitTestProviders });

    expect(screen.getByText("plans.starter.trialDays").closest("tr")?.getAttribute("data-status")).toBe("deleted");
    expect(screen.getByText("plans.business.sso").closest("tr")?.getAttribute("data-status")).toBe("saved");
    expect(screen.getByText("plans.team.price").closest("tr")?.getAttribute("data-status")).toBe("draft");
  });

  it("rejects one change and approves the rest from the row menu, until nothing waits", async () => {
    render(<DataTableRecipeChangeReview />, { wrapper: UiKitTestProviders });
    expect(screen.getByText(`${String(CHANGES.length)} waiting for review.`)).toBeTruthy();

    await pickRowAction("plans.team.price", "Reject");
    await waitFor((): void => {
      expect(screen.getByText(`${String(CHANGES.length - 1)} waiting for review.`)).toBeTruthy();
    });
    expect(screen.getByText("Rejected")).toBeTruthy();
    for (const change of CHANGES.slice(1)) {
      await pickRowAction(change.key, "Approve");
    }

    await waitFor((): void => {
      expect(screen.getByText("Every change is reviewed.")).toBeTruthy();
    });
    // A decided change offers nothing more.
    expect(screen.queryByRole("button", { name: /^Actions for/u })).toBeNull();
  });
});
