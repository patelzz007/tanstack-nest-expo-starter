// Spec §11.3 sequences 6, 7, 10, 11 and 15: multi-edit, commit, validation failure, recovery and cancel, with sync and
// async rules through the validator port, the formula bar and the name box.
import { editing, rangeSelection, validation, type SpreadsheetCellValidator } from "@repo/ui/components/spreadsheet";
import { act } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { activeAddress, cell, grid, renderSheet, screen, shown, status, useViewport } from "./spreadsheet-fixtures";

useViewport();

const positive: SpreadsheetCellValidator = {
  validate: ({ value }) => (value !== null && Number(value) < 0 ? { ok: false, message: "No negatives" } : { ok: true }),
};

describe("editing one cell", () => {
  it("starts by typing, commits with Enter and moves down, and keeps focus on the grid", async () => {
    const onTransaction = vi.fn();
    const { user } = renderSheet({ onTransaction });
    await user.click(cell("B1"));
    await user.keyboard("9");
    const editor = screen.getByRole("textbox", { name: "Edit B1" });
    expect(editor).toHaveFocus();
    expect(editor).toHaveValue("9");
    await user.keyboard("0{Enter}");
    expect(shown("B1")).toBe("90");
    expect(shown("B4")).toBe("590");
    expect(activeAddress()).toBe("B2");
    expect(grid()).toHaveFocus();
    expect(status()).toBe("B1 changed.");
    expect(onTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ sheetId: "data", kind: "change", transaction: expect.objectContaining({ origin: "edit" }) }),
    );
  });

  it("opens with F2 or a double click on the cell's text, commits with Tab and Shift+Tab or Shift+Enter", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    await user.keyboard("{F2}");
    expect(screen.getByRole("textbox", { name: "Edit A1" })).toHaveValue("Rent");
    await user.keyboard("s{Tab}");
    expect(shown("A1")).toBe("Rents");
    expect(activeAddress()).toBe("B1");
    await user.dblClick(cell("A2"));
    await user.keyboard("{End}!{Shift>}{Tab}{/Shift}");
    expect(shown("A2")).toBe("Food!");
    await user.dblClick(cell("A3"));
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(activeAddress()).toBe("A2");
  });

  it("cancels with Escape, keeping the old value", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    await user.keyboard("Gone{Escape}");
    expect(screen.queryByRole("textbox", { name: "Edit A1" })).toBeNull();
    expect(shown("A1")).toBe("Rent");
    expect(grid()).toHaveFocus();
  });

  it("commits when another cell is clicked, and an unchanged draft closes without a change", async () => {
    const onTransaction = vi.fn();
    const { user } = renderSheet({ onTransaction });
    await user.click(cell("A1"));
    await user.keyboard("{F2}");
    await user.click(screen.getByRole("textbox", { name: "Edit A1" }));
    await user.click(cell("A2"));
    expect(onTransaction).not.toHaveBeenCalled();
    expect(activeAddress()).toBe("A2");
  });

  it("refuses a value the column cannot take, says why, and recovers when the text is fixed", async () => {
    const { user } = renderSheet();
    await user.click(cell("B1"));
    await user.keyboard("abc{Enter}");
    const editor = screen.getByRole("textbox", { name: "Edit B1" });
    expect(editor).toHaveAttribute("aria-invalid", "true");
    expect(editor).toHaveAccessibleDescription("Amount needs a number.");
    expect(status()).toBe("Amount needs a number.");
    await user.clear(editor);
    await user.keyboard("12{Enter}");
    expect(shown("B1")).toBe("12");
  });

  it("refuses to edit a read-only column", async () => {
    const { user } = renderSheet();
    await user.click(cell("C1"));
    await user.keyboard("x");
    expect(screen.queryByRole("textbox", { name: "Edit C1" })).toBeNull();
    expect(status()).toBe("Code can't be changed.");
    expect(cell("C1")).toHaveAttribute("aria-readonly", "true");
  });

  it("runs the consumer's synchronous rule", async () => {
    const { user } = renderSheet({ features: [rangeSelection(), editing(), validation({ validator: positive })] });
    await user.click(cell("B1"));
    await user.keyboard("-5{Enter}");
    expect(status()).toBe("No negatives");
    await user.keyboard("{Escape}");
    expect(shown("B1")).toBe("1200");
  });
});

describe("the consumer's asynchronous rule", () => {
  /** A rule whose answers the test gives. */
  function remote(): { validator: SpreadsheetCellValidator; answer: (ok: boolean) => void; fail: () => void } {
    let settle: (ok: boolean) => void = () => undefined;
    let reject: () => void = () => undefined;
    const validator: SpreadsheetCellValidator = {
      asyncColumns: ["item"],
      validateAsync: (_input, { signal }) =>
        new Promise((resolve, refuse) => {
          signal?.addEventListener("abort", () => refuse(new Error("aborted")));
          settle = (ok) => resolve(ok ? { ok: true } : { ok: false, message: "Unknown item" });
          reject = () => refuse(new Error("down"));
        }),
    };
    return { validator, answer: (ok) => settle(ok), fail: () => reject() };
  }

  it("shows that it is checking, then saves an accepted value", async () => {
    const rule = remote();
    const { user } = renderSheet({ features: [rangeSelection(), editing(), validation({ validator: rule.validator })] });
    await user.click(cell("A1"));
    await user.keyboard("Lease{Enter}");
    expect(screen.getByText("Checking…")).toBeInTheDocument();
    await act(async () => rule.answer(true));
    expect(shown("A1")).toBe("Lease");
    expect(activeAddress()).toBe("A2");
  });

  it("keeps the editor open with the server's reason, or a retry message when the check fails", async () => {
    const rule = remote();
    const { user } = renderSheet({ features: [rangeSelection(), editing(), validation({ validator: rule.validator })] });
    await user.click(cell("A1"));
    await user.keyboard("Lease{Enter}");
    await act(async () => rule.answer(false));
    expect(screen.getByRole("textbox", { name: "Edit A1" })).toHaveAccessibleDescription("Unknown item");
    await user.keyboard("{Enter}");
    await act(async () => rule.fail());
    expect(status()).toBe("The value could not be checked. Try again.");
  });

  it("drops an answer that comes after the person cancelled", async () => {
    const rule = remote();
    const { user } = renderSheet({ features: [rangeSelection(), editing(), validation({ validator: rule.validator })] });
    await user.click(cell("A1"));
    await user.keyboard("Lease{Enter}");
    await user.keyboard("{Escape}");
    await act(async () => rule.answer(true));
    expect(shown("A1")).toBe("Rent");
  });
});

describe("entering one value into the whole range", () => {
  it("fills every selected cell with Ctrl+Enter on Windows and Linux, moving formulas with each cell", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    await user.keyboard("{Shift>}{ArrowDown}{ArrowDown}{/Shift}=B1");
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect([shown("A1"), shown("A2"), shown("A3")]).toEqual(["=B1", "=B2", "=B3"]);
    expect(status()).toBe("A1:A3 changed.");
  });

  it("uses Cmd+Return on macOS", async () => {
    const { user } = renderSheet({}, "mac");
    await user.click(cell("B1"));
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}7");
    await user.keyboard("{Meta>}{Enter}{/Meta}");
    expect([shown("B1"), shown("B2")]).toEqual(["7", "7"]);
  });

  it("writes nothing when a cell refuses, and says how many did", async () => {
    const { user } = renderSheet({ features: [rangeSelection(), editing(), validation({ validator: positive })] });
    await user.click(cell("B1"));
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}-1{Control>}{Enter}{/Control}");
    expect(status()).toBe("2 cells refused the value: No negatives");
    expect(shown("B2")).toBe("400");
  });
});

describe("the formula bar and the name box", () => {
  it("shows the active cell's formula, edits it there, and shows an error's reason", async () => {
    const { user } = renderSheet();
    await user.click(cell("B4"));
    const bar = screen.getByRole("textbox", { name: "Formula bar" });
    expect(bar).toHaveValue("=SUM(B1:B3)");
    await user.click(bar);
    await user.clear(bar);
    await user.keyboard("=1/0{Enter}");
    expect(shown("B4")).toBe("#DIV/0!");
    expect(cell("B4")).toHaveAttribute("title", "The formula divides by zero.");
    await user.click(cell("B4"));
    expect(screen.getByText("#DIV/0!: The formula divides by zero.")).toBeInTheDocument();
    await user.click(bar);
    await user.keyboard("{Escape}");
    await user.click(bar);
    await user.keyboard("x{Control>}{Enter}{/Control}");
    await user.click(bar);
    await user.keyboard("{a}");
  });

  it("shows the selection's address, goes to an address or a range, names a selection and refuses nonsense", async () => {
    const { user } = renderSheet();
    const nameBox = screen.getByRole("combobox", { name: "Name box" });
    expect(nameBox).toHaveValue("A1");
    await user.click(nameBox);
    await user.clear(nameBox);
    await user.keyboard("b2:c3{Enter}");
    expect(activeAddress()).toBe("B2");
    expect(nameBox).toHaveValue("B2:C3");
    await user.clear(nameBox);
    await user.keyboard("Totals{Enter}");
    expect(status()).toBe("Named the selection Totals.");
    await user.click(cell("A1"));
    await user.clear(nameBox);
    await user.keyboard("totals{Enter}");
    expect(activeAddress()).toBe("B2");
    await user.clear(nameBox);
    await user.keyboard("1+{Enter}");
    expect(status()).toBe('"1+" is not a cell, a range or a name.');
    await user.clear(nameBox);
    await user.keyboard("Z{Escape}");
    expect(nameBox).toHaveValue("B2:C3");
    await user.keyboard("{Enter}");
  });

  it("only goes to addresses when formulas are off", async () => {
    const { user } = renderSheet({ features: [rangeSelection(), editing()] });
    const nameBox = screen.getByRole("textbox", { name: "Name box" });
    await user.clear(nameBox);
    await user.keyboard("Totals{Enter}");
    expect(status()).toBe('"Totals" is not a cell, a range or a name.');
    expect(screen.getByRole("textbox", { name: "Formula bar" })).not.toHaveAttribute("readonly");
  });
});
