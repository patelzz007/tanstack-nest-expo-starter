// @vitest-environment jsdom
// The change review recipe, used: a row opens its before and after in the side panel (an added key has no before),
// and approving or rejecting every change empties the queue.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { CHANGES, DataTableRecipeChangeReview } from "@/features/showcase/examples/data-table/data-table-recipe-change-review";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

afterEach((): void => {
  cleanup();
});

describe("DataTableRecipeChangeReview, used", () => {
  installJsdomUiShims();

  it("shows an added key's missing before in the panel, then empties the queue", async () => {
    render(<DataTableRecipeChangeReview />, { wrapper: UiKitTestProviders });
    expect(screen.getByText(`${String(CHANGES.length)} waiting for review.`)).toBeTruthy();

    act((): void => {
      fireEvent.click(screen.getByText("plans.business.sso"));
    });
    await waitFor((): void => {
      expect(screen.getByText("(not set)")).toBeTruthy();
    });
    expect(screen.getByText("Proposed by Ben Ortega.")).toBeTruthy();
    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: "Close details" }));
    });
    await waitFor((): void => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    for (let left = CHANGES.length; left > 0; left -= 1) {
      const [approve] = screen.getAllByRole("button", { name: /^Approve/u });
      act((): void => {
        fireEvent.click(approve ?? document.body);
      });
    }
    await waitFor((): void => {
      expect(screen.getByText("Every change is reviewed.")).toBeTruthy();
    });
  });
});
