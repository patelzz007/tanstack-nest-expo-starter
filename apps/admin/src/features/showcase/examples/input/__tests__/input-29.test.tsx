// @vitest-environment jsdom
// The volume slider reads its new position back beside its label.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { Input29Example } from "@/features/showcase/examples/input/input-29";

import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

afterEach((): void => {
  cleanup();
});

describe("Input29Example", (): void => {
  it("shows the volume the slider is moved to", (): void => {
    render(<Input29Example />, { wrapper: UiKitTestProviders });

    fireEvent.change(screen.getByLabelText("Volume"), { target: { value: "70" } });

    expect(screen.getByText("70")).toBeTruthy();
  });
});
