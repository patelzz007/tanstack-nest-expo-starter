// @vitest-environment jsdom
// The Spreadsheet examples on the new Spreadsheet: each renders the sample, does what it shows when a reader works on
// it, passes an axe scan and logs nothing.
import { createGridDocument, createGridRecordModel, type GridDocument } from "@repo/ui-kit-logic";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { Spreadsheet1Example } from "@/features/showcase/examples/spreadsheet/spreadsheet-1";
import { cellsOfCommand, describeTransaction, Spreadsheet2Example } from "@/features/showcase/examples/spreadsheet/spreadsheet-2";
import { Spreadsheet3Example } from "@/features/showcase/examples/spreadsheet/spreadsheet-3";
import { Spreadsheet4Example } from "@/features/showcase/examples/spreadsheet/spreadsheet-4";
import { Spreadsheet5Example } from "@/features/showcase/examples/spreadsheet/spreadsheet-5";
import { SpreadsheetDo1Example } from "@/features/showcase/examples/spreadsheet/spreadsheet-do-1";
import { SAVE_LATENCY_MS, SpreadsheetDo2Example } from "@/features/showcase/examples/spreadsheet/spreadsheet-do-2";
import { SpreadsheetDont1Example } from "@/features/showcase/examples/spreadsheet/spreadsheet-dont-1";
import { SpreadsheetDont2Example } from "@/features/showcase/examples/spreadsheet/spreadsheet-dont-2";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { sheetApi } from "./spreadsheet-api";

installJsdomUiShims();

let consoleError: MockInstance<typeof console.error>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);
  // A browser lays the grid out; jsdom does not, so give every element a box and the row window has rows.
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(420);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1024);
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

interface NamedExample {
  readonly name: string;
  readonly component: () => React.JSX.Element;
}

const EXAMPLES: readonly NamedExample[] = [
  { name: "1 overview", component: Spreadsheet1Example },
  { name: "2 clipboard and fill", component: Spreadsheet2Example },
  { name: "3 validation and save marks", component: Spreadsheet3Example },
  { name: "4 draft row", component: Spreadsheet4Example },
  { name: "5 formulas and A1 headers", component: Spreadsheet5Example },
  { name: "do 1", component: SpreadsheetDo1Example },
  { name: "dont 1", component: SpreadsheetDont1Example },
  { name: "do 2", component: SpreadsheetDo2Example },
  { name: "dont 2", component: SpreadsheetDont2Example },
];

let api = sheetApi();

beforeEach((): void => {
  api = sheetApi();
});

/** Renders an example with the app's providers over the fake API, waits for its first rows, and gives a user to drive it. */
async function show(Example: () => React.JSX.Element, user: UserEvent = userEvent.setup()): Promise<UserEvent> {
  render(<Example />, { wrapper: api.Wrapper });
  await waitFor(() => expect(shown("A1")).toBe("Laptops"));
  return user;
}

/** A cell by its A1 address on the shown sheet, e.g. `C2`. */
function cell(address: string): HTMLElement {
  const match = /^(?<column>[A-Z])(?<row>\d+)$/u.exec(address);
  const columnIndex = (match?.groups?.["column"] ?? "A").charCodeAt(0) - "A".charCodeAt(0);
  const rowIndex = Number(match?.groups?.["row"] ?? "1") - 1;
  const found = screen
    .getByRole("grid")
    .querySelector<HTMLElement>(`[data-row-index="${String(rowIndex)}"][data-column-index="${String(columnIndex)}"]`);
  if (found === null) {
    throw new Error(`No cell ${address}`);
  }
  return found;
}

/** The text a cell shows. */
function shown(address: string): string {
  return cell(address).textContent ?? "";
}

/** The sheet's status message. */
function status(): string {
  return screen.getAllByRole("status").at(0)?.textContent ?? "";
}

/** Clicks a cell and types `keys` into it. */
async function type(user: UserEvent, address: string, keys: string): Promise<void> {
  await user.click(cell(address));
  await user.keyboard(keys);
}

describe.each(EXAMPLES)("the $name example", ({ component }) => {
  it("draws a grid of cells with no serious accessibility problem", async () => {
    await show(component);

    expect(screen.getByRole("grid")).toBeTruthy();
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });
});

describe("Spreadsheet1Example", () => {
  it("works out the total again when a quantity changes", async () => {
    const user = await show(Spreadsheet1Example);
    expect(shown("E1")).toBe("RM 21,800.00");

    await type(user, "C1", "10{Enter}");

    expect(shown("E1")).toBe("RM 54,500.00");
    expect(status()).toBe("C1 changed.");
  });

  it("sorts on the server, and each total still multiplies its own row", async () => {
    const user = await show(Spreadsheet1Example);

    await user.click(screen.getByRole("combobox", { name: /Sort by/u }));
    await user.click(await screen.findByRole("option", { name: "Unit price, largest first" }));

    await waitFor(() => expect(shown("A1")).toBe("Security audit"));
    expect(api.asked.at(-1)?.query.sorting).toEqual([{ field: "unitPrice", direction: "desc", nulls: "last" }]);
    expect(shown("E1")).toBe("RM 21,500.00");
    expect(shown("E2")).toBe("RM 15,800.00");
  });

  it("asks the API for the budget's first page of lines", async () => {
    await show(Spreadsheet1Example);

    expect(api.asked.at(0)).toEqual({
      datasetId: "budget-lines",
      query: {
        sorting: [],
        filter: null,
        search: "",
        pagination: { kind: "offset", pageIndex: 0, pageSize: 1000 },
        grouping: [],
      },
    });
    expect(screen.getByText("8 rows")).toBeTruthy();
  });
});

describe("Spreadsheet2Example", () => {
  it("says what each change wrote, a clear and an undo included", async () => {
    const user = await show(Spreadsheet2Example);
    expect(screen.getByText("Last change: Nothing changed yet")).toBeTruthy();

    await type(user, "C1", "3{Enter}");
    expect(screen.getByText("Last change: edit: 1 cell")).toBeTruthy();

    await user.click(cell("A1"));
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}{Delete}");
    expect(screen.getByText("Last change: clear: 2 cells")).toBeTruthy();

    await user.keyboard("{Control>}z{/Control}");
    expect(screen.getByText("Last change: undo")).toBeTruthy();
    await user.keyboard("{Control>}y{/Control}");
    expect(screen.getByText("Last change: redo")).toBeTruthy();
  });

  it("counts the cells of a paste and a fill, and none for a command on whole rows", () => {
    expect(cellsOfCommand({ type: "paste-cells", cells: [{ rowId: "b-1", columnId: "item", value: "Pens" }] })).toBe(1);
    expect(
      cellsOfCommand({
        type: "fill-range",
        direction: "down",
        mode: "copy",
        source: { rowIds: ["b-1"], columnIds: ["item", "category"] },
        target: { rowIds: ["b-2", "b-3"], columnIds: ["item", "category"] },
      }),
    ).toBe(4);
    expect(cellsOfCommand({ type: "delete-rows", rowIds: ["b-1"] })).toBe(0);
  });

  it("words a change of several cells", () => {
    const words = describeTransaction({
      sheetId: "data",
      kind: "change",
      transaction: {
        id: "t1",
        origin: "paste",
        commands: [{ type: "set-cells", cells: [{ rowId: "b-1", columnId: "item", value: "Pens" }] }],
      },
      document: emptyDocument(),
    });

    expect(words).toBe("paste: 1 cell");
  });
});

/** A document with nothing in it. */
function emptyDocument(): GridDocument {
  return createGridDocument(createGridRecordModel([], []), { mode: "local" });
}

describe("Spreadsheet3Example", () => {
  it("refuses a quantity that is not a whole number, and says why", async () => {
    const user = await show(Spreadsheet3Example);

    await type(user, "C1", "many{Enter}");
    expect(screen.getByRole("textbox", { name: "Edit C1" }).getAttribute("aria-invalid")).toBe("true");
    await user.keyboard("{Escape}");

    await type(user, "C1", "1.5{Enter}");
    expect(status()).toBe("Quantity is a whole number, 0 or more.");
    await user.keyboard("{Escape}");
    expect(shown("C1")).toBe("4");
  });

  it("marks a good edit as not saved until Save lands it", async () => {
    const user = await show(Spreadsheet3Example);
    const save = screen.getByRole("button", { name: "Save" });
    expect(screen.getByText("Everything is saved.")).toBeTruthy();
    expect(save.hasAttribute("disabled")).toBe(true);

    await type(user, "C1", "5{Enter}");
    expect(cell("C1").getAttribute("data-save")).toBe("saving");
    expect(screen.getByText("1 change not saved yet")).toBeTruthy();
    await type(user, "D2", "1400{Enter}");
    expect(screen.getByText("2 changes not saved yet")).toBeTruthy();

    await user.click(save);

    expect(screen.getByText("Everything is saved.")).toBeTruthy();
    expect(cell("C1").hasAttribute("data-save")).toBe(false);
  });
});

describe("Spreadsheet4Example", () => {
  it("saves an edit, asks the API for an empty line that comes back last, and saves what is typed in it", async () => {
    const user = await show(Spreadsheet4Example);
    expect(api.asked.at(0)).toMatchObject({ datasetId: "budget-lines-draft", query: { sorting: [], filter: null, search: "" } });
    expect(screen.queryByRole("searchbox")).toBeNull();
    await type(user, "C1", "7{Enter}");
    await waitFor(() => expect(api.rows("budget-lines-draft").at(0)).toMatchObject({ quantity: 7 }));

    await user.click(screen.getByRole("button", { name: "Add budget line" }));

    await waitFor(() => expect(shown("A5")).toBe(""));
    expect(api.rows("budget-lines-draft").at(4)).toEqual({ id: "b-5", item: null, category: null, quantity: 0, unitPrice: 0 });
    expect(shown("C1")).toBe("7");
    await type(user, "A5", "Whiteboards{Enter}");
    await waitFor(() => expect(api.rows("budget-lines-draft").at(4)).toMatchObject({ item: "Whiteboards" }));
    expect(shown("A5")).toBe("Whiteboards");
    expect(api.rows("budget-lines")).toHaveLength(8);
  });
});

describe("Spreadsheet5Example", () => {
  it("works the quote out, and every total follows a quantity", async () => {
    const user = await show(Spreadsheet5Example);
    expect(shown("D5")).toBe("RM 35,800.00");

    await type(user, "B1", "5{Enter}");

    expect(shown("D1")).toBe("RM 27,250.00");
    expect(shown("D7")).toBe("RM 44,550.00");
    await waitFor(() =>
      expect(api.cells.at(0)).toEqual({
        datasetId: "quote-lines",
        sheetId: "quote",
        changes: [{ rowId: "q-1", columnId: "quantity", value: 5 }],
      }),
    );
  });

  it("saves a formula as its text, and reads the sheet again with it", async () => {
    const user = await show(Spreadsheet5Example);

    await type(user, "D4", "=B4*C4{Enter}");

    await waitFor(() => expect(api.cells.at(0)?.changes).toEqual([{ rowId: "q-4", columnId: "total", value: "=B4*C4" }]));
    expect(shown("D4")).toBe("RM 540.00");
  });

  it("shows the active cell's formula in the formula bar", async () => {
    const user = await show(Spreadsheet5Example);

    await user.click(cell("D1"));

    expect(screen.getByRole("textbox", { name: "Formula bar" }).getAttribute("value") ?? "").toBe("=B1*C1");
  });
});

describe("SpreadsheetDo1Example and SpreadsheetDont1Example", () => {
  it("keeps a worked-out total read-only, and right after an edit", async () => {
    const user = await show(SpreadsheetDo1Example);

    await type(user, "E1", "9");
    expect(status()).toBe("Total can't be changed.");
    await type(user, "C1", "1{Enter}");
    expect(shown("E1")).toBe("RM 5,450.00");
  });

  it("lets a stored total go stale", async () => {
    const user = await show(SpreadsheetDont1Example);

    await type(user, "B1", "1{Enter}");

    expect(shown("D1")).toBe("RM 21,800.00");
  });
});

describe("SpreadsheetDo2Example", () => {
  it("marks an edit as saving until the pretend server answers", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = await show(SpreadsheetDo2Example, userEvent.setup({ advanceTimers: vi.advanceTimersByTime }));

    await type(user, "C1", "2{Enter}");
    expect(cell("C1").getAttribute("data-save")).toBe("saving");

    await act(async (): Promise<void> => {
      await vi.advanceTimersByTimeAsync(SAVE_LATENCY_MS);
    });

    expect(cell("C1").hasAttribute("data-save")).toBe(false);
    vi.useRealTimers();
  });
});

describe("SpreadsheetDont2Example", () => {
  it("shows an edit like every other cell", async () => {
    const user = await show(SpreadsheetDont2Example);

    await type(user, "C1", "2{Enter}");

    expect(cell("C1").hasAttribute("data-save")).toBe(false);
  });
});
