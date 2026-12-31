// @vitest-environment jsdom
// The alert dialogs whose action button closes them by hand (the base action does not close on its own): open each one
// from its trigger, press the action, and the dialog is gone.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { AlertDialog6Example } from "@/features/showcase/examples/alert-dialog/alert-dialog-6";
import { AlertDialog14Example } from "@/features/showcase/examples/alert-dialog/alert-dialog-14";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

afterEach((): void => {
  cleanup();
});

describe("Alert dialogs closed by their action", (): void => {
  installJsdomUiShims();

  it("6: the nested alert closes on Continue and leaves its parent dialog open", async (): Promise<void> => {
    render(<AlertDialog6Example />, { wrapper: UiKitTestProviders });

    fireEvent.click(screen.getByRole("button", { name: "Open Dialog" }));
    fireEvent.click(await screen.findByRole("button", { name: "Open Alert Dialog" }));
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));

    await waitFor((): void => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
    expect(screen.getByRole("dialog", { name: "Alert Dialog Example" })).toBeTruthy();
  });

  it("14: the security audit closes on Start Deep Audit", async (): Promise<void> => {
    render(<AlertDialog14Example />, { wrapper: UiKitTestProviders });

    fireEvent.click(screen.getByRole("button", { name: "Advanced Security Check" }));
    fireEvent.click(await screen.findByRole("button", { name: "Start Deep Audit" }));

    await waitFor((): void => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
  });
});
