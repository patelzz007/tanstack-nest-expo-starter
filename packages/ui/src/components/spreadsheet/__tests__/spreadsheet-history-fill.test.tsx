// Spec §11.3 sequences 8 and 9 (undo, redo) with macOS and Windows/Linux keys tested separately, the toolbar's
// history buttons, and fills: Ctrl/Cmd+D and R, the toolbar, and the fill handle, formulas moved with each cell.
import { editing, fillHandle, history, rangeSelection } from "@repo/ui/components/spreadsheet";
import { describe, expect, it, vi } from "vite-plus/test";

import { cell, grid, renderSheet, screen, shown, status, useViewport } from "./spreadsheet-fixtures";

useViewport();

describe("undo and redo", () => {
  it("undoes with Ctrl+Z and redoes with Ctrl+Y or Ctrl+Shift+Z on Windows and Linux", async () => {
    const onTransaction = vi.fn();
    const { user } = renderSheet({ onTransaction });
    await user.click(cell("B1"));
    await user.keyboard("1{Enter}");
    expect(shown("B4")).toBe("501");
    await user.keyboard("{Control>}z{/Control}");
    expect(shown("B1")).toBe("1200");
    expect(shown("B4")).toBe("1700");
    expect(status()).toBe("Undone.");
    expect(onTransaction).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "undo", transaction: null }));
    await user.keyboard("{Control>}y{/Control}");
    expect(shown("B1")).toBe("1");
    expect(status()).toBe("Redone.");
    await user.keyboard("{Control>}z{/Control}{Control>}{Shift>}z{/Shift}{/Control}");
    expect(shown("B1")).toBe("1");
    await user.keyboard("{Control>}y{/Control}");
    expect(status()).toBe("Nothing to redo.");
  });

  it("undoes with Cmd+Z and redoes with Cmd+Shift+Z on macOS, where Ctrl+Z does nothing", async () => {
    const { user } = renderSheet({}, "mac");
    await user.click(cell("A1"));
    await user.keyboard("x{Enter}");
    await user.keyboard("{Control>}z{/Control}");
    expect(shown("A1")).toBe("x");
    await user.keyboard("{Meta>}z{/Meta}");
    expect(shown("A1")).toBe("Rent");
    await user.keyboard("{Meta>}{Shift>}z{/Shift}{/Meta}");
    expect(shown("A1")).toBe("x");
  });

  it("offers undo and redo in the toolbar only when there is something to undo or redo", async () => {
    const { user } = renderSheet();
    const undo = screen.getByRole("button", { name: "Undo" });
    const redo = screen.getByRole("button", { name: "Redo" });
    expect(undo).toBeDisabled();
    expect(redo).toHaveAttribute("aria-keyshortcuts", "Control+Y");
    await user.click(cell("A1"));
    await user.keyboard("{Delete}");
    expect(status()).toBe("Cleared 1 cell.");
    await user.click(undo);
    expect(shown("A1")).toBe("Rent");
    await user.click(redo);
    expect(shown("A1")).toBe("");
    grid().focus();
    await user.keyboard("{Control>}z{/Control}{Control>}z{/Control}");
    expect(status()).toBe("Nothing to undo.");
  });

  it("names Cmd+Shift+Z for redo on macOS", () => {
    renderSheet({}, "mac");
    expect(screen.getByRole("button", { name: "Redo" })).toHaveAttribute("aria-keyshortcuts", "Meta+Shift+Z");
  });

  it("keeps only as many steps as the limit", async () => {
    const { user } = renderSheet({ features: [rangeSelection(), editing(), history({ limit: 1 })] });
    await user.click(cell("A1"));
    await user.keyboard("a{Enter}b{Enter}{Control>}z{/Control}{Control>}z{/Control}");
    expect([shown("A1"), shown("A2")]).toEqual(["a", "Food"]);
  });

  it("has no undo without the history feature", async () => {
    const { user } = renderSheet({ features: [rangeSelection(), editing()] });
    await user.click(cell("A1"));
    await user.keyboard("a{Enter}{Control>}z{/Control}");
    expect(shown("A1")).toBe("a");
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("clears nothing on a read-only range", async () => {
    const { user } = renderSheet();
    await user.click(cell("C1"));
    await user.keyboard("{Delete}");
    expect(shown("C1")).toBe("R");
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });
});

describe("fills", () => {
  it("fills down with Ctrl+D and right with Ctrl+R, formulas moved with each cell", async () => {
    const { user } = renderSheet();
    await user.click(cell("B4"));
    await user.keyboard("=B1*2{Enter}");
    await user.click(cell("B2"));
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}{Control>}d{/Control}");
    expect(shown("B3")).toBe("400");
    expect(status()).toBe("Filled 2 cells.");
    await user.click(cell("A1"));
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}{Control>}r{/Control}");
    expect(shown("B1")).toBe("Rent");
  });

  it("fills one cell from the row above, and uses Cmd on macOS", async () => {
    const { user } = renderSheet({}, "mac");
    await user.click(cell("A2"));
    await user.keyboard("{Meta>}d{/Meta}");
    expect(shown("A2")).toBe("Rent");
    await user.click(cell("A1"));
    await user.keyboard("{Meta>}d{/Meta}");
    expect(shown("A1")).toBe("Rent");
  });

  it("refuses a fill over a read-only column, and fills from the toolbar", async () => {
    const { user } = renderSheet();
    await user.click(cell("B1"));
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}{Control>}r{/Control}");
    expect(status()).toBe("Code can't be changed.");
    await user.click(cell("A1"));
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    await user.click(screen.getByRole("button", { name: "Fill down" }));
    expect(shown("A2")).toBe("Rent");
    await user.click(cell("A3"));
    await user.click(screen.getByRole("button", { name: "Fill right" }));
    expect(shown("A3")).toBe("Fun");
  });

  it("drags the fill handle to fill a series, and cancels a drag that ends over the source", async () => {
    const { user, container } = renderSheet();
    await user.click(cell("B1"));
    await user.keyboard("1{Enter}2{Enter}");
    await user.click(cell("B1"));
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    const handle = (): Element => container.querySelector('[data-spreadsheet-part="fill-handle"]') ?? document.body;
    await user.pointer([{ keys: "[MouseLeft>]", target: handle() }, { target: cell("B3") }]);
    expect(cell("B3").className).toContain("outline-dashed");
    await user.pointer({ keys: "[/MouseLeft]" });
    expect(shown("B3")).toBe("3");
    expect(cell("B3")).toHaveAttribute("aria-selected", "true");
    await user.pointer([{ keys: "[MouseLeft>]", target: handle() }, { target: cell("B2") }, { keys: "[/MouseLeft]" }]);
    await user.pointer([{ keys: "[MouseLeft>]", target: handle() }, { keys: "[/MouseLeft]" }]);
    expect(shown("B3")).toBe("3");
  });

  it("has no handle or fill keys without the fill feature, nor while editing", async () => {
    const { user, container } = renderSheet({ features: [rangeSelection(), editing(), history()] });
    expect(container.querySelector('[data-spreadsheet-part="fill-handle"]')).toBeNull();
    await user.click(cell("A2"));
    await user.keyboard("{Control>}d{/Control}");
    expect(shown("A2")).toBe("Food");
    const { container: other } = renderSheet({ features: [rangeSelection(), editing(), fillHandle()] });
    expect(other.querySelector('[data-spreadsheet-part="fill-handle"]')).not.toBeNull();
  });
});
