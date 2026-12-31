// @vitest-environment jsdom
// The nested navigation: a folder opens to show its pages, and pressing a page marks it as the current one.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { Collapsible9Example } from "@/features/showcase/examples/collapsible/collapsible-9";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

afterEach((): void => {
  cleanup();
});

/** The row element that carries `data-active` for a page name. */
function pageRow(name: string): HTMLElement {
  const row = screen.getByText(name).closest<HTMLElement>("[data-active]");
  if (row === null) {
    throw new Error(`"${name}" is a page row`);
  }
  return row;
}

describe("Collapsible9Example", () => {
  installJsdomUiShims();

  it("marks a page as current when it is pressed", () => {
    render(<Collapsible9Example />, { wrapper: UiKitTestProviders });
    expect(pageRow("Billing").getAttribute("data-active")).toBe("false");

    act((): void => {
      fireEvent.click(pageRow("Billing"));
    });

    expect(pageRow("Billing").getAttribute("data-active")).toBe("true");
  });
});
