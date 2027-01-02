// Spec §11.3 sequences 1–3, 13 and 14: click, Shift-extend and drag; navigation across virtualised rows and across
// pinned columns. macOS and Windows/Linux keys are tested separately.
import type { GridCellSelection } from "@repo/ui-kit-logic";
import type { SpreadsheetColumn } from "@repo/ui/components/spreadsheet";
import { fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { ServedSpreadsheet } from "../../../../test/served-spreadsheet";
import { activeAddress, cell, COLUMNS, grid, LINES, renderSheet, screen, useViewport, type Line } from "./spreadsheet-fixtures";

useViewport();

/** The selected cells' addresses. */
function selected(): string[] {
  return [...grid().querySelectorAll('[aria-selected="true"]')].map((element) => {
    const row = Number(element.getAttribute("data-row-index"));
    const column = Number(element.getAttribute("data-column-index"));
    return `${String.fromCharCode(65 + column)}${row + 1}`;
  });
}

describe("selecting with the pointer", () => {
  it("selects a cell on click, extends with Shift+click and selects a range by dragging", async () => {
    const { user } = renderSheet();
    expect(activeAddress()).toBe("A1");
    await user.click(cell("B2"));
    expect(activeAddress()).toBe("B2");
    expect(selected()).toEqual(["B2"]);
    await user.keyboard("{Shift>}");
    await user.click(cell("C3"));
    await user.keyboard("{/Shift}");
    expect(activeAddress()).toBe("B2");
    expect(selected()).toEqual(["B2", "C2", "B3", "C3"]);
    await user.pointer([{ keys: "[MouseLeft>]", target: cell("A1") }, { target: cell("B2") }, { keys: "[/MouseLeft]" }]);
    expect(selected()).toEqual(["A1", "B1", "A2", "B2"]);
    await user.pointer({ target: cell("C4") });
    expect(selected()).toEqual(["A1", "B1", "A2", "B2"]);
  });

  it("adds a range with Ctrl+click on Windows and Linux", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    await user.keyboard("{Control>}");
    await user.click(cell("C3"));
    await user.keyboard("{/Control}");
    expect(selected()).toEqual(["A1", "C3"]);
  });

  it("adds a range with Cmd+click on macOS, where Ctrl+click does not", async () => {
    const { user } = renderSheet({}, "mac");
    await user.click(cell("A1"));
    await user.keyboard("{Meta>}");
    await user.click(cell("C3"));
    await user.keyboard("{/Meta}");
    expect(selected()).toEqual(["A1", "C3"]);
    await user.keyboard("{Control>}");
    await user.click(cell("B2"));
    await user.keyboard("{/Control}");
    expect(selected()).toEqual(["B2"]);
  });

  it("selects rows and columns from their headers, by click, Shift+click and drag, and everything from the corner", async () => {
    const { user, container } = renderSheet();
    const rowHeader = (index: number): Element =>
      container.querySelector(`[data-spreadsheet-part="row-header"][data-row-index="${index}"]`) ?? document.body;
    const columnHeader = (index: number): Element =>
      container.querySelector(`[data-spreadsheet-part="column-header"][data-column-index="${index}"]`) ?? document.body;
    await user.click(rowHeader(1));
    expect(selected()).toEqual(["A2", "B2", "C2"]);
    await user.keyboard("{Shift>}");
    await user.click(rowHeader(2));
    await user.keyboard("{/Shift}");
    expect(selected()).toHaveLength(6);
    await user.click(columnHeader(1));
    expect(selected()).toEqual(["B1", "B2", "B3", "B4"]);
    await user.pointer([{ keys: "[MouseLeft>]", target: columnHeader(0) }, { target: cell("B2") }, { keys: "[/MouseLeft]" }]);
    expect(selected()).toHaveLength(8);
    await user.pointer([{ keys: "[MouseLeft>]", target: rowHeader(0) }, { target: cell("A2") }, { keys: "[/MouseLeft]" }]);
    expect(selected()).toHaveLength(6);
    await user.click(container.querySelector('[data-spreadsheet-part="corner"]') ?? document.body);
    expect(selected()).toHaveLength(12);
  });

  it("ignores other buttons and clicks outside the cells", async () => {
    const { user } = renderSheet();
    await user.click(cell("B2"));
    await user.pointer({ keys: "[MouseRight]", target: cell("C3") });
    expect(activeAddress()).toBe("B2");
    await user.click(grid());
    expect(activeAddress()).toBe("B2");
  });

  it("scrolls while a drag nears the grid's edge", async () => {
    const { user } = renderSheet();
    vi.spyOn(grid(), "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ x: 0, y: 0, width: 600, height: 400 }));
    await user.pointer([
      { keys: "[MouseLeft>]", target: cell("A1") },
      { target: cell("A2"), coords: { clientX: 590, clientY: 395 } },
      { keys: "[/MouseLeft]" },
    ]);
    expect(grid().scrollTop).toBe(16);
    expect(grid().scrollLeft).toBe(16);
  });
});

describe("selecting with the keyboard", () => {
  it("moves with the arrows, extends with Shift, and jumps to the data's edge with Ctrl (Windows and Linux)", async () => {
    const { user } = renderSheet();
    grid().focus();
    await user.keyboard("{ArrowRight}{ArrowDown}");
    expect(activeAddress()).toBe("B2");
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    expect(selected()).toEqual(["B2", "B3"]);
    await user.keyboard("{Control>}{ArrowDown}{/Control}");
    expect(activeAddress()).toBe("B4");
    await user.keyboard("{Control>}{Home}{/Control}");
    expect(activeAddress()).toBe("A1");
    await user.keyboard("{Control>}a{/Control}");
    expect(selected()).toHaveLength(12);
    await user.keyboard("{Tab}");
    expect(activeAddress()).toBe("B1");
  });

  it("jumps with Cmd on macOS", async () => {
    const { user } = renderSheet({}, "mac");
    grid().focus();
    await user.keyboard("{Meta>}{ArrowDown}{/Meta}");
    expect(activeAddress()).toBe("A4");
    await user.keyboard("{Meta>}{ArrowUp}{/Meta}");
    expect(activeAddress()).toBe("A1");
  });

  it("lets Tab out of the grid from its last cell and Shift+Tab from its first, and cycles Tab inside a range", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    await user.keyboard("{Control>}{End}{/Control}");
    expect(activeAddress()).toBe("C4");
    expect(fireEvent.keyDown(grid(), { key: "Tab" })).toBe(true);
    expect(fireEvent.keyDown(grid(), { key: "Tab", shiftKey: true })).toBe(false);
    expect(activeAddress()).toBe("B4");
    await user.keyboard("{Control>}{Home}{/Control}");
    expect(fireEvent.keyDown(grid(), { key: "Tab", shiftKey: true })).toBe(true);
    expect(activeAddress()).toBe("A1");
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(fireEvent.keyDown(grid(), { key: "Tab", shiftKey: true })).toBe(false);
    expect(activeAddress()).toBe("B1");
  });

  it("selects whole rows and columns with Shift+Space and Ctrl+Space, and ignores keys it has no use for", async () => {
    const { user } = renderSheet();
    grid().focus();
    await user.keyboard("{Control>} {/Control}");
    expect(selected()).toEqual(["A1", "A2", "A3", "A4"]);
    await user.click(cell("A1"));
    await user.keyboard("{Shift>} {/Shift}");
    expect(selected()).toEqual(["A1", "B1", "C1"]);
    await user.keyboard("{F12}{Escape}");
    expect(activeAddress()).toBe("A1");
  });

  it("swaps the arrows right to left", async () => {
    const { user } = renderSheet({ dir: "rtl" });
    grid().focus();
    await user.keyboard("{ArrowLeft}");
    expect(activeAddress()).toBe("B1");
    await user.keyboard("{ArrowRight}");
    expect(activeAddress()).toBe("A1");
  });

  it("follows a right-to-left page when it is given no direction", async () => {
    document.documentElement.dir = "rtl";
    try {
      const { user } = renderSheet();
      grid().focus();
      await user.keyboard("{ArrowLeft}");
      expect(activeAddress()).toBe("B1");
      await user.keyboard("{ArrowRight}");
      expect(activeAddress()).toBe("A1");
    } finally {
      document.documentElement.removeAttribute("dir");
    }
  });

  it("keeps one cell without range selection: Shift moves, headers and Ctrl+A do nothing", async () => {
    const { rangeSelection, editing } = await import("@repo/ui/components/spreadsheet");
    const { user, container } = renderSheet({ features: [rangeSelection(), editing()].slice(1) });
    expect(grid()).not.toHaveAttribute("aria-multiselectable");
    expect(grid()).toHaveAttribute("aria-readonly", "true");
    grid().focus();
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    expect(activeAddress()).toBe("A2");
    await user.keyboard("{Control>}a{/Control}{Shift>} {/Shift}");
    await user.click(container.querySelector('[data-spreadsheet-part="corner"]') ?? document.body);
    await user.click(container.querySelector('[data-spreadsheet-part="row-header"]') ?? document.body);
    await user.keyboard("{Shift>}");
    await user.click(cell("C3"));
    await user.keyboard("{/Shift}");
    expect(activeAddress()).toBe("C3");
    expect(grid().querySelectorAll("[aria-selected]")).toHaveLength(0);
  });
});

describe("virtualised rows and pinned columns", () => {
  const many: Line[] = Array.from({ length: 1000 }, (_, index) => ({ id: `r${index}`, item: `Item ${index}`, amount: index }));

  it("draws a window of rows with their true row indices, and keeps the active row through Ctrl+End and PageDown", async () => {
    const { user } = renderSheet({ rows: many });
    expect(grid()).toHaveAttribute("aria-rowcount", "1001");
    const rows = screen.getAllByRole("row");
    expect(rows.length).toBeLessThan(40);
    grid().focus();
    await user.keyboard("{Control>}{End}{/Control}");
    expect(activeAddress()).toBe("C1000");
    expect(cell("C1000").closest('[role="row"]')).toHaveAttribute("aria-rowindex", "1001");
    await user.keyboard("{Control>}{Home}{/Control}{PageDown}");
    expect(activeAddress()).toBe("A11");
  });

  it("moves across pinned columns, which stick at the start and the end", async () => {
    const pinned: SpreadsheetColumn<Line>[] = [
      ...COLUMNS.slice(2).map((column): SpreadsheetColumn<Line> => ({ ...column, pin: "end" })),
      ...COLUMNS.slice(0, 2),
      { id: "note", header: "Note", accessor: () => "n", pin: "start", width: 80 },
    ];
    const { user } = renderSheet({ columns: pinned });
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "Select all cells",
      "ANote",
      "BItem",
      "CAmount",
      "DCode",
    ]);
    expect(cell("A1").style.insetInlineStart).toBe("56px");
    expect(cell("D1").style.insetInlineEnd).toBe("0px");
    grid().focus();
    await user.keyboard("{End}");
    expect(activeAddress()).toBe("D1");
    await user.keyboard("{ArrowLeft}{ArrowLeft}{ArrowLeft}");
    expect(activeAddress()).toBe("A1");
  });

  it("shows an empty sheet with no active cell", async () => {
    const { user } = renderSheet({ rows: [] });
    expect(grid()).not.toHaveAttribute("aria-activedescendant");
    grid().focus();
    await user.keyboard("{ArrowDown}x{Delete}");
    expect(screen.getAllByRole("row")).toHaveLength(1);
  });
});

describe("controlled selection", () => {
  it("reports changes and shows the selection it is given", async () => {
    let given: GridCellSelection | null = null;
    const onSelectionChange = vi.fn((next: GridCellSelection | null): void => {
      given = next;
    });
    const onStateChange = vi.fn();
    const { user, rerender } = renderSheet({ selection: null, onSelectionChange, onStateChange });
    await user.click(cell("B2"));
    expect(onSelectionChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ active: expect.objectContaining({ rowId: "food", columnId: "amount" }) }),
      { slice: "selection", source: "user" },
    );
    expect(onStateChange).toHaveBeenCalled();
    expect(activeAddress()).toBe("A1");
    rerender(<ServedSpreadsheet<Line> rows={LINES} columns={COLUMNS} getRowId={(line) => line.id} selection={given} />);
    expect(activeAddress()).toBe("B2");
  });
});
