// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { Bubble6Example } from "@/features/showcase/examples/bubble/bubble-6";

import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

describe("Bubble6Example", (): void => {
  it("answers the picked option with the reply that option earns and drops the choices", (): void => {
    render(<Bubble6Example />, { wrapper: UiKitTestProviders });
    expect(screen.getByRole("link", { name: "Open the failed invoice log" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Hold them until I check the addresses" }));

    expect(screen.getByText("Held. Neither invoice sends until you confirm the addresses.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry both invoices now" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Open the failed invoice log" })).toBeNull();
  });
});
