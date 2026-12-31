// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { Item4Example } from "@/features/showcase/examples/item/item-4";
import { Item9Example } from "@/features/showcase/examples/item/item-9";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

describe("Item gallery interactions", (): void => {
  installJsdomUiShims();

  it("links each navigation row to its route", (): void => {
    render(<Item4Example />, { wrapper: UiKitTestProviders });

    expect(screen.getByRole("link", { name: /Profile/ }).getAttribute("href")).toBe("/account/profile");
    expect(screen.getByRole("link", { name: /Security/ }).getAttribute("href")).toBe("/account/security");
    expect(screen.getByRole("link", { name: /Activity/ }).getAttribute("href")).toBe("/analytics");
  });

  it("opens a member's actions menu from its row", async (): Promise<void> => {
    render(<Item9Example />, { wrapper: UiKitTestProviders });
    const [firstTrigger] = screen.getAllByRole("button", { name: "Actions" });

    expect(screen.queryByRole("menuitem", { name: "Change Role" })).toBeNull();
    fireEvent.click(firstTrigger ?? document.body);

    expect((await screen.findByRole("menuitem", { name: "Change Role" })).textContent).toBe("Change Role");
    expect(screen.getByRole("menuitem", { name: "Remove" }).textContent).toBe("Remove");
  });
});
