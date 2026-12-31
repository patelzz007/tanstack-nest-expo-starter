// @vitest-environment jsdom
// The API request bar: the method menu sets the method the trigger shows.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { InputGroup36Example } from "@/features/showcase/examples/input-group/input-group-36";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

afterEach((): void => {
  cleanup();
});

describe("InputGroup36Example", () => {
  installJsdomUiShims();

  it("sets the HTTP method picked from the menu", () => {
    render(<InputGroup36Example />, { wrapper: UiKitTestProviders });

    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: "HTTP method: GET" }));
    });
    act((): void => {
      fireEvent.click(screen.getByRole("menuitem", { name: "DELETE" }));
    });

    expect(screen.getByRole("button", { name: "HTTP method: DELETE" })).toBeTruthy();
  });
});
