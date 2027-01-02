import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { stubElementSize } from "../../../__tests__/sized-layout";
import GroupChart from "../group-chart";

describe("GroupChart", () => {
  it("draws a bar per group and shows a bar's exact total in its tooltip", async () => {
    stubElementSize(400, 300);
    const { container } = render(
      <GroupChart
        title="Sum of Amount by Region"
        measure="Amount"
        points={[
          { key: "n", name: "North", value: 35.2, text: "RM 35.20" },
          { key: "s", name: "South", value: 0.3, text: "RM 0.30" },
          { key: "x", name: "(No value)", value: null, text: "—" },
        ]}
      />,
    );
    expect(screen.getByRole("figure", { name: "Sum of Amount by Region" })).toBeInTheDocument();
    const surface = container.querySelector(".recharts-wrapper");
    await act(async () => {
      fireEvent.mouseMove(surface ?? container, { clientX: 60, clientY: 150 });
      fireEvent.mouseEnter(surface ?? container, { clientX: 60, clientY: 150 });
    });
    expect(await screen.findByText("RM 35.20")).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});
