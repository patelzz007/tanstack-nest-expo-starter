// The grid's less travelled paths: an empty sheet's headers, pointer moves off the cells, the editor's own clipboard
// events, a grid not yet measured, scrolling the row window, and the formula engine's configuration warnings.
import { formulas, rangeSelection } from "@repo/ui/components/spreadsheet";
import { fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { activeAddress, cell, grid, renderSheet, screen, shown, status, useViewport, type Line } from "./spreadsheet-fixtures";

useViewport();

const many: Line[] = Array.from({ length: 200 }, (_, index) => ({ id: `r${index}`, item: `Item ${index}`, amount: index }));

describe("the grid's edges", () => {
  it("ignores header and corner clicks on an empty sheet", async () => {
    const { user, container } = renderSheet({ data: [] });
    await user.click(container.querySelector('[data-spreadsheet-part="column-header"]') ?? document.body);
    await user.click(container.querySelector('[data-spreadsheet-part="corner"]') ?? document.body);
    expect(grid()).not.toHaveAttribute("aria-activedescendant");
  });

  it("keeps a drag's selection while the pointer crosses a header, and opens no editor on a header's double click", async () => {
    const { user, container } = renderSheet();
    const header = container.querySelector('[data-spreadsheet-part="column-header"]') ?? document.body;
    await user.pointer([{ keys: "[MouseLeft>]", target: cell("A1") }, { target: header }, { keys: "[/MouseLeft]" }]);
    expect(activeAddress()).toBe("A1");
    await user.dblClick(header);
    expect(screen.queryByRole("textbox", { name: /^Edit/u })).toBeNull();
  });

  it("leaves the editor's copy and cut to the text field", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    await user.keyboard("{F2}");
    const editor = screen.getByRole("textbox", { name: "Edit A1" });
    fireEvent.copy(editor, { clipboardData: { setData: vi.fn(), getData: () => "" } });
    fireEvent.cut(editor, { clipboardData: { setData: vi.fn(), getData: () => "" } });
    expect(editor).toHaveValue("Rent");
  });

  it("pages by its own height before the browser has measured it", async () => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(0);
    const { user } = renderSheet({ data: many, height: 360 });
    grid().focus();
    await user.keyboard("{PageDown}");
    expect(screen.getByRole("combobox", { name: "Name box" })).toHaveValue("A10");
  });

  it("draws the rows scrolled into view", () => {
    renderSheet({ data: many });
    fireEvent.scroll(grid(), { target: { scrollTop: 3600 } });
    expect(shown("A100")).toBe("Item 99");
  });

  it("pastes nothing over cells that already hold the text", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    await user.paste("Rent");
    expect(status()).toBe("Pasted 0 cells.");
  });

  it("warns about a name the formula engine cannot use", () => {
    const { warnings } = renderSheet({
      features: [rangeSelection(), formulas({ names: [{ name: "1bad", sheetId: "data", reference: "A1" }] })],
    });
    expect(warnings.list()).toContainEqual(expect.objectContaining({ code: "invalid-option" }));
  });
});
