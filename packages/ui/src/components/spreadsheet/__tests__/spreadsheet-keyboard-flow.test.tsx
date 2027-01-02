// A Spreadsheet task from the keyboard alone (#51, plan 12.3; spec §11.6): Tab into the grid, refuse a value and fix
// it, fill down, undo, paste, and Tab out. The status region is polite and says each step once; a refused value is
// described on its editor; nothing traps focus, and axe passes at the end.
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../test/axe";
import { activeAddress, grid, renderSheet, screen, shown, useViewport, waitFor, within } from "./spreadsheet-fixtures";

useViewport();

describe("a Spreadsheet from the keyboard alone", () => {
  it("edits, refuses and fixes, fills, undoes and pastes, saying each step once", async () => {
    const { user, container } = renderSheet();
    const region = container.querySelector<HTMLElement>('[role="status"][aria-live="polite"]');
    if (region === null) throw new Error("no status region");
    const said: string[] = [];
    const observer = new MutationObserver((): void => {
      if (region.textContent !== "") said.push(region.textContent);
    });
    observer.observe(region, { childList: true, characterData: true, subtree: true });

    for (let press = 0; press < 20 && document.activeElement !== grid(); press += 1) await user.tab();
    expect(grid()).toHaveFocus();
    await user.keyboard("{Home}");
    expect(activeAddress()).toBe("A1");
    await user.keyboard("{ArrowRight}abc{Enter}");
    const editor = screen.getByRole("textbox", { name: "Edit B1" });
    expect(editor).toHaveAccessibleDescription("Amount needs a number.");
    await user.keyboard("{Control>}a{/Control}12{Enter}");
    expect(shown("B1")).toBe("12");
    expect(grid()).toHaveFocus();

    await user.keyboard("{ArrowUp}{Shift>}{ArrowDown}{ArrowDown}{/Shift}{Control>}d{/Control}");
    expect([shown("B2"), shown("B3")]).toEqual(["12", "12"]);
    await user.keyboard("{Control>}z{/Control}");
    expect([shown("B2"), shown("B3")]).toEqual(["400", "100"]);
    await user.keyboard("{Escape}{ArrowDown}");
    await user.paste("7");
    expect(shown(activeAddress())).toBe("7");

    // No trap: from the last cell, Tab leaves the grid.
    await user.keyboard("{Control>}{End}{/Control}");
    await user.tab();
    expect(grid().contains(document.activeElement)).toBe(false);
    observer.disconnect();
    expect(said).toEqual(["Amount needs a number.", "B1 changed.", "Filled 3 cells.", "Undone.", "Pasted 1 cell."]);
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("gives focus back to the grid when a previewed paste is cancelled with Escape or confirmed", async () => {
    const { user } = renderSheet();
    for (let press = 0; press < 20 && document.activeElement !== grid(); press += 1) await user.tab();
    await user.keyboard("{Control>}{End}{/Control}{Home}");
    expect(activeAddress()).toBe("A4");
    await user.paste("Total\tx\ty\tz\nmore");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(grid()).toHaveFocus());
    await user.paste("Total\tx\ty\tz\nmore");
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /^Paste/u }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(grid()).toHaveFocus());
  });
});
