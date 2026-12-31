// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { InputGroup17Example } from "@/features/showcase/examples/input-group/input-group-17";
import { InputGroup35Example } from "@/features/showcase/examples/input-group/input-group-35";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

describe("Input Group gallery example interactions", (): void => {
  installJsdomUiShims();

  it("reveals and hides the password from the addon button", (): void => {
    render(<InputGroup35Example />, { wrapper: UiKitTestProviders });
    const input = screen.getByPlaceholderText("Enter password");
    expect(input.getAttribute("type")).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(input.getAttribute("type")).toBe("text");

    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(input.getAttribute("type")).toBe("password");
  });

  it("counts the characters typed into the description", (): void => {
    render(<InputGroup17Example />, { wrapper: UiKitTestProviders });

    fireEvent.change(screen.getByPlaceholderText("Description..."), { target: { value: "Hello" } });

    expect(screen.getByText("5/140 characters")).toBeTruthy();
  });
});
