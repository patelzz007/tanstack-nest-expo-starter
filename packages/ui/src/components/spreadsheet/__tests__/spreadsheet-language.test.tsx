// The Spreadsheet in the language on screen (#51, plan 12.4): its tools, its announcements, its validation refusals
// and its formula errors come from the pack; a consumer's `labels` still win; without a provider, English.

import { staticGridPlatform } from "@repo/ui-kit-logic";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { ServedSpreadsheet, type ServedSpreadsheetProps } from "../../../../test/served-spreadsheet";
import { cell, COLUMNS, counterIds, grid, type Line, status, useViewport } from "./spreadsheet-fixtures";

useViewport();

const ROWS: readonly Line[] = [
  { id: "rent", item: "Rent", amount: 1200 },
  { id: "zero", item: "Zero", amount: 0 },
  { id: "ratio", item: "Ratio", amount: "=B1/B2" },
];

/** A Spreadsheet of the rows under the pack of `language`. */
function renderInLanguage(language: "ms" | "zh-Hans" | "ta", overrides: Partial<ServedSpreadsheetProps<Line>> = {}): void {
  render(
    <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS[language]}>
      <ServedSpreadsheet<Line>
        rows={ROWS}
        columns={COLUMNS}
        getRowId={(line) => line.id}
        platform={staticGridPlatform("other")}
        ids={counterIds()}
        {...overrides}
      />
    </UiKitLabelsProvider>,
  );
}

describe("the Spreadsheet's words", () => {
  it("name the grid and its tools in the pack's words", () => {
    const words = UI_KIT_LANGUAGE_PACKS.ms.dataGrid.spreadsheet;
    renderInLanguage("ms");
    expect(grid()).toHaveAccessibleName(words.grid);
    expect(screen.getByRole("group", { name: words.toolbar })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: words.undo })).toBeInTheDocument();
  });

  it("refuse a value and announce a commit in the pack's words", async () => {
    const words = UI_KIT_LANGUAGE_PACKS["zh-Hans"].dataGrid.spreadsheet;
    const user = userEvent.setup();
    renderInLanguage("zh-Hans");
    await user.click(cell("B1"));
    await user.keyboard("abc{Enter}");
    const message = words.refusal("not-a-number", {
      id: "amount",
      label: "Amount",
      type: "number",
      readOnly: false,
      formulas: true,
      format: null,
    });
    expect(screen.getByRole("textbox", { name: words.cellEditor("B1") })).toHaveAccessibleDescription(message);
    expect(status()).toBe(message);
    await user.keyboard("{Control>}a{/Control}12{Enter}");
    expect(status()).toBe(words.edited("B1"));
  });

  it("explain a formula error in the pack's words", () => {
    renderInLanguage("ta");
    expect(cell("B3")).toHaveAttribute("title", UI_KIT_LANGUAGE_PACKS.ta.dataGrid.spreadsheet.errorReason("divide-by-zero"));
  });

  it("keep a consumer's own words over the pack's", () => {
    renderInLanguage("ms", { labels: { toolbar: "Alat belanjawan" } });
    expect(screen.getByRole("group", { name: "Alat belanjawan" })).toBeInTheDocument();
  });
});
