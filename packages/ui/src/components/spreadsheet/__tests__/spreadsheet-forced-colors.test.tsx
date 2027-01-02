// High contrast (#51, plan 12.3): a selected range keeps the system's selection colours under `forced-colors: active`,
// where its tint would be replaced by the reader's palette.
import { describe, expect, it } from "vite-plus/test";

import { cell, renderSheet, useViewport } from "./spreadsheet-fixtures";

useViewport();

describe("a selected range under forced colours", () => {
  it("is marked in Highlight and HighlightText", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    for (const address of ["A1", "A2"]) {
      expect(cell(address)).toHaveAttribute("aria-selected", "true");
      expect(cell(address)).toHaveClass("forced-colors:bg-[Highlight]", "forced-colors:text-[HighlightText]");
    }
    expect(cell("A3")).not.toHaveClass("forced-colors:bg-[Highlight]");
  });
});
