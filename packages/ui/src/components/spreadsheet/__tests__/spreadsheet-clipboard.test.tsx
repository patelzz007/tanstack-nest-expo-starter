// Spec §11.3 sequences 4, 5 and 14: copy, paste and an invalid paste, through the clipboard events (the keyboard) and
// the Clipboard API port (the toolbar). Text only, never HTML (answer 50).
import { gridErr, type GridClipboard } from "@repo/ui-kit-logic";
import { clipboard, editing, rangeSelection, validation } from "@repo/ui/components/spreadsheet";
import { describe, expect, it } from "vite-plus/test";

import {
  cell,
  copyFromGrid,
  fireEvent,
  grid,
  type Line,
  MemoryClipboard,
  renderSheet,
  screen,
  shown,
  status,
  useViewport,
  waitFor,
  within,
} from "./spreadsheet-fixtures";

useViewport();

describe("copy and cut", () => {
  it("copies the range as TSV of the cells' edit text, with a dashed outline that Escape clears", async () => {
    const { user } = renderSheet();
    await user.click(cell("A3"));
    await user.keyboard("{Shift>}{ArrowDown}{ArrowRight}{/Shift}");
    expect(copyFromGrid("copy")).toEqual({ text: "Fun\t100\r\nTotal\t=SUM(B1:B3)\r\n", html: "" });
    expect(cell("A3").className).toContain("outline-dashed");
    await user.keyboard("{Escape}");
    expect(cell("A3").className).not.toContain("outline-dashed");
  });

  it("cuts: copies, then clears the writable cells", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    await user.keyboard("{Shift>}{End}{/Shift}");
    expect(copyFromGrid("cut").text).toBe("Rent\t1200\tR\r\n");
    expect([shown("A1"), shown("B1"), shown("C1")]).toEqual(["", "", "R"]);
    await user.click(cell("C2"));
    copyFromGrid("cut");
    expect(shown("C2")).toBe("F");
  });

  it("guards text that a spreadsheet would run, and keeps the sheet's own formulas and numbers (spec §10)", async () => {
    const lines: readonly Line[] = [
      { id: "evil", item: '=HYPERLINK("https://evil.example")', amount: -5, code: "+cmd" },
      { id: "total", item: "@SUM(1)", amount: "=SUM(B1:B1)", code: "T" },
    ];
    const { user } = renderSheet({ data: lines });
    await user.click(cell("A1"));
    await user.keyboard("{Shift>}{End}{ArrowDown}{/Shift}");
    expect(copyFromGrid("copy").text).toBe(`"'=HYPERLINK(""https://evil.example"")"\t-5\t'+cmd\r\n'@SUM(1)\t=SUM(B1:B1)\tT\r\n`);
  });

  it("pastes its own guarded copy back as the values it copied", async () => {
    const lines: readonly Line[] = [
      { id: "evil", item: "=HYPERLINK(1)", amount: 1, code: "R" },
      { id: "other", item: "Other", amount: 2, code: "F" },
    ];
    const { user } = renderSheet({ data: lines });
    await user.click(cell("A1"));
    const { text } = copyFromGrid("copy");
    await user.click(cell("A2"));
    await user.paste(text);
    expect(shown("A2")).toBe("=HYPERLINK(1)");
  });

  it("refuses to copy several ranges", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    await user.keyboard("{Control>}");
    await user.click(cell("B3"));
    await user.keyboard("{/Control}");
    expect(copyFromGrid("copy").text).toBe("");
    expect(status()).toBe("Copy one range at a time.");
  });

  it("leaves the editor's own copy and paste alone", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    await user.keyboard("{F2}");
    await user.copy();
    await user.paste("x");
    expect(screen.getByRole("textbox", { name: "Edit A1" })).toHaveValue("Rentx");
  });
});

describe("paste", () => {
  it("pastes TSV from the active cell, reading Excel's quoting, and selects what it pasted", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    await user.paste('"Big\nrent"\t5\r\nFood\t6\r\n');
    expect(shown("A1")).toBe("Big\nrent");
    expect(shown("B4")).toBe("111");
    expect(status()).toBe("Pasted 3 cells.");
    expect(cell("B2")).toHaveAttribute("aria-selected", "true");
  });

  it("moves formulas copied from the sheet by the distance pasted, as Excel does", async () => {
    const { user } = renderSheet();
    await user.click(cell("B4"));
    const { text } = copyFromGrid("copy");
    await user.click(cell("A4"));
    await user.paste(text);
    expect(screen.getByRole("textbox", { name: "Formula bar" })).toHaveValue("=SUM(A1:A3)");
  });

  it("shows a paste that some cells refuse, and pastes the valid cells on confirm", async () => {
    const { user } = renderSheet();
    await user.click(cell("B1"));
    await user.paste("1\nabc\n3");
    const dialog = screen.getByRole("dialog", { name: "Check the paste" });
    expect(within(dialog).getByText("2 cells will change.")).toBeInTheDocument();
    expect(within(dialog).getByText("1 cell can't take the pasted text.")).toBeInTheDocument();
    expect(within(dialog).getByText("Amount needs a number.")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Paste the valid cells" }));
    expect([shown("B1"), shown("B2"), shown("B3")]).toEqual(["1", "400", "3"]);
  });

  it("cancels a previewed paste, and says what is unchanged or clipped", async () => {
    const { user } = renderSheet();
    await user.click(cell("A4"));
    await user.paste("Total\tx\ty\tz\nmore");
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("1 cell already hold it.")).toBeInTheDocument();
    expect(within(dialog).getByText(/1 row and 1 column fall past the edge/u)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(shown("C4")).toBe("T");
  });

  it("pastes nothing while any cell refuses, with the all-or-nothing policy", async () => {
    const { user } = renderSheet({ features: [rangeSelection(), editing(), clipboard({ pastePolicy: "all-or-nothing" })] });
    await user.click(cell("B1"));
    await user.paste("1\nabc");
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/pastes all of them or none/u)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Paste the valid cells" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(shown("B1")).toBe("1200");
  });

  it("shows a large paste before making it, and pastes it all on confirm", async () => {
    const { user } = renderSheet({ features: [rangeSelection(), editing(), clipboard({ confirmAbove: 1 })] });
    await user.click(cell("A1"));
    await user.paste("a\nb");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Paste" }));
    expect([shown("A1"), shown("A2")]).toEqual(["a", "b"]);
  });

  it("checks pasted cells with the consumer's rule, and ignores an empty paste", async () => {
    const validator = { validate: () => ({ ok: false, message: "Locked" }) };
    const { user } = renderSheet({ features: [rangeSelection(), editing(), clipboard(), validation({ validator })] });
    await user.click(cell("A1"));
    await user.paste("");
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.paste("x");
    expect(within(screen.getByRole("dialog")).getByText("Locked")).toBeInTheDocument();
  });

  it("refuses a paste larger than the limit", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    const row = Array.from({ length: 400 }, () => "x").join("\t");
    await user.paste(Array.from({ length: 300 }, () => row).join("\n"));
    expect(status()).toBe("That paste is larger than 100,000 cells.");
  });

  it("does nothing without editing", async () => {
    const { user } = renderSheet({ features: [rangeSelection(), clipboard()] });
    await user.click(cell("A1"));
    await user.paste("x");
    expect(shown("A1")).toBe("Rent");
    expect(copyFromGrid("cut").text).toBe("Rent\r\n");
    expect(shown("A1")).toBe("Rent");
  });

  it("reads only the plain text of a paste, never its HTML (answer 35)", async () => {
    const { user } = renderSheet();
    await user.click(cell("A1"));
    const data: Readonly<Record<string, string>> = { "text/plain": "Plain", "text/html": "<img src=x onerror=alert(1)>Rich" };
    fireEvent.paste(grid(), { clipboardData: { getData: (type: string): string => data[type] ?? "" } });
    expect(shown("A1")).toBe("Plain");
    expect(grid().querySelector("img")).toBeNull();
  });

  it("is off without the clipboard feature", async () => {
    const { user } = renderSheet({ features: [rangeSelection(), editing()] });
    await user.click(cell("A1"));
    expect(copyFromGrid("copy").text).toBe("");
    await user.paste("x");
    expect(shown("A1")).toBe("Rent");
    expect(screen.queryByRole("button", { name: "Copy" })).toBeNull();
  });
});

describe("the toolbar's clipboard buttons", () => {
  it("copy, cut and paste through the clipboard port", async () => {
    const board = new MemoryClipboard();
    const { user } = renderSheet({ features: [rangeSelection(), editing(), clipboard({ clipboard: board })] });
    await user.click(cell("A1"));
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(board.text).toBe("Rent\r\n");
    await user.click(cell("A2"));
    await user.click(screen.getByRole("button", { name: "Paste" }));
    expect(shown("A2")).toBe("Rent");
    await user.click(screen.getByRole("button", { name: "Cut" }));
    expect(shown("A2")).toBe("");
    expect(screen.getByRole("button", { name: "Cut" })).toHaveAttribute("aria-keyshortcuts", "Control+X");
  });

  it("points to the keyboard when the browser refuses, with Ctrl on Windows and Linux", async () => {
    const denied: GridClipboard = {
      readText: async () => gridErr({ code: "denied", message: "no" }),
      writeText: async () => gridErr({ code: "denied", message: "no" }),
    };
    const { user } = renderSheet({ features: [rangeSelection(), editing(), clipboard({ clipboard: denied })] });
    await user.click(cell("A1"));
    await user.click(screen.getByRole("button", { name: "Paste" }));
    expect(status()).toBe("The browser did not allow pasting from this button. Press Ctrl+V to paste.");
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(status()).toBe("The browser did not allow copying from this button. Press Ctrl+C to copy.");
    await user.click(screen.getByRole("button", { name: "Cut" }));
    expect(status()).toBe("The browser did not allow copying from this button. Press Ctrl+X to copy.");
  });

  it("names Cmd on macOS", async () => {
    const denied: GridClipboard = {
      readText: async () => gridErr({ code: "denied", message: "no" }),
      writeText: async () => gridErr({ code: "denied", message: "no" }),
    };
    const { user } = renderSheet({ features: [rangeSelection(), editing(), clipboard({ clipboard: denied })] }, "mac");
    await user.click(cell("A1"));
    await user.click(screen.getByRole("button", { name: "Paste" }));
    expect(status()).toBe("The browser did not allow pasting from this button. Press ⌘V to paste.");
    expect(screen.getByRole("button", { name: "Copy" })).toHaveAttribute("aria-keyshortcuts", "Meta+C");
  });

  it("copies nothing from several ranges", async () => {
    const board = new MemoryClipboard();
    const { user } = renderSheet({ features: [rangeSelection(), editing(), clipboard({ clipboard: board })] });
    await user.click(cell("A1"));
    await user.keyboard("{Control>}");
    await user.click(cell("B3"));
    await user.keyboard("{/Control}");
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(board.text).toBe("");
  });
});
