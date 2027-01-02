// Focus around an edit: back to the cell, moved as the arrow the key stands for (mirrored right to left), and the
// editor's keys read through the grid's key map, with a card's Tab left to the page.
import { editorKeyHandler, focusCellAfterEdit } from "@repo/ui/components/data-table/editing/edit-focus";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

/** A table with one cell holding `inside`, listening for the keys it is sent. */
function cellWith(direction: "ltr" | "rtl"): { readonly inside: HTMLElement; readonly keys: string[] } {
  const keys: string[] = [];
  render(
    <div dir={direction}>
      <table>
        <tbody>
          <tr>
            <td aria-colindex={1} tabIndex={-1} data-testid="cell" onKeyDown={(event) => void keys.push(event.key)}>
              <span data-testid="inside">x</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>,
  );
  return { inside: screen.getByTestId("inside"), keys };
}

describe("focus around an edit", () => {
  it("goes back to the cell, and moves on as an arrow would, mirrored right to left", () => {
    const ltr = cellWith("ltr");
    focusCellAfterEdit(ltr.inside, null);
    expect(screen.getByTestId("cell")).toHaveFocus();
    expect(ltr.keys).toEqual([]);
    focusCellAfterEdit(ltr.inside, "next");
    focusCellAfterEdit(ltr.inside, "previous");
    focusCellAfterEdit(ltr.inside, "down");
    focusCellAfterEdit(ltr.inside, "up");
    expect(ltr.keys).toEqual(["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"]);
  });

  it("mirrors along the row right to left, and does nothing outside a cell", () => {
    const rtl = cellWith("rtl");
    focusCellAfterEdit(rtl.inside, "next");
    focusCellAfterEdit(rtl.inside, "previous");
    expect(rtl.keys).toEqual(["ArrowLeft", "ArrowRight"]);
    expect(() => focusCellAfterEdit(null, "next")).not.toThrow();
    expect(() => focusCellAfterEdit(document.body, "next")).not.toThrow();
  });

  it("reads an editor's keys: Enter and Tab commit with their move, Escape cancels, the rest are the box's", () => {
    const commit = vi.fn();
    const cancel = vi.fn();
    render(<input aria-label="box" onKeyDown={editorKeyHandler("table", commit, cancel)} />);
    const box = screen.getByRole("textbox");
    fireEvent.keyDown(box, { key: "Enter" });
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
    fireEvent.keyDown(box, { key: "Tab" });
    fireEvent.keyDown(box, { key: "Tab", shiftKey: true });
    fireEvent.keyDown(box, { key: "a" });
    fireEvent.keyDown(box, { key: "Enter", isComposing: true });
    expect(commit.mock.calls).toEqual([["down"], ["up"], ["next"], ["previous"]]);
    fireEvent.keyDown(box, { key: "Escape" });
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("commits in place in a card, where Tab moves on through the page", () => {
    const commit = vi.fn();
    render(<input aria-label="box" onKeyDown={editorKeyHandler("card", commit, vi.fn())} />);
    const box = screen.getByRole("textbox");
    expect(fireEvent.keyDown(box, { key: "Tab" })).toBe(true);
    expect(fireEvent.keyDown(box, { key: "Enter" })).toBe(false);
    expect(commit.mock.calls).toEqual([[null]]);
  });
});
