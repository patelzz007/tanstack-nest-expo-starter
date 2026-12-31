// @vitest-environment jsdom
// The switcher menus: the workspace switcher shows the workspace picked from its list, and the account menu's
// presence submenu marks the status picked and shows it on the menu.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { DropdownMenu10Example } from "@/features/showcase/examples/dropdown-menu/dropdown-menu-10";
import { DropdownMenu14Example } from "@/features/showcase/examples/dropdown-menu/dropdown-menu-14";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

afterEach((): void => {
  cleanup();
});

function click(element: HTMLElement): void {
  act((): void => {
    fireEvent.click(element);
  });
}

describe("dropdown menu examples, used", () => {
  installJsdomUiShims();

  it("shows the workspace picked from the switcher", () => {
    render(<DropdownMenu10Example />, { wrapper: UiKitTestProviders });
    const trigger = screen.getByRole("button", { name: /Design Studio/u });

    click(trigger);
    click(screen.getByRole("menuitem", { name: /Alex Wong/u }));

    expect(trigger.textContent).toContain("Alex Wong");
  });

  it("marks the presence status picked from the account menu", () => {
    render(<DropdownMenu14Example />, { wrapper: UiKitTestProviders });

    click(screen.getByRole("button", { name: /shadcn/u }));
    click(screen.getByRole("menuitem", { name: /Available/u }));
    click(screen.getByRole("menuitem", { name: /Busy/u }));

    // The presence submenu's own row now names the picked status.
    const presence = screen
      .getAllByRole("menuitem")
      .find((item: HTMLElement): boolean => item.getAttribute("aria-haspopup") === "menu");
    expect(presence?.textContent).toContain("Busy");
  });
});
