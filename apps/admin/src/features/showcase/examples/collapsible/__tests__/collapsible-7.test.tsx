// @vitest-environment jsdom
// The API keys list: a key's menu is named after its key, copies the key and says so on the same row, and deletes
// that key alone.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { Collapsible7Example } from "@/features/showcase/examples/collapsible/collapsible-7";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

afterEach((): void => {
  cleanup();
});

function openMenu(name: string): void {
  act((): void => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

describe("Collapsible7Example", () => {
  installJsdomUiShims();

  it("copies a key from its menu and marks it copied", async () => {
    render(<Collapsible7Example />, { wrapper: UiKitTestProviders });

    openMenu("Actions for the Production key");
    await act(async (): Promise<void> => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Copy key" }));
      await Promise.resolve();
    });

    openMenu("Actions for the Production key");
    expect(await screen.findByRole("menuitem", { name: "Copied" })).toBeTruthy();
  });

  it("deletes only the key whose menu was used", async () => {
    render(<Collapsible7Example />, { wrapper: UiKitTestProviders });

    openMenu("Actions for the Development key");
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));

    expect(screen.queryByRole("button", { name: "Actions for the Development key" })).toBeNull();
    expect(screen.getByRole("button", { name: "Actions for the Production key" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Actions for the Staging key" })).toBeTruthy();
  });
});
