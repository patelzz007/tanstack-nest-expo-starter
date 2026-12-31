// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { Gantt2Example } from "@/features/showcase/examples/gantt/gantt-2";

import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

describe("Gantt example interactions", (): void => {
  installJsdomUiShims();

  it("steps the month timeline to the next period", (): void => {
    render(<Gantt2Example />, { wrapper: UiKitTestProviders });
    // Every example pins its clock to 17 June 2026.
    expect(screen.getByText("June 2026")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByText("July 2026")).toBeTruthy();
    expect(screen.queryByText("June 2026")).toBeNull();
  });
});
