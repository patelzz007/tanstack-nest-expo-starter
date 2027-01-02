import type { GridCommandResult } from "@repo/ui-kit-logic";
// Several sheets with cross-sheet references (answer 32), the tabs, formats and conditional formatting, the status
// bar, density, labels and warnings.
import {
  editing,
  formatting,
  formulas,
  rangeSelection,
  workbookColumn,
  type SpreadsheetColumn,
} from "@repo/ui/components/spreadsheet";
import { describe, expect, it, vi } from "vite-plus/test";

import { cell, renderSheet, screen, shown, status, useViewport, within } from "./spreadsheet-fixtures";
import type { Line } from "./spreadsheet-fixtures";

useViewport();

const RATES = {
  id: "rates",
  name: "Rates",
  columns: [workbookColumn("rate", { label: "Rate", formulas: true })],
  rows: [
    { rowId: "tax", values: [{ columnId: "rate", value: 0.1 }] },
    { rowId: "taxed", values: [{ columnId: "rate", value: "=Sheet1!B4*(1+A1)" }] },
  ],
};

describe("sheets", () => {
  it("switches sheets, whose formulas read the others and recalculate", async () => {
    const onActiveSheetChange = vi.fn();
    const { user } = renderSheet({ sheets: [RATES], onActiveSheetChange });
    const tabs = screen.getByRole("tablist", { name: "Sheets" });
    expect(
      within(tabs)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["Sheet1", "Rates"]);
    await user.click(cell("B1"));
    await user.keyboard("0{Enter}");
    await user.click(within(tabs).getByRole("tab", { name: "Rates" }));
    expect(onActiveSheetChange).toHaveBeenCalledWith("rates", { slice: "activeSheet", source: "user" });
    expect(within(tabs).getByRole("tab", { name: "Rates" })).toHaveAttribute("aria-selected", "true");
    expect(shown("A2")).toBe("550");
    await user.click(within(tabs).getByRole("tab", { name: "Rates" }));
    expect(shown("A1")).toBe("0.1");
  });

  it("moves between tabs with the arrows, Home and End, mirrored right to left", async () => {
    const { user } = renderSheet({ sheets: [RATES] });
    const first = screen.getByRole("tab", { name: "Sheet1" });
    const second = screen.getByRole("tab", { name: "Rates" });
    first.focus();
    await user.keyboard("{ArrowRight}");
    expect(second).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(first).toHaveFocus();
    await user.keyboard("{ArrowLeft}{Home}");
    expect(first).toHaveFocus();
    await user.keyboard("{End}{Enter}");
    expect(second).toHaveAttribute("aria-selected", "true");
    await user.keyboard("a");
  });

  it("adds, renames and removes sheets, refusing a taken name, a bad name and the last sheet", async () => {
    const { user } = renderSheet();
    await user.click(screen.getByRole("button", { name: "Add sheet" }));
    expect(status()).toBe("Added Sheet2.");
    expect(screen.getByRole("tab", { name: "Sheet2" })).toHaveAttribute("aria-selected", "true");
    expect(shown("J1")).toBe("");
    expect(screen.getByRole("grid")).toHaveAttribute("aria-rowcount", "51");
    await user.click(cell("A1"));
    await user.keyboard("=Sheet1!B4{Enter}");
    expect(shown("A1")).toBe("1700");
    await user.click(screen.getByRole("button", { name: "Actions for Sheet2" }));
    await user.click(await screen.findByRole("menuitem", { name: "Rename" }));
    const input = screen.getByRole("textbox", { name: "Sheet name" });
    await user.clear(input);
    await user.keyboard("sheet1{Enter}");
    expect(status()).toBe("Another sheet has that name.");
    await user.clear(input);
    await user.keyboard("a/b{Enter}");
    expect(status()).toMatch(/Use 1 to 31 characters/u);
    await user.clear(input);
    await user.keyboard("Plan{Enter}");
    expect(status()).toBe("Renamed the sheet Plan.");
    await user.dblClick(screen.getByRole("tab", { name: "Sheet1" }));
    await user.keyboard("{Escape}");
    await user.dblClick(screen.getByRole("tab", { name: "Sheet1" }));
    await user.keyboard("Data");
    await user.click(cell("A1"));
    expect(screen.getByRole("tab", { name: "Sheet1" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Plan" }));
    await user.click(screen.getByRole("button", { name: "Actions for Plan" }));
    await user.click(await screen.findByRole("menuitem", { name: "Remove" }));
    expect(status()).toBe("Removed Plan.");
    expect(screen.getByRole("tab", { name: "Sheet1" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("button", { name: "Actions for Sheet1" }));
    await user.click(await screen.findByRole("menuitem", { name: "Remove" }));
    expect(status()).toBe("A workbook keeps at least one sheet.");
  });

  it("goes to a cell on another sheet from the name box", async () => {
    const { user } = renderSheet({ sheets: [RATES] });
    const nameBox = screen.getByRole("combobox", { name: "Name box" });
    await user.clear(nameBox);
    await user.keyboard("Rates!A2{Enter}");
    expect(screen.getByRole("tab", { name: "Rates" })).toHaveAttribute("aria-selected", "true");
    expect(nameBox).toHaveValue("A2");
  });

  it("keeps a removed sheet's tab out, and a sheet with unsaved changes in", async () => {
    const port = { execute: (): Promise<GridCommandResult> => new Promise(() => undefined) };
    const { user } = renderSheet({ sheets: [RATES], commandPort: port });
    await user.click(cell("A1"));
    await user.keyboard("x{Enter}");
    await user.click(screen.getByRole("button", { name: "Actions for Sheet1" }));
    await user.click(await screen.findByRole("menuitem", { name: "Remove" }));
    expect(status()).toBe("Wait until the sheet's changes are saved.");
    await user.click(screen.getByRole("tab", { name: "Rates" }));
    await user.click(screen.getByRole("button", { name: "Actions for Rates" }));
    await user.click(await screen.findByRole("menuitem", { name: "Remove" }));
    expect(screen.queryByRole("tab", { name: "Rates" })).toBeNull();
  });

  it("shows only switching tabs without the sheets feature, and none for one sheet", () => {
    renderSheet({ features: [rangeSelection(), editing()], sheets: [RATES] });
    expect(screen.queryByRole("button", { name: "Add sheet" })).toBeNull();
    expect(screen.getAllByRole("tab")).toHaveLength(2);
  });

  it("controls the active sheet", () => {
    renderSheet({ sheets: [RATES], activeSheet: "rates", state: { activeSheet: "data" } });
    expect(screen.getByRole("tab", { name: "Rates" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("formats", () => {
  it("formats the selection from the menu: number, currency, percent, date, general, and negative styles", async () => {
    const { user } = renderSheet({ features: [rangeSelection(), editing(), formatting({ currency: "MYR" })] });
    await user.click(cell("B1"));
    const pick = async (name: string): Promise<void> => {
      await user.click(screen.getByRole("button", { name: "Number format" }));
      await user.click(await screen.findByRole("menuitem", { name }));
    };
    await pick("Number");
    expect(shown("B1")).toBe("1,200.00");
    await pick("Currency");
    expect(shown("B1")).toBe("MYR 1,200.00");
    await pick("Percent");
    expect(shown("B1")).toBe("120,000%");
    await pick("Date");
    expect(shown("B1")).toBe("Apr 15, 1973");
    await pick("General");
    expect(shown("B1")).toBe("1200");
    await user.click(cell("B1"));
    await user.keyboard("-3{Enter}");
    await user.click(cell("B1"));
    await pick("(1,234.10)");
    expect(shown("B1")).toBe("(3.00)");
    await pick("Currency");
    await pick("-1,234.10 in red");
    expect(shown("B1")).toBe("-MYR 3.00");
    expect(cell("B1").className).toMatch(/destructive|danger/u);
    await pick("-1,234.10");
    expect(shown("B1")).toBe("-MYR 3.00");
    expect(cell("B1").className).not.toMatch(/text-destructive/u);
  });

  it("formats columns, falls back to USD for an unknown currency, and warns about a format that is not valid", async () => {
    const columns: SpreadsheetColumn<Line>[] = [
      { id: "item", header: "Item", accessor: () => "x", format: { type: "currency", currency: "us" } },
      { id: "amount", header: "Amount", accessor: () => 1.5, format: { type: "currency", currency: "MYR" } },
      { id: "odd", header: "Odd", accessor: () => 2.5, format: { type: "currency", currency: "ZZZ" } },
    ];
    const { user, warnings } = renderSheet({
      columns,
      features: [rangeSelection(), editing(), formatting({ currency: "nope" })],
    });
    expect(warnings.list()).toContainEqual(expect.objectContaining({ code: "invalid-option", subject: "item" }));
    expect(shown("B1")).toBe("MYR 1.50");
    expect(shown("C1")).toBe("2.5");
    expect(cell("C1")).toHaveAttribute("aria-invalid", "true");
    await user.click(cell("A1"));
    await user.click(screen.getByRole("button", { name: "Number format" }));
    await user.click(await screen.findByRole("menuitem", { name: "Currency" }));
    expect(shown("A1")).toBe("x");
    await user.click(cell("B1"));
    await user.click(screen.getByRole("button", { name: "Number format" }));
    await user.click(await screen.findByRole("menuitem", { name: "Currency" }));
    expect(shown("B1")).toBe("$1.50");
  });

  it("styles cells by conditional rules on the records' sheet, and warns about rules it cannot use", () => {
    const { warnings } = renderSheet({
      features: [
        rangeSelection(),
        formatting({
          rules: [
            {
              id: "big",
              columnId: "amount",
              condition: { kind: "threshold", operator: "gt", value: 1000 },
              style: { tone: "danger" },
            },
            {
              id: "ghost",
              columnId: "nowhere",
              condition: { kind: "threshold", operator: "gt", value: 1 },
              style: { tone: "danger" },
            },
          ],
        }),
      ],
      sheets: [RATES],
    });
    expect(cell("B1").className).toMatch(/destructive|danger/u);
    expect(cell("B2").className).not.toMatch(/text-destructive/u);
    expect(warnings.list()).toContainEqual(expect.objectContaining({ subject: "conditional-formatting" }));
  });

  it("shows text in a number format as it is", () => {
    const columns: SpreadsheetColumn<Line>[] = [
      { id: "amount", header: "Amount", accessor: () => "abc", format: { type: "number" } },
    ];
    renderSheet({ columns, features: [rangeSelection(), formulas()] });
    expect(shown("A1")).toBe("abc");
  });
});

describe("the status bar", () => {
  it("counts the selection and adds up its numbers exactly", async () => {
    const { user } = renderSheet();
    await user.click(cell("B1"));
    expect(screen.queryByText("Count")).toBeNull();
    await user.keyboard("{Shift>}{ArrowDown}{ArrowDown}{ArrowDown}{/Shift}");
    expect(screen.getByLabelText("Selection summary")).toHaveTextContent("Count4Sum3,400Average850Min100Max1,700");
    await user.click(cell("A1"));
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    expect(screen.getByLabelText("Selection summary")).toHaveTextContent("Count2");
  });

  it("writes fractions and negatives in the locale", async () => {
    const { user } = renderSheet({ locale: "de-DE" });
    await user.click(cell("B1"));
    await user.keyboard("-1234.5{Enter}");
    await user.click(cell("B1"));
    expect(screen.getByLabelText("Selection summary")).toHaveTextContent("Sum-1.234,5");
  });

  it("does not add up more than 100,000 cells", async () => {
    // A server page holds 1,000 records at most, so the big range is on a sheet of the workbook's own.
    const columns = ["a", "b", "c"].map((id) => workbookColumn(id, { label: id.toUpperCase() }));
    const rows = Array.from({ length: 40_000 }, (_, index) => ({
      rowId: `r${index}`,
      values: columns.map((column) => ({ columnId: column.id, value: 1 })),
    }));
    const { user } = renderSheet({ sheets: [{ id: "big", name: "Big", columns, rows }] });
    await user.click(screen.getByRole("tab", { name: "Big" }));
    await user.click(cell("A1"));
    await user.keyboard("{Control>}a{/Control}");
    expect(screen.getByText("Too many cells to add up")).toBeInTheDocument();
  });
});

describe("words and density", () => {
  it("takes the consumer's words and the density's row height", () => {
    renderSheet({ labels: { grid: "Budget", undo: "Annuler" }, density: "compact", "aria-label": undefined });
    expect(screen.getByRole("grid", { name: "Budget" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Annuler" })).toBeInTheDocument();
    expect(screen.getAllByRole("row").at(1)).toHaveStyle({ height: "28px" });
  });

  it("names the grid by aria-label", () => {
    renderSheet({ "aria-label": "Expenses", density: "spacious" });
    expect(screen.getByRole("grid", { name: "Expenses" })).toBeInTheDocument();
  });
});
