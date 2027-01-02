// @vitest-environment jsdom
// Scenario 6, Stock Mix, used: every season's stated checks hold in the rendered sheet, a share edit recalculates the
// Total and names the store off 100 %, a share out of range and a worked-out cell are refused, undo puts it back, a
// pasted row and a fill down recalculate, the tabs switch seasons, and axe finds nothing serious.
import { STOCK_MIX_SEASONS, StockMixRowSchema, type ShowcaseWorkbookCheck } from "@repo/contracts/showcase";
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  checkShare,
  isShareCell,
  labelOf,
  offMixes,
  offMixMessage,
  SpreadsheetScenario06Example,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-06";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { storedRows } from "../../data-table/__tests__/data-table-scenario-api";
import { sheetRecords } from "../spreadsheet-scenario-parts";
import {
  cellAt,
  checksOf,
  renderScenario,
  shownAt,
  sheetStatus,
  storedWorkbook,
  useSheetViewport,
} from "./spreadsheet-scenario-helpers";

const DATASET = "stock-mix";
const WORKBOOK = storedWorkbook(DATASET);
const PERCENT = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 2 });
const UNITS = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 0 });

/** What a check's cell shows: capacity in units, every other check as a percentage. */
function expectedText(check: ShowcaseWorkbookCheck): string {
  return check.columnId === "capacity" ? UNITS.format(check.expected) : `${PERCENT.format(check.expected)}%`;
}

/** The first store's row id. */
function firstStore(): string {
  const store = storedRows(DATASET, StockMixRowSchema).at(0);
  if (store === undefined) throw new Error("no stores");
  return store.id;
}

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error");
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

describe("SpreadsheetScenario06Example", () => {
  installJsdomUiShims();
  useSheetViewport();

  it("shows every stated check of every season, with the store, capacity and Total pinned, and no serious accessibility issue", async () => {
    const user = userEvent.setup();
    const { container } = await renderScenario(DATASET, <SpreadsheetScenario06Example />);
    const grid = screen.getByRole("grid", { name: "Stock mix by store" });
    expect(screen.getByTestId("stock-mix-status").textContent).toBe("Every mix adds up to 100% in all four seasons.");
    for (const season of STOCK_MIX_SEASONS) {
      await user.click(screen.getByRole("tab", { name: season.name }));
      for (const check of checksOf(WORKBOOK, season.id)) {
        expect(shownAt(WORKBOOK, check.sheetId, check.rowId, check.columnId), check.label).toBe(expectedText(check));
      }
    }
    await user.click(screen.getByRole("tab", { name: "CNY" }));
    expect(cellAt(WORKBOOK, "cny", "target", "store").className).toContain("sticky");
    expect(cellAt(WORKBOOK, "cny", "target", "total").className).toContain("sticky");
    expect(grid.getAttribute("aria-label")).toBe("Stock mix by store");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("recalculates the Total on an edit, flags the store, refuses a bad share and a worked-out cell, and undoes", async () => {
    const user = userEvent.setup();
    const { api } = await renderScenario(DATASET, <SpreadsheetScenario06Example />);
    const store = firstStore();
    const apparel = shownAt(WORKBOOK, "cny", store, "apparel");
    await user.click(cellAt(WORKBOOK, "cny", store, "apparel"));
    await user.keyboard("0{Enter}");
    await waitFor(() => {
      expect(api.cells.at(0)).toEqual({
        datasetId: DATASET,
        sheetId: "cny",
        changes: [{ rowId: store, columnId: "apparel", value: 0 }],
      });
    });
    const total = Number.parseFloat(shownAt(WORKBOOK, "cny", store, "total"));
    expect(total).toBe(100 - Number.parseFloat(apparel));
    expect(screen.getByTestId("stock-mix-status").textContent).toContain("Not 100%: CNY · ");

    await user.click(cellAt(WORKBOOK, "cny", store, "footwear"));
    await user.keyboard("120{Enter}");
    expect(sheetStatus()).toBe("A share is a whole percentage from 0 to 100.");
    await user.keyboard("{Escape}");

    await user.click(cellAt(WORKBOOK, "cny", "average", "footwear"));
    await user.keyboard("5{Enter}");
    expect(sheetStatus()).toBe("Only the category shares of the target and the stores take a value; the rest is worked out.");
    await user.keyboard("{Escape}");

    await user.keyboard("{Control>}z{/Control}");
    expect(shownAt(WORKBOOK, "cny", store, "total")).toBe("100%");
    expect(screen.getByTestId("stock-mix-status").textContent).toBe("Every mix adds up to 100% in all four seasons.");
  });

  it("pastes a row of shares and fills one down on another season, and the Totals follow", async () => {
    const user = userEvent.setup();
    await renderScenario(DATASET, <SpreadsheetScenario06Example />);
    await user.click(screen.getByRole("tab", { name: "Raya" }));
    const store = firstStore();
    await user.click(cellAt(WORKBOOK, "raya", store, "apparel"));
    await user.paste("50\t10\t10\t10\t10\t10");
    expect(shownAt(WORKBOOK, "raya", store, "apparel")).toBe("50%");
    expect(shownAt(WORKBOOK, "raya", store, "total")).toBe("100%");

    await user.click(cellAt(WORKBOOK, "raya", "target", "apparel"));
    const target = shownAt(WORKBOOK, "raya", "target", "apparel");
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}{Control>}d{/Control}");
    // The store's apparel is now the target's; its other five shares still add up to 50.
    expect(shownAt(WORKBOOK, "raya", store, "apparel")).toBe(target);
    const total = Number.parseFloat(target) + 50;
    expect(shownAt(WORKBOOK, "raya", store, "total")).toBe(`${PERCENT.format(total)}%`);
    expect(screen.getByTestId("stock-mix-status").textContent).toContain(`Raya · `);
  });
});

describe("the stock mix rules", () => {
  it("takes whole shares from 0 to 100 on the target and the stores only", () => {
    expect(isShareCell({ rowId: "target", columnId: "apparel" })).toBe(true);
    expect(isShareCell({ rowId: "gap", columnId: "apparel" })).toBe(false);
    expect(isShareCell({ rowId: "target", columnId: "total" })).toBe(false);
    const records = sheetRecords(WORKBOOK, "cny");
    expect(labelOf(records, "target")).toBe("Target mix");
    expect(labelOf(records, "nowhere")).toBe("nowhere");
    expect(checkShare({ value: null })).toEqual({ ok: true });
    expect(checkShare({ value: 40 })).toEqual({ ok: true });
    expect(checkShare({ value: 12.5 }).ok).toBe(false);
    expect(checkShare({ value: -1 }).ok).toBe(false);
    expect(checkShare({ value: "ten" }).ok).toBe(false);
  });

  it("names up to three rows off 100 and counts the rest", () => {
    const row = (id: string, shares: readonly number[]) => ({
      id,
      cells: new Map<string, string | number | null>([
        ["store", `${id} store`],
        ["apparel", shares.at(0) ?? null],
        ["footwear", shares.at(1) ?? null],
      ]),
    });
    const seasons = new Map([
      ["cny", [row("a", [90]), row("b", [50, 50]), row("average", [1])]],
      ["raya", [row("c", [10]), row("d", [20]), { id: "e", cells: new Map() }]],
    ]);
    const off = offMixes(seasons);
    expect(off.map((mix) => mix.store)).toEqual(["a store", "c store", "d store", "e"]);
    expect(offMixMessage(off)).toBe("Not 100%: CNY · a store (90%), Raya · c store (10%), Raya · d store (20%), and 1 more.");
    expect(offMixMessage(off.slice(0, 1))).toBe("Not 100%: CNY · a store (90%).");
  });
});
