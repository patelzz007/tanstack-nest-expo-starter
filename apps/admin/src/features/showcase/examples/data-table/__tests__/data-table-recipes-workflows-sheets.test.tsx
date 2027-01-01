// @vitest-environment jsdom
// The two workflow recipes on the new Spreadsheet, used as a reader would: a figure is typed into a cell, a bad one is
// refused with its reason, a good one moves what the page works out from the sheet. Each passes an axe scan and logs
// nothing. Each reads its rows from the API's stored dataset (apps/api/src/contexts/showcase-datasets/data), answered
// by a fake API over the file. Their pure helpers are checked alongside.
import { StaffWeekRowSchema, StockAllocationRowSchema } from "@repo/contracts/showcase";
import { gridCellValue } from "@repo/ui-kit-logic";
import type { SpreadsheetValidationResult } from "@repo/ui/components/spreadsheet";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { Suspense } from "react";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import {
  allocationsFromModel,
  allocationValidator,
  availableOf,
  commitmentRefusal,
  createAllocationBook,
  DataTableRecipeInventoryAllocation,
  type Allocation,
} from "@/features/showcase/examples/data-table/data-table-recipe-inventory-allocation";
import {
  coverageOn,
  DataTableRecipeScheduleMatrix,
  parseShift,
  rosterFromModel,
  SHIFT_VALIDATOR,
} from "@/features/showcase/examples/data-table/data-table-recipe-schedule-matrix";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { storedApi, storedRows } from "./data-table-scenario-api";

const ALLOCATIONS_DATASET = "stock-allocations";
const ROTA_DATASET = "staff-rota";
/** The allocations and the rota the API stores, in their stored order. */
const ALLOCATIONS = storedRows(ALLOCATIONS_DATASET, StockAllocationRowSchema);
const ROSTER = storedRows(ROTA_DATASET, StaffWeekRowSchema);

installJsdomUiShims();

let consoleError: MockInstance<typeof console.error>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);
  // A browser lays the sheet out; jsdom gives every box 0, which would leave the row window empty.
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(420);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1024);
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

/**
 * Renders a recipe over the API of its stored dataset, inside the preview frame's Suspense boundary, waits for its
 * sheet, and gives a user to drive it.
 */
async function show(
  datasetId: string,
  element: React.JSX.Element,
): Promise<{ readonly container: HTMLElement; readonly user: UserEvent }> {
  const user = userEvent.setup();
  const view = render(<Suspense fallback={null}>{element}</Suspense>, { wrapper: storedApi(datasetId).Providers });
  await screen.findByRole("grid");
  return { container: view.container, user };
}

/** A cell of the named sheet by its row and column, both from 0. */
function cellAt(sheet: string, row: number, column: number): HTMLElement {
  const found = screen
    .getByRole("grid", { name: sheet })
    .querySelector<HTMLElement>(`[data-row-index="${String(row)}"][data-column-index="${String(column)}"]`);
  if (found === null) throw new Error(`no cell ${String(row)}:${String(column)} in ${sheet}`);
  return found;
}

/** The sheet's status line. */
function status(): string {
  return screen.getAllByRole("status").at(0)?.textContent ?? "";
}

/** A row of the sample allocations, by id. */
function allocation(id: string): Allocation {
  const found = ALLOCATIONS.find((row) => row.id === id);
  if (found === undefined) throw new Error(`no allocation ${id}`);
  return found;
}

describe("DataTableRecipeInventoryAllocation", () => {
  it("has no serious accessibility problem", async () => {
    const { container } = await show(ALLOCATIONS_DATASET, <DataTableRecipeInventoryAllocation />);

    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("refuses a figure that promises more than the shelf, and works Free out again from an accepted one", async () => {
    const { user } = await show(ALLOCATIONS_DATASET, <DataTableRecipeInventoryAllocation />);
    const summary = screen.getByRole("list", { name: "How the stock is spoken for" });
    expect(within(summary).getByText("84 allocated · 10 reserved ·", { exact: false })).toBeTruthy();
    expect(cellAt("Stock allocation", 0, 5).textContent).toBe("26");

    // CHAIR-OAK in Shah Alam: 120 on hand, 10 reserved, so at most 110 can be allocated.
    await user.click(cellAt("Stock allocation", 0, 3));
    await user.keyboard("111{Enter}");
    expect(status()).toBe("At most 110 can be allocated here");
    await user.keyboard("{Escape}");

    await user.click(cellAt("Stock allocation", 0, 3));
    await user.keyboard("100{Enter}");
    expect(cellAt("Stock allocation", 0, 5).textContent).toBe("10");
    expect(within(summary).getByText("100 allocated · 10 reserved ·", { exact: false })).toBeTruthy();

    // The reserved figure is now weighed against the new allocation: at most 20.
    await user.click(cellAt("Stock allocation", 0, 4));
    await user.keyboard("21{Enter}");
    expect(status()).toBe("At most 20 can be reserved here");
    await user.keyboard("{Escape}");

    // Undo walks the allocation back.
    await user.keyboard("{Control>}z{/Control}");
    expect(cellAt("Stock allocation", 0, 3).textContent).toBe("84");
  });

  it("weighs a commitment against the other, and asks for whole units", () => {
    const first = allocation("a-1");
    const book = createAllocationBook(ALLOCATIONS);
    const validator = allocationValidator(book.find);
    const ask = (rowId: string, columnId: string, value: number | string): SpreadsheetValidationResult | undefined =>
      validator.validate?.({ sheetId: "sheet", rowId, columnId, value, text: String(value) });

    expect(availableOf(first)).toBe(120 - 84 - 10);
    expect(commitmentRefusal(first, "allocated", 111)).toBe("At most 110 can be allocated here");
    expect(commitmentRefusal(first, "reserved", 37)).toBe("At most 36 can be reserved here");
    expect(commitmentRefusal(first, "reserved", 36)).toBeNull();
    expect(ask("a-1", "allocated", 100)).toEqual({ ok: true });
    expect(ask("a-1", "allocated", 1.5)).toEqual({ ok: false, message: "Enter a whole number of units" });
    expect(ask("a-1", "reserved", 37)).toEqual({ ok: false, message: "At most 36 can be reserved here" });
    // Not a commitment, or not a row the book knows: nothing to weigh.
    expect(ask("a-1", "sku", "anything")).toEqual({ ok: true });
    expect(ask("a-9", "allocated", 5)).toEqual({ ok: true });

    book.update([{ ...first, allocated: 0 }]);
    expect(book.find("a-1")?.allocated).toBe(0);
    expect(book.find("a-2")).toBeUndefined();
  });

  it("reads the commitments back from the sheet's model, keeping a figure that is not whole units", () => {
    // A model with one row: its allocation a number, its reservation text.
    const model = {
      columnIds: ["allocated", "reserved"],
      rowIds: ["a-1"],
      records: new Map([
        [
          "a-1",
          new Map<string, number | string>([
            ["allocated", 50],
            ["reserved", "lots"],
          ]),
        ],
      ]),
    };
    const [first, second] = allocationsFromModel(ALLOCATIONS, model);
    expect(gridCellValue(model, "a-1", "allocated")).toBe(50);
    expect(first).toEqual({ ...allocation("a-1"), allocated: 50, reserved: 10 });
    expect(second).toEqual(allocation("a-2"));
  });
});

describe("DataTableRecipeScheduleMatrix", () => {
  it("has no serious accessibility problem", async () => {
    const { container } = await show(ROTA_DATASET, <DataTableRecipeScheduleMatrix />);

    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("refuses anything but a shift code, and counts cover again from an accepted one", async () => {
    const { user } = await show(ROTA_DATASET, <DataTableRecipeScheduleMatrix />);
    expect(screen.getAllByRole("definition").at(0)?.textContent).toBe("1D · 1E · 1N");

    // Aisha's Monday.
    await user.click(cellAt("Rota", 0, 1));
    await user.keyboard("X{Enter}");
    expect(status()).toBe("Type D, E, N or OFF");
    await user.keyboard("{Escape}");

    await user.click(cellAt("Rota", 0, 1));
    await user.keyboard("n{Enter}");
    expect(cellAt("Rota", 0, 1).textContent).toBe("n");
    expect(screen.getAllByRole("definition").at(0)?.textContent).toBe("0D · 1E · 2N");
  });

  it("reads codes in any case, counts each day, and keeps a code the model does not hold", () => {
    expect(parseShift(" off ")).toBe("OFF");
    expect(parseShift("d")).toBe("D");
    expect(parseShift("X")).toBeUndefined();
    expect(coverageOn(ROSTER, "Sun")).toEqual({ D: 1, E: 1, N: 1, OFF: 1 });
    expect(rosterFromModel(ROSTER, { columnIds: [], rowIds: [], records: new Map() })).toEqual(ROSTER);
    const check = (columnId: string, text: string): SpreadsheetValidationResult | undefined =>
      SHIFT_VALIDATOR.validate?.({ sheetId: "sheet", rowId: "s-1", columnId, value: text, text });
    expect(check("name", "anything")).toEqual({ ok: true });
    expect(check("Mon", "e")).toEqual({ ok: true });
    expect(check("Mon", "evening")).toEqual({ ok: false, message: "Type D, E, N or OFF" });
  });
});
